/**
 * @file test/react-eye-care-modal.spec.tsx
 * @description 护眼弹窗组件：文案、倒计时渲染与归零自动关闭
 */
import { act, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import EyeCareModal from "@shared/components/eye-care/EyeCareModal";

afterEach(() => {
  vi.useRealTimers();
});

it("仅渲染文案与倒计时，不包含任何按钮", () => {
  vi.useFakeTimers();
  const onClose = vi.fn();

  const { container, unmount } = render(<EyeCareModal onClose={onClose} />);

  expect(container.textContent).toContain("护眼提醒");
  expect(container.textContent).toContain("已经连续看屏幕 15 分钟了");
  expect(container.textContent).toContain("秒后自动关闭");
  // 倒计时初始为 5
  expect(container.querySelector(".eye-care-countdown__number")?.textContent).toBe(
    "5",
  );
  expect(container.querySelectorAll("button").length).toBe(0);

  unmount();
});

it("倒计时每秒递减，5 秒后触发 onClose", () => {
  vi.useFakeTimers();
  const onClose = vi.fn();

  const { container } = render(<EyeCareModal onClose={onClose} />);

  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(container.querySelector(".eye-care-countdown__number")?.textContent).toBe(
    "4",
  );
  expect(onClose).not.toHaveBeenCalled();

  act(() => {
    vi.advanceTimersByTime(4000);
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("自定义倒计时秒数生效", () => {
  vi.useFakeTimers();
  const onClose = vi.fn();

  const { container } = render(
    <EyeCareModal countdownSeconds={3} onClose={onClose} />,
  );

  expect(container.querySelector(".eye-care-countdown__number")?.textContent).toBe(
    "3",
  );

  act(() => {
    vi.advanceTimersByTime(3000);
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});
