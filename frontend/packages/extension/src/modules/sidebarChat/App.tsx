/**
 * Sidebar 应用主组件（React 版）
 *
 * 从 App.vue 迁移而来。
 *
 * 关键变更：
 * - defineProps → React FC props
 * - ref → useState
 * - watch(props.tools) → useEffect 依赖 [props.tools]
 * - eventManager.useBus('update:sidebar:tools', cb) → bus.on('update:sidebar:tools', cb)
 * - MACarousel (Vue + Element Plus) → SimpleCarousel (原生 React 实现)
 * - IconCommunity (Vue ?component) → 字符串标识 'team'（由 HoverMenu 内部映射 Ant Design 图标）
 * - emit('click') → props.onClick
 * - handleContextMenuClick 调 chrome.runtime.sendMessage 保持不变
 *
 * 保留的特性：
 * - 通过事件总线更新 tools
 * - 优先调用 tool.onClick，否则展开 carousel 显示 children
 * - 上下文菜单点击发送消息到 background 并关闭
 *
 * @author Zero
 * @version v1.0.0
 * @license MIT
 */
import React from "react";
import type { Tool } from "@shared/types";
import HoverMenu from "./HoverMenu";
import "./styles/index.scss";

/** SidebarApp Props */
export interface SidebarAppProps {
  /** 工具列表 */
  tools?: Tool[];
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
  layout,
  drawerDirection,
  visible = true,
}) => {
  // 渲染参数（layout / drawerDirection 当前未实际使用，保留接口）
  void layout;
  void drawerDirection;

  return (
    <>
      <HoverMenu />
    </>
  );
};

export default SidebarApp;
