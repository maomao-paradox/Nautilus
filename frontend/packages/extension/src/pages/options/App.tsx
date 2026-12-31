/**
 * @file src/pages/options/App.tsx
 * @description Options 页面 React 根组件。
 */
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  CSSProperties,
  ComponentType,
  lazy,
  Suspense,
  LazyExoticComponent,
} from "react";
import GlassCursor from "@shared/components/cursors/GlassCursor";
import PanelNav, {
  DIRECTION_OFFSETS,
  Panel,
  PanelBase,
  PanelNavs,
} from "./layout/PanelNav";
import { STARSHIP_MODULES, StarshipPanelId } from "./views/starshipModules";
import Static404 from "@shared/components/Static404";
import ContentScriptDomainConfig from "./views/ContentScriptDomainConfig";
import ErrorMonitorConfig from "./views/ErrorMonitorConfig";
import BrowserVarView from "./views/BrowserVarView";
import AdBlockRulesView from "./views/AdBlockRulesView";
import AITerminalView from "./views/AITerminalView";
import KnowledgeGraphView from "./views/KnowledgeGraphView";
import MemoryManagerView from "./views/MemoryManagerView";
import UserOption from "./views/UserOption";
import McpToolsView from "./views/McpToolsView";
import AchievementsView from "./views/AchievementsView";
import "./views/options-views.scss";
import "./views/achievement-view.scss";

// 懒加载组件
const HeroSection = lazy(() => import("./views/HeroSection"));
// const ContentScriptDomainConfig = lazy(() => import('@nightingale/pages/options/views/ContentScriptDomainConfig'));
// const UserOption = lazy(() => import('@nightingale/pages/options/views/UserOption'));
// const ErrorMonitorConfig = lazy(() => import('@nightingale/pages/options/views/ErrorMonitorConfig'));
// const BrowserVarView = lazy(() => import('@nightingale/pages/options/views/BrowserVarView'));
// const XHRuleOption = lazy(() => import('@nightingale/pages/options/views/XHRuleOption'));
// const AITerminalView = lazy(() => import('@nightingale/pages/options/views/AITerminalView'));
// const KnowledgeGraphView = lazy(() => import('@nightingale/pages/options/views/KnowledgeGraphView'));
// const TacticalOverview = lazy(() => import('@nightingale/pages/options/views/TacticalOverview'));

type PerformanceLevel = "low" | "medium" | "high";

const PERFORMANCE_BODY_CLASSES = [
  "options-performance-low",
  "options-performance-medium",
  "options-performance-high",
] as const;

const componentMap: Record<
  StarshipPanelId,
  ComponentType | LazyExoticComponent<React.FC<any>>
> = {
  main: HeroSection,
  top: ErrorMonitorConfig,
  "top-left": AdBlockRulesView,
  "top-right": MemoryManagerView,
  left: AchievementsView,
  right: McpToolsView,
  bottom: ContentScriptDomainConfig,
  "bottom-left": KnowledgeGraphView,
  "bottom-right": AITerminalView,
};

const createBasePanels = (): Record<StarshipPanelId, PanelBase> => {
  return STARSHIP_MODULES.reduce(
    (acc, module) => {
      acc[module.id] = {
        xPos: module.position.x,
        yPos: module.position.y,
        page: componentMap[module.id] || Static404,
        title: module.title,
        meta: module,
      };
      return acc;
    },
    {} as Record<StarshipPanelId, PanelBase>,
  );
};

const buildPanels = (): Record<string, Panel> => {
  const basePanels = createBasePanels();
  const entries = Object.entries(basePanels) as [string, PanelBase][];

  return entries.reduce(
    (acc, [key, panel]) => {
      const navs = Object.entries(DIRECTION_OFFSETS).reduce(
        (navAcc, [direction, offset]) => {
          //@ts-ignore
          navAcc[direction] = entries.some(
            ([, candidate]) =>
              candidate.xPos === panel.xPos + offset.x &&
              candidate.yPos === panel.yPos + offset.y,
          );
          return navAcc;
        },
        {} as PanelNavs,
      );

      acc[key] = {
        ...panel,
        navs,
      };
      return acc;
    },
    {} as Record<string, Panel>,
  );
};

const normalizePerformanceLevel = (value: unknown): PerformanceLevel => {
  return value === "low" || value === "medium" || value === "high"
    ? value
    : "high";
};

const canUseChromeStorage = () =>
  typeof chrome !== "undefined" && !!chrome.storage?.local;

const readPerformanceLevel = async (): Promise<PerformanceLevel> => {
  if (!canUseChromeStorage()) {
    return normalizePerformanceLevel(
      localStorage.getItem("mria_options_performance_mode"),
    );
  }

  try {
    const snapshot = await chrome.storage.local.get("extensionSettings");
    const settings = snapshot.extensionSettings as
      | { performanceMode?: unknown }
      | undefined;
    return normalizePerformanceLevel(settings?.performanceMode);
  } catch (error) {
    console.warn("[options] Failed to load performance mode:", error);
    return normalizePerformanceLevel(
      localStorage.getItem("mria_options_performance_mode"),
    );
  }
};

const App = () => {
  const [performanceLevel, setPerformanceLevel] =
    useState<PerformanceLevel>("high");

  const panels = buildPanels();

  useEffect(() => {
    let disposed = false;

    const applyPerformanceClass = (level: PerformanceLevel) => {
      if (disposed) {
        return;
      }

      setPerformanceLevel(level);
      document.body.classList.add("options-page-body");
      PERFORMANCE_BODY_CLASSES.forEach((className) =>
        document.body.classList.remove(className),
      );
      document.body.classList.add(`options-performance-${level}`);
      localStorage.setItem("mria_options_performance_mode", level);
    };

    void readPerformanceLevel().then(applyPerformanceClass);

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local" || !changes.extensionSettings) {
        return;
      }
      const nextSettings = changes.extensionSettings.newValue as
        | { performanceMode?: unknown }
        | undefined;
      applyPerformanceClass(
        normalizePerformanceLevel(nextSettings?.performanceMode),
      );
    };

    if (canUseChromeStorage()) {
      chrome.storage.onChanged.addListener(handleStorageChange);
    }

    return () => {
      disposed = true;
      document.body.classList.remove("options-page-body");
      PERFORMANCE_BODY_CLASSES.forEach((className) =>
        document.body.classList.remove(className),
      );
      if (canUseChromeStorage()) {
        chrome.storage.onChanged.removeListener(handleStorageChange);
      }
    };
  }, []);

  return (
    <main className={`options-page options-page--${performanceLevel}`}>
      {performanceLevel === "high" ? <GlassCursor /> : null}
      <PanelNav shipModules={panels}>
        <HeroSection />
      </PanelNav>
    </main>
  );
};

export default App;
