/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/utils/shadow-dom.ts
 * @date 2026-02-05T02:38:01.699Z
 */

import shadowThemeCss from "@/assets/styles/shadow-theme.scss?inline";
import { shadowHostId } from "@/config";

type ShadowContext = {
  shadowHost: HTMLElement | null;
  shadowRoot: ShadowRoot | null;
};

export function getShadowContext(
  id: string,
  mode: ShadowRootMode,
): ShadowContext {
  try {
    // 检查是否已存在
    const existingHost = document.getElementById(id);
    if (existingHost) {
      // maLogger.log("已存在Shadow Host:", existingHost);
      return {
        shadowHost: existingHost,
        shadowRoot: existingHost?.shadowRoot as ShadowRoot,
      };
    }

    // 创建新的宿主元素（使用普通 div 元素）
    const shadowHost = document.createElement("div");
    shadowHost.id = id;
    Object.assign(shadowHost.style, {
      overflow: "visible",
      position: "absolute",
      top: "0px",
      left: "0px",
      display: "block",
    });

    // 添加到文档体的开头
    if (document.body) {
      document.body.insertBefore(shadowHost, document.body.firstChild);
    } else {
      document.addEventListener("DOMContentLoaded", () => {
        document.body.insertBefore(shadowHost, document.body.firstChild);
      });
    }

    // 创建 Shadow Root
    const shadowRoot = shadowHost.attachShadow({ mode });
    // // 注入 Element Plus 样式
    // injectStyles(shadowRoot, elementPlusCss, true);
    // 注入主题CSS，覆盖 Element Plus 样式
    injectStyles(shadowRoot, shadowThemeCss);

    return { shadowHost, shadowRoot };
  } catch (error) {
    console.error("创建ShadowHost失败:", error);
    return { shadowHost: null, shadowRoot: null };
  }
}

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
export function getModuleContainer(root: ShadowRoot, moduleId: string): HTMLElement {
  const id = `shadow-app-${moduleId}`;
  const existing = root.getElementById(id);
  if (existing) return existing;

  const container = document.createElement("div");
  container.id = id;
  container.style.cssText = "position: fixed; z-index: var(--z-index);";
  return root.appendChild(container);
}

export const { shadowHost, shadowRoot } = getShadowContext(
  shadowHostId,
  "open",
);
