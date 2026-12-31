/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/dom-api/toast.ts
 * @date 2026-02-05T02:38:01.698Z
 */

import { createRoot, type Root } from "react-dom/client";
import Toast, { ToastType } from "@shared/components/toast/main";

let toastContainer: HTMLDivElement | null = null;
let toastRoot: Root | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | undefined;

interface ToastOptions {
  appendTo?: HTMLElement;
  duration?: number;
  onClose?: () => void;
}

// 仅清理当前 Toast；传入 expected 时避免旧定时器误清理新提示。
function clearCurrent(expected?: HTMLDivElement) {
  if (expected && toastContainer !== expected) return;
  if (cleanupTimer !== undefined) {
    clearTimeout(cleanupTimer);
    cleanupTimer = undefined;
  }
  toastRoot?.unmount();
  toastRoot = null;
  toastContainer?.remove();
  toastContainer = null;
}

export const toast = {
  show: ({
    message,
    type = ToastType.Success,
    options,
  }: {
    message: string;
    type: ToastType;
    options?: ToastOptions;
  }) => {
    // 清理旧 Toast 及其尚未执行的延迟清理任务
    clearCurrent();

    const container = document.createElement("div");
    toastContainer = container;
    options?.appendTo?.appendChild(container);

    toastRoot = createRoot(container);
    toastRoot.render(
      <Toast
        message={message}
        type={type}
        appendTo={options?.appendTo}
        duration={options?.duration}
        onClose={() => {
          options?.onClose?.();
          // 已被新提示替换时，不再影响当前提示
          if (toastContainer !== container) return;
          cleanupTimer = setTimeout(() => {
            cleanupTimer = undefined;
            clearCurrent(container);
          }, 300);
        }}
      />,
    );
  },

  success: (message: string, options?: ToastOptions) => {
    toast.show({ message, type: ToastType.Success, options });
  },

  error: (message: string, options?: ToastOptions) => {
    toast.show({ message, type: ToastType.Error, options });
  },

  warn: (message: string, options?: ToastOptions) => {
    toast.show({ message, type: ToastType.Warn, options });
  },

  info: (message: string, options?: ToastOptions) => {
    toast.show({ message, type: ToastType.Info, options });
  },
};
