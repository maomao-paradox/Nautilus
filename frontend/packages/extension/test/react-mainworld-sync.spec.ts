/**
 * main-world 增量构建/同步脚本测试：
 * 别名解析、跨包依赖收集、hash 稳定性、manifest 合并与产物拷贝过滤。
 * @author Vivy
 * @date 2026-12-31
 */
import { describe, expect, it, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import syncModule from "../../../scripts/sync-mainworld.cjs";

const {
  resolveLocalModule,
  collectDependencyFiles,
  computeSourceHash,
  mergeFileMaps,
  copyArtifacts,
} = syncModule;

describe("resolveLocalModule", () => {
  it("解析 @nightingale 别名并去除 ?inline query", () => {
    const scss = resolveLocalModule(
      "@nightingale/assets/styles/shadow-theme.scss?inline",
      "packages/main-world/src/nightingale-widget.ts",
    );
    expect(scss?.replace(/\\/g, "/")).toMatch(
      /packages\/nightingale\/src\/assets\/styles\/shadow-theme\.scss$/,
    );
  });

  it("解析 @shared/types 目录导入到 index.ts", () => {
    const types = resolveLocalModule(
      "@shared/types",
      "packages/main-world/src/auto-task.ts",
    );
    expect(types?.replace(/\\/g, "/")).toMatch(
      /packages\/shared\/src\/types\/index\.ts$/,
    );
  });

  it("第三方包返回 null", () => {
    expect(resolveLocalModule("react", "a.ts")).toBeNull();
  });
});

describe("collectDependencyFiles", () => {
  it("从 main-world 入口递归收集到跨包 scss 与 shared types", () => {
    const files = collectDependencyFiles().map((f) =>
      f.replace(/\\/g, "/"),
    );
    expect(files.some((f) => f.includes("shadow-theme.scss"))).toBe(true);
    expect(
      files.some((f) => f.includes("shared/src/types/index.ts")),
    ).toBe(true);
    // 入口本身也在集合中
    expect(
      files.some((f) => f.endsWith("packages/main-world/src/injector.ts")),
    ).toBe(true);
  });

  it("结果稳定排序且无重复", () => {
    const first = collectDependencyFiles();
    const second = collectDependencyFiles();
    expect(first).toEqual(second);
    expect(new Set(first).size).toBe(first.length);
  });
});

describe("computeSourceHash", () => {
  it("连续计算结果一致（内容未变）", () => {
    expect(computeSourceHash()).toBe(computeSourceHash());
  });
});

describe("mergeFileMaps", () => {
  let tmp: string;
  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sync-mw-"));
  });

  it("vite map 与 main-world manifest 合并，冲突时 main-world 覆盖", () => {
    const mainDist = path.join(tmp, "dist");
    const mwDist = path.join(tmp, "mw-dist");
    fs.mkdirSync(mainDist, { recursive: true });
    fs.mkdirSync(mwDist, { recursive: true });
    fs.writeFileSync(
      path.join(mainDist, "file-map.json"),
      JSON.stringify({
        "js/a": "a.js",
        "js/conflict": "vite.js",
      }),
    );
    fs.writeFileSync(
      path.join(mwDist, "mainworld-manifest.json"),
      JSON.stringify({
        "js/conflict": "mw.js",
        "js/main-world/x": "x.iife.js",
      }),
    );

    const count = mergeFileMaps(mainDist, mwDist);
    expect(count).toBe(2);
    const merged = JSON.parse(
      fs.readFileSync(path.join(mainDist, "file-map.json"), "utf8"),
    );
    expect(merged["js/a"]).toBe("a.js");
    expect(merged["js/conflict"]).toBe("mw.js");
    expect(merged["js/main-world/x"]).toBe("x.iife.js");
  });

  it("缺少 file-map 时抛错", () => {
    expect(() =>
      mergeFileMaps(tmp, tmp),
    ).toThrow(/file-map\.json/);
  });
});

describe("copyArtifacts", () => {
  it("递归拷贝产物但排除 manifest 与 hash 标记", () => {
    const src = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "mw-src-")),
      "dist",
    );
    const dest = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "mw-dest-")),
      "dist",
    );
    fs.mkdirSync(path.join(src, "js"), { recursive: true });
    fs.writeFileSync(path.join(src, "js", "x.iife.js"), "x");
    fs.writeFileSync(path.join(src, "mainworld-manifest.json"), "{}");
    fs.writeFileSync(path.join(src, ".build-hash"), "abc");

    copyArtifacts(src, dest);

    expect(fs.existsSync(path.join(dest, "js", "x.iife.js"))).toBe(true);
    expect(fs.existsSync(path.join(dest, "mainworld-manifest.json"))).toBe(false);
    expect(fs.existsSync(path.join(dest, ".build-hash"))).toBe(false);
  });
});
