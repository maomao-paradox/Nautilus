import ConsciousnessNetwork, {
  type NetworkGraphData,
} from "@shared/components/ConsciousnessNetwork";
import { useMemo, useState } from "react";
import { TreeView } from "@shared/components/TreeNode";

// 八个功能簇：每个簇一个枢纽节点 + 14 个成员节点，共 8 × 15 = 120 个节点
const CLUSTERS = [
  { key: "core", hubLabel: "核心意识", memberPrefix: "核心" },
  { key: "percept", hubLabel: "感知中枢", memberPrefix: "感知" },
  { key: "memory", hubLabel: "记忆中枢", memberPrefix: "记忆" },
  { key: "emotion", hubLabel: "情绪中枢", memberPrefix: "情绪" },
  { key: "language", hubLabel: "语言中枢", memberPrefix: "语言" },
  { key: "decision", hubLabel: "决策中枢", memberPrefix: "决策" },
  { key: "imagine", hubLabel: "想象中枢", memberPrefix: "想象" },
  { key: "motor", hubLabel: "运动中枢", memberPrefix: "运动" },
] as const;

const MEMBERS_PER_CLUSTER = 14;

// 成员节点的细分名称，让 label 看起来有语义而不是纯编号
const MEMBER_NAMES: Record<string, string[]> = {
  core: [
    "自我",
    "注意",
    "觉察",
    "意志",
    "意图",
    "整合",
    "统一",
    "元认知",
    "反思",
    "内省",
    "聚焦",
    "唤醒",
    "存在感",
    "连贯性",
  ],
  percept: [
    "视觉",
    "听觉",
    "触觉",
    "嗅觉",
    "味觉",
    "空间感",
    "时间感",
    "深度",
    "运动知觉",
    "色彩",
    "形状",
    "边缘",
    "纹理",
    "方位",
  ],
  memory: [
    "短期记忆",
    "长期记忆",
    "工作记忆",
    "情景记忆",
    "语义记忆",
    "程序记忆",
    "编码",
    "检索",
    "巩固",
    "遗忘",
    "联想",
    "熟悉感",
    "回溯",
    "再认",
  ],
  emotion: [
    "愉悦",
    "恐惧",
    "愤怒",
    "悲伤",
    "惊讶",
    "厌恶",
    "信任",
    "期待",
    "焦虑",
    "平静",
    "共情",
    "依恋",
    "动机",
    "奖赏",
  ],
  language: [
    "语音",
    "语义",
    "句法",
    "词汇",
    "语法",
    "理解",
    "生成",
    "阅读",
    "书写",
    "命名",
    "隐喻",
    "韵律",
    "对话",
    "翻译",
  ],
  decision: [
    "评估",
    "权衡",
    "风险",
    "收益",
    "选择",
    "抑制",
    "冲动",
    "规划",
    "优先级",
    "承诺",
    "执行",
    "反馈",
    "调整",
    "决断",
  ],
  imagine: [
    "意象",
    "幻想",
    "创造",
    "发散",
    "类比",
    "预演",
    "梦境",
    "灵感",
    "虚构",
    "模拟",
    "重构",
    "联想",
    "洞察",
    "愿景",
  ],
  motor: [
    "计划",
    "启动",
    "协调",
    "平衡",
    "精细动作",
    "粗大动作",
    "节奏",
    "力度",
    "轨迹",
    "反应",
    "习惯",
    "姿态",
    "步态",
    "手势",
  ],
};

const nodes: NetworkGraphData["nodes"] = [];
const edges: NetworkGraphData["edges"] = [];

// 1. 创建 8 个枢纽节点
CLUSTERS.forEach((cluster) => {
  nodes.push({
    id: `${cluster.key}-hub`,
    label: cluster.hubLabel,
    // 枢纽节点给一个偏青的主色，与成员节点区分
    color: 0x00eaff,
    size: 1.2,
  });
});

// 2. 创建每个簇的 14 个成员节点，并连接到本簇枢纽
CLUSTERS.forEach((cluster) => {
  const names = MEMBER_NAMES[cluster.key];
  for (let i = 0; i < MEMBERS_PER_CLUSTER; i++) {
    const id = `${cluster.key}-${i}`;
    nodes.push({
      id,
      label: names[i] ?? `${cluster.memberPrefix}${i + 1}`,
      // 成员节点默认颜色由组件按索引分配，少数给紫色
      ...(i % 7 === 3 ? { color: 0x6622aa } : {}),
    });
    edges.push({ source: `${cluster.key}-hub`, target: id });
  }
});

// 3. 簇内成员之间增加少量横向连接，让每个簇内部成网而不是纯星形
CLUSTERS.forEach((cluster) => {
  for (let i = 0; i < MEMBERS_PER_CLUSTER; i++) {
    // 每个成员连向后面第 3 个成员（环形），形成簇内环状结构
    const a = `${cluster.key}-${i}`;
    const b = `${cluster.key}-${(i + 3) % MEMBERS_PER_CLUSTER}`;
    if (a !== b) edges.push({ source: a, target: b });
  }
});

// 4. 枢纽节点之间形成主干环，把八个簇串起来
for (let i = 0; i < CLUSTERS.length; i++) {
  const a = `${CLUSTERS[i].key}-hub`;
  const b = `${CLUSTERS[(i + 1) % CLUSTERS.length].key}-hub`;
  edges.push({ source: a, target: b });
}

// 5. 少量跨簇连接，模拟不同功能之间的交互
const CROSS_LINKS: Array<[string, string]> = [
  ["percept-0", "memory-0"], // 视觉 → 短期记忆
  ["percept-1", "language-0"], // 听觉 → 语音
  ["emotion-0", "decision-0"], // 愉悦 → 评估
  ["emotion-1", "motor-0"], // 恐惧 → 计划（应激反应）
  ["memory-4", "language-1"], // 语义记忆 → 语义
  ["imagine-0", "core-0"], // 意象 → 自我
  ["decision-1", "core-3"], // 权衡 → 意志
  ["language-2", "decision-2"], // 句法 → 风险（推理）
  ["motor-3", "percept-5"], // 平衡 → 空间感
  ["imagine-2", "memory-10"], // 创造 → 联想
  ["core-1", "percept-2"], // 注意 → 触觉
  ["emotion-9", "core-8"], // 平静 → 内省
];
CROSS_LINKS.forEach(([source, target]) => edges.push({ source, target }));

// 6. 去重（簇内环形连接可能与枢纽连接重复，这里只对完全相同的 source-target 去重）
const seen = new Set<string>();
const uniqueEdges = edges.filter((e) => {
  const key = [e.source, e.target].sort().join("|");
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
});

export const consciousnessNetworkData: NetworkGraphData = {
  nodes,
  edges: uniqueEdges,
};

export default function App() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>();

  // 根据原始图数据生成树状结构数据
  const treeData = useMemo(() => {
    const { nodes, edges } = consciousnessNetworkData;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    // 筛选出枢纽节点（利用我们的数据规则，id 以 -hub 结尾）
    const hubs = nodes.filter((n) => n.id.endsWith("-hub"));

    return hubs.map((hub) => {
      // 找到连接到该枢纽的所有成员节点
      const childrenIds = edges
        .filter((e) => e.source === hub.id || e.target === hub.id)
        .map((e) => (e.source === hub.id ? e.target : e.source))
        // 过滤掉其他枢纽，只留成员
        .filter((id) => !id.endsWith("-hub"));

      return {
        id: hub.id,
        label: hub.label,
        children: childrenIds.map((id) => {
          const child = nodeMap.get(id);
          return { id, label: child?.label || id, children: [] };
        }),
      };
    });
  }, []);

  return (
    <div style={{ width: "100%", height: "100%", display: "flex" }}>
      {/* 左侧菜单 */}
      <div
        style={{
          width: "300px",
          borderRight: "1px solid rgba(0, 234, 255, 0.2)",
          padding: "20px",
          overflowY: "auto",
          fontFamily: "monospace",
          color: "#00eaff",
          background: "rgba(0, 10, 20, 0.8)",
        }}
      >
        <h2
          style={{
            fontSize: "16px",
            borderBottom: "1px solid rgba(0, 234, 255, 0.3)",
            paddingBottom: "10px",
          }}
        >
          意识网络拓扑
        </h2>
        <TreeView
          data={treeData}
          selectedId={selectedNodeId}
          onSelect={setSelectedNodeId}
        />
      </div>

      {/* 右侧 3D 视图 */}
      <div style={{ flex: 1, position: "relative" }}>
        <ConsciousnessNetwork
          data={consciousnessNetworkData}
          selectedNodeId={selectedNodeId}
          onNodeClick={(node) => setSelectedNodeId(node.id)}
        />
      </div>
    </div>
  );
}
