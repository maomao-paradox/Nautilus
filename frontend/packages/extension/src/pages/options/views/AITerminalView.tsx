import { useEffect, useRef, useState } from "react";
import { loadAIConfig, saveAIConfig } from "@nightingale/service-worker/chrome-api";
import {
  DEFAULT_OLLAMA_API_BASE_URL,
  type AIModelConfig,
} from "@nightingale/service-worker/chrome-api/ai-config";
import {
  getMemoryBackendClient,
  resolveMemoryBackendConfig,
} from "@nightingale/services/memory";
import "./ai-terminal-view.scss";

type TerminalConfig = Pick<
  AIModelConfig,
  "connectionMode" | "provider" | "modelId" | "apiKey" | "apiBaseUrl" | "systemPrompt"
>;

const AITerminalView = () => {
  const [config, setConfig] = useState<TerminalConfig>({
    connectionMode: "custom",
    provider: "deepseek",
    modelId: "deepseek-chat",
    apiKey: "",
    apiBaseUrl: "",
    systemPrompt: "你是一个简洁、准确的工程助手。",
  });
  const [messages, setMessages] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [backendStatus, setBackendStatus] = useState<
    "checking" | "online" | "offline"
  >("checking");
  const [backendBaseUrl, setBackendBaseUrl] = useState("");
  const portRef = useRef<chrome.runtime.Port | null>(null);
  useEffect(() => {
    void loadAIConfig()
      .then((value) => setConfig((current) => ({ ...current, ...value })))
      .catch(() => undefined);
    return () => portRef.current?.disconnect();
  }, []);

  useEffect(() => {
    if (config.connectionMode !== "backend") return;
    let active = true;
    setBackendStatus("checking");
    void Promise.all([
      resolveMemoryBackendConfig(),
      getMemoryBackendClient().isAvailable(),
    ]).then(([backend, available]) => {
      if (!active) return;
      setBackendBaseUrl(backend.baseUrl);
      setBackendStatus(available ? "online" : "offline");
    });
    return () => {
      active = false;
    };
  }, [config.connectionMode]);

  const appendAssistantContent = (content: string) => {
    setMessages((current) => {
      const lastIndex = current.length - 1;
      if (lastIndex < 0 || current[lastIndex].role !== "assistant") {
        return current;
      }
      return current.map((item, index) =>
        index === lastIndex ? { ...item, content: item.content + content } : item,
      );
    });
  };

  const changeConnectionMode = (connectionMode: "backend" | "custom") => {
    setConfig((current) => ({ ...current, connectionMode }));
    void saveAIConfig({ connectionMode })
      .then(() =>
        setNotice(
          connectionMode === "backend"
            ? "全局 AI 请求已切换为后端代理"
            : "全局 AI 请求已切换为自定义",
        ),
      )
      .catch(async (error) => {
        const savedConfig = await loadAIConfig();
        setConfig((current) => ({
          ...current,
          connectionMode: savedConfig.connectionMode,
        }));
        setNotice(
          `切换失败：${error instanceof Error ? error.message : String(error)}`,
        );
      });
  };

  const appendProxyEvent = (frame: string) => {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data || data === "[DONE]") return;

    const event = JSON.parse(data) as {
      choices?: { delta?: { content?: string } }[];
      error?: { message?: string } | string;
    };

    if (event.error) {
      const message =
        typeof event.error === "string" ? event.error : event.error.message;
      throw new Error(message || "模型服务返回错误");
    }
    const content = event.choices?.[0]?.delta?.content;
    if (typeof content === "string") appendAssistantContent(content);
  };

  const sendViaBackend = async (prompt: string) => {
    if (!(await getMemoryBackendClient().isAvailable())) {
      throw new Error("后端未通过 /health 检查，请确认 memory-server 正在运行。");
    }

    const backend = await resolveMemoryBackendConfig();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    };
    if (backend.token) {
      headers.Authorization = `Bearer ${backend.token}`;
      headers["X-API-Key"] = backend.token;
    }

    const messages = [
      ...(config.systemPrompt
        ? [{ role: "system", content: config.systemPrompt }]
        : []),
      { role: "user", content: prompt },
    ];
    const response = await fetch(`${backend.baseUrl}/api/v1/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({ messages, stream: true }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(
        `后端代理请求失败（HTTP ${response.status}）${detail ? `：${detail}` : ""}`,
      );
    }
    if (!response.body) {
      throw new Error("后端代理未返回流式响应体。");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      frames.forEach(appendProxyEvent);
      if (done) break;
    }
    if (buffer.trim()) appendProxyEvent(buffer);
  };

  const send = async () => {
    const prompt = draft.trim();
    if (!prompt || loading) return;
    setDraft("");
    setMessages((current) => [
      ...current,
      { role: "user", content: prompt },
      { role: "assistant", content: "" },
    ]);
    setLoading(true);

    if (config.connectionMode === "backend") {
      try {
        await sendViaBackend(prompt);
      } catch (error) {
        appendAssistantContent(
          `\n\n代理请求失败：${error instanceof Error ? error.message : String(error)}`,
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!chrome.runtime?.connect) {
      appendAssistantContent("当前环境未连接扩展后台。");
      setLoading(false);
      return;
    }
    const messageId = `options-${Date.now()}`;
    const port = chrome.runtime.connect({
      name: `ai-conversation-${messageId}`,
    });
    portRef.current = port;
    port.onMessage.addListener((message: any) => {
      if (message.payload?.messageId !== messageId) return;
      if (message.type === "AI_CONVERSATION_STREAM_DATA")
        setMessages((current) =>
          current.map((item, index) =>
            index === current.length - 1
              ? {
                  ...item,
                  content: item.content + (message.payload.content || ""),
                }
              : item,
          ),
        );
      if (
        message.type === "AI_CONVERSATION_COMPLETE" ||
        message.type === "AI_CONVERSATION_ERROR"
      ) {
        if (message.type === "AI_CONVERSATION_ERROR") {
          appendAssistantContent(
            `\n\n请求失败：${message.payload?.error || "扩展后台返回错误"}`,
          );
        }
        setLoading(false);
        port.disconnect();
      }
    });
    port.postMessage({
      type: "START_AI_CONVERSATION",
      payload: {
        prompt,
        messageId,
        provider: config.provider,
        model: config.modelId,
        apiKey: config.apiKey,
        apiBaseUrl: config.apiBaseUrl,
        role: "bridge_aegis_terminal",
        systemPrompt: config.systemPrompt,
      },
    });
  };
  return (
    <section className="options-view options-ai">
      <div className="options-grid-2">
        <div className="options-panel">
          <h3>模型链路</h3>
          <div
            className="options-tabs options-ai__mode-tabs"
            role="tablist"
            aria-label="模型请求方式"
          >
            <button
              type="button"
              role="tab"
              id="ai-mode-backend"
              aria-selected={config.connectionMode === "backend"}
              aria-controls="ai-mode-backend-panel"
              className={config.connectionMode === "backend" ? "is-active" : ""}
              onClick={() => changeConnectionMode("backend")}
            >
              后端代理
            </button>
            <button
              type="button"
              role="tab"
              id="ai-mode-custom"
              aria-selected={config.connectionMode === "custom"}
              aria-controls="ai-mode-custom-panel"
              className={config.connectionMode === "custom" ? "is-active" : ""}
              onClick={() => changeConnectionMode("custom")}
            >
              自定义
            </button>
          </div>
          {config.connectionMode === "backend" ? (
            <div
              className="options-ai__mode-content"
              id="ai-mode-backend-panel"
              role="tabpanel"
              aria-labelledby="ai-mode-backend"
            >
              <h4>全局 AI 请求将通过 memory-server 转发</h4>
              <p>
                后端先检查健康状态，再将流式请求转发到已配置的模型服务。
                切换后立即生效；后端离线时不会回退到直连模型。
              </p>
              <dl>
                <div>
                  <dt>后端地址</dt>
                  <dd>{backendBaseUrl || "读取中…"}</dd>
                </div>
                <div>
                  <dt>聊天路由</dt>
                  <dd>/api/v1/chat</dd>
                </div>
                <div>
                  <dt>连接状态</dt>
                  <dd
                    className={`options-ai__backend-status options-ai__backend-status--${backendStatus}`}
                  >
                    {backendStatus === "checking"
                      ? "检查中"
                      : backendStatus === "online"
                        ? "后端在线"
                        : "后端离线"}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <div
              className="options-ai__mode-content"
              id="ai-mode-custom-panel"
              role="tabpanel"
              aria-labelledby="ai-mode-custom"
            >
              <label>
                提供商
                <select
                  value={config.provider}
                  onChange={(e) => {
                    const provider = e.target.value;
                    setConfig({
                      ...config,
                      provider,
                      ...(provider === "ollama"
                        ? {
                            apiBaseUrl: DEFAULT_OLLAMA_API_BASE_URL,
                            apiKey: "",
                          }
                        : {}),
                    });
                  }}
                >
                  <option value="deepseek">DeepSeek</option>
                  <option value="openai">OpenAI Compatible</option>
                  <option value="ollama">Ollama（本地）</option>
                  <option value="custom">Custom Gateway</option>
                </select>
              </label>
              <label>
                模型 ID
                <input
                  value={config.modelId || ""}
                  onChange={(e) =>
                    setConfig({ ...config, modelId: e.target.value })
                  }
                />
              </label>
              <label>
                API Base URL
                <input
                  value={config.apiBaseUrl || ""}
                  onChange={(e) =>
                    setConfig({ ...config, apiBaseUrl: e.target.value })
                  }
                  placeholder={
                    config.provider === "ollama"
                      ? DEFAULT_OLLAMA_API_BASE_URL
                      : undefined
                  }
                />
              </label>
              <label>
                API Key
                <input
                  type="password"
                  value={config.apiKey || ""}
                  onChange={(e) =>
                    setConfig({ ...config, apiKey: e.target.value })
                  }
                  disabled={config.provider === "ollama"}
                  placeholder={
                    config.provider === "ollama"
                      ? "Ollama 本地服务无需 API 密钥"
                      : ""
                  }
                />
              </label>
              <label>
                系统 Prompt
                <textarea
                  rows={8}
                  value={config.systemPrompt || ""}
                  onChange={(e) =>
                    setConfig({ ...config, systemPrompt: e.target.value })
                  }
                />
              </label>
            </div>
          )}
          {config.connectionMode === "custom" && (
            <button
              type="button"
              onClick={() =>
                void saveAIConfig(config)
                  .then(() => setNotice("AI 自定义模型设置已保存"))
                  .catch((error) =>
                    setNotice(
                      `保存失败：${error instanceof Error ? error.message : String(error)}`,
                    ),
                  )
              }
            >
              保存自定义设置
            </button>
          )}
        </div>
        <div className="options-panel options-chat">
          <div className="options-chat__log">
            {messages.length === 0 ? (
              <p className="options-empty">AI 终端已待命，输入问题开始对话。</p>
            ) : (
              messages.map((message, index) => (
                <article
                  className={`options-chat__message options-chat__message--${message.role}`}
                  key={index}
                >
                  <strong>{message.role === "user" ? "USR" : "AEGIS"}</strong>
                  <p>{message.content || "..."}</p>
                </article>
              ))
            )}
          </div>
          <div className="options-inline">
            <textarea
              value={draft}
              rows={3}
              placeholder="输入指令，Enter 发送"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button type="button" disabled={loading} onClick={send}>
              {loading ? "传输中" : "发送"}
            </button>
          </div>
        </div>
      </div>
      <div className="options-view__notice">{notice}</div>
    </section>
  );
};
export default AITerminalView;
