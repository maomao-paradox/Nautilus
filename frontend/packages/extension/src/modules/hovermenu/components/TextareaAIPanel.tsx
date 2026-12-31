/**
 * textarea AI 弹窗层（独立于 TextSection 统一遮罩）。
 *
 * 为什么不与替换/留言弹窗共用同一个遮罩：
 * 后者渲染在 `#shadow-app-hovermenu` 模块容器内，而 AI 弹窗需要 portal 到
 * ShadowRoot 顶层；若两者处在同一 React 子树/层叠体系里，仅抬高弹窗 z-index
 * 会被父级 stacking context 压制。因此这里在 ShadowRoot 下创建一个与模块容器
 * 平级的专属高层宿主 `.textarea-ai-layer`，遮罩与弹窗都 portal 进该宿主，
 * 整体层级（z-index: 10000000）高于模块容器内的统一遮罩。
 *
 * 圆点本身由 TextareaAIDots 单独挂载在宿主网页的 textarea 旁。
 */
import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import TextareaAIDots from "./TextareaAIDots";
import { TextareaAIPromptDialog } from "./TextareaAIPromptDialog";
import { useTextareaAIFill } from "../text-utils/useTextareaAIFill";
import { loadAIConfig } from "@nightingale/service-worker/chrome-api/ai-config";
import { toast } from "@nightingale/document-api";

interface Props {
  /** 专属弹层宿主的挂载目标（生产环境为 widget 的 ShadowRoot） */
  root: ShadowRoot | HTMLElement;
}

interface DialogState {
  textarea: HTMLTextAreaElement;
  initialPrompt: string;
}

const LAYER_CLASS = "textarea-ai-layer";

const TextareaAIPanel: React.FC<Props> = ({ root }) => {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const { generating, fillTextareaElement } = useTextareaAIFill({
    loadAIConfig,
    toast,
  });

  // 在 root（ShadowRoot）下创建与模块容器平级的高层宿主。
  // 放在 effect 中创建，避免渲染期副作用在 StrictMode 双调用下泄漏节点。
  const [layerHost, setLayerHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const host = document.createElement("div");
    host.className = LAYER_CLASS;
    root.appendChild(host);
    setLayerHost(host);
    return () => {
      host.remove();
    };
  }, [root]);

  const openDialog = useCallback((textarea: HTMLTextAreaElement) => {
    setDialog({ textarea, initialPrompt: textarea.placeholder });
  }, []);

  const closeDialog = useCallback(() => setDialog(null), []);

  const handleConfirm = useCallback(
    async (prompt: string) => {
      if (!dialog) return;
      const { textarea } = dialog;
      setDialog(null);
      await fillTextareaElement(textarea, prompt);
    },
    [dialog, fillTextareaElement],
  );

  return (
    <>
      <TextareaAIDots onOpen={openDialog} generating={generating} />
      {dialog && layerHost &&
        createPortal(
          // 遮罩复用公共样式（背景/模糊/flex 居中），但位于独立高层宿主内
          <div
            className="hovermenu-overlay hovermenu-overlay--modal"
            onClick={(event) => {
              if (event.target === event.currentTarget) closeDialog();
            }}
          >
            <TextareaAIPromptDialog
              initialPrompt={dialog.initialPrompt}
              onCancel={closeDialog}
              onConfirm={handleConfirm}
            />
          </div>,
          layerHost,
        )}
    </>
  );
};

export default TextareaAIPanel;
