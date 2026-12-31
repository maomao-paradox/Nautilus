import { describe, expect, it } from "vitest";
import { buildUrlRegexGroups } from "@nightingale/pages/sidepanel/utils/buildUrlRegex";

describe("buildUrlRegexGroups", () => {
  it("用固定正则匹配超长 Base64 URL，并保留原始样本", () => {
    const url = `data:image/png;base64,${"AA+/".repeat(250_000)}`;
    const [group] = buildUrlRegexGroups([url]);

    expect(group.pattern).toBe("^data:");
    expect(group.regex.test(url)).toBe(true);
    expect(group.samples).toEqual([url]);
    expect(group.ok).toBe(true);
    expect(group.reliable).toBe(false);
  });

  it("将 Data URL 单独分组，不影响 HTTP URL 的归纳", () => {
    const httpUrl = "https://example.com/image.png";
    const dataUrls = [
      "data:image/png;base64,AA==",
      "DATA:image/svg+xml,%3Csvg%3E%3C/svg%3E",
    ];
    const [httpGroup, dataGroup] = buildUrlRegexGroups([
      dataUrls[0],
      httpUrl,
      dataUrls[1],
    ]);

    expect(httpGroup.samples).toEqual([httpUrl]);
    expect(httpGroup.regex.test(httpUrl)).toBe(true);
    expect(dataGroup.samples).toEqual(dataUrls);
    expect(dataUrls.every((url) => dataGroup.regex.test(url))).toBe(true);
    expect(dataGroup.regex.test(httpUrl)).toBe(false);
    expect(dataGroup.reliable).toBe(true);
  });
});
