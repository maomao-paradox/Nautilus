/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/patch/xhr-patch/index.ts
 * @date 2026-02-05T02:38:01.696Z
 */

import {
  XhrRulesMap,
  XhrRule,
  XhrResponse,
  XHR_PATCH_CONFIG,
  RuleInstruction,
} from "@/types";

(function () {
  const STORAGE_KEY = "XHR_RULES";
  const LOGIC_SWITCH_KEY = "XHR_ENABLED";
  const XHR_DEBUG_STORAGE_KEY = "XHR_DEBUG";
  const DEBUG_PREFIX = "[XHR-PATCH DEBUG]";

  enum DebugMethod {
    Log = "log",
    Info = "info",
    Warn = "warn",
    Error = "error",
  }

  // ---------- 安全存储 ----------
  const safeStorage = {
    get(key: string): string | null {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* 隐私模式等忽略 */
      }
    },
    remove(key: string): void {
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };

  // ---------- 调试日志 ----------
  let debugEnabled = false;

  const createDebugMethod =
    (method: DebugMethod) =>
    (...args: any[]) => {
      if (!debugEnabled) return;
      console.groupCollapsed(DEBUG_PREFIX);
      console[method](...args);
      console.groupEnd();
    };

  const debug = {
    log: createDebugMethod(DebugMethod.Log),
    info: createDebugMethod(DebugMethod.Info),
    warn: createDebugMethod(DebugMethod.Warn),
    error: createDebugMethod(DebugMethod.Error),
  };

  // ---------- 操作库 ----------
  interface OPERATION_LIBRARY {
    setField: (data: any, params: { path: string; value: any }) => void;
    replaceUrl: (
      url: string,
      params: { search?: string; value: string },
    ) => string;
    setStatus: (
      response: any,
      params: { status: number; statusText?: string },
    ) => any;
  }

  const operationLibs: OPERATION_LIBRARY = {
    setField(data, params) {
      const { path, value } = params;
      let current = data;
      const pathSegments = path.match(/([^.\[\]]+)(?:\[(\d+)\])?/g) || [];

      const ensureArrayIndex = (obj: any, segment: string) => {
        const m = segment.match(/([^\[\]]+)\[(\d+)\]/);
        if (!m) {
          if (!obj[segment]) obj[segment] = {};
          return obj[segment];
        }
        const key = m[1];
        const index = parseInt(m[2], 10);
        if (!obj[key]) obj[key] = [];
        if (!Array.isArray(obj[key])) {
          debug.warn(
            `[XHR Modifier] Expected ${key} to be an array but got ${typeof obj[key]}`,
          );
          return null;
        }
        if (obj[key][index] === undefined) obj[key][index] = {};
        return obj[key][index];
      };

      for (let i = 0; i < pathSegments.length - 1; i++) {
        const next = ensureArrayIndex(current, pathSegments[i]);
        if (next === null) return data;
        current = next;
      }

      const last = pathSegments[pathSegments.length - 1];
      const m = last.match(/([^\[\]]+)\[(\d+)\]/);
      if (m) {
        const key = m[1];
        const index = parseInt(m[2], 10);
        if (!current[key]) current[key] = [];
        if (!Array.isArray(current[key])) {
          debug.warn(
            `[XHR Modifier] Expected ${key} to be an array but got ${typeof current[key]}`,
          );
          return data;
        }
        current[key][index] = value;
      } else {
        current[last] = value;
      }

      debug.log(`[XHR Modifier] Set field ${path} to ${value}`);
      return data;
    },

    replaceUrl(data, params) {
      const { search, value } = params;
      if (typeof data.url === "string") {
        data.url = !search ? value : data.url.replace(search, value);
      }
      return data;
    },

    setStatus(response, params) {
      response.status = params.status;
      if (params.statusText) response.statusText = params.statusText;
      return response;
    },
  };

  function executeInstructions(
    data: any,
    instructions: RuleInstruction[],
  ): any {
    if (!Array.isArray(instructions)) return data;
    let result = data;
    for (const { type, params } of instructions) {
      const fn = (operationLibs as Record<string, Function>)[type];
      if (typeof fn !== "function") {
        debug.warn(`[XHR-PATCH] Unknown operation type: ${type}`);
        continue;
      }
      try {
        result = fn(result, params);
      } catch (e) {
        debug.error(`[XHR-PATCH] Error executing instruction ${type}:`, e);
      }
    }
    return result;
  }

  // ---------- URL ----------
  const getApi = (url: string) => {
    try {
      const match = url.match(/^https?:\/\/[^/]+(\/[^?#]*)/);
      return match?.[1] ?? "";
    } catch (e) {
      debug.error("[XHR-PATCH] Error parsing URL:", e);
      return "";
    }
  };

  // ---------- 响应修改 ----------
  const modifyResponse = (
    xhr: XMLHttpRequest,
    instructions: RuleInstruction[],
  ) => {
    try {
      const {
        status,
        statusText,
        responseText,
        responseType,
        response,
        responseXML,
      } = xhr;

      let next: XhrResponse = {
        status,
        statusText,
        responseText,
        responseType,
        response,
        responseXML,
      };

      const shouldParseJson =
        responseType === "json" ||
        (responseType === "" &&
          typeof responseText === "string" &&
          responseText.startsWith("{") &&
          responseText.endsWith("}"));

      if (shouldParseJson && typeof responseText === "string") {
        try {
          const parsed = JSON.parse(responseText);
          next.response = parsed;
          next = executeInstructions(next, instructions);
          next.responseText = JSON.stringify(next.response);
        } catch (parseError) {
          debug.warn("[XHR-PATCH] Failed to parse JSON response:", parseError);
        }
      }

      Object.defineProperties(xhr, {
        responseText: {
          value: next.responseText,
          writable: false,
          configurable: true,
        },
        response: { value: next.response, writable: false, configurable: true },
        status: { value: next.status, writable: false, configurable: true },
        statusText: {
          value: next.statusText,
          writable: false,
          configurable: true,
        },
      });

      debug.log(`[XHR-PATCH] Modified response for ${xhr.responseURL}:`, next);
    } catch (e) {
      debug.error("[XHR-PATCH] Error in modifyResponse:", e);
    }
  };

  // ---------- 管理器 ----------
  const manager: XHR_PATCH_CONFIG = {
    rules: {},
    isPatched: false,
    isEnabled: false,
    openDebug: false,
    originalXHR: window.XMLHttpRequest,

    init() {
      debugEnabled = safeStorage.get(XHR_DEBUG_STORAGE_KEY) === "true";
      this.openDebug = debugEnabled;

      const enabledStr = safeStorage.get(LOGIC_SWITCH_KEY);
      if (enabledStr === null) {
        debug.info("首次加载，默认禁用XHR补丁");
        safeStorage.set(LOGIC_SWITCH_KEY, "false");
      } else {
        this.isEnabled = enabledStr !== "false";
      }

      this.loadRulesFromStorage();
    },

    setDebugEnabled(enable: boolean) {
      debugEnabled = Boolean(enable);
      this.openDebug = debugEnabled;
      safeStorage.set(XHR_DEBUG_STORAGE_KEY, String(debugEnabled));
      return debugEnabled;
    },

    loadRulesFromStorage() {
      const str = safeStorage.get(STORAGE_KEY);
      if (!str) return;
      try {
        const stored = JSON.parse(str);
        if (stored && typeof stored === "object") {
          this.rules = stored;
          this.tryApply();
        }
      } catch {
        safeStorage.remove(STORAGE_KEY);
      }
    },

    // 统一“是否应该 apply”的判断
    tryApply() {
      if (
        this.isEnabled &&
        !this.isPatched &&
        Object.keys(this.rules).length > 0
      ) {
        this.applyPatch();
      }
    },

    toggleEnabled(enable: boolean) {
      safeStorage.set(LOGIC_SWITCH_KEY, String(enable));
      this.isEnabled = enable;
      if (enable) {
        this.tryApply();
      } else if (this.isPatched) {
        this.resetPatch();
      }
      return { isEnabled: this.isEnabled, isPatched: this.isPatched };
    },

    getStatus() {
      return {
        isEnabled: this.isEnabled,
        isPatched: this.isPatched,
        isDebugEnabled: debugEnabled,
      };
    },

    saveRulesToStorage() {
      safeStorage.set(STORAGE_KEY, JSON.stringify(this.rules));
    },

    updateRules(newRules: Record<string, XhrRule>) {
      if (!newRules || typeof newRules !== "object") return;
      this.rules = { ...this.rules, ...newRules };
      this.saveRulesToStorage();
      window.postMessage(
        { type: "MRIA_XHR_UPDATE_RULES_FOR_PERSISTENCE", rules: this.rules },
        "*",
      );
      this.tryApply();
    },

    clearRules() {
      this.rules = {};
      safeStorage.remove(STORAGE_KEY);
      window.postMessage({ type: "MRIA_XHR_CLEAR_RULES_FOR_PERSISTENCE" }, "*");
      if (this.isPatched) this.resetPatch();
    },

    applyPatch() {
      if (!this.isEnabled) {
        debug.log("[XHR Modifier] XHR patching is disabled, skipping");
        return;
      }
      if (this.isPatched) {
        debug.log("[XHR Modifier] XHR already patched, skipping");
        return;
      }
      if (Object.keys(this.rules).length === 0) {
        debug.log("[XHR Modifier] No rules to apply, skipping patch");
        return;
      }
      try {
        patchXHR(this.rules);
        this.isPatched = true;
        debug.log("XHR补丁已应用，当前规则数:", Object.keys(this.rules).length);
      } catch (e) {
        debug.error("应用XHR补丁失败:", e);
        this.isPatched = false;
      }
    },

    resetPatch() {
      if (!this.isPatched) {
        debug.log("[XHR Modifier] XHR not patched, nothing to reset");
        return;
      }
      try {
        window.XMLHttpRequest = this.originalXHR;
        this.isPatched = false;
        debug.log("XHR补丁已重置");
      } catch (e) {
        debug.error("重置XHR补丁失败:", e);
      }
    },

    getCurrentRules() {
      return { ...this.rules };
    },
  };

  // ---------- patchXHR ----------
  const patchXHR = (_rules?: Record<string, XhrRule>) => {
    const oldXHR = window.XMLHttpRequest as any;
    if (oldXHR.__xhrPatched) return;

    class NewXHR extends oldXHR {
      constructor() {
        super();
        Object.defineProperty(this, "modified", {
          value: true,
          writable: false,
        });

        let api = "";
        const originalOpen = this.open;
        const originalSend = this.send;

        this.open = function (
          method: string,
          url: string,
          async?: boolean,
          user?: string,
          password?: string,
        ) {
          const currentRules = manager.getCurrentRules();
          let params = { method, url, async, user, password };
          api = getApi(url);

          const rule = currentRules[api];
          if (rule && Array.isArray(rule.openRules)) {
            try {
              params = executeInstructions(params, rule.openRules);
            } catch (e) {
              debug.error(
                `[XHR-PATCH] Error executing open instructions for ${api}:`,
                e,
              );
            }
          }

          debug.log("[XHR-PATCH] 修改后的请求params:", params);
          return originalOpen.call(
            this,
            params.method,
            params.url,
            params.async ?? true,
            params.user ?? null,
            params.password ?? null,
          );
        };

        this.send = function (body?: any) {
          const currentRules = manager.getCurrentRules();
          const rule = currentRules[api];

          if (rule?.sendRules?.length) {
            try {
              let parsedBody = body;
              if (
                typeof body === "string" &&
                body.startsWith("{") &&
                body.endsWith("}")
              ) {
                try {
                  parsedBody = JSON.parse(body);
                } catch (e) {
                  debug.warn("[XHR-PATCH] Failed to parse JSON body:", e);
                }
              }
              const modified = executeInstructions(parsedBody, rule.sendRules);
              body =
                typeof body === "string" && typeof modified === "object"
                  ? JSON.stringify(modified)
                  : modified;
            } catch (e) {
              debug.error(
                `[XHR-PATCH] Error executing send instructions for ${api}:`,
                e,
              );
            }
          }

          if (rule?.responseRules?.length) {
            try {
              const self = this;
              const original = this.onreadystatechange;
              this.onreadystatechange = function () {
                if (this.readyState === 4) {
                  try {
                    const latest = manager.getCurrentRules()[api];
                    if (latest?.responseRules) {
                      modifyResponse(self, latest.responseRules);
                    }
                  } catch (e) {
                    debug.error(
                      `[XHR-PATCH] Error modifying response for ${api}:`,
                      e,
                    );
                  }
                }
                if (original) original.apply(this, arguments as any);
              };
            } catch (e) {
              debug.error(
                `[XHR-PATCH] Error executing interceptResponse instructions for ${api}:`,
                e,
              );
            }
          }

          debug.log("[XHR-PATCH] 修改后的body:", body);
          return originalSend.call(this, body);
        };
      }
    }

    // 复制静态属性（排除 prototype，避免破坏继承）
    for (const key in oldXHR) {
      if (key === "prototype") continue;
      if (
        Object.prototype.hasOwnProperty.call(oldXHR, key) &&
        typeof oldXHR[key] !== "function"
      ) {
        NewXHR[key] = oldXHR[key];
      }
    }

    NewXHR.__xhrPatched = true;
    window.XMLHttpRequest = NewXHR as any;
  };

  // ---------- 消息监听 ----------
  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== "object") return;
    const { type, id, payload } = data;
    if (!type || !id) return;

    const cur = (window as any).XHR_PATCH_MANAGER as
      | XHR_PATCH_CONFIG
      | undefined;
    if (!cur) {
      debug.log("全局配置对象未初始化");
      return;
    }

    try {
      switch (type) {
        case "MRIA_XHR_UPDATE_RULES":
          debug.log("从内容脚本接收更新的规则");
          if (payload && typeof payload === "object") {
            cur.updateRules(payload);
            window.postMessage({ id, source: "page" }, window.origin);
          }
          break;

        case "TOGGLE_XHR_PATCH":
          if (typeof payload?.enable === "boolean") {
            cur.toggleEnabled(payload.enable);
            debug.log("XHR补丁状态已切换为:", payload.enable);
            window.postMessage(
              { id, source: "page", payload: { ...cur.getStatus() } },
              window.origin,
            );
          }
          break;

        case "MRIA_XHR_GET_STATUS":
          window.postMessage(
            {
              id,
              source: "page",
              payload: { ...cur.getStatus(), rules: cur.getCurrentRules() },
            },
            window.origin,
          );
          break;
      }
    } catch (e) {
      debug.error("[XHR-PATCH] message handler error:", e);
    }
  });

  // ---------- 初始化 ----------
  function initXhrPatch(context: AppContext) {
    if (!Object.prototype.hasOwnProperty.call(context, "XHR_PATCH_MANAGER")) {
      Object.defineProperty(context, "XHR_PATCH_MANAGER", {
        value: manager,
        configurable: true, // 允许重复注入时重定义
      });
    }
    manager.init();

    if (Object.keys(manager.rules).length === 0) {
      debug.log("XHR补丁已就绪，请求规则");
      document.dispatchEvent(
        new CustomEvent("MRIA_XHR_PATCH_READY", {
          detail: {
            version: "1.0",
            message: "XHR patch is ready to receive rules",
            flag: 0,
          },
        }),
      );
    }
    debug.log("XHR补丁初始化完成");
  }

  initXhrPatch(window as unknown as AppContext);
})();
