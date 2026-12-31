/**
 * @file src/content/runtime/eye-care.tsx
 * @description 护眼提示定时调度器（运行在主内容脚本）
 *
 * 职责：
 * 1. 监听 popup 写入的护眼开关（chrome.storage.local），实时启停 15 分钟定时器；
 * 2. 定时触发时在当前页面强制挂载占视口 50% 的护眼弹窗（独立 Shadow DOM）；
 * 3. 弹窗 5 秒倒计时结束后自动卸载，关闭开关时同步停止定时器并关闭弹窗。
 */
import { createRoot, type Root } from "react-dom/client";
import EyeCareModal from "@shared/components/eye-care/EyeCareModal";
import {
  EYE_CARE_INTERVAL_MS,
  eyeCareStorageKey,
  normalizeEyeCareEnabled,
  readStoredEyeCareEnabled,
} from "@nightingale/hooks/eye-care/eyeCarePreference";

/** 弹窗宿主节点 ID，便于测试与重复挂载检测 */
const EYE_CARE_HOST_ID = "nautilus-eye-care-host";

/** 定时提醒句柄 */
let reminderTimer: ReturnType<typeof setInterval> | null = null;

/** 当前存活的弹窗实例（宿主节点 + React Root） */
let activeModal: { host: HTMLDivElement; root: Root } | null = null;

/** storage 变更监听器引用，便于卸载时精确移除 */
let storageChangeListener:
  | ((
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => void)
  | null = null;

/** 是否已经安装过 storage 监听，避免重复注册 */
let storageListenerInstalled = false;

/** 弹窗是否处于展示状态（测试与调度去重使用） */
export const isEyeCareModalOpen = (): boolean => activeModal !== null;

/**
 * 关闭并卸载当前弹窗。
 * 先清空实例引用再卸载，避免倒计时回调与卸载流程竞争时重复操作。
 */
export const closeEyeCareModal = (): void => {
  if (!activeModal) {
    return;
  }

  const { host, root } = activeModal;
  activeModal = null;

  try {
    root.unmount();
  } catch (error) {
    maLogger.warn("卸载护眼弹窗失败:", error);
  }
  host.remove();
};

/**
 * 在当前页面强制展示护眼弹窗。
 * 弹窗通过 open Shadow Root 隔离宿主页面样式，且全屏遮罩拦截页面操作。
 */
export const showEyeCareModal = (): void => {
  // 已有弹窗（倒计时未结束）时不重复挂载
  if (activeModal) {
    return;
  }

  if (!document.body) {
    maLogger.warn("document.body 尚未就绪，跳过本次护眼提醒");
    return;
  }

  const host = document.createElement("div");
  host.id = EYE_CARE_HOST_ID;
  // 宿主自身重置页面继承样式，固定在视口最高层，不占据文档流
  Object.assign(host.style, {
    all: "initial",
    position: "fixed",
    top: "0",
    left: "0",
    width: "0",
    height: "0",
    zIndex: "2147483647",
  } satisfies Partial<CSSStyleDeclaration>);

  const shadowRoot = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);

  const root = createRoot(shadowRoot);
  activeModal = { host, root };
  root.render(<EyeCareModal onClose={closeEyeCareModal} />);
};

/** 启动 15 分钟周期定时器；重复调用不会创建多个定时器 */
const startEyeCareScheduler = (): void => {
  if (reminderTimer !== null) {
    return;
  }

  reminderTimer = setInterval(() => {
    showEyeCareModal();
  }, EYE_CARE_INTERVAL_MS);
};

/** 停止定时器并关闭可能正在展示的弹窗 */
const stopEyeCareScheduler = (): void => {
  if (reminderTimer !== null) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
  closeEyeCareModal();
};

/** 根据开关状态应用调度：开启则计时，关闭则停止并收起弹窗 */
const applyEyeCareEnabled = (enabled: boolean): void => {
  if (enabled) {
    startEyeCareScheduler();
  } else {
    stopEyeCareScheduler();
  }
};

/** 安装 chrome.storage.local 变更监听，Popup 切换开关后内容端即时响应 */
const installEyeCareStorageListener = (): void => {
  if (
    storageListenerInstalled ||
    typeof chrome === "undefined" ||
    !chrome.storage?.onChanged
  ) {
    return;
  }

  storageChangeListener = (changes, areaName) => {
    if (areaName !== "local" || !changes[eyeCareStorageKey]) {
      return;
    }

    applyEyeCareEnabled(
      normalizeEyeCareEnabled(changes[eyeCareStorageKey].newValue),
    );
  };

  chrome.storage.onChanged.addListener(storageChangeListener);
  storageListenerInstalled = true;
};

/**
 * 初始化护眼提醒：先安装监听，再按已持久化的开关状态启动调度。
 */
export const initializeEyeCareReminder = async (): Promise<void> => {
  installEyeCareStorageListener();

  try {
    const enabled = await readStoredEyeCareEnabled();
    applyEyeCareEnabled(enabled);
  } catch (error) {
    maLogger.warn("初始化护眼提醒失败:", error);
  }
};

/**
 * 测试专用：完全重置调度器状态（定时器、弹窗、storage 监听），
 * 保证用例之间互不污染。生产代码不调用。
 */
export const __resetEyeCareReminderForTest = (): void => {
  stopEyeCareScheduler();

  if (
    storageListenerInstalled &&
    storageChangeListener &&
    typeof chrome !== "undefined" &&
    chrome.storage?.onChanged
  ) {
    chrome.storage.onChanged.removeListener(storageChangeListener);
  }

  storageChangeListener = null;
  storageListenerInstalled = false;
};
