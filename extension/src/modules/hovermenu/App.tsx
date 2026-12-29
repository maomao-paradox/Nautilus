/**
 * Sidebar 应用主组件
 * @author Zero
 * @version v1.0.0
 * @license MIT
 */
import React, { useState, useEffect, useCallback } from "react";
import type { Tool } from "@/types";
import { bus } from "@/event/bus";
import HoverMenu from "./components/HoverMenu";
import "./styles/app.scss";

/** SidebarApp Props */
export interface SidebarAppProps {
  /** 工具列表 */
  tools?: Tool[];
  getContextTool?: (event: MouseEvent) => Tool | undefined;
  /** 布局方向（保留接口） */
  layout?: "vertical" | "horizontal" | "fold";
  /** 抽屉方向（保留接口） */
  drawerDirection?: "rtl" | "ltr" | "ttb" | "btt";
  /** 是否可见 */
  visible?: boolean;
}

/** 默认工具配置（与原 Vue 版结构等价，icon 用字符串标识） */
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
 * Sidebar 主组件
 * - 渲染 HoverMenu 和 SimpleCarousel
 * - 监听事件总线更新 tools
 * - 处理菜单项点击：优先 onClick，否则展开 carousel
 */
const SidebarApp: React.FC<SidebarAppProps> = ({
  tools,
  getContextTool,
  layout,
  drawerDirection,
  visible = true,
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
      // maLogger.log("接收到事件总线更新tools:", newTools);
    };
    // @ts-ignore
    bus.on("update:sidebar:tools", handleToolsUpdate);
    return () => {
      //@ts-ignore
      bus.off("update:sidebar:tools", handleToolsUpdate);
    };
  }, []);

  // 子项点击处理：收藏站点走面板，其它优先 tool.onClick，否则通知 background
  const handleClick = useCallback((it: Tool) => {
    maLogger.log("点击工具项:", it);
    if (it.onClick && typeof it.onClick === "function") {
      it.onClick();
      return;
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
    </>
  );
};

export default SidebarApp;
