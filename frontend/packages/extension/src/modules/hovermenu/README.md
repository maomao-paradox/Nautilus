## hovermenu（侧边栏轮盘 + 文本工具）

在扩展中启用侧边工具栏后，按住鼠标右键并拖动即可打开轮盘。若按下时已选中文本，一级菜单会为「文本工具」保留一格；移到该扇区展开复制、留言、搜索、问 AI、书签、替换等子项，移到子项后松开右键执行。选中文本本身不会弹出工具条。禁用侧边工具栏也会关闭文本面板和 textarea AI 入口。

> 历史上本目录由 `sidebar`（轮盘）与 `textSelectionToolbar`（文本工具）两个模块物理合并而来；2026-12-29 完成系统合并：**只有一个模块入口 `index.ts`、一个 React 入口 `App.tsx`**，文本面板与轮盘运行在同一棵 React 树内，不再有第二个 `createRoot`。

### 单页 React 插件，通过 Shadow DOM 隔离

> 入口由 `createRoot(container).render(<App />)` 挂载；样式通过 `?inline` SCSS 聚合注入 Shadow DOM，避免 Vite CSS 代码分割创建 `<link>` 标签导致相对路径请求失败。

### 文件结构

```
hovermenu/
├── index.ts                  # 唯一模块入口：HovermenuModule 生命周期、工具/书签编排、样式注入
├── App.tsx                   # 唯一 React 入口：HoverMenu 轮盘 + TextSection 文本面板（同一棵树）
├── text-features.ts          # 文本工具组构建、翻译流式会话、书签保存、选区主题样式
├── bookmark-tools.ts         # 书签 → 工具转换、存储监听、书签分组去重合并
├── selection.ts              # 选区快照（含同源 iframe 与 textarea/input 选区）
├── components/
│   ├── HoverMenu.tsx         # 右键拖拽轮盘（pie 扇区 + 橡皮筋指引线）
│   ├── SimpleCarousel.tsx    # 简化版轮播（deprecated，保留回滚）
│   ├── TextSection.tsx       # 文本面板宿主（翻译/替换/留言/评论 + AI 控件）
│   ├── TranslationPanel.tsx  # 翻译流式面板
│   ├── ReplaceModal.tsx      # 文本替换弹窗
│   ├── CommentModal.tsx      # 留言编辑弹窗
│   ├── CommentDisplay.tsx    # 留言展示卡片
│   ├── TextareaAIPanel.tsx        # AI 弹窗编排：独立高层宿主 + 遮罩 + 填充
│   ├── TextareaAIDots.tsx        # textarea AI 小圆点（扫描并 portal 到输入框旁）
│   ├── TextareaAIButton.tsx      # 圆点按钮
│   └── TextareaAIPromptDialog.tsx# AI 提示词输入弹窗（纯弹窗本体）
├── text-utils/
│   ├── findAndReplaceDOMText.ts # DOM 文本替换（TextSection 动态加载）
│   ├── textarea-ai-utils.ts     # AI 填充的候选判断、提示词、内容归一化等纯函数
│   └── useTextareaAIFill.tsx    # 流式填充 React Hook
└── styles/
    ├── app.scss              # 唯一聚合样式入口（?inline 注入）
    ├── modal-backdrop.scss   # 公共遮罩层 .hovermenu-overlay（modal/plain 两变体）
    ├── compass-menu.scss     # 轮盘 pie-* 样式
    ├── carousel.scss         # SimpleCarousel 样式
    ├── text-section.scss     # 文本面板样式聚合
    ├── translation-panel.scss
    ├── replace-modal.scss
    ├── comment-modal.scss
    ├── comment-display.scss
    └── textarea-ai.scss      # AI 提示词弹窗样式（圆点样式在 assets/styles 下，注入 document.head）
```

旧版 dock、Miku 对话窗、径向子菜单、收藏站点等样式已随对应能力迁移到 `sidebarChat` 或被轮盘取代，不再纳入 `app.scss` 聚合。

### 入口交互

- 右键按下不移动不唤起；移动超过 6px 阈值后在按下点展开轮盘，松开在扇区上执行动作。
- 边缘钳制：按下点距视口边缘不足 `r2 + 12px` 时，圆心向内平移，保证内/外两层圆盘始终完整在屏内；扇区命中与渲染共用钳制后的圆心，橡皮筋起点固定在该圆心、终点实时指向鼠标（可伸出圆盘边缘）。
- 一级菜单固定 6 格、二级固定 12 格；为文本工具保留一格（插在倒数第二个位置），超量截断并在中心孔提示数量。
- 自定义文本动作通过 `UPDATE_TOOLBAR_TOOLS`（`hovermenu.updateTextTools`）下发，不覆盖 `UPDATE_SIDEBAR_TOOLS` 管理的普通工具。
- textarea AI 拆成两层：`TextareaAIDots` 扫描可填 textarea 后把小圆点 portal 到输入框旁（主题色经 `document.head` 的 `.textarea-ai-dot { --sidebar-brand-color }` 生效）；点击圆点后由 `TextareaAIPanel` 打开提示词弹窗；`textareaAI: false` 时整体不挂载。
- AI 弹窗使用独立层叠体系：`TextareaAIPanel` 在 ShadowRoot 下创建与 `#shadow-app-hovermenu` 平级的 `.textarea-ai-layer`（`z-index: 10000000`，常驻但 `pointer-events: none`），遮罩与弹窗 portal 进该宿主，避免被模块容器内的统一遮罩/父级 stacking context 压制；遮罩视觉复用 `.hovermenu-overlay--modal`。
- 文本面板命令（翻译/留言/替换）由 `App` 通过 `onPanelsReady` 注册到 `TextFeatures`；面板未挂载时命令进入暂存队列，注册后按序回放。
- 统一遮罩只服务 `TextSection` 内的替换/留言弹窗与留言卡片：按「留言卡片（plain）> 留言弹窗 > 替换弹窗（modal）」渲染唯一 `.hovermenu-overlay`，点击空白关闭最上层；`ReplaceModal`、`CommentModal`、`CommentDisplay` 内部均不自带遮罩元素；AI 弹窗走独立高层宿主（见上一条）；翻译面板是非模态浮层，不占用遮罩。

### 关键技术决策

| 项目 | 方案 |
| --- | --- |
| 入口 | 单一 `createRoot(container).render(<App />)`，模块管理器只加载 `index.ts` |
| 样式 | `injectStyles(shadowRoot, app.scss?inline)`；页面级选区/圆点变量注入 `document.head` |
| 事件总线 | `bus.on("update:sidebar:tools")` / `bus.off` |
| 文本面板 | 与轮盘同树，`TextSection` 以 ref 暴露 `TextPanelActions` |
| textarea AI | React 实现（Hook + portal 圆点），不再保留命令式重复实现 |
| 拖拽 | 原生鼠标事件 + refs 直写 SVG，避免高频 setState |
| 图标 | Ant Design Icons；字符串/元素/组件三种 icon 形态由 `renderIcon` 兜底 |
