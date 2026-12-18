import { cosmeticFilters } from "./filters";
import { matchesHostname, readRules, type AdBlockRule } from "./rules-storage";

let sheet: CSSStyleSheet | null = null;
let observer: MutationObserver | null = null;
let revision = 0;

/** 仅自定义 HTML 需要查找实际节点。 */
const resolveHtmlTarget = (rule: AdBlockRule): HTMLElement | null => {
  if (rule.id) {
    const byId = document.getElementById(rule.id);
    if (byId) return byId;
  }
  if (rule.selector) {
    const bySelector = document.querySelector<HTMLElement>(rule.selector);
    if (bySelector) return bySelector;
  }
  if (!rule.xpath) return null;
  return document.evaluate(
    rule.xpath,
    document,
    null,
    XPathResult.FIRST_ORDERED_NODE_TYPE,
    null,
  ).singleNodeValue as HTMLElement | null;
};

const sanitizeHtml = (value: string): string => {
  const template = document.createElement("template");
  template.innerHTML = value;
  template.content
    .querySelectorAll("script,iframe,object,embed,link,style")
    .forEach((node) => node.remove());
  template.content.querySelectorAll("*").forEach((node) => {
    Array.from(node.attributes).forEach((attribute) => {
      if (
        /^on/i.test(attribute.name) ||
        (["href", "src", "srcdoc"].includes(attribute.name) &&
          /^javascript:/i.test(attribute.value))
      ) {
        node.removeAttribute(attribute.name);
      }
    });
  });
  return template.innerHTML;
};

const applyHtml = (rule: AdBlockRule): void => {
  const element = resolveHtmlTarget(rule);
  if (
    !element ||
    element === document.body ||
    element === document.documentElement
  )
    return;
  const signature = `html:${rule.value || ""}`;
  if (element.dataset.kriaAdBlockedEffect === signature) return;
  element.dataset.kriaAdBlockedEffect = signature;
  element.setAttribute("data-kria-ad-blocked", "true");
  element.style.setProperty("display", "block", "important");
  element.style.setProperty("pointer-events", "none", "important");
  element.innerHTML = sanitizeHtml(rule.value || "<span>广告已拦截</span>");
};

/** 首屏、运行时和点选共用样式表，不插入会改变 nth-child 的节点。 */
export const applySiteRules = (rules: AdBlockRule[]): void => {
  revision++;
  observer?.disconnect();
  observer = null;
  const site = rules.filter((rule) => matchesHostname(rule, location.hostname));
  const css = site
    .flatMap(cosmeticFilters)
    .map(([selector, style]) =>
      style
        ? `${selector} { ${style} }`
        : `:is(${selector}):not(html, body) { display: none !important; }`,
    );
  if (css.length) {
    if (!sheet) {
      sheet = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
    sheet.replaceSync(css.join("\n"));
  } else if (sheet) {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
      (item) => item !== sheet,
    );
    sheet = null;
  }

  const html = site.filter((rule) => rule.effect === "html");
  if (!html.length) return;
  const refresh = () => html.forEach(applyHtml);
  refresh();
  observer = new MutationObserver(refresh);
  observer.observe(document, { childList: true, subtree: true });
};

export const installEarlyAdBlocker = async (): Promise<void> => {
  // 禁用或点选可能先于异步读取完成，不能让旧快照覆盖新状态。
  const request = ++revision;
  const rules = await readRules();
  if (request === revision) applySiteRules(rules);
};

export const stopEarlyAdBlocker = (): void => applySiteRules([]);
