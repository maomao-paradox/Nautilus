/**
 * hovermenu 应用唯一入口（轮盘菜单 + 文本工具 + textarea AI）。
 *
 * 历史上本目录由 sidebar（轮盘）与 textSelectionToolbar（文本工具）两个
 * 模块物理合并而来，曾长期保留两个模块入口（index.ts 与 text-utils/index.ts）
 * 和两个 React root。本次合并后：
 * - 本文件是模块管理器加载的唯一入口；
 * - App.tsx 是唯一 React 根组件，轮盘与文本面板在同一棵树内渲染；
 * - 书签、文本编排、选区快照等逻辑拆分到同级独立文件。
 * @author 不可以是我吗
 * @version v2.0.0
 * @license MIT
 * @sequence X
 * @file src/modules/hovermenu/index.ts
 * @date 2026-12-29
 */

import React from "react";
import { createRoot, type Root } from "react-dom/client";
import App from "./App";
import type { Tool, AppModule } from "@shared/types";
import {
  getModuleContainer,
  injectStyles,
  refreshShadowContext,
  shadowContext,
} from "@nightingale/document-api";
import { bus } from "@nightingale/event/bus";
import { IconDocument } from "@shared/icons";
import sidebarStyles from "./styles/app.scss?inline";
import TextFeatures from "./text-features";
import { getSelectionSnapshot } from "./selection";
import {
  convertBookmarksToTools,
  watchBookmarkChanges,
  withBookmarkTool,
} from "./bookmark-tools";
import { normalizeSidebarBrandColor } from "@nightingale/modules";

export interface HovermenuOptions {
  layout?: "vertical" | "horizontal" | "fold";
  tools?: Tool[];
  visible?: boolean;
  brandColor?: string;
  textareaAI?: boolean;
}

/** 轮盘模块：负责 Shadow DOM 挂载、工具编排与文本功能生命周期。 */
class HovermenuModule implements AppModule {
  _ctx: AppContext;
  _root: Root | null = null;
  _instance: unknown | null = null;
  _container: HTMLElement | null = null;
  readonly _name = "hovermenu";
  isInjected = false;
  visible = false;
  isEnabled = false;
  stylesInjected = false;

  // 普通工具和文本子项独立更新，互不覆盖。
  private customTools: Tool[];
  private readonly textFeatures = new TextFeatures();
  private textOptions: Pick<HovermenuOptions, "brandColor" | "textareaAI">;

  /** 右键按下时捕获选区，生成文本工具组（交给轮盘作为一级扇区）。 */
  private readonly getContextTool = (event: MouseEvent): Tool | undefined => {
    const selection = getSelectionSnapshot(event, null);
    return selection ? this.textFeatures.createToolGroup(selection) : undefined;
  };

  // 自定义事件（保留旧版事件名，供外部监听）
  private loadSidebarEvent: CustomEvent;
  private unloadSidebarEvent: CustomEvent;
  private unwatchBookmarks?: () => void;

  constructor(ctx: AppContext, options?: HovermenuOptions) {
    this._ctx = ctx;
    this.textOptions = {
      brandColor: options?.brandColor,
      textareaAI: options?.textareaAI,
    };
    // 初始化自定义工具配置
    // 注：原 Vue 版直接使用 IconDocument（?component svg），React 版保留引用，
    // 实际渲染由 HoverMenu 内部图标映射处理。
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

  /** 文本工具（UPDATE_TOOLBAR_TOOLS）更新入口，与普通侧边工具互不覆盖。 */
  public updateTextTools(tools: Tool[]): void {
    this.textFeatures.updateTools(tools);
  }

  public getLoadEvent(): CustomEvent {
    return this.loadSidebarEvent;
  }

  public getUnloadEvent(): CustomEvent {
    return this.unloadSidebarEvent;
  }

  /**
   * 注入聚合样式并创建唯一 React root（幂等：已挂载时只同步最新 props）。
   */
  private async ensureMounted(options?: HovermenuOptions): Promise<void> {
    await refreshShadowContext();
    const shadowRoot = shadowContext.shadowRoot;
    if (!shadowRoot) throw new Error("ShadowRoot 定位失败，请联系开发者");

    // 注入聚合 SCSS（?inline 导入的字符串，包含轮盘与文本面板样式）
    if (!this.stylesInjected) {
      injectStyles(shadowRoot, sidebarStyles);
      this.stylesInjected = true;
    }

    if (!this._container) {
      this._container = getModuleContainer(shadowRoot, this._name);
    }

    if (!this._root) {
      this._root = createRoot(this._container);
      this.isInjected = true;
    }

    const { tools } = options || {};
    this._root.render(
      React.createElement(App, {
        tools: tools && tools.length > 0 ? tools : this.customTools,
        getContextTool: this.getContextTool,
        visible: this.visible,
        textareaAI: this.textOptions.textareaAI !== false,
        shadowRoot,
        onPanelsReady: this.handlePanelsReady,
      }),
    );
  }

  /** TextSection 面板动作句柄注册到文本编排器。 */
  private readonly handlePanelsReady = (
    actions: Parameters<TextFeatures["attachPanels"]>[0],
  ): void => {
    this.textFeatures.attachPanels(actions);
  };

  /**
   * 加载并更新书签工具
   */
  private async loadBookmarkTools(): Promise<void> {
    try {
      const bookmarkTools = await convertBookmarksToTools();
      this.updateTools(withBookmarkTool(this.customTools, bookmarkTools));
    } catch (error) {
      maLogger.error("加载书签工具失败:", error);
    }
  }

  /**
   * 启用侧边工具栏
   */
  public async enable(options?: HovermenuOptions): Promise<void> {
    if (window.self !== window.top) return;
    this.isEnabled = true;
    this.textOptions = {
      brandColor: options?.brandColor ?? this.textOptions.brandColor,
      textareaAI: options?.textareaAI ?? this.textOptions.textareaAI,
    };
    try {
      const wasMounted = Boolean(this._root);
      await this.ensureMounted(options);
      if (!this.isEnabled || !this._root) return;

      const brandColor = normalizeSidebarBrandColor(
        this.textOptions.brandColor,
      );
      this._container?.style.setProperty("--sidebar-brand-color", brandColor);
      this.textFeatures.start(this._ctx, {
        ...this.textOptions,
        brandColor,
      });
      if (!wasMounted) window.dispatchEvent(this.loadSidebarEvent);
    } catch (error) {
      maLogger.error("启用侧边工具栏失败:", error);
    }
  }

  /**
   * 禁用侧边工具栏：卸载轮盘与文本面板整棵 React 树，并移除页面主题样式。
   */
  public disable(): void {
    try {
      this.isEnabled = false;
      this.textFeatures.stop();
      this._root?.unmount();
      this._root = null;
      this._container?.remove();
      this._container = null;
      this.isInjected = false;
      window.dispatchEvent(this.unloadSidebarEvent);
    } catch (error) {
      maLogger.error("禁用侧边工具栏失败:", error);
    }
  }

  /**
   * 初始化侧边工具栏（模块注册时调用一次）
   */
  public async init(options?: HovermenuOptions): Promise<void> {
    try {
      maLogger.log("初始化侧边工具栏");
      this.visible = options?.visible || false;
      if (options?.tools) this.customTools = options.tools;

      // 加载书签工具
      await this.loadBookmarkTools();

      // 监听书签变化（模块生命周期内常驻，不随 enable/disable 解绑）
      this.unwatchBookmarks?.();
      this.unwatchBookmarks = watchBookmarkChanges(() => {
        void this.loadBookmarkTools();
      });
    } catch (error) {
      maLogger.error("初始化侧边工具栏失败:", error);
    }
  }

  /**
   * 根据设置更新状态
   */
  public updateStatus(enabled: boolean): void {
    if (enabled) {
      void this.enable();
    } else {
      this.disable();
    }
  }

  /**
   * 更新普通工具列表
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
        const shadowRoot = shadowContext.shadowRoot;
        this._root.render(
          React.createElement(App, {
            tools: this.customTools,
            getContextTool: this.getContextTool,
            visible: this.visible,
            textareaAI: this.textOptions.textareaAI !== false,
            shadowRoot,
            onPanelsReady: this.handlePanelsReady,
          }),
        );
      }

      // 使用事件总线发送更新事件（兜底通知已挂载的 App 状态）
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

export default (ctx: AppContext, options?: HovermenuOptions): AppModule => {
  const appInstance = new HovermenuModule(ctx, options);
  void appInstance.init(options);
  return appInstance;
};
