import { afterEach, expect, it, vi } from "vitest";

vi.mock("@nightingale/utils", () => ({
  installGlobalLogger: vi.fn(),
  syncGlobalLoggerFromStorage: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

it("显示选中元素的源码，忽略过期结果，并提示空选中或读取失败", async () => {
  const setPage = vi.fn();
  const onShown = { addListener: vi.fn<(listener: (win: Window) => void) => void>() };
  const onHidden = { addListener: vi.fn<(listener: () => void) => void>() };
  const onSelectionChanged = { addListener: vi.fn<(listener: () => void) => void>() };
  const evaluate = vi.fn<(expression: string, callback: (result: unknown, error?: object) => void) => void>();
  const sidebar = { setPage, onShown, onHidden };
  const createSidebarPane = vi.fn((_: string, ready: (pane: typeof sidebar) => void) => ready(sidebar));
  vi.stubGlobal("chrome", {
    devtools: {
      panels: { create: vi.fn(), elements: { createSidebarPane, onSelectionChanged } },
      inspectedWindow: { eval: evaluate },
    },
  });

  await import("@nightingale/pages/devtools/main");

  expect(createSidebarPane).toHaveBeenCalledWith("摸鱼板块", expect.any(Function));
  expect(setPage).toHaveBeenCalledWith("pages/devtools/fish.html");
  const [[show]] = onShown.addListener.mock.calls;
  const [[hide]] = onHidden.addListener.mock.calls;
  const [[select]] = onSelectionChanged.addListener.mock.calls;
  const output = document.createElement("code");
  output.id = "selected-element";
  document.body.append(output);
  select();
  expect(evaluate).not.toHaveBeenCalled();

  show(window);
  select();
  expect(evaluate).toHaveBeenLastCalledWith(expect.stringContaining("$0?.outerHTML"), expect.any(Function));
  const [[, previous], [, current]] = evaluate.mock.calls;
  current("<button>当前元素</button>");
  previous("<div>旧元素</div>");
  expect(output.textContent).toBe("<button>当前元素</button>");
  expect(output.childElementCount).toBe(0);

  select();
  evaluate.mock.calls.at(-1)![1](null);
  expect(output.textContent).toContain("选择一个元素");
  select();
  evaluate.mock.calls.at(-1)![1](undefined, { isException: true });
  expect(output.textContent).toContain("无法读取");
  select();
  hide();
  evaluate.mock.calls.at(-1)![1]("<div>过期元素</div>");
  expect(output.textContent).toContain("无法读取");
  output.remove();
});
