import {
  attributes,
  channel,
  defaults,
  elements,
  type GodOptions,
} from "@nightingale/modules/godMode/options";

const enabled = document.querySelector<HTMLInputElement>("#enabled")!;
const status = document.querySelector("output")!;
const tabId = chrome.devtools.inspectedWindow.tabId;
let port: chrome.runtime.Port | undefined;
const options = { ...defaults };

// 连接只指向受检页面的主框架，面板销毁时由浏览器断开。
function connect() {
  if (!enabled.checked || port) return;
  status.value = "Connecting to current page…";
  const current = chrome.tabs.connect(tabId, { name: channel, frameId: 0 });
  port = current;
  current.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    if (current !== port) return;
    port = undefined;
    status.value =
      "Disconnected. Refresh the inspected page or switch to a supported page.";
  });
  current.onMessage.addListener((ready) => {
    if (port === current)
      status.value = ready
        ? "Current tab · Active"
        : "Module unavailable. Check the extension setup.";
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
  status.value = "Current tab · Off";
};
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === tabId && change.status === "complete") connect();
});
