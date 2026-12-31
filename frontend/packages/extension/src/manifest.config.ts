import { defineManifest } from "@crxjs/vite-plugin";

export interface ManifestPageFlags {
  popup: boolean;
  options: boolean;
  sidepanel: boolean;
  devtools: boolean;
}

export const createManifest = (pages: ManifestPageFlags) =>
  defineManifest({
    manifest_version: 3,
    author: { email: "kria.nove@outlook.com" },
    name: "__MSG_pluginName__",
    homepage_url: "https://github.com/maomao-paradox/Nautilus",
    version: "1.0.1.13",
    description: "__MSG_pluginDesc__",
    default_locale: "zh_CN",
    minimum_chrome_version: "127.0",
    key: "d0d3d0e0a21b9d48bfe154437f53851409e05ed0788ccd9a5a430d441a876861a6266fa084b5317886a4e265106a4ca86ab58427aa84dbca2169a2d8a042322e",

    icons: {
      16: "imgs/favicon.png" as never,
      48: "imgs/favicon.png" as never,
      128: "imgs/favicon.png" as never,
    },

    action: {
      default_title: "配置项",
      ...(pages.popup ? { default_popup: "pages/popup.html" as never } : {}),
      default_icon: {
        16: "imgs/favicon.png" as never,
        48: "imgs/favicon.png" as never,
      },
    },
    commands: {
      "open-content-feature-panel": {
        suggested_key: {
          default: "Ctrl+Shift+K",
          mac: "Command+Shift+K",
        },
        description: "打开当前内容脚本配置面板",
      },
    },
    //@ts-ignore chrome dev版本
    // automation: {
    //   "desktop": false,     // 是否获取桌面级应用（非网页部分）
    //   "interact": true      // 是否允许交互操作（点击、设置值等）
    // },

    ...(pages.sidepanel
      ? { side_panel: { default_path: "pages/sidepanel.html" } }
      : {}),

    ...(pages.options ? { options_page: "pages/options.html" as never } : {}),

    ...(pages.devtools
      ? { devtools_page: "pages/devtools.html" as never }
      : {}),

    background: {
      service_worker: "service-worker/background",
      type: "module",
    },

    content_scripts: [
      {
        matches: ["*://*/*"],
        js: ["content/main"],
        run_at: "document_start",
        all_frames: true,
      },
    ],

    web_accessible_resources: [
      {
        resources: [
          "js/*",
          "css/*",
          "imgs/*",
          "keytone/Piano/*.wav",
          "fonts/*",
          // 仅公开运行时文件映射，避免打包开发用的 deps.json。
          "file-map*.json",
        ],
        matches: ["*://*/*"],
      },
    ],

    permissions: [
      "declarativeNetRequest",
      "declarativeNetRequestWithHostAccess",
      "scripting",
      "tabs",
      "activeTab",
      "downloads",
      "storage",
      "contextMenus",
      "notifications",
      "cookies",
      "sidePanel",
      "webNavigation",
      // AI 主动对话的持久化排期依赖 chrome.alarms（SW 挂起后仍能唤醒）
      "alarms",
      // "automation"
    ],
    host_permissions: ["<all_urls>"],

    content_security_policy: {
      extension_pages:
        "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
  });

// const manifest = createManifest({
//   popup: true,
//   options: true,
//   sidepanel: true,
//   devtools: true,
// });
