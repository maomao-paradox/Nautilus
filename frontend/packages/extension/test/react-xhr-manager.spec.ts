import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useXhrManager } from "@nightingale/pages/devtools/xhr/hooks/useXhrManager";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it("没有 chrome 时加载示例并在内存中管理规则", async () => {
  vi.stubEnv("DEV", true);
  vi.stubGlobal("chrome", undefined);
  const { result } = renderHook(useXhrManager);
  // 预览初始：启用 + 有示例规则 → patched 必须为 true，否则状态文案会误报「规则为空」。
  expect(result.current.isXhrEnabled).toBe(true);
  expect(result.current.isXhrPatched).toBe(true);
  expect(result.current.rules[0]?.api).toBe("/api/demo/profile");

  const rule = { api: "/api/example" };
  await act(() => result.current.saveRule(rule));
  await act(() => result.current.refreshRules());
  expect(result.current.rules).toContainEqual(rule);
  await act(() => result.current.deleteRule(rule.api));
  // 仍剩示例规则，保持启用 → patched 仍为 true。
  expect(result.current.rules).toHaveLength(1);
  expect(result.current.isXhrPatched).toBe(true);
  await act(() => result.current.toggleXhrPatch());
  // 关闭开关后，即使有规则也不算已打补丁。
  expect(result.current.isXhrEnabled).toBe(false);
  expect(result.current.isXhrPatched).toBe(false);
  await act(() => result.current.clearAllRules());
  expect(result.current.rules).toEqual([]);
});

it("生产环境缺少 DevTools 时不注入示例", async () => {
  vi.stubEnv("DEV", false);
  vi.stubGlobal("chrome", {});
  const { result } = renderHook(useXhrManager);
  await act(() => result.current.saveRule({ api: "/api/example" }));
  expect(result.current.rules).toEqual([]);
  expect(result.current.isXhrEnabled).toBe(false);
});

it("真实 DevTools 环境仍优先读取页面数据", async () => {
  vi.stubEnv("DEV", true);
  const evaluate = vi.fn((expression: string, done: (result: unknown) => void) => {
    done(expression.includes("getStatus")
      ? { isEnabled: true, isPatched: true }
      : { "/api/real": { responseRules: [] } });
  });
  vi.stubGlobal("chrome", { devtools: { inspectedWindow: { eval: evaluate } } });
  const { result } = renderHook(useXhrManager);
  await waitFor(() => expect(result.current.rules).toEqual([{ api: "/api/real", responseRules: [] }]));
  expect(result.current.isXhrPatched).toBe(true);
  expect(evaluate).toHaveBeenCalledTimes(2);
});

it("预览模式切换调试开关并写入面板 localStorage，刷新后恢复", async () => {
  vi.stubEnv("DEV", true);
  vi.stubGlobal("chrome", undefined);
  const first = renderHook(useXhrManager);
  expect(first.result.current.isDebugEnabled).toBe(false);

  await act(() => first.result.current.toggleDebugMode());
  expect(first.result.current.isDebugEnabled).toBe(true);
  expect(localStorage.getItem("XHR_DEBUG")).toBe("true");

  // 模拟刷新页面：新的 hook 实例应从 localStorage 读回开关状态
  first.unmount();
  const second = renderHook(useXhrManager);
  expect(second.result.current.isDebugEnabled).toBe(true);

  await act(() => second.result.current.toggleDebugMode());
  expect(localStorage.getItem("XHR_DEBUG")).toBe("false");
});

it("真实环境从 getStatus 读取调试状态，并通过页面脚本切换", async () => {
  vi.stubEnv("DEV", true);
  const evaluate = vi.fn(
    (expression: string, done: (result: unknown) => void) => {
      if (expression.includes("setDebugEnabled")) {
        // 页面脚本回传最新布尔值
        done(expression.includes("setDebugEnabled(true)"));
        return;
      }
      done(
        expression.includes("getStatus")
          ? { isEnabled: true, isPatched: true, isDebugEnabled: true }
          : {},
      );
    },
  );
  vi.stubGlobal("chrome", {
    devtools: { inspectedWindow: { eval: evaluate } },
  });

  const { result } = renderHook(useXhrManager);
  await waitFor(() => expect(result.current.isDebugEnabled).toBe(true));

  await act(() => result.current.toggleDebugMode());
  expect(evaluate).toHaveBeenCalledWith(
    "window.XHR_PATCH_MANAGER.setDebugEnabled(false)",
    expect.any(Function),
  );
  expect(result.current.isDebugEnabled).toBe(false);
});
