/**
 * @file test/react-sidebar-tools-update.spec.ts
 * @description 验证侧边栏工具更新入口：模块标识解析、旧标识兼容、
 *              iframe 跳过、模块未就绪时返回 false。
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { appModules } from "@nightingale/config";
import { appConfigKey } from "@nightingale/config/const";
import { createMessageHandlers } from "@nightingale/content/runtime/message-handlers";
import { createModuleManager, type ContentModuleManager } from "@nightingale/content/runtime/module-manager";
import type { PageTools } from "@nightingale/content/runtime/page-tools";
import { ESMModuleLoader } from "@nightingale/document-api/esm-module-loader";
import { defaultModuleConfigs, resolveAppDomains } from "@nightingale/modules";
import { usePluginManager } from "@nightingale/pages/popup/composables/usePluginManager";
import type { Tool } from "@shared/types";
import {
  findSidebarInstance,
  getSidebarFlag,
  updateSidebarTools,
} from "@nightingale/content/runtime/sidebar-tools";

/** 构造最小页面上下文：默认 self === top（主页面），模块按标识取用 */
const makeCtx = (
  modules: Record<string, unknown>,
  isIframe = false,
): AppContext => {
  const win = {};
  const ctx = {
    self: win,
    top: isIframe ? {} : win, // 与 self 不同即视为 iframe
    gmod: (flag: string) => modules[flag],
  };
  return ctx as unknown as AppContext;
};

const tools: Tool[] = [{ id: "t1", label: "工具1" }];

describe("sidebar-tools", () => {
  it("标识由配置生成，不是写死的旧名字", () => {
    expect(getSidebarFlag()).toBe("__APP_HOVERMENU");
  });

  it("优先命中新标识的模块实例", () => {
    const updateTools = vi.fn();
    const ctx = makeCtx({ __APP_HOVERMENU: { updateTools } });

    expect(findSidebarInstance(ctx)).toEqual({ updateTools });
  });

  it("新标识缺失时兼容旧标识", () => {
    const updateTools = vi.fn();
    const ctx = makeCtx({ __MODULE_SIDEBAR: { updateTools } });

    expect(findSidebarInstance(ctx)).toEqual({ updateTools });
  });

  it("实例就绪时把工具交给 updateTools（支持轮询等待）", async () => {
    const updateTools = vi.fn();
    // 第二次探测才就绪：验证轮询能等到实例出现
    let probes = 0;
    const ctx = {
      self: {},
      top: {},
      gmod: () => {
        probes += 1;
        return probes > 1 ? { updateTools } : undefined;
      },
    } as unknown as AppContext;
    (ctx as any).top = (ctx as any).self;

    const ok = await updateSidebarTools(ctx, tools, {
      attempts: 3,
      interval: 1,
    });

    expect(ok).toBe(true);
    expect(updateTools).toHaveBeenCalledWith(tools);
  });

  it("iframe 内直接跳过，不触碰实例", async () => {
    const updateTools = vi.fn();
    const ctx = makeCtx({ __APP_HOVERMENU: { updateTools } }, true);

    const ok = await updateSidebarTools(ctx, tools, {
      attempts: 2,
      interval: 1,
    });

    expect(ok).toBe(false);
    expect(updateTools).not.toHaveBeenCalled();
  });

  it("模块始终未就绪时返回 false", async () => {
    const ctx = makeCtx({});
    const ok = await updateSidebarTools(ctx, tools, {
      attempts: 2,
      interval: 1,
    });

    expect(ok).toBe(false);
  });
});

describe("hovermenu 存储配置迁移", () => {
  const sidebarTools = {
    ...defaultModuleConfigs.hovermenu,
    id: "sidebarTools",
    enabled: true,
    options: { textareaAI: false, customOption: "保留" },
  };
  const textSelectionToolbar = {
    ...sidebarTools,
    id: "textSelectionToolbar",
    options: { brandColor: "#ABCDEF" },
  };
  const legacyConfig = { sidebarTools, textSelectionToolbar };
  const migratedOptions = { ...sidebarTools.options, brandColor: "#abcdef" };
  const hovermenu = {
    ...defaultModuleConfigs.hovermenu,
    enabled: false,
    options: { brandColor: "#123456" },
  };

  it("运行时用旧配置启用新模块，同时尊重新键的显式禁用", async () => {
    const instance = { enable: vi.fn(), disable: vi.fn() };
    const load = vi.spyOn(ESMModuleLoader.prototype, "load").mockResolvedValue(instance);
    const manager = createModuleManager(window as unknown as AppContext, () => true);

    try {
      await manager.applyConfig(legacyConfig);
      expect(load).toHaveBeenCalledWith(appModules.get("hovermenu"), migratedOptions);
      expect(instance.enable).toHaveBeenCalledWith(migratedOptions);

      await manager.applyConfig({ ...legacyConfig, hovermenu });
      expect(instance.enable).toHaveBeenCalledTimes(1);
      expect(instance.disable).toHaveBeenCalledOnce();
    } finally {
      load.mockRestore();
    }
  });

  it("Popup 读取完整旧配置，保存时只写新键，且新键优先", async () => {
    const { result, unmount } = renderHook(usePluginManager);

    try {
      await chrome.storage.local.set({ [appConfigKey]: legacyConfig });
      await act(() => result.current.loadPluginConfigs());
      expect(result.current.pluginConfigs.hovermenu).toEqual({
        ...sidebarTools, id: "hovermenu", options: migratedOptions,
      });

      await result.current.savePluginConfigs(result.current.pluginConfigs);
      const saved = (await chrome.storage.local.get(appConfigKey))[appConfigKey];
      expect(saved.hovermenu).toEqual(result.current.pluginConfigs.hovermenu);
      expect(saved).not.toHaveProperty("sidebarTools");

      await chrome.storage.local.set({ [appConfigKey]: { ...legacyConfig, hovermenu } });
      await act(() => result.current.loadPluginConfigs());
      expect(result.current.pluginConfigs.hovermenu).toEqual(hovermenu);
    } finally {
      unmount();
      await chrome.storage.local.remove(appConfigKey);
    }
  });
});

describe("模块注册与工具更新消息", () => {
  it("默认注册和环境覆盖均不包含退役模块", () => {
    expect(resolveAppDomains()).toEqual([
      "pianoEffect", "weather", "hovermenu", "sidebarChat", "godMode", "adBlocker",
    ]);
    expect(resolveAppDomains("floatingball, menu, textSelectionToolbar, hovermenu,mcp")).toEqual([
      "hovermenu", "mcp", "adBlocker",
    ]);
    expect(resolveAppDomains("menu,floatingball,textSelectionToolbar")).toEqual(["adBlocker"]);
  });

  it("兼容旧环境值，且新旧值不会重复注册", () => {
    expect(resolveAppDomains(" sidebarTools ,sidebarChat")).toEqual([
      "hovermenu", "sidebarChat", "adBlocker",
    ]);
    expect(resolveAppDomains("sidebarTools,hovermenu")).toEqual(["hovermenu", "adBlocker"]);
    expect(appModules.get("hovermenu")?.flag).toBe("__APP_HOVERMENU");
    expect(appModules.has("sidebarTools")).toBe(false);
  });

  const makeHandlers = (instance: Record<string, unknown>) => {
    const getOrLoadModule = vi.fn().mockResolvedValue(instance);
    const updateModuleTools = vi.fn().mockResolvedValue(true);
    const manager = { getOrLoadModule, updateModuleTools } as unknown as ContentModuleManager;
    const handlers = createMessageHandlers(makeCtx({}), manager, {} as PageTools);
    return { handlers, getOrLoadModule, updateModuleTools };
  };

  it("文本工具消息仅调用 hovermenu 的专用更新方法", async () => {
    const updateTextTools = vi.fn();
    const updateTools = vi.fn();
    const { handlers, getOrLoadModule, updateModuleTools } = makeHandlers({ updateTextTools, updateTools });
    const sendResponse = vi.fn();

    await handlers.UPDATE_TOOLBAR_TOOLS({ tools }, sendResponse);

    expect(getOrLoadModule).toHaveBeenCalledWith("hovermenu");
    expect(updateTextTools).toHaveBeenCalledWith(tools);
    expect(updateTools).not.toHaveBeenCalled();
    expect(updateModuleTools).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith({ success: true, msg: "文本工具已更新" });
  });

  it("缺少专用方法时不会回退，侧边工具消息则沿用原有更新入口", async () => {
    const updateTools = vi.fn();
    const { handlers, updateModuleTools } = makeHandlers({ updateTools });
    const sendResponse = vi.fn();

    await handlers.UPDATE_TOOLBAR_TOOLS({ tools }, sendResponse);

    expect(updateTools).not.toHaveBeenCalled();
    expect(updateModuleTools).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({ success: false }));

    await handlers.UPDATE_SIDEBAR_TOOLS({ tools }, sendResponse);

    expect(updateModuleTools).toHaveBeenCalledWith("hovermenu", tools);
    expect(sendResponse).toHaveBeenLastCalledWith({ success: true, msg: "侧边栏工具已更新" });
  });
});
