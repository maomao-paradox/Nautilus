export function getSelectionSnapshot(
  event: MouseEvent,
  extensionRoot?: ShadowRoot | null,
) {
  if (extensionRoot && event.composedPath().includes(extensionRoot.host)) return;

  let doc = document;
  let offsetX = 0;
  let offsetY = 0;
  // 同源 iframe 的鼠标事件由现有桥转发，在这里直接读焦点文档，避免缓存已清空的选区。
  if (event.target === window) {
    while (doc.activeElement?.tagName === "IFRAME") {
      const frame = doc.activeElement as HTMLIFrameElement;
      if (!frame.contentDocument) return;
      const bounds = frame.getBoundingClientRect();
      offsetX += bounds.left + frame.clientLeft;
      offsetY += bounds.top + frame.clientTop;
      doc = frame.contentDocument;
    }
  }

  const toPageRect = (rect: DOMRectReadOnly | undefined) =>
    rect &&
    new DOMRectReadOnly(rect.x + offsetX, rect.y + offsetY, rect.width, rect.height);

  const active = doc.activeElement;
  if (
    active?.tagName === "TEXTAREA" ||
    (active?.tagName === "INPUT" &&
      /^(text|search|url|tel)$/.test((active as HTMLInputElement).type))
  ) {
    const field = active as HTMLInputElement | HTMLTextAreaElement;
    const text = field.value
      .slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)
      .trim();
    return text
      ? { text, range: null, rect: toPageRect(field.getBoundingClientRect()) }
      : undefined;
  }
  if (active?.tagName === "INPUT") return;

  const selection = doc.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return;
  const original = selection.getRangeAt(0);
  if (
    extensionRoot &&
    (selection.anchorNode?.getRootNode() === extensionRoot ||
      active === extensionRoot.host)
  ) {
    return;
  }
  const text = selection.toString().trim();
  if (!text) return;

  return {
    text,
    range: doc === document ? original.cloneRange() : null,
    rect: toPageRect(original.getBoundingClientRect?.()),
  };
}
