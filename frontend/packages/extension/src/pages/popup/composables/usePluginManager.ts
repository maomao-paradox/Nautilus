/**
 * @author Zero
 * @version v2.0.0
 * @license MIT
 * @file src/pages/popup/composables/usePluginManager.ts
 * @description React 版插件配置管理 Hook
 */
import { useState } from "react";
import { appConfigKey } from "@nightingale/config/const";
import { storage } from "@nightingale/stores";
import { type ModuleConfigMap } from "@shared/types";
import { defaultModuleConfigs, resolveHovermenuConfig } from "@nightingale/modules";
import { appDomains } from "@nightingale/config";

/**
 * 插件配置管理 Hook
 */
export const usePluginManager = () => {
  const [pluginConfigs, setPluginConfigs] =
    useState<ModuleConfigMap>(defaultModuleConfigs);

  /**
   * 加载插件配置
   */
  const loadPluginConfigs = async (): Promise<void> => {
    try {
      if (!chrome.storage) {
        console.warn("local storage not available, use test data");
        setPluginConfigs(defaultModuleConfigs);
        return;
      }
      const configs = await storage.ext.local.get(appConfigKey, null);
      // 当没有存储配置时（返回 null 或空对象），使用默认配置
      if (!configs || Object.keys(configs).length === 0) {
        await storage.ext.local.set(appConfigKey, defaultModuleConfigs);
        setPluginConfigs(defaultModuleConfigs);
      } else {
        // 比较本地存储的配置和最新配置，更新默认配置
        // 新增的配置要补充到里面
        // 如果本地配置多，则保留本地配置，但是不展示在设置页面
        // 广告拦截已是默认能力，不再作为可切换配置项展示
        const allowedConfigKeys = appDomains.filter(
          (key) => Boolean(key) && key !== "adBlocker",
        );
        setPluginConfigs(
          allowedConfigKeys.reduce(
            (acc: ModuleConfigMap, key: string) => {
              acc[key] = key === "hovermenu"
                ? resolveHovermenuConfig(configs)
                : configs[key] || defaultModuleConfigs[key];
              return acc;
            },
            {} as ModuleConfigMap,
          ),
        );
      }
    } catch (error) {
      maLogger.error("加载插件配置失败:", error);
      setPluginConfigs(defaultModuleConfigs);
    }
  };

  const savePluginConfigs = async (
    pluginConfigs: ModuleConfigMap,
  ): Promise<void> => {
    try {
      await storage.ext.local.set(appConfigKey, pluginConfigs);
    } catch (error) {
      maLogger.error("保存插件配置失败:", error);
    }
  };

  return {
    pluginConfigs,
    setPluginConfigs,
    loadPluginConfigs,
    savePluginConfigs,
  };
};
