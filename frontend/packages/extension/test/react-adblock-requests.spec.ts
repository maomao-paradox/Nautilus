import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addRequestRule,
  readRequestRules,
  removeRequestRule,
  requestFilter,
} from "@nightingale/modules/adBlocker/request-rules";

describe("广告请求过滤", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [" Ads.Example.com ", "||ads.example.com^"],
    ["||ads.example.com^", "||ads.example.com^"],
    ["例子.测试", "||xn--fsqu00a.xn--0zwm56d^"],
    [
      "https://EXAMPLE.com:443/Ad.js?v=1#part",
      "|https://example.com/Ad.js?v=1|",
    ],
    ["|http://example.com/|", "|http://example.com/|"],
  ])("规范化 %s", (raw, expected) => expect(requestFilter(raw)).toBe(expected));

  it.each([
    "",
    "*",
    "*.example.com",
    "ads.example.com/path",
    "https://example.com/*",
    "https://u:p@example.com",
    "ftp://example.com",
    "com",
  ])("拒绝不明确或过宽的规则 %s", (raw) => {
    expect(() => requestFilter(raw)).toThrow();
  });

  it("动态规则包含主文档和子资源，去重并隔离其他模块的规则", async () => {
    const rules = [
      { id: 7, action: { type: "block" }, condition: { urlFilter: "other" } },
    ];
    const updateDynamicRules = vi.fn(
      async ({
        addRules = [],
        removeRuleIds = [],
      }: {
        addRules?: typeof rules;
        removeRuleIds?: number[];
      }) => {
        rules.splice(
          0,
          rules.length,
          ...rules.filter(({ id }) => !removeRuleIds.includes(id)),
          ...addRules,
        );
      },
    );
    vi.stubGlobal("chrome", {
      declarativeNetRequest: {
        RuleActionType: { BLOCK: "block" },
        ResourceType: {
          MAIN_FRAME: "main_frame",
          SCRIPT: "script",
          XMLHTTPREQUEST: "xmlhttprequest",
        },
        getDynamicRules: async () => rules,
        updateDynamicRules,
      },
    });
    const domain = await addRequestRule("ads.example.com");
    expect(domain).toMatchObject({
      action: { type: "block" },
      condition: {
        urlFilter: "||ads.example.com^",
        isUrlFilterCaseSensitive: false,
        resourceTypes: ["main_frame", "script", "xmlhttprequest"],
      },
    });
    await expect(addRequestRule("ADS.example.com")).rejects.toThrow("已存在");
    const url = await addRequestRule("https://example.com/ad.js");
    expect(url.condition.isUrlFilterCaseSensitive).toBe(true);
    expect(await readRequestRules()).toEqual([domain, url]);
    await removeRequestRule(domain.id);
    await expect(removeRequestRule(7)).rejects.toThrow();
    expect(await readRequestRules()).toEqual([url]);
    expect(rules[0].id).toBe(7);
    expect(updateDynamicRules).toHaveBeenCalledTimes(3);
  });
});
