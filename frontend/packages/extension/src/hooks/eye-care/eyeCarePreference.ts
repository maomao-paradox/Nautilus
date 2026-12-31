/**
 * @file src/hooks/eye-care/eyeCarePreference.ts
 * @description 护眼提示偏好设置
 * 统一管理开关存储键、提醒周期与倒计时常量，供 Popup 与内容脚本共用，
 * 避免两侧各自硬编码导致配置不一致。
 */

/** chrome.storage.local / localStorage 中保存护眼开关状态的键 */
export const eyeCareStorageKey = "eyeCareReminderEnabled";

/** 护眼提醒周期：连续看屏 15 分钟触发一次 */
export const EYE_CARE_INTERVAL_MINUTES = 15;

export const EYE_CARE_INTERVAL_MS = EYE_CARE_INTERVAL_MINUTES * 60 * 1_000;

/** 弹窗倒计时秒数：倒计时结束后弹窗自动关闭 */
export const EYE_CARE_COUNTDOWN_SECONDS = 5;

/** 弹窗标题文案 */
export const EYE_CARE_REMINDER_TITLE = "护眼提醒";

/** 弹窗正文文案 */
export const EYE_CARE_REMINDER_MESSAGE =
  `已经连续看屏幕 ${EYE_CARE_INTERVAL_MINUTES} 分钟了，现在稍微远眺一下，让眼睛休息片刻吧～`;

/**
 * 归一化开关值：兼容 boolean、字符串 "true"/"false" 与历史对象格式
 */
export const normalizeEyeCareEnabled = (value: unknown): boolean => {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    return value === "true";
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("enabled" in record) {
      return normalizeEyeCareEnabled(record.enabled);
    }
  }

  return false;
};

/**
 * 读取护眼提示开关状态
 * 优先读取 chrome.storage.local，非扩展环境回退到 localStorage
 */
export const readStoredEyeCareEnabled = async (): Promise<boolean> => {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const snapshot = await chrome.storage.local.get([eyeCareStorageKey]);
      return normalizeEyeCareEnabled(snapshot[eyeCareStorageKey]);
    }
  } catch (error) {
    maLogger.warn("读取护眼提示开关失败，回退 localStorage:", error);
  }

  try {
    return normalizeEyeCareEnabled(localStorage.getItem(eyeCareStorageKey));
  } catch {
    return false;
  }
};

/**
 * 持久化护眼提示开关状态：
 * 同时写入 localStorage（非扩展环境兜底）与 chrome.storage.local（Popup/内容端同步）
 */
export const persistEyeCareEnabled = async (
  enabled: boolean,
): Promise<void> => {
  try {
    localStorage.setItem(eyeCareStorageKey, String(enabled));
  } catch (error) {
    maLogger.warn("写入护眼提示本地缓存失败:", error);
  }

  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      await chrome.storage.local.set({ [eyeCareStorageKey]: enabled });
    }
  } catch (error) {
    maLogger.warn("保存护眼提示开关失败:", error);
  }
};
