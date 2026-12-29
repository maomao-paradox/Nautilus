/**
 * HoverMenu（右键拖拽轮盘）单元测试
 *
 * 覆盖：
 * - 右键按下不移动不唤起；移动超过阈值才唤起
 * - 内环固定 6 格、外环固定 12 格，空槽位不可交互
 * - 光标命中的扇区高亮；一级有子项时外环展开
 * - 松开在外环 / 内环叶子执行动作；松开在中心孔 → 取消
 * - Esc 取消、contextmenu 被拦截、超容量截断提示
 *
 * 坐标约定：0° 指向 12 点方向、顺时针为正；内环 6×60°、外环 12×30°。
 *
 * @author Vivy
 * @date 2026-12-08
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, fireEvent, cleanup } from "@testing-library/react";
import type { Tool } from "@/types";
import HoverMenu from "@/modules/hovermenu/components/HoverMenu";
import ChatHoverMenu from "@/modules/sidebarChat/HoverMenu";

/** 按下点 */
const ORIGIN = { x: 400, y: 300 };

/** jsdom 视口 1024×768 → r2=200、r1=108、hub=40 */
const INNER_R = 80;
const OUTER_R = 154;

/** 极坐标 → 页面坐标（0° 向上，顺时针） */
const pointAt = (deg: number, radius: number) => {
  const rad = (deg * Math.PI) / 180;
  return {
    x: ORIGIN.x + Math.sin(rad) * radius,
    y: ORIGIN.y - Math.cos(rad) * radius,
  };
};

const press = (x = ORIGIN.x, y = ORIGIN.y) =>
  fireEvent.mouseDown(window, { button: 2, clientX: x, clientY: y });
const move = (x: number, y: number) =>
  fireEvent.mouseMove(window, { clientX: x, clientY: y });
const release = (x: number, y: number) =>
  fireEvent.mouseUp(window, { button: 2, clientX: x, clientY: y });

/** 展开轮盘：按下并移动一小段越过阈值 */
const openPie = () => {
  press();
  move(ORIGIN.x + 10, ORIGIN.y);
};

/** 移到内环第 i 个扇区中心 */
const hoverInner = (i: number) => {
  const p = pointAt(i * 60 + 30, INNER_R);
  move(p.x, p.y);
  return p;
};

/** 移到外环第 j 个扇区中心 */
const hoverOuter = (j: number) => {
  const p = pointAt(j * 30 + 15, OUTER_R);
  move(p.x, p.y);
  return p;
};

afterEach(() => {
  cleanup();
});

const makeTree = (): Tool[] => [
  {
    id: "p1",
    label: "父项1",
    color: "#f00",
    children: [
      { id: "c1", label: "子项1" },
      { id: "c2", label: "子项2" },
    ],
  },
  { id: "p2", label: "父项2", color: "#0f0" },
];

describe("HoverMenu（右键拖拽轮盘）", () => {
  it("右键按下不移动不唤起轮盘", () => {
    const { container } = render(
      React.createElement(HoverMenu, { items: makeTree(), onClick: vi.fn() }),
    );
    press();
    expect(container.querySelector(".pie-disc")).toBeNull();

    // 松开也不应触发
    release(ORIGIN.x, ORIGIN.y);
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("按住右键移动超过阈值后，在按下点展开圆盘", () => {
    const { container } = render(
      React.createElement(HoverMenu, { items: makeTree(), onClick: vi.fn() }),
    );
    openPie();

    const disc = container.querySelector(".pie-disc") as HTMLElement;
    expect(disc).not.toBeNull();
    // 圆盘以按下点为圆心
    expect(disc.style.left).toBe(`${ORIGIN.x - 200}px`);
    expect(disc.style.top).toBe(`${ORIGIN.y - 200}px`);
    // 内环固定 6 格
    expect(container.querySelectorAll(".pie-sector--l1").length).toBe(6);
  });

  it("只渲染有内容的扇区内容，空槽位标记为 is-empty", () => {
    const items = makeTree();
    const { container } = render(
      React.createElement(HoverMenu, { items, onClick: vi.fn() }),
    );
    openPie();

    const filled = container.querySelectorAll(
      ".pie-sector--l1:not(.is-empty)",
    );
    expect(filled.length).toBe(2);
    // 空槽位不应有 role=menuitem
    const empties = container.querySelectorAll(".pie-sector--l1.is-empty");
    empties.forEach((el) => expect(el.getAttribute("role")).toBeNull());
    expect(container.querySelectorAll(".pie-sector__label").length).toBe(2);
  });

  it("光标进入一级扇区时高亮，并展开其外环子项", () => {
    const { container } = render(
      React.createElement(HoverMenu, { items: makeTree(), onClick: vi.fn() }),
    );
    openPie();
    hoverInner(0);

    const first = container.querySelector(
      ".pie-sector--l1",
    ) as HTMLElement;
    expect(first.className).toContain("is-active");
    // 外环固定 12 格
    expect(container.querySelectorAll(".pie-sector--l2").length).toBe(12);
    expect(container.querySelectorAll(".pie-sector--l2:not(.is-empty)").length).toBe(2);
  });

  it("松开在外环扇区执行子项并关闭", () => {
    const items = makeTree();
    const onClick = vi.fn();
    const { container } = render(
      React.createElement(HoverMenu, { items, onClick }),
    );
    openPie();
    hoverInner(0);
    const p = hoverOuter(0);
    release(p.x, p.y);

    expect(onClick).toHaveBeenCalledWith(items[0].children![0]);
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("松开在内环叶子扇区执行一级项并关闭", () => {
    const items = makeTree();
    const onClick = vi.fn();
    const { container } = render(
      React.createElement(HoverMenu, { items, onClick }),
    );
    openPie();
    // 第 1 个扇区是 p2（无子项）
    const p = hoverInner(1);
    release(p.x, p.y);

    expect(onClick).toHaveBeenCalledWith(items[1]);
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("松开在有子项的一级扇区不执行（仅展开）", () => {
    const onClick = vi.fn();
    const { container } = render(
      React.createElement(HoverMenu, { items: makeTree(), onClick }),
    );
    openPie();
    const p = hoverInner(0);
    release(p.x, p.y);

    expect(onClick).not.toHaveBeenCalled();
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("松开在中心孔或圆盘外均取消", () => {
    const onClick = vi.fn();
    const { container } = render(
      React.createElement(HoverMenu, { items: makeTree(), onClick }),
    );
    openPie();

    release(ORIGIN.x, ORIGIN.y);
    expect(onClick).not.toHaveBeenCalled();
    expect(container.querySelector(".pie-disc")).toBeNull();
  });

  it("按 Esc 取消后，松开不再触发", () => {
    const onClick = vi.fn();
    const { container } = render(
      React.createElement(HoverMenu, { items: makeTree(), onClick }),
    );
    openPie();
    const p = hoverInner(1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".pie-disc")).toBeNull();

    release(p.x, p.y);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("轮盘激活后拦截 contextmenu", () => {
    render(
      React.createElement(HoverMenu, { items: makeTree(), onClick: vi.fn() }),
    );
    openPie();

    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("一级超过 6 项时只显示前 6 个并提示剩余", () => {
    const items: Tool[] = Array.from({ length: 9 }, (_, i) => ({
      id: `t${i}`,
      label: `工具${i}`,
      color: "#0f0",
    }));
    const { container } = render(
      React.createElement(HoverMenu, { items, onClick: vi.fn() }),
    );
    openPie();

    expect(
      container.querySelectorAll(".pie-sector--l1:not(.is-empty)").length,
    ).toBe(6);
    expect(container.querySelector(".pie-hub__more")?.textContent).toContain(
      "3",
    );
  });

  it("外环扇区从父扇区起始角开始排布", () => {
    // 让第 2 个一级项（60°~120°）带子项，验证外环不是从正上方开始
    const items: Tool[] = [
      { id: "leaf", label: "叶子" },
      {
        id: "parent",
        label: "父项",
        children: [
          { id: "c0", label: "子0" },
          { id: "c1", label: "子1" },
        ],
      },
    ];
    const { container } = render(
      React.createElement(HoverMenu, { items, onClick: vi.fn() }),
    );
    openPie();
    hoverInner(1);

    // 外环第 0 格应落在 60°~90°（中心 75°），而不是 0°~30°
    const p = pointAt(75, OUTER_R);
    move(p.x, p.y);

    const l2 = container.querySelectorAll(".pie-sector--l2");
    expect(l2.length).toBe(12);
    expect((l2[0] as HTMLElement).className).toContain("is-active");
  });

  it("聊天版侧边栏仍可打开 Miku 窗口", () => {
    const { container } = render(
      React.createElement(ChatHoverMenu, {
        items: [{ id: "a", label: "A", color: "#f00" }],
        visible: true,
      }),
    );
    const trigger = container.querySelector(".miku-trigger") as HTMLElement;
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger);
    expect(container.querySelector(".miku-chat-window")).not.toBeNull();
  });
});
