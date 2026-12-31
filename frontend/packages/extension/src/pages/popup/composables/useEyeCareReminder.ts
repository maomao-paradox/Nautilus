/**
 * @file src/pages/popup/composables/useEyeCareReminder.ts
 * @description Popup 护眼提示开关状态管理
 * 开关直接持久化到 chrome.storage.local，内容脚本通过 storage.onChanged
 * 实时感知并启停定时器，无需经过“保存配置”流程。
 */
import { useCallback, useEffect, useState } from "react";
import {
  persistEyeCareEnabled,
  readStoredEyeCareEnabled,
} from "@nightingale/hooks/eye-care/eyeCarePreference";

export const useEyeCareReminder = () => {
  const [eyeCareEnabled, setEyeCareEnabled] = useState<boolean>(false);

  /** 从持久化存储加载开关初始值 */
  const loadEyeCareReminder = useCallback(async (): Promise<void> => {
    const enabled = await readStoredEyeCareEnabled();
    setEyeCareEnabled(enabled);
  }, []);

  /** 切换开关并立即持久化，内容端经 storage 变更监听实时生效 */
  const setEyeCareReminderEnabled = useCallback(
    async (enabled: boolean): Promise<void> => {
      setEyeCareEnabled(enabled);
      await persistEyeCareEnabled(enabled);
    },
    [],
  );

  // 挂载时自动加载一次，供设置页直接使用
  useEffect(() => {
    void loadEyeCareReminder();
  }, [loadEyeCareReminder]);

  return {
    eyeCareEnabled,
    loadEyeCareReminder,
    setEyeCareReminderEnabled,
  };
};
