/**
 * @file test/react-xhr-header.spec.tsx
 * @description 验证头部区域的调试日志开关显示与点击回调。
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { HeaderSection } from "@nightingale/pages/devtools/xhr/components/HeaderSection";

const baseProps = {
  isXhrEnabled: true,
  isXhrPatched: true,
  isLoading: false,
  rulesCount: 1,
  onRefresh: vi.fn(),
  onAddRule: vi.fn(),
  onClearAll: vi.fn(),
  onToggle: vi.fn(),
};

it("调试开关反映状态并在点击时触发回调", async () => {
  const onToggleDebug = vi.fn();
  const { rerender } = render(
    <HeaderSection {...baseProps} isDebugEnabled={false} onToggleDebug={onToggleDebug} />,
  );

  const debugSwitch = screen.getByRole("switch", { name: "调试日志" });
  expect(debugSwitch.getAttribute("aria-checked")).toBe("false");

  await userEvent.click(debugSwitch);
  expect(onToggleDebug).toHaveBeenCalledTimes(1);

  rerender(
    <HeaderSection {...baseProps} isDebugEnabled onToggleDebug={onToggleDebug} />,
  );
  expect(screen.getByRole("switch", { name: "调试日志" }).getAttribute("aria-checked")).toBe(
    "true",
  );
});
