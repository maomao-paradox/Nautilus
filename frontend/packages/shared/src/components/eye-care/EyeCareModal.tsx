/**
 * @file src/components/eye-care/EyeCareModal.tsx
 * @description 护眼提示弹窗
 * 强制覆盖当前页面，仅展示提醒文案与 5 秒倒计时，不提供任何按钮，
 * 倒计时结束后通过 onClose 通知宿主卸载。样式随 Shadow DOM 内联注入。
 */
import { useEffect, useRef, useState } from "react";
import eyeCareStyle from "./eye-care.scss?inline";
import {
  EYE_CARE_COUNTDOWN_SECONDS,
  EYE_CARE_REMINDER_MESSAGE,
  EYE_CARE_REMINDER_TITLE,
} from "@nightingale/hooks/eye-care/eyeCarePreference";

interface EyeCareModalProps {
  /** 倒计时总秒数，默认 5 秒，测试时可覆盖 */
  countdownSeconds?: number;
  /** 倒计时归零后的自动关闭回调 */
  onClose?: () => void;
}

/** 倒计时圆环半径与周长，用于 stroke-dashoffset 进度绘制 */
const RING_RADIUS = 38;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const EyeCareModal = ({
  countdownSeconds = EYE_CARE_COUNTDOWN_SECONDS,
  onClose,
}: EyeCareModalProps) => {
  const [remaining, setRemaining] = useState(countdownSeconds);
  // 用 ref 持有最新剩余秒数，保证 interval 回调内可以直接判断归零，
  // 避免在 React 提交阶段同步卸载 Root。
  const remainingRef = useRef(countdownSeconds);

  // 固定间隔递减，避免依赖 effect 反复重建定时器造成计时漂移；
  // 归零的那一拍在定时器回调中通知宿主关闭，卸载时统一清理定时器。
  useEffect(() => {
    const timer = window.setInterval(() => {
      remainingRef.current = Math.max(0, remainingRef.current - 1);
      const next = remainingRef.current;
      setRemaining(next);

      if (next === 0) {
        window.clearInterval(timer);
        onClose?.();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [onClose]);

  const progress = Math.max(0, remaining) / countdownSeconds;
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div
      className="eye-care-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={EYE_CARE_REMINDER_TITLE}
    >
      {/* 样式内联注入 Shadow DOM，避免宿主页面样式穿透 */}
      <style>{eyeCareStyle}</style>

      <div className="eye-care-dialog">
        <div className="eye-care-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </div>

        <h2 className="eye-care-title">{EYE_CARE_REMINDER_TITLE}</h2>
        <p className="eye-care-message">{EYE_CARE_REMINDER_MESSAGE}</p>

        <div className="eye-care-countdown">
          <div className="eye-care-ring">
            <svg viewBox="0 0 92 92" aria-hidden="true">
              <defs>
                <linearGradient
                  id="eyeCareRingGradient"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#9be7d8" />
                  <stop offset="55%" stopColor="#72cff4" />
                  <stop offset="100%" stopColor="#5b8cff" />
                </linearGradient>
              </defs>
              <circle
                className="eye-care-ring-track"
                cx="46"
                cy="46"
                r={RING_RADIUS}
              />
              <circle
                className="eye-care-ring-progress"
                cx="46"
                cy="46"
                r={RING_RADIUS}
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="eye-care-countdown__number" aria-live="polite">
              {remaining}
            </span>
          </div>
          <span className="eye-care-countdown__label">秒后自动关闭</span>
        </div>
      </div>
    </div>
  );
};

export default EyeCareModal;
