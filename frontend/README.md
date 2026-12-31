# Nautilus 浏览器插件

智能浏览器增强扩展 — 无侵入式功能扩展

[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-blue?style=flat-square)](https://chrome.google.com/webstore)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-green?style=flat-square)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Vue 3](https://img.shields.io/badge/Vue-3-42b883?style=flat-square)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?style=flat-square)](https://www.typescriptlang.org/)

## 技术栈

- **框架**: Vue 3 + TypeScript + Vite
- **状态管理**: Pinia
- **UI**: Element Plus
- **隔离方案**: Shadow DOM
- **扩展标准**: Chrome Extension Manifest V3
- **AI**: DeepSeek API (含独立 Node 服务)

## 快速开始

```bash
# 安装依赖
npm install

# 构建扩展
npm run build
```

构建时可以通过 `.env` 控制扩展页面是否打包。页面开关同时控制 Rollup 入口和 Manifest 声明，避免生成无效页面引用；默认值均为 `true`：

```env
VITE_BUILD_POPUP=false
VITE_BUILD_OPTIONS=true
VITE_BUILD_SIDEPANEL=false
VITE_BUILD_DEVTOOLS=false
```

支持的变量：`VITE_BUILD_POPUP`、`VITE_BUILD_OPTIONS`、`VITE_BUILD_SIDEPANEL`、`VITE_BUILD_DEVTOOLS`。设置为 `false` 后，对应页面不会加入构建产物，Manifest 中也不会声明该页面。

扩展加载: 打开 `chrome://extensions` → 开启开发者模式 → 加载已解压的扩展程序 → 选择 `dist` 文件夹

### Workspace 目录结构

仓库以 `extension/` 为 Yarn workspace 根（`packages/*`），源码按职责拆为三个包：

```
extension/
├── package.json            # workspace 根：聚合构建/测试脚本与 workspaces
├── tsconfig.json            # 解决方案配置（project references + 共享 paths）
├── scripts/
│   ├── sync-mainworld.cjs    # main-world 增量构建 + 产物拷贝 + file-map 合并
│   └── merge-map.cjs        # 仅执行 manifest → file-map 合并（独立工具）
└── packages/
    ├── nightingale/       # 核心扩展：content / service-worker / popup / devtools / modules
    │   ├── src/            # 业务源码（别名 @nightingale/*）
    │   ├── test/          # 单元测试（与源码同包，vitest 配置在包内）
    │   ├── public/        # 扩展静态资源（crx publicDir，随主体构建）
    │   ├── plugins/、vite.config.ts、vitest.config.ts
    │   └── .env(.template)
    ├── main-world/         # MAIN world 注入脚本（webpack 独立构建 IIFE，别名 @main-world/*）
    │   └── src/
    └── shared/             # 跨包共享：components / types / assets/icons（别名 @shared/*，不单独构建）
        └── src/
```

别名约定：`@nightingale/*` 指向核心包源码，`@main-world/*` 指向主世界脚本，`@shared/{components,types,icons}` 指向共享包；vite、vitest、webpack 与 tsconfig 保持同一套映射。常用命令在 workspace 根执行：

```bash
yarn install            # 安装并链接三个 workspace 包
yarn test               # 运行 nightingale 包的全部单测
yarn build              # 构建扩展主体（vite），构建末尾自动同步 main-world
yarn build:crx          # 同 yarn build（vite 插件自动执行增量同步）
yarn sync:mainworld     # 仅执行 main-world 增量判断 + 拷贝 + file-map 合并
yarn build:mainworld    # 强制重新构建 main-world（--force）并同步
```

**main-world 增量构建**：webpack 产物独立输出到 `packages/main-world/dist`（含 `mainworld-manifest.json` 与 `.build-hash` 缓存标记）。`scripts/sync-mainworld.cjs` 会从 main-world 全部入口递归解析本地依赖（含 `@nightingale`/`@shared` 跨包引用与 SCSS），对依赖内容计算 SHA-256：未变化时跳过 webpack，变化（含跨包依赖修改）才重建；随后把产物拷贝到扩展主 `dist`，并将 manifest 合并进 `dist/file-map.json`。该同步由 `generate-file-map` 插件在 `closeBundle` 时自动触发，因此 `yarn build:crx` 即完整发布构建；`.build-hash` 与 manifest 已随 `dist/` 被 gitignore。

### 页面快速导航

- 构建后的 `dist/pages/index.html` 提供扩展页面快速跳转入口；按当前 Manifest 配置显示已启用的 Popup、设置、侧边栏和 DevTools 页面。
- “一日公园”是独立的 3D 场景体验页，可用 `npm run dev:hero` 在开发模式打开，构建后可从快速导航页进入。

### 一日公园体验

- 体验入口：开发时运行 `npm run dev:hero`，或在构建后的 `dist/pages/index.html` 中选择“一日公园”。
- 当前阶段为性能与交付：三只鸟按滚动时间在 09:00 后分批从画外飞入、落地，并在 16:00 后分批飞离；飞行路径直接由时间进度计算，反向滚动可复现。
- 氛围层包含昼夜界面色调、分层入场动效与滚动后淡出的提示；油画场景包含木质长椅与低多边形树冠。日月已提高并放大，地面使用粗糙不反光的土色材质，时钟位置略上移。
- 移动端关闭实时阴影并按视口缩放场景；无法启用 WebGL 时显示说明。页面底层使用连续的油画色彩与笔触纹理作为背景，3D 画布透明叠加前景；减少动态效果时鸟类在地面静止，界面动效降到最低。像素网格保持为未启用的可选点缀。
- 太阳、月亮、星点、天空染色和光照按同一个 0–1 时间进度变化；标题、时间与进度所在容器保持透明。
- 页面底层使用连续的油画色彩与笔触纹理作为背景，3D 画布透明叠加前景；减少动态效果时鸟类静止，界面动效降到最低。像素网格保持为未启用的可选点缀。
- 整体美术方向采用克制的油画质感，后续公园模型与环境细节也应延续手绘笔触和柔和色彩。
- 页面保留约 700vh 滚动空间；开启 `prefers-reduced-motion` 时 Lenis 会关闭平滑惯性，时间仍跟随滚动更新。
- 打开页面时按本机当前时间初始化；从打开或手动滚动设定时间起，每 60 秒推进一分钟。滚动手动设定时间后，自动计时从新时间重新等待 60 秒；时间循环仍以 07:00 为起点。
- 天气支持晴天、阴天、雷雨、下雪和大风。页面打开时自动随机选择一种天气，可通过天气选择器手动切换，也可重新选择随机天气；油画云层、色调与雾光会随天气改变，雷雨和降雪使用场景粒子表现，大风会带动树冠与云层。小鸟只在晴天出现；下雪时树冠表面和长椅上会积雪。减少动态效果设置下会停用持续动画。

## 测试

项目使用 [Vitest](https://vitest.dev/) + [happy-dom](https://github.com/capricorn86/happy-dom) + React Testing Library 进行单元测试和组件测试。

Popup 设置页提供调试模式开关，并将状态保存到 `extensionSettings.debugMode`。开启后显示 `log`、`info`、`debug` 等日志；`warn` 和 `error` 始终输出。

WebMCP 的 AI 工具循环会在每次续问中重申当前任务原文，并带上本轮工具结果，避免模型只汇报结果而漏做用户要求的页面操作。旧对话按完整轮次保留最近约 16,000 字符，单条工具结果传给模型时最多 6,000 字符，避免上下文无限增长。

```bash
# 运行测试
npm test

# 进入 watch 模式
npx vitest

# 指定测试文件
npx vitest run test/react-Aladdin.spec.tsx
npx vitest run test/content-feature-manager.spec.ts
```

### 测试框架说明

- **Vitest**：与 Vite 深度集成的下一代测试框架，速度极快，完全兼容 Jest API
- **Vue Test Utils**：Vue 官方推荐的组件测试库，提供 `mount`/`shallowMount` 方法来渲染和交互组件
- **happy-dom**：轻量级 DOM 模拟环境，替代 jsdom 以获得更好的性能

### 测试基础设施

- `vitest.config.ts` — 独立的 Vitest 配置，复用 `@` 路径别名、启用 Vue SFC 支持和 happy-dom 环境
- `test/setup.ts` — 全局 setup，注入 `maLogger`、`chrome.*` API、`requestIdleCallback` 等 chrome 扩展运行时依赖
- `test/**/*.spec.ts` — 测试用例目录

### 已覆盖模块

| 模块                                            | 测试文件                       | 类型     | 用例数 |
| ----------------------------------------------- | ------------------------------ | -------- | ------ |
| `src/utils/element-control.ts`                  | `test/element-control.spec.ts` | 单元测试 | 91     |
| `src/pages/popup/composables/useDomainState.ts` | `test/useDomainState.spec.ts`  | 单元测试 | 15     |
| `src/pages/popup/views/BookmarkPage.vue`        | `test/BookmarkPage.spec.ts`    | 组件测试 | 36     |
| `src/message/index.ts`                          | `test/message.spec.ts`         | 单元测试 | 32     |

## 核心功能

### AI 主动对话

- 侧边栏启用期间，AI 会以随机 0–10 分钟间隔结合当前时间和对话记忆生成简短开场白，并写入对应角色的对话历史。
- 新消息通过 dock 滑出 2 秒提醒，不会自动打开聊天窗口；AI 配置不可用或生成失败时会使用本地问候模板。
- 禁用侧边栏会停止主动对话定时器；页面刷新后重新计时。

### 广告拦截

- Popup 的“拦截”页会启动页面点选模式；点击广告元素后，使用滑块在当前元素到父元素之间调整拦截区域。
- 选中区域使用外边框和阴影实时高亮，并显示区域尺寸；点击“确定拦截”后立即隐藏元素。
- 支持隐藏元素，或替换为图片/GIF、文字和经过安全过滤的自定义 HTML；图片/GIF 可直接上传不超过 2MB 的本地文件，文字/HTML 填写替换内容。
- 规则保存在网页 `localStorage` 的 `kria-nove:ad-block-rules` 键中，包含 XPath、可选 `id`、标签、类名、域名和创建时间。
- 页面刷新或动态插入广告后，内容脚本会自动读取规则并重新隐藏匹配元素。
- 内容脚本在 `document_start` 阶段先运行轻量规则应用器，再加载完整交互模块，减少页面首屏闪现。
- 广告拦截器默认关闭，只有在 Popup“设置 → 功能设置”中开启后，规则应用和“拦截”页按钮才会生效。
- 广告拦截的页面点选、层级调整和确认弹窗集中在 `src/apps/adBlocker/App.tsx`；`adBlocker.ts` 只处理规则生成、持久化、定位与生效。

### 内容脚本功能配置

- `Radius`、`MRIA`、`QA Pro`、`Teach`、`蓝湖`、`Portainer` 和 `禅道` 内容脚本支持网页内功能注册和独立开关。
- 首次进入未保存过配置的内容脚本页面时，面板默认关闭全部功能并引导用户配置。
- 使用 `Ctrl+Shift+K`（macOS 使用 `Command+Shift+K`）打开当前页面的配置面板。
- 配置保存在当前网页的 `localStorage`，键名为 `kria-nove:content-script-config:{contentScriptId}`；保存配置后重新启用功能需要刷新页面。
- 支持路由重启的功能会在 SPA 路由变化时先清理自身，再重新等待当前页面元素；其他功能不受影响。

### 自定义组件展示页

- 独立组件展示页以四列照片墙浏览 React 组件，卡片高度随预览内容变化并支持纵向滚动
- 展示基础组件、Jungle-knot、Loading（Flower、Point、Ring Disc）、Text（含 Text Scramble）、Arknights、Special 和 Switch 系列，卡片内可直接体验交互与动画；Character Sphere 按原模板生成字符粒子、旋转、渐隐及漂散效果，支持设置颜色和字符数组，并可通过滑块调整球体半径与透视缩放；Signal Glitch Card 每隔数秒短暂闪现锯齿信号波与扫描撕裂，Aladdin 展示快慢双速的鼠标驱动斜切镜像文字，Push Particles 展示受鼠标推动的动态粒子连线，Animated Weather Icons 展示六种天气动画，Menu Button 展示带键盘操作和逐项入场动画的快捷菜单，CSS Doodle Particles 使用本地 css-doodle 引擎展示原始 3D 爱心光点效果，Ring Disc Loading 组合旋转环与圆盘动效，Sliced Text 展示错位裁切标题，Accessible Select 提供键盘可操作的下拉选择，Magnetic Buttons 提供三个随指针移动的彩色图标，Static404 使用响应式路径故障告示布局，Animate403 逐字输出终端错误信息，Radar 展示动态扫描和双模式切换，Interactive Gradient 展示鼠标驱动的多层渐变
- Special 系列包含单行/多行动画搜索框和 3D 轮播；轮播支持方向键、滚轮及触控切换
- 点击组件标题可查看组件介绍、源码位置和公开属性；属性详情按名称与描述、编辑控件、属性类型三列排列，输入框与用法模板会同步展示组件墙预览的初始值，编辑后同步为实时值；`Text Scramble` 的 `phrases` 可按每行一条在线编辑；事件回调（`onXXX`）不提供输入框，但会以空值占位保留在用法模板中；时间轴、3D 轮播等宽组件在详情弹窗中使用全宽预览
- 入口为 `src/pages/components.html`，开发模式下可直接访问 `/pages/components.html`

### AI 智能助手

- 集成 DeepSeek 对话能力，基于当前页面上下文提供智能建议
- AI 终端的「后端代理 / 自定义」是全局互斥开关：切换后立即保存，扩展内共用的模型生成链路（聊天、工具续问、主动对话等）都会读取该模式。后端代理先检查 `memory-server` 的 `/health`，再通过 `/api/v1/chat` 流式转发，并使用后端配置的模型 ID；普通聊天图片会以内联 OpenAI-compatible 格式发送。代理模式不使用 DeepSeek 专用 `file_id` 上传，因此主动对话的截图捕获工具暂不启用；后端离线时不会回退到模型直连。自定义模式保留原来的模型提供商、模型 ID、API 地址、密钥和系统 Prompt 配置；旧配置默认使用自定义模式。
- 支持 Ollama 本地 OpenAI-compatible API：在模型配置中选择 Ollama，API Base URL 默认是 `http://localhost:11434/v1`，模型 ID 填写 `ollama list` 显示的名称（如 `qwen2.5:7b`），无需 API Key。确保 Ollama 服务已启动；如果浏览器报告 CORS 错误，请配置 Ollama 的 `OLLAMA_ORIGINS` 允许扩展来源后重启服务。
- 支持流式响应，会话持久化
- 首次发起 DeepSeek 请求且本地没有凭证时，扩展会打开 `chat.deepseek.com` 等待用户登录；登录成功后读取页面令牌及包含 HttpOnly 项的 Cookies，并保存到 `chrome.storage.local` 的 `ai_assistant_config` 中供后续请求使用。
- DeepSeek 登录初始化最长等待 5 分钟；凭证获取成功后授权标签页会自动关闭，不再回退到扩展内置的默认令牌或 Cookies。

### AI 记忆系统与后端探针

- 记忆读写统一走 `src/services/memory` 的统一门面；首次调用时先探测 `GET /health`。
- 探针通过 → 身份、条目、检索、上下文、observe、短期摘要与导入导出全部请求 `memory-server`；探针失败 → 自动回退到原有的 `chrome.storage.local` 本地实现，本地行为保持不变。
- 探针结果带缓存：健康 30 秒、失败 10 秒，避免后端离线时反复超时；并发调用会复用同一次探针。
- 后端业务请求发生网络中断或 5xx 时，本次调用立即回退本地，并把探针标记为失败，后续直接走本地。
- 对话记忆按用户发送消息时的时间记录；普通聊天与后台主动聊天都选取最近 24 小时内最新的 5 个对话片段，按发生顺序注入并保留片段内完整内容。表情包搜索结果不会单独写入记忆。
- 记忆管理页可切换到「词频球」查看当前角色的记忆词频；使用浏览器中文词语分词、常见虚词过滤及本地词表校正来统计全部记忆条目，再按词频加权字符球中词项的出现概率。
- 后端配置保存在 `chrome.storage.local`：`memoryBackendBaseUrl`（默认 `http://127.0.0.1:8790`）与可选的 `memoryBackendApiToken`；设置令牌后业务请求会同时携带 `Authorization: Bearer` 与 `X-API-Key`。
- 设置页首页的 HUD 信号牌跟随探针状态（彩蛋）：后端在线显示 `SIGNAL ACQUIRED`，离线显示 `SIGNAL LOST`，每 30 秒自动刷新。
- 记忆管理页在后端在线时提供「迁移本地到后端」按钮：把浏览器 `chrome.storage` 中的全部角色记忆（身份/条目/短期摘要）一键发送到后端，支持合并/替换两种模式，不删除本地数据。
- 注意：项目使用 React 19，antd 静态方法（`Modal.confirm` / `message.*`）依赖 `@ant-design/v5-patch-for-react-19` 补丁，已在 options 入口引入；新增使用静态方法的页面入口时同样需要引入该补丁。

### 网页工具（WebMCP）

- 侧边栏“网页工具”页会发现当前网页及 iframe 注册的 WebMCP 工具，工具卡片会标明 frame，支持 JSON 参数手动执行。
- AI 助手可以按工具 Schema 发起自动函数调用，并将结果带回对话；工具名包含 frame 信息以区分不同 frame 中的同名工具。
- 自动函数调用支持 DeepSeek 内置网页会话、OpenAI、Ollama 或其他 OpenAI-compatible API；DeepSeek 网页会话通过工具协议 Prompt 执行 WebMCP，无需 API Key（DeepSeek 配置中的 API Key 不参与该链路）。Anthropic 和 Google 链路暂不支持此功能。
- 内置 MCP 工具与文本分开处理：工具在后台执行后，除“设置下次主动消息间隔”和“设置好感度”外，执行结果会交回模型续问；这两个状态工具只更新状态，不触发结果续问。
- AI 可自动执行网页注册的工具。请仅在信任该网页及其工具时使用。

### 隐藏成就

- 成就状态保存在扩展本地，不上传网页内容、AI 会话、Cookie、密码或完整 URL。
- 成就记录包含文本工具、书签和图片 ZIP 下载等探索行为；已退役的悬浮球拖拽、光谱预览不再产生新事件，历史进度仍保留。
- Popup 新增“成就”入口；未解锁成就只展示模糊提示和范围进度，解锁后显示成就说明。
- 成就事件由 `src/services/achievements/` 统一处理，支持跨组件去重、持久化和低动效环境。
- Options 左侧面板改为「成就展厅」：一片可上下左右拖拽的无限刻章星海（虚拟滚动，仅渲染可视区），明日方舟蚀刻章风格的正六边形徽章以蜂窝密铺排列（奇数行错开半幅、行高上移咬合、全方向间距一致），原点附近为真实成就（已解锁金色镀层）与示例蚀刻章素材，其余为「未铭之章」占位，点击徽章查看铭文详情。

### 文本选择增强

- 选中文字后按住右键拖动，打开侧边栏工具轮盘的「文本工具」，可复制、评论、搜索、翻译、收藏或替换；不再自动弹出独立工具条。
- 翻译面板、替换弹窗和评论浮层继续复用，`textarea` 的 AI 小圆点仍可独立使用。

### 收藏当前站点

- 网页右键菜单提供“收藏当前站点”，保存当前页面 URL、标题和 favicon；同一 URL 重复收藏时会更新信息而不会产生重复卡片。
- 侧边悬浮菜单中的“收藏站点”打开纵向循环滚动卡片列表，悬停时暂停滚动，点击卡片即可在新标签页打开站点。
- 收藏数据保存在扩展 `chrome.storage.local` 的 `favoriteSites` 键中。

### 鼠标拖尾

- Popup 设置页可开启页面鼠标拖尾，移动时生成随机音符，点击时触发少量音符爆发效果

### 磁吸指针

- `src/components/MagneticPointer.tsx` 提供 React 版磁吸指针，可通过 `color`、`size` 和 `cssSelector` 配置颜色、初始尺寸及悬停目标，也可通过 `children` 自定义展示内容

### 环形导航

- `src/components/NavigationCircle.tsx` 提供 React 版七节点环形导航，支持悬停预览、点击选择和进场动画

### Popup 锚点管理

- Popup 顶部导航改为紧凑分段样式，保留原有图标并增加文字标签、选中态和键盘焦点反馈，便于在小窗口内快速识别功能入口
- 锚点页使用紧凑布局，搜索、导入、导出和列表操作都适配浏览器扩展的小窗口宽度
- `src/pages/popup/views/TableContainer.vue` 支持 `density`、`sectionGap`、`contentGap`、`heroGap`、`rightMaxWidth` 等公共布局参数，页面可按需要复用同一头部/内容容器

### Popup 动态令牌

- Popup 新增“令牌”标签页，在扩展本地生成 TOTP 动态码，不依赖后端服务
- 令牌数据保存到 `chrome.storage.local`；新增表单提交后会清空输入框
- 支持粘贴 `otpauth://totp/...` 链接，也支持手动填写发行方、账户和 Base32 secret
- 支持上传二维码图片，通过 `jsqr` 解析出 `otpauth://totp/...` 后填入表单
- 倒计时每秒刷新，到达周期边界后自动生成新动态码

### 后台页签脚本执行

- 后台脚本监听 `CREATE_TAB_WITH_SCRIPT` 消息，可新建页签并在目标页面开始加载后立即注入扩展内脚本
- `payload.url` 仅支持 `http` / `https` 页面，`payload.scriptPath` 建议使用 `file-map` key，例如 `js/runtime/bookmark-highlight`
- 后台会自动解析构建后的真实脚本路径；如果 `file-map` 尚未由内容脚本同步，会懒加载 `file-map.json`

### DOM 结构提取

- `src/runtime/dom-structure-extractor.ts` 可注入当前网页，提取 title、url、语义区块、标题层级、表单字段、图片 alt/id/title 以及裁剪后的 DOM 树，输出适合 AI 理解的 Markdown 和 JSON

### 等待动态元素

内容脚本可使用 `waitForSelector` 等待异步渲染的元素：

```ts
const [elements, cleanup] = await waitForSelector({
  selector: ".target",
  once: true,
  timeout: 10_000,
  callback: (element) => element.classList.add("ready"),
});

// 不再需要监听时可手动清理 observer、定时器和 iframe load 监听。
cleanup();
```

该函数默认使用 `MutationObserver`，并在需要时按 `interval` 合并检查；设置 `useMutationObserver: false` 会退回轮询。`maxWaitTimes` 会限制检查次数，`timeout` 会限制总等待时间，`signal` 可用于取消等待。选择器数组会合并去重，非法选择器会直接 reject。

- 注入后会把 Markdown 摘要打印到控制台并尝试复制到剪贴板，同时暴露 `window.extractDomStructure(options)` 和最近一次结果 `window.lastDomStructureSummary`
- 常用参数：`rootSelector` 指定根节点，`maxDepth` 控制层级深度，`maxChildrenPerNode` 控制每层子节点数量，`includeHidden` 控制是否包含隐藏元素

```typescript
await chrome.runtime.sendMessage({
  type: "CREATE_TAB_WITH_SCRIPT",
  target: "background",
  payload: {
    url: "https://example.com",
    scriptPath: "js/runtime/bookmark-highlight",
  },
});
```

可选参数：`active` 控制新页签是否激活，默认 `true`；`world` 支持 `ISOLATED` 或 `MAIN`，默认 `ISOLATED`；`allFrames` 默认 `false`；`waitUntil` 支持 `loading` 或 `complete`，默认 `loading`；`timeoutMs` 默认 `30000`。

### Side Panel 图片下载

- “图片下载”通过内容脚本扫描当前网页中的图片和 CSS 背景图，再在侧栏预览、筛选并打包下载；浏览器内部页面等未注入内容脚本的页面会显示扫描失败原因。
- 可点击缩略图查看大图；按 Base64、反选和关键词筛选后，URL 聚类正则默认全选，取消勾选会将对应图片置灰，并从下载中排除。

### 真实标签页自动化

- Side Panel 新增“自动化”页，可连接当前真实 Chrome 标签页，读取 title/url，执行截图，录制用户操作并生成结构化步骤
- 支持结构化步骤：`goto`、`click`、`fill`、`press`、`wait`、`extract`、`screenshot`、`verifyText`
- 后台通过 `chrome.scripting.executeScript` 在当前页执行步骤，优先使用 `role`、`label`、`placeholder`、`text`、`testid` 定位，`css` 作为 fallback
- 面板可创建/加载后端任务，保存步骤，创建 run，并逐条上报 event 和 screenshot
- 默认后端地址为 `http://127.0.0.1:8787`，可在面板中修改并保存到 `chrome.storage.local`
- `real-run` 会在执行前要求用户确认；提交、删除、支付、发送等高风险点击默认需要明确确认
- 当前实现不依赖 `debugger` 权限；如果后续切换为 `@playwright-repl/playwright-crx`，再启用 `debugger` 权限和 Playwright page/context runtime

最小使用流程：

```text
打开目标网页
  -> 打开扩展 Side Panel 的“自动化”
  -> 点击“连接当前页”
  -> 手动添加 JSON 步骤，或点击“开始录制”生成步骤
  -> 保存任务和步骤
  -> 选择 dry-run 或 real-run
  -> 执行并上报到 Go 后端
```

### 个人主页

- 提供独立创意个人主页，包含动漫赛博主视觉、幻想展柜、技法展示、丰富动画交互与静态模式切换
- 开发模式可访问 `http://127.0.0.1:5173/pages/profile.html`
- 浏览器插件环境下访问插件的 options 页面；当前已将 `PanelNav`、星舰总览弹层 `TacticalOverview`、玻璃星轨光标 `GlassCursor`、浏览器变量查看器以及 7 个星舰配置视图迁移为 React 组件

### 战役选择页

- 新增 React + Tailwind CSS 战役选择 UI，入口为 `src/pages/campaign.html`
- 页面采用三栏战术面板布局：左侧战役档案列表、中间战区全息投影、右侧任务状态与难度选择
- 中间主视图使用 `@react-three/fiber`、`@react-three/drei` 和 Three.js 渲染线框全息地球，包含星点背景、地表点阵、陆地海岸线、国家边界线、区域环线、自转与鼠标拖拽旋转；点击地球任务点可在右侧面板查看任务信息
- 开发模式可访问 `http://127.0.0.1:5173/pages/campaign.html`

### 双手异色空间 Demo

- 新增全屏摄像头互动页 `src/pages/hand-portals.html`，使用 MediaPipe Tasks Vision 在浏览器端识别双手。
- 页面取左右手的拇指、食指、中指和小指指尖，相邻指尖连接出红、蓝、绿三片四边形空间；每片空间通过 Canvas 四边形蒙版裁切一套不同滤镜风格的实时摄像头画面。
- 指尖位置使用指数平滑跟随，降低手部检测抖动；开发模式可访问 `http://127.0.0.1:5173/pages/hand-portals.html`。

### 3D 旋转展示页

- `src/pages/index.html` 已封装为 Vue 3 入口，页面逻辑集中在 `src/pages/index/App.vue`
- 保留旧版 `rotation3D` 插件的底座、节点、连线、点击和拖拽旋转行为，并改为加载本地脚本资源
- Options 主页仍使用星舰指挥中心布局，中间全息投影区域保留原 2D 星舰投影，并复用 3D 旋转组件替代中心模块面板
- Options 主页左侧雷达卡片重绘为状态展示仪表，增加同心脉冲、错峰目标回波和低动效降级，不再承担点击导航
- Options 主页 Hero 统一动效节奏，增加舰桥舷窗框架、中心主视窗厚边和顶部控制梁，强化前窗式指挥舱观感
- Options 主页左上角状态区域替换为“星舰智能 AI”动态图标，包含星舰轮廓、AI 核心、轨道环和低动效降级
- Options 主页顶部标题区改为动态舰桥信号解析条，展示链路、坐标、AI 状态和波形信号

### 滚动时间轴组件

- 新增可复用 React 组件 `src/assets/components/ScrollingTimeline.tsx`
- 样式位于 `src/assets/components/ScrollingTimeline.scss`，使用项目已有的 `lucide-react` 图标
- 支持横向滚动、左右导航、节点/卡片点击、键盘方向键与 Home/End 导航
- 通过 `items` 传入时间轴数据；使用 `activeId` + `onActiveIdChange` 受控，或省略 `activeId` 使用组件内部状态

```tsx
<ScrollingTimeline
  activeId={activeId}
  items={timelineItems}
  onActiveIdChange={setActiveId}
  onSelect={handleTimelineSelect}
/>
```

### main-world 增量构建，产物独立到包内 dist 并在扩展构建时拷贝合并

2026-12-31

修改

- main-world 不再随每次扩展构建全量 webpack，仅在依赖源码变化时重建；构建扩展时自动从 main-world 包的 dist 拷贝产物并合并 manifest。

a. webpack 输出固定到 `packages/main-world/dist`（`mainworld-manifest.json` 与 `.build-hash` 均在其中，随 dist 被 gitignore）；新增 `scripts/sync-mainworld.cjs`：从 main-world 全部入口递归解析本地依赖（含 `@nightingale`/`@shared` 跨包引用与 SCSS），以 SHA-256 内容 hash 判定是否重建，重建前清空 dist 避免 contenthash 残留；未变化直接跳过 webpack。
b. 同步步骤把 main-world/dist 产物（排除 manifest 与 hash 标记）递归拷贝到扩展主 `dist`，再将 `mainworld-manifest.json` 合并进 `dist/file-map.json`（冲突时 main-world 覆盖）；`generate-file-map` 插件在 `closeBundle` 生成主 file-map 后自动调用该脚本，`yarn build:crx` 即完整构建。
c. 根脚本：`yarn sync:mainworld` 手动同步，`yarn build:mainworld` 加 `--force` 强制重建；`scripts/merge-map.cjs` 路径更新为包内 manifest 且不再删除该缓存文件。
d. 影响文件：`scripts/sync-mainworld.cjs`（新增）、`scripts/merge-map.cjs`、`packages/nightingale/plugins/generate-file-map.ts`、`package.json`、`packages/main-world/webpack.mainworld.config.cjs`；测试：`test/react-mainworld-sync.spec.ts` 覆盖别名解析、跨包依赖收集、hash 稳定性、合并覆盖与拷贝过滤（9 例）。实测首次全量 21 条映射、未改代码秒级跳过、main-world 或跨包 scss 变更均正确重建。

### 工程重构：extension 改为 Yarn workspace（main-world / nightingale / shared）

2026-12-30

重构

- 将单一 `src/` 按职责拆为三个 workspace 包，并全量迁移导入别名与构建配置；构建与测试行为保持不变。

a. `packages/nightingale`（核心扩展，包名 `nightingale`）承接原 `src/` 中 content/service-worker/popup/devtools/modules 等业务源码、`test/`、`public/`、`plugins/`、`vite.config.ts`、`vitest.config.ts`、`eslint.config.js` 与 `.env`；`packages/main-world`（包名 `main-world`）承接 MAIN world 注入脚本及 webpack 配置；`packages/shared`（包名 `shared`，导入别名 `@shared`）承接全部通用 `components/`、`types/` 与 `assets/icons/`。
b. 别名全量迁移（约 260 个文件）：`@/components`、`@/types`、`@/assets/icons` 改为 `@shared/*`；`@/main-world` 改为 `@main-world/*`；其余 `@/` 改为 `@nightingale/*`；测试中的 `../src/...` 相对引用同步改写。vite、vitest、webpack 与三个包的 tsconfig 统一使用这套映射，根 `tsconfig.json` 保留 solution references。
c. `extension/package.json` 作为 workspace 根（`workspaces: ["packages/*"]`），`yarn build` 依次执行 `nightingale` 的 crx 构建、`main-world` 的 webpack 构建与根 `scripts/merge-map.cjs` 合并；三类产物仍统一输出到 `extension/dist`（含 21 条 main-world 映射，合并后 file-map 共 44 条），运行时加载路径不变。
d. 影响文件：`package.json`、`tsconfig.json`、`packages/*/package.json`、`packages/*/tsconfig.json`、`packages/nightingale/vite.config.ts`、`vitest.config.ts`、`packages/main-world/webpack.mainworld.config.cjs`、`packages/nightingale/plugins/generate-file-map.ts`、全部源码与测试导入路径。验证：`yarn build` 全链路成功；`yarn test` 589 用例通过，剩余 4 个失败为拆分前已存在的 god-mode/devtools/xhr 旧问题及侧边栏在制逻辑用例。

### hovermenu textarea AI 圆点与弹窗拆分，弹窗独立高层挂载

2026-12-30

修复

- 修复 AI 提示词弹窗被统一遮罩压制、z-index 不生效的问题：弹窗不再与 TextSection 遮罩处于同一层叠体系，而是挂载到 ShadowRoot 顶层的独立宿主。

a. 删除 `TextareaAIControls`，拆为 `TextareaAIDots`（只负责扫描可填 textarea 并把圆点 portal 到输入框旁）与 `TextareaAIPanel`（负责弹窗状态、流式填充与层级）；点击圆点回调 `onOpen(textarea)` 打开弹窗。
b. `TextareaAIPanel` 在 ShadowRoot 下创建与 `#shadow-app-hovermenu` 平级的 `.textarea-ai-layer`（`position: fixed; z-index: 10000000`，常驻但 `pointer-events: none`），遮罩（复用 `.hovermenu-overlay--modal`）与 `TextareaAIPromptDialog` 均 portal 进该宿主，整体层级高于模块容器内的统一遮罩；宿主卸载时移除。
c. `TextSection` 移除 AI 开关状态与 `onDialogChange` 上报，统一遮罩只服务替换/留言弹窗/留言卡片；`.textarea-ai-prompt-dialog` 不再自身 fixed 定位，改为遮罩 flex 容器内的子项。
d. 影响文件：`src/modules/hovermenu/components/TextareaAIDots.tsx`（新增）、`TextareaAIPanel.tsx`（新增）、`TextareaAIControls.tsx`（删除）、`TextSection.tsx`、`styles/textarea-ai.scss`；测试：`react-hovermenu-merge.spec.tsx` 更新 AI 弹窗断言为独立宿主结构（直属 ShadowRoot、点击本体不关闭、点击遮罩卸载）。

### hovermenu 轮盘边缘钳制，橡皮筋始终指向鼠标

2026-12-30

修复

- 右键在屏幕边缘触发轮盘时，圆盘（含一级与二级两层）不再有部分超出视口；钳制圆心后橡皮筋连线仍始终从圆心指向真实鼠标位置。

a. `HoverMenu` 新增 `computeCenter`：以按下点为期望圆心，按外径 `r2 + 12px` 留白向视口内钳制（视口小于圆盘时退化为居中）；渲染、`resolveTarget` 命中判定、松开结算统一使用钳制后的圆心，避免「显示位置」与「判定基准」错位。
b. 橡皮筋起点（line `x1/y1`）固定为钳制圆心，终点（`x2/y2`）与光标圆点继续由 mousemove 直写 DOM 实时跟随；新增 `useLayoutEffect` 在圆盘挂载后补同步一次，避免激活首帧连线停在圆心。
c. 影响文件：`src/modules/hovermenu/components/HoverMenu.tsx`、`styles/compass-menu.scss`（注释）；测试：`test/react-sidebar-HoverMenu.spec.ts` 新增四向边缘钳制（含外环展开后仍在屏内）、橡皮筋端点、钳制后命中结算共 6 个用例。

### hovermenu 弹窗遮罩统一收敛到 TextSection

2026-12-30

重构

- 替换、留言、留言卡片、AI 提示词四类浮层不再各自渲染遮罩元素，统一由 `TextSection` 渲染唯一的公共遮罩层，背景、模糊、z-index 与点击空白关闭逻辑只在一处维护。

a. 新增 `styles/modal-backdrop.scss` 与 `.hovermenu-overlay` 两种变体：`--modal`（深色 `rgba(15,23,42,.42)` + `blur(8px)` + flex 居中）用于替换/留言/AI 提示词弹窗，`--plain`（透明，仅捕获外部点击）用于定位在留言标记旁的 `CommentDisplay`；层级统一为遮罩 `9999998`、弹窗本体 `9999999`。
b. `TextSection` 按「AI 弹窗 > 留言卡片 > 留言弹窗 > 替换弹窗」的优先级计算当前遮罩并关闭最上层；`ReplaceModal`、`CommentModal`、`CommentDisplay`、`TextareaAIPromptDialog` 删除各自的 `*-overlay` 外壳与点击判断，只保留弹窗本体。
c. AI 提示词弹窗仍通过 portal 挂到 ShadowRoot，`TextareaAIControls` 新增 `onDialogChange(open, close)` 回调向 `TextSection` 上报开关；`.textarea-ai-prompt-dialog` 改为自身 fixed 居中。翻译面板是非模态可拖拽浮层，不占用遮罩。
d. 影响文件：`src/modules/hovermenu/components/TextSection.tsx`、`TextareaAIControls.tsx`、`TextareaAIPromptDialog.tsx`、`ReplaceModal.tsx`、`CommentModal.tsx`、`CommentDisplay.tsx`、`styles/modal-backdrop.scss`（新增）及 `textarea-ai/replace-modal/comment-modal/comment-display/text-section.scss`。
e. 相关测试：`react-hovermenu-merge.spec.tsx` 新增统一遮罩的开关/点击/AI 复用 3 个用例；`react-ReplaceModal/CommentModal/CommentDisplay.spec.tsx` 中「点击遮罩关闭」用例改为断言组件不再自带遮罩，关闭行为由 TextSection 集成用例覆盖。

### hovermenu 模块系统合并：单入口、单 React root

2026-12-29

重构

- 将物理合并后仍保留两套入口的轮盘与文本工具彻底整合：`hovermenu` 现在只有一个模块入口 `index.ts` 和一个 React 入口 `App.tsx`，文本面板不再创建独立 React root。

a. 新增 `text-features.ts` 承接文本工具组构建、翻译流式会话、书签保存与选区主题样式；新增 `bookmark-tools.ts` 承接书签转换与存储监听；`text-utils/` 仅保留 `findAndReplaceDOMText`、`textarea-ai-utils` 与 `useTextareaAIFill` 等纯工具。
b. `App.tsx` 在同一棵 React 树内组合 `HoverMenu` 与 `TextSection`，面板命令通过 `onPanelsReady` 注册到 `TextFeatures`，未就绪命令进入暂存队列；`index.ts` 统一负责 Shadow DOM、聚合样式注入与 enable/disable 生命周期。
c. textarea AI 统一为 React 实现（`TextareaAIControls/Button/PromptDialog`），修复 `@/hooks/useTextareaAIFill`、`@/utils/textarea-ai-utils` 两个不存在的路径引用以及 `TextSection` 中未定义的 `root`/`loadAIConfig`；删除重复的旧命令式 `text-utils/textarea-ai.ts` 与第二入口 `text-utils/index.ts`。
d. `styles/app.scss` 只聚合当前组件实际使用的样式（轮盘、Carousel、文本面板），旧 dock/Miku/径向菜单/收藏站点样式不再纳入；影响文件：`src/modules/hovermenu/`（`index.ts`、`App.tsx`、`text-features.ts`、`bookmark-tools.ts`、`components/`、`text-utils/`、`styles/app.scss`）。
e. 相关测试：新增 `test/react-hovermenu-merge.spec.tsx`；更新 `react-sidebar-App.spec.ts`、`react-sidebar-chat-inject.spec.ts`、`react-sidebar-HoverMenu.spec.ts`、`react-TranslationPanel/CommentModal/CommentDisplay/ReplaceModal.spec.tsx` 路径与 widget host 适配；删除已无对应组件的 `react-sidebar-RadialSubMenu.spec.tsx`；顺带修复 `react-sidebar-tools-update.spec.ts` 中 `appConfigKey` 的过期导入。

### file-map 加载契约统一

2026-12-28

修复

- 统一 `src/utils/common.ts` 中 file-map 的加载契约：`getChunkFileMap()` 永远返回 `Promise<FileMap>`（单飞 + 缓存 + 失败可重试），消除此前“首次调用返回 Promise、缓存命中后返回同步对象”的联合类型导致的同步强转竞态；`getAssetsAbstractPath` 在映射加载失败时回退原始资产路径，不再返回空串。

a. 删除会把 Promise 强转为 `FileMap` 的 `getAssetsAbstractPathSync`，`getMainWorldScript` 改为异步并迁移全部调用点（shadow-dom 顶层注入、element-control、content-mria、content-zentao、content-portainer、page-tools、xhr_message_handler、accessibility-utils 动态 import），避免映射未就绪时注入未 hash 路径导致脚本 404。
b. 新增 `clearChunkFileMap()` 同步清理加载状态与 WASM 解密器缓存；顺带修复 `getShadowContext` 递归分支返回 `null` 导致顶层解构抛 TypeError 的问题（返回合法的空 `ShadowContext`，并避免递归重复注入 widget）。
c. 影响文件：`src/utils/common.ts`、`src/document-api/shadow-dom.ts`、`src/document-api/element-control.ts`、`src/content/content-mria.tsx`、`src/content/content-zentao.ts`、`src/content/content-portainer.ts`、`src/content/runtime/page-tools.ts`、`src/content/runtime/message-handlers.ts`、`src/main-world/hooks/xhr-patch/xhr_message_handler.ts`、`vitest.config.ts`。
d. 相关测试：`test/file-map-loader.spec.ts`（单飞、缓存、失败重试、clear、路径解析共 7 例）。

### 护眼提示

2026-12-28

新增

- Popup 设置页“功能设置”中新增“护眼提示”开关；开启后主内容脚本每 15 分钟在当前页面强制弹出占据视口 50% 的提醒弹窗，仅展示远眺文案与 5 秒倒计时，倒计时结束自动关闭，弹窗内没有任何按钮。

a. 开关持久化到 `chrome.storage.local` 的 `eyeCareReminderEnabled`，Popup 与内容脚本共用 `src/hooks/eye-care/eyeCarePreference.ts`；内容脚本通过 `storage.onChanged` 实时启停定时器，关闭开关会同步停止计时并收起弹窗。
b. 弹窗通过独立 Shadow DOM 挂载并内联注入样式，避免宿主页面样式穿透；倒计时在定时器回调中归零并触发实例级卸载，旧定时器不会误关后续弹窗。
c. 影响文件：`src/hooks/eye-care/eyeCarePreference.ts`、`src/components/eye-care/`、`src/content/runtime/eye-care.tsx`、`src/content/runtime/index.ts`、`src/pages/popup/composables/useEyeCareReminder.ts`、`src/pages/popup/views/SettingPage.tsx`。
d. 相关测试：`test/eye-care-reminder.spec.ts`、`test/react-eye-care-modal.spec.tsx`。

### 元素隐藏规则格式

2026-12-14

修改

- 隐藏规则以 `域名##CSS选择器` 单行存储和展示，编辑信息单独保存。

a. 点选无 ID 元素时优先使用唯一的标签和 class 属性组合；旧规则迁移不改变定位目标。
b. 影响文件：`src/modules/adBlocker/`、`src/pages/options/views/AdBlockRulesView.tsx`。

### 广告拦截网络请求

2026-12-14

新增

- 在广告拦截配置页添加或删除全局请求规则。

a. 输入 `ads.example.com` 生成 `||ads.example.com^`，包含子域名；输入完整网址生成 `|https://example.com/ad.js|`，区分路径大小写和查询参数，忽略片段。
b. Chrome 动态规则持久化并立即作用于后续请求，包括直接访问、脚本、图片和接口请求。
c. 影响文件：`src/modules/adBlocker/request-rules.ts`、`src/pages/options/views/AdBlockRulesView.tsx`、`src/pages/options/layout/PanelNav.tsx`。

### 广告拦截 CSS 规则

2026-12-14

修改

- 广告拦截改用 AdGuard 元素隐藏和 CSS 注入语法

a. 隐藏使用 `example.com##.ad`，图片、GIF 和文字替换使用 `example.com#$#选择器 { 声明 }`，动态元素由浏览器直接匹配。
b. 旧规则读取时自动迁移。`! Nautilus` 注释保存编辑信息与自定义 HTML；仅 HTML 继续使用 DOM 监听和清洗替换。
c. 影响文件：`src/modules/adBlocker/`、`test/react-adblock-rules.spec.ts`。

### 广告拦截入口与规则配置

2026-12-04

修改

- 广告拦截入口迁移到浏览器右键菜单，Options 左上角改为规则配置页

a. 右键菜单新增「广告拦截（点选页面元素）」，由后台向内容脚本发送 `TRIGGER_COMPONENT_CAPTURE`，不再依赖 popup 页签
b. 取消 popup 的「拦截」独立入口，移除设置页中的广告拦截开关，广告拦截默认开启
c. 拦截规则统一存放于 `chrome.storage.local`（键 `kria-nove:ad-block-rules`），旧版本写入宿主页面 localStorage 的规则会在首次读取时自动迁移合并
d. 规则按站点域名匹配，避免不同站点使用相同选择器时互相误拦截
e. Options 页面左上角「广告拦截」面板按站点展示全部规则，支持编辑选择器、拦截效果、替换内容以及删除规则
f. 影响文件：`src/modules/adBlocker/{rules-storage,adBlocker,early,index,App}.ts(x)`、`src/service-worker/background/context-menu.ts`、`src/pages/options/views/AdBlockRulesView.tsx`、`src/pages/options/{App.tsx,layout/PanelNav.tsx,views/starshipModules.ts}`、`src/pages/popup/{App.tsx,composables/usePluginManager.ts}`
g. 相关单测：`test/react-adblock-rules.spec.ts`

### Options 成就展厅（蚀刻章）

2026-12-04

修改

- Options 左侧「舰体设置」面板替换为「成就展厅」，原 ExtensionSettings 视图不再挂载（文件保留，仅移除引用）

a. 新增 `src/pages/options/views/AchievementsView.tsx`：订阅统一成就服务，渲染正六边形刻章网格，面板内部独立滚动，不撑破 `module-shell__body`
b. 徽章样式参考明日方舟蚀刻章：`clip-path` 正六边形 + 金属蚀刻质感，已解锁为金色镀层（含扫光动效），未解锁为灰钢素胚并叠加锁图标与进度条
c. 顶部汇总「已镀 X / 共 Y 枚刻章」与总进度条；点击任一徽章在底部展开铭文详情（名称、稀有度、来源、描述、提示）
d. 同步更新左侧模块元信息（`starshipModules.ts`：glyph/ACH、标题「成就展厅」、code「Engraved Hall」）与面板遥测（`PanelNav.tsx`：改为读取 `kria-nove:achievements:v1` 展示已镀刻章数）
e. 影响文件：`src/pages/options/views/AchievementsView.tsx`、`src/pages/options/views/achievement-view.scss`、`src/pages/options/{App.tsx,layout/PanelNav.tsx,views/starshipModules.ts}`
f. 相关单测：`test/react-achievements-view.spec.tsx`

### Options 成就展厅进阶为无限虚拟画布

2026-12-04

修改

- 成就展厅由静态网格升级为无边界的「刻章星海」：可上下左右拖拽 / 滚轮平移，并采用虚拟滚动保证性能

a. 新增纯函数层 `src/pages/options/views/achievementCanvas.ts`：网格常量、可见范围计算（`computeVisibleRange`，世界无边界）、cell 内容映射（原点 row=0 前 N 列为真实成就，其余均为「未铭之章」占位，按坐标哈希稳定取图标）
b. 重写 `AchievementsView.tsx` 为虚拟画布：相机偏移驱动渲染，仅生成可视区 + 1 圈缓冲的刻章（800×600 视口约 60~80 枚），用 `translate3d` 绝对定位 + `will-change` 走 GPU 合成
c. 交互：Pointer Events 统一拖拽（`setPointerCapture` + `touch-action: none`），松手带惯性衰减；空闲 1.8s 后自动缓慢漂移，交互时自动暂停（`autoPan` 开关可控）；滚轮纵向平移、Shift+滚轮横向
d. HUD 改为左上玻璃浮层（统计 + 进度 + 操作提示），不占画布空间；背景星点层随相机 0.15 倍视差营造纵深
e. 影响文件：`src/pages/options/views/{achievementCanvas.ts,AchievementsView.tsx,achievement-view.scss}`
f. 相关单测：`test/react-achievements-canvas.spec.ts`（15 例：可见范围/虚拟渲染数量上限/远处不渲染/真实章锚定/哈希稳定/初始居中）、`test/react-achievements-view.spec.tsx`（5 例：画布渲染/数量有限/远处不进 DOM/详情切换/镀层态联动）

### Options 成就展厅接入示例蚀刻章素材

2026-12-04

新增

- 把两张示例蚀刻章 PNG 接入成就展厅画布，紧邻真实成就右侧陈列（常驻镀层）

a. 复制 `public/imgs/蚀刻章_"与灾异同行"_镀层.png`、`蚀刻章_"L2＆C3".png` 到 `src/assets/achievements/`（ASCII 重命名为 `badge-zaiyi-plated.png` / `badge-l2c3.png`，原文件保留），用 `import` 由 Vite 解析为稳定 URL，避免中文弯引号/全角符号在 URL 中脆弱
b. `achievementCanvas.ts` 新增 `IMAGE_ANCHOR`（key `0-5` / `0-6`）与 `BadgeCell.image` 字段；图片章视为已解锁的真实章，常驻镀层
c. `AchievementsView.tsx` 的 `EngravedBadge` 新增 `cell.image` 分支：渲染 `<img>` 填满六边形，覆盖默认圆盘/图标/进度/闪光内容
d. `achievement-view.scss` 新增 `.engraved-badge__image`（`position:absolute; inset:0; object-fit:contain; pointer-events:none` + drop-shadow）
e. 单测：`react-achievements-canvas.spec.ts` 校验 col=5/6 返回 `image` 且 `unlocked:true`；`react-achievements-view.spec.tsx` 镀层断言适配图片章常驻镀层（计数递增而非全局为零）

### Options 成就展厅升级为蜂窝密铺

2026-12-04

修改

- 刻章布局由直角网格改为正六边形蜂窝密铺：奇数行错开半个宽度、行高上移咬合，全方向间距一致

a. `achievementCanvas.ts` 几何常量收敛为单一事实来源：`BADGE_H = BADGE_W·2/√3`（正六边形）、`HEX_GAP=12`、`CELL_W = BADGE_W + HEX_GAP`、`CELL_H = BADGE_H·0.75 + HEX_GAP`、`ROW_OFFSET_X = CELL_W/2`；新增 `cellOrigin()` 统一计算 cell 中心坐标（奇数行右移半节距，负行号按奇偶对称错位）
b. `getCellBadge` 三个分支（真实/图片/占位）均改用 `cellOrigin`，消除散落的 `col*CELL_W` / `row*CELL_H` 硬编码
c. `AchievementsView.tsx` 改为按六边形中心定位（`screenX = cell.x - camX - BADGE_W/2`），`initialCameraForViewport` 按中心对准视口中心
d. `achievement-view.scss`：`.engraved-badge` 宽 132 与六边形对齐；`.engraved-badge__hex` 改为 `aspect-ratio: 1.732/2` 正六边形；章名/副标在密铺下默认透明，悬停/聚焦/选中时浮现（避免与下一行咬合区重叠）并提升 `z-index`
e. 单测：`react-achievements-canvas.spec.ts` 可见范围/上限断言改为由常量推导的不变式，新增「蜂窝密铺几何不变式」组（正六边形比例/节距/奇偶错位/负行对称/中心距/咬合），共 21 例全过；`react-achievements-view.spec.tsx` 5 例全过
f. 影响文件：`src/pages/options/views/{achievementCanvas.ts,AchievementsView.tsx,achievement-view.scss}` + `test/react-achievements-{canvas,view}.spec.*`

### Options 成就展厅：修复拖拽惯性反向 + 刻章间距放大为 3 倍

2026-12-04

修改

- 修复甩动后惯性滑行方向与拖拽相反的问题；刻章之间的一致间距由 12px 放大为 36px（3 倍）

a. 根因：渲染规则为 `screenX = worldX - camX`（相机左移→内容右移），拖拽满足 `Δcam = -Δpointer`，但惯性帧误用了 `cam += vx·dt`（`vx` 为指针速度，正=右移），导致符号相反
b. 抽取纯函数 `inertiaCameraDelta(vx, vy, dt)` 作为惯性符号的唯一来源，返回 `{ x: -vx·dt, y: -vy·dt }`，与拖拽共用同一不变式 `Δcam = -Δpointer`；`AchievementsView.tsx` 的 rAF 惯性循环改为调用该函数，消除散落改号
c. 间距：`achievementCanvas.ts` 的 `HEX_GAP` 由 12 改为 36；`CELL_W / CELL_H / ROW_OFFSET_X` 均从 `HEX_GAP` 推导，全局间距一次性放大 3 倍且水平/垂直/斜向保持一致
d. 单测：`react-achievements-canvas.spec.ts` 新增「惯性方向不变式」组 4 例（向右/左/下甩的相机位移符号与大小），连同几何不变式共 25 例全过；`react-achievements-view.spec.tsx` 5 例全过
e. 影响文件：`src/pages/options/views/{achievementCanvas.ts,AchievementsView.tsx}` + `test/react-achievements-canvas.spec.ts`

### Options 成就展厅：拖动加入贝塞尔曲线平滑跟随

2026-12-04

新增

- 拖拽/惯性/滚轮的相机位移在渲染层沿三次贝塞尔曲线平滑逼近物理目标，拖动手感变顺滑，且落点与无平滑时完全一致（保形）

a. `achievementCanvas.ts` 新增 `cubicBezierEasing(x1,y1,x2,y2)` 纯函数（与 CSS `cubic-bezier` 兼容，牛顿迭代反解参数、失败回退二分，稳定单调），并导出预设 `SMOOTH_EASE = cubicBezierEasing(0.22,1,0.36,1)`（ease-out 快起慢停）与时间常数 `SMOOTH_TAU = 110ms`
b. 新增 `smoothApproach(current, target, dt, tau, ease)`：用 `1 - exp(-dt/tau)` 做帧率无关的推进比例，再经贝塞尔缓动重塑，只改渲染逼近过程、不改动物理目标，保证不超调、终点收敛
c. `AchievementsView.tsx` 引入「物理目标相机」`targetCamRef` 与「渲染相机」`camRef` 分离：`updateCamera`/惯性/滚轮只写物理目标，rAF 循环每帧用 `smoothApproach` 把渲染相机向目标逼近；位移变化小于 0.01px 时停止 setState（避免空闲重渲染）并对齐 ref
d. 新增 `smooth` prop（默认 `true`），测试可传 `false` 关闭平滑以做精确断言；pointerdown 时物理目标对齐到当前渲染位置，消除平滑残差导致的起跳
e. 单测：`react-achievements-canvas.spec.ts` 新增「贝塞尔缓动」组 4 例（端点固定/越界钳制/线性恒等/ease-out 中段 y>x 且单调）与「平滑逼近」组 5 例（已收敛直接返回/不超调/反向逼近/帧率无关/tau 越小越紧），画布共 34 例 + 视图 5 例全过
f. 影响文件：`src/pages/options/views/{achievementCanvas.ts,AchievementsView.tsx}` + `test/react-achievements-canvas.spec.ts`

### Options 成就展厅：立即模式图层平移根治卡顿 + 刻章悬停放大

2026-12-04

修改

- 拖动卡顿根因修复（每帧 0 次 React 重渲染）；刻章悬停在亮度变化基础上新增放大效果

a. 根因：原实现每帧 `setCamera` → `buildVisibleCells` 重算 + 约 60 个 `memo` 刻章因 `camX/camY` 变化全部重渲染（memo 拦不住），60fps 下每秒约 3600 次渲染
b. 改为「立即模式图层平移」：所有刻章放进 `.achievements-canvas__layer` 容器，位置恒定在世界坐标（`left/top`，不再每帧改 `transform`）；相机移动时 rAF 循环只写 **`layer.style.transform` 一个 DOM 属性**（GPU 合成层），每帧 0 次组件重渲染
c. 虚拟列表刷新节流：仅当相机相对上次 React 渲染移动超过半个 cell（`CELL_W/2` 或 `CELL_H/2`）时才 `setCamera` 重建可见刻章列表，避免每帧重建节点
d. 星点视差层同样改为 rAF 直接写 `starsRef` transform，移出 React 渲染路径
e. 悬停放大：`.engraved-badge` 腾出 `transform`（定位改由 `left/top`）后，`hover/focus-within/is-selected` 新增 `transform: scale(1.08)` 并加 `transition: transform 0.2s ease`，与原 `brightness(1.15)` 叠加，`transform-origin: center` 保证居中缩放
f. 零视觉回归：保留全部现有视觉（六边形 clip-path、镀层渐变、扫光动画、PNG 图片章、文字浮现、可访问性），仅改渲染驱动方式；类型检查改动文件零错误，画布 34 例 + 视图 5 例单测全过，`npm run build` 成功
g. 影响文件：`src/pages/options/views/{AchievementsView.tsx,achievement-view.scss}`

### DevTools 摸鱼板块：显示当前选中元素

2026-12-07

新增

- Elements 侧边栏展示当前选中元素的 HTML 源码。

a. 使用独立侧栏页面，读取 `$0.outerHTML` 后以纯文本显示，避免页面标记被执行。
b. 打开侧栏或切换选中项时自动刷新，读取失败或没有选中项时显示提示。
c. 影响文件：`src/pages/devtools/main.ts`、`src/pages/devtools/fish.html`。

### DevTools XHR 助手：支持本地开发预览

2026-12-07

新增

- 开发环境缺少 DevTools API 时，使用内存示例规则，支持编辑和切换状态，不对网页应用补丁。
- 生产构建不加载示例；没有 DevTools API 时跳过页面操作。

### DevTools XHR 助手：统一面板样式

2026-12-07

修改

- XHR Magic 与 AI 助手使用一致的深灰背景、蓝色强调和 Ant Design 暗色主题。

a. 紧凑工具栏支持换行，规则卡片与弹窗统一配色；窄面板支持折行。
b. 影响文件：`src/pages/devtools/xhr/styles/xhr.scss`、`src/pages/devtools/xhr/index.tsx`、`src/pages/devtools/xhr.html`。

### DevTools XHR 助手：修复预览模式补丁状态不同步

2026-12-07

修复

- 本地预览（无 DevTools API）时 `isXhrPatched` 从未被维护，导致有规则却一直显示「规则为空」、状态灯不亮。

a. 预览初始 `isXhrPatched` 置为启用态；新增 effect 由「开关 + 规则数」推导 patched，增删规则与切换开关自动同步。
b. 生产环境（有 DevTools API）仍以页面 eval 回传的真实状态为准，不受影响。
c. 影响文件：`src/pages/devtools/xhr/hooks/useXhrManager.ts`、`test/react-xhr-manager.spec.ts`。

### DevTools XHR 助手：调试日志开关

2026-12-07

新增

- XHR Magic 头部新增「调试日志」开关，控制页面脚本是否向控制台输出日志。

a. 开关状态存于 `localStorage`（键 `XHR_DEBUG`），页面脚本初始化时读取，关闭时所有日志直接短路，不产生控制台输出。
b. 面板通过 `XHR_PATCH_MANAGER.setDebugEnabled()` 实时切换并回读状态；本地预览模式写入面板自身 `localStorage`，刷新后保持。
c. 影响文件：`src/sfs/xhr-patch/index.ts`、`src/pages/devtools/xhr/components/HeaderSection.tsx`、`src/pages/devtools/xhr/hooks/useXhrManager.ts`、`src/pages/devtools/xhr/App.tsx`、`src/pages/devtools/xhr/styles/xhr.scss`、`src/types/utils/index.ts`。

### DevTools AI 助手：修复切换标签后内容不切换

2026-12-07

修复

- 点击标签后内容不切换，下方内容也无法滚动。

a. 根因：自定义样式 `.ai-tabs .ant-tabs-tabpane { display: flex }` 权重高于 antd 的 `.ant-tabs-tabpane-hidden { display: none }`，所有访问过的面板同时显示，看起来像「点了没切换」；补回 `&-hidden { display: none }` 后只显示当前标签。
b. 补齐高度链：`.ai-tabs` 加 `min-height: 0`，`.ant-tabs-content-holder` 占满剩余高度并隐藏溢出，`.ant-tabs-content` 改为 `height: 100%` + `overflow-y: auto`，滚动条恢复正常。
c. 切换标签时把共享滚动容器复位到顶部，不再沿用上一个标签的滚动位置。
d. 影响文件：`src/pages/devtools/agent/styles/panel.scss`、`src/pages/devtools/agent/App.tsx`。

### 侧边栏工具列表更新不同步修复

2026-12-08

修复

- 上游 tools 变化后，下游 HoverMenu 打印的 items 仍是旧值。

a. 根因：`updateTools` 只靠 `bus.emit` 通知，而 `init()` 阶段连续更新时 React 的 `useEffect` 还没注册监听，事件被直接丢弃；`inject()` 在已注入时又直接 return，不会补发。
b. `updateTools` 在 React 根已存在时直接用新 props 重渲染；`inject()` 已注入分支把新 tools 同步下去；`props.tools` 变化时连空数组一起跟进，避免只增不减的陈旧列表。
c. 修正因 `sidebar` 拆分为 `sidebarTools` / `sidebarChat` 而失效的测试引用，侧边栏相关 50 例全部通过。
d. 影响文件：`src/modules/sidebarTools/index.ts`、`src/modules/sidebarTools/App.tsx`、`test/react-sidebar-*.spec.ts(x)`、`test/react-sidebar-tools-sync.spec.tsx`。

### 修复侧边栏工具更新不生效（模块标识失效）

2026-12-08

修复

- 各业务域注入的侧边栏工具更新后界面不刷新（mria / radius / teach / alweb / portainer 同源问题）。

a. 根因：`ctx.gmod("__MODULE_SIDEBAR")` 是写死的旧标识，模块拆分为 `sidebarTools` 后真实标识是 `__APP_SIDEBARTOOLS`，永远取不到实例；兜底用的 `messenger.ext.send` 走 `chrome.runtime.sendMessage`，同帧 content script 之间收不到，链路彻底断掉。
b. 抽出统一入口 `src/content/runtime/sidebar-tools.ts`：标识改从 `appModules.get("sidebarTools").flag` 读取（单一事实来源），保留旧标识兼容，同帧直接调用 `updateTools`。
c. 模块异步加载未就绪时做有界轮询等待（150ms × 20），避免首次注入的工具更新丢失；iframe 内直接跳过。
d. 五个域脚本改为调用该入口，删除各自重复实现与已无用的 `messenger` 导入。
e. 影响文件：`src/content/runtime/sidebar-tools.ts`、`src/content/content-mria.tsx`、`src/content/content-radius.tsx`、`src/content/content-teach.ts`、`src/content/content-alweb.tsx`、`src/content/content-portainer.ts`、`test/react-sidebar-tools-update.spec.ts`。

### 侧边栏二级菜单改为扇形图标菜单

2026-12-08

修改

- 二级菜单由「全屏遮罩 + 巨型卡片轮播」（SimpleCarousel）改为从 dock 图标向左扇形展开的圆形图标菜单。

a. 新增 `components/RadialSubMenu.tsx` + `styles/radial-sub-menu.scss`：以触发图标左缘中点为圆心，半径 120px（视口高 < 520px 用 100px），在 ±38° 内均分；图标反向旋转保持正立，超出 8 项截断并提示剩余数量。
b. 去掉全屏遮罩：点击菜单外 `pointerdown` 或 Esc 关闭并归还焦点；页面滚动不再被 wheel 拦截。悬停/聚焦时在扇形左侧显示「标签 + details」预览卡。
c. 无障碍与动效：`role=menu/menuitem`、方向键/Home/End/Enter/空格操作、roving tabIndex；滑入 + 交错淡入（`index*30ms`，总时长 ≤240ms），遵循 `prefers-reduced-motion`。
d. `HoverMenu.onClick` 追加触发元素参数；`SimpleCarousel` 标注 deprecated 并保留文件与单测；新样式经 `styles/index.scss` 聚合注入 ShadowRoot。
e. 影响文件：`src/modules/sidebarTools/App.tsx`、`HoverMenu.tsx`、`components/RadialSubMenu.tsx`、`components/SimpleCarousel.tsx`（仅注释）、`styles/radial-sub-menu.scss`、`styles/index.scss`、`test/react-sidebar-RadialSubMenu.spec.tsx`、`test/react-sidebar-App.spec.ts`、`test/react-sidebar-HoverMenu.spec.ts`。

### 侧边栏二级菜单改为双层罗盘

2026-12-08

修改

- 二级菜单由「扇形图标菜单」改为「双层圆盘罗盘」：右侧只保留一条热区，鼠标进入弹出内环一级菜单，点击一级项后外环展开二级菜单。

a. `HoverMenu` 重写为罗盘：圆心位于视口右侧之外（只见左半盘），一级环 R1=112px、二级环 R2=200px，图标按极坐标分布并对最大偏角做夹紧，避免压出右边缘。
b. 交互：进入热区即展开；点击有 children 的一级项展开外环且一级保持可见；点击空白、Esc、或鼠标离开罗盘范围（140ms 防抖）收起全部；`visible=false` 时不展开。
c. 罗盘刻度风：SVG 绘制双环、十字虚线轴线、外圈每 5° 刻度（每 15° 加长）与内圆径向渐变底盘；图标交错淡入 + 缩放，遵循 `prefers-reduced-motion`；二级悬停显示标签 + details 预览卡。
d. 热区收窄为右侧中部 14×300px，避开浏览器滚动条；`App.onClick` 语义简化为「叶子动作」（收藏站点面板 / tool.onClick / CONTEXT_MENU_CLICK 消息）。
e. `SimpleCarousel`、`RadialSubMenu` 均标注 deprecated 并保留文件与单测；新增 `styles/compass-menu.scss` 并在 `styles/index.scss` 聚合注入 ShadowRoot。
f. 影响文件：`src/modules/sidebarTools/HoverMenu.tsx`、`App.tsx`、`components/RadialSubMenu.tsx`（仅注释）、`styles/compass-menu.scss`、`styles/index.scss`、`test/react-sidebar-HoverMenu.spec.ts`、`test/react-sidebar-App.spec.ts`、`test/react-sidebar-tools-sync.spec.tsx`。

### 修复罗盘菜单无法唤出

2026-12-08

修复

- 鼠标移到右侧热区后罗盘不展开。

a. 根因：`HoverMenu` 用 props 的 `visible` 作为展开前置条件，而 `index.ts` 中 `this.visible` 默认为 false（历史上只用于 drawer，旧 dock 版从未据此隐藏），导致 `openCompass` 永远 early-return。
b. 组件内不再依据 `visible` 拦截展开，整体显隐交给外层容器 `display` 控制；`visible` 保留在 props 中作为兼容接口。
c. 热区由 14px 加宽到 18px 并右移 16px，既更容易命中又完全避开浏览器滚动条。
d. 影响文件：`src/modules/sidebarTools/HoverMenu.tsx`、`styles/compass-menu.scss`、`test/react-sidebar-HoverMenu.spec.ts`。

### 侧边栏菜单改为右键拖拽轮盘（复刻 Quicker）

2026-12-08

修改

- 侧边栏工具菜单由「右侧热区 + 圆点图标环」改为「按住右键拖拽唤起的饼状轮盘」，复刻 Quicker 的轮盘交互。

a. 唤起：页面任意位置按住右键并移动超过 6px，以按下点为圆心展开圆盘；单纯右键点击不受影响，浏览器原生右键菜单照常；拖动期间捕获并阻止 `contextmenu`。
b. 结构：内环 6 个 60° 扇区（一级）、外环 12 个 30° 扇区（二级），扇区用 `clip-path: polygon()` 沿弧采样裁切；每个扇区常驻「图标 + 文字」，空槽位只保留淡色扇区。
c. 选择：从圆心向光标绘制青色橡皮筋线；光标在内环高亮该扇区，有 children 时外环立即展开其子项；光标移到外环高亮子项。
d. 执行：松开右键时停在外环 → 执行子项；停在内环叶子项 → 执行该方法；停在有子项的一级扇区 / 中心孔 / 圆盘外 → 仅关闭；Esc 与窗口失焦可取消。
e. 性能：连线与光标用 ref 直接写 SVG 属性，只有命中扇区变化才触发 React 重渲染；圆盘为纯视觉层（`pointer-events: none`），不遮挡页面。
f. 容量：一级最多 6、二级最多 12，超出截断并在中心孔提示「还有 N 项」，不做旋转与翻页。
g. 影响文件：`src/modules/sidebarTools/HoverMenu.tsx`（重写）、`styles/compass-menu.scss`（重写）、`test/react-sidebar-HoverMenu.spec.ts`、`test/react-sidebar-App.spec.ts`、`test/react-sidebar-tools-sync.spec.tsx`。

### 轮盘菜单体验优化

2026-12-08

修改

- 二级扇区对齐父扇区起始角；指引线层级提到圆盘之上。

a. 二级菜单原固定从 12 点方向（0°）开始排布，导致一级项在左下、目标子项在右上时需要绕远；现改为以父扇区起始角 `i × 60°` 为偏移量排布，命中判定用 `(角度 - 偏移)` 计算。
b. 外环分隔线同步按同一偏移绘制，保证视觉边界与可点击区域一致。
c. 指引线（`.pie-band`）层级从圆盘下方提到上方（`z-index: 2` vs `1`），青色发光不再被扇区遮淡。
d. 影响文件：`src/modules/sidebarTools/HoverMenu.tsx`、`styles/compass-menu.scss`、`test/react-sidebar-HoverMenu.spec.ts`。

### 文本工具并入侧边栏轮盘，移除旧模块入口

2026-12-08

修改

- 文本工具统一从 `sidebarTools` 的右键拖拽轮盘进入；淘汰独立浮动工具条、悬浮球和旧菜单模块。

a. 移除 `textSelectionToolbar`、`floatingball` 和 `menu` 的默认注册与构建入口；历史 `.env` 的 `VITE_APP_DOMAIN` 旧值会在运行时和构建中忽略，建议参照 `.env.template` 移除旧值并启用 `sidebarTools`。
b. 旧 `appConfig` 条目不迁移，运行时告警后跳过；`src/stores/floatingball.ts` 仍供 Side Panel 使用，予以保留。
c. `UPDATE_TOOLBAR_TOOLS` 只调用 `sidebarTools.updateTextTools`；`UPDATE_SIDEBAR_TOOLS` 沿用原有行为，禅道未使用的旧文字工具更新路径已删除。
d. 影响文件：`src/modules/index.ts`、`src/config/index.ts`、`vite.config.ts`、`.env.template`、`src/content/runtime/message-handlers.ts`、`src/content/content-zentao.ts`。
e. 相关文档：[`src/modules/README.md`](src/modules/README.md)。

### 侧边栏轮盘模块更名为 `hovermenu`

2026-12-08

修改

- 构建入口、运行时和 Popup 统一使用 `hovermenu`（动态标识 `__APP_HOVERMENU`）。

a. 旧 `VITE_APP_DOMAIN` 值 `sidebarTools` 自动映射到 `hovermenu`；存储优先读取新键，缺失时沿用旧键的开关和选项，Popup 保存时只写新键。
b. 保留旧文本工具主题色回退及 `UPDATE_SIDEBAR_TOOLS` 消息契约。
c. 相关文档：[`src/modules/README.md`](src/modules/README.md)。

## License

MIT
