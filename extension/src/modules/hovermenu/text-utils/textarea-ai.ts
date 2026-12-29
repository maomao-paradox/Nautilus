/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/content/content-textarea-ai.ts
 * @date 2026-07-07T00:00:00.000Z
 */

import { loadAIConfig } from "@/service-worker/chrome-api";
import { toast } from "@/document-api";
import dotStyle from "@/assets/styles/textarea-ai-dot.scss?inline";

type TextareaAIState =
  | "pending"
  | "generating"
  | "filled"
  | "skipped"
  | "error";

const STATE_ATTR = "data-ma-textarea-ai-state";
const ERROR_ATTR = "data-ma-textarea-ai-error";
const GENERATE_TIMEOUT_MS = 60000;

const SYSTEM_PROMPT = [
  "---",
  "name: textarea-ai",
  "version: 1.0.0.2",
  "description: 根据 网址标题、输入框标签、占位提示和用户要求 生成可直接填入 textarea 的正文。",
  "rules:",
  "  - 优先考虑用户要求",
  "  - 只输出正文，不要解释",
  "  - 不要 Markdown 代码块",
  "  - 不要添加前后缀说明",
  "slug: textarea-ai",
  "---",
].join("\n");

const createMessageId = (): string =>
  `textarea-ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const getTextareaState = (
  textarea: HTMLTextAreaElement,
): TextareaAIState | null =>
  textarea.getAttribute(STATE_ATTR) as TextareaAIState | null;

const setTextareaState = (
  textarea: HTMLTextAreaElement,
  state: TextareaAIState,
  error?: string,
): void => {
  textarea.setAttribute(STATE_ATTR, state);
  if (error) {
    textarea.setAttribute(ERROR_ATTR, error);
  } else {
    textarea.removeAttribute(ERROR_ATTR);
  }
};

const normalizeForCompare = (value: string): string =>
  value
    .replace(/\s+/g, "")
    .replace(/[，。！？、；：,.!?;:\-—'"“”‘’`]/g, "")
    .toLowerCase();

const removeRepeatedWholeContent = (value: string): string => {
  const text = value.trim();
  if (text.length < 24) {
    return text;
  }

  for (let repeatCount = 4; repeatCount >= 2; repeatCount -= 1) {
    if (text.length % repeatCount !== 0) {
      continue;
    }

    const partLength = text.length / repeatCount;
    if (partLength < 12) {
      continue;
    }

    const firstPart = text.slice(0, partLength);
    const isRepeated = Array.from({ length: repeatCount - 1 }).every(
      (_, index) =>
        text.slice((index + 1) * partLength, (index + 2) * partLength) ===
        firstPart,
    );

    if (isRepeated) {
      return firstPart.trim();
    }
  }

  return text;
};

const dedupeAdjacentSegments = (
  value: string,
  splitter: RegExp,
  joiner: string,
): string => {
  const segments = value
    .split(splitter)
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (segments.length <= 1) {
    return value;
  }

  const deduped: string[] = [];
  for (const segment of segments) {
    const previous = deduped[deduped.length - 1];
    const currentKey = normalizeForCompare(segment);
    const previousKey = previous ? normalizeForCompare(previous) : "";

    if (previousKey && previousKey === currentKey && currentKey.length >= 8) {
      continue;
    }

    deduped.push(segment);
  }

  return deduped.join(joiner);
};

const normalizeGeneratedContent = (value: string): string => {
  const text = removeRepeatedWholeContent(value);
  const withoutRepeatedParagraphs = dedupeAdjacentSegments(
    text,
    /\n{2,}/,
    "\n\n",
  );
  return dedupeAdjacentSegments(withoutRepeatedParagraphs, /\n/, "\n").trim();
};

const isElementVisible = (element: HTMLElement): boolean => {
  const style = window.getComputedStyle(element);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    Number(style.opacity) === 0
  ) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
};

const isTextareaCandidate = (textarea: HTMLTextAreaElement): boolean => {
  if (textarea.disabled || textarea.readOnly) {
    return false;
  }

  return isElementVisible(textarea);
};

const shouldFillTextarea = (textarea: HTMLTextAreaElement): boolean => {
  if (!isTextareaCandidate(textarea)) {
    return false;
  }

  return getTextareaState(textarea) !== "generating";
};

const findLabelText = (textarea: HTMLTextAreaElement): string => {
  const labels = Array.from(textarea.labels || [])
    .map((label) => label.textContent?.trim())
    .filter(Boolean);

  if (labels.length > 0) {
    return labels.join(" / ");
  }

  const ariaLabel = textarea.getAttribute("aria-label")?.trim();
  if (ariaLabel) {
    return ariaLabel;
  }

  const labelledBy = textarea.getAttribute("aria-labelledby")?.trim();
  if (!labelledBy) {
    return "";
  }

  return labelledBy
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent?.trim())
    .filter(Boolean)
    .join(" / ");
};

/**
 * 根据 textarea 元数据构建 AI 提示词
 * @param textarea 目标 textarea 元素
 * @param userPrompt 用户自定义的补充提示信息（可选），会追加到提示词末尾
 */
export const buildPrompt = (
  textarea: HTMLTextAreaElement,
  userPrompt?: string,
): string => {
  const placeholder = textarea.placeholder.trim();
  const label = findLabelText(textarea);
  const maxLength = textarea.maxLength > 0 ? textarea.maxLength : null;

  const baseParts = [
    `页面标题：${document.title || "未命名页面"}`,
    label ? `输入框标签：${label}` : "",
    placeholder ? `输入框占位提示：${placeholder}` : "",
    maxLength ? `最大长度：${maxLength} 个字符` : "",
    userPrompt ? `用户要求：${userPrompt}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return `请根据以下信息生成一段适合填入该 textarea 的内容：\n${baseParts}`;
};

const setNativeTextareaValue = (
  textarea: HTMLTextAreaElement,
  value: string,
): void => {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  );
  descriptor?.set?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  textarea.dispatchEvent(new Event("change", { bubbles: true }));
};

/**
 * 调用 AI 生成 textarea 填充内容
 * @param textarea 目标 textarea 元素
 * @param onContent 流式内容回调（可选）
 * @param userPrompt 用户自定义的补充提示信息（可选）
 */
const generateTextareaContent = async (
  textarea: HTMLTextAreaElement,
  onContent?: (content: string) => void,
  userPrompt?: string,
  signal?: AbortSignal,
): Promise<string> => {
  const messageId = createMessageId();
  const config = await loadAIConfig();
  signal?.throwIfAborted();
  const port = chrome.runtime.connect({ name: `ai-conversation-${messageId}` });
  const prompt = buildPrompt(textarea, userPrompt);

  return new Promise((resolve, reject) => {
    let content = "";
    let settled = false;

    const settle = (handler: () => void): void => {
      if (settled) {
        return;
      }

      settled = true;
      signal?.removeEventListener("abort", abort);
      clearTimeout(timeoutId);
      try {
        port.disconnect();
      } catch {
        // Port may already be closed by the service worker.
      }
      handler();
    };

    const timeoutId = window.setTimeout(() => {
      settle(() => reject(new Error("AI 生成超时")));
    }, GENERATE_TIMEOUT_MS);

    const abort = () => settle(() => reject(signal?.reason));
    signal?.addEventListener("abort", abort, { once: true });

    port.onMessage.addListener((message) => {
      if (
        message.payload?.messageId &&
        message.payload.messageId !== messageId
      ) {
        return;
      }

      if (message.type === "AI_CONVERSATION_STREAM_DATA") {
        const chunk = message.payload.content || "";
        if (!chunk) {
          return;
        }

        content += chunk;
        onContent?.(content);
        return;
      }

      if (message.type === "AI_CONVERSATION_COMPLETE") {
        const generated = normalizeGeneratedContent(content);
        settle(() => {
          generated
            ? resolve(generated)
            : reject(new Error("AI 没有返回可填入内容"));
        });
        return;
      }

      if (message.type === "AI_CONVERSATION_ERROR") {
        settle(() =>
          reject(
            new Error(
              message.payload?.error ||
                message.payload?.message ||
                "AI 生成失败",
            ),
          ),
        );
      }
    });

    port.onDisconnect.addListener(() => {
      if (!settled) {
        settle(() => reject(new Error("AI 连接已断开")));
      }
    });

    try {
      port.postMessage({
        type: "START_AI_CONVERSATION",
        payload: {
          prompt,
          messageId,
          role: "textarea_ai_autofill",
          provider: config.provider,
          model: config.modelId,
          apiKey: config.apiKey,
          apiBaseUrl: config.apiBaseUrl,
          systemPrompt: config.systemPrompt || SYSTEM_PROMPT,
        },
      });
    } catch (error) {
      settle(() => reject(error));
    }
  });
};

/**
 * 执行 textarea AI 自动填充
 * @param textarea 目标 textarea 元素
 * @param userPrompt 用户自定义的补充提示信息（可选）
 */
const fillTextarea = async (
  textarea: HTMLTextAreaElement,
  userPrompt?: string,
  signal?: AbortSignal,
): Promise<void> => {
  if (signal?.aborted || !shouldFillTextarea(textarea)) {
    return;
  }

  const valueBeforeGeneration = textarea.value;
  const shouldReplaceExistingValue = Boolean(valueBeforeGeneration.trim());
  let lastStreamedValue = "";
  let userEditedDuringGeneration = false;

  const writeStreamContent = (content: string): void => {
    if (userEditedDuringGeneration) {
      return;
    }

    if (textarea.value !== lastStreamedValue) {
      userEditedDuringGeneration = true;
      return;
    }

    lastStreamedValue = content;
    setNativeTextareaValue(textarea, content);
  };

  setTextareaState(textarea, "generating");
  if (shouldReplaceExistingValue) {
    setNativeTextareaValue(textarea, "");
  }

  try {
    const generated = await generateTextareaContent(
      textarea,
      writeStreamContent,
      userPrompt,
      signal,
    );
    signal?.throwIfAborted();
    if (userEditedDuringGeneration || textarea.value !== lastStreamedValue) {
      setTextareaState(textarea, "skipped");
      return;
    }

    if (generated !== lastStreamedValue) {
      lastStreamedValue = generated;
      setNativeTextareaValue(textarea, generated);
    }
    setTextareaState(textarea, "filled");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      (shouldReplaceExistingValue || signal?.aborted) &&
      !userEditedDuringGeneration &&
      textarea.value === lastStreamedValue
    ) {
      setNativeTextareaValue(textarea, valueBeforeGeneration);
    }
    if (signal?.aborted) {
      textarea.removeAttribute(STATE_ATTR);
      return;
    }
    setTextareaState(textarea, "error", message);
    maLogger.warn("[TextareaAI] 自动填充失败:", message);
  }
};

export type TextareaAIMessagePayload = {
  selector?: string;
  index?: number;
  /** 用户自定义的补充提示信息，用于指导 AI 生成特定内容 */
  prompt?: string;
};

const getCandidateTextareas = (
  root: ParentNode = document,
): HTMLTextAreaElement[] => {
  const textareas: HTMLTextAreaElement[] = [];

  if (root instanceof HTMLTextAreaElement) {
    textareas.push(root);
  }

  if ("querySelectorAll" in root) {
    textareas.push(
      ...Array.from(root.querySelectorAll<HTMLTextAreaElement>("textarea")),
    );
  }

  return textareas;
};

const getMessageTextarea = (
  payload: TextareaAIMessagePayload = {},
): HTMLTextAreaElement | null => {
  if (payload.selector) {
    let element: Element | null = null;
    try {
      element = document.querySelector(payload.selector);
    } catch {
      return null;
    }

    if (element instanceof HTMLTextAreaElement) {
      return element;
    }

    const textarea = element?.querySelector?.("textarea");
    if (textarea instanceof HTMLTextAreaElement) {
      return textarea;
    }

    return null;
  }

  if (document.activeElement instanceof HTMLTextAreaElement) {
    return document.activeElement;
  }

  const candidates = getCandidateTextareas().filter(isTextareaCandidate);
  return candidates[payload.index ?? 0] || null;
};

export const fillTextareaByAI = async (
  payload: TextareaAIMessagePayload = {},
) => {
  const textarea = getMessageTextarea(payload);
  if (!textarea) {
    return { success: false, msg: "未找到可填入的 textarea" };
  }

  if (!shouldFillTextarea(textarea)) {
    return { success: false, msg: "textarea 当前不可填入 AI 内容" };
  }

  await fillTextarea(textarea, payload.prompt);
  return {
    success: getTextareaState(textarea) !== "error",
    msg: textarea.getAttribute(ERROR_ATTR) || "textarea AI 填入完成",
    result: {
      state: getTextareaState(textarea),
    },
  };
};

export const fillTextareaElementByAI = async (
  textarea: HTMLTextAreaElement,
  userPrompt?: string,
  signal?: AbortSignal,
) => {
  if (!isTextareaCandidate(textarea)) {
    return { success: false, msg: "textarea 当前不可填入 AI 内容" };
  }

  if (!shouldFillTextarea(textarea)) {
    return { success: false, msg: "textarea 正在生成中" };
  }

  await fillTextarea(textarea, userPrompt, signal);
  return {
    success: !signal?.aborted && getTextareaState(textarea) !== "error",
    msg: textarea.getAttribute(ERROR_ATTR) || "textarea AI 填入完成",
    result: {
      state: getTextareaState(textarea),
    },
  };
};

/** 顶层文档的 textarea AI 圆点和提示词弹窗。 */
export class TextareaAIControls {
  private readonly buttons = new Map<HTMLTextAreaElement, HTMLButtonElement>();
  private readonly observer = new MutationObserver(() => this.scheduleSync());
  private readonly style = document.createElement("style");
  private timer?: number;
  private dialog?: HTMLElement;
  private dialogEvents?: AbortController;
  private generating = false;
  private readonly lifecycle = new AbortController();
  private readonly signal = this.lifecycle.signal;

  constructor(private readonly root: ShadowRoot) {
    this.style.textContent = dotStyle;
    document.head.append(this.style);
    this.sync();
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "class",
        "style",
        "placeholder",
        "disabled",
        "readonly",
      ],
    });
    const { signal } = this;
    window.addEventListener("resize", this.scheduleSync, { signal });
    window.addEventListener("scroll", this.scheduleSync, {
      capture: true,
      signal,
    });
    document.addEventListener("focusin", this.scheduleSync, { signal });
  }

  disable(): void {
    this.lifecycle.abort();
    window.clearTimeout(this.timer);
    this.observer.disconnect();
    this.buttons.forEach((button) => button.remove());
    this.buttons.clear();
    this.closeDialog();
    this.style.remove();
  }

  private scheduleSync = () => {
    if (this.signal.aborted) return;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.sync(), 500);
  };

  private sync(): void {
    if (this.signal.aborted) return;
    const candidates = new Set(
      [...document.querySelectorAll("textarea")].filter(isTextareaCandidate),
    );
    for (const [textarea, button] of this.buttons) {
      if (!candidates.has(textarea) || !button.isConnected) {
        button.remove();
        this.buttons.delete(textarea);
      }
    }
    for (const textarea of candidates) {
      if (this.buttons.has(textarea) || !textarea.parentElement) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "textarea-ai-dot";
      this.setDotState(button, "idle", "使用 AI 填写此 textarea");
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!this.generating) this.showDialog(textarea, button);
      });
      textarea.parentElement.append(button);
      this.buttons.set(textarea, button);
    }
  }

  private setDotState(
    button: HTMLButtonElement,
    state: string,
    label: string,
  ): void {
    button.dataset.state = state;
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  private showDialog(
    textarea: HTMLTextAreaElement,
    button: HTMLButtonElement,
  ): void {
    if (this.dialog || this.signal.aborted) return;
    const overlay = document.createElement("div");
    overlay.className = "textarea-ai-prompt-overlay";
    // 仅使用固定的模板；来自页面的 placeholder 通过 value 写入。
    overlay.innerHTML = `
      <div class="textarea-ai-prompt-dialog" role="dialog" aria-label="AI 续写">
        <div class="textarea-ai-prompt-header">
          <h3 class="textarea-ai-prompt-title">AI 续写</h3>
          <button type="button" class="textarea-ai-prompt-close" aria-label="关闭">✕</button>
        </div>
        <textarea class="textarea-ai-prompt-textarea" spellcheck="false"></textarea>
        <div class="textarea-ai-prompt-footer">
          <button type="button" class="textarea-ai-prompt-btn textarea-ai-prompt-btn-cancel">取消</button>
          <button type="button" class="textarea-ai-prompt-btn textarea-ai-prompt-btn-confirm">确定生成</button>
        </div>
      </div>`;
    const input = overlay.querySelector("textarea")!;
    input.value = textarea.placeholder;
    const submit = () => {
      this.closeDialog();
      void this.fill(textarea, button, input.value.trim());
    };
    overlay
      .querySelector(".textarea-ai-prompt-close")!
      .addEventListener("click", () => this.closeDialog());
    overlay
      .querySelector(".textarea-ai-prompt-btn-cancel")!
      .addEventListener("click", () => this.closeDialog());
    overlay
      .querySelector(".textarea-ai-prompt-btn-confirm")!
      .addEventListener("click", submit);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) this.closeDialog();
    });
    this.dialogEvents = new AbortController();
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") this.closeDialog();
        else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          submit();
        }
      },
      { signal: this.dialogEvents.signal },
    );
    this.dialog = overlay;
    this.root.append(overlay);
    input.focus();
  }

  private closeDialog(): void {
    this.dialogEvents?.abort();
    this.dialogEvents = undefined;
    this.dialog?.remove();
    this.dialog = undefined;
  }

  private async fill(
    textarea: HTMLTextAreaElement,
    button: HTMLButtonElement,
    prompt: string,
  ): Promise<void> {
    if (this.signal.aborted) return;
    this.generating = true;
    this.setDotState(button, "generating", "AI 正在填写此 textarea");
    try {
      const result = await fillTextareaElementByAI(
        textarea,
        prompt,
        this.signal,
      );
      if (this.signal.aborted) return;
      this.setDotState(button, result.success ? "filled" : "error", result.msg);
      if (result.success) toast.success(result.msg);
    } catch (error) {
      if (!this.signal.aborted)
        this.setDotState(
          button,
          "error",
          error instanceof Error ? error.message : String(error),
        );
    } finally {
      this.generating = false;
      this.scheduleSync();
    }
  }
}
