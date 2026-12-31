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
import { render, act, waitFor, fireEvent } from "@testing-library/react";
import SidebarApp from "@nightingale/modules/hovermenu/App";
import TextSection, {
  type TextPanelActions,
} from "@nightingale/modules/hovermenu/components/TextSection";
import TextFeatures from "@nightingale/modules/hovermenu/text-features";
import {
  convertBookmarksToTools,
  withBookmarkTool,
  BOOKMARK_TOOL_ID,
} from "@nightingale/modules/hovermenu/bookmark-tools";
import { BookmarkStorage } from "@nightingale/services/bookmarkStorage";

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

describe("TextSection 统一遮罩层", () => {
  const rangeInfo = {
    startContainerXPath: "/body/p[1]",
    startOffset: 0,
    endContainerXPath: "/body/p[1]",
    endOffset: 2,
  };

  it("替换弹窗复用 modal 遮罩：点空白关闭，点内容不关闭", async () => {
    const ref = React.createRef<TextPanelActions>();
    render(<TextSection ref={ref} textareaAI={false} />);
    await act(async () => ref.current?.showReplace("查找文本"));

    const overlay = await waitFor(() => {
      const el = document.querySelector<HTMLElement>(
        ".hovermenu-overlay--modal",
      );
      expect(el).toBeTruthy();
      return el;
    });
    await waitFor(() =>
      expect(document.querySelector(".replace-modal")).toBeTruthy(),
    );

    // 点击弹窗内容不应关闭
    fireEvent.click(document.querySelector(".replace-modal")!);
    expect(document.querySelector(".hovermenu-overlay--modal")).toBeTruthy();

    // 点击遮罩空白处关闭
    fireEvent.click(overlay!);
    await waitFor(() =>
      expect(document.querySelector(".hovermenu-overlay")).toBeNull(),
    );
  });

  it("留言弹窗复用同一 modal 遮罩", async () => {
    const ref = React.createRef<TextPanelActions>();
    render(<TextSection ref={ref} textareaAI={false} />);
    await act(async () => ref.current?.showComment("选中文本", rangeInfo));

    await waitFor(() =>
      expect(document.querySelector(".comment-modal")).toBeTruthy(),
    );
    expect(document.querySelector(".hovermenu-overlay--modal")).toBeTruthy();
  });

  it("AI 提示词弹窗复用统一遮罩，点空白后对话框与遮罩一起卸载", async () => {
    vi.spyOn(
      HTMLTextAreaElement.prototype,
      "getBoundingClientRect",
    ).mockReturnValue(new DOMRect(0, 0, 120, 60));
    const root = document.createElement("div").attachShadow({ mode: "open" });
    render(
      <>
        <textarea aria-label="正文" style={{ opacity: 1 }} />
        <TextSection ref={React.createRef()} root={root} textareaAI />
      </>,
    );

    const dot = await waitFor(() =>
      document.querySelector("button.textarea-ai-dot"),
    );
    fireEvent.click(dot!);

    await waitFor(() =>
      expect(root.querySelector(".textarea-ai-prompt-dialog")).toBeTruthy(),
    );
    // 弹窗与遮罩位于 ShadowRoot 顶层的独立高层宿主内（与模块容器平级），
    // 这是 z-index 能突破父级层叠上下文的关键结构
    const layer = root.querySelector<HTMLElement>(".textarea-ai-layer");
    expect(layer).toBeTruthy();
    // ShadowRoot 不是 Element，用 parentNode 判断直属层级
    expect(layer?.parentNode).toBe(root);
    expect(layer?.classList.contains("textarea-ai-layer")).toBe(true);
    const overlay = await waitFor(() => {
      const el = root.querySelector<HTMLElement>(
        ".textarea-ai-layer .hovermenu-overlay--modal",
      );
      expect(el).toBeTruthy();
      return el;
    });

    // 点击弹窗本体不关闭
    fireEvent.click(root.querySelector(".textarea-ai-prompt-dialog")!);
    expect(root.querySelector(".textarea-ai-prompt-dialog")).toBeTruthy();

    // 点击遮罩空白处关闭，弹窗与遮罩一起卸载（高层宿主本身常驻）
    fireEvent.click(overlay!);
    await waitFor(() =>
      expect(root.querySelector(".textarea-ai-prompt-dialog")).toBeNull(),
    );
    await waitFor(() =>
      expect(root.querySelector(".textarea-ai-layer .hovermenu-overlay")).toBeNull(),
    );
    expect(root.querySelector(".textarea-ai-layer")).toBeTruthy();
  });
});
