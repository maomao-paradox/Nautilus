/**
 * @file test/react-adblock-rules.spec.ts
 * @description 广告拦截规则存储层单测：
 *   - 规则去重与域名匹配
 *   - chrome.storage.local 读写
 *   - 旧版本宿主 localStorage 规则迁移
 *   - 规则应用（隐藏 / 文本替换）
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AD_BLOCK_STORAGE_KEY,
  dedupeRules,
  matchesHostname,
  readRules,
  writeRules,
  type AdBlockRule,
} from "@nightingale/modules/adBlocker/rules-storage";
import { applySiteRules, stopEarlyAdBlocker } from "@nightingale/modules/adBlocker/early";
import { createRule } from "@nightingale/modules/adBlocker/adBlocker";
import { filterLines } from "@nightingale/modules/adBlocker/filters";

/** 构造一条测试规则 */
const makeRule = (overrides: Partial<AdBlockRule> = {}): AdBlockRule => ({
  selector: "#ad-slot",
  xpath: "",
  tagName: "div",
  hostname: "example.com",
  createdAt: "2026-01-01T00:00:00.000Z",
  effect: "hide",
  ...overrides,
});

describe("ad-block rules storage", () => {
  beforeEach(async () => {
    localStorage.clear();
    await chrome.storage.local.remove(AD_BLOCK_STORAGE_KEY);
  });

  it("同一站点同一选择器的规则只保留最后一条", () => {
    const deduped = dedupeRules([
      makeRule({ value: "old" }),
      makeRule({ value: "new" }),
    ]);

    expect(deduped).toHaveLength(1);
    expect(deduped[0].value).toBe("new");
  });

  it("不同站点的相同选择器不会被误去重", () => {
    const deduped = dedupeRules([
      makeRule({ hostname: "a.com" }),
      makeRule({ hostname: "b.com" }),
    ]);

    expect(deduped).toHaveLength(2);
  });

  it("域名匹配忽略大小写", () => {
    expect(
      matchesHostname(makeRule({ hostname: "Example.COM" }), "example.com"),
    ).toBe(true);
    expect(
      matchesHostname(makeRule({ hostname: "example.com" }), "other.com"),
    ).toBe(false);
  });

  it("规则可以写入扩展存储并读回", async () => {
    await writeRules([
      makeRule({ hostname: "a.com" }),
      makeRule({ hostname: "b.com" }),
    ]);

    const rules = await readRules();
    expect(rules.map((rule) => rule.hostname).sort()).toEqual([
      "a.com",
      "b.com",
    ]);
  });

  it("旧版本宿主 localStorage 规则会迁移到扩展存储并清理原键", async () => {
    localStorage.setItem(
      AD_BLOCK_STORAGE_KEY,
      JSON.stringify([makeRule({ hostname: "", value: "legacy" })]),
    );

    const rules = await readRules();

    expect(rules).toHaveLength(1);
    // 旧规则缺少域名时使用当前页面域名兜底
    expect(rules[0].hostname).toBe(window.location.hostname);
    expect(localStorage.getItem(AD_BLOCK_STORAGE_KEY)).toBeNull();
  });

  it("CSDN 点选生成完整单行规则，插入兄弟节点后仍定位原广告", async () => {
    document.body.innerHTML =
      '<main id="mainBox"><div class="simple-ad-slot simple-ad-slot-left"></div></main>';
    const ad = document.querySelector("div")!;
    const rule = { ...createRule(ad, "hide"), hostname: "blog.csdn.net" };
    const line =
      'blog.csdn.net##DIV[class="simple-ad-slot simple-ad-slot-left"]';
    expect(filterLines(rule)).toEqual([line]);
    await writeRules([rule]);
    expect(
      (await chrome.storage.local.get(AD_BLOCK_STORAGE_KEY))[
        AD_BLOCK_STORAGE_KEY
      ],
    ).toEqual([line]);
    ad.before(document.createElement("div"));
    const [saved] = await readRules();
    expect(document.querySelector(saved.selector!)).toBe(ad);
    expect(saved.createdAt).toBe(rule.createdAt);
  });

  it("重复类名不能扩大拦截范围", () => {
    document.body.innerHTML =
      '<main id="mainBox"><div class="slot"></div><div class="slot"></div></main>';
    const ad = document.querySelector("div")!;
    const rule = createRule(ad, "hide");
    expect(Array.from(document.querySelectorAll(rule.selector!))).toEqual([ad]);
  });

  it("旧隐藏块迁移后保留原选择器和创建时间", async () => {
    const line = "blog.csdn.net###mainBox > div:nth-child(4)";
    const createdAt = "2026-01-01T00:00:00.000Z";
    await chrome.storage.local.set({
      [AD_BLOCK_STORAGE_KEY]: [
        `${line}\n! Nautilus ${JSON.stringify({ createdAt })}`,
      ],
    });
    await readRules();
    expect(
      (await chrome.storage.local.get(AD_BLOCK_STORAGE_KEY))[
        AD_BLOCK_STORAGE_KEY
      ],
    ).toEqual([line]);
    expect((await readRules())[0].createdAt).toBe(createdAt);
  });

  it("自动把旧对象迁移为过滤块，并保留编辑数据", async () => {
    const rules = [
      makeRule(),
      makeRule({ selector: ".banner", effect: "text", value: '引号"\n换行' }),
      makeRule({ selector: "#custom", effect: "html", value: "<b>内容</b>" }),
    ];
    await chrome.storage.local.set({ [AD_BLOCK_STORAGE_KEY]: rules });
    await readRules();
    const saved = (await chrome.storage.local.get(AD_BLOCK_STORAGE_KEY))[
      AD_BLOCK_STORAGE_KEY
    ] as string[];
    expect(saved[0].split("\n")[0]).toBe("example.com###ad-slot");
    expect(saved[1]).toContain("example.com#$#");
    expect(saved[2]).toMatch(/^! Nautilus /);
    expect(await readRules()).toEqual(
      rules.map((rule) => ({ ...rule, xpath: undefined })),
    );
  });

  it.each(["image", "gif", "text"] as const)(
    "%s 的特殊字符和空值可从过滤块还原",
    async (effect) => {
      for (const value of ["", "未填写", 'https://example.org/a\\b"c)\n#x']) {
        await writeRules([makeRule({ effect, value })]);
        expect(await readRules()).toMatchObject([
          { selector: "#ad-slot", effect, value },
        ]);
      }
    },
  );

  it("非法规则会被过滤掉", async () => {
    await writeRules([makeRule(), {} as AdBlockRule]);

    const rules = await readRules();
    expect(rules).toHaveLength(1);
  });
});

describe("ad-block rule applying", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  const siteRule = (patch: Partial<AdBlockRule> = {}) =>
    makeRule({ hostname: location.hostname, ...patch });

  afterEach(() => {
    stopEarlyAdBlocker();
    vi.restoreAllMocks();
  });

  it("动态插入的多个元素都由 CSS 隐藏，关闭时移除样式", () => {
    const observe = vi.spyOn(MutationObserver.prototype, "observe");
    applySiteRules([siteRule({ selector: ".ad" })]);
    expect(observe).not.toHaveBeenCalled();
    document.body.innerHTML = '<div class="ad"></div><div class="ad"></div>';
    for (const el of document.body.children) {
      expect(getComputedStyle(el).display).toBe("none");
      expect(el.attributes).toHaveLength(1);
    }
    stopEarlyAdBlocker();
    expect(document.adoptedStyleSheets).toHaveLength(0);
  });

  it.each(["image", "gif", "text"] as const)(
    "%s 替换只更新样式，不改 DOM",
    (effect) => {
      document.body.innerHTML = '<div id="ad-slot"><b>广告</b></div>';
      const original = document.body.innerHTML;
      const value =
        effect === "text" ? '测试"\n换行' : "https://example.org/ad.gif";
      applySiteRules([siteRule()]);
      applySiteRules([siteRule({ effect, value })]);
      expect(document.adoptedStyleSheets).toHaveLength(1);
      const css = Array.from(
        document.adoptedStyleSheets[0].cssRules,
        (item) => item.cssText,
      ).join("\n");
      expect(css).toContain(effect === "text" ? "::before" : value);
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it("仅 HTML 执行清洗并监听新增节点", async () => {
    applySiteRules([
      siteRule({
        effect: "html",
        value: '<b onclick="foo()">内容</b><script>bad()</script>',
      }),
    ]);
    expect(document.adoptedStyleSheets).toHaveLength(0);
    document.body.innerHTML = '<div id="ad-slot">广告</div>';
    await vi.waitFor(() =>
      expect(document.body.firstElementChild?.innerHTML).toBe("<b>内容</b>"),
    );
  });
});
