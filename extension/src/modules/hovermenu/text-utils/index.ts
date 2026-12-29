import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  BookOutlined,
  CopyOutlined,
  EditOutlined,
  FileTextOutlined,
  MessageOutlined,
  SearchOutlined,
  TranslationOutlined,
} from "@ant-design/icons";
import { getShadowContext, toast } from "@/document-api";
import { trackTextAction } from "@/services/achievements";
import { BookmarkStorage } from "@/services/bookmarkStorage";
import { loadAIConfig } from "@/service-worker/chrome-api/ai-config";
import type { Tool, TextTool } from "@/types";
import { generateId } from "@/utils";
import { normalizeSidebarBrandColor } from "@/modules";
import App, {
  type RangeInfo,
  type TextPanelActions,
  type TranslationPosition,
} from "../components/TextSection";
import { TextareaAIControls } from "./textarea-ai";
import panelStyles from "../styles/text-section.scss?inline";

export interface TextSelectionSnapshot {
  text: string;
  range: Range | null;
  /** 相对于顶层窗口视口的坐标，传入时优先于 Range 的坐标。 */
  rect?: DOMRectReadOnly;
}

interface TextFeaturesOptions {
  brandColor?: string;
  textareaAI?: boolean;
}

type CustomTextTool = Tool & Partial<Pick<TextTool, "handler">>;

type SelectionDetails = {
  text: string;
  rect?: DOMRectReadOnly;
  rangeInfo?: RangeInfo;
};

const trackedActions = new Set([
  "copy",
  "search",
  "translate",
  "bookmark",
  "replace",
]);

function getXPath(node: Node): string {
  if (node.nodeType === Node.DOCUMENT_NODE) return "";
  const isText = node.nodeType === Node.TEXT_NODE;
  let index = 1;
  for (
    let sibling = node.previousSibling;
    sibling;
    sibling = sibling.previousSibling
  ) {
    if (
      isText
        ? sibling.nodeType === Node.TEXT_NODE
        : sibling.nodeName === node.nodeName
    )
      index++;
  }
  const segment = isText ? "text()" : node.nodeName.toLowerCase();
  return `${node.parentNode ? getXPath(node.parentNode) : ""}/${segment}[${index}]`;
}

function captureSelection({
  text,
  range,
  rect,
}: TextSelectionSnapshot): SelectionDetails {
  const bounds = rect ?? range?.getBoundingClientRect?.();
  // 立即记录定位及 XPath；点击菜单后，浏览器选区可能已被清空。
  const snapshot: SelectionDetails = {
    text,
    rect: bounds && DOMRectReadOnly.fromRect(bounds),
  };
  if (
    range &&
    !range.collapsed &&
    range.startContainer.getRootNode() === document &&
    range.endContainer.getRootNode() === document
  ) {
    snapshot.rangeInfo = {
      startContainerXPath: getXPath(range.startContainer),
      startOffset: range.startOffset,
      endContainerXPath: getXPath(range.endContainer),
      endOffset: range.endOffset,
    };
  }
  return snapshot;
}

function getTranslationPosition(rect?: DOMRectReadOnly): TranslationPosition {
  const margin = 12;
  const viewportWidth =
    window.innerWidth || document.documentElement.clientWidth;
  const viewportHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const panelWidth = Math.min(560, viewportWidth - margin * 2);
  const panelHeight = Math.min(320, viewportHeight - margin * 2);
  const below = (rect?.bottom ?? 0) + margin;
  const left = rect ? rect.left + rect.width / 2 - panelWidth / 2 : 100;
  const top = rect
    ? below + panelHeight + margin <= viewportHeight
      ? below
      : rect.top - panelHeight - margin
    : 100;
  const clamp = (value: number, max: number) =>
    Math.round(Math.max(margin, Math.min(value, max)));
  return {
    left: clamp(left, viewportWidth - panelWidth - margin),
    top: clamp(top, viewportHeight - panelHeight - margin),
  };
}

/** 文本功能由侧边栏提供选区；仅挂载面板和 textarea AI，不安装选区监听。 */
export default class TextFeatures {
  private root: Root | null = null;
  private container: HTMLElement | null = null;
  private selectionStyle: HTMLStyleElement | null = null;
  private textareaAI: TextareaAIControls | null = null;
  private panelActions: TextPanelActions | null = null;
  private pendingPanelActions: Array<(panels: TextPanelActions) => void> = [];
  private lifecycle: AbortController | null = null;
  private customTools: CustomTextTool[] = [];
  private options: TextFeaturesOptions = {};

  async enable(ctx: AppContext, options?: TextFeaturesOptions): Promise<void> {
    const { shadowRoot } = getShadowContext();
    if (ctx.self !== ctx.top || !shadowRoot) return;
    this.options = { ...this.options, ...options };
    if (this.lifecycle) {
      if (this.container) this.applyOptions();
      return;
    }
    const { signal } = (this.lifecycle = new AbortController());
    const mount = () => {
      if (signal.aborted || !shadowRoot || !document.body) return;
      const container = document.createElement("div");
      container.id = "shadow-app-sidebar-text";
      container.style.cssText = "position: fixed;";
      const style = document.createElement("style");
      style.textContent = panelStyles;
      shadowRoot.append(style, container);
      this.container = container;
      // 样式随容器卸载，React 不接管同级的 style 节点。
      signal.addEventListener("abort", () => style.remove(), { once: true });

      this.selectionStyle = document.createElement("style");
      document.head.append(this.selectionStyle);
      this.applyOptions();

      this.root = createRoot(container);
      this.root.render(
        createElement(App, {
          ref: (panels: TextPanelActions | null) => {
            this.panelActions = panels;
            if (panels && !signal.aborted) {
              for (const action of this.pendingPanelActions.splice(0))
                action(panels);
            }
          },
        }),
      );
    };
    if (document.body) mount();
    else
      document.addEventListener("DOMContentLoaded", mount, {
        once: true,
        signal,
      });
  }

  disable(): void {
    this.lifecycle?.abort();
    this.lifecycle = null;
    this.pendingPanelActions = [];
    this.textareaAI?.disable();
    this.textareaAI = null;
    this.root?.unmount();
    this.root = null;
    this.panelActions = null;
    this.container?.remove();
    this.container = null;
    this.selectionStyle?.remove();
    this.selectionStyle = null;
  }

  private async applyOptions(): Promise<void> {
    const { shadowRoot } = getShadowContext();
    if (!shadowRoot) return;
    const color = normalizeSidebarBrandColor(this.options.brandColor);
    if (this.selectionStyle) {
      // 选区和 textarea 圆点都在网页中，不继承轮盘 Shadow DOM 容器的变量。
      this.selectionStyle.textContent = `
        :root { --nautilus-main-color: ${color}; }
        ::selection { background: transparent; color: ${color}; text-decoration: underline wavy ${color}; text-underline-offset: 4px; }
        .textarea-ai-dot { --sidebar-brand-color: ${color}; }
      `;
    }
    if (this.options.textareaAI === false) {
      this.textareaAI?.disable();
      this.textareaAI = null;
    } else if (!this.textareaAI && shadowRoot) {
      this.textareaAI = new TextareaAIControls(shadowRoot);
    }
  }

  updateTools(tools: Tool[]): void {
    this.customTools = [...tools];
  }

  createToolGroup(selection: TextSelectionSnapshot): Tool | undefined {
    if (!selection.text.trim()) return undefined;
    const snapshot = captureSelection(selection);
    const signal = this.lifecycle?.signal;
    const tools = new Map<string, Tool>([
      [
        "copy",
        {
          id: "copy",
          label: "复制",
          icon: CopyOutlined,
          onClick: () => {
            void navigator.clipboard
              .writeText(snapshot.text)
              .then(() => {
                if (!signal?.aborted) toast.success("复制成功！");
              })
              .catch((error) => {
                if (!signal?.aborted) toast.error(`复制失败: ${error}`);
              });
          },
        },
      ],
      [
        "comment",
        {
          id: "comment",
          label: "留言",
          icon: MessageOutlined,
          onClick: () => {
            const { rangeInfo } = snapshot;
            if (rangeInfo)
              this.withPanels((panels) =>
                panels.showComment(snapshot.text, rangeInfo),
              );
          },
        },
      ],
      [
        "search",
        {
          id: "search",
          label: "搜索",
          icon: SearchOutlined,
          onClick: () => {
            window.open(
              `https://www.google.com/search?q=${encodeURIComponent(snapshot.text)}`,
              "_blank",
              "noopener,noreferrer",
            );
          },
        },
      ],
      [
        "translate",
        {
          id: "translate",
          label: "问AI",
          icon: TranslationOutlined,
          onClick: () => {
            this.withPanels((panels) => void this.translate(snapshot, panels));
          },
        },
      ],
      [
        "bookmark",
        {
          id: "bookmark",
          label: "书签",
          icon: BookOutlined,
          onClick: () => void this.saveBookmark(snapshot.text, signal),
        },
      ],
      [
        "replace",
        {
          id: "replace",
          label: "替换",
          icon: EditOutlined,
          onClick: () => {
            this.withPanels((panels) => panels.showReplace(snapshot.text));
          },
        },
      ],
    ]);
    for (const custom of this.customTools) {
      const { handler, ...tool } = custom;
      const original = tools.get(tool.id);
      tools.set(tool.id, {
        ...original,
        ...tool,
        onClick: handler
          ? () => handler(snapshot.text)
          : (tool.onClick ?? original?.onClick),
      });
    }
    const children = Array.from(tools.values(), (tool) => ({
      ...tool,
      // 无 handler 的自定义项与旧工具条一致：不做动作，也不回传给侧边栏。
      onClick: () => {
        if (signal?.aborted) return;
        tool.onClick?.();
        if (trackedActions.has(tool.id)) {
          void trackTextAction(tool.id)
            .then((unlocked) => {
              if (!signal?.aborted)
                unlocked.forEach((achievement) =>
                  toast.success(`成就解锁：${achievement.name}`),
                );
            })
            .catch((error) => maLogger.warn("记录文本动作失败:", error));
        }
      },
    }));
    return {
      id: "text-tools",
      label: "文本工具",
      icon: FileTextOutlined,
      children,
    };
  }

  private withPanels(action: (panels: TextPanelActions) => void): void {
    if (!this.lifecycle || this.lifecycle.signal.aborted) return;
    if (this.panelActions) action(this.panelActions);
    else this.pendingPanelActions.push(action);
  }

  private async translate(
    snapshot: SelectionDetails,
    panels: TextPanelActions,
  ): Promise<void> {
    const signal = this.lifecycle!.signal;
    const sourceText = snapshot.text.trim();
    if (panels.shakeTranslation(sourceText)) return;
    const messageId = generateId();
    panels.showTranslation({
      messageId,
      sourceText,
      content: "正在翻译...",
      status: "loading",
      position: getTranslationPosition(snapshot.rect),
    });
    let port: chrome.runtime.Port | undefined;
    const disconnect = () => port?.disconnect();
    try {
      const config = await loadAIConfig();
      if (signal.aborted) return;
      port = chrome.runtime.connect({ name: `ai-conversation-${messageId}` });
      signal.addEventListener("abort", disconnect, { once: true });
      let translation = "";
      let finished = false;
      const close = () => {
        finished = true;
        signal.removeEventListener("abort", disconnect);
        disconnect();
      };
      port.onMessage.addListener((message) => {
        const payload = message.payload;
        if (
          signal.aborted ||
          (payload?.messageId && payload.messageId !== messageId)
        )
          return;
        if (message.type === "AI_CONVERSATION_STREAM_DATA") {
          translation += payload.content;
          panels.updateTranslation(messageId, translation, "success");
        } else if (message.type === "AI_CONVERSATION_ERROR") {
          panels.updateTranslation(
            messageId,
            `翻译失败: ${payload?.error ?? payload?.message ?? "AI 生成失败"}`,
            "error",
          );
          close();
        } else if (message.type === "AI_CONVERSATION_COMPLETE") {
          close();
        }
      });
      port.onDisconnect.addListener(() => {
        signal.removeEventListener("abort", disconnect);
        if (!finished && !signal.aborted)
          panels.updateTranslation(
            messageId,
            "翻译失败: AI 连接已断开",
            "error",
          );
      });
      const scope = (
        location.hostname.trim().toLowerCase() ||
        location.protocol.replace(/:$/, "") ||
        "page"
      ).replace(/[^a-z0-9.-]/g, "_");
      port.postMessage({
        type: "START_AI_CONVERSATION",
        payload: {
          messageId,
          prompt: `请先将以下文本翻译成中文，如果是单词请附带音标，并结合对话上下文附带简短的解释：\n\n${sourceText}`,
          role: `translator_${scope}`,
          provider: config.provider,
          model: config.modelId,
          apiKey: config.apiKey,
          apiBaseUrl: config.apiBaseUrl,
        },
      });
    } catch (error) {
      signal.removeEventListener("abort", disconnect);
      disconnect();
      if (!signal.aborted)
        panels.updateTranslation(
          messageId,
          `翻译失败: ${error instanceof Error ? error.message : String(error)}`,
          "error",
        );
    }
  }

  private async saveBookmark(
    text: string,
    signal?: AbortSignal,
  ): Promise<void> {
    try {
      await BookmarkStorage.saveBookmark({
        text: text.trim(),
        url: location.href,
        title: document.title,
        scrollPosition: { x: window.scrollX, y: window.scrollY },
      });
      if (!signal?.aborted) toast.success("书签保存成功！");
    } catch (error) {
      maLogger.error("书签保存失败:", error);
      if (!signal?.aborted) toast.error("书签保存失败，请稍后重试！");
    }
  }
}
