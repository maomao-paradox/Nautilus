import { afterEach, describe, expect, it, vi } from "vitest";
import { completeChatFlow } from "@nightingale/service-worker/deepseek";

describe("Ollama OpenAI-compatible provider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses the local default endpoint without an API key", async () => {
    const encoder = new TextEncoder();
    const response = {
      ok: true,
      status: 200,
      body: {
        getReader: () => {
          let read = false;
          return {
            read: async () => {
              if (read) return { done: true, value: undefined };
              read = true;
              return {
                done: false,
                value: encoder.encode(
                  'data: {"choices":[{"delta":{"content":"hello"}}]}\n\n',
                ),
              };
            },
          };
        },
      },
      text: async () => "",
    } as unknown as Response;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(response);
    const onData = vi.fn();

    await completeChatFlow(
      "say hello",
      "test",
      { onData },
      "ollama",
      "qwen2.5:7b",
      "",
      "",
      "Be concise",
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:11434/v1/chat/completions");
    expect(new Headers(init?.headers).get("Authorization")).toBeNull();
    expect(JSON.parse(String(init?.body))).toEqual({
      model: "qwen2.5:7b",
      messages: [
        { role: "system", content: "Be concise" },
        { role: "user", content: "say hello" },
      ],
      stream: true,
    });
    expect(onData).toHaveBeenCalledWith("hello");
  });
});
