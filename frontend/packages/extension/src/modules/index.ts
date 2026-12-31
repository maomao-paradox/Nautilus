/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/modules/index.ts
 * @date 2026-02-05T02:38:01.689Z
 */

import { ModuleConfigMap } from "@shared/types";

export const defaultSidebarBrandColor = "#ff0dc5";

export const normalizeSidebarBrandColor = (color: unknown): string =>
  typeof color === "string" && /^#[\da-f]{6}$/i.test(color)
    ? color.toLowerCase()
    : defaultSidebarBrandColor;

export const defaultModuleConfigs: ModuleConfigMap = {
  pianoEffect: {
    id: "pianoEffect",
    name: "钢琴音效",
    type: "effect",
    enabled: false,
  },

  weather: {
    id: "weather",
    name: "沉浸式雨天",
    type: "effect",
    enabled: false,
  },

  hovermenu: {
    id: "hovermenu",
    name: "轮盘菜单",
    type: "sidebar",
    enabled: false,
    options: { brandColor: defaultSidebarBrandColor },
  },

  sidebarChat: {
    id: "sidebarChat",
    name: "侧边聊天栏",
    type: "sidebar",
    enabled: false,
  },

  godMode: {
    id: "godMode",
    name: "God Mode",
    type: "effect",
    enabled: false,
  },
};

export const resolveHovermenuConfig = (config: ModuleConfigMap) => {
  // 新旧配置不合并；仅在没有主题色时沿用旧文本工具的颜色。
  const current = config.hovermenu ?? config.sidebarTools;
  return {
    ...(current ?? defaultModuleConfigs.hovermenu),
    id: "hovermenu",
    options: {
      ...current?.options,
      brandColor: normalizeSidebarBrandColor(
        current?.options?.brandColor ??
          config.textSelectionToolbar?.options?.brandColor,
      ),
    },
  };
};

const retiredAppDomains = new Set([
  "floatingball",
  "menu",
  "textSelectionToolbar",
]);

export const resolveAppDomains = (override?: string): string[] => {
  const configured = override?.split(",") ?? Object.keys(defaultModuleConfigs);
  // 本地环境覆盖也不能重新注册已退役的模块；广告拦截始终加载。
  const active = configured
    .map((name) => name.trim())
    .map((name) => (name === "sidebarTools" ? "hovermenu" : name))
    .filter((name) => name && !retiredAppDomains.has(name));
  return [...new Set([...active, "adBlocker"])];
};
