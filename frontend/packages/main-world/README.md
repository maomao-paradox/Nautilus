---
name: Main World（主世界脚本）
workspace: src/main-world
type: Main World
description: 主世界脚本，用于在主世界执行的脚本，需要构建为 iife 格式，以确保在主世界执行时不会被其他脚本干扰。
---

### 新增脚本

- `deepseek-auth-popup.js`：在页面中心弹出第三方登录授权窗口，仅保留 `DeepSeek` 登录入口，点击逻辑留空，方便你自行补充
- `deepseek-cookie-capture.js`：仅在 `chat.deepseek.com` 页面读取并返回 `document.cookie`，可通过 `CREATE_TAB_WITH_SCRIPT` 注入；无法读取 HttpOnly Cookie。
