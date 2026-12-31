/**
 * hovermenu 唯一 React 应用入口（轮盘菜单 + 文本工具面板）。
 *
 * 合并后旧 textSelectionToolbar 的 TextSection 不再独立创建 React root，
 * 而是作为本组件的子树挂载；面板命令通过 onPanelsReady 回传给模块入口。
 * 样式统一由 index.ts 以 ?inline 注入 Shadow DOM，这里不再侧载 SCSS，
 * 避免 Vite 生成 <link> 导致 chrome-extension 相对路径失败。
 * @author Zero / Vivy
 * @version v2.0.0
 * @license MIT
 */
import React, { useState, useEffect, useCallback } from "react";
import type { Tool } from "@shared/types";
import { bus } from "@nightingale/event/bus";
import HoverMenu from "./components/HoverMenu";
import TextSection from "./components/TextSection";
import type { TextPanelActions } from "./components/TextSection";

/** Hovermenu App Props */
export interface SidebarAppProps {
  /** 工具列表 */
  tools?: Tool[];
  /** 在右键按下时捕获选区并生成文本工具组 */
  getContextTool?: (event: MouseEvent) => Tool | undefined;
  /** 布局方向（保留接口） */
  layout?: "vertical" | "horizontal" | "fold";
  /** 抽屉方向（保留接口） */
  drawerDirection?: "rtl" | "ltr" | "ttb" | "btt";
  /** 是否可见 */
  visible?: boolean;
  /** 是否启用 textarea AI 圆点与提示词弹窗 */
  textareaAI?: boolean;
  /** AI 提示词弹窗的 portal 目标（Shadow DOM） */
  shadowRoot?: ShadowRoot | HTMLElement | null;
  /** TextSection 面板命令句柄就绪/卸载回调 */
  onPanelsReady?: (actions: TextPanelActions | null) => void;
}

/** 默认工具配置（与原 Vue 版结构等价，icon 用组件标识） */
const DEFAULT_TOOLS: Tool[] = [
  {
    id: "zero",
    label: "关于",
    icon: "team",
    color: "#0ee732ff",
    children: [
      {
        id: "hello",
        label: "你好~",
        icon: "team",
        color: "#0ee732ff",
      },
    ],
  },
];

/**
 * hovermenu 主组件
 * - 渲染 HoverMenu 轮盘与 TextSection 文本面板（同一棵 React 树）
 * - 监听事件总线更新 tools
 * - 处理菜单项点击：优先 onClick，否则通知 background
 */
const SidebarApp: React.FC<SidebarAppProps> = ({
  tools,
  getContextTool,
  layout,
  drawerDirection,
  visible = true,
  textareaAI = true,
  shadowRoot = null,
  onPanelsReady,
}) => {
  // 本地 tools 副本（可通过事件总线更新）
  const [localTools, setLocalTools] = useState<Tool[]>(tools || DEFAULT_TOOLS);

  // 监听 props.tools 变化，同步到 localTools
  useEffect(() => {
    // 传入了就跟随（包含空数组 = 上游主动清空），避免只增不减的陈旧列表
    if (tools) {
      setLocalTools([...tools]);
    }
  }, [tools]);

  // 监听事件总线上的 tools 更新事件
  useEffect(() => {
    const handleToolsUpdate = (newTools: Tool[]) => {
      setLocalTools([...newTools]);
    };
    // @ts-ignore bus 事件名为字符串，类型定义尚未覆盖
    bus.on("update:sidebar:tools", handleToolsUpdate);
    return () => {
      // @ts-ignore
      bus.off("update:sidebar:tools", handleToolsUpdate);
    };
  }, []);

  // 子项点击处理：收藏站点走面板，其它优先 tool.onClick，否则通知 background
  const handleClick = useCallback((it: Tool) => {
    maLogger.log("点击工具项:", it);
    if (it.onClick && typeof it.onClick === "function") {
      try {
        it.onClick();
      } catch (error) {
        maLogger.error("工具执行失败:", error);
      }
    }
    chrome.runtime.sendMessage({
      type: "CONTEXT_MENU_CLICK",
      payload: {
        itemId: it.id,
        itemLabel: it.label,
      },
      target: "background",
    });
  }, []);

  // 稳定的面板句柄回调，避免每次重渲染都触发 null/注册抖动
  const handlePanelsReady = useCallback(
    (actions: TextPanelActions | null) => onPanelsReady?.(actions),
    [onPanelsReady],
  );

  // 渲染参数（layout / drawerDirection 当前未实际使用，保留接口）
  void layout;
  void drawerDirection;

  return (
    <>
      <HoverMenu
        items={localTools}
        getContextTool={getContextTool}
        visible={visible}
        onClick={handleClick}
      />
      <TextSection
        textareaAI={textareaAI}
        root={shadowRoot}
        ref={handlePanelsReady}
      />
    </>
  );
};

export default SidebarApp;
