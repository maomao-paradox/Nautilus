type MouseEventName =
    | 'mousedown'
    | 'mouseup'
    | 'mousemove'
    | 'click'
    | 'dblclick'
    | 'contextmenu'
    | 'mouseover'
    | 'mouseout'
    | 'mouseenter'
    | 'mouseleave';

type KeyboardEventName = 'keydown' | 'keyup' | 'keypress';

const mouseEvents: MouseEventName[] = [
  'mousedown',
  'mouseup',
  'mousemove',
  'click',
  'dblclick',
  'contextmenu',
  'mouseover',
  'mouseout',
  'mouseenter',
  'mouseleave'
];

const keyboardEvents: KeyboardEventName[] = ['keydown', 'keyup', 'keypress'];

const getFrameElement = (ctx: Window): HTMLIFrameElement | null => {
  try {
    return ctx.frameElement as HTMLIFrameElement | null;
  } catch {
    return null;
  }
};

const postToParent = (ctx: Window, payload: Record<string, unknown>): void => {
  ctx.top?.postMessage(payload, '*');
};

const installMouseBridge = (ctx: Window): void => {
  mouseEvents.forEach((eventType) => {
    document.addEventListener(eventType, (event: MouseEvent) => {
      const frameElement = getFrameElement(ctx);
      if (!frameElement?.getBoundingClientRect) {
        return;
      }

      const rect = frameElement.getBoundingClientRect();
      postToParent(ctx, {
        type: 'iframe:event',
        eventType,
        clientX: event.clientX + rect.left,
        clientY: event.clientY + rect.top,
        screenX: event.screenX,
        screenY: event.screenY,
        pageX: event.pageX + rect.left,
        pageY: event.pageY + rect.top,
        button: event.button,
        buttons: event.buttons,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        metaKey: event.metaKey
      });
    });
  });
};

const installKeyboardBridge = (ctx: Window): void => {
  keyboardEvents.forEach((eventType) => {
    document.addEventListener(eventType, (event: KeyboardEvent) => {
      postToParent(ctx, {
        type: 'iframe:event',
        eventType,
        key: event.key,
        code: event.code,
        keyCode: event.keyCode,
        charCode: event.charCode,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        repeat: event.repeat,
        isComposing: event.isComposing
      });
    });
  });
};

export const installIframeEventBridge = (ctx: Window = window): void => {
  if (ctx.self === ctx.top) {
    return;
  }

  installMouseBridge(ctx);
  installKeyboardBridge(ctx);
};

export const installTopFrameEventBridge = (ctx: AppContext): void => {
  if (ctx.self !== ctx.top) {
    return;
  }

  document.addEventListener('pointermove', (event) => {
    const target = event.target as HTMLElement | null;
    if (target?.tagName !== 'IFRAME') {
      return;
    }

    // maLogger.info('通过Pointer Events捕获到iframe上的鼠标移动事件');
    ctx.dispatchEvent(new MouseEvent('mousemove', {
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
      // pageX: event.pageX,
      // pageY: event.pageY,
      bubbles: true,
      cancelable: true,
      view: ctx,
      composed: true
    }));
  });

  ctx.addEventListener('message', (event) => {
    if (event.data.type === 'iframe:event') {
      const eventType = event.data.eventType;

      if (mouseEvents.includes(eventType)) {
        ctx.dispatchEvent(new MouseEvent(eventType, {
          clientX: event.data.clientX,
          clientY: event.data.clientY,
          screenX: event.data.screenX,
          screenY: event.data.screenY,
          // pageX: event.data.pageX,
          // pageY: event.data.pageY,
          button: event.data.button,
          buttons: event.data.buttons,
          ctrlKey: event.data.ctrlKey,
          shiftKey: event.data.shiftKey,
          altKey: event.data.altKey,
          metaKey: event.data.metaKey,
          bubbles: true,
          cancelable: true,
          view: ctx,
          composed: true
        }));
        return;
      }

      if (keyboardEvents.includes(eventType)) {
        ctx.dispatchEvent(new KeyboardEvent(eventType, {
          key: event.data.key,
          code: event.data.code,
          keyCode: event.data.keyCode,
          charCode: event.data.charCode,
          ctrlKey: event.data.ctrlKey,
          shiftKey: event.data.shiftKey,
          altKey: event.data.altKey,
          metaKey: event.data.metaKey,
          repeat: event.data.repeat,
          isComposing: event.data.isComposing,
          bubbles: true,
          cancelable: true,
          view: ctx,
          composed: true
        }));
        return;
      }

      return;
    }

    if (event.data.target !== 'content') {
      return;
    }
  });
};
