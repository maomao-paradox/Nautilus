/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/content/content-radius.ts
 * @date 2026-02-05T02:38:01.694Z
 */

import {
  addElementToDom,
  createEl,
  getElementAbsolutePosition,
  injectScriptToActivateTab,
  PositionStrategy,
  whenDomReady,
  toast,
} from "@nightingale/document-api";
import {
  waitForElement,
  observeElements,
  WaitForElementError,
} from "await-element";
import { Tool } from "@shared/types";
import { updateSidebarTools } from "@nightingale/content/runtime/sidebar-tools";
import { requestAI } from "@nightingale/service-worker/deepseek/ai-request";
import { createContentFeatureRegistry } from "./runtime/content-feature-manager";
import lmaskStyles from "@nightingale/assets/styles/lmask.scss?inline";
import { createRequestService } from "@nightingale/utils";
import { storage } from "@nightingale/stores";
import { createRoot } from "react-dom/client";
import JungleKnotButton, {
  JungleKnotButtonStyle,
} from "@shared/components/Jungle-knot/Button";
import { flushSync } from "react-dom";
import BookLoading from "@shared/components/loading/book";
import BookLoadingStyle from "@shared/components/loading/book/index.scss?inline";
import { AxiosError } from "axios";

function addLoadingMask(el: HTMLElement, loadingText: string = "加载中...") {
  if (!el) {
    console.warn(`[addLoadingMask] 未找到元素`);
    return 0;
  }
  // 注入全局动画样式 (只注入一次)
  const styleId = "lmask-global-styles";
  if (!document.getElementById(styleId)) {
    const styleSheet = document.createElement("style");
    styleSheet.id = styleId;
    styleSheet.textContent = lmaskStyles + BookLoadingStyle;
    document.head.appendChild(styleSheet);
  }

  let count = 0;

  // 如果已有遮罩，更新文案并返回
  const existing = el.querySelector<HTMLElement>(".lmask-overlay");
  if (existing) {
    const txt = existing.querySelector(".lmask-text");
    if (txt) {
      // 保留文案但更新内容
      const textNode = txt.childNodes[0];
      if (textNode) textNode.textContent = loadingText;
    }
    existing.style.display = "flex";
    existing.style.opacity = "1";
    count++;
    return;
  }

  // 确保父元素有定位上下文
  const style = window.getComputedStyle(el);
  if (style.position === "static") {
    el.style.position = "relative";
  }

  // 创建遮罩容器
  const mask = document.createElement("div");
  mask.className = "lmask-overlay";

  // 创建 spinner
  const spinner = document.createElement("div");
  const root = createRoot(spinner);
  flushSync(() => {
    root.render(<BookLoading />);
  });

  // spinner.className = "lmask-spinner";

  // 创建文字
  const textEl = document.createElement("div");
  textEl.className = "lmask-text";
  textEl.textContent = loadingText;

  mask.appendChild(spinner);
  mask.appendChild(textEl);
  el.appendChild(mask);
  count++;

  return count;
}

function removeLoadingMask(el: HTMLElement): number {
  if (!el) {
    console.warn(`[removeLoadingMask] 未找到元素`);
    return 0;
  }

  let removedCount = 0;
  const masks = el.querySelectorAll(".lmask-overlay");
  if (masks.length) {
    masks.forEach((mask) => mask.remove());
    removedCount += masks.length;
  }
  return removedCount;
}

export default (ctx: AppContext, config = {}) => {
  const request = createRequestService({
    apiBaseURL: "/api",
    timeout: 15000,
    messageService: toast,
    devTokenKey: "auth-token",
  });

  const quickLogin = async (username: string, password: string) => {
    if (!username || !password) {
      ctx.message.error("用户名或密码不能为空");
      return;
    }
    try {
      // await request.post("/v1/identity/auth/logout");
      const loginRes = await request.post("/v1/identity/auth/login", {
        username,
        password,
      });
      if (loginRes.base_resp.code === 0) {
        ctx.message.success("登录成功");
      } else {
        ctx.message.error(loginRes.msg);
      }
      storage.page.local.set("auth-has-login", true);
      storage.page.local.set(
        "auth-memberships",
        JSON.stringify(loginRes.memberships),
      );
      storage.page.local.set(
        "auth-menu-info",
        JSON.stringify(loginRes.menu_tree),
      );
      storage.page.local.set(
        "auth-role-ids",
        JSON.stringify(loginRes.role_ids),
      );
      storage.page.local.set("auth-token", loginRes.token_info.access_token);
      storage.page.local.set(
        "auth-user-info",
        JSON.stringify(loginRes.user_profile),
      );

      location.reload();
    } catch (err) {
      maLogger.error(err);
    }
  };

  const featureRegistry = createContentFeatureRegistry({
    scriptId: "radius",
    scriptName: "Radius",
  });
  const tools: Tool[] = [
    {
      id: "contentReplace",
      label: "批量替换",
    },
    {
      id: "ExportPatientData",
      label: "批量导出患者数据",
    },
  ];

  /**
   * 在指定元素旁挂载 QuickLogin Vue 组件到 Shadow DOM
   */

  const enrichQuickLogin = (
    byElement: HTMLElement | null | undefined,
    position: {
      strategy?: PositionStrategy;
      alignment?: "start" | "center" | "end";
      containment?: "inside" | "outside";
      offset?: { x?: number; y?: number };
    } = {},
  ): void => {
    if (!byElement) return;

    const shadowRoot = ctx.gmod("__SHADOW_DOM");
    if (!(shadowRoot instanceof ShadowRoot)) {
      maLogger.error("Shadow DOM 不存在或类型错误");
      return;
    }

    // 已注入则跳过（或先移除旧的再注入）
    const existing = shadowRoot.querySelector(".quick-login-shadow-container");
    if (existing) return;

    // 1. 创建 wrapper，一开始就设好 fixed，避免布局上下文突变
    const adminButtonWrapper = createEl({
      tag: "div",
      attrs: { class: "quick-login-shadow-container" },
      style: {
        position: "fixed",
        top: "0",
        left: "0",
        zIndex: "9999",
      },
    });

    shadowRoot.appendChild(adminButtonWrapper);

    // 2. 同步渲染，确保 DOM 已挂载、尺寸可用
    const root = createRoot(adminButtonWrapper);
    flushSync(() => {
      root.render(
        <>
          <style>
            {JungleKnotButtonStyle +
              ".operation-button__content span { font-size: 16px; }"}
          </style>
          <JungleKnotButton
            onClick={() => quickLogin("superadmin", "password123")}
            mainTitle="管理员登录"
          />
        </>,
      );
      maLogger.log("shadowRoot:", shadowRoot);
    });

    // 3. 渲染后再取快照，确保 byElement 位置是最新的
    const positionInfo = getElementAbsolutePosition(byElement);

    const {
      strategy = PositionStrategy.Down,
      alignment = "center",
      containment = "outside",
      offset,
    } = position;

    positionInfo.positionElement({
      targetElement: adminButtonWrapper,
      strategy,
      alignment,
      containment,
      offset,
      pinned: true,
      observeReference: true,
    });
  };

  featureRegistry.register(
    "radius.enrichQuickLogin",
    "管理员一键登录",
    async () => {
      if (!location.hash.match("#/login")) return;

      try {
        const [loginButton] = await waitForElement({
          selector: "button[data-testid='auth-login-submit-button']",
          containerSelector: "#app > div > div > div > wujie-app",
          timeout: 5_000,
        });

        enrichQuickLogin(loginButton, {
          strategy: PositionStrategy.Down,
          offset: { y: 10 },
        });
      } catch (e) {
        if (e instanceof WaitForElementError && e.reason === "timeout") {
          maLogger.warn("未找到登录按钮");
        }
      }
    },
    { restartOnRouteChange: true },
  );

  /**
   * 更新侧边栏工具列表（标识解析、同帧调用、等待就绪统一由 sidebar-tools 处理）
   */
  const updateSidebar = async (tools: Tool[]): Promise<void> => {
    try {
      const updated = await updateSidebarTools(ctx, tools);
      if (!updated) {
        maLogger.warn("侧边栏模块尚未就绪，本次工具更新已跳过");
      }
    } catch (error) {
      maLogger.error("更新侧边栏工具失败: ", error);
    }
  };

  const handleFillForm = (tableElement?: HTMLElement) => {
    const EL_TABLE_HEADER = "table.el-table__header";
    const EL_TABLE_BODY = "table.el-table__body";

    const tableEl =
      tableElement ||
      document.querySelector<HTMLElement>(".el-table__inner-wrapper");

    // maLogger.log("tableEl:", tableEl);
    if (!tableEl) {
      return () => Promise.resolve(null);
    }

    // 注意：表头/表体/行数必须在点击时实时获取，
    // 否则会捕获到 DOM 刚渲染时的快照（默认10行），
    // 后续用户新增的行不会被纳入，导致 AI 永远只生成10行数据。
    return async () => {
      try {
        // 点击时实时查询，确保拿到最新的行数与表头
        const header = tableEl.querySelector(EL_TABLE_HEADER);
        const body = tableEl.querySelector(EL_TABLE_BODY);
        if (!header || !body) {
          return;
        }

        const headerTitle = Array.from(
          header.querySelectorAll("thead > tr:last-child > th"),
        );
        const bodyRows = Array.from(body.querySelectorAll("tbody > tr"));
        // maLogger.log(
        //   "表头:",
        //   headerTitle.map((item) => item.textContent),
        // );
        // maLogger.log("表体行数:", bodyRows.length);

        addLoadingMask(tableEl, "正在翻阅资料，请稍候...");
        // 调用AI生成JSON数据
        const result = await requestAI(
          `Please generate a valid JSON string based on the table header \`${headerTitle.map((item) => item.textContent)}\` and ${bodyRows.length} rows of the table body. The JSON output structure is as follows: [{"key1": "Hello", "key2": "2026-04-21", "..."}, {...}, {...} ...], and the language is Chinese`,
          {
            systemPrompt:
              "You are a data processing assistant. Please output only valid JSON strings and do not include any other text or explanations.",
            timeoutMs: 120_000, // 超时2分钟
            role: "table_data_generator",
          },
        );

        if (!result.success) {
          throw new AxiosError(result.error);
        }

        const jsonData = JSON.parse(result.content);

        bodyRows.forEach((item) => {
          const cells = Array.from(item.querySelectorAll("td"));
          const rowData = jsonData.pop();
          if (!rowData) {
            return;
          }
          // maLogger.log("rowData:", rowData);
          cells.forEach((cell, index) => {
            const input =
              cell.querySelector("input") || cell.querySelector("textarea");
            // 只填充没有内容的单元格
            if (input && !input.value && headerTitle[index]) {
              input.value = rowData[headerTitle[index].textContent || ""] || "";
              input.dispatchEvent(new Event("input", { bubbles: true }));
              if (input.ariaHasPopup === "dialog") {
                input.dispatchEvent(new Event("change", { bubbles: true }));
                input.dispatchEvent(new Event("blur", { bubbles: true }));
              }
            }
          });
        });
      } catch (error) {
        console.error("处理表格数据失败:", error);
      } finally {
        removeLoadingMask(tableEl);
      }
    };
  };

  featureRegistry.register("radius.fill-form", "AI 填充表单", async () => {
    const inserted: HTMLElement[] = [];
    const parentSelector =
      "#app > div > div > .main-content > .main-content-wrapper > div > .data-input-content > .right-content > .right-content-body > div";

    const stop = observeElements({
      selector: [
        parentSelector,
        parentSelector +
          " > div.el-overlay.el-modal-dialog > div > div > .el-dialog__body",
        parentSelector + " > div:nth-child(4) > div > div > .el-dialog__body",
      ],
      timeout: -1, // 禁用超时 = 无限等待
      callback: (el) => {
        const buttonEl =
          el.querySelector<HTMLButtonElement>(
            ".operation-buttons-wrapper > div > button:nth-child(3)",
          ) ||
          el.querySelector<HTMLButtonElement>(
            ".sub-form-toolbar > .el-button--primary",
          );
        const tableEl = el.querySelector<HTMLElement>(
          ".el-table__inner-wrapper",
        );
        if (!buttonEl || !tableEl) return;

        const added = addElementToDom({
          el: buttonEl,
          attrs: { innerText: "填充表单" },
          eventlistener: { click: handleFillForm(tableEl) },
        })(buttonEl, "afterend") as HTMLElement;

        inserted.push(added);
      },
    });

    return () => {
      stop();
      inserted.forEach((el) => el.remove());
    };
  });

  featureRegistry.register(
    "radius.legacy-import-tab",
    "旧版数据导入",
    async () => {
      await new Promise<void>((resolve) => whenDomReady(resolve));
      await injectScriptToActivateTab({
        scriptStr: "__APP_CONFIG__.ENABLE_LEGACY_DATA_INPUT_TAB_IMPORT=true",
      });
      return async () => {
        await injectScriptToActivateTab({
          scriptStr:
            "__APP_CONFIG__.ENABLE_LEGACY_DATA_INPUT_TAB_IMPORT=undefined",
        });
      };
    },
  );

  void featureRegistry.initialize();

  return {};
};
