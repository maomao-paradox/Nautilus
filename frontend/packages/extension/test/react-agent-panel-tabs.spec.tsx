/**
 * @file test/react-agent-panel-tabs.spec.tsx
 * @description 验证 AI 助手面板：点击标签会真正切换到对应内容，
 *              并且内容区滚动位置复位到顶部。
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

// 打桩 AI 助手 Hook，隔离 chrome.devtools 等运行时依赖；
// 用真实的 useState 模拟 activeTab，才能验证「点击后内容真的切换」。
const mockState = vi.hoisted(() => {
  const state = { activeTab: "chat" };
  return {
    state,
    hook: {
      setActiveTab: vi.fn(),
      notifications: [],
      instructionInput: "",
      setInstructionInput: vi.fn(),
      executionResult: "",
      executionError: "",
      executionLoading: false,
      generatedCode: "",
      codeInput: "",
      setCodeInput: vi.fn(),
      codeExecutionResult: "",
      codeExecutionLoading: false,
      codeLoadingText: "",
      chatHistory: [],
      settingsForm: {},
      setSettingsForm: vi.fn(),
      modelPresets: [],
      selectedPresetId: "",
      setSelectedPresetId: vi.fn(),
      presetName: "",
      setPresetName: vi.fn(),
      executionSettings: { showGeneratedCode: false },
      setExecutionSettings: vi.fn(),
      handleInstructionKeydown: vi.fn(),
      executeNaturalLanguageCommand: vi.fn(),
      clearInstruction: vi.fn(),
      saveCurrentInstruction: vi.fn(),
      runCode: vi.fn(),
      clearCodeOutput: vi.fn(),
      explainCode: vi.fn(),
      clearChatHistory: vi.fn(),
      clearDeepSeekSession: vi.fn(),
      exportChatHistory: vi.fn(),
      saveSettings: vi.fn(),
      handlePresetChange: vi.fn(),
      saveCurrentAsModelPreset: vi.fn(),
      deleteSelectedModelPreset: vi.fn(),
      isCustomProviderSelected: false,
      isBuiltInProviderSelected: false,
    },
  };
});

vi.mock("@nightingale/pages/devtools/agent/hooks/useAIAssistant", () => ({
  useAIAssistant: () => {
    const [activeTab, setActiveTab] = React.useState(mockState.state.activeTab);
    mockState.hook.setActiveTab = (key: string) => {
      mockState.state.activeTab = key;
      setActiveTab(key);
    };
    return { ...mockState.hook, activeTab, setActiveTab: mockState.hook.setActiveTab };
  },
}));

import PanelApp from "@nightingale/pages/devtools/agent/App";

it("点击标签后只显示对应面板，且滚动位置复位", async () => {
  const { container } = render(<PanelApp />);

  // 初始只应渲染当前（对话模式）面板
  const visiblePanes = () =>
    Array.from(container.querySelectorAll<HTMLElement>(".ant-tabs-tabpane")).filter(
      (pane) => !pane.classList.contains("ant-tabs-tabpane-hidden"),
    );
  expect(visiblePanes()).toHaveLength(1);

  const content = container.querySelector<HTMLElement>(".ant-tabs-content");
  expect(content).not.toBeNull();
  content!.scrollTop = 240;

  await userEvent.click(screen.getByRole("tab", { name: "代码模式" }));

  expect(mockState.state.activeTab).toBe("code");
  // 关键：旧面板必须被隐藏，否则视觉上就是「点了没切换」
  expect(visiblePanes()).toHaveLength(1);
  expect(visiblePanes()[0].textContent).toContain("代码编辑");
  expect(content!.scrollTop).toBe(0);
  // 同一个滚动节点必须被复用（未被重建），否则滚动复位会落到旧节点上
  expect(container.querySelector(".ant-tabs-content")).toBe(content);
});
