/**
 * @file src/content/runtime/sidebar-tools.ts
 * @description 侧边栏工具更新的统一入口。
 *
 * 各业务域脚本（mria / radius / teach / alweb / portainer）都需要把工具
 * 推给页面上的侧边栏模块。这里收敛三件事，避免每个域各写一份而踩同样的坑：
 * 1. 模块实例标识由 config 统一生成，禁止写死（模块改名后会取不到实例）；
 * 2. 同帧直接调用实例方法，不依赖 chrome.runtime 消息（content script 之间投递不可靠）；
 * 3. 模块异步加载未就绪时做有界轮询等待，避免首次更新丢失。
 */
import { appModules } from "@nightingale/config";
import type { Tool } from "@shared/types";

/** 侧边栏模块名，与 config 中的 appModules key 对应 */
const SIDEBAR_MODULE_NAME = "hovermenu";

/** 旧版注册标识，兼容仍在使用旧标识的页面上下文 */
const LEGACY_SIDEBAR_FLAG = "__MODULE_SIDEBAR";

/**
 * 获取侧边栏模块在页面上下文中的注册标识（__APP_<NAME>）。
 * 从配置读取而非写死，模块改名后仍然可用。
 */
export const getSidebarFlag = (): string =>
  appModules.get(SIDEBAR_MODULE_NAME)?.flag ?? "__APP_HOVERMENU";

/**
 * 定位页面上下文里的侧边栏模块实例。
 * 优先使用新标识，取不到时回退旧标识。
 */
export const findSidebarInstance = (ctx: AppContext): any =>
  ctx.gmod(getSidebarFlag()) || ctx.gmod(LEGACY_SIDEBAR_FLAG);

/** updateSidebarTools 的可选参数 */
export interface UpdateSidebarToolsOptions {
  /** 最多尝试次数，默认 20 次 */
  attempts?: number;
  /** 每次重试间隔（ms），默认 150ms */
  interval?: number;
}

/**
 * 更新侧边栏工具列表。
 * @returns 是否成功把更新交给侧边栏实例
 */
export const updateSidebarTools = async (
  ctx: AppContext,
  tools: Tool[],
  options: UpdateSidebarToolsOptions = {},
): Promise<boolean> => {
  // 只在主页面更新，iframe 内不重复注入
  if (ctx.self !== ctx.top) return false;

  const { attempts = 20, interval = 150 } = options;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const instance = findSidebarInstance(ctx);
    if (instance && typeof instance.updateTools === "function") {
      instance.updateTools(tools);
      return true;
    }
    // 首次未就绪时等待模块加载完成（默认 150ms × 20 ≈ 3s）
    await new Promise((resolve) => setTimeout(resolve, interval));
  }

  return false;
};
