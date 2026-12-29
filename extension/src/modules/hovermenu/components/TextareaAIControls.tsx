// src/components/TextareaAIControls.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTextareaAIFill } from "@/hooks/useTextareaAIFill";
import { TextareaAIButton } from "./TextareaAIButton";
import { TextareaAIPromptDialog } from "./TextareaAIPromptDialog";
import { isTextareaCandidate } from "@/utils/textarea-ai-utils";
import dotStyle from "@/assets/styles/textarea-ai-dot.scss?inline";

interface Props {
  /** 挂载圆点按钮和弹窗的 ShadowRoot（或 document.body） */
  root: ShadowRoot | HTMLElement;
  /** 加载 AI 配置 */
  loadAIConfig: () => Promise<{
    provider: string;
    modelId: string;
    apiKey: string;
    apiBaseUrl: string;
    systemPrompt?: string;
  }>;
  toast?: { success: (msg: string) => void; warn: (msg: string) => void };
}

interface DialogState {
  textarea: HTMLTextAreaElement;
  initialPrompt: string;
}

 const TextareaAIControls: React.FC<Props> = ({
  root,
  loadAIConfig,
  toast,
}) => {
  const [textareas, setTextareas] = useState<HTMLTextAreaElement[]>([]);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const { generating, fillTextareaElement } = useTextareaAIFill({
    loadAIConfig,
    toast,
  });
  const observerRef = useRef<MutationObserver | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  // 注入样式
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = dotStyle;
    document.head.append(style);
    return () => style.remove();
  }, []);

  const sync = useCallback(() => {
    const candidates = Array.from(document.querySelectorAll("textarea")).filter(
      isTextareaCandidate,
    );
    setTextareas(candidates);
  }, []);

  const scheduleSync = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(sync, 500);
  }, [sync]);

  useEffect(() => {
    sync();
    observerRef.current = new MutationObserver(scheduleSync);
    observerRef.current.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "placeholder", "disabled", "readonly"],
    });
    window.addEventListener("resize", scheduleSync);
    window.addEventListener("scroll", scheduleSync, { capture: true });
    document.addEventListener("focusin", scheduleSync);
    return () => {
      observerRef.current?.disconnect();
      window.clearTimeout(timerRef.current);
      window.removeEventListener("resize", scheduleSync);
      window.removeEventListener("scroll", scheduleSync, { capture: true });
      document.removeEventListener("focusin", scheduleSync);
    };
  }, [sync, scheduleSync]);

  const handleConfirm = useCallback(
    async (prompt: string) => {
      if (!dialog) return;
      const { textarea } = dialog;
      setDialog(null);
      await fillTextareaElement(textarea, prompt);
    },
    [dialog, fillTextareaElement],
  );

  const buttons = useMemo(
    () =>
      textareas.map((textarea) => {
        if (!textarea.parentElement) return null;
        return createPortal(
          <TextareaAIButton
            key={textarea as unknown as React.Key}
            textarea={textarea}
            generating={generating}
            onOpenDialog={() =>
              setDialog({
                textarea,
                initialPrompt: textarea.placeholder,
              })
            }
          />,
          textarea.parentElement,
        );
      }),
    [textareas, generating],
  );

  return (
    <>
      {buttons}
      {dialog &&
        createPortal(
          <TextareaAIPromptDialog
            initialPrompt={dialog.initialPrompt}
            onCancel={() => setDialog(null)}
            onConfirm={handleConfirm}
          />,
          root,
        )}
    </>
  );
};


export default TextareaAIControls;