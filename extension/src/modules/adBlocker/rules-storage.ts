/**
 * @file src/modules/adBlocker/rules-storage.ts
 * @description 广告拦截规则的统一存储层。
 * 规则集中存放在 chrome.storage.local（扩展级），使 options 页可以读取并管理所有站点保存的规则；
 * 旧版本散落在各站点宿主页面 localStorage 的规则会在首次读取时自动迁移合并。
 */

import { parseFilter, serializeRule } from "./filters";

/** 拦截效果：hide 隐藏元素，其余效果用指定内容替换元素 */
export type AdBlockEffect = "hide" | "image" | "gif" | "text" | "html";

/** 单条广告拦截规则 */
export interface AdBlockRule {
  /** CSS 选择器 */
  selector?: string;
  /** XPath 兜底定位 */
  xpath?: string;
  /** 元素 id（若有） */
  id?: string;
  /** 元素标签名 */
  tagName: string;
  /** 元素 class（若有） */
  className?: string;
  /** 规则所属站点域名 */
  hostname: string;
  /** 创建时间（ISO 字符串） */
  createdAt: string;
  /** 拦截效果，缺省为 hide */
  effect?: AdBlockEffect;
  /** 替换内容（文字 / HTML / 图片地址） */
  value?: string;
}

/** 扩展存储键，同时也是旧版本宿主 localStorage 的键 */
export const AD_BLOCK_STORAGE_KEY = "kria-nove:ad-block-rules";
const METADATA_KEY = `${AD_BLOCK_STORAGE_KEY}:metadata`;

/** 规则数量上限，避免存储无限膨胀 */
export const MAX_AD_BLOCK_RULES = 500;

/** 判断当前环境是否可用扩展存储 */
const hasExtensionStorage = (): boolean =>
  typeof chrome !== "undefined" && Boolean(chrome.storage?.local);

/** 把任意来源的数据收敛成合法规则，非法数据返回 null */
const normalizeRule = (raw: unknown): AdBlockRule | null => {
  if (typeof raw === "string") raw = parseFilter(raw);
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const selector = typeof value.selector === "string" ? value.selector : "";
  const xpath = typeof value.xpath === "string" ? value.xpath : "";
  const id = typeof value.id === "string" ? value.id : "";
  // 三种定位方式至少要有一个，否则规则无法生效
  if (!selector && !xpath && !id) return null;

  return {
    selector: selector || undefined,
    xpath: xpath || undefined,
    id: id || undefined,
    tagName: typeof value.tagName === "string" ? value.tagName : "",
    className:
      typeof value.className === "string" ? value.className : undefined,
    hostname: typeof value.hostname === "string" ? value.hostname : "",
    createdAt:
      typeof value.createdAt === "string"
        ? value.createdAt
        : new Date().toISOString(),
    effect: (typeof value.effect === "string" ? value.effect : undefined) as
      AdBlockEffect | undefined,
    value: typeof value.value === "string" ? value.value : undefined,
  };
};

/** 读取旧版本写入宿主页面 localStorage 的规则 */
const readLegacyRules = (): AdBlockRule[] => {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(AD_BLOCK_STORAGE_KEY) || "[]",
    );
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeRule)
      .filter((rule): rule is AdBlockRule => Boolean(rule))
      .map((rule) => ({
        ...rule,
        // 旧规则可能缺少域名，用当前页面域名兜底
        hostname: rule.hostname || window.location.hostname,
      }));
  } catch {
    return [];
  }
};

/** 规则去重标识：域名 + 定位方式 */
const ruleKey = (rule: AdBlockRule): string =>
  [
    rule.hostname,
    rule.id ? `id:${rule.id}` : "",
    rule.xpath ? `xpath:${rule.xpath}` : "",
    rule.selector ? `selector:${rule.selector}` : "",
  ]
    .filter(Boolean)
    .join("|");

/** 按域名 + 定位方式去重，后出现的规则覆盖先出现的规则 */
export const dedupeRules = (rules: AdBlockRule[]): AdBlockRule[] => {
  const map = new Map<string, AdBlockRule>();
  rules.forEach((rule) => {
    map.set(ruleKey(rule), rule);
  });
  return Array.from(map.values());
};

/** 判断规则是否适用于目标域名（忽略大小写，仅精确匹配当前站点） */
export const matchesHostname = (rule: AdBlockRule, hostname: string): boolean =>
  rule.hostname.toLowerCase() === hostname.toLowerCase();

/** 读取全部站点规则（含旧数据迁移） */
export const readRules = async (): Promise<AdBlockRule[]> => {
  if (!hasExtensionStorage()) {
    return dedupeRules(readLegacyRules());
  }

  try {
    const snapshot = await chrome.storage.local.get([
      AD_BLOCK_STORAGE_KEY,
      METADATA_KEY,
    ]);
    const metadata = snapshot[METADATA_KEY] as
      Record<string, string> | undefined;
    const stored = snapshot?.[AD_BLOCK_STORAGE_KEY];
    const list = Array.isArray(stored)
      ? stored
          .map((item) => {
            const comment = typeof item === "string" && metadata?.[item];
            return normalizeRule(comment ? `${item}\n${comment}` : item);
          })
          .filter((rule): rule is AdBlockRule => Boolean(rule))
      : [];

    // 首次升级时把宿主 localStorage 中的旧规则并入扩展存储
    const legacy = readLegacyRules();
    const merged = dedupeRules([...list, ...legacy]);
    const oldFormat =
      Array.isArray(stored) &&
      stored.some(
        (item) =>
          typeof item !== "string" ||
          /^[^#\n]*##[^\n]+\n! Nautilus /.test(item),
      );
    if (legacy.length || oldFormat) {
      try {
        await writeRules(merged);
        if (legacy.length) window.localStorage.removeItem(AD_BLOCK_STORAGE_KEY);
      } catch (error) {
        console.warn("[adBlocker] 迁移失败，继续使用原规则:", error);
      }
    }
    return merged;
  } catch (error) {
    console.warn("[adBlocker] 读取规则失败，回退到本地规则:", error);
    return dedupeRules(readLegacyRules());
  }
};

/** 写入全部站点规则 */
export const writeRules = async (rules: AdBlockRule[]): Promise<void> => {
  const valid = rules
    .map(normalizeRule)
    .filter((rule): rule is AdBlockRule => !!rule);
  const normalized = dedupeRules(valid)
    .slice(-MAX_AD_BLOCK_RULES)
    .map(serializeRule);
  if (!hasExtensionStorage()) {
    window.localStorage.setItem(
      AD_BLOCK_STORAGE_KEY,
      JSON.stringify(normalized),
    );
    return;
  }
  // 隐藏规则保持为单行 AdBlock 文本，编辑信息独立保存，按完整规则关联。
  const metadata: Record<string, string> = {};
  const filters = normalized.map((block) => {
    const [line, comment] = block.split("\n", 2);
    if (!/^[^#]*##/.test(line) || !comment) return block;
    metadata[line] = comment;
    return line;
  });
  await chrome.storage.local.set({
    [AD_BLOCK_STORAGE_KEY]: filters,
    [METADATA_KEY]: metadata,
  });
};
