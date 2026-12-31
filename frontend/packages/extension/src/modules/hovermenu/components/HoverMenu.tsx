/**
 * HoverMenu - 右键拖拽轮盘菜单（复刻 Quicker）
 * @author Zero
 * @version v3.0.0
 * @license MIT
 */
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { TeamOutlined } from "@ant-design/icons";
import type { Tool } from "@shared/types";

/** HoverMenu Props */
export interface HoverMenuProps {
  /** 工具列表（一级菜单） */
  items: Tool[];
  /** 在右键按下时捕获上下文，唤起后作为一级项 */
  getContextTool?: (event: MouseEvent) => Tool | undefined;
  /** 布局方向（保留接口，当前未使用） */
  layout?: "vertical" | "horizontal" | "fold";
  /** 是否可见（保留接口，显隐由外层控制） */
  visible?: boolean;
  /** 叶子节点执行回调 */
  onClick?: (item: Tool) => void;
}

/** 内环扇区数 */
const L1_SECTORS = 6;
/** 外环扇区数 */
const L2_SECTORS = 12;
/** 单个内环扇区的角度（度） */
const L1_ANGLE = 360 / L1_SECTORS;
/** 单个外环扇区的角度（度） */
const L2_ANGLE = 360 / L2_SECTORS;
/** 右键拖动多少像素后唤起轮盘 */
const DRAG_THRESHOLD = 6;
/** 中心孔半径占外径比例 */
const HUB_RATIO = 0.2;
/** 内环外沿半径占外径比例 */
const INNER_RATIO = 0.54;
/** 圆盘距视口边缘的最小留白（含外层环，避免贴边/阴影被裁） */
const EDGE_PADDING = 12;

/** 平面坐标 */
interface Point {
  x: number;
  y: number;
}

/** 轮盘几何 */
interface PieGeometry {
  /** 外径 */
  r2: number;
  /** 内环外沿半径 */
  r1: number;
  /** 中心孔半径 */
  hub: number;
  /** 圆盘边长 */
  size: number;
}

/** 当前命中的区域 */
interface HoverTarget {
  ring: "none" | "hub" | "inner" | "outer";
  index: number;
}

const EMPTY_HOVER: HoverTarget = { ring: "none", index: -1 };

/** 依据视口推算半径（保持 150–200px，避免遮挡过多页面） */
const computeGeometry = (): PieGeometry => {
  const r2 = Math.max(
    150,
    Math.min(200, Math.min(window.innerWidth, window.innerHeight) * 0.28),
  );
  return {
    r2,
    r1: r2 * INNER_RATIO,
    hub: r2 * HUB_RATIO,
    size: r2 * 2,
  };
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/**
 * 边缘钳制：以按下点为期望圆心，必要时向内平移，
 * 保证外径 r2 的圆盘（内/外两层）连同留白完整落在视口内。
 * 视口比圆盘还小的极端情况下退化为视口中心。
 */
const computeCenter = (origin: Point, geo: PieGeometry): Point => {
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const margin = geo.r2 + EDGE_PADDING;
  if (vw <= margin * 2 || vh <= margin * 2) {
    return { x: vw / 2, y: vh / 2 };
  }
  return {
    x: clamp(origin.x, margin, vw - margin),
    y: clamp(origin.y, margin, vh - margin),
  };
};

/** 角度归一化到 [0, 360) */
const normalizeDeg = (deg: number): number => ((deg % 360) + 360) % 360;

/** 以「12 点方向为 0°、顺时针为正」求角度 */
const angleOf = (dx: number, dy: number): number =>
  normalizeDeg((Math.atan2(dx, -dy) * 180) / Math.PI);

/** 极坐标 → 圆盘内坐标（0° 指向正上） */
const polarPoint = (deg: number, radius: number, size: number): Point => {
  const rad = (deg * Math.PI) / 180;
  return {
    x: size / 2 + Math.sin(rad) * radius,
    y: size / 2 - Math.cos(rad) * radius,
  };
};

/**
 * 生成环形扇区的 clip-path（沿内外弧采样，保证边缘平滑）
 */
const sectorClipPath = (
  startDeg: number,
  endDeg: number,
  rInner: number,
  rOuter: number,
  size: number,
): string => {
  const steps = Math.max(2, Math.ceil((endDeg - startDeg) / 3));
  const points: string[] = [];

  // 外弧：从起始角到结束角
  for (let i = 0; i <= steps; i += 1) {
    const deg = startDeg + ((endDeg - startDeg) * i) / steps;
    const p = polarPoint(deg, rOuter, size);
    points.push(`${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`);
  }
  // 内弧：反向回到起始角
  for (let i = steps; i >= 0; i -= 1) {
    const deg = startDeg + ((endDeg - startDeg) * i) / steps;
    const p = polarPoint(deg, rInner, size);
    points.push(`${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`);
  }

  return `polygon(${points.join(", ")})`;
};

/** 计算光标命中的环与扇区索引 */
const resolveTarget = (
  pointer: Point,
  origin: Point,
  geo: PieGeometry,
  /** 外环起始角偏移（与当前一级扇区对齐） */
  outerOffset = 0,
): HoverTarget => {
  const dx = pointer.x - origin.x;
  const dy = pointer.y - origin.y;
  const dist = Math.hypot(dx, dy);

  if (dist < geo.hub) return { ring: "hub", index: -1 };

  const deg = angleOf(dx, dy);
  if (dist <= geo.r1) {
    return {
      ring: "inner",
      index: Math.min(L1_SECTORS - 1, Math.floor(deg / L1_ANGLE)),
    };
  }
  if (dist <= geo.r2) {
    // 外环从父扇区的起始角开始排布，这里要减去同一偏移
    const relDeg = normalizeDeg(deg - outerOffset);
    return {
      ring: "outer",
      index: Math.min(L2_SECTORS - 1, Math.floor(relDeg / L2_ANGLE)),
    };
  }
  return { ring: "none", index: -1 };
};

/** 渲染工具图标：元素 / 组件 / 字符串兜底 */
const renderIcon = (tool: Tool): React.ReactNode => {
  const icon = tool.icon;
  if (React.isValidElement(icon)) return icon;
  if (typeof icon === "function" || typeof icon === "object") {
    const Icon = icon as React.ComponentType;
    return <Icon />;
  }
  return <TeamOutlined />;
};

// 插在最后一个可见位置，保留普通项顺序以及原有的溢出计数。
const withContextTool = (items: Tool[], contextTool?: Tool): Tool[] =>
  contextTool
    ? [
        ...items.slice(0, L1_SECTORS - 1),
        contextTool,
        ...items.slice(L1_SECTORS - 1),
      ]
    : items;

const HoverMenu: React.FC<HoverMenuProps> = ({
  items,
  getContextTool,
  onClick,
}) => {
  const [contextTool, setContextTool] = useState<Tool>();
  /** 钳制后的圆盘圆心（非空表示轮盘已展开） */
  const [center, setCenter] = useState<Point | null>(null);
  /** 当前高亮的一级父项 */
  const [activeParent, setActiveParent] = useState<Tool | null>(null);
  /** 当前命中区域 */
  const [hover, setHover] = useState<HoverTarget>(EMPTY_HOVER);

  /** 手势状态（不参与渲染，避免高频 setState） */
  const gestureRef = useRef<{
    origin: Point;
    moved: boolean;
    cancelled: boolean;
    contextTool?: Tool;
  } | null>(null);
  /** 遮罩/菜单是否已激活，用于决定是否拦截 contextmenu */
  const suppressContextMenuRef = useRef(false);

  /** 钳制后的圆心：渲染、命中判定、橡皮筋起点共用同一基准 */
  const centerRef = useRef<Point | null>(null);
  /** 最近一次鼠标位置，供圆盘挂载后同步橡皮筋终点 */
  const lastPointerRef = useRef<Point>({ x: 0, y: 0 });
  const itemsRef = useRef<Tool[]>(items);
  const parentRef = useRef<Tool | null>(null);
  const hoverRef = useRef<HoverTarget>(EMPTY_HOVER);
  const geoRef = useRef<PieGeometry>(computeGeometry());
  /** 外环起始角偏移（与当前一级扇区对齐），供事件回调读取 */
  const outerOffsetRef = useRef(0);

  const bandRef = useRef<SVGLineElement>(null);
  const cursorRef = useRef<SVGCircleElement>(null);

  const baseItemsRef = useRef(items);
  baseItemsRef.current = items;
  const mergedItems = useMemo(
    () => withContextTool(items, contextTool),
    [items, contextTool],
  );
  itemsRef.current = mergedItems;

  /** 一级菜单实际渲染项（截断到 6） */
  const level1Items = mergedItems.slice(0, L1_SECTORS);
  /** 一级被截断的数量 */
  const level1Hidden = mergedItems.length - level1Items.length;
  /** 二级菜单实际渲染项（截断到 12） */
  const level2Items = useMemo(
    () => (activeParent?.children ?? []).slice(0, L2_SECTORS),
    [activeParent],
  );
  /** 二级被截断的数量 */
  const level2Hidden =
    (activeParent?.children?.length ?? 0) - level2Items.length;
  /**
   * 外环起始角：与父级一级扇区的起始角对齐，
   * 这样二级菜单会从父扇区的位置开始顺时针排布，而不是永远从正上方开始。
   */
  const outerOffset = useMemo(() => {
    if (!activeParent) return 0;
    const index = mergedItems.findIndex((item) => item.id === activeParent.id);
    return index >= 0 ? index * L1_ANGLE : 0;
  }, [activeParent, mergedItems]);
  outerOffsetRef.current = outerOffset;

  /** 更新高亮（同时写 ref，供松开时判定） */
  const applyHover = useCallback((next: HoverTarget) => {
    const prev = hoverRef.current;
    if (prev.ring === next.ring && prev.index === next.index) return;
    hoverRef.current = next;
    setHover(next);
  }, []);

  /** 设置当前父项（同时写 ref） */
  const applyParent = useCallback((parent: Tool | null) => {
    if (parentRef.current?.id === parent?.id) return;
    parentRef.current = parent;
    outerOffsetRef.current = parent
      ? itemsRef.current.indexOf(parent) * L1_ANGLE
      : 0;
    setActiveParent(parent);
  }, []);

  /** 收起并重置 */
  const reset = useCallback(() => {
    gestureRef.current = null;
    centerRef.current = null;
    parentRef.current = null;
    hoverRef.current = EMPTY_HOVER;
    setCenter(null);
    setContextTool(undefined);
    setActiveParent(null);
    setHover(EMPTY_HOVER);
  }, []);

  /**
   * 圆盘挂载后把橡皮筋起点对齐到钳制圆心，并补一次终点，
   * 避免激活事件早于 DOM 提交导致首帧连线停留在圆心。
   */
  useLayoutEffect(() => {
    if (!center) return;
    bandRef.current?.setAttribute("x1", String(center.x));
    bandRef.current?.setAttribute("y1", String(center.y));
    const p = lastPointerRef.current;
    bandRef.current?.setAttribute("x2", String(p.x));
    bandRef.current?.setAttribute("y2", String(p.y));
    cursorRef.current?.setAttribute("cx", String(p.x));
    cursorRef.current?.setAttribute("cy", String(p.y));
  }, [center]);

  /** 直接写 DOM 更新橡皮筋，避免每帧 React 重渲染 */
  const updateBand = useCallback((x: number, y: number) => {
    bandRef.current?.setAttribute("x2", String(x));
    bandRef.current?.setAttribute("y2", String(y));
    cursorRef.current?.setAttribute("cx", String(x));
    cursorRef.current?.setAttribute("cy", String(y));
  }, []);

  /** 依据光标更新高亮与外环 */
  const updateHover = useCallback(
    (x: number, y: number) => {
      const c = centerRef.current;
      if (!c) return;
      const target = resolveTarget(
        { x, y },
        c,
        geoRef.current,
        outerOffsetRef.current,
      );
      applyHover(target);

      if (target.ring === "inner") {
        const tool = itemsRef.current[target.index];
        if (tool?.children?.length) {
          applyParent(tool);
        } else {
          applyParent(null);
        }
      } else if (target.ring === "hub") {
        applyParent(null);
      }
      // outer：保持当前父项，允许光标从内环移到外环继续选择
    },
    [applyHover, applyParent],
  );

  /** 松开右键：结算选择 */
  const finish = useCallback(
    (x: number, y: number) => {
      const c = centerRef.current;
      const g = gestureRef.current;
      if (!c || !g) return;

      if (!g.cancelled) {
        const target = resolveTarget(
          { x, y },
          c,
          geoRef.current,
          outerOffsetRef.current,
        );
        if (target.ring === "outer") {
          const child = parentRef.current?.children?.[target.index];
          if (child) onClick?.(child);
        } else if (target.ring === "inner") {
          const tool = itemsRef.current[target.index];
          // 有子项的一级扇区只负责展开，不在松开时执行
          if (tool && !tool.children?.length) onClick?.(tool);
        }
      }

      suppressContextMenuRef.current = g.moved;
      // 部分平台在 mouseup 之后才派发 contextmenu，这里多保留一小段时间再解除拦截
      window.setTimeout(() => {
        suppressContextMenuRef.current = false;
      }, 400);
      reset();
    },
    [onClick, reset],
  );

  // 全局手势监听
  useEffect(() => {
    geoRef.current = computeGeometry();

    const handleMouseDown = (event: MouseEvent) => {
      // 仅响应右键按下
      if (event.button !== 2) return;
      gestureRef.current = {
        origin: { x: event.clientX, y: event.clientY },
        moved: false,
        cancelled: false,
        contextTool: getContextTool?.(event),
      };
    };

    const handleMouseMove = (event: MouseEvent) => {
      const g = gestureRef.current;
      if (!g) return;

      const dx = event.clientX - g.origin.x;
      const dy = event.clientY - g.origin.y;

      if (!g.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;

      if (!g.moved) {
        // 越过阈值 → 以按下点为期望圆心展开轮盘；
        // 靠近视口边缘时把圆心向内钳制，保证两层圆盘都完整可见。
        g.moved = true;
        geoRef.current = computeGeometry();
        const clampedCenter = computeCenter(g.origin, geoRef.current);
        centerRef.current = clampedCenter;
        // 首个越阈值事件可能直接落在扇区上，命中和渲染必须使用同一列表。
        itemsRef.current = withContextTool(baseItemsRef.current, g.contextTool);
        setContextTool(g.contextTool);
        setCenter(clampedCenter);
      }

      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      updateBand(event.clientX, event.clientY);
      updateHover(event.clientX, event.clientY);
    };

    const handleMouseUp = (event: MouseEvent) => {
      if (event.button !== 2) return;
      const g = gestureRef.current;
      if (!g) return;
      if (!g.moved) {
        // 只是右键点击，不介入，交还给浏览器
        gestureRef.current = null;
        return;
      }
      finish(event.clientX, event.clientY);
    };

    // 轮盘激活期间阻止页面右键菜单
    const handleContextMenu = (event: MouseEvent) => {
      if (!suppressContextMenuRef.current && !gestureRef.current?.moved) return;
      event.preventDefault();
      event.stopPropagation();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!gestureRef.current) return;
      gestureRef.current.cancelled = true;
      reset();
    };

    const handleBlur = () => {
      if (gestureRef.current) reset();
    };

    window.addEventListener("mousedown", handleMouseDown, true);
    window.addEventListener("mousemove", handleMouseMove, true);
    window.addEventListener("mouseup", handleMouseUp, true);
    window.addEventListener("contextmenu", handleContextMenu, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("mousedown", handleMouseDown, true);
      window.removeEventListener("mousemove", handleMouseMove, true);
      window.removeEventListener("mouseup", handleMouseUp, true);
      window.removeEventListener("contextmenu", handleContextMenu, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
    };
  }, [finish, getContextTool, reset, updateBand, updateHover]);

  if (!center) return null;

  const geo = geoRef.current;
  const half = geo.size / 2;

  /** 扇区渲染信息（startOffset 用于让外环与父扇区对齐） */
  const renderSector = (
    index: number,
    sectorAngle: number,
    ring: "l1" | "l2",
    tool: Tool | undefined,
    startOffset = 0,
  ) => {
    const start = startOffset + index * sectorAngle;
    const end = start + sectorAngle;
    const isInner = ring === "l1";
    const rInner = isInner ? geo.hub : geo.r1;
    const rOuter = isInner ? geo.r1 : geo.r2;
    const isActive =
      hover.ring === (isInner ? "inner" : "outer") && hover.index === index;
    const contentPos = polarPoint(
      start + sectorAngle / 2,
      (rInner + rOuter) / 2,
      geo.size,
    );

    return (
      <div
        key={`${ring}-${index}`}
        className={[
          "pie-sector",
          `pie-sector--${ring}`,
          isActive ? "is-active" : "",
          tool ? "" : "is-empty",
        ]
          .filter(Boolean)
          .join(" ")}
        style={{
          clipPath: sectorClipPath(start, end, rInner, rOuter, geo.size),
        }}
        role={tool ? "menuitem" : undefined}
        aria-label={tool?.label}
        aria-hidden={tool ? undefined : true}
      >
        {tool && (
          <div
            className="pie-sector__content"
            style={{ left: contentPos.x, top: contentPos.y }}
          >
            <span className="pie-sector__icon">{renderIcon(tool)}</span>
            <span className="pie-sector__label">{tool.label}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="pie-root">
      {/* 橡皮筋：起点为钳制后的圆心，终点实时指向光标 */}
      <svg className="pie-band" aria-hidden="true">
        <line
          ref={bandRef}
          className="pie-band__line"
          x1={center.x}
          y1={center.y}
          x2={center.x}
          y2={center.y}
        />
        <circle
          ref={cursorRef}
          className="pie-band__cursor"
          cx={center.x}
          cy={center.y}
          r={4}
        />
      </svg>

      {/* 圆盘（圆心经边缘钳制，两层均在视口内） */}
      <div
        className="pie-disc"
        role="menu"
        aria-label="工具轮盘"
        style={{
          left: center.x - half,
          top: center.y - half,
          width: geo.size,
          height: geo.size,
        }}
      >
        {/* 内环：一级菜单 */}
        {Array.from({ length: L1_SECTORS }, (_, i) =>
          renderSector(i, L1_ANGLE, "l1", level1Items[i]),
        )}

        {/* 外环：二级菜单（从父扇区起始角开始排布） */}
        {activeParent &&
          Array.from({ length: L2_SECTORS }, (_, i) =>
            renderSector(i, L2_ANGLE, "l2", level2Items[i], outerOffset),
          )}

        {/* 环线与分隔线 */}
        <svg
          className="pie-lines"
          width={geo.size}
          height={geo.size}
          aria-hidden="true"
        >
          <circle className="pie-ring" cx={half} cy={half} r={geo.r1} />
          <circle className="pie-ring" cx={half} cy={half} r={geo.r2} />
          <circle className="pie-ring" cx={half} cy={half} r={geo.hub} />
          {Array.from({ length: L1_SECTORS }, (_, i) => {
            const p = polarPoint(i * L1_ANGLE, geo.r1, geo.size);
            return (
              <line
                key={`l1-${i}`}
                className="pie-divider"
                x1={half}
                y1={half}
                x2={p.x}
                y2={p.y}
              />
            );
          })}
          {Array.from({ length: L2_SECTORS }, (_, i) => {
            // 外环分隔线同样跟随父扇区起始角，保持与扇区边界一致
            const deg = outerOffset + i * L2_ANGLE;
            const a = polarPoint(deg, geo.r2, geo.size);
            const b = polarPoint(deg, geo.r1, geo.size);
            return (
              <line
                key={`l2-${i}`}
                className="pie-divider pie-divider--outer"
                x1={b.x}
                y1={b.y}
                x2={a.x}
                y2={a.y}
              />
            );
          })}
        </svg>

        {/* 中心孔 */}
        <div
          className="pie-hub"
          style={{ width: geo.hub * 2, height: geo.hub * 2 }}
        >
          {activeParent ? (
            <span className="pie-hub__label">{activeParent.label}</span>
          ) : (
            <span className="pie-hub__hint">移动到扇区</span>
          )}
          {(level1Hidden > 0 || level2Hidden > 0) && (
            <span className="pie-hub__more">
              还有 {activeParent ? level2Hidden : level1Hidden} 项
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default HoverMenu;
