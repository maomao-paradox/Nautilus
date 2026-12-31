/**
 * HoverMenu - 侧边悬浮菜单（React 版）
 *
 * 从 HoverMenu.vue 迁移而来。
 *
 * 关键变更：
 * - defineProps → React FC props
 * - ref → useRef
 * - emit('click') → props.onClick
 * - eventManager.useBus({ show, hide }) → bus.on('show'/'hide')
 *   注：原 Vue 代码传对象非 Map，实际未注册成功，React 版修正为正确注册
 * - eventManager.useListener('keydown', handler) → window.addEventListener('keydown')
 *   注：原 Vue 代码 target 传错（'keydown' 字符串），React 版修正为 window
 * - onMounted/onUnmounted → useEffect
 * - IconCommunity (?component) → Ant Design 图标（TeamOutlined）
 *
 * 保留的特性：
 * - dock 的 hover/active 状态切换动画
 * - miku-trigger 滑出动画
 * - 点击 trigger 切换 MikuChatWindow 显示
 *
 * @author Zero
 * @version v1.0.0
 * @license MIT
 */
import React, { useState, useRef, useEffect, useCallback } from "react";
import type { Tool } from "@shared/types";
import { bus } from "@nightingale/event/bus";
import MikuChatWindow from "./MikuChatWindow";
import { useMikuImageSrc } from "./useMikuMood";
import "./styles/hover-menu.scss";
/**
 * 侧边悬浮菜单组件
 * - 包含 Miku trigger 图片和 dock 菜单容器
 * - 点击 trigger 切换 MikuChatWindow 显示
 * - 监听 bus 的 show/hide 事件控制 dock 的 active 状态
 * - 监听 Ctrl+Q 快捷键切换 dock 的 hover 状态
 */
const HoverMenu: React.FC = () => {
  // 控制 dock 的 active 状态（用于触发 dock-cell 滑出动画）
  const [isActive, setIsActive] = useState(false);
  // Miku trigger 是否可见
  const [mikuTriggerVisible, setMikuTriggerVisible] = useState(false);
  // Miku 对话窗口是否可见
  const [mikuChatVisible, setMikuChatVisible] = useState(false);

  const dockRef = useRef<HTMLDivElement>(null);

  // Miku 图片资源 —— 随 AI 当前心情切换（生气时换 miku_angry）
  const mikuSrc = useMikuImageSrc();

  // 显示整个菜单
  const show = useCallback(() => {
    dockRef.current?.classList.add("active");
    setIsActive(true);
  }, []);

  // 隐藏整个菜单
  const hide = useCallback(() => {
    dockRef.current?.classList.remove("active");
    setIsActive(false);
  }, []);

  // 切换 Miku 对话窗口
  const toggleMikuChat = useCallback(() => {
    setMikuTriggerVisible((prev) => !prev);
    setMikuChatVisible((prev) => !prev);
  }, []);

  //   // 切换 Miku 对话窗口 —— 改为打开侧边栏并跳到 chat tab
  // const openMikuChatInSidepanel = useCallback(() => {
  //   useFloatingballStore.getState().toggleSidepanel(true, "chat");
  // }, []);

  // 注册 bus 事件 + keydown 监听
  useEffect(() => {
    bus.on("show", show);
    bus.on("hide", hide);

    // 处理 Ctrl+Q 快捷键：切换 dock 的 hover 状态
    const handleKeyDown = (event: KeyboardEvent) => {
      maLogger.log("Key pressed:", event.key, "ctrlKey:", event.ctrlKey);
      if (event.ctrlKey && event.key.toLowerCase() === "q") {
        event.preventDefault();
        dockRef.current?.classList.toggle("hover");
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      bus.off("show", show);
      bus.off("hide", hide);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [show, hide]);

  // 模拟 Vue onMounted：先显示 trigger，100ms 后 show，500ms 后 hide
  useEffect(() => {
    setMikuTriggerVisible(true);

    const showTimer = window.setTimeout(() => {
      show();
    }, 100);

    const hideTimer = window.setTimeout(() => {
      hide();
    }, 500);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [show, hide]);

  return (
    <>
      <div
        ref={dockRef}
        className={`dock ${isActive ? "active" : ""}`}
        style={{ position: "fixed", right: 0, top: "50%" }}
      >
        {mikuTriggerVisible && (
          <div
            className="miku-trigger"
            aria-label="打开 Miku 对话"
            style={{
              position: "absolute",
              right: "-84px",
              width: "126px",
              height: "auto",
            }}
            onClick={(e) => {
              e.stopPropagation();
              toggleMikuChat();
              // openMikuChatInSidepanel();
            }}
          >
            <img
              src={mikuSrc}
              alt="Miku trigger"
              aria-hidden="true"
              width="100%"
            />
          </div>
        )}
      </div>

      {mikuChatVisible && <MikuChatWindow onClose={toggleMikuChat} />}
    </>
  );
};

export default HoverMenu;
