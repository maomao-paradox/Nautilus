import {
  attributes,
  channel,
  defaults,
  elements,
  type GodOptions,
} from "@/modules/godMode/options";

const enabled = document.querySelector<HTMLInputElement>("#enabled")!;
const status = document.querySelector("output")!;
const tabId = chrome.devtools.inspectedWindow.tabId;
let port: chrome.runtime.Port | undefined;
const options = { ...defaults };

// 连接只指向受检页面的主框架，面板销毁时由浏览器断开。
function connect() {
  if (!enabled.checked || port) return;
  status.value = "正在连接当前页面…";
  const current = chrome.tabs.connect(tabId, { name: channel, frameId: 0 });
  port = current;
  current.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    if (current !== port) return;
    port = undefined;
    status.value = "未连接，请刷新受检网页或切换至支持的页面";
  });
  current.onMessage.addListener((ready) => {
    if (port === current)
      status.value = ready
        ? "当前标签页 · 已开启"
        : "模组不可用，请检查扩展配置";
  });
  current.postMessage(options);
}

function render(
  group: string,
  labels: Partial<Record<keyof GodOptions, string>>,
) {
  const section = document.getElementById(group)!;
  for (const key of Object.keys(labels) as (keyof GodOptions)[]) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = options[key];
    box.onchange = () => {
      options[key] = box.checked;
      port?.postMessage(options);
      void chrome.storage.local.set({ [channel]: { ...options } });
    };
    label.append(box, labels[key]!);
    section.append(label);
  }
}

chrome.storage.local.get(channel).then((saved) => {
  Object.assign(options, saved[channel]);
  render("targets", elements);
  render("fields", attributes);
  enabled.disabled = false;
});
enabled.onchange = () => {
  if (enabled.checked) return connect();
  port?.disconnect();
  port = undefined;
  status.value = "当前标签页 · 未开启";
};
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === tabId && change.status === "complete") connect();
});
