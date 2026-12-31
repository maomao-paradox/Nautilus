import { expect, it, vi, afterEach } from "vitest";
import { shadowRoot } from "@nightingale/document-api";
import createGodMode, { nearestEdge } from "@nightingale/modules/godMode";
import { defaultModuleConfigs } from "@nightingale/modules";

vi.mock("@nightingale/document-api", () => ({
  shadowRoot: document.createElement("div").attachShadow({ mode: "open" }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it("面板只连接受检标签页，切换配置立即发送，关闭时断开", async () => {
  document.body.innerHTML =
    '<input id="enabled" type="checkbox"><output></output><section id="targets"></section><section id="fields"></section>';
  const port = {
    postMessage: vi.fn(),
    disconnect: vi.fn(),
    onMessage: { addListener: vi.fn() },
    onDisconnect: { addListener: vi.fn() },
  };
  const connect = vi.fn(() => port);
  const set = vi.fn();
  vi.stubGlobal("chrome", {
    devtools: { inspectedWindow: { tabId: 42 } },
    tabs: { connect, onUpdated: { addListener: vi.fn() } },
    storage: {
      local: {
        get: async () => ({ "nautilus-god-mode": { image: false } }),
        set,
      },
    },
  });
  await import("@nightingale/pages/devtools/god-mode");
  const toggle = document.querySelector<HTMLInputElement>("#enabled")!;
  expect(document.querySelector("#targets label")!.textContent).toContain(
    "Text input",
  );
  expect(
    [...document.querySelectorAll("#targets label")].some((label) =>
      label.textContent?.includes("All elements"),
    ),
  ).toBe(true);
  expect(connect).not.toHaveBeenCalled();
  toggle.click();
  expect(connect).toHaveBeenCalledWith(42, {
    frameId: 0,
    name: "nautilus-god-mode",
  });
  expect(port.postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ image: false }),
  );
  document.querySelector<HTMLInputElement>("#targets input")!.click();
  document.querySelector<HTMLInputElement>("#fields input")!.click();
  expect(port.postMessage).toHaveBeenCalledTimes(3);
  expect(port.postMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ input: false, type: false }),
  );
  expect(set).toHaveBeenCalledTimes(2);
  toggle.click();
  expect(port.disconnect).toHaveBeenCalledOnce();
});

it.each([
  [5, 25, 10, 30],
  [230, 35, 210, 30],
  [12, 19, 110, 20],
  [208, 45, 110, 40],
  [13, 21, 110, 20],
  [0, 0, 10, 30],
])("鼠标 (%d,%d) 连接最近边的中点", (x, y, sx, sy) => {
  expect(nearestEdge(new DOMRect(10, 20, 200, 20), x, y)).toEqual([sx, sy]);
});

it("图片只显示文件名与尺寸，不暴露查询参数", async () => {
  const { describeTarget } = await import("@nightingale/modules/godMode/hud");
  const el = document.createElement("img");
  el.src = "https://example.com/avatar.png?token=secret#fragment";
  expect(
    describeTarget({
      el,
      rect: new DOMRect(0, 0, 40, 40),
      image: true,
      kind: "image",
      distance: 0,
    }),
  ).toEqual(["IMG   avatar.png", "40×40", "X:0 Y:0"]);
});

it("所有元素标签属于 other 类型并显示标签名，结构标签被排除", async () => {
  const { kindOf } = await import("@nightingale/modules/godMode");
  const { describeTarget } = await import("@nightingale/modules/godMode/hud");
  const div = document.createElement("div");
  const p = document.createElement("p");
  const span = document.createElement("span");
  expect([div, p, span].map(kindOf)).toEqual(["other", "other", "other"]);
  expect(kindOf(document.body)).toBeUndefined();
  expect(kindOf(document.createElement("script"))).toBeUndefined();
  div.id = "box";
  expect(
    describeTarget({
      el: div,
      rect: new DOMRect(0, 0, 100, 40),
      image: false,
      kind: "other",
      distance: 0,
    }),
  ).toEqual(["DIV   #box", "100×40   X:0 Y:0"]);
});

it("默认关闭，只绘制相交的目标，动态输入框加入后跟随鼠标，关闭释放画布", async () => {
  expect(defaultModuleConfigs.godMode.enabled).toBe(false);
  const ctx = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 7 }),
    arc: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  const observe = vi.fn();
  const disconnect = vi.fn();
  let intersect!: (
    entries: { target: Element; isIntersecting: boolean }[],
  ) => void;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: typeof intersect) {
        intersect = cb;
      }
      observe = observe;
      unobserve = vi.fn();
      disconnect = disconnect;
    },
  );
  let draw!: FrameRequestCallback;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    draw = cb;
    return 1;
  });
  const cancel = vi.fn();
  vi.stubGlobal("cancelAnimationFrame", cancel);
  document.body.innerHTML =
    '<picture><img></picture><div style="background-image:url(test)"></div>';
  const image = document.querySelector("img")!;
  const input = document.createElement("textarea");
  for (const el of [image, input]) {
    el.checkVisibility = () => true;
    el.getBoundingClientRect = () => new DOMRect(10, 20, 200, 20);
  }
  const mode = createGodMode();
  mode.enable();
  mode.enable();
  expect(observe).toHaveBeenCalledTimes(3);
  expect(shadowRoot!.querySelector("canvas")!.style.pointerEvents).toBe("none");
  document.body.append(input);
  await Promise.resolve();
  expect(observe).toHaveBeenCalledWith(input);
  intersect([
    { target: image, isIntersecting: true },
    { target: input, isIntersecting: false },
  ]);
  draw(0);
  expect(ctx.stroke).toHaveBeenCalledOnce();
  expect(ctx.fillText).not.toHaveBeenCalled();
  window.dispatchEvent(
    new MouseEvent("mousemove", { clientX: 60, clientY: 25 }),
  );
  draw(8);
  expect(ctx.lineTo).not.toHaveBeenCalledWith(60, 25);
  expect(ctx.fillText.mock.calls.map(([text]) => text)).toContain(
    "IMG   INLINE",
  );
  ctx.fillText.mockClear();
  ctx.moveTo.mockClear();
  input.getBoundingClientRect = () => new DOMRect(10, 20, 120, 16);
  input.id = "comment";
  input.value = "secret";
  input.required = true;
  intersect([{ target: input, isIntersecting: true }]);
  window.dispatchEvent(
    new MouseEvent("mousemove", { clientX: 12, clientY: 19 }),
  );
  draw(16);
  expect(ctx.moveTo).toHaveBeenCalledWith(110, 20);
  expect(ctx.moveTo).toHaveBeenCalledWith(70, 20);
  const labels = () => ctx.fillText.mock.calls.map(([text]) => text);
  expect(labels()).toContain("TEXTAREA   #comment");
  expect(labels()).toContain("REQUIRED");
  expect(labels()).toContain("X:12 Y:19");
  expect(labels().join()).not.toMatch(/secret|IMG   INLINE/);
  expect(ctx.arc).not.toHaveBeenCalled();
  expect(ctx.lineTo).toHaveBeenCalledWith(12, 19);
  // 不移动鼠标、不重新挂载，配置应在下一帧生效。
  const canvas = shadowRoot!.querySelector("canvas");
  ctx.fillText.mockClear();
  mode.enable({ id: false, required: false, position: false });
  draw(17);
  expect(labels()).toEqual(["X:12 Y:19", "TEXTAREA", "120×16"]);
  ctx.fillText.mockClear();
  mode.enable({ textarea: false, image: false });
  draw(18);
  expect(labels()).toEqual(["X:12 Y:19"]);
  expect(shadowRoot!.querySelector("canvas")).toBe(canvas);
  mode.enable();
  // 鼠标进入输入框后保留锁定信息，仅邻近图片连线。
  image.getBoundingClientRect = () => new DOMRect(10, 70, 200, 20);
  ctx.fillText.mockClear();
  window.dispatchEvent(
    new MouseEvent("mousemove", { clientX: 50, clientY: 25 }),
  );
  draw(20);
  expect(labels()).toContain("TEXTAREA   #comment");
  expect(
    ctx.lineTo.mock.calls.filter(([x, y]) => x === 50 && y === 25),
  ).toHaveLength(1);
  image.getBoundingClientRect = () => new DOMRect(10, 20, 200, 20);
  ctx.fillText.mockClear();
  window.dispatchEvent(
    new MouseEvent("mousemove", { clientX: 500, clientY: 300 }),
  );
  draw(24);
  expect(labels()).toEqual(["X:500 Y:300"]);
  expect(ctx.arc).not.toHaveBeenCalled();
  // 此时图片距离约 389px，输入框距离约 455px。
  const links = () =>
    ctx.lineTo.mock.calls.filter(([x, y]) => x === 500 && y === 300);
  expect(links()).toHaveLength(1);
  ctx.lineTo.mockClear();
  mode.enable({ image: false });
  draw(25);
  expect(links()).toHaveLength(0);
  mode.enable();
  // 全元素默认关闭，实时开启后立即参与锁定与连线。
  const box = document.body.appendChild(document.createElement("div"));
  box.checkVisibility = () => true;
  box.getBoundingClientRect = () => new DOMRect(520, 290, 20, 20);
  intersect([{ target: box, isIntersecting: true }]);
  ctx.lineTo.mockClear();
  draw(26);
  expect(links()).toHaveLength(1);
  ctx.fillText.mockClear();
  ctx.lineTo.mockClear();
  mode.enable({ other: true });
  draw(27);
  expect(links()).toHaveLength(2);
  expect(labels()).toContain("DIV");
  intersect([{ target: box, isIntersecting: false }]);
  mode.enable();
  const extra = Array.from({ length: 11 }, (_, i) => {
    const target = document.body.appendChild(document.createElement("input"));
    target.checkVisibility = () => true;
    target.getBoundingClientRect = () => new DOMRect(150 + i * 20, 290, 20, 20);
    return { target, isIntersecting: true };
  });
  intersect(extra);
  ctx.lineTo.mockClear();
  ctx.moveTo.mockClear();
  draw(28);
  expect(links()).toHaveLength(10);
  expect(ctx.moveTo).not.toHaveBeenCalledWith(170, 300);
  expect(ctx.moveTo).toHaveBeenCalledWith(370, 300);
  intersect(extra.map(({ target }) => ({ target, isIntersecting: false })));
  ctx.fillText.mockClear();
  document.dispatchEvent(new MouseEvent("mouseleave"));
  draw(32);
  expect(labels()).toEqual([]);
  mode.disable();
  expect(cancel).toHaveBeenCalledWith(1);
  expect(disconnect).toHaveBeenCalledOnce();
  expect(shadowRoot!.querySelector("canvas")).toBeNull();
});
