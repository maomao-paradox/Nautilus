import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle, useRef, useState } from "react";
import { toast } from "@/document-api";
import type { Comment } from "@/services/commentStorage";
import type { ReplaceOptions } from "./ReplaceModal";

const TranslationPanel = lazy(() => import("./TranslationPanel"));
const ReplaceModal = lazy(() => import("./ReplaceModal"));
const CommentModal = lazy(() => import("./CommentModal"));
const CommentDisplay = lazy(() => import("./CommentDisplay"));
// AI 圆点是模块启用即需存在的常驻能力，静态导入避免懒加载时序导致挂载延迟
import TextareaAIControls from "./TextareaAIControls";
const getCommentStorage = async () => (await import("@/services/commentStorage")).CommentStorage;

export type RangeInfo = Required<NonNullable<Comment["rangeInfo"]>>;
export type TranslationStatus = "loading" | "success" | "error";
export interface TranslationPosition {
  left: number;
  top: number;
}

interface Translation {
  messageId: string;
  sourceText: string;
  content: string;
  status: TranslationStatus;
  position: TranslationPosition;
  shakeKey: number;
}

export interface TextPanelActions {
  showTranslation(panel: Omit<Translation, "shakeKey">): void;
  updateTranslation(messageId: string, content: string, status: TranslationStatus): void;
  shakeTranslation(sourceText: string): boolean;
  showComment(text: string, rangeInfo: RangeInfo): void;
  showReplace(text: string): void;
}

/** TextSection（文本面板宿主）Props */
export interface TextSectionProps {
  /** 是否挂载 textarea AI 圆点与提示词弹窗 */
  textareaAI?: boolean;
  /** AI 提示词弹窗的 portal 目标（Shadow DOM 或容器） */
  root?: ShadowRoot | HTMLElement | null;
}

function findCommentRange(comment: Comment): Range | null {
  const { rangeInfo } = comment;
  if (rangeInfo?.startContainerXPath && rangeInfo.endContainerXPath) {
    try {
      const query = (xpath: string) => document.evaluate(
        xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null,
      ).singleNodeValue;
      const start = query(rangeInfo.startContainerXPath);
      const end = query(rangeInfo.endContainerXPath);
      if (start && end) {
        const range = document.createRange();
        range.setStart(start, rangeInfo.startOffset ?? 0);
        range.setEnd(end, rangeInfo.endOffset ?? 0);
        if (range.toString().trim() === comment.text.trim()) return range;
      }
    } catch (error) {
      maLogger.warn("使用 XPath 定位失败，回退到文本匹配:", error);
    }
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest("script, style, noscript, iframe, .comment-highlight-marker")
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.textContent?.indexOf(comment.text) ?? -1;
    if (index !== -1) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + comment.text.length);
      return range;
    }
  }
  return null;
}

interface CommentDraft {
  text: string;
  id?: string;
  content?: string;
  rangeInfo?: RangeInfo;
}

/** 常驻面板宿主；不读取选区，也不渲染独立工具栏。 */
const TextSection = forwardRef<TextPanelActions, TextSectionProps>(
  function TextPanels({ textareaAI = true, root = null }, ref) {
  const [translations, setTranslations] = useState<Translation[]>([]);
  const translationSources = useRef(new Map<string, string>());
  const [replaceText, setReplaceText] = useState("");
  const [draft, setDraft] = useState<CommentDraft | null>(null);
  const [display, setDisplay] = useState<{ comment: Comment; position: { x: number; y: number } } | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentRevision, setCommentRevision] = useState(0);
  const mounted = useRef(false);

  useImperativeHandle(ref, () => ({
    showTranslation: (panel) => {
      translationSources.current.set(panel.sourceText, panel.messageId);
      setTranslations((previous) => [...previous, { ...panel, shakeKey: 0 }]);
    },
    updateTranslation: (messageId, content, status) => setTranslations((previous) =>
      previous.map((panel) => panel.messageId === messageId ? { ...panel, content, status } : panel),
    ),
    shakeTranslation: (sourceText) => {
      const messageId = translationSources.current.get(sourceText);
      if (!messageId) return false;
      setTranslations((previous) => {
        const panel = previous.find((item) => item.messageId === messageId);
        return panel ? [...previous.filter((item) => item !== panel), { ...panel, shakeKey: panel.shakeKey + 1 }] : previous;
      });
      return true;
    },
    showComment: (text, rangeInfo) => setDraft({ text, rangeInfo }),
    showReplace: setReplaceText,
  }), []);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let loadRevision = 0;
    const load = async () => {
      const revision = ++loadRevision;
      try {
        const storage = await getCommentStorage();
        const pageComments = await storage.getCommentsForCurrentPage();
        if (revision === loadRevision) setComments(pageComments);
      } catch (error) {
        maLogger.error("加载留言失败:", error);
      }
    };
    const onHashChange = () => {
      setComments([]);
      setDisplay(null);
      void load();
    };
    void load();
    window.addEventListener("hashchange", onHashChange);
    return () => {
      ++loadRevision;
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [commentRevision]);

  useEffect(() => {
    const markers: HTMLElement[] = [];
    // 先解析所有 Range，避免插入前一个标记时使后面的 XPath 失效。
    const ranges = comments.filter((comment) => comment.text).map((comment) => ({
      comment, range: findCommentRange(comment),
    }));
    for (const { comment, range } of ranges) {
      if (!range || range.collapsed) continue;
      const span = document.createElement("span");
      span.className = "comment-highlight-marker";
      span.dataset.commentId = comment.id;
      span.style.cssText = `
        text-decoration: underline;
        text-decoration-color: #0d9488;
        text-decoration-thickness: 2px;
        text-underline-offset: 4px;
        cursor: pointer;
        color: inherit;
        background: rgba(13, 148, 136, 0.12);
        border-radius: 2px;
        transition: all 0.2s ease;
        position: relative;
        z-index: 1;
      `;
      span.addEventListener("click", (event) => {
        event.stopPropagation();
        event.preventDefault();
        const rect = span.getBoundingClientRect();
        setDisplay({ comment, position: {
          x: Math.min(rect.left + rect.width / 2 - 170, window.innerWidth - 360),
          y: rect.bottom + 10,
        } });
      });
      try {
        range.surroundContents(span);
        markers.push(span);
      } catch (error) {
        maLogger.warn("无法高亮文本:", error);
      }
    }
    return () => {
      for (const marker of markers) {
        marker.replaceWith(...Array.from(marker.childNodes));
      }
    };
  }, [comments]);

  const handleReplace = async (replacement: string, options: ReplaceOptions) => {
    try {
      const searchText = replaceText.trim();
      if (!searchText || !replacement.trim()) return;
      let pattern = searchText.replace(/[.*+?^=!:${}()|[\]\/\\]/g, "\\$&");
      if (options.wholeWord) pattern = `\\b${pattern}\\b`;
      const find = new RegExp(pattern, options.caseSensitive ? "g" : "gi");
      const { default: findAndReplaceDOMText } = await import("../text-utils/findAndReplaceDOMText");
      if (!mounted.current) return;
      const instance = findAndReplaceDOMText(document.body, { find, replace: replacement, preset: "prose" });
      if (instance.matches.length > 0) toast.success(`成功替换 ${instance.matches.length} 处文本！`);
    } catch (error) {
      maLogger.error("替换失败:", error);
    } finally {
      if (mounted.current) setReplaceText("");
    }
  };

  const saveComment = async (data: { text: string; comment: string; commentId?: string }) => {
    const url = window.location.href;
    const hash = window.location.hash || "#";
    try {
      const storage = await getCommentStorage();
      if (!mounted.current) return;
      if (data.commentId) {
        await storage.updateComment(data.commentId, { comment: data.comment });
      } else {
        await storage.saveComment({ text: data.text, comment: data.comment, url, hash, rangeInfo: draft?.rangeInfo });
      }
      if (!mounted.current) return;
      setDraft(null);
      setCommentRevision((revision) => revision + 1);
      toast.success("留言保存成功！");
    } catch (error) {
      maLogger.error("保存留言失败:", error);
    }
  };

  const deleteComment = async (id: string) => {
    try {
      const storage = await getCommentStorage();
      if (!mounted.current) return;
      await storage.deleteComment(id);
      if (!mounted.current) return;
      setDraft(null);
      setCommentRevision((revision) => revision + 1);
      toast.success("留言删除成功！");
    } catch (error) {
      maLogger.error("删除留言失败:", error);
    }
  };

  return (
    <Suspense fallback={null}>
      {textareaAI && root ? <TextareaAIControls root={root} /> : null}
      {translations.map((panel) => (
        <TranslationPanel
          key={panel.messageId}
          visible
          content={panel.content}
          status={panel.status}
          position={panel.position}
          shakeKey={panel.shakeKey}
          onClose={() => {
            translationSources.current.delete(panel.sourceText);
            setTranslations((previous) => previous.filter((item) => item.messageId !== panel.messageId));
          }}
        />
      ))}
      {replaceText && <ReplaceModal visible searchText={replaceText} onClose={() => setReplaceText("")} onReplace={handleReplace} />}
      {draft && <CommentModal
        visible
        selectedText={draft.text}
        commentId={draft.id}
        existingComment={draft.content}
        onClose={() => setDraft(null)}
        onSave={saveComment}
        onDelete={deleteComment}
      />}
      {display && <CommentDisplay
        visible
        comment={display.comment}
        position={display.position}
        onClose={() => setDisplay(null)}
        onEdit={() => {
          setDraft({ text: display.comment.text, id: display.comment.id, content: display.comment.comment });
          setDisplay(null);
        }}
      />}
    </Suspense>
  );
  },
);

export default TextSection;
