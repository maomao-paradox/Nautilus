/**
 * @file src/pages/options/views/AchievementsView.tsx
 * @description Options 左侧「成就展厅」—— 无限虚拟画布：
 *   - 整个面板是一片没有边界的刻章星海，可上下左右拖拽 / 滚轮平移
 *   - 虚拟滚动：仅渲染可视区 + 缓冲圈的刻章（每帧约 40~80 枚），保证性能
 *   - 原点附近锚定真实成就（镀层），其余位置均为「未铭之章」占位（素胚）
 *   - 拖拽带惯性衰减；空闲时自动缓慢漂移，交互时自动暂停
 */
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { Lock } from "lucide-react";
import { achievements } from "@nightingale/services/achievements/service";
import { ACHIEVEMENT_DEFINITIONS } from "@nightingale/services/achievements/catalog";
import type {
  AchievementProgress,
  AchievementSnapshot,
} from "@nightingale/services/achievements/types";
import {
  BADGE_H,
  BADGE_W,
  CELL_H,
  CELL_W,
  buildVisibleCells,
  computeVisibleRange,
  deriveAchievementMaps,
  inertiaCameraDelta,
  initialCameraForViewport,
  smoothApproach,
  type BadgeCell,
  type UnlockedMap,
} from "./achievementCanvas";

/** 相机偏移 */
interface Camera {
  x: number;
  y: number;
}

/** 拖拽状态（存 ref，避免高频 setState） */
interface DragState {
  active: boolean;
  startX: number;
  startY: number;
  startCamX: number;
  startCamY: number;
  lastX: number;
  lastY: number;
  lastT: number;
  /** 移动超过阈值 → 视为拖拽而非点击 */
  moved: boolean;
}

const DRAG_THRESHOLD = 4; // px，超过即判定为拖拽
const INERTIA_FRICTION = 0.92; // 每 16ms 的衰减系数
const INERTIA_STOP = 0.02; // px/ms，低于此速度停止惯性
const AUTOPAN_SPEED = 0.014; // px/ms ≈ 14px/s，空闲漂移速度
const AUTOPAN_RESUME_MS = 1800; // 停止交互后多久恢复漂移
const AUTOPAN_DIR = { x: 0.82, y: 0.57 }; // 漂移方向（已归一化）

const RARITY_TINT: Record<string, string> = {
  discovery: "#6fb2ff",
  exploration: "#c79bff",
};

/** 取进度百分比 */
const progressPercent = (progress?: AchievementProgress): number => {
  if (!progress || progress.target <= 0) return 0;
  return Math.max(0, Math.min(100, (progress.current / progress.target) * 100));
};

interface EngravedBadgeProps {
  cell: BadgeCell;
  selected: boolean;
  onSelect: (key: string) => void;
}

/** 单枚蚀刻章（memo：位置恒定在世界坐标，相机平移不触发重渲染） */
const EngravedBadge = memo(function EngravedBadge({
  cell,
  selected,
  onSelect,
}: EngravedBadgeProps) {
  const Icon = cell.icon;
  const percent = progressPercent(cell.progress);
  const tint = RARITY_TINT[cell.rarity] ?? "#6fb2ff";

  // cell.x/cell.y 是六边形中心 → 按钮左上角 = 中心 - 半幅。
  // 这里用「世界坐标」恒定定位，相机平移由外层 .layer 的 transform 统一负责，
  // 因此本组件的 transform 留空给悬停放大使用。
  const worldX = cell.x - BADGE_W / 2;
  const worldY = cell.y - BADGE_H / 2;

  return (
    <button
      type="button"
      className={[
        "engraved-badge",
        cell.unlocked ? "is-plated" : "is-blank",
        selected ? "is-selected" : "",
        cell.real ? "is-real" : "is-phantom",
      ].join(" ")}
      data-key={cell.key}
      style={{
        left: `${worldX}px`,
        top: `${worldY}px`,
        ["--badge-tint" as string]: tint,
      }}
      onClick={() => onSelect(cell.key)}
      title={cell.hint}
      aria-label={cell.name}
    >
      <span className="engraved-badge__hex" aria-hidden>
        {cell.image ? (
          // 图片刻章：真实 PNG 素材填满六边形（素材本身已透明六边形）
          <img
            className="engraved-badge__image"
            src={cell.image}
            alt=""
            draggable={false}
          />
        ) : (
          <>
            <span className="engraved-badge__disc">
              <Icon
                className="engraved-badge__icon"
                size={32}
                strokeWidth={1.6}
              />
              {!cell.unlocked && (
                <Lock className="engraved-badge__lock" size={14} />
              )}
            </span>
            <span className="engraved-badge__progress">
              <span
                className="engraved-badge__progress-fill"
                style={{ width: `${percent}%` }}
              />
            </span>
            {cell.unlocked && <span className="engraved-badge__glint" />}
          </>
        )}
      </span>
      <span className="engraved-badge__name">{cell.name}</span>
      <span className="engraved-badge__meta">
        {cell.real
          ? cell.unlocked
            ? "镀层"
            : `${cell.progress?.current ?? 0}/${cell.progress?.target ?? 0}`
          : "未铭"}
      </span>
    </button>
  );
});

const AchievementsView = ({
  autoPan = true,
  smooth = true,
}: {
  autoPan?: boolean;
  /** 是否对渲染相机做贝塞尔平滑跟随（默认开启；测试可关） */
  smooth?: boolean;
}) => {
  const [snapshot, setSnapshot] = useState<AchievementSnapshot | null>(null);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0 });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // refs：高频交互的真实数据源，避免每帧 setState 带来的闭包陈旧问题
  // camRef = 渲染相机（经贝塞尔平滑后的实际绘制位置）
  // targetCamRef = 物理目标相机（拖拽/惯性/滚轮 1:1 写入，保形不变）
  const camRef = useRef<Camera>({ x: 0, y: 0 });
  const targetCamRef = useRef<Camera>({ x: 0, y: 0 });
  const smoothPropRef = useRef(smooth);
  smoothPropRef.current = smooth;
  const dragRef = useRef<DragState>({
    active: false,
    startX: 0,
    startY: 0,
    startCamX: 0,
    startCamY: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    moved: false,
  });
  const inertiaRef = useRef({ vx: 0, vy: 0 });
  const autoPanRef = useRef({ enabled: autoPan });
  const autoPanPropRef = useRef(autoPan);
  autoPanPropRef.current = autoPan;
  const movedRef = useRef(false); // 拖拽屏蔽 click 用
  const canvasRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null); // 刻章图层：相机平移只改它的 transform
  const starsRef = useRef<HTMLDivElement>(null); // 星点层：视差平移
  const viewportRef = useRef({ w: 0, h: 0 }); // rAF 循环读取的视口尺寸（避免闭包陈旧）
  const lastStateCamRef = useRef<Camera>({ x: 0, y: 0 }); // 上次触发 React 渲染的相机（节流）
  const resumeTimerRef = useRef<number | null>(null);

  // 订阅成就快照
  useEffect(() => {
    const unsubscribe = achievements.subscribe((next) => setSnapshot(next));
    return () => unsubscribe();
  }, []);

  // 视口尺寸监听 + 首次居中到真实成就区域
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let centered = false;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      viewportRef.current = { w, h };
      setViewport({ w, h });
      if (!centered && w > 0 && h > 0) {
        centered = true;
        const init = initialCameraForViewport(w, h);
        camRef.current = init;
        targetCamRef.current = init;
        lastStateCamRef.current = init;
        // 首帧立即对齐图层，避免 rAF 到来前出现错位闪烁
        if (layerRef.current) {
          layerRef.current.style.transform = `translate3d(${-init.x}px, ${-init.y}px, 0)`;
        }
        if (starsRef.current) {
          starsRef.current.style.transform = `translate3d(${-init.x * 0.15}px, ${-init.y * 0.15}px, 0)`;
        }
        setCamera(init);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // rAF 常驻循环：惯性衰减（写物理目标）+ 渲染相机贝塞尔平滑跟随
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last); // 钳制 dt，避免切后台后跳变
      last = now;
      const drag = dragRef.current;

      // 1) 惯性（仅非拖拽时）：写物理目标相机，方向与拖拽一致（Δcam = -Δpointer）
      if (!drag.active) {
        const { vx, vy } = inertiaRef.current;
        if (vx !== 0 || vy !== 0) {
          const delta = inertiaCameraDelta(vx, vy, dt);
          targetCamRef.current = {
            x: targetCamRef.current.x + delta.x,
            y: targetCamRef.current.y + delta.y,
          };
          const decay = Math.pow(INERTIA_FRICTION, dt / 16);
          inertiaRef.current.vx =
            Math.abs(vx * decay) < INERTIA_STOP ? 0 : vx * decay;
          inertiaRef.current.vy =
            Math.abs(vy * decay) < INERTIA_STOP ? 0 : vy * decay;
        }
        // 空闲自动漂移（暂未启用，保留入口）
        // else if (autoPanRef.current.enabled) { ... }
      }

      // 2) 渲染相机沿贝塞尔曲线平滑逼近物理目标（最后一步，保形：不改目标）
      const cur = camRef.current;
      const tgt = targetCamRef.current;
      if (!smoothPropRef.current) {
        if (cur.x !== tgt.x || cur.y !== tgt.y) {
          camRef.current = { x: tgt.x, y: tgt.y };
        }
      } else {
        const nx = smoothApproach(cur.x, tgt.x, dt);
        const ny = smoothApproach(cur.y, tgt.y, dt);
        const moved = Math.abs(nx - cur.x) > 0.01 || Math.abs(ny - cur.y) > 0.01;
        if (moved) {
          camRef.current = { x: nx, y: ny };
        } else if (cur.x !== tgt.x || cur.y !== tgt.y) {
          // 已收敛到目标：对齐 ref，不触发渲染（视觉无差异）
          camRef.current = { x: tgt.x, y: tgt.y };
        }
      }

      // 3) 立即模式渲染：直接写图层 transform，绕开 React —— 每帧 0 次组件重渲染。
      //    相机移动时仅整个图层平移（GPU 合成层），单个刻章位置恒定，丝滑无卡顿。
      const cam = camRef.current;
      if (layerRef.current) {
        layerRef.current.style.transform = `translate3d(${-cam.x}px, ${-cam.y}px, 0)`;
      }
      if (starsRef.current) {
        starsRef.current.style.transform = `translate3d(${-cam.x * 0.15}px, ${-cam.y * 0.15}px, 0)`;
      }

      // 4) 节流：仅当相机相对上次 React 渲染移动超过半个 cell 时，才 setState 刷新
      //    虚拟刻章列表（可见区域真的变了才需要重建），避免每帧重建 60 个节点。
      const sc = lastStateCamRef.current;
      if (
        Math.abs(cam.x - sc.x) > CELL_W / 2 ||
        Math.abs(cam.y - sc.y) > CELL_H / 2
      ) {
        lastStateCamRef.current = { x: cam.x, y: cam.y };
        setCamera({ x: cam.x, y: cam.y });
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 统一更新物理目标相机（拖拽/滚轮写这里；渲染由 rAF 平滑后呈现）
  const updateCamera = useCallback((x: number, y: number) => {
    targetCamRef.current = { x, y };
  }, []);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      // 交互开始：暂停漂移、清空惯性
      autoPanRef.current.enabled = false;
      if (resumeTimerRef.current) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      inertiaRef.current = { vx: 0, vy: 0 };
      movedRef.current = false;

      // 按下瞬间：物理目标对齐到当前渲染位置，消除平滑残差，保证拖拽从指尖处起步
      targetCamRef.current = { ...camRef.current };

      const now = performance.now();
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        startCamX: camRef.current.x,
        startCamY: camRef.current.y,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: now,
        moved: false,
      };
      try {
        canvasRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* 忽略 setPointerCapture 异常 */
      }
    },
    [],
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag.active) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const now = performance.now();
      const dt = now - drag.lastT;

      // 记录速度供惯性使用
      if (dt > 0) {
        inertiaRef.current.vx = (e.clientX - drag.lastX) / dt;
        inertiaRef.current.vy = (e.clientY - drag.lastY) / dt;
      }
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      drag.lastT = now;

      if (
        !drag.moved &&
        (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)
      ) {
        drag.moved = true;
        movedRef.current = true;
      }

      // 拖拽方向：指针右移 → 内容右移 → 相机左移（cam = startCam - delta）
      updateCamera(drag.startCamX - dx, drag.startCamY - dy);
    },
    [updateCamera],
  );

  const endDrag = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    drag.active = false;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
    // 若速度极小，清零避免无意义惯性
    if (
      Math.abs(inertiaRef.current.vx) < INERTIA_STOP &&
      Math.abs(inertiaRef.current.vy) < INERTIA_STOP
    ) {
      inertiaRef.current = { vx: 0, vy: 0 };
    }
    // 延迟恢复自动漂移（仅当 autoPan 开启时）
    resumeTimerRef.current = window.setTimeout(() => {
      if (!dragRef.current.active && autoPanPropRef.current) {
        autoPanRef.current.enabled = true;
      }
    }, AUTOPAN_RESUME_MS);
    // 下一个宏任务再重置 moved，确保 click 已被捕获判定
    window.setTimeout(() => {
      movedRef.current = false;
    }, 0);
  }, []);

  // 滚轮平移：纵向默认，Shift 横向
  const handleWheel = useCallback(
    (e: ReactWheelEvent<HTMLDivElement>) => {
      const { deltaX, deltaY, shiftKey } = e;
      const dx = shiftKey ? deltaY : deltaX; // shift+wheel 转横向
      const dy = shiftKey ? 0 : deltaY;
      updateCamera(camRef.current.x - dx, camRef.current.y - dy);
    },
    [updateCamera],
  );

  // 成就数据映射
  const { unlocked, progress } = useMemo(() => {
    if (snapshot) {
      return deriveAchievementMaps(snapshot.state);
    }
    return {
      unlocked: {} as UnlockedMap,
      progress: {} as Record<string, AchievementProgress>,
    };
  }, [snapshot]);

  // 虚拟滚动：仅生成可视区 + 缓冲圈的刻章
  const cells = useMemo(() => {
    if (viewport.w <= 0 || viewport.h <= 0) return [];
    const range = computeVisibleRange(
      camera.x,
      camera.y,
      viewport.w,
      viewport.h,
      1,
    );
    return buildVisibleCells(range, unlocked, progress);
  }, [camera, viewport, unlocked, progress]);

  // HUD 统计：仅统计真实成就
  const platedCount = useMemo(
    () =>
      ACHIEVEMENT_DEFINITIONS.filter((def) => Boolean(unlocked[def.id])).length,
    [unlocked],
  );

  // 选中的 cell（从当前可见 cells 里找，找不到则 null）
  const selectedCell = useMemo(
    () =>
      selectedKey ? (cells.find((c) => c.key === selectedKey) ?? null) : null,
    [cells, selectedKey],
  );

  const handleSelect = useCallback((key: string) => {
    setSelectedKey((prev) => (prev === key ? null : key));
  }, []);

  return (
    <section className="options-view achievements-view achievements-view--canvas">
      {/* HUD：左上统计浮层 */}
      <header className="achievements-hud">
        <p className="achievements-hud__kicker">Engraved Hall</p>
        <p className="achievements-hud__meta">
          已镀 {platedCount} / 共 {ACHIEVEMENT_DEFINITIONS.length} 枚
        </p>
        <div className="achievements-hud__bar">
          <span
            className="achievements-hud__bar-fill"
            style={{
              width: `${
                ACHIEVEMENT_DEFINITIONS.length
                  ? (platedCount / ACHIEVEMENT_DEFINITIONS.length) * 100
                  : 0
              }%`,
            }}
          />
        </div>
        <p className="achievements-hud__hint">
          拖拽星海 · 滚轮平移 · 点击刻章查看铭文
        </p>
      </header>

      {/* 无限虚拟画布 */}
      <div
        ref={canvasRef}
        className="achievements-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={handleWheel}
        // 捕获阶段拦截拖拽产生的 click，避免误选中
        onClickCapture={(e) => {
          if (movedRef.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        {/* 背景星点装饰层（随相机 0.15 倍视差，由 rAF 直接写 transform） */}
        <div
          ref={starsRef}
          className="achievements-canvas__stars"
          aria-hidden
        />
        {/* 刻章图层：所有刻章恒定在世界坐标，相机平移只改这一层的 transform */}
        <div ref={layerRef} className="achievements-canvas__layer">
          {cells.map((cell) => (
            <EngravedBadge
              key={cell.key}
              cell={cell}
              selected={selectedKey === cell.key}
              onSelect={handleSelect}
            />
          ))}
        </div>
      </div>

      {/* 选中刻章的铭文详情浮层 */}
      {selectedCell && (
        <footer className="achievements-view__detail" key={selectedCell.key}>
          <strong>{selectedCell.name}</strong>
          <span className="achievements-view__detail-rarity">
            {selectedCell.real
              ? `${selectedCell.rarity === "exploration" ? "探索" : "发现"} · ${selectedCell.source}`
              : "未铭 · 未知来源"}
          </span>
          <p>{selectedCell.description}</p>
          <p className="achievements-view__detail-hint">
            「{selectedCell.hint}」
          </p>
        </footer>
      )}
    </section>
  );
};

export default AchievementsView;
