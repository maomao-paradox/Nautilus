/** textarea 旁的 AI 填充圆点按钮，状态来自 textarea 上的 data 属性。 */
import React, { useEffect, useState } from "react";
import {
  getTextareaState,
  type TextareaAIState,
} from "../text-utils/textarea-ai-utils";

interface Props {
  textarea: HTMLTextAreaElement;
  generating: boolean;
  onOpenDialog: () => void;
}

const STATE_LABEL: Record<TextareaAIState, string> = {
  pending: "等待生成",
  generating: "AI 正在填写此 textarea",
  filled: "AI 已填入",
  skipped: "已跳过",
  error: "生成失败",
};

export const TextareaAIButton: React.FC<Props> = ({
  textarea,
  generating,
  onOpenDialog,
}) => {
  const [state, setState] = useState<TextareaAIState | null>(() =>
    getTextareaState(textarea),
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setState(getTextareaState(textarea));
    });
    observer.observe(textarea, {
      attributes: true,
      attributeFilter: ["data-ma-textarea-ai-state"],
    });
    return () => observer.disconnect();
  }, [textarea]);

  const dotState = generating ? "generating" : state ?? "idle";
  const label = generating
    ? STATE_LABEL.generating
    : state
      ? STATE_LABEL[state]
      : "使用 AI 填写此 textarea";

  return (
    <button
      type="button"
      className="textarea-ai-dot"
      data-state={dotState}
      title={label}
      aria-label={label}
      disabled={generating}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!generating) onOpenDialog();
      }}
    />
  );
};