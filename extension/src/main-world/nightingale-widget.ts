import shadowThemeCss from "@/assets/styles/shadow-theme.scss?inline";
import { widgetElementName, widgetElementId } from "@/config/const";

(() => {
  class NightingaleElement extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
    }

    connectedCallback() {
      this.setAttribute("id", widgetElementId);
      this.render();
    }

    render() {
      if (!this.shadowRoot) {
        return;
      }

      this.shadowRoot.innerHTML = "<style>" + shadowThemeCss + "</style>";
    }
  }

  // 注册 Web Component

  customElements.get(widgetElementName) ||
    customElements.define(widgetElementName, NightingaleElement);

  document.querySelector(widgetElementName + "#" + widgetElementId) ||
    document.body.prepend(document.createElement(widgetElementName));
})();
