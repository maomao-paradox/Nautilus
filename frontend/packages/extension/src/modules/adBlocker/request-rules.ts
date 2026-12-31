/** DNR 动态规则跨浏览器重启保留，使用独立 ID 段，避免覆盖其他模块。 */
const FIRST_ID = 1_000_000;
const LAST_ID = 1_099_999;
type Rule = chrome.declarativeNetRequest.Rule;

/** 将用户输入收敛到两种锚定过滤语法，禁止通配符扩大精确网址的范围。 */
export function requestFilter(input: string): string {
  const raw = input.trim();
  const domain =
    raw.startsWith("||") && raw.endsWith("^") ? raw.slice(2, -1) : raw;
  if (/^\|?https?:\/\//i.test(raw)) {
    const address =
      raw.startsWith("|") && raw.endsWith("|") ? raw.slice(1, -1) : raw;
    if (!/^https?:\/\/[^/?#\\\s]/i.test(address) || /[\\\r\n]/.test(address)) {
      throw new Error("请输入完整的 HTTP 或 HTTPS 网址");
    }
    const url = URL.parse(address);
    if (!url || url.username || url.password)
      throw new Error("网址无效或包含登录信息");
    // 片段不会随 HTTP 请求发送，不能参与网络匹配。
    url.hash = "";
    if (/[*|^]/.test(url.href))
      throw new Error("精确网址不支持 *、|、^，请使用百分号编码");
    return `|${url.href}|`;
  }

  const invalid = new Error("请输入完整网址或网域，例如 ads.example.com");
  if (!domain || /[\s/?#:@\\%*|^]/.test(domain)) throw invalid;
  const host = URL.parse(`https://${domain}`)?.hostname.replace(/\.$/, "");
  if (
    !host ||
    host.length > 253 ||
    !host.includes(".") ||
    !host
      .split(".")
      .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  )
    throw invalid;
  return `||${host}^`;
}

export async function readRequestRules(): Promise<Rule[]> {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  return rules.filter(
    ({ id, action, condition }) =>
      id >= FIRST_ID &&
      id <= LAST_ID &&
      action.type === "block" &&
      condition.urlFilter,
  );
}

export async function addRequestRule(input: string): Promise<Rule> {
  const urlFilter = requestFilter(input);
  const dnr = chrome.declarativeNetRequest;
  const rules = await dnr.getDynamicRules();
  if (
    rules.some(
      (rule) =>
        rule.id >= FIRST_ID &&
        rule.id <= LAST_ID &&
        rule.condition.urlFilter === urlFilter,
    )
  ) {
    throw new Error("该请求规则已存在");
  }
  const used = new Set(rules.map(({ id }) => id));
  let id = FIRST_ID;
  while (used.has(id)) id++;
  if (id > LAST_ID) throw new Error("请求规则数量已达上限");
  const rule: Rule = {
    id,
    action: { type: dnr.RuleActionType.BLOCK },
    condition: {
      urlFilter,
      isUrlFilterCaseSensitive: !urlFilter.startsWith("||"),
      // 默认资源类型不包含主文档，显式包含直接导航和所有子资源。
      resourceTypes: Object.values(dnr.ResourceType),
    },
  };
  await dnr.updateDynamicRules({ addRules: [rule] });
  return rule;
}

export async function removeRequestRule(id: number): Promise<void> {
  if (id < FIRST_ID || id > LAST_ID) throw new Error("无效的请求规则编号");
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [id],
  });
}
