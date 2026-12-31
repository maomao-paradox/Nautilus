import { defaults, type ElementKind, type GodOptions } from "./options";

export interface Target {
  el: Element;
  rect: DOMRect;
  image: boolean;
  kind: ElementKind;
  distance: number;
}

const green = "#39ff88";
const panel = "rgba(7,13,22,.94)";
const round = Math.round;

/** 只展示结构信息，不读取输入值、可编辑文本或图片查询参数。 */
export function describeTarget(
  { el, rect, image }: Target,
  options: GodOptions = defaults,
) {
  const size = options.size ? `${round(rect.width)}×${round(rect.height)}` : "";
  const id = options.id && el.id ? `#${el.id}` : "";
  const name = options.name ? el.getAttribute("name") : null;
  const classes =
    options.classes && el.classList.length
      ? `.${[...el.classList].join(".")}`
      : "";
  const position = options.position
    ? `X:${round(rect.left)} Y:${round(rect.top)}`
    : "";
  if (
    image &&
    (el instanceof HTMLImageElement || el instanceof HTMLInputElement)
  ) {
    const src =
      el instanceof HTMLImageElement ? el.currentSrc || el.src : el.src;
    const file = /^https?:/i.test(src)
      ? src.split(/[?#]/, 1)[0].split("/").pop()
      : "";
    const native =
      options.native && el instanceof HTMLImageElement && el.naturalWidth
        ? `${el.naturalWidth}×${el.naturalHeight}`
        : "";
    return [
      [options.type && "IMG", options.file && (file || "INLINE")]
        .filter(Boolean)
        .join("   "),
      id,
      name,
      classes,
      [size, native].filter(Boolean).join("  /  "),
      position,
    ].filter((line): line is string => Boolean(line));
  }
  const field =
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el
      : null;
  const states = [];
  if (options.disabled && el.matches(":disabled")) states.push("DISABLED");
  if (options.readOnly && field?.readOnly) states.push("READONLY");
  if (
    options.required &&
    (field?.required || (el instanceof HTMLSelectElement && el.required))
  )
    states.push("REQUIRED");
  if (options.limits && field && field.maxLength >= 0)
    states.push(`LEN≤${field.maxLength}`);
  if (
    options.limits &&
    field instanceof HTMLInputElement &&
    field.type === "number"
  ) {
    if (field.min) states.push(`MIN:${field.min}`);
    if (field.max) states.push(`MAX:${field.max}`);
  }
  const type =
    field?.type.toUpperCase() ??
    (el.matches("[contenteditable]") &&
    el instanceof HTMLElement &&
    el.isContentEditable
      ? "EDITABLE"
      : el.tagName.toUpperCase());
  return [
    [options.type && type, id].filter(Boolean).join("   "),
    name,
    classes,
    [size, position].filter(Boolean).join("   "),
    states.join("  "),
  ].filter((line): line is string => Boolean(line));
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  cursor: { x: number; y: number } | null,
  locked?: Target,
  options: GodOptions = defaults,
) {
  if (!cursor) return;
  ctx.font = "bold 12px monospace";
  ctx.textBaseline = "middle";
  const { x, y } = cursor;
  const accent = locked ? green : "#00e5ff";
  ctx.strokeStyle = accent;
  const label = `X:${round(x)} Y:${round(y)}`;
  const width = ctx.measureText(label).width + 12;
  const lx = Math.max(2, x + width + 18 > innerWidth ? x - width - 16 : x + 16);
  const ly = y + 40 > innerHeight ? y - 36 : y + 16;
  ctx.fillStyle = panel;
  ctx.fillRect(lx, ly, width, 18);
  ctx.fillStyle = accent;
  ctx.fillText(label, lx + 6, ly + 9);
  if (!locked) return;

  const lines = describeTarget(locked, options);
  if (!lines.length) return;
  const w = Math.min(246, innerWidth - 16);
  const h = lines.length * 18 + 14;
  const r = locked.rect;
  // 优先贴近目标，放不下时改用鼠标另一侧。
  const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
  const top = Math.max(8, Math.min(r.top, innerHeight - h - 8));
  const positions = [
    [left, r.top - h - 14],
    [left, r.bottom + 14],
    [r.right + 14, top],
    [r.left - w - 14, top],
    [left, y - h - 44],
    [left, y + 44],
  ];
  const pos = positions.find(
    ([a, b]) =>
      a >= 8 &&
      a + w <= innerWidth - 8 &&
      b >= 8 &&
      b + h <= innerHeight - 8 &&
      (x < a - 18 || x > a + w + 18 || y < b - 38 || y > b + h + 38) &&
      (lx + width < a || lx > a + w || ly + 18 < b || ly > b + h),
  );
  if (!pos) return;
  const [a, b] = pos;
  const tx = Math.max(r.left, Math.min(r.right, a + w / 2));
  const ty = Math.max(r.top, Math.min(r.bottom, b + h / 2));
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(tx, b + h / 2);
  ctx.lineTo(a + w / 2, b + h / 2);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = panel;
  ctx.fillRect(a, b, w, h);
  ctx.fillStyle = green;
  ctx.fillRect(a, b, 3, h);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? green : "#e2edf6";
    const text = line.length > 30 ? line.slice(0, 29) + "…" : line;
    ctx.fillText(text, a + 11, b + 16 + i * 18, w - 20);
  });
}
