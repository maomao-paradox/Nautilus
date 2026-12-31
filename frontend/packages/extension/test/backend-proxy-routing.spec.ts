import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadAIConfig: vi.fn(),
  isBackendAvailable: vi.fn(),
  resolveBackendConfig: vi.fn(),
}));

vi.mock("@nightingale/service-worker/chrome-api/ai-config", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@nightingale/service-worker/chrome-api/ai-config")>();
  return { ...actual, loadAIConfig: mocks.loadAIConfig };
});

vi.mock("@nightingale/services/memory", () => ({
  getMemoryBackendClient: () => ({ isAvailable: mocks.isBackendAvailable }),
  resolveMemoryBackendConfig: mocks.resolveBackendConfig,
}));

import { completeChatFlow } from "@nightingale/service-worker/deepseek";

describe("global backend proxy routing", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("routes incompatible providers through /api/v1/chat and keeps streaming tools and images", async () => {
    mocks.loadAIConfig.mockResolvedValue({
      connectionMode: "backend",
      modelId: "stale-extension-model",
      systemPrompt: "Global system prompt",
    });
    mocks.isBackendAvailable.mockResolvedValue(true);
    mocks.resolveBackendConfig.mockResolvedValue({
      baseUrl: "http://127.0.0.1:8790",
      token: "backend-token",
    });

    const response = new Response(
      'data: {"choices":[{"delta":{"content":"proxied"}}]}\n\ndata: [DONE]\n\n',
      { headers: { "Content-Type": "text/event-stream" } },
    );
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(response);
    const onData = vi.fn();

    await completeChatFlow(
      "Describe this",
      "test-role",
      { onData },
      "anthropic",
      "provider-specific-model",
      "provider-specific-key",
      "https://provider.example",
      undefined,
      {
        tools: [
          {
            type: "function",
            function: { name: "test_tool", parameters: { type: "object" } },
          },
        ],
        imageDataUrls: ["data:image/png;base64,aGVsbG8="],
      },
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://127.0.0.1:8790/api/v1/chat");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer backend-token",
    );
    expect(new Headers(init?.headers).get("X-API-Key")).toBe("backend-token");
    expect(JSON.parse(String(init?.body))).toEqual({
      messages: [
        { role: "system", content: "Global system prompt" },
        {
          role: "user",
          content: [
            { type: "text", text: "Describe this" },
            {
              type: "image_url",
              image_url: { url: "data:image/png;base64,aGVsbG8=" },
            },
          ],
        },
      ],
      stream: true,
      tools: [
        {
          type: "function",
          function: { name: "test_tool", parameters: { type: "object" } },
        },
      ],
      tool_choice: "auto",
    });
    expect(onData).toHaveBeenCalledWith("proxied");
  });

  it("does not fall back to a provider when the backend is offline", async () => {
    mocks.loadAIConfig.mockResolvedValue({ connectionMode: "backend" });
    mocks.isBackendAvailable.mockResolvedValue(false);
    const fetchMock = vi.spyOn(globalThis, "fetch");

    await expect(
      completeChatFlow("hello", "test-role", undefined, "openai", "model", "key"),
    ).rejects.toThrow("后端代理不可用");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
