/**
 * @file src/pages/options/views/AdBlockRulesView.tsx
 * @description 广告拦截规则配置页：展示所有站点已保存的拦截规则，支持编辑拦截效果与删除。
 *   元素规则存放在扩展存储中，请求规则由浏览器持久化并立即生效。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { filterLines } from "@nightingale/modules/adBlocker/filters";
import {
  readRules,
  writeRules,
  type AdBlockEffect,
  type AdBlockRule,
} from "@nightingale/modules/adBlocker/rules-storage";

import {
  addRequestRule,
  readRequestRules,
  removeRequestRule,
} from "@nightingale/modules/adBlocker/request-rules";

/** 拦截效果下拉选项 */
const EFFECT_OPTIONS: { value: AdBlockEffect; label: string }[] = [
  { value: "hide", label: "隐藏元素" },
  { value: "image", label: "替换为图片" },
  { value: "gif", label: "替换为 GIF" },
  { value: "text", label: "替换为文字" },
  { value: "html", label: "替换为 HTML" },
];

/** 效果中文名映射 */
const EFFECT_LABEL: Record<AdBlockEffect, string> = {
  hide: "隐藏元素",
  image: "替换为图片",
  gif: "替换为 GIF",
  text: "替换为文字",
  html: "替换为 HTML",
};

/** 自定义 HTML 没有通用的 AdBlock 过滤语法，只展示定位信息。 */
const describeTarget = (rule: AdBlockRule): string =>
  filterLines(rule).join("\n") ||
  rule.selector ||
  rule.xpath ||
  (rule.id ? `#${rule.id}` : rule.tagName);

/** 需要填写替换内容的效果 */
const needsValue = (effect: AdBlockEffect): boolean => effect !== "hide";

interface RuleGroup {
  hostname: string;
  items: { rule: AdBlockRule; index: number }[];
}

const AdBlockRulesView = () => {
  const [rules, setRules] = useState<AdBlockRule[]>([]);
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [notice, setNotice] = useState("");
  const [requests, setRequests] = useState<chrome.declarativeNetRequest.Rule[]>(
    [],
  );
  const [target, setTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = saving || status === "loading";

  /** 等浏览器确认规则更新后再刷新列表，避免误报拦截成功。 */
  const updateRequest = async (id?: number) => {
    if (busy) return;
    setSaving(true);
    try {
      if (id === undefined) {
        const added = await addRequestRule(target);
        setRequests((prev) => [...prev, added]);
        setTarget("");
        setNotice("请求规则已生效，后续匹配的请求将被拦截");
      } else {
        await removeRequestRule(id);
        setRequests((prev) => prev.filter((rule) => rule.id !== id));
        setNotice("请求规则已删除");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "请求规则更新失败");
    } finally {
      setSaving(false);
    }
  };

  /** 从扩展存储读取全部规则 */
  const loadRules = useCallback(async (): Promise<void> => {
    setStatus("loading");
    try {
      const [list, network] = await Promise.allSettled([
        readRules(),
        readRequestRules(),
      ]);
      if (list.status === "rejected") throw list.reason;
      setRules(list.value);
      if (network.status === "fulfilled") setRequests(network.value);
      setNotice(
        network.status === "rejected" ? "请求规则读取失败，请刷新重试" : "",
      );
    } catch (error) {
      console.error("[options] 读取广告拦截规则失败:", error);
      setNotice("规则读取失败，请刷新重试");
    } finally {
      setStatus("ready");
    }
  }, []);

  /** 覆盖写入并同步本地状态 */
  const persist = useCallback(async (next: AdBlockRule[]): Promise<void> => {
    setRules(next);
    try {
      await writeRules(next);
      setNotice("规则已保存，刷新目标站点页面后生效");
    } catch (error) {
      console.error("[options] 保存广告拦截规则失败:", error);
      setNotice("规则保存失败，请重试");
    }
  }, []);

  /** 修改单条规则字段 */
  const updateRule = useCallback(
    async (index: number, patch: Partial<AdBlockRule>): Promise<void> => {
      const next = rules.map((rule, current) =>
        current === index ? { ...rule, ...patch } : rule,
      );
      await persist(next);
    },
    [persist, rules],
  );

  /** 删除单条规则 */
  const removeRule = useCallback(
    async (index: number): Promise<void> => {
      await persist(rules.filter((_, current) => current !== index));
    },
    [persist, rules],
  );

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  /** 按站点分组，保持规则原有顺序 */
  const groups = useMemo<RuleGroup[]>(() => {
    const map = new Map<string, RuleGroup>();
    rules.forEach((rule, index) => {
      const hostname = rule.hostname || "未知站点";
      const group = map.get(hostname) ?? { hostname, items: [] };
      group.items.push({ rule, index });
      map.set(hostname, group);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.hostname.localeCompare(b.hostname),
    );
  }, [rules]);

  return (
    <section className="options-view adblock-rules-view">
      <header className="adblock-rules__toolbar">
        <p className="adblock-rules__meta">
          网络请求 {requests.length} 条 / 页面元素 {rules.length} 条
        </p>
        <button
          type="button"
          className="adblock-rules__refresh"
          disabled={busy}
          onClick={() => void loadRules()}
        >
          刷新
        </button>
      </header>

      <form
        className="adblock-rules__fields adblock-rules__request"
        onSubmit={(event) => {
          event.preventDefault();
          void updateRequest();
        }}
      >
        <label>
          <span>
            全局拦截请求（含直接访问）：网域含子域名，完整网址精确匹配路径和查询参数
          </span>
          <input
            aria-label="网址或网域"
            placeholder="ads.example.com 或 https://example.com/ad.js"
            value={target}
            disabled={busy}
            onChange={(event) => setTarget(event.currentTarget.value)}
          />
        </label>
        <button
          className="adblock-rules__refresh"
          type="submit"
          disabled={busy || !target.trim()}
        >
          添加拦截
        </button>
      </form>
      <p className="adblock-rules__notice" role="status">
        {notice}
      </p>

      {status === "loading" ? (
        <p className="adblock-rules__empty">正在加载规则…</p>
      ) : groups.length === 0 && requests.length === 0 ? (
        <div className="adblock-rules__empty">
          <strong>暂无拦截规则</strong>
          <span>
            在目标页面右键选择「广告拦截（点选页面元素）」即可添加规则。
          </span>
        </div>
      ) : (
        <div className="adblock-rules__list">
          {requests.length > 0 && (
            <section className="adblock-rules__group">
              <header className="adblock-rules__group-head">
                <h3>网络请求</h3>
                <span>{requests.length} 条</span>
              </header>
              {requests.map(({ id, condition: { urlFilter } }) => (
                <article className="adblock-rules__item" key={id}>
                  <div className="adblock-rules__item-head">
                    <code title={urlFilter}>{urlFilter}</code>
                    <span className="adblock-rules__tag">
                      {urlFilter?.startsWith("||") ? "网域" : "精确网址"}
                    </span>
                    <button
                      type="button"
                      className="adblock-rules__remove"
                      disabled={busy}
                      onClick={() => void updateRequest(id)}
                    >
                      删除
                    </button>
                  </div>
                </article>
              ))}
            </section>
          )}
          {groups.map((group) => (
            <section className="adblock-rules__group" key={group.hostname}>
              <header className="adblock-rules__group-head">
                <h3>{group.hostname}</h3>
                <span>{group.items.length} 条</span>
              </header>

              {group.items.map(({ rule, index }) => {
                const effect = (rule.effect || "hide") as AdBlockEffect;
                return (
                  <article
                    className="adblock-rules__item"
                    key={`${rule.hostname}-${rule.createdAt}-${index}`}
                  >
                    <div className="adblock-rules__item-head">
                      <code>{describeTarget(rule)}</code>
                      <span className="adblock-rules__tag">
                        {EFFECT_LABEL[effect]}
                      </span>
                      <button
                        type="button"
                        className="adblock-rules__remove"
                        onClick={() => void removeRule(index)}
                      >
                        删除
                      </button>
                    </div>

                    <div className="adblock-rules__fields">
                      <label>
                        <span>CSS 选择器（不含域名和 ##）</span>
                        <input
                          value={rule.selector ?? ""}
                          placeholder="例如 #banner-ad"
                          onChange={(event) =>
                            void updateRule(index, {
                              selector: event.currentTarget.value || undefined,
                            })
                          }
                        />
                      </label>

                      <label>
                        <span>拦截效果</span>
                        <select
                          value={effect}
                          onChange={(event) =>
                            void updateRule(index, {
                              effect: event.currentTarget
                                .value as AdBlockEffect,
                            })
                          }
                        >
                          {EFFECT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {needsValue(effect) && (
                        <label>
                          <span>
                            {effect === "image" || effect === "gif"
                              ? "图片地址"
                              : effect === "text"
                                ? "替换文字"
                                : "HTML 片段"}
                          </span>
                          <input
                            value={rule.value ?? ""}
                            placeholder={
                              effect === "text"
                                ? "广告已拦截"
                                : "https://... 或 <span>广告已拦截</span>"
                            }
                            onChange={(event) =>
                              void updateRule(index, {
                                value: event.currentTarget.value,
                              })
                            }
                          />
                        </label>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </section>
  );
};

export default AdBlockRulesView;
