/**
 * @file test/eye-care-reminder.spec.ts
 * @description 护眼提示：偏好读写、15 分钟定时触发、5 秒倒计时自动关闭、
 * storage 开关联动启停的单元测试
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import {
  EYE_CARE_INTERVAL_MS,
  eyeCareStorageKey,
  normalizeEyeCareEnabled,
  persistEyeCareEnabled,
  readStoredEyeCareEnabled,
} from "@nightingale/hooks/eye-care/eyeCarePreference";
import {
  __resetEyeCareReminderForTest,
  initializeEyeCareReminder,
  isEyeCareModalOpen,
} from "@nightingale/content/runtime/eye-care";

const HOST_ID = "nautilus-eye-care-host";
const FIFTEEN_MINUTES = EYE_CARE_INTERVAL_MS;
const COUNTDOWN_MS = 5000;

/** 收集测试期间注册的 storage.onChanged 监听器 */
let changeListeners: Array<
  (changes: Record<string, unknown>, areaName: string) => void
> = [];

const getModalHost = (): HTMLElement | null =>
  document.getElementById(HOST_ID);

const getModalText = (): string =>
  getModalHost()?.shadowRoot?.textContent ?? "";

describe("护眼提示偏好", () => {
  it("normalizeEyeCareEnabled 兼容 boolean / 字符串 / 对象 / 空值", () => {
    expect(normalizeEyeCareEnabled(true)).toBe(true);
    expect(normalizeEyeCareEnabled(false)).toBe(false);
    expect(normalizeEyeCareEnabled("true")).toBe(true);
    expect(normalizeEyeCareEnabled("false")).toBe(false);
    expect(normalizeEyeCareEnabled({ enabled: true })).toBe(true);
    expect(normalizeEyeCareEnabled({ enabled: "false" })).toBe(false);
    expect(normalizeEyeCareEnabled(undefined)).toBe(false);
    expect(normalizeEyeCareEnabled(null)).toBe(false);
  });

  it("开关写入后可从 chrome.storage 读回", async () => {
    await persistEyeCareEnabled(true);
    expect(await readStoredEyeCareEnabled()).toBe(true);

    await persistEyeCareEnabled(false);
    expect(await readStoredEyeCareEnabled()).toBe(false);
  });
});

describe("护眼提示调度器", () => {
  beforeEach(() => {
    changeListeners = [];
    // 覆盖 setup 中的空实现，捕获真实监听器以便手动触发
    chrome.storage.onChanged.addListener = ((
      listener: (changes: Record<string, unknown>, areaName: string) => void,
    ) => {
      changeListeners.push(listener);
    }) as typeof chrome.storage.onChanged.addListener;
    chrome.storage.onChanged.removeListener = (() => {}) as typeof chrome.storage.onChanged.removeListener;

    act(() => {
      __resetEyeCareReminderForTest();
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    // 卸载残留 Root 必须包在 act 内，避免 React 状态更新告警
    act(() => {
      __resetEyeCareReminderForTest();
    });
    vi.useRealTimers();
  });

  it("开关关闭时不启动定时器，到点也不弹窗", async () => {
    await persistEyeCareEnabled(false);
    await initializeEyeCareReminder();

    act(() => {
      vi.advanceTimersByTime(FIFTEEN_MINUTES + 1000);
    });

    expect(isEyeCareModalOpen()).toBe(false);
    expect(getModalHost()).toBeNull();
  });

  it("开关开启后每 15 分钟弹出占视口弹窗，且只有文案与倒计时、没有按钮", async () => {
    await persistEyeCareEnabled(true);
    await initializeEyeCareReminder();

    // 14 分 59 秒时尚未触发
    act(() => {
      vi.advanceTimersByTime(FIFTEEN_MINUTES - 1000);
    });
    expect(getModalHost()).toBeNull();

    // 满 15 分钟触发
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    const host = getModalHost();
    expect(host).not.toBeNull();
    expect(isEyeCareModalOpen()).toBe(true);

    const shadowRoot = host!.shadowRoot!;
    const text = getModalText();
    expect(text).toContain("护眼提醒");
    expect(text).toContain("已经连续看屏幕 15 分钟了");
    expect(text).toContain("秒后自动关闭");
    // 弹窗内不允许出现任何按钮
    expect(shadowRoot.querySelectorAll("button").length).toBe(0);
    // 宿主固定覆盖整个视口
    expect(host!.style.position).toBe("fixed");
  });

  it("倒计时 5 秒结束后弹窗自动关闭", async () => {
    await persistEyeCareEnabled(true);
    await initializeEyeCareReminder();

    act(() => {
      vi.advanceTimersByTime(FIFTEEN_MINUTES);
    });
    expect(getModalHost()).not.toBeNull();
    expect(getModalText()).toContain("5");

    act(() => {
      vi.advanceTimersByTime(COUNTDOWN_MS);
    });

    expect(getModalHost()).toBeNull();
    expect(isEyeCareModalOpen()).toBe(false);
  });

  it("storage 变更为关闭时立即停止调度并关闭当前弹窗", async () => {
    await persistEyeCareEnabled(true);
    await initializeEyeCareReminder();

    act(() => {
      vi.advanceTimersByTime(FIFTEEN_MINUTES);
    });
    expect(getModalHost()).not.toBeNull();

    // 模拟 Popup 切换开关：storage.onChanged 广播 false
    act(() => {
      changeListeners.forEach((listener) =>
        listener(
          { [eyeCareStorageKey]: { newValue: false } },
          "local",
        ),
      );
    });

    expect(getModalHost()).toBeNull();

    // 关闭后继续推进 15 分钟也不再弹窗
    act(() => {
      vi.advanceTimersByTime(FIFTEEN_MINUTES);
    });
    expect(getModalHost()).toBeNull();
  });

  it("storage 变更为开启时即时启动 15 分钟调度", async () => {
    await persistEyeCareEnabled(false);
    await initializeEyeCareReminder();
    expect(changeListeners.length).toBe(1);

    act(() => {
      changeListeners.forEach((listener) =>
        listener(
          { [eyeCareStorageKey]: { newValue: true } },
          "local",
        ),
      );
    });

    act(() => {
      vi.advanceTimersByTime(FIFTEEN_MINUTES);
    });

    expect(getModalHost()).not.toBeNull();
  });
});
