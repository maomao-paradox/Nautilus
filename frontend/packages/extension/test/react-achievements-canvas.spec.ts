/**
 * @file test/react-achievements-canvas.spec.ts
 * @description 成就展厅虚拟画布纯函数层单测：
 *   - 可见范围计算（虚拟滚动核心）
 *   - 可视 cell 数量受范围约束（不渲染远处 → 性能保证）
 *   - 真实成就锚定位置 vs 占位刻章
 *   - 占位刻章哈希稳定性
 */
import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_DEFINITIONS } from "@nightingale/services/achievements/catalog";
import {
  BADGE_H,
  BADGE_W,
  CELL_H,
  CELL_W,
  HEX_GAP,
  ROW_OFFSET_X,
  buildVisibleCells,
  computeVisibleRange,
  cubicBezierEasing,
  getCellBadge,
  inertiaCameraDelta,
  initialCameraForViewport,
  smoothApproach,
} from "@nightingale/pages/options/views/achievementCanvas";

describe("computeVisibleRange 可见范围", () => {
  it("视口左上角在原点时，范围从 0 开始覆盖可视列/行", () => {
    const range = computeVisibleRange(0, 0, 300, 300, 0);
    // 由节距常量推导，避免硬编码随几何调整失效
    expect(range.colStart).toBe(Math.floor(0 / CELL_W) - 0);
    expect(range.colEnd).toBe(Math.ceil(300 / CELL_W) + 0);
    expect(range.rowStart).toBe(Math.floor(0 / CELL_H) - 0);
    expect(range.rowEnd).toBe(Math.ceil(300 / CELL_H) + 0);
  });

  it("overscan 缓冲圈向四周各扩一圈", () => {
    const range = computeVisibleRange(0, 0, 300, 300, 1);
    expect(range.colStart).toBe(Math.floor(0 / CELL_W) - 1);
    expect(range.colEnd).toBe(Math.ceil(300 / CELL_W) + 1);
    expect(range.rowStart).toBe(Math.floor(0 / CELL_H) - 1);
    expect(range.rowEnd).toBe(Math.ceil(300 / CELL_H) + 1);
  });

  it("相机为负时，范围包含负索引（世界无边界）", () => {
    const range = computeVisibleRange(-1000, -1000, 300, 300, 0);
    expect(range.colStart).toBeLessThan(0);
    expect(range.rowStart).toBeLessThan(0);
    expect(range.colEnd).toBeLessThan(0); // 整个视口还在负坐标区
  });

  it("视口尺寸非法时退化为 1，避免除以零 / 空范围", () => {
    const range = computeVisibleRange(0, 0, 0, 0, 0);
    expect(range.colEnd - range.colStart).toBeGreaterThanOrEqual(0);
    expect(range.rowEnd - range.rowStart).toBeGreaterThanOrEqual(0);
  });
});

describe("buildVisibleCells 虚拟渲染数量", () => {
  it("生成的 cell 数量 = 列数 × 行数，严格受可见范围约束", () => {
    const range = computeVisibleRange(0, 0, 800, 600, 1);
    const cells = buildVisibleCells(range);
    const expectedCols = range.colEnd - range.colStart + 1;
    const expectedRows = range.rowEnd - range.rowStart + 1;
    expect(cells).toHaveLength(expectedCols * expectedRows);
  });

  it("即使给超大视口，渲染数量也有上限（虚拟滚动性能保障）", () => {
    const range = computeVisibleRange(0, 0, 4000, 4000, 1);
    const cells = buildVisibleCells(range);
    const expectedCols = range.colEnd - range.colStart + 1;
    const expectedRows = range.rowEnd - range.rowStart + 1;
    // 数量严格等于可见范围，且有限而非「无限」
    expect(cells).toHaveLength(expectedCols * expectedRows);
    expect(cells.length).toBeLessThan(5000);
    expect(cells.length).toBeGreaterThan(100);
  });

  it("范围外的坐标不会出现在渲染结果中", () => {
    // 用显式小范围，断言不随节距常量变化而失效
    const range = { colStart: 0, colEnd: 2, rowStart: 0, rowEnd: 2 };
    const cells = buildVisibleCells(range);
    const keys = new Set(cells.map((c) => c.key));
    expect(keys.has("0-0")).toBe(true);
    expect(keys.has("2-2")).toBe(true);
    // 范围外
    expect(keys.has("3-0")).toBe(false);
    expect(keys.has("0-3")).toBe(false);
    expect(keys.has("100-100")).toBe(false);
  });
});

describe("getCellBadge 真实 vs 占位", () => {
  it("row=0 的前 N 列为真实成就，名称与目录一致", () => {
    ACHIEVEMENT_DEFINITIONS.forEach((definition, index) => {
      const cell = getCellBadge(index, 0);
      expect(cell.real).toBe(true);
      expect(cell.name).toBe(definition.name);
      expect(cell.key).toBe(`0-${index}`);
    });
  });

  it("row=0 超出真实数量与图片锚点的列为占位刻章", () => {
    // col=5,6 为图片章锚点，取 col=7 验证占位逻辑
    const cell = getCellBadge(7, 0);
    expect(cell.real).toBe(false);
    expect(cell.unlocked).toBe(false);
    expect(cell.image).toBeUndefined();
    expect(cell.name).toMatch(/^未铭之章/);
  });

  it("图片章锚点（col=5,6）渲染真实 PNG 素材且常驻镀层", () => {
    const zaiyi = getCellBadge(5, 0);
    const l2c3 = getCellBadge(6, 0);
    expect(zaiyi.image).toBeTruthy();
    expect(zaiyi.unlocked).toBe(true);
    expect(zaiyi.real).toBe(true);
    expect(zaiyi.name).toMatch(/与灾异同行/);
    expect(l2c3.image).toBeTruthy();
    expect(l2c3.name).toMatch(/L2/);
  });

  it("非原点区域全部为占位", () => {
    const cell = getCellBadge(0, 1);
    expect(cell.real).toBe(false);
    expect(cell.name).toMatch(/^未铭之章/);
  });

  it("相同坐标两次取值稳定（哈希一致，不闪烁）", () => {
    const a = getCellBadge(42, -7);
    const b = getCellBadge(42, -7);
    expect(a.name).toBe(b.name);
    expect(a.icon).toBe(b.icon);
    expect(a.rarity).toBe(b.rarity);
  });

  it("不同坐标通常得到不同占位代号", () => {
    const names = new Set(
      [0, 1, 2, 3, 4, 5].map((col) => getCellBadge(col, 3).name),
    );
    // 哈希分布下 6 个相邻格大概率不全相同
    expect(names.size).toBeGreaterThan(1);
  });

  it("unlocked 映射正确传递给真实章", () => {
    const unlocked = getCellBadge(0, 0, { "first-contact": { unlockedAt: 1 } });
    expect(unlocked.unlocked).toBe(true);
    const locked = getCellBadge(0, 0, {});
    expect(locked.unlocked).toBe(false);
  });
});

describe("initialCameraForViewport 初始居中", () => {
  it("把真实成就区域中心对准视口中心", () => {
    const cam = initialCameraForViewport(800, 600);
    const centerCol = (ACHIEVEMENT_DEFINITIONS.length - 1) / 2;
    // row=0 偶数行无偏移，中心 x = centerCol * CELL_W → 相机使它落在视口中心
    expect(cam.x).toBeCloseTo(centerCol * CELL_W - 400, 5);
    // row=0 中心 y = 0 → 对准视口垂直中心
    expect(cam.y).toBeCloseTo(-300, 5);
  });
});

describe("蜂窝密铺几何不变式", () => {
  it("六边形为正六边形：高 = 宽 × 2/√3", () => {
    expect(BADGE_H).toBeCloseTo((BADGE_W * 2) / Math.sqrt(3), 6);
  });

  it("节距与间距一致：水平 = 宽+gap，垂直 = 高×3/4+gap，错位 = 半节距", () => {
    expect(CELL_W).toBeCloseTo(BADGE_W + HEX_GAP, 6);
    expect(CELL_H).toBeCloseTo(BADGE_H * 0.75 + HEX_GAP, 6);
    expect(ROW_OFFSET_X).toBeCloseTo(CELL_W / 2, 6);
  });

  it("偶数行无横向偏移，奇数行右移半个节距（蜂窝错位）", () => {
    const even = getCellBadge(3, 0); // row 0 偶
    const odd = getCellBadge(3, 1); // row 1 奇
    expect(even.x).toBeCloseTo(3 * CELL_W, 6);
    expect(odd.x).toBeCloseTo(3 * CELL_W + ROW_OFFSET_X, 6);
  });

  it("负行号同样按奇偶错位（上下对称）", () => {
    const negOdd = getCellBadge(0, -1); // row -1 奇
    expect(negOdd.x).toBeCloseTo(0 * CELL_W + ROW_OFFSET_X, 6);
    const negEven = getCellBadge(0, -2); // row -2 偶
    expect(negEven.x).toBeCloseTo(0 * CELL_W, 6);
  });

  it("同行相邻六边形中心距 = 水平节距（间距一致）", () => {
    const a = getCellBadge(0, 0);
    const b = getCellBadge(1, 0);
    expect(b.x - a.x).toBeCloseTo(CELL_W, 6);
  });

  it("相邻两行中心垂直距 = 垂直节距（咬合，行高上移）", () => {
    const a = getCellBadge(0, 0);
    const b = getCellBadge(0, 1);
    expect(b.y - a.y).toBeCloseTo(CELL_H, 6);
    // 咬合：垂直节距小于六边形高（否则会留缝而非密铺）
    expect(CELL_H).toBeLessThan(BADGE_H);
  });
});

describe("inertiaCameraDelta 惯性方向不变式", () => {
  // 渲染规则：screenX = worldX - camX → 相机左移（camX 减小）内容右移。
  // 故惯性必须满足 Δcam = -Δpointer，方向才与拖拽连贯。
  it("指针向右甩（vx>0）→ 相机位移 x<0（内容继续向右）", () => {
    const d = inertiaCameraDelta(0.5, 0, 16);
    expect(d.x).toBeLessThan(0);
    expect(d.x).toBeCloseTo(-0.5 * 16, 6);
  });

  it("指针向左甩（vx<0）→ 相机位移 x>0（内容继续向左）", () => {
    const d = inertiaCameraDelta(-0.3, 0, 16);
    expect(d.x).toBeGreaterThan(0);
  });

  it("指针向下甩（vy>0）→ 相机位移 y<0（内容继续向下）", () => {
    const d = inertiaCameraDelta(0, 0.4, 16);
    expect(d.y).toBeLessThan(0);
  });

  it("位移大小 = 速度 × 帧时长，与拖拽同量纲", () => {
    const d = inertiaCameraDelta(0.2, -0.2, 10);
    expect(Math.abs(d.x)).toBeCloseTo(0.2 * 10, 6);
    expect(Math.abs(d.y)).toBeCloseTo(0.2 * 10, 6);
  });
});

describe("cubicBezierEasing 贝塞尔缓动", () => {
  it("端点固定：ease(0)=0，ease(1)=1", () => {
    const ease = cubicBezierEasing(0.25, 0.1, 0.25, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
  });

  it("越界输入被钳制到端点", () => {
    const ease = cubicBezierEasing(0.25, 0.1, 0.25, 1);
    expect(ease(-0.5)).toBe(0);
    expect(ease(1.5)).toBe(1);
  });

  it("线性贝塞尔（0,0,1,1）≈ 恒等映射", () => {
    const ease = cubicBezierEasing(0, 0, 1, 1);
    for (const x of [0, 0.25, 0.5, 0.75, 1]) {
      expect(ease(x)).toBeCloseTo(x, 4);
    }
  });

  it("ease-out 曲线在中段 y > x（快起慢停）", () => {
    const ease = cubicBezierEasing(0.22, 1, 0.36, 1);
    expect(ease(0.3)).toBeGreaterThan(0.3);
    expect(ease(0.5)).toBeGreaterThan(0.5);
    // 单调不减
    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const y = ease(i / 20);
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = y;
    }
  });
});

describe("smoothApproach 平滑逼近", () => {
  it("已等于目标时直接返回目标（无浮点漂移）", () => {
    expect(smoothApproach(5, 5, 16)).toBe(5);
  });

  it("朝目标方向移动，且不超调（保形：不越过目标）", () => {
    const next = smoothApproach(0, 100, 16);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThanOrEqual(100);
  });

  it("反向同样逼近目标", () => {
    const next = smoothApproach(100, 0, 16);
    expect(next).toBeLessThan(100);
    expect(next).toBeGreaterThanOrEqual(0);
  });

  it("帧率无关：相同累计时间推进量相近", () => {
    // 以 60fps 走 10 帧 vs 以 30fps 走 5 帧，总时长均 ~160ms
    let a = 0;
    for (let i = 0; i < 10; i++) a = smoothApproach(a, 100, 16);
    let b = 0;
    for (let i = 0; i < 5; i++) b = smoothApproach(b, 100, 32);
    expect(a).toBeCloseTo(b, 0); // 容差 1px，证明帧率无关
  });

  it("tau 越小跟随越紧（同时间内更接近目标）", () => {
    const tight = smoothApproach(0, 100, 16, 20);
    const loose = smoothApproach(0, 100, 16, 400);
    expect(tight).toBeGreaterThan(loose);
  });
});
