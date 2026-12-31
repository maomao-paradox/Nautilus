/**
 * SidebarApp 主组件单元测试
 *
 * 轮盘由 HoverMenu 内部以「右键拖拽」唤起，测试通过模拟
 * mousedown(button=2) → mousemove(越过阈值) → mousemove(目标扇区) → mouseup 驱动。
 *
 * @author Vivy
 * @date 2026-12-08
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import React from "react";
import { render, fireEvent, cleanup, act } from "@testing-library/react";
import type { Tool } from "@shared/types";
import { bus } from "@nightingale/event/bus";
import SidebarApp from "@nightingale/modules/hovermenu/App";
import { getSelectionSnapshot } from "@nightingale/modules/hovermenu/selection";

const ORIGIN = { x: 400, y: 300 };
const INNER_R = 80;
const OUTER_R = 154;

const pointAt = (deg: number, radius: number) => {
  const rad = (deg * Math.PI) / 180;
  return {
    x: ORIGIN.x + Math.sin(rad) * radius,
    y: ORIGIN.y - Math.cos(rad) * radius,
  };
};

/** 展开轮盘 */
const openPie = () => {
  fireEvent.mouseDown(window, { button: 2, clientX: ORIGIN.x, clientY: ORIGIN.y });
  fireEvent.mouseMove(window, {
    clientX: ORIGIN.x + 10,
    clientY: ORIGIN.y,
  });
};

/** 移到内环第 i 个扇区 */
const hoverInner = (i: number) => {
  const p = pointAt(i * 60 + 30, INNER_R);
  fireEvent.mouseMove(window, { clientX: p.x, clientY: p.y });
  return p;
};

/** 移到外环第 j 个扇区 */
const hoverOuter = (j: number) => {
  const p = pointAt(j * 30 + 15, OUTER_R);
  fireEvent.mouseMove(window, { clientX: p.x, clientY: p.y });
  return p;
};

const releaseAt = (p: { x: number; y: number }) =>
  fireEvent.mouseUp(window, { button: 2, clientX: p.x, clientY: p.y });

/** 已渲染的一级扇区内容数 */
const filledCount = (container: HTMLElement, ring: "l1" | "l2"): number =>
  container.querySelectorAll(`.pie-sector--${ring}:not(.is-empty)`).length;

/**
 * 安装生产环境由 main-world 异步注册的 widget host。
 * refreshShadowContext 依赖 nightingale-liz#nightingale 及其 shadowRoot，
 * 测试中同步创建，避免等待 10 次重试后抛错。
 */
const ensureWidgetHost = (): ShadowRoot => {
  let host = document.querySelector(
    "nightingale-liz#nightingale",
  ) as HTMLElement | null;
  if (!host) {
    host = document.createElement("nightingale-liz");
    host.id = "nightingale";
    document.body.appendChild(host);
    host.attachShadow({ mode: "open" });
  }
  return host.shadowRoot!;
};

beforeEach(() => {
  if (!chrome.runtime.sendMessage) {
    chrome.runtime.sendMessage = vi.fn();
  }
  ensureWidgetHost();
});

afterEach(() => {
  cleanup();
  document.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
  bus.all.clear();
  if (vi.isMockFunction(chrome.runtime.sendMessage)) {
    (chrome.runtime.sendMessage as ReturnType<typeof vi.fn>).mockClear();
  }
});

const makeTools = (): Tool[] => [
  {
    id: "t1",
    label: "工具1",
    color: "#409eff",
    children: [
      { id: "t1-1", label: "子工具1" },
      { id: "t1-2", label: "子工具2" },
    ],
  },
  {
    id: "t2",
    label: "工具2",
    color: "#67c23a",
    children: [{ id: "t2-1", label: "子工具3" }],
  },
];

describe("SidebarApp", () => {
  it("默认不渲染轮盘", () => {
    const { container } = render(
      React.createElement(SidebarApp, { tools: makeTools(), visible: true }),
    );
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("props.tools 变化时同步轮盘一级项", () => {
    const { rerender, container } = render(
      React.createElement(SidebarApp, { tools: makeTools(), visible: true }),
    );
    openPie();
    expect(filledCount(container, "l1")).toBe(2);

    rerender(
      React.createElement(SidebarApp, {
        tools: [{ id: "new", label: "新工具", color: "#f00" }],
        visible: true,
      }),
    );
    expect(filledCount(container, "l1")).toBe(1);
  });

  it("bus.emit('update:sidebar:tools') 同步轮盘一级项", () => {
    const { container } = render(
      React.createElement(SidebarApp, { tools: makeTools(), visible: true }),
    );
    openPie();
    expect(filledCount(container, "l1")).toBe(2);

    act(() => {
      bus.emit("update:sidebar:tools", [
        { id: "b1", label: "总线1", color: "#0f0" },
        { id: "b2", label: "总线2", color: "#0f0" },
        { id: "b3", label: "总线3", color: "#0f0" },
      ]);
    });
    expect(filledCount(container, "l1")).toBe(3);
  });

  it("松开在有 onClick 的一级扇区时调用 onClick", () => {
    const onClick = vi.fn();
    const tools: Tool[] = [
      { id: "clickable", label: "可点击", color: "#000", onClick },
    ];
    const { container } = render(
      React.createElement(SidebarApp, { tools, visible: true }),
    );

    openPie();
    const p = hoverInner(0);
    releaseAt(p);

    expect(onClick).toHaveBeenCalledOnce();
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("光标进入有 children 的一级扇区时展开外环", () => {
    const { container } = render(
      React.createElement(SidebarApp, { tools: makeTools(), visible: true }),
    );

    openPie();
    expect(filledCount(container, "l2")).toBe(0);
    hoverInner(0);

    expect(filledCount(container, "l2")).toBe(2);
    // 一级保持可见
    expect(filledCount(container, "l1")).toBe(2);
  });

  it("松开在外环扇区时发送 CONTEXT_MENU_CLICK", () => {
    const { container } = render(
      React.createElement(SidebarApp, { tools: makeTools(), visible: true }),
    );

    openPie();
    hoverInner(0);
    const p = hoverOuter(0);
    releaseAt(p);

    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "CONTEXT_MENU_CLICK",
        target: "background",
      }),
    );
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("六格已满时为文本工具保留一格，并在松开时使用按下时的选区", async () => {
    const { default: TextFeatures } = await import("@nightingale/modules/hovermenu/text-features");
    const textFeatures = new TextFeatures();
    const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const tools = Array.from({ length: 6 }, (_, i) => ({
      id: `t${i}`,
      label: `工具${i}`,
    }));
    const { container, getByText, getByRole, queryByRole } = render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement("p", null, "捕获这段文字"),
        React.createElement(SidebarApp, {
          tools,
          getContextTool: (event) => {
            const selection = getSelectionSnapshot(event);
            return selection ? textFeatures.createToolGroup(selection) : undefined;
          },
        }),
      ),
    );
    const range = document.createRange();
    range.selectNodeContents(getByText("捕获这段文字"));
    const selection = document.getSelection()!;
    selection.addRange(range);
    fireEvent(document, new Event("selectionchange"));
    expect(queryByRole("menu")).toBeNull();

    fireEvent.mouseDown(window, { button: 2, clientX: ORIGIN.x, clientY: ORIGIN.y });
    selection.removeAllRanges();
    hoverInner(5);
    expect(getByRole("menuitem", { name: "文本工具" })).toBeTruthy();
    expect(filledCount(container, "l2")).toBe(6);
    expect(queryByRole("menuitem", { name: "工具5" })).toBeNull();
    // 第六格从 300° 开始，对应全局第十一格。
    await act(async () => { releaseAt(hoverOuter(10)); });
    expect(copy).toHaveBeenCalledOnce();
    expect(copy).toHaveBeenCalledWith("捕获这段文字");
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();

    openPie();
    expect(queryByRole("menuitem", { name: "文本工具" })).toBeNull();
    expect(getByRole("menuitem", { name: "工具5" })).toBeTruthy();
  });

  it("自定义文本动作使用快照，并保留其他默认子项", async () => {
    const { default: TextFeatures } = await import("@nightingale/modules/hovermenu/text-features");
    const handler = vi.fn();
    const textFeatures = new TextFeatures();
    const customTools = [{ id: "custom", label: "自定义文本动作", handler }];
    textFeatures.updateTools(customTools);
    const group = textFeatures.createToolGroup({ text: "选中文字", range: null });

    expect(group?.children).toHaveLength(7);
    expect(group?.children?.some((tool) => tool.id === "translate")).toBe(true);
    group?.children?.find((tool) => tool.id === "custom")?.onClick?.();
    expect(handler).toHaveBeenCalledWith("选中文字");
  });

  it("侧边栏保存新颜色时同步更新指引线、选区下划线和现有 AI 圆点", async () => {
    const { default: createSidebar } = await import("@nightingale/modules/hovermenu");
    const { shadowContext } = await import("@nightingale/document-api");
    const sidebar = createSidebar(window as unknown as AppContext);
    const { container, getByLabelText } = render(React.createElement("textarea", {
      "aria-label": "正文",
      style: { opacity: 1 },
    }));
    vi.spyOn(getByLabelText("正文"), "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 120, 60));
    const brandColor = "--sidebar-brand-color";
    try {
      await act(async () => { await sidebar.enable({ brandColor: "#123456" }); });
      openPie();
      const shadowRoot = shadowContext.shadowRoot!;
      const line = shadowRoot.querySelector(".pie-band__line")!;
      const dot = container.querySelector(".textarea-ai-dot")!;
      expect(sidebar._container?.style.getPropertyValue(brandColor)).toBe("#123456");
      expect(window.getComputedStyle(dot).getPropertyValue(brandColor)).toBe("#123456");
      expect(document.head.textContent).toContain("underline wavy #123456");

      await act(async () => { await sidebar.enable({ brandColor: "#ab9876" }); });
      expect(shadowContext.shadowRoot!.querySelector(".pie-band__line")).toBe(line);
      expect(container.querySelector(".textarea-ai-dot")).toBe(dot);
      expect(sidebar._container?.style.getPropertyValue(brandColor)).toBe("#ab9876");
      expect(window.getComputedStyle(dot).getPropertyValue(brandColor)).toBe("#ab9876");
      expect(document.head.textContent).toContain("underline wavy #ab9876");
    } finally {
      act(() => sidebar.disable());
    }
    expect(document.head.textContent).not.toContain("underline wavy #ab9876");
  });

  it("继承旧文本工具颜色，但已保存的侧边栏颜色优先", async () => {
    const { defaultModuleConfigs, resolveHovermenuConfig } = await import("@nightingale/modules");
    const hovermenu = { ...defaultModuleConfigs.hovermenu, options: { textareaAI: false } };
    const legacy = { ...hovermenu, options: { brandColor: "#ABCDEF" } };
    expect(resolveHovermenuConfig({ hovermenu, textSelectionToolbar: legacy }).options)
      .toEqual({ textareaAI: false, brandColor: "#abcdef" });
    expect(resolveHovermenuConfig({
      hovermenu: { ...hovermenu, options: { brandColor: "#123456" } },
      textSelectionToolbar: legacy,
    }).options.brandColor).toBe("#123456");
    expect(resolveHovermenuConfig({}).options.brandColor).toBe("#ff0dc5");
  });

  it("禁用侧边工具栏后卸载轮盘与文本面板", async () => {
    const { default: createSidebar } = await import("@nightingale/modules/hovermenu");
    const { shadowContext } = await import("@nightingale/document-api");
    const sidebar = createSidebar(window as unknown as AppContext);
    const { container, getByLabelText } = render(React.createElement("textarea", {
      "aria-label": "正文",
      style: { opacity: 1 },
    }));
    vi.spyOn(getByLabelText("正文"), "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 120, 60));
    const aiButton = () => container.querySelector("button.textarea-ai-dot");
    try {
      await act(async () => { await sidebar.enable({ textareaAI: true }); });
      expect(aiButton()).toBeTruthy();
      await act(async () => { await sidebar.enable({ textareaAI: false }); });
      expect(aiButton()).toBeNull();
      openPie();
      expect(shadowContext.shadowRoot?.querySelector('[role="menu"]')).toBeTruthy();
      // 合并后文本面板与轮盘共用唯一挂载容器
      expect(
        shadowContext.shadowRoot?.getElementById("shadow-app-hovermenu"),
      ).toBeTruthy();
      await act(async () => { await sidebar.enable({ textareaAI: true }); });
      expect(aiButton()).toBeTruthy();
    } finally {
      act(() => sidebar.disable());
    }
    openPie();
    expect(shadowContext.shadowRoot?.querySelector('[role="menu"]')).toBeNull();
    expect(
      shadowContext.shadowRoot?.getElementById("shadow-app-hovermenu"),
    ).toBeNull();
    expect(aiButton()).toBeNull();
  });

  it("从活动文本框捕获选区，不读取密码字段", () => {
    const { getByLabelText } = render(React.createElement(React.Fragment, null,
      React.createElement("textarea", { "aria-label": "正文", defaultValue: "abcdef" }),
      React.createElement("input", { "aria-label": "密码", type: "password", defaultValue: "secret" }),
    ));
    const field = getByLabelText("正文") as HTMLTextAreaElement;
    field.focus();
    field.setSelectionRange(1, 4);
    expect(getSelectionSnapshot(new MouseEvent("mousedown"))?.text).toBe("bcd");
    field.setSelectionRange(0, 0);
    expect(getSelectionSnapshot(new MouseEvent("mousedown"))).toBeUndefined();
    const password = getByLabelText("密码") as HTMLInputElement;
    password.focus();
    password.select();
    expect(getSelectionSnapshot(new MouseEvent("mousedown"))).toBeUndefined();
  });

  it("转发的右键事件读取同源 iframe 的选区，不沿用清空前的内容", () => {
    const { container } = render(React.createElement("iframe"));
    const frame = container.querySelector("iframe")!;
    const doc = frame.contentDocument!;
    doc.body.textContent = "来自 iframe 的文字";
    const range = doc.createRange();
    range.selectNodeContents(doc.body);
    const selection = doc.getSelection()!;
    selection.addRange(range);
    vi.spyOn(document, "activeElement", "get").mockReturnValue(frame);
    const event = new MouseEvent("mousedown", { button: 2 });
    // 模拟现有 iframe 事件桥以顶层窗口作为事件目标。
    Object.defineProperty(event, "target", { value: window });
    expect(getSelectionSnapshot(event)?.text).toBe("来自 iframe 的文字");

    selection.removeAllRanges();
    expect(getSelectionSnapshot(event)).toBeUndefined();
  });

  it("tools 为空数组时轮盘无内容", () => {
    const { container } = render(
      React.createElement(SidebarApp, { tools: [], visible: true }),
    );
    openPie();
    expect(filledCount(container, "l1")).toBe(0);
  });

  it("tools 为 undefined 时使用默认工具", () => {
    const { container } = render(
      React.createElement(SidebarApp, { visible: true }),
    );
    openPie();
    expect(filledCount(container, "l1")).toBeGreaterThan(0);
  });
});
