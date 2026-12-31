import { getCSSSelector } from "@nightingale/document-api";
import { applySiteRules } from "./early";
import {
  matchesHostname,
  readRules,
  writeRules,
  type AdBlockEffect,
  type AdBlockRule,
} from "./rules-storage";

export type { AdBlockEffect, AdBlockRule } from "./rules-storage";

const xpathLiteral = (value: string): string => {
  if (!value.includes('"')) return `"${value}"`;
  if (!value.includes("'")) return `'${value}'`;
  const parts = value.split('"');
  return `concat(${parts.map((part, index) => `${index ? `,'"',` : ""}"${part}"`).join("")})`;
};

export const xpathFor = (element: Element): string => {
  if (element.id) {
    return `//*[@id=${xpathLiteral(element.id)}]`;
  }
  const parts: string[] = [];
  let current: Element | null = element;
  while (current && current.nodeType === Node.ELEMENT_NODE) {
    let index = 1;
    let sibling = current.previousElementSibling;
    while (sibling) {
      if (sibling.tagName === current.tagName) index += 1;
      sibling = sibling.previousElementSibling;
    }
    parts.unshift(`${current.tagName.toLowerCase()}[${index}]`);
    current = current.parentElement;
  }
  return `/${parts.join("/")}`;
};

/** 仅在点选时检查唯一性，避免页面结构改变后 nth-child 指向其他内容。 */
const pickSelector = (element: HTMLElement): string => {
  const classes = element.getAttribute("class");
  if (!element.id && classes?.trim() && !/[{}\r\n]|\/\*/.test(classes)) {
    const selector = `${element.tagName}[class="${classes.replace(/["\\]/g, "\\$&")}"]`;
    const matches = element.ownerDocument.querySelectorAll(selector);
    if (matches.length === 1 && matches[0] === element) return selector;
  }
  return getCSSSelector(element);
};

export const createRule = (
  element: HTMLElement,
  effect: AdBlockEffect,
  value = "",
): AdBlockRule => ({
  selector: pickSelector(element),
  xpath: xpathFor(element),
  id: element.id || undefined,
  tagName: element.tagName.toLowerCase(),
  className:
    typeof element.className === "string" && element.className
      ? element.className
      : undefined,
  hostname: location.hostname,
  createdAt: new Date().toISOString(),
  effect,
  value: value || undefined,
});

/** 判断两条规则是否指向同一站点上的同一元素 */
const isSameTarget = (rule: AdBlockRule, target: AdBlockRule): boolean => {
  if (!matchesHostname(rule, target.hostname)) return false;
  if (target.id && rule.id === target.id) return true;
  if (target.selector && rule.selector === target.selector) return true;
  if (target.xpath && rule.xpath === target.xpath) return true;
  return false;
};

/** 点选保存后立即刷新同一张样式表，不直接修改选中的元素。 */
export const blockElement = async (
  element: HTMLElement,
  effect: AdBlockEffect = "hide",
  value = "",
): Promise<AdBlockRule> => {
  const rule = createRule(element, effect, value);
  const rules = (await readRules()).filter((item) => !isSameTarget(item, rule));
  rules.push(rule);
  await writeRules(rules);
  applySiteRules(rules);
  return rule;
};
