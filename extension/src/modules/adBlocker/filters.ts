import type { AdBlockRule } from "./rules-storage";

const COMMENT = "! Nautilus ";

/** CSS 字符串中的控制字符、引号和反斜杠不能结束当前声明。 */
const quote = (value: string): string =>
  `"${value.replace(/[\x00-\x1f"\\]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;

/** 兼容旧点选器生成的绝对 XPath，不为 CSS 效果扫描 DOM。 */
const selectorFor = ({ selector, id, xpath }: AdBlockRule): string => {
  if (selector) return selector.trim();
  if (id) return `#${CSS.escape(id)}`;
  if (!xpath || !/^(?:\/[\w-]+\[\d+\])+$/.test(xpath)) return "";
  return xpath
    .slice(1)
    .replace(/\[(\d+)\]/g, ":nth-of-type($1)")
    .replaceAll("/", " > ");
};

/** 存储和注入共用同一组选择器与声明，空声明对应 AdGuard 的 ##。 */
export function cosmeticFilters(rule: AdBlockRule): [string, string][] {
  const { effect = "hide", value = "" } = rule;
  if (effect === "html") return [];
  const selector = selectorFor(rule);
  if (
    !selector ||
    /[{}\r\n]|\/\*/.test(selector) ||
    !CSS.supports(`selector(${selector})`)
  )
    return [];
  if (effect === "hide") return [[selector, ""]];

  const target = `:is(${selector}):not(html, body)`;
  const base =
    "display: block !important; pointer-events: none !important; background: none !important;";
  if (
    (effect === "image" || effect === "gif") &&
    /^(?:https?:\/\/|data:image\/|blob:)/i.test(value)
  ) {
    return [
      [
        target,
        `${base} content: url(${quote(value)}) !important; width: 100% !important; height: auto !important; object-fit: contain !important;`,
      ],
    ];
  }

  const text =
    effect === "text"
      ? value || "广告已拦截"
      : effect === "gif"
        ? "GIF 地址无效"
        : "图片地址无效";
  // img、iframe 等替换元素不生成伪元素，用纯文本 SVG 作为 CSS 替换图像。
  const escaped = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(120, text.length * 16 + 24)}" height="44"><text x="50%" y="27" text-anchor="middle">${escaped}</text></svg>`;
  return [
    [target, `${base} font-size: 0 !important; line-height: 0 !important;`],
    [`${target} > *, ${target}::after`, "display: none !important;"],
    [
      `${target}::before`,
      `content: ${quote(text)} !important; display: block !important; font: 16px/1.4 sans-serif !important; white-space: pre-wrap !important; padding: 12px !important; text-align: center !important;`,
    ],
    [
      `${target}:is(img, iframe, video, canvas, object, embed, input)`,
      `content: url("data:image/svg+xml,${encodeURIComponent(svg)}") !important; object-fit: contain !important;`,
    ],
  ];
}

/** 管理页和持久化共用过滤文本，避免只显示 CSS 片段。 */
export function filterLines(rule: AdBlockRule): string[] {
  return cosmeticFilters(rule).map(([target, style]) =>
    style
      ? `${rule.hostname}#$#${target} { ${style} }`
      : `${rule.hostname}##${target}`,
  );
}

/** 每项是一个可逐行导出的过滤块。注释保留编辑信息和非标准 HTML，不执行外部 CSS。 */
export function serializeRule(rule: AdBlockRule): string {
  const { value, effect, createdAt, id, xpath, tagName, className } = rule;
  const metadata = { createdAt, id, xpath, tagName, className };
  const lines = filterLines(rule);
  if (!lines.length) return COMMENT + JSON.stringify(rule);
  // 普通替换内容从过滤语句还原，避免重复保存体积较大的图片数据。
  const placeholder =
    !value ||
    !effect ||
    effect === "hide" ||
    ((effect === "image" || effect === "gif") && lines.length > 1);
  lines.push(
    COMMENT +
      JSON.stringify({
        ...metadata,
        effect,
        ...(placeholder ? { value: value ?? null } : {}),
      }),
  );
  return lines.join("\n");
}

export function parseFilter(block: string): unknown {
  const lines = block.split("\n");
  const comment = lines.find((line) => line.startsWith(COMMENT));
  try {
    const meta = comment ? JSON.parse(comment.slice(COMMENT.length)) : {};
    if (lines[0] === comment) return meta;
    const match = /^([^#\s]*)(##|#\$#)(.+)$/.exec(lines[0]);
    if (!match) return null;
    const hostname = match[1];
    if (match[2] === "##")
      return { ...meta, hostname, selector: match[3], effect: "hide" };

    // 只解析本扩展生成的 CSS 子集，不把存储中的任意声明直接注入页面。
    const selector = /^:is\((.+?)\):not\(html, body\) \{/.exec(match[3])?.[1];
    if (!selector) return null;
    const image = /\{ [^{}]*?content: url\("([^"]*)"\)/.exec(match[3]);
    const text = lines
      .find((line) => line.includes("::before { content:"))
      ?.match(/::before \{ content: "([^"]*)"/);
    const encoded = image?.[1] ?? text?.[1];
    if (encoded === undefined) return null;
    const value = encoded.replace(/\\([0-9a-f]{1,2}) /gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
    return {
      effect: image ? "image" : "text",
      value,
      ...meta,
      hostname,
      selector,
    };
  } catch {
    return null;
  }
}
