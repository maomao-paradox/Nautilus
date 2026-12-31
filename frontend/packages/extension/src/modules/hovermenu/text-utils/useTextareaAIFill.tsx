// src/hooks/useTextareaAIFill.ts
import { useCallback, useRef, useState } from "react";
import {
  buildPrompt,
  createMessageId,
  GENERATE_TIMEOUT_MS,
  normalizeGeneratedContent,
  setNativeTextareaValue,
  setTextareaState,
  shouldFillTextarea,
  SYSTEM_PROMPT,
  type TextareaAIState,
} from "./textarea-ai-utils";

interface AIConfig {
  provider: string;
  modelId: string;
  apiKey: string;
  apiBaseUrl: string;
  systemPrompt?: string;
}

interface UseTextareaAIFillOptions {
  /** 加载 AI 配置（来自 service-worker） */
  loadAIConfig: () => Promise<AIConfig>;
  /** 可选：自定义 toast 实现 */
  toast?: { success: (msg: string) => void; warn: (msg: string) => void };
}

export function useTextareaAIFill({
  loadAIConfig,
  toast,
}: UseTextareaAIFillOptions) {
  const [generating, setGenerating] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const generateContent = useCallback(
    async (
      textarea: HTMLTextAreaElement,
      onContent?: (content: string) => void,
      userPrompt?: string,
      signal?: AbortSignal,
    ): Promise<string> => {
      const messageId = createMessageId();
      const config = await loadAIConfig();
      signal?.throwIfAborted();

      const port = chrome.runtime.connect({
        name: `ai-conversation-${messageId}`,
      });
      const prompt = buildPrompt(textarea, userPrompt);

      return new Promise((resolve, reject) => {
        let content = "";
        let settled = false;

        const settle = (handler: () => void) => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener("abort", abort);
          clearTimeout(timeoutId);
          try {
            port.disconnect();
          } catch {
            /* noop */
          }
          handler();
        };

        const timeoutId = window.setTimeout(() => {
          settle(() => reject(new Error("AI 生成超时")));
        }, GENERATE_TIMEOUT_MS);

        const abort = () => settle(() => reject(signal?.reason));
        signal?.addEventListener("abort", abort, { once: true });

        port.onMessage.addListener((message: any) => {
          if (
            message.payload?.messageId &&
            message.payload.messageId !== messageId
          ) {
            return;
          }

          if (message.type === "AI_CONVERSATION_STREAM_DATA") {
            const chunk = message.payload.content || "";
            if (!chunk) return;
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
          if (!settled) settle(() => reject(new Error("AI 连接已断开")));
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
    },
    [loadAIConfig],
  );

  const fillTextareaElement = useCallback(
    async (
      textarea: HTMLTextAreaElement,
      userPrompt?: string,
    ): Promise<{ success: boolean; msg: string; state: TextareaAIState | null }> => {
      if (!shouldFillTextarea(textarea)) {
        return { success: false, msg: "textarea 当前不可填入 AI 内容", state: null };
      }

      const abortController = new AbortController();
      abortRef.current = abortController;
      const signal = abortController.signal;

      const valueBeforeGeneration = textarea.value;
      const shouldReplaceExistingValue = Boolean(valueBeforeGeneration.trim());
      let lastStreamedValue = "";
      let userEditedDuringGeneration = false;

      const writeStreamContent = (content: string) => {
        if (userEditedDuringGeneration) return;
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

      setGenerating(true);
      try {
        const generated = await generateContent(
          textarea,
          writeStreamContent,
          userPrompt,
          signal,
        );
        signal.throwIfAborted();

        if (userEditedDuringGeneration || textarea.value !== lastStreamedValue) {
          setTextareaState(textarea, "skipped");
          return { success: true, msg: "用户已手动编辑，跳过", state: "skipped" };
        }

        if (generated !== lastStreamedValue) {
          lastStreamedValue = generated;
          setNativeTextareaValue(textarea, generated);
        }
        setTextareaState(textarea, "filled");
        toast?.success("textarea AI 填入完成");
        return { success: true, msg: "textarea AI 填入完成", state: "filled" };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (
          (shouldReplaceExistingValue || signal.aborted) &&
          !userEditedDuringGeneration &&
          textarea.value === lastStreamedValue
        ) {
          setNativeTextareaValue(textarea, valueBeforeGeneration);
        }
        if (signal.aborted) {
          textarea.removeAttribute("data-ma-textarea-ai-state");
          return { success: false, msg: "已取消", state: null };
        }
        setTextareaState(textarea, "error", message);
        toast?.warn(`[TextareaAI] 自动填充失败: ${message}`);
        return { success: false, msg: message, state: "error" };
      } finally {
        setGenerating(false);
        abortRef.current = null;
      }
    },
    [generateContent, toast],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { generating, fillTextareaElement, cancel };
}