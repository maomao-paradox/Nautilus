/**
 * @file src/pages/options/views/achievementCanvas.ts
 * @description 成就展厅「无限虚拟画布」的纯函数层：
 *   - 网格尺寸常量（cell = 一枚刻章占据的虚拟步长）
 *   - 可见范围计算（虚拟滚动核心：只算可视区 + 缓冲圈）
 *   - 每个 cell 的内容映射：原点附近为真实成就，其余为「未铭之章」占位
 *   全部为纯函数，无 React 依赖，便于单元测试。
 */
import {
  ACHIEVEMENT_DEFINITIONS,
  getAchievementProgress,
} from "@nightingale/services/achievements/catalog";
// 示例蚀刻章素材（从 public/imgs 复制到 assets，用 import 由 Vite 解析为稳定 URL）
import badgeZaiyiPlated from "@nightingale/assets/achievements/badge-zaiyi-plated.png";
import badgeL2c3 from "@nightingale/assets/achievements/badge-l2c3.png";
import type {
  AchievementDefinition,
  AchievementProgress,
  AchievementRarity,
  AchievementState,
} from "@nightingale/services/achievements/types";
import {
  Anchor,
  Award,
  Bell,
  Bookmark,
  Bug,
  Camera,
  Compass,
  Crown,
  Feather,
  Flame,
  Gem,
  Heart,
  Images,
  Key,
  Leaf,
  Map as MapIcon,
  Moon,
  MousePointerClick,
  Rainbow,
  Skull,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Trophy,
  WandSparkles,
  Zap,
  Axe,
  type LucideIcon,
} from "lucide-react";

/**
 * 蜂窝密铺几何常量（pointy-top 正六边形，单一事实来源）。
 *
 *  pointy-top 正六边形：
 *    - 宽 W = 对边距 = s·√3（s 为边长）
 *    - 高 H = 顶点距 = 2·s
 *    - 故 H = W · 2/√3
 *
 *  蜂窝密铺节距（中心到中心）：
 *    - 同行相邻：水平节距 = W + gap
 *    - 相邻两行：垂直节距 = H·3/4 + gap（咬合，行高上移）
 *    - 奇数行整体右移半个水平节距 = (W + gap)/2，卡进上一行的凹槽
 *
 *  所有坐标/可见范围/初始相机均由这些常量推导，避免散落硬编码。
 */
/** 六边形宽（水平对边距） */
export const BADGE_W = 132;
/** 六边形高（上下顶点距），由宽按正六边形比例推导 */
export const BADGE_H = (BADGE_W * 2) / Math.sqrt(3); // ≈ 152.42
/** 相邻六边形之间的一致间距（水平/垂直/斜向均相同），当前为 12 的 3 倍 */
export const HEX_GAP = 24;
/** 水平节距：同行相邻六边形中心距 */
export const CELL_W = BADGE_W + HEX_GAP;
/** 垂直节距：相邻两行六边形中心距（pointy-top 咬合 = 3/4·H + gap） */
export const CELL_H = BADGE_H * 0.75 + HEX_GAP;
/** 奇数行横向偏移：半个水平节距，卡进上一行凹槽 */
export const ROW_OFFSET_X = CELL_W / 2;

/**
 * 把 (col,row) 换算为六边形「中心」的世界坐标。
 * 奇数行右移 ROW_OFFSET_X 形成蜂窝错位；负行号同样按奇偶错位（上下对称）。
 */
const cellOrigin = (col: number, row: number): { x: number; y: number } => {
  const oddRow = (row % 2) !== 0; // JS 中 -1 % 2 === -1 → 非 0，负奇数行同样错位
  return {
    x: col * CELL_W + (oddRow ? ROW_OFFSET_X : 0),
    y: row * CELL_H,
  };
};

/** 真实成就 id → 中心蚀刻图标 */
const REAL_ICONS: Record<string, LucideIcon> = {
  "first-contact": MousePointerClick,
  "spectrum-collector": Rainbow,
  "text-alchemist": WandSparkles,
  "bookmark-archaeologist": Bookmark,
  "image-quartermaster": Images,
};

/** 占位刻章图标池：按坐标哈希稳定取一个，保证同一格每次渲染图标一致 */
const PHANTOM_ICONS: LucideIcon[] = [
  Compass,
  MapIcon,
  Feather,
  Zap,
  Heart,
  Flame,
  Snowflake,
  Leaf,
  Sun,
  Moon,
  Anchor,
  Bell,
  Bug,
  Camera,
  Axe,
  Skull,
  Key,
  Crown,
  Gem,
  Star,
  Trophy,
  Award,
  Sparkles,
];

/** 真实成就锚定在 row=0、col=0..N（展厅原点附近） */
const REAL_ANCHOR = new Map<string, AchievementDefinition>(
  ACHIEVEMENT_DEFINITIONS.map((definition, index) => [`0-${index}`, definition]),
);

/** 图片刻章：用真实 PNG 素材渲染的特殊蚀刻章，紧邻真实成就右侧陈列 */
interface ImageBadgeSpec {
  image: string;
  name: string;
  rarity: AchievementRarity;
  hint: string;
  description: string;
  source: string;
}
const IMAGE_ANCHOR = new Map<string, ImageBadgeSpec>([
  [
    "0-5",
    {
      image: badgeZaiyiPlated,
      name: "与灾异同行 · 镀层",
      rarity: "exploration",
      hint: "示例蚀刻章素材，已镀层。",
      description: "一枚以彩色镀层工艺蚀刻的纪念章，记录与灾异同行的旅途。",
      source: "示例素材",
    },
  ],
  [
    "0-6",
    {
      image: badgeL2c3,
      name: "L2＆C3 · MECHANICAL MODIFICATION",
      rarity: "discovery",
      hint: "示例蚀刻章素材，机械改装线稿。",
      description: "青蓝线稿风格的机械改装蚀刻章，铭刻 L2 与 C3 的调校印记。",
      source: "示例素材",
    },
  ],
]);

/** 稳定整数哈希：相同 (col,row) 永远得到相同值，避免渲染闪烁 */
const hashCell = (col: number, row: number): number => {
  let h = (col * 374761393 + row * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
};

/** 单元格数据结构（真实 or 占位统一形态） */
export interface BadgeCell {
  /** 稳定 key：row-col */
  key: string;
  col: number;
  row: number;
  /** 虚拟世界中心坐标（px，六边形中心点） */
  x: number;
  y: number;
  real: boolean;
  icon: LucideIcon;
  /** 若提供，则用真实 PNG 图片渲染刻章（覆盖 CSS 六边形内容） */
  image?: string;
  rarity: AchievementRarity;
  name: string;
  hint: string;
  description: string;
  source: string;
  unlocked: boolean;
  progress?: AchievementProgress;
}

export interface UnlockedMap {
  [id: string]: { unlockedAt?: number } | boolean | undefined;
}

/** 把 (col,row) 映射成一枚刻章的完整数据 */
export const getCellBadge = (
  col: number,
  row: number,
  unlocked: UnlockedMap = {},
  progress: Record<string, AchievementProgress> = {},
): BadgeCell => {
  const anchorKey = `${row}-${col}`;
  const origin = cellOrigin(col, row); // 蜂窝坐标（含奇数行错位）
  const real = REAL_ANCHOR.get(anchorKey);

  if (real) {
    return {
      key: anchorKey,
      col,
      row,
      x: origin.x,
      y: origin.y,
      real: true,
      icon: REAL_ICONS[real.id] ?? Award,
      rarity: real.rarity,
      name: real.name,
      hint: real.hint,
      description: real.description,
      source: real.source,
      unlocked: Boolean(unlocked[real.id]),
      progress: progress[real.id],
    };
  }

  // 图片刻章：用真实 PNG 素材渲染，视为已解锁的特殊镀层章
  const imageBadge = IMAGE_ANCHOR.get(anchorKey);
  if (imageBadge) {
    return {
      key: anchorKey,
      col,
      row,
      x: origin.x,
      y: origin.y,
      real: true,
      icon: Award,
      image: imageBadge.image,
      rarity: imageBadge.rarity,
      name: imageBadge.name,
      hint: imageBadge.hint,
      description: imageBadge.description,
      source: imageBadge.source,
      unlocked: true,
    };
  }

  const h = hashCell(col, row);
  const code = h.toString(36).toUpperCase().padStart(4, "0").slice(0, 4);
  return {
    key: anchorKey,
    col,
    row,
    x: origin.x,
    y: origin.y,
    real: false,
    icon: PHANTOM_ICONS[h % PHANTOM_ICONS.length],
    rarity: h % 5 === 0 ? "exploration" : "discovery",
    name: `未铭之章 · ${code}`,
    hint: "探索舰体各处，以唤醒沉睡的蚀刻章。",
    description:
      "一枚尚未被铭刻的蚀刻章，静静悬浮在星海之中，等候被发现。",
    source: "未知",
    unlocked: false,
  };
};

/** 可视范围（含缓冲圈 overscan） */
export interface VisibleRange {
  colStart: number;
  colEnd: number;
  rowStart: number;
  rowEnd: number;
}

/**
 * 虚拟滚动核心：由相机偏移 + 视口尺寸反推需要渲染的 cell 范围。
 * 世界无边界，故范围可以是负数 / 极大值，调用方按范围生成有限 cell。
 */
export const computeVisibleRange = (
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  overscan = 1,
): VisibleRange => {
  const safeW = Math.max(1, viewW);
  const safeH = Math.max(1, viewH);
  return {
    colStart: Math.floor(camX / CELL_W) - overscan,
    colEnd: Math.ceil((camX + safeW) / CELL_W) + overscan,
    rowStart: Math.floor(camY / CELL_H) - overscan,
    rowEnd: Math.ceil((camY + safeH) / CELL_H) + overscan,
  };
};

/** 按范围生成 cell 列表（不含范围外 → 虚拟滚动性能保障） */
export const buildVisibleCells = (
  range: VisibleRange,
  unlocked: UnlockedMap = {},
  progress: Record<string, AchievementProgress> = {},
): BadgeCell[] => {
  const cells: BadgeCell[] = [];
  for (let row = range.rowStart; row <= range.rowEnd; row++) {
    for (let col = range.colStart; col <= range.colEnd; col++) {
      cells.push(getCellBadge(col, row, unlocked, progress));
    }
  }
  return cells;
};

/** 由相机偏移把世界坐标换算成屏幕坐标 */
export const worldToScreen = (
  worldX: number,
  worldY: number,
  camX: number,
  camY: number,
): { x: number; y: number } => ({
  x: worldX - camX,
  y: worldY - camY,
});

/**
 * 惯性帧的相机位移（纯函数，单一符号来源）。
 *
 * 不变式：相机与指针反向，即 Δcam = -Δpointer。
 * 渲染用 screenX = worldX - camX，故相机左移 → 内容右移，内容跟随指针。
 * 拖拽满足 cam = startCam - delta；惯性必须延续同一规则，否则甩动方向会反转。
 *
 * @param vx 指针水平速度（px/ms，正 = 指针右移）
 * @param vy 指针垂直速度（px/ms，正 = 指针下移）
 * @param dt 帧时长（ms）
 */
export const inertiaCameraDelta = (
  vx: number,
  vy: number,
  dt: number,
): { x: number; y: number } => ({
  x: -vx * dt,
  y: -vy * dt,
});

/**
 * 三次贝塞尔缓动求解器（与 CSS `cubic-bezier(x1,y1,x2,y2)` 兼容）。
 *
 * 输入 x∈[0,1]（时间进度），输出 y∈[0,1]（缓动后的进度）。
 * 用牛顿迭代由 x 反解参数 t，再代入 y 多项式；失败时回退二分法，保证稳定。
 * 用于拖动时渲染相机的平滑跟随：让渲染位置沿贝塞尔曲线逼近目标位置。
 */
export const cubicBezierEasing = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): ((x: number) => number) => {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  const solveT = (x: number): number => {
    let t = x;
    // 牛顿迭代
    for (let i = 0; i < 8; i++) {
      const dx = sampleX(t) - x;
      if (Math.abs(dx) < 1e-6) return t;
      const d = sampleDX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= dx / d;
    }
    // 二分回退
    let lo = 0;
    let hi = 1;
    t = x;
    while (lo < hi) {
      const dx = sampleX(t) - x;
      if (Math.abs(dx) < 1e-6) return t;
      if (x > sampleX(t)) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return t;
  };

  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return sampleY(solveT(x));
  };
};

/** 预设缓动：ease-out（快起慢停），用于平滑跟随 */
export const SMOOTH_EASE = cubicBezierEasing(0.22, 1, 0.36, 1);

/** 平滑跟随的时间常数（ms）：越小越跟手、越大越柔 */
export const SMOOTH_TAU = 1_500;

/**
 * 让当前值沿贝塞尔曲线平滑逼近目标值（帧率无关，最后一步保形平滑）。
 *
 * 物理目标值不变，只重塑渲染值的逼近过程：
 *   - 用指数衰减因子 alpha = 1 - e^(-dt/tau) 保证帧率无关；
 *   - 再用贝塞尔缓动 ease(alpha) 重塑，使跟随「快起慢停」而非线性；
 *   - 目标与当前相等时直接返回目标，避免浮点抖动。
 *
 * @param current 当前渲染值
 * @param target 目标值（物理真实位置）
 * @param dt 距上一帧的毫秒数
 * @param tau 时间常数（ms），默认 SMOOTH_TAU
 * @param ease 缓动函数，默认 SMOOTH_EASE
 */
export const smoothApproach = (
  current: number,
  target: number,
  dt: number,
  tau: number = SMOOTH_TAU,
  ease: (x: number) => number = SMOOTH_EASE,
): number => {
  if (current === target) return target;
  const diff = target - current;
  const alpha = 1 - Math.exp(-dt / tau); // 帧率无关的推进比例
  const shaped = ease(Math.min(alpha, 1));
  return current + diff * shaped;
};

/** 把真实成就状态压成 unlocked/progress 映射（供 canvas 消费） */
export const deriveAchievementMaps = (state: AchievementState) => ({
  unlocked: state.unlocked as UnlockedMap,
  progress: getAchievementProgress(state),
});

/** 初始相机：让真实成就区域（row=0, col≈2 的中心）对准视口中心 */
export const initialCameraForViewport = (
  viewW: number,
  viewH: number,
): { x: number; y: number } => {
  const centerCol = (ACHIEVEMENT_DEFINITIONS.length - 1) / 2;
  // row=0 为偶数行无横向偏移，其中心 x = centerCol * CELL_W
  return {
    x: centerCol * CELL_W - viewW / 2,
    y: -viewH / 2,
  };
};
