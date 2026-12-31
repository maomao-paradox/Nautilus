/**
 * textarea AI 小圆点：只负责扫描页面中的可填 textarea，
 * 并通过 portal 把圆点挂到每个 textarea 旁边（宿主网页文档层）。
 *
 * 与弹窗解耦：点击圆点只回调 onOpen(textarea)，弹窗的挂载与层级
 * 由 TextareaAIPanel 单独负责，避免圆点/弹窗共用同一层叠上下文。
 * 圆点样式注入 document.head（按钮位于宿主网页中，不经过 Shadow DOM）。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TextareaAIButton } from "./TextareaAIButton";
import { isTextareaCandidate } from "../text-utils/textarea-ai-utils";
import dotStyle from "@nightingale/assets/styles/textarea-ai-dot.scss?inline";

interface Props {
  /** 点击某个 textarea 旁的圆点时触发，由上层打开提示词弹窗 */
  onOpen: (textarea: HTMLTextAreaElement) => void;
  /** AI 生成进行中（透传给圆点展示 loading 态） */
  generating?: boolean;
}

const TextareaAIDots: React.FC<Props> = ({ onOpen, generating = false }) => {
  const [textareas, setTextareas] = useState<HTMLTextAreaElement[]>([]);
  const observerRef = useRef<MutationObserver | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  // onOpen 可能随渲染变化，用 ref 固定事件回调，避免圆点频繁重建
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  // 注入圆点样式到宿主文档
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

  const buttons = useMemo(
    () =>
      textareas.map((textarea) => {
        if (!textarea.parentElement) return null;
        return createPortal(
          <TextareaAIButton
            key={textarea as unknown as React.Key}
            textarea={textarea}
            generating={generating}
            onOpenDialog={() => onOpenRef.current(textarea)}
          />,
          textarea.parentElement,
        );
      }),
    [textareas, generating],
  );

  return <>{buttons}</>;
};

export default TextareaAIDots;
