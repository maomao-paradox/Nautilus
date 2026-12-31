/**
 * @author Zero
 * @version v1.0.0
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
import type { Tool, AppModule, Bookmark, FavoriteSite } from "@shared/types";
import { getModuleContainer, getShadowContext, injectStyles } from "@nightingale/document-api";
import { bus } from "@nightingale/event/bus";
import { storage } from "@nightingale/stores";
import { appConfigKey } from "@nightingale/config/const";
import { IconDocument, IconBookmark } from "@shared/icons";
import { BookmarkStorage } from "@nightingale/services/bookmarkStorage";
import {
  SiteFavoriteStorage,
  FAVORITE_SITES_STORAGE_KEY,
} from "@nightingale/services/siteFavoriteStorage";
import {
  disableProactiveReminder,
  enableProactiveReminder,
  playProactiveReminder,
} from "./proactive-chat";

// 通过 ?inline 导入聚合 SCSS 为字符串
import sidebarStyles from "./styles/index.scss?inline";

declare interface SideBarOptions {
  layout?: "vertical" | "horizontal" | "fold";
  tools?: Tool[];
  visible?: boolean;
}

class SideBar implements AppModule {
  _ctx: any = null;
  _root: Root | null = null;
  _instance: any | null = null;
  _container: HTMLElement | null = null;
  readonly _name = "sidebarChat";
  isInjected: boolean = false;
  visible: boolean = false;
  isEnabled: boolean = false;
  stylesInjected: boolean = false;

  // 自定义事件
  private loadSidebarEvent: CustomEvent;
  private unloadSidebarEvent: CustomEvent;

  constructor(options?: SideBarOptions) {
    // 初始化自定义工具配置
    // 注：原 Vue 版直接使用 IconDocument（?component svg），React 版保留引用但实际渲染由 HoverMenu 内部图标映射处理
    this.visible = options?.visible || false;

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
   * 注入侧边聊天栏到页面
   */
  public async inject(options?: SideBarOptions): Promise<void> {
    try {
      // 只有在主页面才注入侧边聊天栏
      if (window.self !== window.top) {
        maLogger.log("不是主页面，不注入侧边聊天栏");
        return;
      }

      const { shadowRoot } = getShadowContext();

      // 确保 DOM 准备好
      await this.waitForBodyReady();

      // 如果已经注入，则不重复注入
      if (this.isInjected && this._root && this._container && shadowRoot) {
        return;
      }

      // 注入聚合 SCSS（?inline 导入的字符串）
      if (!shadowRoot) throw new Error("侧边聊天栏 ShadowRoot 未就绪");
      if (!this.stylesInjected) {
        injectStyles(shadowRoot, sidebarStyles);
        this.stylesInjected = true;
      }

      this._container = getModuleContainer(shadowRoot, this._name);

      maLogger.log(this._container);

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
      this._root.render(
        React.createElement(SidebarApp, {
          visible,
        }),
      );
      this.isInjected = true;
    } catch (error) {
      maLogger.error("注入侧边聊天栏失败:", error);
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
   * 启用侧边聊天栏
   */
  public async enable(): Promise<void> {
    try {
      // 如果未注入，则先注入
      if (!this.isInjected) {
        await this.inject({ visible: true });
      } else {
        // 触发加载事件
        window.dispatchEvent(this.loadSidebarEvent);
        setTimeout(() => {
          window.dispatchEvent(this.unloadSidebarEvent);
        }, 1000);

        // 直接操作 DOM，确保组件显示
        if (this._container) {
          this._container.style.display = "block";
        }
      }
      if (this._container) {
        enableProactiveReminder();
      }
    } catch (error) {
      maLogger.error("启用侧边聊天栏失败:", error);
    }
  }

  /**
   * 禁用侧边聊天栏
   */
  public disable(): void {
    disableProactiveReminder();
    try {
      // 触发卸载事件
      window.dispatchEvent(this.unloadSidebarEvent);

      // 直接操作 DOM，确保组件被隐藏
      if (this._container) {
        this._container.style.display = "none";
        maLogger.info("侧边栏已直接隐藏");
      }
    } catch (error) {
      maLogger.error("禁用侧边聊天栏失败:", error);
    }
  }

  /**
   * 初始化侧边聊天栏
   */
  public async init(options?: SideBarOptions): Promise<void> {
    try {
      maLogger.log("初始化侧边聊天栏");
      this.visible = options?.visible || false;

      // 可以从存储中加载配置
      const config = await storage.ext.local.get(appConfigKey);
      if (config && config.sidebar && config.sidebar.value !== false) {
        this.enable();
      }
      // 设置事件监听器
      this.setupEventListeners();
    } catch (error) {
      maLogger.error("初始化侧边聊天栏失败:", error);
    }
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
      playProactiveReminder();
      // 立即回执，避免发送方等待超时
      sendResponse({ ok: true });
    }
    // 不返回 true：非目标消息完全交还给其他监听器处理
  },
);

export default (ctx: AppContext, options?: any): AppModule => {
  const appInstance = new SideBar(options);
  appInstance.init(options);
  return appInstance;
};
