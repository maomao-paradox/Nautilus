import { afterEach, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { toast } from "@nightingale/document-api/toast";
import { ToastType } from "@shared/components/toast/main";

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  vi.useRealTimers();
  document.body.replaceChildren();
});

it("前一个提示退出期间触发新提示，不会被旧的清理定时器移除", () => {
  vi.useFakeTimers();
  act(() => {
    toast.show({
      message: "first",
      type: ToastType.Info,
      options: { duration: 1000 },
    });
  });
  expect(document.body.textContent).toContain("first");

  // 第一个提示完成展示与退场动画，已安排 300ms 后的清理任务
  act(() => {
    vi.advanceTimersByTime(1300);
  });
  // 旧定时器尚未触发时展示新提示
  act(() => {
    toast.show({
      message: "second",
      type: ToastType.Info,
      options: { duration: 1000 },
    });
  });
  act(() => {
    vi.advanceTimersByTime(300);
  });
  expect(document.body.textContent).toContain("second");

  // 第二个提示正常结束后仍能被清理
  act(() => {
    vi.advanceTimersByTime(1700);
  });
  expect(document.body.textContent).not.toContain("second");
});
