import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AITerminalView from "@nightingale/pages/options/views/AITerminalView";
import { normalizeAIConfig } from "@nightingale/service-worker/chrome-api/ai-config";

const mocks = vi.hoisted(() => ({
  loadAIConfig: vi.fn(),
  saveAIConfig: vi.fn(),
  isBackendAvailable: vi.fn(),
  resolveBackendConfig: vi.fn(),
}));

vi.mock("@nightingale/service-worker/chrome-api", () => ({
  loadAIConfig: mocks.loadAIConfig,
  saveAIConfig: mocks.saveAIConfig,
}));

vi.mock("@nightingale/services/memory", () => ({
  getMemoryBackendClient: () => ({ isAvailable: mocks.isBackendAvailable }),
  resolveMemoryBackendConfig: mocks.resolveBackendConfig,
}));

describe("AI terminal connection mode", () => {
  beforeEach(() => {
    mocks.loadAIConfig.mockResolvedValue({
      connectionMode: "custom",
      provider: "openai",
      modelId: "test-model",
      apiBaseUrl: "https://example.test/v1",
      apiKey: "test-key",
      systemPrompt: "Be helpful",
    });
    mocks.saveAIConfig.mockResolvedValue({});
    mocks.isBackendAvailable.mockResolvedValue(true);
    mocks.resolveBackendConfig.mockResolvedValue({
      baseUrl: "http://127.0.0.1:8790",
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps older saved configurations in custom mode", () => {
    expect(normalizeAIConfig({ provider: "openai" }).connectionMode).toBe("custom");
    expect(normalizeAIConfig({ connectionMode: "backend" }).connectionMode).toBe(
      "backend",
    );
  });

  it("shows mutually exclusive settings and streams through the backend proxy", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        'data: {"choices":[{"delta":{"content":"代理回复"}}]}\n\ndata: [DONE]\n\n',
        { headers: { "Content-Type": "text/event-stream" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<AITerminalView />);
    const backendTab = await screen.findByRole("tab", { name: "后端代理" });
    const customTab = screen.getByRole("tab", { name: "自定义" });

    fireEvent.click(backendTab);
    expect(backendTab.getAttribute("aria-selected")).toBe("true");
    expect(customTab.getAttribute("aria-selected")).toBe("false");
    expect(screen.queryByLabelText("提供商")).toBeNull();
    expect(screen.getByText("/api/v1/chat")).toBeTruthy();
    await waitFor(() => {
      expect(mocks.saveAIConfig).toHaveBeenCalledWith(
        { connectionMode: "backend" },
      );
    });

    fireEvent.change(screen.getByPlaceholderText("输入指令，Enter 发送"), {
      target: { value: "你好" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    await screen.findByText("代理回复");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8790/api/v1/chat",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          messages: [
            { role: "system", content: "Be helpful" },
            { role: "user", content: "你好" },
          ],
          stream: true,
        }),
      }),
    );

    fireEvent.click(customTab);
    await waitFor(() => {
      expect(customTab.getAttribute("aria-selected")).toBe("true");
      expect(screen.getByLabelText("提供商")).toBeTruthy();
    });
    expect(backendTab.getAttribute("aria-selected")).toBe("false");
    expect(screen.getByRole("button", { name: "保存自定义设置" })).toBeTruthy();
  });
});
