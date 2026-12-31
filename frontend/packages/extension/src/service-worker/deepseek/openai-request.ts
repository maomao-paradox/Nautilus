import type { ChatHistoryMessage } from "@shared/types/web-mcp";

export interface OpenAICompatibleTool {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: unknown;
  };
}

export interface OpenAICompatibleRequestOptions {
  messages?: ChatHistoryMessage[];
  tools?: OpenAICompatibleTool[];
  imageDataUrls?: string[];
}

export function buildOpenAICompatibleRequestBody(
  model: string,
  prompt: string,
  systemPrompt: string | undefined,
  options?: OpenAICompatibleRequestOptions,
): Record<string, unknown> {
  const messages: Record<string, unknown>[] = options?.messages?.length
    ? options.messages.map((message) => ({ ...message }))
    : [{ role: "user" as const, content: prompt }];

  if (options?.imageDataUrls?.length) {
    const lastUserMessage = [...messages]
      .reverse()
      .find((message) => message.role === "user");
    const content = [
      ...(typeof lastUserMessage?.content === "string" &&
      lastUserMessage.content
        ? [{ type: "text", text: lastUserMessage.content }]
        : []),
      ...options.imageDataUrls.map((url) => ({
        type: "image_url",
        image_url: { url },
      })),
    ];

    if (lastUserMessage) {
      lastUserMessage.content = content;
    } else {
      messages.push({ role: "user", content });
    }
  }

  if (
    systemPrompt &&
    !messages.some((message) => message.role === "system")
  ) {
    messages.unshift({ role: "system", content: systemPrompt });
  }

  return {
    model,
    messages,
    stream: true,
    ...(options?.tools?.length
      ? { tools: options.tools, tool_choice: "auto" }
      : {}),
  };
}
