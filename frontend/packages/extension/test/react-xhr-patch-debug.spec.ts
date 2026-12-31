/**
 * @file test/react-xhr-patch-debug.spec.ts
 * @description 验证页面脚本的调试日志开关：初始化时从 localStorage 读取，
 *              关闭时不产生任何控制台输出，开启后才打印分组日志。
 */
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it("初始化读取调试开关，关闭时静默、开启后输出日志", async () => {
  // 模拟上次会话已开启调试：脚本初始化阶段就应生效
  localStorage.setItem("XHR_DEBUG", "true");
  const groupCollapsed = vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
  vi.spyOn(console, "groupEnd").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});

  await import("@nightingale/sfs/xhr-patch");

  const manager = (window as unknown as { XHR_PATCH_MANAGER: any }).XHR_PATCH_MANAGER;
  expect(manager).toBeDefined();
  // 初始化日志（"首次加载，默认禁用XHR补丁"）说明开关在 init 已被读取并生效
  expect(groupCollapsed).toHaveBeenCalled();
  expect(manager.isDebugEnabled).toBe(true);

  // 关闭后不再有任何新日志，且状态写回 localStorage
  groupCollapsed.mockClear();
  manager.setDebugEnabled(false);
  expect(localStorage.getItem("XHR_DEBUG")).toBe("false");
  manager.applyPatch();
  expect(groupCollapsed).not.toHaveBeenCalled();

  // 重新开启后恢复输出
  manager.setDebugEnabled(true);
  manager.applyPatch();
  expect(groupCollapsed).toHaveBeenCalled();
});
