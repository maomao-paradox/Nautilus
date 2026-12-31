/**
 * @author Zero
 * @version v2.0.0
 * @license MIT
 * @file src/pages/popup/views/SettingPage.tsx
 * @description React 版设置页面 - 主题、站点脚本与功能入口集中配置
 */
import React, {
  FC,
  useState,
  useEffect,
  useCallback,
  useRef,
  ChangeEvent,
  useMemo,
} from "react";
import MASwitch from "@shared/components/switch/main";
import "@shared/components/switch/style.scss";
import {
  SettingOutlined,
  FileTextOutlined,
  ToolOutlined,
  CheckCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import TableContainer from "../layout/TableContainer";
import DebugModeSetting from "../components/DebugModeSetting";
import { sendMessageToContentScript } from "@nightingale/message/back-content";
import { extractDomain } from "../composables/useDomainState";
import {
  popupThemes,
  usePopupTheme,
  type PopupThemeKey,
} from "../composables/usePopupTheme";
import { usePopupMouseTrail } from "../composables/usePopupMouseTrail";
import { mouseTrailPresetOptions } from "@nightingale/hooks/mouse/mouseTrailPreference";
import {
  useDomainManager,
  type DomainConfigItem,
} from "../composables/useDomainManager";
import { usePluginManager } from "../composables/usePluginManager";
import { useEyeCareReminder } from "../composables/useEyeCareReminder";
import JungleKnotButton from "@shared/components/Jungle-knot/Button";
import {
  isAIProactiveChatEnabled,
  setAIProactiveChatEnabled,
} from "@nightingale/service-worker/background/proactive-chat-toggle";
import "./setting-page.scss";
import { extractLoadedDomains } from "@nightingale/utils";

/**
 * 保存状态类型
 */
type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * 消息类型映射
 */
const MESSAGE_TYPE = {
  "0": "CONFIG_INIT",
  "1": "CONFIG_UPDATE",
  "2": "CONFIG_DELETE",
} as const;

/**
 * 设置页面组件
 */
export const SettingPage: FC<{}> = () => {
  const { activeTheme, setPopupTheme, loadPopupTheme } = usePopupTheme();
  const {
    isMouseTrailEnabled,
    mouseTrailPreset,
    loadPopupMouseTrail,
    setPopupMouseTrail,
    setPopupMouseTrailPreset,
  } = usePopupMouseTrail();
  const {
    domainConfigs,
    setDomainConfigs,
    loadDomainConfigs,
    saveDomainConfigs,
  } = useDomainManager();
  const {
    pluginConfigs,
    setPluginConfigs,
    loadPluginConfigs,
    savePluginConfigs,
  } = usePluginManager();
  // 护眼提示：开关独立持久化，内容脚本监听 storage 后启停 15 分钟定时器
  const { eyeCareEnabled, setEyeCareReminderEnabled } = useEyeCareReminder();

  const [selectedContentScript, setSelectedContentScript] =
    useState<string>("");
  const [currentActivedTabDomain, setCurrentActivedTabDomain] =
    useState<string>("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [aiProactiveChatEnabled, setAiProactiveChatEnabledState] =
    useState<boolean>(false);

  const [loadedContentScripts, setLoadedContentScripts] = useState<string[]>(
    [],
  );

  const [loadedPluginConfigs, setLoadedPluginConfigs] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    extractLoadedDomains().then(({ contentDomains, appDomains }) => {
      if (!cancelled) {
        setLoadedContentScripts(contentDomains);
        setLoadedPluginConfigs(appDomains);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [extractLoadedDomains]);

  // 保存状态重置定时器
  const saveResetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const availableContentScripts = useMemo(() => {
    return Object.entries(domainConfigs).filter(([key]) => {
      if (key === "Eve") return false;
      if (!loadedContentScripts.includes(key)) return false;
      // if (typeof config === "object" && config !== null) {
      //   return (config as DomainConfigItem).enabled;
      // }
      return true;
    });
  }, [domainConfigs, loadedContentScripts]);

  // 可用插件配置条目列表
  const availablePluginConfigs = useMemo(() => {
    return Object.entries(pluginConfigs).filter(([key]) => {
      if (key === "godMode") return false;
      if (!loadedPluginConfigs.includes(key)) return false;
      // if (typeof config === "object" && config !== null) {
      //   return (config as DomainConfigItem).enabled;
      // }
      return true;
    });
  }, [pluginConfigs, loadedPluginConfigs]);

  /** 已启用的插件数量 */
  const enabledPluginCount = useMemo(
    () =>
      availablePluginConfigs.filter(([, app]) => Boolean(app?.enabled || false))
        .length,
    [availablePluginConfigs],
  );

  /** 已配置路由的插件数量 */
  const routedPluginCount = useMemo(
    () =>
      availablePluginConfigs.filter(([, value]) => value?.type !== undefined)
        .length,
    [availablePluginConfigs],
  );

  /** 当前主题标签 */
  const currentThemeLabel =
    popupThemes.find((theme) => theme.key === activeTheme)?.label ??
    popupThemes[0].label;

  /** 选中脚本标签 */
  const selectedScriptLabel = !currentActivedTabDomain
    ? "当前站点未识别"
    : selectedContentScript || "当前站点未绑定脚本";

  const isSaving = () => saveState === "saving";

  /** 保存按钮标题 */
  const saveButtonTitle = () =>
    saveState === "saving"
      ? "保存中"
      : saveState === "saved"
        ? "已保存"
        : saveState === "error"
          ? "保存失败"
          : "保存配置";
  /** 保存按钮提示 */
  const saveButtonHint = () =>
    saveState === "saving"
      ? "正在写入本地并同步页面"
      : saveState === "saved"
        ? "配置已同步到当前页面"
        : saveState === "error"
          ? "请稍后重试或检查当前页面状态"
          : "写入本地并同步到当前页面";

  /** 解析域名列表字符串 */
  const parseDomains = (domainsString: string): string[] => {
    if (!domainsString) return [];
    return Array.from(
      new Set(
        domainsString
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    );
  };

  /** 获取域名配置字符串 */
  const getDomainsString = useCallback(
    (scriptKey: string): string => {
      const config = domainConfigs[scriptKey];
      if (typeof config === "object" && config !== null) {
        return (config as DomainConfigItem).domains || "";
      }
      return typeof config === "string" ? config : "";
    },
    [domainConfigs],
  );

  /** 确保域名配置为对象格式 */
  const ensureDomainConfigObject = useCallback(
    (scriptKey: string): DomainConfigItem => {
      const currentConfig = domainConfigs[scriptKey];
      if (typeof currentConfig === "object" && currentConfig !== null) {
        return currentConfig as DomainConfigItem;
      }

      const normalizedConfig: DomainConfigItem = {
        enabled: true,
        domains: typeof currentConfig === "string" ? currentConfig : "",
      };
      return normalizedConfig;
    },
    [domainConfigs],
  );

  /** 同步当前域名选择 */
  const syncCurrentDomainSelection = useCallback(
    async (scriptKey: string): Promise<void> => {
      if (!currentActivedTabDomain) return;

      const newDomainConfigs = { ...domainConfigs };
      for (const [key] of Object.entries(domainConfigs)) {
        if (key === "Eve") continue;

        const config = ensureDomainConfigObject(key);
        const filteredDomains = parseDomains(config.domains).filter(
          (item) => item !== currentActivedTabDomain,
        );

        if (scriptKey && key === scriptKey) {
          filteredDomains.push(currentActivedTabDomain);
          config.domains = Array.from(new Set(filteredDomains)).join(",");
          newDomainConfigs[key] = config;
          break;
        }
      }
      // 实际使用时需要根据项目结构调整
      await saveDomainConfigs(newDomainConfigs);
    },
    [selectedContentScript, domainConfigs, currentActivedTabDomain],
  );

  /** 选择主题 */
  const selectTheme = useCallback(
    async (themeKey: PopupThemeKey): Promise<void> => {
      if (themeKey === activeTheme) return;
      await setPopupTheme(themeKey);
    },
    [activeTheme, setPopupTheme],
  );

  /** 处理鼠标拖尾变更 */
  const handleMouseTrailChange = useCallback(
    async (enabled: boolean): Promise<void> => {
      await setPopupMouseTrail(enabled);
    },
    [setPopupMouseTrail],
  );

  /** 处理鼠标拖尾预设变更 */
  const handleMouseTrailPresetChange = useCallback(
    async (preset: any): Promise<void> => {
      await setPopupMouseTrailPreset(preset);
    },
    [setPopupMouseTrailPreset],
  );

  /** 加载配置 */
  const loadConfig = useCallback(async (): Promise<void> => {
    console.log("加载配置");
    try {
      await loadPluginConfigs();
      await loadDomainConfigs();
      console.log("配置加载完成");
      console.table(pluginConfigs);
    } catch (error) {
      maLogger.error("加载配置失败:", error);
    }
  }, [loadPluginConfigs, loadDomainConfigs]);

  /** 获取当前活动标签页 */
  const getActivedTab = async (): Promise<chrome.tabs.Tab | null> => {
    if (!chrome.tabs) {
      // 模拟返回一个活动标签页勇于测试
      console.warn("chrome.tabs not available, use test data");
      //@ts-ignore
      return {
        url: "https://example.com/",
      };
    }
    const tabs = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    return tabs[0];
  };

  /** 安排保存状态重置 */
  const scheduleSaveStateReset = (): void => {
    if (saveResetTimerRef.current) {
      clearTimeout(saveResetTimerRef.current);
    }

    saveResetTimerRef.current = setTimeout(() => {
      setSaveState("idle");
      saveResetTimerRef.current = undefined;
    }, 1800);
  };

  /** 保存配置 */
  const saveAllConfigs = useCallback(async (): Promise<void> => {
    if (isSaving()) return;
    setSaveState("saving");

    try {
      if (chrome.storage?.local) {
        await savePluginConfigs(pluginConfigs);

        console.log("同步当前域名选择", selectedContentScript);
        await syncCurrentDomainSelection(selectedContentScript);
      }

      const res = await sendMessageToContentScript({
        type: MESSAGE_TYPE["1"],
        payload: pluginConfigs,
      });
      console.log(res);
      if (res?.success) {
        setSaveState("saved");
      } else {
        setSaveState("error");
      }
    } catch (error) {
      console.error("保存配置失败:", error);
      setSaveState("error");
    } finally {
      scheduleSaveStateReset();
    }
  }, [
    isSaving,
    pluginConfigs,
    domainConfigs,
    selectedContentScript,
    scheduleSaveStateReset,
  ]);

  /** 刷新当前活跃标签页 */
  const handleRefreshActiveTab = useCallback(async (): Promise<void> => {
    try {
      if (!chrome.tabs) {
        console.warn("chrome.tabs not available, skip refresh");
        return;
      }
      const tabs = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const tab = tabs[0];
      if (tab?.id !== undefined) {
        await chrome.tabs.reload(tab.id);
      }
    } catch (error) {
      maLogger.error("刷新当前标签页失败:", error);
    }
  }, []);

  /** 更新插件启用状态 */
  const handlePluginToggle = useCallback((key: string, enabled: boolean) => {
    setPluginConfigs((prev: any) => ({
      ...prev,
      [key]: { ...prev[key], enabled },
    }));
  }, []);

  /** 初始化加载 */
  useEffect(() => {
    async function init() {
      maLogger.log("【挂载组件-执行初始化】");
      loadPopupTheme();
      loadPopupMouseTrail();
      await loadConfig();

      // 读取 AI 自主式聊天开关
      const proactiveEnabled = await isAIProactiveChatEnabled();
      setAiProactiveChatEnabledState(proactiveEnabled);

      /** 获取当前活动标签页域名 */
      const tab = await getActivedTab();
      const domain = tab ? extractDomain(tab?.url || "") : "";
      setCurrentActivedTabDomain(domain);
    }
    init();

    return () => {
      /** 清理定时器 */
      if (saveResetTimerRef.current) {
        clearTimeout(saveResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!chrome.storage?.local) {
      // 测试环境，使用默认脚本
      setSelectedContentScript("Radius");
      return;
    }
    if (!currentActivedTabDomain) return;

    maLogger.log("当前活动标签页域名:", currentActivedTabDomain);
    maLogger.log("当前可用脚本:", loadedContentScripts);

    for (const scriptKey of loadedContentScripts) {
      maLogger.log(
        scriptKey,
        "当前脚本域名列表:",
        parseDomains(getDomainsString(scriptKey)),
      );
      if (
        parseDomains(getDomainsString(scriptKey)).includes(
          currentActivedTabDomain,
        )
      ) {
        maLogger.log("当前域名活跃脚本:", scriptKey);
        setSelectedContentScript(scriptKey);
        return;
      }
    }
  }, [currentActivedTabDomain, loadedContentScripts]);

  const handleChangeContentScript = useCallback(
    (e: any): void => {
      console.log("选择脚本", e.target.value);
      setSelectedContentScript(e.target.value);
    },
    [setSelectedContentScript],
  );

  maLogger.log("【新一轮渲染提交】");
  maLogger.log([
    {
      name: "selectedContentScript",
      value: selectedContentScript,
    },
    {
      name: "currentActivedTabDomain",
      value: currentActivedTabDomain,
    },
    {
      name: "domainConfigs",
      value: domainConfigs,
    },
    {
      name: "availableContentScripts",
      value: availableContentScripts,
    },
    {
      name: "activeTheme",
      value: activeTheme,
    },
  ]);

  return (
    <TableContainer
      headLeft={
        <>
          <p className="section-kicker">Control Center</p>
          <h2 className="section-title">配置设置</h2>
          <p className="section-subtitle">主题、站点脚本与功能入口集中配置。</p>
        </>
      }
      headRight={
        <div className="settings-summary">
          <div className="summary-chip">
            <span>配置项</span>
            <strong>{availablePluginConfigs.length}</strong>
          </div>
          <div className="summary-chip summary-chip--accent">
            <span>已启用</span>
            <strong>{enabledPluginCount}</strong>
          </div>
        </div>
      }
    >
      <div className="settings-dashboard">
        <DebugModeSetting />

        {/* 主题设置面板 */}
        <section className="settings-panel settings-panel--theme">
          <div className="panel-heading">
            <span className="panel-icon">
              <SettingOutlined />
            </span>
            <div className="panel-copy">
              <p className="card-kicker">Appearance</p>
              <h3 className="card-title">主题设置</h3>
            </div>
            <span className="panel-status">{currentThemeLabel}</span>
          </div>

          <div className="theme-grid">
            {popupThemes.map((theme) => (
              <li
                key={theme.key}
                className={`theme-option theme-option--${theme.key} ${
                  activeTheme === theme.key ? "theme-option--active" : ""
                }`}
                aria-pressed={activeTheme === theme.key}
              >
                <JungleKnotButton
                  subTitle="THEME"
                  onClick={() => selectTheme(theme.key)}
                  primaryColor={theme.primaryColor}
                  secondaryColor={theme.secondaryColor}
                >
                  <span className="theme-copy">
                    <strong>{theme.label}</strong>
                    <span>{theme.description}</span>
                  </span>
                </JungleKnotButton>
              </li>
            ))}
          </div>

          <div className="switch-row switch-row--appearance">
            <MASwitch
              label="鼠标拖尾"
              checked={isMouseTrailEnabled}
              onChange={(checked) => handleMouseTrailChange(checked)}
            >
              <select
                id="mouse-trail-preset-select"
                value={mouseTrailPreset}
                className="dropdown-select mouse-trail-preset-select"
                disabled={!isMouseTrailEnabled}
                aria-label="鼠标拖尾样式"
                onChange={(e) => handleMouseTrailPresetChange(e.target.value)}
              >
                {mouseTrailPresetOptions.map((option: any) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </MASwitch>
          </div>
        </section>

        {/* 内容脚本面板 */}
        <section className="settings-panel settings-panel--site">
          <div className="panel-heading">
            <span className="panel-icon">
              <FileTextOutlined />
            </span>
            <div className="panel-copy">
              <p className="card-kicker">Current Site</p>
              <h3 className="card-title">内容脚本</h3>
            </div>
            <span className="panel-status">
              {availableContentScripts.length} 个
            </span>
          </div>

          <div className="site-controls">
            <div className="domain-row">
              <span className="field-label">当前域名</span>
              <strong className="domain-value">
                {currentActivedTabDomain || "未识别"}
              </strong>
            </div>

            <label className="script-field">
              <span className="field-label">绑定脚本</span>
              <span className="select-shell">
                <select
                  value={selectedContentScript}
                  className="content-script-select"
                  disabled={
                    Object.keys(domainConfigs).length === 0 ||
                    !currentActivedTabDomain
                  }
                  onChange={handleChangeContentScript}
                >
                  <option value="">不启用内容脚本</option>
                  {availableContentScripts.map(([key, config]) => (
                    <option key={key} value={key} disabled={!config.enabled}>
                      {key}
                    </option>
                  ))}
                </select>
              </span>
            </label>

            <div
              className={`selection-summary ${
                !selectedContentScript ? "selection-summary--empty" : ""
              }`}
            >
              <span className="selection-dot"></span>
              <span>{selectedScriptLabel} 内容脚本生效中</span>
            </div>

            {availableContentScripts.length === 0 && (
              <p className="selector-hint">暂无可用内容脚本</p>
            )}
          </div>
        </section>

        {/* 功能设置面板 */}
        <section className="settings-panel settings-panel--features">
          <div className="panel-heading">
            <span className="panel-icon">
              <ToolOutlined />
            </span>
            <div className="panel-copy">
              <p className="card-kicker">Feature Routing</p>
              <h3 className="card-title">功能设置</h3>
            </div>
            <span className="panel-status">{routedPluginCount} 个入口</span>
          </div>

          <div className="switch-list">
            {/* AI 自主式聊天开关 —— 独立于插件配置，直接读写 storage */}
            <div className="switch-row">
              <MASwitch
                label="自主式AI"
                checked={aiProactiveChatEnabled}
                disabled
                onChange={async (checked) => {
                  setAiProactiveChatEnabledState(checked);
                  await setAIProactiveChatEnabled(checked);
                }}
              />
            </div>

            {/* 护眼提示开关 —— 独立直写 storage，开启后内容脚本每 15 分钟强制弹窗 */}
            <div className="switch-row">
              <MASwitch
                label="护眼提示"
                checked={eyeCareEnabled}
                onChange={(checked) => {
                  void setEyeCareReminderEnabled(checked);
                }}
              />
            </div>

            {availablePluginConfigs.length > 0 ? (
              availablePluginConfigs.map(([key, app]) => (
                <div key={key} className="switch-row">
                  <MASwitch
                    label={(app as any).name}
                    checked={Boolean((app as any).enabled)}
                    onChange={(checked) => handlePluginToggle(key, checked)}
                  >
                    {key === "hovermenu" && app.options && (
                      <div className="color-picker-wrapper">
                        <input
                          type="color"
                          className="color-picker"
                          value={app.options.brandColor}
                          aria-label="选择侧边栏主题色"
                          onChange={(event) => {
                            const brandColor = event.currentTarget.value;
                            setPluginConfigs((prev) => ({
                              ...prev,
                              [key]: {
                                ...prev[key],
                                options: { ...prev[key].options, brandColor },
                              },
                            }));
                          }}
                        />
                        <span>{app.options.brandColor}</span>
                      </div>
                    )}
                  </MASwitch>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <SettingOutlined />
                </div>
                <p className="empty-title">暂无配置项</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 保存按钮 + 刷新页面按钮 */}
      <div className={`save-dock save-dock--${saveState}`} aria-live="polite">
        <div className="save-dock__row">
          <button
            className="primary-btn"
            disabled={isSaving()}
            onClick={saveAllConfigs}
          >
            <span className="primary-btn__icon">
              <CheckCircleOutlined style={{ fontSize: "16px" }} />
            </span>
            <span className="primary-btn__copy">
              <strong>{saveButtonTitle()}</strong>
              <small>{saveButtonHint()}</small>
            </span>
          </button>
          <button
            className="refresh-btn"
            type="button"
            title="刷新当前的活跃页面"
            aria-label="刷新当前的活跃页面"
            onClick={handleRefreshActiveTab}
          >
            <ReloadOutlined />
          </button>
        </div>
      </div>
    </TableContainer>
  );
};

export default SettingPage;
