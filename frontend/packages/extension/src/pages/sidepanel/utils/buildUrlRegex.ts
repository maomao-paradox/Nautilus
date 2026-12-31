/* ============================================================
 * URL 正则归纳器（按 host 分治 + 防过拟合 + 相邻合并）
 * ============================================================ */

/* ---------- 类型定义 ---------- */

interface ParsedUrl {
  url: string;
  protocol: string;
  host: string;
  hostParts: string[];
  pathParts: string[];
  queryParams: Array<[key: string, value: string | null]>;
}

export interface UrlRegexGroup {
  pattern: string;
  regex: RegExp;
  samples: string[];
  ok: boolean;
  /** 样本数是否达到归纳阈值（单样本组为 false） */
  reliable: boolean;
}

interface BuildOptions {
  /** 单样本组是否也尝试字符集归纳，默认 false（输出字面量） */
  generalizeSingle?: boolean;
  /** 防过度切分阈值倍数，默认 2 */
  overSplitFactor?: number;
}

type InducedPattern = string | null;

enum RegexClass {
  DIGIT = "\\d+",
  ALPHA = "[A-Za-z]+",
  HEX = "[0-9a-f]+",
  ALNUM = "[A-Za-z0-9]+",
  EXT = "(?:jpe?g|png|gif|webp|svg|bmp|ico)",
}

/* ---------- 基础工具 ---------- */

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isAllDigits = (s: string): boolean => /^\d+$/.test(s);
const isAllAlpha = (s: string): boolean => /^[A-Za-z]+$/.test(s);
const isAllHex = (s: string): boolean =>
  /^[0-9a-fA-F]+$/.test(s) && !isAllDigits(s) && !isAllAlpha(s);
const isAllAlnum = (s: string): boolean => /^[A-Za-z0-9]+$/.test(s);
const isAllNonAlnum = (s: string): boolean => /^[^A-Za-z0-9]+$/.test(s);
const isExt = (s: string): boolean =>
  /^(jpe?g|png|gif|webp|svg|bmp|ico)$/i.test(s);

/* ---------- 阶段 1：URL 解析 ---------- */

function parseUrl(url: string): Omit<ParsedUrl, "url"> {
  let protocol = "";
  let rest = url;

  const pm = url.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (pm) {
    protocol = pm[1].toLowerCase();
    rest = url.slice(pm[0].length);
  }

  let query = "";
  const qi = rest.indexOf("?");
  if (qi >= 0) {
    query = rest.slice(qi + 1);
    rest = rest.slice(0, qi);
  }
  const hi = rest.indexOf("#");
  if (hi >= 0) rest = rest.slice(0, hi);

  const slash = rest.indexOf("/");
  const host = slash >= 0 ? rest.slice(0, slash) : rest;
  const path = slash >= 0 ? rest.slice(slash + 1) : "";

  const queryParams: Array<[string, string | null]> = query
    ? query
        .split("&")
        .filter(Boolean)
        .map((kv): [string, string | null] => {
          const eq = kv.indexOf("=");
          return eq >= 0 ? [kv.slice(0, eq), kv.slice(eq + 1)] : [kv, null];
        })
    : [];

  return {
    protocol,
    host,
    hostParts: host.split("."),
    pathParts: path ? path.split("/") : [],
    queryParams,
  };
}

/* ---------- 阶段 2：单列归纳（字符集规则，禁用长度量词） ---------- */

function induceColumn(
  tokens: string[],
  opts: BuildOptions = {},
): InducedPattern {
  const uniq = [...new Set(tokens)];
  if (uniq.length === 0) return "";
  if (uniq.length === 1) {
    const t = uniq[0];
    if (opts.generalizeSingle && t.length >= 8) {
      if (isAllDigits(t)) return RegexClass.DIGIT;
      if (isAllAlpha(t)) return RegexClass.ALPHA;
      // if (isAllHex(t)) return RegexClass.HEX;
      if (isAllAlnum(t)) return RegexClass.ALNUM;
    }
    return esc(t);
  }

  const all = (fn: (t: string) => boolean): boolean => uniq.every(fn);

  // 规则 1：全是纯数字
  if (all(isAllDigits)) return RegexClass.DIGIT;

  // 规则 2：全是纯字母
  if (all(isAllAlpha)) return RegexClass.ALPHA;

  // 规则 3：全是 hex（非纯数字）
  // if (all(isAllHex)) return RegexClass.HEX;

  // 规则 4：全是字母数字混合
  if (all(isAllAlnum)) return RegexClass.ALNUM;

  // 规则 5：全是扩展名 → 枚举
  if (all(isExt)) return `(?:${uniq.map(esc).join("|")})`;

  // 兜底：交给递归切分
  return null;
}

/* ---------- 相邻合并 ---------- */

function expandClass(s: string): Set<string> | null {
  if (s === "\\d+") return new Set("0123456789");
  if (s === "[A-Za-z]+")
    return new Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ");
  if (s === "[0-9a-f]+") return new Set("0123456789abcdef");
  if (s === "[A-Za-z0-9]+")
    return new Set(
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
    );
  return null;
}

function mergeAdjacent(parts: string[]): string[] {
  const out: string[] = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (!prev) {
      out.push(p);
      continue;
    }
    // 相邻 .*? 去重
    if (prev === ".*?" && p === ".*?") continue;
    // 相邻字符集合并：窄的并入宽的
    const A = expandClass(prev);
    const B = expandClass(p);
    if (A && B) {
      const union = new Set([...A, ...B]);
      if (union.size === A.size) continue; // p ⊂ prev，丢弃 p
      if (union.size === B.size) {
        // prev ⊂ p，用 p 替换
        out[out.length - 1] = p;
        continue;
      }
    }
    out.push(p);
  }
  return out;
}

/* ---------- 阶段 3：复合 token 递归切分 ---------- */

function splitToken(s: string): string[] {
  return s.match(/[^A-Za-z0-9]|[A-Za-z0-9]+/g) ?? [];
}

function induceCompound(tokens: string[], opts: BuildOptions = {}): string {
  // 先尝试整体归纳
  const whole = induceColumn(tokens, opts);
  if (whole !== null) return whole;

  // 递归切分（不要切得太碎）
  const tokenLists = tokens.map(splitToken);
  const maxLen = Math.max(...tokenLists.map((t) => t.length));

  const parts: string[] = [];
  for (let i = 0; i < maxLen; i++) {
    const col = tokenLists.map((t) => (i < t.length ? t[i] : null));
    const present = col.filter((t) => t != null);
    if (present.length === 0) continue;

    const sub = induceColumn(present, opts);
    parts.push(sub !== null ? sub : ".*?");
  }

  // 相邻字符集合并 + .*? 去重
  let merged = mergeAdjacent(parts);

  // 合并 \d+ - \d+ → \d+-\d+
  const merged2: string[] = [];
  for (let i = 0; i < merged.length; i++) {
    if (
      merged[i] === "\\d+" &&
      merged[i + 1] === "-" &&
      merged[i + 2] === "\\d+" &&
      (i === 0 || merged[i - 1] !== "[A-Za-z0-9]+")
    ) {
      merged2.push("\\d+-\\d+");
      i += 2;
    } else {
      merged2.push(merged[i]);
    }
  }

  const result = merged2.join("");

  // 防过度切分：结果明显比原文长时退回 .*?
  const avgLen = tokens.reduce((a, t) => a + t.length, 0) / tokens.length;
  const factor = opts.overSplitFactor ?? 2;
  if (result.length > Math.max(8, avgLen * factor)) return ".*?";
  return result;
}

/* ---------- 阶段 4：buildGroupPattern 逐位归纳 ---------- */

function buildGroupPattern(
  parsedList: ParsedUrl[],
  opts: BuildOptions = {},
): string {
  const first = parsedList[0];
  const out: string[] = [];

  if (first.protocol) out.push(esc(first.protocol) + "://");
  const thirdHosts = [
    ...parsedList.reduce((acc, p) => {
      if (p.hostParts.length > 2) acc.add(p.hostParts[0]);
      return acc;
    }, new Set<string>()),
  ];

  if (thirdHosts.length > 1)
    out.push(
      `(?:${thirdHosts.join("|")})[\\.]?` +
        esc(first.hostParts.slice(-2).join(".")),
    );
  else out.push(esc(first.host));

  const pathLen = first.pathParts.length;
  const pathPatterns: string[] = [];
  for (let i = 0; i < pathLen; i++) {
    // 按列归纳
    const col = parsedList.map((p) => p.pathParts[i] ?? null);
    const present = col.filter((t) => t != null);
    if (present.length === 0) continue;
    pathPatterns.push(induceCompound(present, opts));
  }
  if (pathPatterns.length) out.push("/" + pathPatterns.join("/"));

  if (first.queryParams.length) {
    const keyOrder = first.queryParams.map(([k]) => k);
    const segs: string[] = [];
    for (let i = 0; i < keyOrder.length; i++) {
      const key = keyOrder[i];
      const valCol = parsedList.map((p) => {
        const hit = p.queryParams.find(([k]) => k === key);
        return hit ? hit[1] : null;
      });
      const present = valCol.filter((v): v is string => v != null);
      if (present.length === 0) continue;
      const valPat = induceColumn(present, opts) ?? "[^&]*";
      const seg =
        i === 0 ? `\\?${esc(key)}=${valPat}` : `&${esc(key)}=${valPat}`;
      const allHave = valCol.every((v) => v != null);
      segs.push(allHave ? seg : `(?:${seg})?`);
    }
    if (segs.length) out.push(segs.join(""));
  }

  return "^" + out.join("") + "$";
}

/* ---------- 阶段 5：去有限量词（C2 兜底） ---------- */

function stripBoundedQuantifiers(pattern: string): string {
  return pattern.replace(
    /\{(\d+)(?:,(\d*))?\}/g,
    (_m: string, min: string, max?: string): string => {
      const minN = Number(min);
      if (max === undefined) return minN === 1 ? "" : minN === 0 ? "?" : "+";
      if (max === "") return minN === 0 ? "*" : "+";
      return minN === 0 ? "*" : "+";
    },
  );
}

/* ---------- 主入口 ---------- */

export function buildUrlRegexGroups(
  urls: string[],
  opts: BuildOptions = {},
): UrlRegexGroup[] {
  const dataUrlRegex = /^data:/i;
  const dataUrlSamples: string[] = [];

  // 按 host 完整字符串分组（C1）
  const byHost = new Map<string, ParsedUrl[]>();
  for (const url of urls) {
    if (!url) continue;
    // Data URL 没有 host，单独分组，避免将内联载荷编译成正则。
    if (dataUrlRegex.test(url)) {
      dataUrlSamples.push(url);
      continue;
    }
    const p = { url, ...parseUrl(url) };
    const baseHost = p.hostParts.slice(-2).join(".");
    const list = byHost.get(baseHost);
    if (list) list.push(p);
    else byHost.set(baseHost, [p]);
  }

  const groups: UrlRegexGroup[] = [];

  for (const hostList of byHost.values()) {
    // 按 path 段数 + query key 序列再分
    const byShape = new Map<string, ParsedUrl[]>();
    for (const p of hostList) {
      const key = `${p.pathParts.length}|${p.queryParams.map(([k]) => k).join("&")}`;
      const list = byShape.get(key);
      if (list) list.push(p);
      else byShape.set(key, [p]);
    }

    for (const sub of byShape.values()) {
      const samples = sub.map((p) => p.url);
      let pattern = buildGroupPattern(sub, opts);
      pattern = stripBoundedQuantifiers(pattern);

      const regex = new RegExp(pattern);
      const ok = samples.every((u) => regex.test(u));

      groups.push({
        pattern,
        regex,
        samples,
        ok,
        reliable: sub.length > 1,
      });
    }
  }

  if (dataUrlSamples.length) {
    groups.push({
      pattern: dataUrlRegex.source,
      regex: dataUrlRegex,
      samples: dataUrlSamples,
      ok: true,
      reliable: dataUrlSamples.length > 1,
    });
  }

  return groups;
}
