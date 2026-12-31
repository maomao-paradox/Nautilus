export enum StarshipPanelId {
  Main = "main",
  Top = "top",
  TopLeft = "top-left",
  TopRight = "top-right",
  Left = "left",
  Right = "right",
  Bottom = "bottom",
  BottomLeft = "bottom-left",
  BottomRight = "bottom-right",
}

export enum StarshipStatus {
  Online = "online",
  Warning = "warning",
  Standby = "standby",
}

export interface ModuleTelemetry {
  status: StarshipStatus;
  headline: string;
  detail: string;
  metric: string;
}

export interface OverviewNode {
  anchor: {
    x: number;
    y: number;
  };
  lineEnd: {
    x: number;
    y: number;
  };
  card: {
    x: number;
    y: number;
    align: "left" | "center" | "right";
  };
}

export interface StarshipModuleMeta {
  id: StarshipPanelId;
  glyph: string;
  title: string;
  code: string;
  section: string;
  description: string;
  position: {
    x: number;
    y: number;
  };
  defaultTelemetry: ModuleTelemetry;
  overview?: OverviewNode;
  component?: React.ReactNode;
}

export interface StarshipModuleState extends StarshipModuleMeta {
  telemetry: ModuleTelemetry;
}

export const STARSHIP_STATUS_TEXT: Record<StarshipStatus, string> = {
  online: "在线",
  warning: "警戒",
  standby: "待命",
};

export const STARSHIP_STATUS_TINT: Record<StarshipStatus, string> = {
  online: "#69b7ff",
  warning: "#ff6262",
  standby: "#7af7d0",
};

export const STARSHIP_MODULES: StarshipModuleMeta[] = [
  {
    id: StarshipPanelId.Main,
    glyph: "CMD",
    title: "指挥中心",
    code: "Bridge Core",
    section: "Deck-00",
    description: "汇总全舰模块状态，并作为星舰终端的统一调度入口。",
    position: { x: 0, y: 0 },
    defaultTelemetry: {
      status: StarshipStatus.Online,
      headline: "舰桥链路稳定",
      detail: "等待各舱段回传状态数据",
      metric: "07/07",
    },
  },
  {
    id: StarshipPanelId.Top,
    glyph: "MON",
    title: "哨兵监控",
    code: "Sentinel Watch",
    section: "Deck-01",
    description: "异常监控、告警节流与白黑名单控制舱。",
    position: { x: 0, y: 1 },
    defaultTelemetry: {
      status: StarshipStatus.Standby,
      headline: "异常监控待命",
      detail: "尚未加载 WebSocket 回传参数",
      metric: "OFF",
    },
    overview: {
      anchor: { x: 500, y: 238 },
      lineEnd: { x: 500, y: 132 },
      card: { x: 500, y: 52, align: "center" },
    },
  },
  {
    id: StarshipPanelId.TopLeft,
    glyph: "ADB",
    title: "广告拦截",
    code: "Ad Shield",
    section: "Deck-02",
    description: "查看各站点已保存的广告拦截规则，可编辑拦截效果或删除规则。",
    position: { x: -1, y: 1 },
    defaultTelemetry: {
      status: StarshipStatus.Standby,
      headline: "尚未配置拦截规则",
      detail: "在页面右键选择广告拦截即可添加规则",
      metric: "00",
    },
    overview: {
      anchor: { x: 398, y: 286 },
      lineEnd: { x: 274, y: 186 },
      card: { x: 90, y: 116, align: "left" },
    },
  },
  {
    id: StarshipPanelId.TopRight,
    glyph: "VAR",
    title: "观测台",
    code: "Telemetry Lab",
    section: "Deck-03",
    description: "读取当前页面变量并执行定向修改的观测舱。",
    position: { x: 1, y: 1 },
    defaultTelemetry: {
      status: StarshipStatus.Online,
      headline: "浏览器遥测正常",
      detail: "可直接连通当前活动标签页",
      metric: "LIVE",
    },
    overview: {
      anchor: { x: 602, y: 286 },
      lineEnd: { x: 726, y: 186 },
      card: { x: 910, y: 116, align: "right" },
    },
  },
  {
    id: StarshipPanelId.Left,
    glyph: "ACH",
    title: "成就展厅",
    code: "Engraved Hall",
    section: "Deck-04",
    description: "以蚀刻章形式陈列已解锁与待解锁的成就，记录使用舰体各功能的足迹。",
    position: { x: -1, y: 0 },
    defaultTelemetry: {
      status: StarshipStatus.Standby,
      headline: "尚无镀刻章",
      detail: "使用舰体功能可解锁蚀刻章",
      metric: "00",
    },
    overview: {
      anchor: { x: 334, y: 350 },
      lineEnd: { x: 188, y: 350 },
      card: { x: 40, y: 288, align: "left" },
    },
  },
  {
    id: StarshipPanelId.Right,
    glyph: "MCP",
    title: "工具链",
    code: "MCP Toolkit",
    section: "Deck-05",
    description: "AI 可调用的内置 MCP 工具注册表，支持屏幕感知与表情生成。",
    position: { x: 1, y: 0 },
    defaultTelemetry: {
      status: StarshipStatus.Online,
      headline: "MCP 工具已就绪",
      detail: "展示所有 AI 可调用的内置工具详情",
      metric: "04",
    },
    overview: {
      anchor: { x: 666, y: 350 },
      lineEnd: { x: 812, y: 350 },
      card: { x: 960, y: 288, align: "right" },
    },
  },
  {
    id: StarshipPanelId.Bottom,
    glyph: "DNS",
    title: "航域许可",
    code: "Route Permissions",
    section: "Deck-06",
    description: "管理内容脚本的启用范围与域名航线。",
    position: { x: 0, y: -1 },
    defaultTelemetry: {
      status: StarshipStatus.Online,
      headline: "域名航线可用",
      detail: "等待统计当前已启用的脚本模块",
      metric: "00/00",
    },
    overview: {
      anchor: { x: 500, y: 462 },
      lineEnd: { x: 500, y: 586 },
      card: { x: 500, y: 604, align: "center" },
    },
  },
  {
    id: StarshipPanelId.BottomLeft,
    glyph: "KGM",
    title: "知识图谱",
    code: "Skill Atlas",
    section: "Deck-08",
    description:
      "构建个人知识图谱与技能书，支持节点拖拽、缩放、增删与本地持久化。",
    position: { x: -1, y: -1 },
    defaultTelemetry: {
      status: StarshipStatus.Online,
      headline: "技能图谱可编辑",
      detail: "拖拽节点整理结构，任意节点可继续扩展分支",
      metric: "MAP",
    },
    overview: {
      anchor: { x: 386, y: 432 },
      lineEnd: { x: 188, y: 536 },
      card: { x: 46, y: 468, align: "left" },
    },
  },
  {
    id: StarshipPanelId.BottomRight,
    glyph: "AIX",
    title: "AI 终端",
    code: "Aegis Terminal",
    section: "Deck-07",
    description: "挂接模型链路、舰桥角色协议与实时智能对话的指挥终端。",
    position: { x: 1, y: -1 },
    defaultTelemetry: {
      status: StarshipStatus.Standby,
      headline: "等待接入 AI 链路",
      detail: "配置模型与舰桥协议后可启动智能协同",
      metric: "OFF",
    },
    overview: {
      anchor: { x: 614, y: 432 },
      lineEnd: { x: 814, y: 536 },
      card: { x: 954, y: 468, align: "right" },
    },
  },
];

export const STARSHIP_MODULE_MAP = STARSHIP_MODULES.reduce(
  (acc, module) => {
    acc[module.id] = module;
    return acc;
  },
  {} as Record<StarshipPanelId, StarshipModuleMeta>,
);

export const buildDefaultTelemetry = (): Record<
  StarshipPanelId,
  ModuleTelemetry
> => {
  return STARSHIP_MODULES.reduce(
    (acc, module) => {
      acc[module.id] = { ...module.defaultTelemetry };
      return acc;
    },
    {} as Record<StarshipPanelId, ModuleTelemetry>,
  );
};
