// src/utils/textarea-ai-utils.ts

export type TextareaAIState =
  | "pending"
  | "generating"
  | "filled"
  | "skipped"
  | "error";

export const STATE_ATTR = "data-ma-textarea-ai-state";
export const ERROR_ATTR = "data-ma-textarea-ai-error";
export const GENERATE_TIMEOUT_MS = 60000;

export const SYSTEM_PROMPT = [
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

export const createMessageId = (): string =>
  `textarea-ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const getTextareaState = (
  textarea: HTMLTextAreaElement,
): TextareaAIState | null =>
  textarea.getAttribute(STATE_ATTR) as TextareaAIState | null;

export const setTextareaState = (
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

export const normalizeForCompare = (value: string): string =>
  value
    .replace(/\s+/g, "")
    .replace(/[，。！？、；：,.!?;:\-—'"“”‘’`]/g, "")
    .toLowerCase();

export const removeRepeatedWholeContent = (value: string): string => {
  const text = value.trim();
  if (text.length < 24) return text;

  for (let repeatCount = 4; repeatCount >= 2; repeatCount -= 1) {
    if (text.length % repeatCount !== 0) continue;
    const partLength = text.length / repeatCount;
    if (partLength < 12) continue;

    const firstPart = text.slice(0, partLength);
    const isRepeated = Array.from({ length: repeatCount - 1 }).every(
      (_, index) =>
        text.slice((index + 1) * partLength, (index + 2) * partLength) ===
        firstPart,
    );
    if (isRepeated) return firstPart.trim();
  }
  return text;
};

export const dedupeAdjacentSegments = (
  value: string,
  splitter: RegExp,
  joiner: string,
): string => {
  const segments = value
    .split(splitter)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length <= 1) return value;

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

export const normalizeGeneratedContent = (value: string): string => {
  const text = removeRepeatedWholeContent(value);
  const withoutRepeatedParagraphs = dedupeAdjacentSegments(
    text,
    /\n{2,}/,
    "\n\n",
  );
  return dedupeAdjacentSegments(withoutRepeatedParagraphs, /\n/, "\n").trim();
};

export const isElementVisible = (element: HTMLElement): boolean => {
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

export const isTextareaCandidate = (
  textarea: HTMLTextAreaElement,
): boolean => {
  if (textarea.disabled || textarea.readOnly) return false;
  return isElementVisible(textarea);
};

export const shouldFillTextarea = (
  textarea: HTMLTextAreaElement,
): boolean => {
  if (!isTextareaCandidate(textarea)) return false;
  return getTextareaState(textarea) !== "generating";
};

export const findLabelText = (textarea: HTMLTextAreaElement): string => {
  const labels = Array.from(textarea.labels || [])
    .map((label) => label.textContent?.trim())
    .filter(Boolean);
  if (labels.length > 0) return labels.join(" / ");

  const ariaLabel = textarea.getAttribute("aria-label")?.trim();
  if (ariaLabel) return ariaLabel;

  const labelledBy = textarea.getAttribute("aria-labelledby")?.trim();
  if (!labelledBy) return "";

  return labelledBy
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent?.trim())
    .filter(Boolean)
    .join(" / ");
};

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

export const setNativeTextareaValue = (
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