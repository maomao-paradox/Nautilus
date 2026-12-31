/**
 * @file test/file-map-loader.spec.ts
 * @description file-map 加载器契约测试：
 * 永远返回 Promise、并发单飞、成功缓存、失败可重试、clear 重置与路径解析
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 模拟 WASM 解密器，避免测试环境依赖 fetch / wasm 资源
const decryptorMocks = vi.hoisted(() => ({
  decryptAndLoad: vi.fn(),
  clearCache: vi.fn(),
}));

vi.mock("@nightingale/utils/wasmFileMapDecryptor", () => ({
  default: class WasmFileMapDecryptor {
    decryptAndLoad = decryptorMocks.decryptAndLoad;
    clearCache = decryptorMocks.clearCache;
  },
}));

import {
  clearChunkFileMap,
  getAssetsAbstractPath,
  getChunkFileMap,
  getMainWorldScript,
} from "@nightingale/utils/common";

describe("file-map 加载器", () => {
  beforeEach(() => {
    decryptorMocks.decryptAndLoad.mockReset();
    decryptorMocks.clearCache.mockReset();
    clearChunkFileMap();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("getChunkFileMap 永远返回 Promise，并发调用共享同一次加载（单飞）", async () => {
    let resolveMap!: (map: Record<string, string>) => void;
    decryptorMocks.decryptAndLoad.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMap = resolve;
        }),
    );

    const first = getChunkFileMap();
    const second = getChunkFileMap();

    // 两次并发调用只触发一次 fetch + 解密
    expect(decryptorMocks.decryptAndLoad).toHaveBeenCalledTimes(1);
    expect(first).toBeInstanceOf(Promise);
    expect(second).toBeInstanceOf(Promise);

    resolveMap({ "js/main-world/injector": "js/hash-injector.js" });

    const [mapA, mapB] = await Promise.all([first, second]);
    expect(mapA).toEqual({ "js/main-world/injector": "js/hash-injector.js" });
    expect(mapB).toBe(mapA);
  });

  it("加载成功后走缓存，不再重复解密，且仍返回 Promise", async () => {
    decryptorMocks.decryptAndLoad.mockResolvedValueOnce({
      "js/a": "js/hash-a.js",
    });

    const first = await getChunkFileMap();
    const secondPromise = getChunkFileMap();
    expect(secondPromise).toBeInstanceOf(Promise);
    const second = await secondPromise;

    expect(first).toEqual({ "js/a": "js/hash-a.js" });
    expect(second).toBe(first);
    expect(decryptorMocks.decryptAndLoad).toHaveBeenCalledTimes(1);
  });

  it("加载失败后清空进行中状态，允许重试并成功", async () => {
    decryptorMocks.decryptAndLoad.mockRejectedValueOnce(new Error("boom"));

    await expect(getChunkFileMap()).rejects.toThrow("boom");

    decryptorMocks.decryptAndLoad.mockResolvedValueOnce({
      "js/b": "js/hash-b.js",
    });
    const map = await getChunkFileMap();

    expect(map).toEqual({ "js/b": "js/hash-b.js" });
    expect(decryptorMocks.decryptAndLoad).toHaveBeenCalledTimes(2);
  });

  it("clearChunkFileMap 重置缓存并清空解密器内部缓存", async () => {
    decryptorMocks.decryptAndLoad.mockResolvedValueOnce({
      "js/c": "js/hash-c.js",
    });
    await getChunkFileMap();

    // beforeEach 已重置过一次，这里清空调用记录后只统计本次 clear
    decryptorMocks.clearCache.mockClear();
    clearChunkFileMap();
    expect(decryptorMocks.clearCache).toHaveBeenCalledTimes(1);

    decryptorMocks.decryptAndLoad.mockResolvedValueOnce({
      "js/d": "js/hash-d.js",
    });
    const map = await getChunkFileMap();
    expect(map).toEqual({ "js/d": "js/hash-d.js" });
    expect(decryptorMocks.decryptAndLoad).toHaveBeenCalledTimes(2);
  });

  it("getAssetsAbstractPath 命中映射时返回 hash 路径，未命中回退原始路径", async () => {
    decryptorMocks.decryptAndLoad.mockResolvedValueOnce({
      "js/main-world/injector": "js/hash-injector.js",
    });
    await getChunkFileMap();

    await expect(
      getAssetsAbstractPath("js/main-world/injector"),
    ).resolves.toBe("chrome-extension://test-id/js/hash-injector.js");

    // getAssetsPath 对普通资源补 assets/ 前缀
    await expect(
      getAssetsAbstractPath("js/unknown-script"),
    ).resolves.toBe("chrome-extension://test-id/assets/js/unknown-script");
  });

  it("getMainWorldScript 拼接 js/main-world/ 前缀并解析映射", async () => {
    decryptorMocks.decryptAndLoad.mockResolvedValueOnce({
      "js/main-world/nightingale-widget": "js/hash-widget.iife.js",
    });

    await expect(getMainWorldScript("nightingale-widget")).resolves.toBe(
      "chrome-extension://test-id/js/hash-widget.iife.js",
    );
  });

  it("chrome.runtime 缺失时安全返回空字符串", async () => {
    const originalRuntime = (chrome as any).runtime;
    (chrome as any).runtime = undefined;

    try {
      await expect(getAssetsAbstractPath("js/a")).resolves.toBe("");
    } finally {
      (chrome as any).runtime = originalRuntime;
    }
  });
});
