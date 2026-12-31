import { getShadowContext } from "@nightingale/document-api";
import { drawHud, type Target } from "./hud";

import { defaults, type GodOptions, type ElementKind } from "./options";

// 非渲染结构标签不参与全元素标记。
const structural = new Set([
  "HTML",
  "HEAD",
  "BODY",
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "META",
  "LINK",
  "TITLE",
  "BASE",
  "TEMPLATE",
  "SOURCE",
  "TRACK",
  "PARAM",
  "BR",
  "WBR",
  "MAP",
  "AREA",
]);
export function kindOf(el: Element): ElementKind | undefined {
  if (el instanceof HTMLImageElement) return "image";
  if (el instanceof HTMLInputElement) {
    switch (el.type) {
      case "image":
        return "image";
      case "button":
      case "reset":
      case "submit":
        return "button";
      case "checkbox":
      case "radio":
        return "choice";
      case "range":
      case "color":
        return "other";
      case "hidden":
        return;
      default:
        return "input";
    }
  }
  if (el instanceof HTMLTextAreaElement) return "textarea";
  if (el instanceof HTMLSelectElement) return "select";
  if (el instanceof HTMLButtonElement) return "button";
  if (el.matches("a[href]")) return "link";
  if (
    el.matches("[contenteditable]") &&
    el instanceof HTMLElement &&
    el.isContentEditable
  )
    return "editable";
  if (structural.has(el.tagName.toUpperCase())) return;
  return "other";
}
const inputColor = "#ff389d";
const otherColor = "#a78bfa";

/** 按鼠标到有限边段的距离选边，再取该边中点，而非直接比较四个中点。 */
export function nearestEdge(rect: DOMRectReadOnly, x: number, y: number) {
  const { left, right, top, bottom, width, height } = rect;
  const dx = Math.max(left - x, 0, x - right);
  const dy = Math.max(top - y, 0, y - bottom);
  const vertical = Math.min(Math.abs(x - left), Math.abs(x - right));
  const horizontal = Math.min(Math.abs(y - top), Math.abs(y - bottom));
  const cx = left + width / 2;
  const cy = top + height / 2;
  // 鼠标在角的外侧时两边等距，选择中点更近的边。
  const diff = vertical ** 2 + dy ** 2 - (horizontal ** 2 + dx ** 2);
  const side =
    diff === 0
      ? vertical ** 2 + (y - cy) ** 2 <= horizontal ** 2 + (x - cx) ** 2
      : diff < 0;
  return side ? [x < cx ? left : right, cy] : [cx, y < cy ? top : bottom];
}

export default function createGodMode() {
  let cleanup: (() => void) | undefined;

  let options = defaults;
  async function enable(next: Partial<GodOptions> = {}) {
    const { shadowRoot } = getShadowContext();
    if (!shadowRoot) return false;
    // 绘制循环直接使用最新配置，保留鼠标位置和现有观察器。
    options = { ...defaults, ...next };
    if (cleanup) return true;
    if (!shadowRoot) return false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.id = "shadow-app-godMode";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483647";
    shadowRoot.appendChild(canvas);

    const visible = new Set<Element>();
    let cursor: { x: number; y: number } | null = null;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const scale = window.devicePixelRatio || 1;
      const w = Math.round(innerWidth * scale);
      const h = Math.round(innerHeight * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      const items: Target[] = [];
      let locked: Target | undefined;
      for (const el of visible) {
        const kind = kindOf(el);
        if (!kind || !options[kind]) continue;
        if (
          !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        )
          continue;
        const rect = el.getBoundingClientRect();
        if (
          !rect.width ||
          !rect.height ||
          rect.right <= 0 ||
          rect.bottom <= 0 ||
          rect.left >= innerWidth ||
          rect.top >= innerHeight
        )
          continue;
        const image = kind === "image";
        // 以矩形而非中心点测距，长输入框的两端也能命中。
        const distance = cursor
          ? Math.hypot(
              Math.max(rect.left - cursor.x, 0, cursor.x - rect.right),
              Math.max(rect.top - cursor.y, 0, cursor.y - rect.bottom),
            )
          : Infinity;
        const item = { el, rect, image, kind, distance };
        items.push(item);
        if (
          distance <= 24 &&
          (!locked ||
            distance < locked.distance ||
            (distance === locked.distance &&
              rect.width * rect.height <
                locked.rect.width * locked.rect.height))
        )
          locked = item;
      }
      // 只限制连线，远处目标仍保留角框。
      const linked = new Set(
        items
          .filter(({ distance }) => distance > 0 && distance < 400)
          .sort(
            (a, b) =>
              a.distance - b.distance ||
              a.rect.width * a.rect.height - b.rect.width * b.rect.height,
          )
          .slice(0, 10),
      );
      for (const item of items) {
        const { rect, distance, kind } = item;
        const active = locked === item;
        const color = item.image
          ? "#00e5ff"
          : kind === "other"
            ? otherColor
            : inputColor;
        const near = Math.max(0, 1 - distance / 220);
        ctx.strokeStyle = active ? "#39ff88" : color;
        ctx.lineWidth = active ? 2 : 1.5;
        ctx.globalAlpha = active ? 1 : 0.58 + 0.32 * near;
        const arm = Math.min(active ? 14 : 9, rect.width / 3, rect.height / 3);
        ctx.beginPath();
        for (const dx of [1, -1])
          for (const dy of [1, -1]) {
            const x = dx === 1 ? rect.left : rect.right;
            const y = dy === 1 ? rect.top : rect.bottom;
            ctx.moveTo(x + arm * dx, y);
            ctx.lineTo(x, y);
            ctx.lineTo(x, y + arm * dy);
          }
        ctx.stroke();
        if (!cursor || !linked.has(item)) continue;
        const { x, y } = cursor;
        const [sx, sy] = nearestEdge(rect, x, y);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(x, y);
        ctx.globalAlpha = active
          ? 0.9
          : 0.5 * Math.min(1, (400 - distance) / 250);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      drawHud(ctx, cursor, locked, options);
      if (visible.size) frame = requestAnimationFrame(draw);
    };

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.target.isConnected)
          visible.add(entry.target);
        else visible.delete(entry.target);
      }
      if (!frame) frame = requestAnimationFrame(draw);
    });
    function track(node: Node, added: boolean) {
      if (!(node instanceof Element)) return;
      const update = (el: Element) => {
        if (!kindOf(el)) return;
        if (added) observer.observe(el);
        else {
          observer.unobserve(el);
          visible.delete(el);
        }
      };
      update(node);
      node.querySelectorAll("*").forEach(update);
    }
    track(document.documentElement, true);
    const changes = new MutationObserver((records) => {
      for (const record of records) {
        record.removedNodes.forEach((node) => track(node, false));
        record.addedNodes.forEach((node) => track(node, true));
        if (record.type === "attributes") {
          const el = record.target as Element;
          if (el.isConnected && kindOf(el)) observer.observe(el);
          else {
            observer.unobserve(el);
            visible.delete(el);
          }
          if (!frame) frame = requestAnimationFrame(draw);
        }
      }
    });
    changes.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributeFilter: ["contenteditable", "href"],
    });
    // 空视口仅在交互和窗口尺寸改变时刷新 HUD。
    const refresh = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const move = (event: MouseEvent) => {
      cursor = { x: event.clientX, y: event.clientY };
      refresh();
    };
    const leave = () => {
      cursor = null;
      refresh();
    };
    refresh();
    window.addEventListener("resize", refresh);
    window.addEventListener("mousemove", move, true);
    document.addEventListener("mouseleave", leave);
    window.addEventListener("blur", leave);
    cleanup = () => {
      window.removeEventListener("resize", refresh);
      cancelAnimationFrame(frame);
      observer.disconnect();
      changes.disconnect();
      window.removeEventListener("mousemove", move, true);
      document.removeEventListener("mouseleave", leave);
      window.removeEventListener("blur", leave);
      canvas.remove();
    };
    return true;
  }
  return {
    enable,
    disable() {
      cleanup?.();
      cleanup = undefined;
    },
  };
}
