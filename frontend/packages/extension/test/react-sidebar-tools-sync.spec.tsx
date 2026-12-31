/**
 * @file test/react-sidebar-tools-sync.spec.tsx
 * @description 验证侧边栏工具列表的同步链路：
 *              props.tools 变化、事件总线更新都能让轮盘一级扇区重新渲染。
 */
import React from "react";
import { render, act, fireEvent } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Tool } from "@shared/types";
import { bus } from "@nightingale/event/bus";
import SidebarApp from "@nightingale/modules/hovermenu/App";

const ORIGIN = { x: 400, y: 300 };

/** 通过右键拖拽展开轮盘 */
const openPie = (): void => {
  fireEvent.mouseDown(window, {
    button: 2,
    clientX: ORIGIN.x,
    clientY: ORIGIN.y,
  });
  fireEvent.mouseMove(window, { clientX: ORIGIN.x + 10, clientY: ORIGIN.y });
};

const filledCount = (container: HTMLElement): number =>
  container.querySelectorAll(".pie-sector--l1:not(.is-empty)").length;

afterEach(() => {
  // 清理总线监听，避免用例间互相污染
  bus.all.clear();
});

const makeTool = (id: string): Tool => ({ id, label: id, color: "#0f0" });

it("props.tools 变化时同步到轮盘一级扇区", () => {
  const { container, rerender } = render(
    React.createElement(SidebarApp, {
      tools: [makeTool("a"), makeTool("b")],
      visible: true,
    }),
  );
  openPie();
  expect(filledCount(container)).toBe(2);

  rerender(
    React.createElement(SidebarApp, { tools: [makeTool("c")], visible: true }),
  );
  expect(filledCount(container)).toBe(1);
});

it("bus 事件更新时同步到轮盘一级扇区", () => {
  const { container } = render(
    React.createElement(SidebarApp, {
      tools: [makeTool("a"), makeTool("b")],
      visible: true,
    }),
  );
  openPie();
  expect(filledCount(container)).toBe(2);

  act(() => {
    bus.emit("update:sidebar:tools", [
      makeTool("x"),
      makeTool("y"),
      makeTool("z"),
    ]);
  });
  expect(filledCount(container)).toBe(3);
});
