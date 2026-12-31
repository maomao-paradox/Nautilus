/**
 * 书签工具：把书签存储中的记录转换成轮盘工具，并监听存储变化。
 *
 * 从旧版 index.ts 中抽离，避免模块入口同时承担书签数据编排职责。
 * @author Vivy
 * @date 2026-12-29
 */
import { IconBookmark } from "@shared/icons";
import { BookmarkStorage } from "@nightingale/services/bookmarkStorage";
import type { Bookmark, Tool } from "@shared/types";

/** 书签分组在工具列表中的固定 id */
export const BOOKMARK_TOOL_ID = "bookmarks";

/**
 * 读取书签并按时间倒序转换成一级工具组。
 * 读取失败时返回空数组，不影响其余工具的展示。
 */
export const convertBookmarksToTools = async (): Promise<Tool[]> => {
  try {
    const bookmarks = await BookmarkStorage.getBookmarks();

    // 按时间倒序排序
    bookmarks.sort((a, b) => b.timestamp - a.timestamp);

    return bookmarks.map((bookmark: Bookmark) => ({
      id: `bookmark-${bookmark.id}`,
      label:
        bookmark.text.length > 30
          ? bookmark.text.substring(0, 28) + "..."
          : bookmark.text,
      icon: IconBookmark,
      color: "#f59e0b",
      details: new Date(bookmark.timestamp).toLocaleString(),
      onClick: () => openBookmark(bookmark),
    }));
  } catch (error) {
    maLogger.error("转换书签失败:", error);
    return [];
  }
};

/** 通知 background 打开对应书签 */
export const openBookmark = (bookmark: Bookmark): void => {
  chrome.runtime.sendMessage({
    type: "OPEN_BOOKMARK",
    payload: bookmark,
    target: "background",
  });
};

/**
 * 注册书签存储变化监听，返回取消监听的清理函数。
 * 仅关心 textSelectionToolbookmarks 键的变更。
 */
export const watchBookmarkChanges = (onChange: () => void): (() => void) => {
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName !== "local") return;
    if (changes.textSelectionToolbookmarks) {
      maLogger.log("书签数据已更新，重新加载");
      onChange();
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
};

/**
 * 把书签分组合并进普通工具列表：
 * 先移除旧的书签分组再追加，避免重复堆叠。
 */
export const withBookmarkTool = (
  tools: Tool[],
  bookmarkTools: Tool[],
): Tool[] => [
  ...tools.filter((tool) => tool.id !== BOOKMARK_TOOL_ID),
  {
    id: BOOKMARK_TOOL_ID,
    label: "书签",
    icon: IconBookmark,
    color: "#f59e0b",
    children: bookmarkTools,
  },
];
