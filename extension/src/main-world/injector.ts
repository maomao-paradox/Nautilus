/**
 * @author 她说喜欢窗外有树的房子
 * @version v1.0.0
 * @license MIT
 * @description 执行内联脚本
 */

export const _INJECTED_SCRIPT_KEY = "--script-content--";

(() => {
  "use strict";
  const scriptStr = sessionStorage.getItem(_INJECTED_SCRIPT_KEY);
  sessionStorage.removeItem(_INJECTED_SCRIPT_KEY);
  if (!scriptStr) {
    return;
  }

  const script = document.createElement("script");
  Object.assign(script, {
    innerHTML: scriptStr,
    async: true,
    defer: true,
    crossOrigin: "anonymous",
  });

  script.onload = () => script.remove();
  document.body.appendChild(script);
})();
