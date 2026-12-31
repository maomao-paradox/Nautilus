import shadowThemeStyle from "@nightingale/assets/styles/shadow-theme.scss?inline";
import { widgetElementName, widgetElementId } from "@nightingale/config/const";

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

      this.shadowRoot.innerHTML = `
      <!-- “Hark, hark! there she is” said the girl, -->
      <!-- “and there she sits” she added, -->
      <!-- pointing to a little gray bird who was perched on a bough. -->
      <style>${shadowThemeStyle}</style>`;
    }
  }

  // 注册 Web Component

  customElements.get(widgetElementName) ||
    customElements.define(widgetElementName, NightingaleElement);

  document.querySelector(widgetElementName + "#" + widgetElementId) ||
    document.body.prepend(document.createElement(widgetElementName));
})();
