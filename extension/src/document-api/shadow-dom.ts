/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/utils/shadow-dom.ts
 * @date 2026-02-05T02:38:01.699Z
 */

import { widgetElementId, widgetElementName } from "@/config/const";

type ShadowContext = {
  shadowHost: HTMLElement | null;
  shadowRoot: ShadowRoot | null;
};

export const getShadowContext = (): ShadowContext => {
  try {
    // 检查是否已存在
    const getHost = () =>
      document.querySelector<HTMLElement>(
        widgetElementName + "#" + widgetElementId,
      );
    let existingHost;
    if (((existingHost = getHost()), existingHost)) {
      return {
        shadowHost: existingHost,
        shadowRoot: existingHost?.shadowRoot as ShadowRoot,
      };
    }

    // widget 脚本异步注册并插入元素，同步递归仍可能查不到；
    // 返回符合 ShadowContext 类型的空对象，避免调用方解构 null 直接崩溃

    return {
      shadowHost: null,
      shadowRoot: null,
    };
  } catch (error) {
    console.error("创建ShadowHost失败:", error);
    return { shadowHost: null, shadowRoot: null };
  }
};

/**
 * 向 Shadow DOM 中注入内联样式
 * @param {ShadowRoot} shadowRoot - Shadow Root 实例
 * @param {string} styles - CSS 字符串
 * @param {boolean} replaceRootSelector - 是否将 :root 替换为 :host (默认: false)
 */
export function injectStyles(
  shadowRoot: ShadowRoot,
  styles: string,
  replaceRootSelector: boolean = false,
) {
  // 如果需要替换 :root 选择器为 :host
  if (replaceRootSelector) {
    styles = styles.replace(/:root/g, ":host");
  }

  const styleElement = document.createElement("style");
  styleElement.textContent = styles;
  // 在顶部插入样式，确保覆盖默认样式
  shadowRoot.insertBefore(styleElement, shadowRoot.firstChild);
}

/**
 * 读取CSS文件并注入到Shadow DOM中
 * @param {ShadowRoot} shadowRoot - Shadow Root 实例
 * @param {string} cssUrl - CSS文件URL
 */
export async function injectCssDom(shadowRoot: ShadowRoot, cssUrl: string) {
  try {
    // maLogger.log("Injecting CSS from:", cssUrl);
    const cssContent = await fetch(cssUrl).then((res) => res.text());
    injectStyles(shadowRoot, cssContent);
    return cssContent;
  } catch (error) {
    maLogger.error(
      "Error reading and injecting CSS:",
      error,
      `CSS URL: ${cssUrl}`,
    );
    throw error;
  }
}

/**
 * 向 Shadow DOM 中注入外部样式文件
 * @param {ShadowRoot} shadowRoot - Shadow Root 实例
 * @param {string} href - 样式文件URL
 */
export function injectStyleLink(shadowRoot: ShadowRoot, href: string) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  shadowRoot.appendChild(link);
}

/** 只在扩展的 ShadowRoot 内复用挂载点，避免命中宿主网页的同名节点。 */
export function getModuleContainer(
  root: ShadowRoot,
  moduleId: string,
): HTMLElement {
  const id = `shadow-app-${moduleId}`;
  const existing = root.getElementById(id);
  if (existing) return existing;

  const container = document.createElement("div");
  container.id = id;
  container.style.cssText = "position: fixed; z-index: var(--z-index);";
  return root.appendChild(container);
}

// shadowContext.ts
export const shadowContext: {
  shadowHost: HTMLElement | null;
  shadowRoot: ShadowRoot | null;
} = {
  shadowHost: null,
  shadowRoot: null,
};

export const refreshShadowContext = async () => {
  // 10次重试（每次间隔100ms）
  for (let i = 0; i < 10; i++) {
    maLogger.log(`尝试定位 ShadowRoot 第 ${i + 1} 次`);
    const ctx = getShadowContext();
    if (ctx.shadowHost && ctx.shadowRoot) {
      shadowContext.shadowHost = ctx.shadowHost;
      shadowContext.shadowRoot = ctx.shadowRoot;
      return shadowContext;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("ShadowRoot 定位失败，请联系开发者");
};
