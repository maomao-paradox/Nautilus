/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/utils/common.ts
 * @date 2026-02-05T02:38:01.698Z
 */

import type { DEBUGER } from "@/types";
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

interface FileMapLoader {
  (): FileMap | Promise<FileMap>;
  clear(): void;
}

export function loadFileMap(): FileMapLoader {
  let fileMap: FileMap | null = null;
  let fileMapPromise: Promise<FileMap> | null = null;

  const loader = function (): FileMap | Promise<FileMap> {
    if (fileMap) {
      return fileMap;
    }
    if (fileMapPromise) {
      return fileMapPromise;
    }

    fileMapPromise = fetchFileMapJson()
      .then((map) => {
        fileMap = map;
        return map;
      })
      .catch((err) => {
        maLogger.error("加载文件映射表失败:", err);
        throw err;
      })
      .finally(() => {
        fileMapPromise = null;
      });

    return fileMapPromise;
  };
  loader.clear = () => {
    fileMap = null;
    fileMapPromise = null;
  };
  return loader;
}

export const getChunkFileMap = loadFileMap();

export const getAssetsAbstractPath = async (path: string) => {
  if (!chrome.runtime) {
    console.warn("chrome.runtime 未定义");
    return "";
  }
  try {
    const map = await getChunkFileMap();
    if (map && map[path]) {
      return chrome.runtime.getURL(map[path]);
    }

    return chrome.runtime.getURL(getAssetsPath(path));
  } catch (error) {
    console.error("获取资产路径失败:", error);
    return "";
  }
};

export const getAssetsAbstractPathSync = (path: string) => {
  if (!chrome.runtime) {
    console.warn("chrome.runtime 未定义");
    return "";
  }
  try {
    const map = getChunkFileMap() as FileMap;
    // maLogger.info("获取资产路径:", path, map);
    if (map && map[path]) {
      return chrome.runtime.getURL(map[path]);
    }

    return chrome.runtime.getURL(getAssetsPath(path));
  } catch (error) {
    console.error("获取资产路径失败:", error);
    return "";
  }
};

export const getSingleFileScript = (scriptName: string) => {
  const scriptPath = "js/main-world/" + scriptName;
  return getAssetsAbstractPathSync(scriptPath);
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

export const cx = (...args: any[]) => args.flat().filter(Boolean).join(" ");
