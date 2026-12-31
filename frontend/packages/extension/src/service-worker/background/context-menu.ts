import type { ContextMenuHandler } from "@shared/types";
import { toggleDisabledDomain, extractDomain } from "./domain-state";
// import { SiteFavoriteStorage } from "@nightingale/services/siteFavoriteStorage";

interface MenuItem extends chrome.contextMenus.CreateProperties {
  children?: MenuItem[];
}

const contextMenus = chrome.contextMenus;

const menuList: MenuItem[] = [
  {
    id: "OPEN_SIDEPANEL",
    title: "开启侧边栏",
    contexts: ["all"],
  },
  {
    id: "AD_BLOCK_PICK",
    title: "广告拦截（点选页面元素）",
    contexts: ["all"],
  },
  {
    id: "DISABLE_ON_THIS_DOMAIN",
    title: "在此站点禁用/启用扩展",
    contexts: ["all"],
  },
];

const menuHandlers: ContextMenuHandler = {
  OPEN_SIDEPANEL: (tab) => {
    chrome.sidePanel.open({ tabId: tab.id, windowId: tab.windowId });
  },
  AD_BLOCK_PICK: async (tab) => {
    if (!tab.id) return;
    try {
      // 交给内容脚本进入点选状态；广告拦截已是默认能力，无需先判断开关
      await chrome.tabs.sendMessage(tab.id, {
        type: "TRIGGER_COMPONENT_CAPTURE",
        target: "content",
      });
    } catch (error) {
      console.error("触发广告拦截失败:", error);
      try {
        chrome.notifications.create({
          type: "basic",
          iconUrl: "icons/favicon48.ico",
          title: "广告拦截不可用",
          message: "当前页面无法使用广告拦截，请刷新页面或更换站点后重试。",
        });
      } catch (notifyError) {
        console.error("创建通知失败:", notifyError);
      }
    }
  },
  DISABLE_ON_THIS_DOMAIN: async (tab) => {
    try {
      console.log("当前站点:", tab.url);
      if (!tab.url) {
        console.error("无法获取当前站点URL");
        return;
      }

      const domain = extractDomain(tab.url);
      if (!domain) {
        console.error("无法提取站点域名URL");
        return;
      }

      await toggleDisabledDomain(domain);

      try {
        chrome.notifications.create({
          type: "basic",
          iconUrl: "icons/favicon48.ico",
          title: "扩展已禁用",
          message: `已在 ${domain} 上禁用扩展，页面即将刷新...`,
        });
      } catch (notifyError) {
        console.error("创建通知失败:", notifyError);
      }

      if (tab.id) {
        chrome.tabs.reload(tab.id);
      }

      console.log(`已成功禁用域名: ${domain}`);
    } catch (error) {
      console.error("禁用域名失败:", error);
    }
  },
};

function createMenu(menu: MenuItem): void {
  contextMenus.create(
    {
      id: menu.id,
      title: menu.title,
      contexts: menu.contexts,
      parentId: menu.parentId,
    },
    () => {
      if (chrome.runtime.lastError) {
        console.log(chrome.runtime.lastError);
      }

      menu.children?.forEach(createMenu);
    },
  );
}

export function initMenuListener(): void {
  chrome.runtime.onInstalled.addListener(() => {
    for (const menu of menuList) {
      createMenu(menu);
    }
  });

  contextMenus.onClicked.addListener((info, tab) => {
    const handler = menuHandlers[String(info.menuItemId)];
    if (!tab || !tab.id || !tab.windowId) {
      console.error("无法获取当前活跃标签页");
      return;
    }

    if (handler) {
      handler(tab);
    } else {
      console.log("未处理的菜单点击:", info.menuItemId);
    }
  });
}
