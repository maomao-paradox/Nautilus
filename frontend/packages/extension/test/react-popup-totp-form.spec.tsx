/**
 * @file test/react-popup-totp-form.spec.tsx
 * @description 添加令牌表单应同步展示，不能依赖 1s 计时器触发的重渲染
 */
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TOTPTokenPage } from "@nightingale/pages/popup/views/TOTPTokenPage";

vi.mock("@nightingale/services/api/totp-api", () => ({
  listTOTPAccounts: vi.fn().mockResolvedValue([]),
  getTOTPCode: vi.fn().mockResolvedValue({
    code: "123456",
    expiresAt: new Date(Date.now() + 30_000).toISOString(),
  }),
  createTOTPAccount: vi.fn().mockResolvedValue(undefined),
  deleteTOTPAccount: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("点击添加后表单立即出现", async () => {
  // 冻结计时器，排除 1s tick 触发的重渲染
  vi.useFakeTimers();
  render(<TOTPTokenPage />);
  await act(async () => {
    await Promise.resolve();
  });
  expect(document.querySelector(".token-form")).toBeNull();

  fireEvent.click(screen.getByTitle("添加"));
  expect(document.querySelector(".token-form")).not.toBeNull();

  fireEvent.click(screen.getByText("清空"));
  expect(document.querySelector(".token-form")).not.toBeNull();
});
