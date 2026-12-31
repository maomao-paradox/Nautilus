// 执行内联脚本
import { injectScriptKey } from "@nightingale/config/const";

(() => {
  "use strict";
  const scriptStr = sessionStorage.getItem(injectScriptKey);
  if ((sessionStorage.removeItem(injectScriptKey), !scriptStr)) {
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
