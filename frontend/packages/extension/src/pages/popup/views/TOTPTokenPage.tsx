/**
 * @author Zero
 * @version v2.0.0
 * @license MIT
 * @file src/pages/popup/views/TOTPTokenPage.tsx
 * @description React 版动态令牌页面 - 查看后端生成的动态验证码
 */
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import jsQR from "jsqr";
import TableContainer from "../layout/TableContainer";
import {
  createTOTPAccount,
  deleteTOTPAccount,
  getTOTPCode,
  listTOTPAccounts,
  type TOTPAccount,
  type TOTPCode,
} from "@nightingale/services/api/totp-api";
import "./totp-token-page.scss";
import { AppstoreAddOutlined, ReloadOutlined } from "@ant-design/icons";
import { cx } from "@shared/utils";

/**
 * 表单数据类型
 */
interface TOTPForm {
  issuer: string;
  accountName: string;
  secret: string;
  otpauthUrl: string;
}

/**
 * Token 卡片 Props 类型
 */
interface TokenCardProps {
  account: TOTPAccount;
  code: TOTPCode | undefined;
  remaining: number;
  progressPercent: number;
  onCopy: () => void;
  onDelete: () => void;
}

/**
 * Token 卡片组件（使用 React.memo 优化）
 */
const TokenCard: React.FC<TokenCardProps> = React.memo(
  ({ account, code, remaining, progressPercent, onCopy, onDelete }) => {
    const displayIssuer = account.issuer || "未命名";
    const remainingText = remaining > 0 ? `${remaining}s` : "刷新中";

    return (
      <article className="token-card">
        <div className="token-card__main">
          <div className="token-meta">
            <strong>{displayIssuer}</strong>
            <span>{account.accountName}</span>
          </div>
          <div className={cx("token-code", !code?.code && "token-code--empty")}>
            {code?.code || "------"}
          </div>
        </div>

        <div className="token-card__bottom">
          <div className="timer">
            <span className="timer-track">
              <span
                className="timer-fill"
                style={{ width: `${progressPercent}%` }}
              ></span>
            </span>
            <span>{remainingText}</span>
          </div>
          <div className="token-actions">
            <button
              className="text-btn"
              type="button"
              disabled={!code?.code}
              onClick={onCopy}
            >
              复制
            </button>
            <button
              className="text-btn text-btn--danger"
              type="button"
              onClick={onDelete}
            >
              删除
            </button>
          </div>
        </div>
      </article>
    );
  },
);

TokenCard.displayName = "TokenCard";

/**
 * TOTP 动态令牌页面组件
 */
export const TOTPTokenPage: React.FC = () => {
  const [accounts, setAccounts] = useState<TOTPAccount[]>([]);
  const [codes, setCodes] = useState<Record<string, TOTPCode>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScanningQR, setIsScanningQR] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [nowMs, setNowMs] = useState(Date.now());
  const qrInputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const [form, setForm] = useState<TOTPForm>({
    issuer: "",
    accountName: "",
    secret: "",
    otpauthUrl: "",
  });

  // 用 state 而非 ref：ref 变更不会触发渲染，只能等 1s 计时器刷新时才显示表单。
  const [showAddForm, setShowAddForm] = useState(false);

  // const [messageApi, messageContextHolder] = message.useMessage();

  /** 提交按钮是否禁用 */
  const isSubmitDisabled = useMemo(() => {
    return (
      isSubmitting || (!form.otpauthUrl && (!form.accountName || !form.secret))
    );
  }, [isSubmitting, form]);

  /** 清空状态消息 */
  const clearStatus = useCallback(() => {
    setErrorMessage("");
    setSuccessMessage("");
  }, []);

  /** 重置表单 */
  const resetForm = useCallback(() => {
    setForm({
      issuer: "",
      accountName: "",
      secret: "",
      otpauthUrl: "",
    });
  }, []);

  /** 打开二维码选择器 */
  const openQRPicker = useCallback(() => {
    qrInputRef.current?.click();
  }, []);

  /** 从图片解码二维码 */
  const decodeQRCodeFromImage = useCallback(
    async (file: File): Promise<string> => {
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) {
          throw new Error("无法读取二维码图片");
        }

        context.drawImage(bitmap, 0, 0);
        const imageData = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        const result = jsQR(imageData.data, imageData.width, imageData.height);
        const content = result?.data?.trim();
        if (!content) {
          throw new Error("未识别到二维码内容");
        }
        return content;
      } finally {
        bitmap.close();
      }
    },
    [],
  );

  /** 处理二维码上传 */
  const handleQRUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
      const file = event.target.files?.[0];
      if (!file) return;

      clearStatus();
      setIsScanningQR(true);
      try {
        const content = await decodeQRCodeFromImage(file);
        if (!content.startsWith("otpauth://totp/")) {
          throw new Error("二维码不是 TOTP 令牌链接");
        }
        setForm((prev) => ({ ...prev, otpauthUrl: content }));
        setSuccessMessage("二维码已解析");
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : "二维码解析失败",
        );
      } finally {
        setIsScanningQR(false);
      }
    },
    [decodeQRCodeFromImage, clearStatus],
  );

  /** 刷新单个账户的验证码 */
  const refreshCode = useCallback(async (accountId: string): Promise<void> => {
    try {
      const code = await getTOTPCode(accountId);
      setCodes((prev) => ({ ...prev, [accountId]: code }));
    } catch (error) {
      maLogger.warn("刷新验证码失败:", accountId, error);
    }
  }, []);

  /** 批量刷新验证码 */
  const refreshCodesForAccounts = useCallback(
    async (accountsList: TOTPAccount[]): Promise<void> => {
      await Promise.all(accountsList.map((account) => refreshCode(account.id)));
    },
    [refreshCode],
  );

  /** 加载账户列表 */
  const loadAccounts = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    clearStatus();
    try {
      const loadedAccounts = await listTOTPAccounts();
      setAccounts(loadedAccounts);
      await refreshCodesForAccounts(loadedAccounts);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "加载令牌失败");
    } finally {
      setIsLoading(false);
    }
  }, [clearStatus, refreshCodesForAccounts]);

  /** 刷新所有验证码 */
  const refreshAll = useCallback(async (): Promise<void> => {
    clearStatus();
    try {
      await refreshCodesForAccounts(accounts);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "刷新动态码失败",
      );
    }
  }, [accounts, refreshCodesForAccounts, clearStatus]);

  /** 提交账户 */
  const submitAccount = useCallback(async (): Promise<void> => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    clearStatus();
    try {
      await createTOTPAccount({
        issuer: form.issuer,
        accountName: form.accountName,
        secret: form.secret,
        otpauthUrl: form.otpauthUrl,
      });
      resetForm();
      setSuccessMessage("令牌已保存");
      await loadAccounts();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "保存令牌失败");
    } finally {
      setShowAddForm(false);
      setIsSubmitting(false);
    }
  }, [form, isSubmitting, clearStatus, resetForm, loadAccounts]);

  /** 删除账户 */
  const removeAccount = useCallback(
    async (accountId: string): Promise<void> => {
      if (!window.confirm("确认删除这个令牌？")) return;

      clearStatus();
      try {
        await deleteTOTPAccount(accountId);
        setCodes((prev) => {
          const next = { ...prev };
          delete next[accountId];
          return next;
        });
        setAccounts((prev) =>
          prev.filter((account) => account.id !== accountId),
        );
        setSuccessMessage("令牌已删除");
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : "删除令牌失败",
        );
      }
    },
    [clearStatus],
  );

  /** 复制验证码 */
  const copyCode = useCallback(
    async (accountId: string): Promise<void> => {
      const code = codes[accountId]?.code;
      if (!code) return;

      clearStatus();
      try {
        await navigator.clipboard.writeText(code);
        // messageApi.success("动态码已复制");
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "复制失败");
      }
    },
    [codes, clearStatus],
  );

  /** 计算账户剩余秒数 */
  const getRemainingSeconds = useCallback(
    (
      account: TOTPAccount,
      codes: Record<string, TOTPCode>,
      nowMs: number,
    ): number => {
      const code = codes[account.id];
      if (!code) return account.period;
      const expiresAt = new Date(code.expiresAt).getTime();
      return Math.max(0, Math.ceil((expiresAt - nowMs) / 1000));
    },
    [],
  );

  /** 定时器回调 - 使用 ref 存储避免依赖重建 */
  const tickRef = useRef<() => Promise<void>>(async () => {});
  tickRef.current = async () => {
    setNowMs(Date.now());
    const currentNowMs = Date.now();
    const expiredAccounts = accounts.filter((account) => {
      const remaining = getRemainingSeconds(account, codes, currentNowMs);
      return remaining <= 0;
    });
    if (expiredAccounts.length === 0) return;

    try {
      await Promise.all(
        expiredAccounts.map((account) => refreshCode(account.id)),
      );
    } catch (error) {
      maLogger.warn("刷新 TOTP 动态码失败:", error);
    }
  };

  /** 初始化加载 - 只执行一次 */
  useEffect(() => {
    loadAccounts();
    timerRef.current = window.setInterval(() => {
      tickRef.current();
    }, 1000);

    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 计算每个账户的卡片数据 */
  const accountCardsData = useMemo(() => {
    return accounts.map((account) => {
      const code = codes[account.id];
      const remaining = getRemainingSeconds(account, codes, nowMs);
      const progress = Math.max(
        0,
        Math.min(100, (remaining / account.period) * 100),
      );
      return { account, code, remaining, progress };
    });
  }, [accounts, codes, nowMs, getRemainingSeconds]);

  return (
    <TableContainer
      density="compact"
      sectionGap="10px"
      contentGap="10px"
      rightMaxWidth="42%"
      headLeft={
        <>
          <p className="section-kicker">Authenticator</p>
          <h2 className="section-title">动态令牌</h2>
        </>
      }
      headRight={
        <div style={{ display: "flex", gap: "10px" ,alignItems:"center",justifyContent:"flex-end"}}>
          <button
            className="icon-btn"
            type="button"
            title="刷新"
            disabled={isLoading}
            onClick={refreshAll}
          >
            <ReloadOutlined style={{ fontSize: "16px" }} alt="刷新" />
          </button>
          <button
            className="icon-btn"
            type="button"
            title="添加"
            disabled={isLoading}
            onClick={() => setShowAddForm(!showAddForm)}
          >
            <AppstoreAddOutlined style={{ fontSize: "16px" }} alt="添加" />
          </button>{" "}
        </div>
      }
    >
      {showAddForm && (
        <form
          className="token-form"
          onSubmit={(e) => {
            e.preventDefault();
            submitAccount();
          }}
        >
          <label className="field field--wide">
            <span>otpauth 链接</span>
            <textarea
              className="field--textarea"
              value={form.otpauthUrl}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  otpauthUrl: e.target.value.trim(),
                }))
              }
              rows={2}
              placeholder="otpauth://totp/..."
            />
          </label>
          <input
            ref={qrInputRef}
            className="qr-input"
            type="file"
            accept="image/*"
            onChange={handleQRUpload}
          />

          <div className="form-grid">
            <label className="field">
              <span>账户</span>
              <input
                className="field--input"
                value={form.accountName}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    accountName: e.target.value.trim(),
                  }))
                }
                type="text"
                autoComplete="off"
                placeholder="name@example.com"
              />
            </label>
            <label className="field">
              <span>发行方</span>
              <input
                className="field--input"
                value={form.issuer}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    issuer: e.target.value.trim(),
                  }))
                }
                type="text"
                autoComplete="off"
                placeholder="GitHub"
              />
            </label>
          </div>

          <label className="field">
            <span>Secret</span>
            <input
              className="field--input"
              value={form.secret}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, secret: e.target.value.trim() }))
              }
              type="password"
              autoComplete="off"
              placeholder="Base32 secret"
            />
          </label>

          <div className="form-actions">
            <button
              className="secondary-btn"
              type="button"
              disabled={isScanningQR}
              onClick={openQRPicker}
            >
              {isScanningQR ? "解析中" : "上传二维码"}
            </button>
            <span className="form-spacer"></span>
            <button
              className="secondary-btn"
              type="button"
              disabled={isLoading}
              onClick={resetForm}
            >
              清空
            </button>
            <button
              className="primary-btn"
              type="button"
              disabled={isSubmitDisabled}
              onClick={submitAccount}
            >
              {isSubmitting ? "保存中" : "保存令牌"}
            </button>
          </div>
        </form>
      )}

      {errorMessage && (
        <div className="notice notice--error">{errorMessage}</div>
      )}
      {successMessage && (
        <div className="notice notice--success">{successMessage}</div>
      )}

      {isLoading && accounts.length === 0 && (
        <div className="empty-state">加载中</div>
      )}
      {!isLoading && accounts.length === 0 && (
        <div className="empty-state">暂无令牌</div>
      )}

      {accountCardsData.length > 0 && (
        <div className="token-list">
          {accountCardsData.map(({ account, code, remaining, progress }) => (
            <TokenCard
              key={account.id}
              account={account}
              code={code}
              remaining={remaining}
              progressPercent={progress}
              onCopy={() => copyCode(account.id)}
              onDelete={() => removeAccount(account.id)}
            />
          ))}
        </div>
      )}
    </TableContainer>
  );
};

export default TOTPTokenPage;
