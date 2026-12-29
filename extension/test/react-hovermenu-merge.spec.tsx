/**
 * hovermenu 合并结构回归测试：
 * - 唯一 App 入口在同一棵 React 树内组合轮盘与文本面板，并回传面板动作；
 * - textareaAI 开关控制 AI 圆点挂载；
 * - TextFeatures 面板未就绪时暂存命令，注册后回放；
 * - 书签工具分组的合并去重。
 * @author Vivy
 * @date 2026-12-29
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import React from "react";
import { render, act, waitFor } from "@testing-library/react";
import SidebarApp from "@/modules/hovermenu/App";
import TextFeatures from "@/modules/hovermenu/text-features";
import {
  convertBookmarksToTools,
  withBookmarkTool,
  BOOKMARK_TOOL_ID,
} from "@/modules/hovermenu/bookmark-tools";
import { BookmarkStorage } from "@/services/bookmarkStorage";

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("统一 App 入口", () => {
  it("挂载后通过 onPanelsReady 注册文本面板动作，且默认不抛错", async () => {
    const onPanelsReady = vi.fn();
    const root = document.createElement("div").attachShadow({ mode: "open" });
    render(
      React.createElement(SidebarApp, {
        textareaAI: false,
        shadowRoot: root,
        onPanelsReady,
      }),
    );

    await waitFor(() => expect(onPanelsReady).toHaveBeenCalled());
    const actions = onPanelsReady.mock.calls.at(-1)?.[0];
    expect(actions).toBeTruthy();
    for (const method of [
      "showTranslation",
      "updateTranslation",
      "shakeTranslation",
      "showComment",
      "showReplace",
    ]) {
      expect(typeof actions[method]).toBe("function");
    }
  });

  it("textareaAI 开关控制圆点挂载", async () => {
    // happy-dom 默认 rect 为 0，原型级 mock 保证可见性判断稳定
    const rectSpy = vi
      .spyOn(HTMLTextAreaElement.prototype, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 120, 60));
    const root = document.createElement("div").attachShadow({ mode: "open" });
    const renderWith = (enabled: boolean) =>
      render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement("textarea", {
            "aria-label": "正文",
            style: { opacity: 1 },
          }),
          React.createElement(SidebarApp, {
            textareaAI: enabled,
            shadowRoot: root,
          }),
        ),
      );

    const disabled = renderWith(false);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      disabled.container.querySelector("button.textarea-ai-dot"),
    ).toBeNull();
    disabled.unmount();

    const enabled = renderWith(true);
    await waitFor(() =>
      expect(
        enabled.container.querySelector("button.textarea-ai-dot"),
      ).toBeTruthy(),
    );
    enabled.unmount();
    rectSpy.mockRestore();
  });
});

describe("TextFeatures 面板协调", () => {
  it("面板未就绪时暂存替换命令，attachPanels 后按序回放", () => {
    const features = new TextFeatures();
    const replace = vi.fn();
    features.start(window as unknown as AppContext, { brandColor: "#123456" });

    // 面板注册前点击：命令进入暂存队列
    const pendingGroup = features.createToolGroup({
      text: "选中文本",
      range: null,
    });
    pendingGroup?.children
      ?.find((tool) => tool.id === "replace")
      ?.onClick?.();
    expect(replace).not.toHaveBeenCalled();

    // 面板就绪后回放暂存命令
    const actions = {
      showTranslation: vi.fn(),
      updateTranslation: vi.fn(),
      shakeTranslation: vi.fn(() => false),
      showComment: vi.fn(),
      showReplace: replace,
    };
    features.attachPanels(actions as any);
    expect(replace).toHaveBeenCalledWith("选中文本");

    // 注册后的新命令直接送达
    const group2 = features.createToolGroup({ text: "另一段", range: null });
    group2?.children?.find((tool) => tool.id === "replace")?.onClick?.();
    expect(replace).toHaveBeenLastCalledWith("另一段");
    features.stop();
  });

  it("start 时注入选区主题样式，stop 时移除", () => {
    const features = new TextFeatures();
    features.start(window as unknown as AppContext, { brandColor: "#ff0000" });
    expect(document.head.textContent).toContain("underline wavy #ff0000");
    features.stop();
    expect(document.head.textContent).not.toContain("underline wavy #ff0000");
  });
});

describe("bookmark-tools", () => {
  it("书签分组追加到工具列表末尾并去重旧分组", () => {
    const tools = [
      { id: "a", label: "A" },
      { id: BOOKMARK_TOOL_ID, label: "旧书签" },
      { id: "b", label: "B" },
    ];
    const merged = withBookmarkTool(tools, [
      { id: "bookmark-1", label: "书签1" },
    ]);
    expect(merged.map((tool) => tool.id)).toEqual(["a", "b", "bookmarks"]);
    expect(merged.at(-1)?.children).toHaveLength(1);
  });

  it("convertBookmarksToTools 按时间倒序并截断长文本", async () => {
    vi.spyOn(BookmarkStorage, "getBookmarks").mockResolvedValue([
      {
        id: "2",
        text: "二",
        timestamp: 200,
        url: "https://b.example",
        title: "B",
        scrollPosition: { x: 0, y: 0 },
      },
      {
        id: "1",
        text: "很长的书签文本".repeat(10),
        timestamp: 100,
        url: "https://a.example",
        title: "A",
        scrollPosition: { x: 0, y: 0 },
      },
    ] as any);

    const result = await convertBookmarksToTools();
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("bookmark-2");
    expect(result[1].label.length).toBeLessThanOrEqual(31);
  });
});
