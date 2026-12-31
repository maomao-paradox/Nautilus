/**
 * ImageDownload.tsx - React 版图片下载工具
 * 从 Vue 版 ImageDownload.vue 迁移而来
 *
 * 功能：扫描页面图片、过滤、单独/批量下载为 ZIP
 *
 * @author Zero
 * @version v1.0.0
 * @license MIT
 */
import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { Input, Checkbox, Tooltip, Modal } from "antd";
import {
  DownloadOutlined,
  SearchOutlined,
  DeleteOutlined,
  InfoCircleOutlined,
  SettingOutlined,
  FileTextOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import { downloadAllImages, downloadSingleImage } from "@nightingale/document-api";
import { trackImageBatchDownload } from "@nightingale/services/achievements";
import type { ImageInfo } from "@shared/types/utils";
import "./image-download.scss";
import {
  buildUrlRegexGroups,
  type UrlRegexGroup,
} from "../utils/buildUrlRegex";

/** 通知消息类型 */
interface NotificationMessage {
  message: string;
  type: "success" | "info" | "warning" | "error";
}

interface ImageDownloadProps {
  /** 添加通知消息回调（对应原 emit('add-message')）*/
  onAddMessage?: (msg: NotificationMessage) => void;
}

/** 图片信息（扩展 loaded 字段用于 React 状态跟踪）*/
interface ImageItem extends ImageInfo {
  loaded: boolean;
}

interface RegexGroupSelection {
  signature: string;
  selectedIds: string[];
}

const getRegexGroupId = (group: UrlRegexGroup): string =>
  JSON.stringify([group.pattern, group.samples]);

/** 使用说明 */
const INSTRUCTIONS = [
  "点击'重新扫描图片'可刷新检测",
  "支持 Base64 图片和普通 URL 图片",
  "可以删除不需要下载的图片",
  "支持单独下载某张图片",
  "点击'下载所有图片'即可打包为 ZIP",
];

/**
 * ImageDownload - 图片资源压缩下载工具
 */
const ImageDownload: React.FC<ImageDownloadProps> = ({ onAddMessage }) => {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [includeBase64, setIncludeBase64] = useState(true);
  const [filterText, setFilterText] = useState("");
  // 反选
  const [invert, setInvert] = useState(false);
  const [regexGroupSelection, setRegexGroupSelection] =
    useState<RegexGroupSelection>({ signature: "", selectedIds: [] });
  const [previewImage, setPreviewImage] = useState<ImageItem | null>(null);

  // 确认对话框状态（替代原 SciFiConfirmDialog）
  const [dialogVisible, setDialogVisible] = useState(false);
  const [dialogTitle, setDialogTitle] = useState("");
  const [dialogMessage, setDialogContent] = useState("");
  const dialogCallbackRef = useRef<(() => void) | null>(null);

  /**
   * 自定义确认框（替代原 $msgbox + SciFiConfirmDialog）
   */
  const showConfirm = useCallback(
    (title: string, message: string, confirmCallback: () => void) => {
      setDialogTitle(title);
      setDialogContent(message);
      dialogCallbackRef.current = confirmCallback;
      setDialogVisible(true);
    },
    [],
  );

  const handleDialogConfirm = useCallback(() => {
    if (dialogCallbackRef.current) {
      dialogCallbackRef.current();
      dialogCallbackRef.current = null;
    }
    setDialogVisible(false);
  }, []);

  const handleDialogCancel = useCallback(() => {
    setDialogVisible(false);
    dialogCallbackRef.current = null;
  }, []);

  /**
   * 扫描页面图片
   */
  const onScan = useCallback(async () => {
    setScanning(true);
    setScanError(null);
    if (!chrome.tabs || !chrome.tabs.query || !chrome.tabs.sendMessage) {
      setScanError("当前环境不支持 chrome.tabs API，展示测试数据");
      setScanning(false);
      setImages([
        {
          src: "https://img.alicdn.com/imgextra/i2/O1CN01FF1t1g1Q3PDWpSm4b_!!6000000001920-55-tps-508-135.svg",
          alt: "image_1",
          isBase64: false,
          name: "image_1.jpg",
          loaded: true,
        },
        {
          src: "https://static.zhihu.com/heifetz/assets/wechat-share-logo.39ea9ecd.png",
          alt: "ZhiHu logo",
          isBase64: false,
          name: "wechat-share-logo.39ea9ecd.png",
          loaded: true,
        },
        {
          src: "https://picx.zhimg.com/v2-b567b0b6ea6373b49467eebfb9f06146_l.jpg?source=32738c0c&needBackground=1",
          alt: "纯真是非法的",
          isBase64: false,
          name: "v2-b567b0b6ea6373b49467eebfb9f06146_l.jpg",
          loaded: true,
        },
        {
          src: "https://pic3.zhimg.com/v2-83fbe009789c6147caa126a123a0e56a_1440w.jpg",
          alt: "image_4",
          isBase64: false,
          name: "v2-83fbe009789c6147caa126a123a0e56a_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://pic3.zhimg.com/v2-bf6ae3f81e65a3f97f84ad3ae54278cc_1440w.jpg",
          alt: "image_5",
          isBase64: false,
          name: "v2-bf6ae3f81e65a3f97f84ad3ae54278cc_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://pic1.zhimg.com/v2-dcb60c046b9b9a9dacc5b51601001974_1440w.jpg",
          alt: "image_6",
          isBase64: false,
          name: "v2-dcb60c046b9b9a9dacc5b51601001974_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://picx.zhimg.com/v2-0990c98ee345fdb4f917a492d9990da9_1440w.jpg",
          alt: "image_7",
          isBase64: false,
          name: "v2-0990c98ee345fdb4f917a492d9990da9_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://pic1.zhimg.com/v2-acf0d29c43fdce7efa57f6fd3a9603c6_1440w.jpg",
          alt: "image_8",
          isBase64: false,
          name: "v2-acf0d29c43fdce7efa57f6fd3a9603c6_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://picx.zhimg.com/v2-02c04cca914b382cac59fef2e8e9f6d1_1440w.jpg",
          alt: "image_9",
          isBase64: false,
          name: "v2-02c04cca914b382cac59fef2e8e9f6d1_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://pica.zhimg.com/v2-2e2ca830f65b06b5ee7d589a1d9c9df6_1440w.jpg",
          alt: "image_10",
          isBase64: false,
          name: "v2-2e2ca830f65b06b5ee7d589a1d9c9df6_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://pica.zhimg.com/v2-f3ac31859ed98ae52f2c2a16ab5344e6_b.jpg",
          alt: "动图封面",
          isBase64: false,
          name: "v2-f3ac31859ed98ae52f2c2a16ab5344e6_b.jpg",
          loaded: true,
        },
        {
          src: "https://pic1.zhimg.com/v2-553f58f12a1faefe588f9e04b248a3c6_1440w.jpg",
          alt: "image_12",
          isBase64: false,
          name: "v2-553f58f12a1faefe588f9e04b248a3c6_1440w.jpg",
          loaded: true,
        },
        {
          src: "https://pic1.zhimg.com/v2-d41c2ceaed8f51999522f903672a521f_l.jpeg",
          alt: "image_13",
          isBase64: false,
          name: "v2-d41c2ceaed8f51999522f903672a521f_l.jpeg",
          loaded: true,
        },
        {
          src: "https://picx.zhimg.com/v2-cd94237b2ec6c3e9dc1b69cfc27556d7_l.jpg?source=06d4cd63",
          alt: "小甘",
          isBase64: false,
          name: "v2-cd94237b2ec6c3e9dc1b69cfc27556d7_l.jpg",
          loaded: true,
        },
        {
          src: "https://picx.zhimg.com/v2-b567b0b6ea6373b49467eebfb9f06146_l.jpg?source=06d4cd63",
          alt: "纯真是非法的",
          isBase64: false,
          name: "v2-b567b0b6ea6373b49467eebfb9f06146_l.jpg",
          loaded: true,
        },
        {
          src: "https://picx.zhimg.com/v2-b567b0b6ea6373b49467eebfb9f06146_l.jpg?source=32738c0c&needBackground=1",
          alt: "纯真是非法的",
          isBase64: false,
          name: "v2-b567b0b6ea6373b49467eebfb9f06146_l.jpg",
          loaded: true,
        },
        {
          src: "https://picx.zhimg.com/v2-c38a462259e070d6f5b48f4ecc29a02a_250x0.jpg?source=172ae18b",
          alt: "保姆级教程 Ollama 部署 DeepSeek-R1 本地模型",
          isBase64: false,
          name: "v2-c38a462259e070d6f5b48f4ecc29a02a_250x0.jpg",
          loaded: true,
        },
        {
          src: "https://pic1.zhimg.com/v2-02218746765754d09fe7be7db5ea9dba_250x0.jpg?source=172ae18b",
          alt: "Ollama + Llama 3 实战：在本地跑通大模型应用，这可能是最保姆级的教程",
          isBase64: false,
          name: "v2-02218746765754d09fe7be7db5ea9dba_250x0.jpg",
          loaded: true,
        },
        {
          src: "https://static.zhihu.com/heifetz/assets/liukanshan-peek.a71ecf3e.png",
          alt: "image_19",
          isBase64: false,
          name: "liukanshan-peek.a71ecf3e.png",
          loaded: true,
        },
      ]);
      setScanned(true);
      onAddMessage?.({
        message: "当前环境不支持 chrome.tabs API，无法扫描图片",
        type: "error",
      });
      return;
    }

    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (tab?.id === undefined) {
        throw new Error("无法获取当前活动标签页");
      }
      const tabId = tab.id;

      const response = await new Promise<{
        success?: boolean;
        error?: string;
        images?: ImageInfo[];
      }>((resolve, reject) => {
        chrome.tabs.sendMessage(
          tabId,
          { type: "SCAN_PAGE_IMAGES", target: "content" },
          (result) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
              return;
            }
            resolve(result);
          },
        );
      });

      if (!response?.success || !Array.isArray(response.images)) {
        throw new Error(response?.error || "页面扫描未能完成");
      }

      const scannedImages = response.images;
      setImages((previous) => {
        const loadedSources = new Set(
          previous.filter((img) => img.loaded).map((img) => img.src),
        );
        return scannedImages.map((img) => ({
          ...img,
          loaded: loadedSources.has(img.src),
        }));
      });
      setScanned(true);
      onAddMessage?.({
        message:
          response.images.length > 0
            ? `找到 ${response.images.length} 张图片`
            : "未找到图片",
        type: response.images.length > 0 ? "success" : "info",
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "无法扫描当前网页";
      maLogger.error("扫描页面图片失败:", error);
      setScanError(`无法读取当前网页图片：${message}`);
      setImages([]);
      setScanned(true);
      onAddMessage?.({ message: `扫描失败: ${message}`, type: "error" });
    } finally {
      setScanning(false);
    }
  }, [onAddMessage]);

  /**
   * 单独下载图片
   */
  const downloadSingle = useCallback(
    async (img: ImageItem) => {
      try {
        await downloadSingleImage(img.src, img.name);
        onAddMessage?.({ message: "图片下载完成！", type: "success" });
      } catch (error: any) {
        onAddMessage?.({
          message: "下载失败: " + error.message,
          type: "error",
        });
        maLogger.error("下载错误:", error);
      }
    },
    [onAddMessage],
  );

  /**
   * 删除单张图片（带确认）
   */
  const removeImage = useCallback(
    (image: ImageItem) => {
      showConfirm("确定删除", "确定要删除这张图片吗？", () => {
        setImages((prev) => prev.filter((item) => item !== image));
        onAddMessage?.({ message: "图片已删除", type: "success" });
      });
    },
    [showConfirm, onAddMessage],
  );

  /**
   * 清空所有图片（带确认）
   */
  const removeAllImages = useCallback(() => {
    if (!images.length) return;
    showConfirm("确定删除", "确定要清空所有图片吗？", () => {
      setImages([]);
      onAddMessage?.({ message: "已清空所有图片", type: "success" });
    });
  }, [images.length, showConfirm, onAddMessage]);

  /**
   * 图片加载完成回调
   */
  const handleImageLoad = useCallback((src: string) => {
    setImages((prev) =>
      prev.map((img) => (img.src === src ? { ...img, loaded: true } : img)),
    );
  }, []);

  /**
   * 截断长 URL 显示
   */
  const truncateUrl = useCallback(
    (url: string, maxLength: number = 30): string => {
      if (url.length <= maxLength) return url;
      return url.substring(0, maxLength) + "...";
    },
    [],
  );

  // 先按基础条件过滤，再从结果生成 URL 聚类。
  const filteredImages = useMemo(() => {
    let result = images;
    if (!includeBase64) {
      result = result.filter((img) => !img.isBase64);
    }
    if (filterText) {
      const keyword = filterText.toLowerCase();
      result = result.filter((img) => {
        const matches =
          img.src.toLowerCase().includes(keyword) ||
          (img.alt && img.alt.toLowerCase().includes(keyword));
        return invert ? !matches : matches;
      });
    }
    return result;
  }, [images, includeBase64, filterText, invert]);

  const regexGroup = useMemo(
    () => buildUrlRegexGroups(filteredImages.map((img) => img.src)),
    [filteredImages],
  );
  const regexGroupIds = useMemo(
    () => regexGroup.map(getRegexGroupId),
    [regexGroup],
  );
  const regexGroupSignature = JSON.stringify(regexGroupIds);
  const selectedRegexGroupIds = useMemo(
    () =>
      new Set(
        regexGroupSelection.signature === regexGroupSignature
          ? regexGroupSelection.selectedIds
          : regexGroupIds,
      ),
    [regexGroupIds, regexGroupSelection, regexGroupSignature],
  );
  const selectedImageUrls = useMemo(
    () =>
      new Set(
        regexGroup.flatMap((group, index) =>
          selectedRegexGroupIds.has(regexGroupIds[index]) ? group.samples : [],
        ),
      ),
    [regexGroup, regexGroupIds, selectedRegexGroupIds],
  );
  const selectedImages = useMemo(
    () => filteredImages.filter((img) => selectedImageUrls.has(img.src)),
    [filteredImages, selectedImageUrls],
  );

  /**
   * 打包下载所有图片
   */
  const onDownload = useCallback(async () => {
    if (!selectedImages.length) {
      onAddMessage?.({ message: "没有选中可下载的图片！", type: "warning" });
      return;
    }

    setRunning(true);
    setProgress(0);

    try {
      await downloadAllImages(selectedImages, {
        onProgress: (p: number) => setProgress(p),
        fileName: "page_images.zip",
      });
      trackImageBatchDownload(selectedImages.length);
      onAddMessage?.({ message: "图片打包下载完成！", type: "success" });
    } catch (e: any) {
      maLogger.error(e);
      onAddMessage?.({
        message: "打包失败: " + e.message,
        type: "error",
      });
    } finally {
      setRunning(false);
    }
  }, [selectedImages, onAddMessage]);

  // 挂载时自动扫描（原 onMounted(onScan)）
  useEffect(() => {
    onScan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="image-zip-downloader scifi-container">
      <div className="content">
        {/* 控制面板 */}
        <div className="control-panel scifi-panel">
          <h2 className="panel-title scifi-panel-title">
            <SettingOutlined className="scifi-icon" />
            控制面板
          </h2>

          <div className="control-buttons">
            <button
              className="download-btn scifi-btn scifi-btn-primary"
              disabled={running || !selectedImages.length}
              onClick={onDownload}
            >
              <DownloadOutlined className="scifi-icon" />
              {running ? "打包中…" : `下载 (${selectedImages.length})`}
            </button>
            <button
              disabled={running || scanning}
              className="scifi-btn scifi-btn-secondary"
              onClick={onScan}
            >
              <SearchOutlined className="scifi-icon" />
              {scanning ? "扫描中…" : "重新扫描"}
            </button>
            {images.length > 0 && (
              <button
                className="delete-all-btn scifi-btn scifi-btn-danger"
                disabled={running}
                onClick={removeAllImages}
              >
                <DeleteOutlined className="scifi-icon" />
                清空列表
              </button>
            )}
          </div>

          <div className="filters">
            <Checkbox
              style={{ color: "white" }}
              checked={includeBase64}
              onChange={(e) => setIncludeBase64(e.target.checked)}
            >
              包含 Base64 图片
            </Checkbox>
            <Checkbox
              style={{ color: "white" }}
              checked={invert}
              onChange={(e) => setInvert(e.target.checked)}
            >
              反选
            </Checkbox>
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="过滤图片URL"
              allowClear
              style={{ width: "100%" }}
              prefix={<SearchOutlined className="scifi-icon-small" />}
            />
          </div>
          <div className="regex-groups">
            <h4>
              URL 聚类正则 ({selectedRegexGroupIds.size}/{regexGroup.length})
            </h4>
            <ul>
              {regexGroup.map((group, index) => {
                const groupId = regexGroupIds[index];
                const checked = selectedRegexGroupIds.has(groupId);
                return (
                  <li key={groupId}>
                    <Checkbox
                      checked={checked}
                      onChange={(event) => {
                        setRegexGroupSelection((current) => {
                          const selectedIds =
                            current.signature === regexGroupSignature
                              ? current.selectedIds
                              : regexGroupIds;
                          const nextSelectedIds = new Set(selectedIds);
                          if (event.target.checked) {
                            nextSelectedIds.add(groupId);
                          } else {
                            nextSelectedIds.delete(groupId);
                          }
                          return {
                            signature: regexGroupSignature,
                            selectedIds: [...nextSelectedIds],
                          };
                        });
                      }}
                    >
                      <code>{group.pattern}</code>
                      <span className="regex-sample-count">
                        {group.samples.length} 张
                      </span>
                    </Checkbox>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="status scifi-status">
            <h3 className="scifi-status-title">
              <InfoCircleOutlined className="scifi-icon" />
              扫描结果
            </h3>
            <p>
              共找到 {images.length} 张图片 (筛选后 {filteredImages.length} 张，
              待下载 {selectedImages.length} 张)
            </p>
            {scanError && <p role="alert">{scanError}</p>}
          </div>

          {running && (
            <div className="progress-container scifi-progress-container">
              <div className="progress-bg">
                <div
                  className="progress-bar scifi-progress-bar"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="progress-text scifi-progress-text">
                {Math.round(progress)}%
              </span>
            </div>
          )}
        </div>

        {/* 图片预览 */}
        <div className=" scifi-gallery">
          <div className="image-gallery">
            {filteredImages.map((img, idx) => {
              const isSelected = selectedImageUrls.has(img.src);
              return (
                <div
                  key={img.src + idx}
                  className={`image-card scifi-card ${isSelected ? "" : "is-excluded"}`}
                  aria-disabled={!isSelected}
                >
                  <div className="scifi-card-bg"></div>
                  <div className="image-wrapper">
                    <button
                      type="button"
                      className="image-preview-trigger"
                      aria-label={`查看大图：${img.alt || img.name}`}
                      onClick={() => setPreviewImage(img)}
                    >
                      <img
                        src={img.src}
                        alt={img.alt || img.name || `图片 ${idx + 1}`}
                        onLoad={() => handleImageLoad(img.src)}
                        onError={() => handleImageLoad(img.src)}
                      />
                    </button>
                    <div className="image-overlay scifi-overlay">
                      <button
                        className="delete-btn scifi-icon-btn scifi-icon-btn-danger"
                        title="删除图片"
                        onClick={() => removeImage(img)}
                      >
                        <DeleteOutlined className="scifi-icon-small" />
                      </button>
                      <button
                        className="download-single-btn scifi-icon-btn scifi-icon-btn-primary"
                        title={
                          isSelected ? "单独下载" : "该图片已从下载中排除"
                        }
                        disabled={!isSelected}
                        onClick={() => downloadSingle(img)}
                      >
                        <DownloadOutlined className="scifi-icon-small" />
                      </button>
                    </div>
                    {!img.loaded && (
                      <div className="image-loading scifi-loading">
                        <LoadingOutlined className="scifi-icon-large scifi-loading-spin" />
                      </div>
                    )}
                  </div>
                  <div className="image-info">
                    <span
                      className={`image-type ${img.isBase64 ? "base64" : ""}`}
                    >
                      {img.isBase64 ? "Base64" : "URL"}
                    </span>
                    <Tooltip title={img.src} placement="top">
                      <span className="image-url">{truncateUrl(img.src)}</span>
                    </Tooltip>
                  </div>
                </div>
              );
            })}
          </div>

          {!filteredImages.length && scanned && (
            <div className="empty-gallery scifi-empty">
              <div className="scifi-empty-content">
                <FileTextOutlined className="scifi-icon-large" />
                <p className="scifi-empty-text">没有找到图片或过滤后无结果</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 确认对话框（替代 SciFiConfirmDialog）*/}
      <Modal
        open={dialogVisible}
        title={dialogTitle}
        okText="确定"
        cancelText="取消"
        onOk={handleDialogConfirm}
        onCancel={handleDialogCancel}
      >
        <p>{dialogMessage}</p>
      </Modal>
      <Modal
        open={previewImage !== null}
        title={previewImage?.name || "图片预览"}
        footer={null}
        width="90vw"
        className="image-preview-modal"
        onCancel={() => setPreviewImage(null)}
      >
        {previewImage && (
          <img
            className="full-image-preview"
            src={previewImage.src}
            alt={previewImage.alt || previewImage.name}
          />
        )}
      </Modal>
    </div>
  );
};

ImageDownload.displayName = "ImageDownload";

export default ImageDownload;
