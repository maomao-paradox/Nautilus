import { getShadowContext, toast } from "@/document-api";
import { ToastType } from "@/components/toast/main";

export const initializeShadowMessage = (ctx: AppContext): ShadowRoot | null => {
  const { shadowRoot } = getShadowContext();

  if (shadowRoot) {
    const mountPoint = document.createElement("div");
    mountPoint.id = "app__message";
    shadowRoot.appendChild(mountPoint);

    Object.defineProperty(ctx, "message", {
      value: {},
      writable: true,
      enumerable: false,
      configurable: false,
    });

    const messageTypes = {
      Success: "success",
      Error: "error",
      Warn: "warn",
      Info: "info",
    };

    Object.values(messageTypes).forEach((type) => {
      Object.defineProperty(ctx.message, type, {
        value: (message: string, options: any = {}) => {
          toast.show({
            type: type as ToastType,
            message,
            options: {
              ...options,
              appendTo: mountPoint,
            },
          });
        },
        writable: false,
        enumerable: false,
        configurable: false,
      });
    });
  }

  Object.defineProperty(ctx, "__SHADOW_DOM", {
    value: shadowRoot,
    writable: false,
    enumerable: false,
    configurable: false,
  });

  return shadowRoot;
};
