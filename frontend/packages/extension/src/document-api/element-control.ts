/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/chrome-api/element-control.ts
 * @date 2026-02-05T02:38:01.698Z
 */

import { injectScriptKey } from "@nightingale/config/const";
import {
  StyleObject,
  AttributeObject,
  EventListenerObject,
  CreateElemOpts,
  CloneElemOpts,
  AddElemOpts,
  InsertDomPosition,
} from "@shared/types";
import { getMainWorldScript } from "@nightingale/utils";

function getDoc(): Document {
  if (typeof document === "undefined") {
    const err = new Error("当前环境没有 document，$id / $query 被调用");
    console.error(err.stack);
    throw err;
  }
  return document;
}

export function $id<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return getDoc().getElementById(id) as T | null;
}

export function $query<T extends Element = Element>(
  selector: string,
): NodeListOf<T> {
  return getDoc().querySelectorAll<T>(selector);
}

export function whenDomReady(callback: () => void) {
  if (document?.body) {
    callback();
  } else {
    window.addEventListener("load", callback, { once: true });
  }
}

export function getElStyle(el: HTMLElement): CSSStyleDeclaration {
  return el.style || window.getComputedStyle(el, null);
}

export function setElStyle(el: HTMLElement, style: string | StyleObject): void {
  if (typeof style === "string") {
    el.style.cssText = style;
  } else if (typeof style === "object" && Object.keys(style).length > 0) {
    try {
      for (const i in style) {
        el.style[i as any] = style[i];
      }
    } catch (error) {
      maLogger.error(`setElStyle error: ${error}`);
    }
  }
}

export function setElAttributes(el: HTMLElement, attrs: AttributeObject): void {
  // maLogger.log("setElAttributes:", attrs);
  if (typeof attrs === "object" && Object.keys(attrs).length > 0) {
    for (const [k, v] of Object.entries(attrs)) {
      try {
        // maLogger.log(k, v);
        k === "class" ? (el.className = v as string) : ((el as any)[k] = v);
      } catch (error) {
        maLogger.error(`setElAttributes ${k} error: ${error}`);
      }
    }
  }
  // maLogger.log("设置之后的:", el);
}

export function setElEventListeners(
  el: HTMLElement,
  events: EventListenerObject,
): void {
  if (typeof events === "object" && Object.keys(events).length > 0) {
    for (const i in events) {
      try {
        el.removeEventListener(i, events[i]);
        el.addEventListener(i, events[i]);
      } catch (error) {
        maLogger.error(`setElEventListeners ${i} error: ${error}`);
      }
    }
  }
}

// ── tag 选择器解析 ────────────────────────────────────────
interface ParsedTagSelector {
  tagName: string;
  id: string | null;
  classes: string[];
}

/**
 * 解析 "div#myId.class1.class2" 形式的 tag 字符串。
 * - 标签名：必须以字母开头（HTML 标签名规范）
 * - id：最多一个，以 # 开头，需符合 id 命名（简单起见匹配 [^.#]+）
 * - class：多个，以 . 开头
 * 返回 null 表示格式非法。
 */
function parseTagSelector(selector: string): ParsedTagSelector | null {
  if (!selector || typeof selector !== "string") return null;

  // 去掉首尾空白
  const s = selector.trim();
  if (!s) return null;

  // 标签名：从开头匹配字母/数字（HTML 自定义元素可含 -，这里放宽为 [a-zA-Z][\w-]*）
  const tagMatch = s.match(/^([a-zA-Z][\w-]*)/);
  if (!tagMatch) return null;
  const tagName = tagMatch[1];

  // 剩余部分解析 #id 和 .class
  let rest = s.slice(tagName.length);
  let id: string | null = null;
  const classes: string[] = [];

  // 逐段解析：遇到 # 或 .
  while (rest.length > 0) {
    const char = rest[0];
    if (char === "#") {
      // id 段：取到下一个 . 或 # 或结尾
      const idMatch = rest.match(/^#([^.#]+)/);
      if (!idMatch) return null;
      // 只允许一个 id；若重复出现，后出现的覆盖或报错——这里选择后覆盖
      id = idMatch[1];
      rest = rest.slice(idMatch[0].length);
    } else if (char === ".") {
      const classMatch = rest.match(/^\.([^.#]+)/);
      if (!classMatch) return null;
      classes.push(classMatch[1]);
      rest = rest.slice(classMatch[0].length);
    } else {
      // 出现无法识别的字符
      return null;
    }
  }

  return { tagName, id, classes };
}

export function createEl(options: Omit<CreateElemOpts, "el">): HTMLElement {
  const { tag, attrs, style, eventlistener, children } = options;

  let newEl: HTMLElement | undefined;
  let parsed: ParsedTagSelector | null = null;

  if (typeof tag === "string") {
    parsed = parseTagSelector(tag);
    if (!parsed) {
      throw new Error(`createEl error: "${tag}" is not a valid tag selector`);
    }

    newEl = document.createElement(parsed.tagName) as HTMLElement;

    if (parsed.id) {
      newEl.id = parsed.id;
    }
    if (parsed.classes.length > 0) {
      newEl.classList.add(...parsed.classes);
    }
  }

  if (!newEl) {
    throw new Error(`createEl error: ${tag} is not a valid tag string`);
  }

  if (parsed?.tagName === "button") {
    (newEl as HTMLButtonElement).type = "button";
  }

  // attrs 应用：class/className 与已有 class 合并去重；其余属性正常设置
  if (attrs) {
    applyAttrsWithClassMerge(newEl, attrs);
  }
  if (style) {
    setElStyle(newEl, style);
  }
  if (eventlistener) {
    setElEventListeners(newEl, eventlistener);
  }
  if (children && Array.isArray(children) && children.length > 0) {
    children.forEach((child) => {
      newEl!.appendChild(
        child instanceof HTMLElement ? child : createEl(child),
      );
    });
  }

  return newEl;
}

// ── attrs 应用：class 去重合并 ─────────────────────────────
/**
 * 应用 attrs，但对 class / className 做「合并去重」：
 * - 已有 class（来自 tag 选择器）保留
 * - attrs 中的 class / className 追加，重复的忽略
 * - 其他属性照常通过 setElAttributes 设置
 */
function applyAttrsWithClassMerge(
  el: HTMLElement,
  attrs: Record<string, any>,
): void {
  // 拆出 class / className，避免它们被 setElAttributes 直接覆盖
  const { class: clsA, className: clsB, ...restAttrs } = attrs;

  // 合并 class 字符串（可能是数组、字符串、空格分隔）
  const extraClass = normalizeClass(clsA ?? clsB);
  if (extraClass.length > 0) {
    // classList.add 会自动去重（已存在的不会重复添加）
    el.classList.add(...extraClass);
  }

  // 其余属性走原有逻辑
  if (Object.keys(restAttrs).length > 0) {
    setElAttributes(el, restAttrs);
  }
}

/**
 * 把 class 值归一化为 class 名数组。
 * 支持：字符串 "a b c"、数组 ["a","b"]、以及 undefined/null。
 */
function normalizeClass(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .filter((v): v is string => typeof v === "string")
      .flatMap((v) => v.split(/\s+/))
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value.split(/\s+/).filter(Boolean);
  }
  return [];
}

export function cloneEl(el: HTMLElement, options: CloneElemOpts): HTMLElement {
  const { deep, attrs, style, eventlistener, children } = options;
  const cloned = el.cloneNode(deep) as HTMLElement;
  if (attrs) {
    setElAttributes(cloned, attrs);
  }
  if (style) {
    setElStyle(cloned, style);
  }
  if (eventlistener) {
    setElEventListeners(cloned, eventlistener);
  }
  if (children && Array.isArray(children) && children.length > 0) {
    children.forEach((child) => {
      cloned.appendChild(
        child instanceof HTMLElement ? child : createEl(child),
      );
    });
  }
  return cloned;
}

const setupAutoRemove = ($el: HTMLElement, delay: number): void => {
  $el.onload = () =>
    setTimeout(() => {
      try {
        $el.remove();
      } catch (e) {
        maLogger.error("Failed to auto remove element:", e);
      }
    }, delay);
};

const insertElementIntoDom = (
  $el: HTMLElement,
  refEl: Element | ShadowRoot,
  position?: InsertPosition,
): void => {
  if ("insertAdjacentElement" in refEl) {
    const positions = [
      InsertDomPosition.BB,
      InsertDomPosition.AB,
      InsertDomPosition.BE,
      InsertDomPosition.AE,
    ];
    const pos =
      position && positions.includes(position)
        ? position
        : InsertDomPosition.BE;
    refEl.insertAdjacentElement(pos, $el);
  } else if (["start", "begin", "first"].includes(position || "")) {
    refEl.prepend($el);
  } else {
    refEl.appendChild($el);
  }
};

const createDomElement = (opts: AddElemOpts): HTMLElement => {
  const { el, tag, attrs, style, eventlistener, children } = opts;
  if (typeof el === "object" && "nodeType" in el && el.nodeType === 1) {
    return cloneEl(el as HTMLElement, {
      deep: true,
      attrs,
      style,
      eventlistener,
      children,
    });
  }
  return createEl({ tag, attrs, style, eventlistener, children });
};

/**
 * 向 DOM 中添加元素
 * @param opts 元素添加选项
 * @returns 一个函数，用于将元素添加到指定的 DOM 元素中，通常配合waitForElement使用
 */
export function addElementToDom(opts: AddElemOpts) {
  if (typeof document === "undefined") {
    maLogger.warn("Document object is not available in current context");
    return () => {
      throw new Error("Cannot create DOM element: document is not available");
    };
  }

  const { tag, attrs, style, eventlistener, children, autoRemoveDelay } = opts;
  const elemId = attrs?.id as string;

  if (elemId) {
    const existing = $id(elemId) as HTMLElement;
    if (existing) {
      try {
        eventlistener && setElEventListeners(existing, eventlistener);
      } catch (e) {
        maLogger.error(`Failed setting listeners on #${elemId}:`, e);
      }
      return () => existing;
    }
  }

  const $el = createDomElement(opts);
  if (autoRemoveDelay && typeof autoRemoveDelay === "number") {
    setupAutoRemove($el, autoRemoveDelay);
  }

  return (
    referElement?: Element | HTMLElement | ShadowRoot,
    position?: InsertPosition,
  ): HTMLElement => {
    const refEl = referElement || document.body;
    if (!refEl || typeof refEl !== "object" || !("nodeType" in refEl)) {
      throw new Error(`Invalid DOM element: ${String(refEl)}`);
    }
    insertElementIntoDom($el, refEl, position);
    return $el;
  };
}

const createScriptElement = async (
  type: "file" | "code",
  content: string,
): Promise<HTMLScriptElement> => {
  if (!["file", "code"].includes(type) || content.length === 0) {
    throw new Error("injectScript: type must be 'file' or 'code'.");
  }

  const scriptSrc =
    type === "code"
      ? (sessionStorage.setItem(injectScriptKey, content),
        await getMainWorldScript("injector"))
      : content;

  const script = document.createElement("script");
  script.src = scriptSrc;
  script.id = "inject-script";

  script.onload = (evt: Event) => {
    (evt.target as HTMLElement)?.remove();
    // showSuccessMessage("脚本已生效!");
    // maLogger.info("脚本已生效!");
  };

  script.onerror = (evt: Event | any) => {
    maLogger.error(`${content} 脚本注入失败：`, evt.message);
  };

  return script;
};

interface InjectScriptOptions {
  file?: string;
  scriptStr?: string;
  root?: HTMLElement;
}

export async function injectScriptToActivateTab(
  opts: InjectScriptOptions,
): Promise<void> {
  const { file, scriptStr, root } = opts;
  if (!file && !scriptStr) {
    throw new Error("Either file or scriptStr is required.");
  }

  const type = file ? "file" : "code";
  const content = file || scriptStr;

  try {
    const script = await createScriptElement(type, content!);
    (root ?? document.body).appendChild(script);
  } catch (err: any) {
    maLogger.error(`${content}脚本注入失败：`, err.message);
    throw err;
  }
}

export function addFileInput(
  fileChangeFunc: (file: File) => Promise<void>,
): HTMLInputElement {
  try {
    if (fileChangeFunc === undefined || typeof fileChangeFunc !== "function") {
      throw new Error("The fileChangeFunc is not a function.");
    }

    const addUploadEl = addElementToDom({
      tag: "input",
      attrs: { id: "upload-files", type: "file" },
      style: { display: "none" },
      autoRemoveDelay: 1000,
      eventlistener: {
        change: async () => {
          try {
            const selectedFile = ($id("upload-files") as HTMLInputElement)
              .files![0];
            const { name, size } = selectedFile;
            await fileChangeFunc(selectedFile);
          } catch (error) {
            maLogger.error(error);
            throw error;
          }
        },
      },
    });

    return (
      typeof addUploadEl === "function" ? addUploadEl.call(null) : addUploadEl
    ) as HTMLInputElement;
  } catch (error) {
    maLogger.error(error);
    throw error;
  }
}

export function saveToLocal(blob: Blob, fileName: string): void {
  try {
    const downloadLink = addElementToDom({
      tag: "a",
      attrs: {
        id: "download-link",
        href: window.URL.createObjectURL(blob),
        download: fileName,
      },
      style: { display: "none" },
      eventlistener: {
        click: function (this: HTMLAnchorElement) {
          setTimeout(() => {
            window.URL.revokeObjectURL(this.href);
            this.remove();
          }, 100);
        },
      },
    })();

    (downloadLink as HTMLAnchorElement).click();
    // maLogger.log("文件下载成功:", fileName);
  } catch (error) {
    maLogger.error("文件下载出错:", error);
    throw error;
  }
}

export function getCSSSelector(element: HTMLElement): string {
  if (!element || element === document.documentElement) {
    return "html";
  }

  // 优先使用 id
  if (element.id) {
    const id = CSS.escape(element.id);
    return `#${id}`;
  }

  // 获取父元素的选择器
  const parentSelector = getCSSSelector(element.parentElement!);

  // 获取当前元素的标签名
  const tagName = element.tagName.toLowerCase();

  // 获取当前元素的类名
  const className =
    element?.className
      ?.trim() // 去掉首尾空白，避免开头多个点
      .split(/\s+/)
      .map((c) => "." + CSS.escape(c))
      .join("") || ""; // 冒号转义

  // 获取同级元素中的索引
  const siblings = Array.from(element.parentElement!.children).filter(
    (el) => el.tagName === element.tagName && el.className.trim() === className,
  );

  if (siblings.length === 1 && className) {
    // 如果是唯一的同标签元素，使用标签名+类名
    return `${parentSelector} > ${tagName}.${className}`;
  } else {
    // 否则使用 nth-child
    const index =
      Array.from(element.parentElement!.children).indexOf(element) + 1;
    return `${parentSelector} > ${tagName}:nth-child(${index})`;
  }
}
