// src/components/TextareaAIPromptDialog.tsx
import React, { useEffect, useRef, useState } from "react";

interface Props {
  /** 初始提示词（通常来自 textarea.placeholder） */
  initialPrompt: string;
  onCancel: () => void;
  onConfirm: (prompt: string) => void;
}

export const TextareaAIPromptDialog: React.FC<Props> = ({
  initialPrompt,
  onCancel,
  onConfirm,
}) => {
  const [value, setValue] = useState(initialPrompt);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
      else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        onConfirm(value.trim());
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onCancel, onConfirm, value]);

  return (
    <div
      className="textarea-ai-prompt-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="textarea-ai-prompt-dialog"
        role="dialog"
        aria-label="AI 续写"
      >
        <div className="textarea-ai-prompt-header">
          <h3 className="textarea-ai-prompt-title">AI 续写</h3>
          <button
            type="button"
            className="textarea-ai-prompt-close"
            aria-label="关闭"
            onClick={onCancel}
          >
            ✕
          </button>
        </div>
        <textarea
          ref={inputRef}
          className="textarea-ai-prompt-textarea"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="textarea-ai-prompt-footer">
          <button
            type="button"
            className="textarea-ai-prompt-btn textarea-ai-prompt-btn-cancel"
            onClick={onCancel}
          >
            取消
          </button>
          <button
            type="button"
            className="textarea-ai-prompt-btn textarea-ai-prompt-btn-confirm"
            onClick={() => onConfirm(value.trim())}
          >
            确定生成
          </button>
        </div>
      </div>
    </div>
  );
};