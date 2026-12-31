/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/utils/common.ts
 * @date 2026-02-05T02:38:01.698Z
 */

import type { DEBUGER } from "@shared/types";
import WasmFileMapDecryptor from "./wasmFileMapDecryptor";

const FILE_MAP_KEY =
  import.meta.env.VITE_FILE_MAP_KEY ||
  "extension_default_key_32bytes_1234567890abcdef";
const decryptor = new WasmFileMapDecryptor(FILE_MAP_KEY);

interface DebuggerOptions {
  title?: string;
  mode: boolean;
  console?: Console;
}

const PREFIXED_CONSOLE_METHODS = new Set<PropertyKey>([
  "debug",
  "error",
  "info",
  "log",
  "trace",
  "warn",
]);

const withDebugPrefix = (
  title: string,
  prop: PropertyKey,
  args: any[],
): any[] => {
  if (!PREFIXED_CONSOLE_METHODS.has(prop)) {
    return args;
  }

  if (args.length === 0) {
    return [`[${title}]`];
  }

  const [firstArg, ...restArgs] = args;
  if (typeof firstArg === "string") {
    return [`[${title}] ${firstArg}`, ...restArgs];
  }

  return [`[${title}]`, firstArg, ...restArgs];
};

const createDebugConsole = (
  baseConsole: Console,
  options: DebuggerOptions,
): Console & DEBUGER => {
  const state = {
    title: options.title || "DEBUG",
    mode: options.mode,
  };
  const debugConsole: Console & DEBUGER = new Proxy(baseConsole, {
    get: (target, prop, receiver) => {
      if (prop === "title" || prop === "mode") {
        return state[prop];
      }

      const consoleValue = Reflect.get(target, prop, receiver);
      if (typeof consoleValue !== "function") {
        return consoleValue;
      }

      if (!state.mode) {
        return () => debugConsole;
      }

      return (...args: any[]) => {
        Reflect.apply(
          consoleValue,
          target,
          withDebugPrefix(state.title, prop, args),
        );
        return debugConsole;
      };
    },
    set: (target, prop, value, receiver) => {
      if (prop === "title" && typeof value === "string") {
        state.title = value;
        return true;
      }

      if (prop === "mode" && typeof value === "boolean") {
        state.mode = value;
        return true;
      }

      return Reflect.set(target, prop, value, receiver);
    },
  }) as Console & DEBUGER;

  return debugConsole;
};

export class Debug implements DEBUGER {
  title: string;
  mode: boolean;

  constructor(options: DebuggerOptions) {
    this.title = options.title || "DEBUG";
    this.mode = options.mode;
    return createDebugConsole(
      options.console || console,
      options,
    ) as unknown as Debug;
  }
}

const domainCache = new Map<string, [string, string][]>();
// const regexCache = new Map<string, RegExp>();

export const parseDomains = (domainsString: string): [string, string][] => {
  if (!domainsString) {
    return [];
  }
  if (domainCache.has(domainsString)) {
    return domainCache.get(domainsString)!;
  }
  const domains = domainsString.split(",").map((domain) => {
    const parts = domain.trim().split(":");
    return parts.length === 1 ? [...parts, "*"] : parts;
  }) as [string, string][];
  domainCache.set(domainsString, domains);
  return domains;
};

export const equalDomain = (
  domain: [string, string],
  hostname: string,
  port: string,
): boolean =>
  (domain[0] === hostname || domain[0] === "*") &&
  (domain[1] === port || domain[1] === "*");

export const getAssetsPath = (path: string) => {
  if (path.startsWith("patch-")) {
    return `assets/js/patch/${path}`;
  } else if (path.endsWith(".css")) {
    if (!path.startsWith("css/")) {
      return `css/${path}`;
    }
    return path;
  }
  return `assets/${path}`;
};

interface FileMap {
  [key: string]: string;
}

const fetchFileMapJson = async (): Promise<FileMap> => {
  return await decryptor.decryptAndLoad(chrome.runtime.getURL("file-map.json"));
};

// file-map 为构建期生成的 hash 路径映射，加载链路包含 fetch + WASM 解密，
// 因此统一采用异步契约：getChunkFileMap 永远返回 Promise<FileMap>。
// fileMapCache 为解密成功后的缓存；fileMapPromise 用于单飞，
// 多个调用并发时共享同一次加载，避免重复 fetch/解密。
let fileMapCache: FileMap | null = null;
let fileMapPromise: Promise<FileMap> | null = null;

export const getChunkFileMap = (): Promise<FileMap> => {
  // 已缓存：直接返回 resolved promise，保证调用方始终拿到 Promise
  if (fileMapCache) {
    return Promise.resolve(fileMapCache);
  }

  // 加载中：复用进行中的 Promise
  if (fileMapPromise) {
    return fileMapPromise;
  }

  fileMapPromise = fetchFileMapJson()
    .then((map) => {
      fileMapCache = map;
      return map;
    })
    .catch((err) => {
      maLogger.error("加载文件映射表失败:", err);
      throw err;
    })
    .finally(() => {
      // 无论成功失败都清空进行中标记：成功后由缓存兜底，失败后允许重试
      fileMapPromise = null;
    });

  return fileMapPromise;
};

// 从file-map中提取加载了哪些内容脚本，哪些模块，哪些可用iife
export const extractLoadedDomains = async (): Promise<{
  contentDomains: string[];
  appDomains: string[];
  iifeDomains: string[];
}> => {
  const map = await getChunkFileMap();
  const contentDomains: string[] = [];
  const appDomains: string[] = [];
  const iifeDomains: string[] = [];
  Object.keys(map).forEach((key) => {
    if (key.startsWith("js/content/")) {
      contentDomains.push(key.split("js/content/content-")[1]);
    } else if (key.startsWith("js/modules/")) {
      appDomains.push(key.split("js/modules/")[1]);
    } else if (key.startsWith("js/main-world/")) {
      iifeDomains.push(key.split("js/main-world/")[1]);
    }
  });
  return {
    contentDomains,
    appDomains,
    iifeDomains,
  };
};

/**
 * 清除 file-map 缓存与进行中状态（测试隔离或强制刷新映射时使用），
 * 同时清空 WASM 解密器内部缓存，避免旧 map 残留。
 */
export const clearChunkFileMap = (): void => {
  fileMapCache = null;
  fileMapPromise = null;
  decryptor.clearCache();
};

export const getAssetsAbstractPath = async (path: string) => {
  if (!chrome.runtime) {
    console.warn("chrome.runtime 未定义");
    return "";
  }

  let map: FileMap | null = null;
  try {
    map = await getChunkFileMap();
  } catch (error) {
    // file-map 加载/解密失败时不阻断注入，回退到未 hash 的原始路径
    // （开发环境或映射暂缺时仍有机会命中 web_accessible_resources）
    console.error("加载文件映射表失败，回退原始资产路径:", error);
  }

  if (map && map[path]) {
    return chrome.runtime.getURL(map[path]);
  }

  return chrome.runtime.getURL(getAssetsPath(path));
};

/**
 * 解析 main-world 注入脚本的扩展资源 URL。
 * 异步等待 file-map 就绪，避免在映射加载完成前拿到未 hash 的兜底路径导致 404。
 */
export const getMainWorldScript = (scriptName: string): Promise<string> => {
  const scriptPath = "js/main-world/" + scriptName;
  return getAssetsAbstractPath(scriptPath);
};

export const getStaticAbstractPath = (path: string) => {
  return chrome.runtime.getURL(`${path}`);
};

export function throttle<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  if (typeof func !== "function") {
    throw new Error("func is not a function");
  }
  let timeout: NodeJS.Timeout | null = null;
  let lastRun = 0;
  return function (this: any, ...args: any[]) {
    const now = Date.now();
    if (now - lastRun >= wait) {
      func.apply(this, args);
      lastRun = now;
    } else if (!timeout) {
      timeout = setTimeout(() => {
        func.apply(this, args);
        lastRun = Date.now();
        timeout = null;
      }, wait);
    }
  };
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  if (typeof func !== "function") {
    throw new Error("func is not a function");
  }
  let timeout: NodeJS.Timeout | null = null;
  return function (this: any, ...args: any[]) {
    clearTimeout(timeout!);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

export async function getAllFrameOrigins(tabId: number): Promise<string[]> {
  const frames = await chrome.webNavigation.getAllFrames({ tabId });
  const origins =
    frames
      ?.map((frame) => {
        try {
          return new URL(frame.url).origin;
        } catch (e) {
          return "null";
        }
      })
      ?.filter((origin) => origin !== "null") ?? [];

  return [...new Set(origins)];
}

// 从原 sidebar.js 原样迁移，纯函数
export function generateTemplateFromSchema(schema: any): any {
  if (!schema || typeof schema !== "object") return null;
  if (schema.hasOwnProperty("const")) return schema.const;
  if (Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    return generateTemplateFromSchema(schema.oneOf[0]);
  }
  if (schema.hasOwnProperty("default")) return schema.default;
  if (Array.isArray(schema.examples) && schema.examples.length > 0) {
    return schema.examples[0];
  }
  switch (schema.type) {
    case "object": {
      return schema.properties
        ? Object.fromEntries(
            Object.entries(schema.properties).map(([key, value]) => [
              key,
              generateTemplateFromSchema(value),
            ]),
          )
        : {};
    }
    case "array":
      return schema.items ? [generateTemplateFromSchema(schema.items)] : [];
    case "string": {
      if (schema.enum && schema.enum.length > 0) return schema.enum[0];
      const iso = new Date().toISOString();
      if (schema.format === "date") return iso.substring(0, 10);
      if (
        schema.format ===
        "^[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9](\\.[0-9]{1,3})?)?$"
      )
        return iso.substring(0, 23);
      if (
        schema.format ===
        "^[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$"
      )
        return iso.substring(0, 19);
      if (
        schema.format ===
        "^[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$"
      )
        return iso.substring(0, 16);
      if (schema.format === "^[0-9]{4}-(0[1-9]|1[0-2])$")
        return iso.substring(0, 7);
      if (schema.format === "^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$")
        return `${iso.substring(0, 4)}-W01`;
      if (
        schema.format ===
        "^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9](\\.[0-9]{1,3})?)?$"
      )
        return iso.substring(11, 23);
      if (schema.format === "^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$")
        return iso.substring(11, 19);
      if (schema.format === "^([01][0-9]|2[0-3]):[0-5][0-9]$")
        return iso.substring(11, 16);
      if (schema.format === "^#[0-9a-zA-Z]{6}$") return "#ff00ff";
      if (schema.format === "tel") return "123-456-7890";
      if (schema.format === "email") return "user@example.com";
      return "example_string";
    }
    case "number":
    case "integer":
      return schema.minimum !== undefined ? schema.minimum : 0;
    case "boolean":
      return false;
    case "null":
      return null;
    default:
      return {};
  }
}
