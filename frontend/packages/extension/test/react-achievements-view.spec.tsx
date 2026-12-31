/**
 * @file test/react-achievements-view.spec.tsx
 * @description 成就展厅 AchievementsView（无限虚拟画布）单测：
 *   - 初始相机居中到真实成就区域，真实章 + 占位章同时可见
 *   - 虚拟滚动：仅渲染有限数量刻章，远处 cell 不进入 DOM
 *   - 点击刻章展开铭文详情
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** 控制成就订阅回调的桩 */
const mocks = vi.hoisted(() => ({
  subscribers: new Set<(snapshot: unknown) => void>(),
}));

vi.mock("@nightingale/services/achievements/service", () => ({
  ACHIEVEMENTS_STORAGE_KEY: "kria-nove:achievements:v1",
  achievements: {
    subscribe: (cb: (snapshot: unknown) => void) => {
      mocks.subscribers.add(cb);
      cb(makeSnapshot([])); // 订阅即回传一版空快照
      return () => {
        mocks.subscribers.delete(cb);
      };
    },
  },
}));

import AchievementsView from "@nightingale/pages/options/views/AchievementsView";
import {
  ACHIEVEMENT_DEFINITIONS,
  createInitialAchievementState,
} from "@nightingale/services/achievements/catalog";
import { getAchievementProgress } from "@nightingale/services/achievements/catalog";
import type { AchievementState } from "@nightingale/services/achievements/types";

/** 构造成就快照 */
const makeSnapshot = (unlockedIds: string[]) => {
  const state: AchievementState = {
    ...createInitialAchievementState(),
    unlocked: Object.fromEntries(unlockedIds.map((id) => [id, { unlockedAt: 1 }])),
  };
  return {
    state,
    definitions: [...ACHIEVEMENT_DEFINITIONS],
    progress: getAchievementProgress(state),
  };
};

/** 向订阅者推送快照（包进 act 以消除 React 状态更新警告） */
const emit = (unlockedIds: string[]) => {
  const snapshot = makeSnapshot(unlockedIds);
  act(() => {
    mocks.subscribers.forEach((cb) => cb(snapshot));
  });
};

/** 模拟视口尺寸（组件用 ResizeObserver 读取 contentRect） */
const stubViewport = (w: number, h: number) => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      cb: (entries: Array<{ contentRect: { width: number; height: number } }>) => void;
      constructor(
        cb: (entries: Array<{ contentRect: { width: number; height: number } }>) => void,
      ) {
        this.cb = cb;
      }
      observe() {
        this.cb([{ contentRect: { width: w, height: h } }]);
      }
      unobserve() {}
      disconnect() {}
    },
  );
};

describe("AchievementsView 无限虚拟画布", () => {
  beforeEach(() => {
    mocks.subscribers.clear();
    stubViewport(800, 600);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("初始居中渲染真实成就与占位刻章", async () => {
    render(<AchievementsView autoPan={false} />);

    // 真实章应出现在视口中
    expect(await screen.findByText("初次接触")).toBeTruthy();
    expect(screen.getByText("频谱收藏家")).toBeTruthy();

    // 至少存在占位章（findAllByText，因为同一时刻有多个未铭之章）
    const phantoms = await screen.findAllByText(/^未铭之章/);
    expect(phantoms.length).toBeGreaterThan(0);
  });

  it("虚拟滚动只渲染有限数量的刻章（不渲染整个无限世界）", async () => {
    render(<AchievementsView autoPan={false} />);
    await screen.findByText("初次接触");

    const badges = document.querySelectorAll(".engraved-badge");
    // 800x600 视口 + 缓冲圈，约 8~10 列 × 6~8 行；关键是数量有限而非无限
    expect(badges.length).toBeGreaterThan(5);
    expect(badges.length).toBeLessThan(100);
  });

  it("远处的刻章不会被渲染进 DOM", async () => {
    render(<AchievementsView autoPan={false} />);
    await screen.findByText("初次接触");

    // 初始相机居中真实区（row≈0），row=50 远在视口之外
    expect(document.querySelector('[data-key="50-0"]')).toBeFalsy();
    expect(document.querySelector('[data-key="0-50"]')).toBeFalsy();
    expect(document.querySelector('[data-key="-50--50"]')).toBeFalsy();
  });

  it("点击刻章展开铭文详情，再次点击关闭", async () => {
    render(<AchievementsView autoPan={false} />);
    const badge = await screen.findByText("初次接触");
    expect(document.querySelector(".achievements-view__detail")).toBeFalsy();

    fireEvent.click(badge);
    await waitFor(() => {
      expect(document.querySelector(".achievements-view__detail")).toBeTruthy();
    });

    fireEvent.click(badge);
    expect(document.querySelector(".achievements-view__detail")).toBeFalsy();
  });

  it("解锁状态变化时真实章切换镀层/素胚态", async () => {
    render(<AchievementsView autoPan={false} />);
    await screen.findByText("初次接触");

    // 初始：图片章（示例素材）常驻镀层，真实章均未解锁
    const platedBefore = document.querySelectorAll(".engraved-badge.is-plated").length;

    // 推送解锁事件 → 真实章「初次接触」镀层，镀层数应增加
    emit(["first-contact"]);
    await waitFor(() => {
      const platedAfter = document.querySelectorAll(".engraved-badge.is-plated").length;
      expect(platedAfter).toBeGreaterThan(platedBefore);
    });
  });
});
