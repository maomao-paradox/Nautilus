import { afterEach, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { shadowRoot, shadowContext } from "@/document-api";
import createChat from "@/modules/sidebarChat";
import createMenu from "@/modules/hovermenu";

vi.mock("@/document-api", async () => {
  const actual = await import("@/document-api/shadow-dom");
  // 与生产 widget host 等价的独立 ShadowRoot，测试中同步可用
  const testShadowRoot = document
    .createElement("div")
    .attachShadow({ mode: "open" });
  const context = { shadowHost: null, shadowRoot: testShadowRoot };
  return {
    ...actual,
    shadowRoot: testShadowRoot,
    shadowContext: context,
    // sidebarChat 同步读取 getShadowContext；hovermenu 走 refreshShadowContext
    getShadowContext: vi.fn(() => context),
    refreshShadowContext: vi.fn(async () => context),
    injectStyles: vi.fn(),
  };
});

vi.mock("react-dom/client", () => ({
  createRoot: vi.fn(() => ({ render: vi.fn(), unmount: vi.fn() })),
}));
vi.mock("@/modules/hovermenu/App", () => ({ default: () => null }));
// 合并后文本编排器位于 text-features.ts，且不再拥有独立 React root
vi.mock("@/modules/hovermenu/text-features", () => ({
  default: class {
    start = vi.fn();
    stop = vi.fn();
    updateOptions = vi.fn();
    updateTools = vi.fn();
    attachPanels = vi.fn();
    createToolGroup = vi.fn();
  },
}));
vi.mock("@/modules/sidebarChat/App", () => ({ default: () => null }));
vi.mock("@/modules/sidebarChat/proactive-chat", () => ({ enableProactiveReminder: vi.fn() }));
vi.mock("@/stores", () => ({ storage: { ext: { local: { get: async () => null } } } }));
vi.mock("@/config", () => ({ appConfigKey: "config", shadowHostId: "test-shadow" }));

afterEach(() => {
  shadowRoot!.replaceChildren();
  shadowContext.shadowRoot?.replaceChildren();
  vi.clearAllMocks();
});

it.each([true, false])("轮盘和聊天栏独立挂载，轮盘先加载：%s", async (menuFirst) => {
  const menu = createMenu({} as AppContext);
  const chat = createChat({} as AppContext);
  for (const module of menuFirst ? [menu, chat] : [chat, menu]) await module.enable();
  const menuNode = shadowRoot!.getElementById("shadow-app-hovermenu");
  const chatNode = shadowRoot!.getElementById("shadow-app-sidebarChat");
  expect(menuNode).toBeTruthy();
  expect(chatNode).toBeTruthy();
  expect(createRoot).toHaveBeenCalledWith(menuNode);
  expect(createRoot).toHaveBeenCalledWith(chatNode);
  menu.disable();
  expect(shadowRoot!.children).toHaveLength(1);
  expect(shadowRoot!.firstElementChild).toBe(chatNode);
});

it("聊天栏首次创建失败后复用自己的容器重试", async () => {
  const chat = createChat({} as AppContext);
  vi.mocked(createRoot).mockImplementationOnce(() => { throw new Error("模拟挂载失败"); });
  await chat.enable();
  const target = shadowRoot!.getElementById("shadow-app-sidebarChat");
  expect(target).toBeTruthy();
  await chat.enable();
  expect(createRoot).toHaveBeenCalledTimes(2);
  expect(createRoot).toHaveBeenLastCalledWith(target);
  expect(shadowRoot!.children).toHaveLength(1);
});
