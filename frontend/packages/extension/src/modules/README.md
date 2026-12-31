// 应用目录

## hovermenu

- 文本选择工具已合并到侧边栏的右键拖拽轮盘。选中文字后，按住右键拖动，进入「文本工具」可使用复制、评论、搜索、翻译、收藏和替换；选区不再自动弹出独立工具条。
- 文本翻译按当前页面 `hostname` 隔离 AI 会话，例如 `translator_example.com`；`textarea` 的 AI 小圆点仍作为独立能力保留。
- `UPDATE_TOOLBAR_TOOLS` 调用 `hovermenu.updateTextTools(tools)`，不会覆盖 `UPDATE_SIDEBAR_TOOLS` 管理的普通侧边工具。
- `VITE_APP_DOMAIN` 和 `appConfig` 统一使用 `hovermenu`，运行时标识为 `__APP_HOVERMENU`。旧环境值 `sidebarTools` 会映射到新名称；存储优先读取新键，缺失时沿用旧键的开关和选项，设置页只保存新键。
- `textSelectionToolbar`、`floatingball`、`menu` 不再注册或打包；未设置轮盘主题色时仍可沿用旧 `textSelectionToolbar` 的主题色。
- 模块内部已系统合并：仅 `index.ts`（唯一模块入口）与 `App.tsx`（唯一 React 入口），文本面板由 `text-features.ts` 编排并与轮盘共用同一 React root；书签逻辑在 `bookmark-tools.ts`，AI 填充工具在 `text-utils/`。

## popup

- 设置页的鼠标拖尾支持独立开关和预设选择。
- 内置拖尾预设包括 `星星`、`雪花`、`音符`，配置会同步到当前内容页并写入本地存储。
- Popup 主题支持 `深海`、`晨雾`、`故障结`、`黑白` 四种风格；`故障结` 对应 `jungle-knot`，使用黑底、青紫故障色、扫描线和 RGB 分离阴影；`黑白` 对应 `retro-terminal`，使用纯黑白极简、高对比文字、深框线和 0 圆角。
