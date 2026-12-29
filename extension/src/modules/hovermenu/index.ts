/**
 * @author 不可以是我吗
 * @version v1.8.0
 * @license MIT
 * @sequence X
 * @file src/modules/sidebar/index.ts
 * @date 2026-02-05T02:38:01.692Z
 *
 * Sidebar 应用入口（React 版）
 * 从 Vue 版 index.ts 迁移而来
 *
 */

import React from "react";
import { createRoot, type Root } from "react-dom/client";
import SidebarApp from "./App";
import type { Tool, AppModule, Bookmark } from "@/types";
import { getModuleContainer, injectStyles } from "@/document-api";
import { refreshShadowContext, shadowContext } from "@/document-api";
import { bus } from "@/event/bus";
import { IconDocument, IconBookmark } from "@/assets/icons";
import { BookmarkStorage } from "@/services/bookmarkStorage";

// 通过 ?inline 导入聚合 SCSS 为字符串
import sidebarStyles from "./styles/app.scss?inline";
import TextFeatures from "./text-utils";
import { getSelectionSnapshot } from "./selection";
import { normalizeSidebarBrandColor } from "@/modules";

declare interface SideBarOptions {
  layout?: "vertical" | "horizontal" | "fold";
  tools?: Tool[];
  visible?: boolean;
  brandColor?: string;
  textareaAI?: boolean;
}

class SideBar implements AppModule {
  _ctx: AppContext;
  _root: Root | null = null;
  _instance: any | null = null;
  _container: HTMLElement | null = null;
  readonly _name = "hovermenu";
  isInjected: boolean = false;
  visible: boolean = false;
  isEnabled: boolean = false;
  stylesInjected: boolean = false;

  // 普通工具和文本子项独立更新，互不覆盖。
  private customTools: Tool[];
  private readonly textFeatures = new TextFeatures();
  private textOptions: Pick<SideBarOptions, "brandColor" | "textareaAI">;
  private readonly getContextTool = (event: MouseEvent): Tool | undefined => {
    const selection = getSelectionSnapshot(event, null);
    return selection ? this.textFeatures.createToolGroup(selection) : undefined;
  };

  public updateTextTools(tools: Tool[]): void {
    this.textFeatures.updateTools(tools);
  }

  // 自定义事件
  private loadSidebarEvent: CustomEvent;
  private unloadSidebarEvent: CustomEvent;

  constructor(ctx: AppContext, options?: SideBarOptions) {
    this._ctx = ctx;
    this.textOptions = {
      brandColor: options?.brandColor,
      textareaAI: options?.textareaAI,
    };
    // 初始化自定义工具配置
    // 注：原 Vue 版直接使用 IconDocument（?component svg），React 版保留引用但实际渲染由 HoverMenu 内部图标映射处理
    this.visible = options?.visible || false;
    this.customTools = options?.tools || [
      {
        id: "1",
        label: "关于",
        icon: IconDocument,
        color: "#409eff",
        children: [{ id: "hello", label: "hello~", icon: IconDocument }],
      },
    ];

    // 初始化自定义事件
    this.loadSidebarEvent = new CustomEvent("load-sidebar", {
      detail: { message: "Hello, World!" },
      bubbles: true,
      cancelable: true,
    });

    this.unloadSidebarEvent = new CustomEvent("unload-sidebar", {
      detail: { message: "Hello, World!" },
      bubbles: true,
      cancelable: true,
    });
  }

  /**
   * 将书签转换为工具格式
   */
  private async convertBookmarksToTools(): Promise<Tool[]> {
    try {
      const bookmarks = await BookmarkStorage.getBookmarks();

      // 按时间倒序排序
      bookmarks.sort((a, b) => b.timestamp - a.timestamp);

      // 转换为工具格式
      const bookmarkTools: Tool[] = bookmarks.map((bookmark: Bookmark) => ({
        id: `bookmark-${bookmark.id}`,
        label:
          bookmark.text.length > 30
            ? bookmark.text.substring(0, 28) + "..."
            : bookmark.text,
        icon: IconBookmark,
        color: "#f59e0b",
        details: new Date(bookmark.timestamp).toLocaleString(),
        onClick: () => this.openBookmark(bookmark),
      }));

      return bookmarkTools;
    } catch (error) {
      maLogger.error("转换书签失败:", error);
      return [];
    }
  }

  /**
   * 打开书签
   */
  private openBookmark(bookmark: Bookmark): void {
    chrome.runtime.sendMessage({
      type: "OPEN_BOOKMARK",
      payload: bookmark,
      target: "background",
    });
  }

  /**
   * 加载并更新书签工具
   */
  private async loadBookmarkTools(): Promise<void> {
    try {
      const bookmarkTools = await this.convertBookmarksToTools();

      // 更新工具列表，保留原有工具并添加书签
      const updatedTools = [
        ...this.customTools.filter((tool) => tool.id !== "bookmarks"),
        {
          id: "bookmarks",
          label: "书签",
          icon: IconBookmark,
          color: "#f59e0b",
          children: bookmarkTools,
        },
      ];

      this.updateTools(updatedTools);
    } catch (error) {
      maLogger.error("加载书签工具失败:", error);
    }
  }

  /**
   * 获取加载事件
   */
  public getLoadEvent(): CustomEvent {
    return this.loadSidebarEvent;
  }

  /**
   * 获取卸载事件
   */
  public getUnloadEvent(): CustomEvent {
    return this.unloadSidebarEvent;
  }

  /**
   * 设置事件监听器
   */
  private setupEventListeners(): void {
    // 原 Vue 版的 load-sidebar / unload-sidebar 监听被注释，保留空实现
  }

  /**
   * 注入侧边工具栏到页面
   */
  public async inject(options?: SideBarOptions): Promise<void> {
    try {
      // 只有在主页面才注入侧边工具栏
      if (window.self !== window.top) {
        maLogger.log("不是主页面，不注入侧边工具栏");
        return;
      }

      // 确保 DOM 准备好
      // await this.waitForBodyReady();
      if (!this.isEnabled) return;

      // 如果已经注入，则不重复注入（包含同时等待 body 的启用调用）。
      if (this._root && this._container) {
        // 已挂载时不能再建根，但上游传入的新工具必须同步给已渲染的组件
        if (options?.tools && options.tools.length > 0) {
          this.updateTools(options.tools);
        }
        return;
      }

      // 10次重试（每次间隔100ms）
      await refreshShadowContext();

      // 注入聚合 SCSS（?inline 导入的字符串）
      if (!shadowContext.shadowRoot)
        throw new Error("ShadowRoot 定位失败，请联系开发者");
      if (!this.stylesInjected) {
        injectStyles(shadowContext.shadowRoot, sidebarStyles);
        this.stylesInjected = true;
      }

      this._container = getModuleContainer(
        shadowContext.shadowRoot,
        this._name,
      );

      // 设置事件监听器
      this.setupEventListeners();

      // 卸载旧的 React root
      if (this._root) {
        this._root.unmount();
        this._root = null;
      }

      // 创建 React root 并渲染 App
      const { tools, visible = this.visible } = options || {};
      this._root = createRoot(this._container);
      this.isInjected = true;
      this._root.render(
        React.createElement(SidebarApp, {
          tools: tools || this.customTools,
          getContextTool: this.getContextTool,
          visible,
        }),
      );
    } catch (error) {
      maLogger.error("注入侧边工具栏失败:", error);
    }
  }

  /**
   * 等待 document.body 准备好
   */
  private async waitForBodyReady(): Promise<void> {
    if (document.body) return;
    await new Promise<void>((resolve) => {
      const check = () =>
        document.body ? resolve() : requestAnimationFrame(check);
      check();
    });
  }

  /**
   * 启用侧边工具栏
   */
  public async enable(options?: SideBarOptions): Promise<void> {
    if (window.self !== window.top) return;
    this.isEnabled = true;
    this.textOptions = {
      brandColor: options?.brandColor ?? this.textOptions.brandColor,
      textareaAI: options?.textareaAI ?? this.textOptions.textareaAI,
    };
    try {
      const wasMounted = Boolean(this._root);
      if (!wasMounted) await this.inject({ visible: true });
      if (!this.isEnabled || !this._root) return;
      const brandColor = normalizeSidebarBrandColor(
        this.textOptions.brandColor,
      );
      this._container?.style.setProperty("--sidebar-brand-color", brandColor);
      this.textFeatures.enable(this._ctx, { ...this.textOptions, brandColor });
      if (!wasMounted) window.dispatchEvent(this.loadSidebarEvent);
    } catch (error) {
      maLogger.error("启用侧边工具栏失败:", error);
    }
  }

  /**
   * 禁用侧边工具栏
   */
  public disable(): void {
    try {
      this.isEnabled = false;
      // 直接卸载轮盘，确保全局右键手势监听也随之解绑。
      this._root?.unmount();
      this._root = null;
      this._container?.remove();
      this._container = null;
      this.isInjected = false;
      this.textFeatures.disable();
      window.dispatchEvent(this.unloadSidebarEvent);
    } catch (error) {
      maLogger.error("禁用侧边工具栏失败:", error);
    }
  }

  /**
   * 初始化侧边工具栏
   */
  public async init(options?: SideBarOptions): Promise<void> {
    try {
      maLogger.log("初始化侧边工具栏");
      this.visible = options?.visible || false;
      this.customTools = options?.tools || this.customTools;

      // 加载书签工具
      await this.loadBookmarkTools();

      // 启停由模块管理器按 hovermenu 配置控制。
      // 设置事件监听器
      this.setupEventListeners();

      // 监听书签变化
      this.setupBookmarkListeners();
    } catch (error) {
      maLogger.error("初始化侧边工具栏失败:", error);
    }
  }

  /**
   * 设置书签变化监听器
   */
  private setupBookmarkListeners(): void {
    // 监听存储变化，当书签数据更新时重新加载
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local") {
        if (changes.textSelectionToolbookmarks) {
          maLogger.log("书签数据已更新，重新加载");
          this.loadBookmarkTools();
        }
      }
    });
  }

  /**
   * 根据设置更新状态
   */
  public updateStatus(enabled: boolean): void {
    if (enabled) {
      this.enable();
    } else {
      this.disable();
    }
  }

  /**
   * 更新工具列表
   * @param tools 新的工具列表
   */
  public updateTools(tools: Tool[]): void {
    try {
      maLogger.log("开始更新侧边工具栏工具列表", tools);

      if (!tools || tools.length === 0) {
        maLogger.warn("更新侧边工具栏工具列表：工具列表为空");
        return;
      }

      // 更新内部工具列表
      this.customTools = [...tools];
      maLogger.log("已更新内部工具列表", this.customTools);

      // 已挂载时直接用新 props 重渲染：事件总线只能通知「已订阅」的监听者，
      // 若更新发生在 React effect 注册之前（如 init 阶段连续两次 updateTools），
      // 光靠 bus.emit 会永久丢失这次更新。
      if (this._root) {
        this._root.render(
          React.createElement(SidebarApp, {
            tools: this.customTools,
            getContextTool: this.getContextTool,
            visible: this.visible,
          }),
        );
      }

      // 使用事件总线发送更新事件
      // maLogger.log("通过事件总线发送tools更新事件");
      bus.emit("update:sidebar:tools", this.customTools);
    } catch (error) {
      maLogger.error("更新侧边工具栏工具列表失败:", error);
    }
  }
}

/**
 * 监听后台发来的主动对话提醒。
 * 调度与内容生成已迁移到 background（chrome.alarms），
 * 这里只负责收到指令后播放 dock 的滑出动画。
 *
 * 注意：这里刻意不用 messenger.ext.listen —— 它会对每条消息都返回 true
 * （异步保持通道），而本监听器并不处理其他类型的消息，会白白占用 popup /
 * background 的响应通道，触发 "message port closed before a response was
 * received" 报错。因此直接注册 onMessage，只在命中目标消息时立即回执。
 */
chrome.runtime.onMessage.addListener(
  (
    message: { type?: string; target?: string },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ) => {
    if (
      message?.type === "PROACTIVE_AI_REMINDER" &&
      message?.target === "content"
    ) {
      // 立即回执，避免发送方等待超时
      sendResponse({ ok: true });
    }
    // 不返回 true：非目标消息完全交还给其他监听器处理
  },
);

export default (ctx: AppContext, options?: any): AppModule => {
  const appInstance = new SideBar(ctx, options);
  appInstance.init(options);
  return appInstance;
};
