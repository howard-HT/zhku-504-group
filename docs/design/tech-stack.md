# ADR-001：技术栈与 Windows .exe 打包方式

> 状态：已接受（2026-11-14）
>
> 决策者：S（监督者），用户确认
>
> 影响范围：T7 技术架构、T10–T15 实现、T19 最终构建

---

## 1. 决策

采用：

> **Vite + React + TypeScript + SVG + CSS Variables + Electron + electron-builder**

- UI：React + TypeScript
- 构建：Vite
- 地图：内联 SVG
- 样式：原生 CSS + CSS Variables / design tokens
- 桌面壳：Electron
- Windows 打包：electron-builder，目标为 NSIS 安装包 + portable `.exe`
- 测试：Vitest（核心规则/AI）；关键流程用人工或 Playwright 验收
- 后端：无
- 运行时网络：无
- 大模型调用：无

目标平台默认 **Windows 10/11 x64**。

---

## 2. 为什么选 Electron，而不是 Tauri

| 方案 | 优点 | 风险 | 结论 |
|---|---|---|---|
| Electron | 自带 Chromium，离线稳定；与 Vite/React 集成直接；electron-builder 成熟 | 安装包较大（约 80–150MB） | **采用** |
| Tauri | `.exe` 小，使用系统 WebView2 | 需要 Rust 工具链；Windows 构建/签名链路更复杂；跨平台构建更麻烦 | 暂不采用 |
| 纯 Web | 最简单 | 不能直接交付 `.exe` | 不满足要求 |
| NW.js | 也可打包 | 生态与构建体验不如 Electron 直接 | 不采用 |

这是课堂作品，不是商业安装包；**稳定性与可复现优先于体积**。如果后续明确要求“越小越好”，再评估 Tauri，但不在当前范围。

---

## 3. 架构分层

```text
electron/
  main.ts          BrowserWindow、应用生命周期、加载 dist/index.html
  preload.ts       如需文件导出/窗口控制，走最小 IPC；默认不暴露 Node

src/
  core/            纯 TypeScript：状态机、结算、赵军 AI、胜负判定
  data/            12 回合、行动、原文卡、数值配置
  ui/              React 组件：资源条、行动面板、日志、复盘
  map/             SVG 地图、单位棋子、箭头
  styles/          design tokens、主题、组件样式
  app.tsx          页面组合
  main.tsx         React 入口

tests/             Vitest：规则、AI、结局判定
dist/              Vite 构建产物
release/           electron-builder 输出
```

原则：

- `core/` 不依赖 React、DOM、Electron。
- `ui/` 只读状态、发动作，不写结算逻辑。
- Electron main 只负责窗口与加载，不承载游戏规则。
- 所有视觉变量进 `styles/theme.css`，不写死颜色/字号/间距。
- 内容数据不写死在组件里，放 `src/data/`。

---

## 4. Electron 约束

- `contextIsolation: true`
- `nodeIntegration: false`
- 默认不启用 remote module
- preload 只暴露必要 API；如果无文件导出需求，可以没有 preload
- 窗口默认 1440×900，最小 1280×800
- 关闭外部导航与新窗口；不允许应用内打开任意 URL
- 生产环境加载 `dist/index.html`，开发环境加载 Vite dev server
- `vite.config` 的 `base` 必须为 `'./'`，保证 `file://` 下资源路径正确

---

## 5. 打包配置（T19）

建议脚本：

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "electron:dev": "electron .",
    "dist:win": "npm run build && electron-builder --win nsis portable"
  }
}
```

electron-builder 目标：

- `nsis`：安装包
- `portable`：免安装单文件 `.exe`
- 架构：x64
- `asar: true`
- 输出目录：`release/`
- 产物命名包含版本与平台，例如 `beishui-0.1.0-win-x64.exe`

默认不做代码签名。Windows SmartScreen 可能提示“未知发布者”，这是预期现象；课堂使用可接受，若需要正式签名再单独处理。

---

## 6. 构建与验证边界

当前开发环境是 macOS；用户提供 **Parallels Desktop Windows 虚拟机**用于运行和验收 `.exe`。必须区分：

1. **开发验证**：可在 macOS 上跑 Vite + Electron，验证界面、规则、存档。
2. **Windows `.exe` 构建**：优先在 Parallels Desktop 的 Windows VM 内执行 `npm run dist:win`，得到原生 Windows 产物；macOS 交叉构建只作备选，不替代 Windows 验证。
3. **最终验收**：`.exe` 必须在 **Windows 10/11 x64** 上实际启动、玩一局、重置、退出，才算通过。验收环境为 Parallels Desktop Windows VM。

因此：

- T7 先完成 Electron 壳与 Vite 配置；
- T19 在 Windows VM 内构建/运行 `.exe`，记录 VM 名称、Windows 版本、产物路径与截图；
- 如果 VM 未就绪或未安装 Node，先在 macOS 构建，再把产物复制进 VM 做运行验收；不得跳过实机验证；
- 可选方案：在 Windows CI runner 上复现构建，但最终仍以 VM 运行结果为准。

### 6.1 Parallels Desktop 验收要求

- VM 需为 Windows 10/11 x64，已安装 Parallels Tools。
- 记录 VM 名称、Windows 版本、屏幕缩放；测试 1440×900 与 1280×800。
- 测试项：启动、开始新局、完成一局、重置、退出、`localStorage` 存档、无控制台报错。
- 截图存入 `docs/qa/windows-exe/`，作为 G4 证据。
- 已知限制：`prlctl` 命令行初始化可能受宿主机权限/沙箱影响；必要时由用户先启动 Parallels Desktop，再执行 VM 操作。

---

## 7. 对任务的影响

- **T7**：技术架构需包含 Electron main/preload、Vite `base: './'`、构建脚本、窗口安全配置。
- **T10–T15**：React/SVG 实现按此栈；不得引入后端或运行时网络。
- **T19**：最终构建改为“静态构建 + Electron 打包 + Windows `.exe` 验收”。
- **G4**：增加 `.exe` 启动/玩一局/重置/退出检查；未在 Windows 验证不得判通过。
- **T6.5**：三套 HTML/CSS 方向板仍只是视觉方向，不锁定最终 React 组件结构。

---

## 8. 风险

| 风险 | 影响 | 应对 |
|---|---|---|
| Electron 包体大 | 分发体积约 80–150MB | 接受；课堂作品优先稳定 |
| macOS 交叉构建 Windows 失败 | 无法产出 `.exe` | 在 Windows/CI 上构建；T19 前确认环境 |
| 未签名触发 SmartScreen | 用户需点“仍要运行” | 文档说明；必要时后续签名 |
| React 状态与核心逻辑耦合 | 难测试、难换 UI | `core/` 纯 TS，React 只读/发动作 |
| 外部字体/CDN 失效 | 离线界面崩 | 只用系统字体或本地资源 |
| `file://` 资源路径错误 | `.exe` 白屏 | Vite `base: './'`，T19 必须在打包后验证 |

---

## 9. 版本记录

- v1.0：确定 Vite + React + TypeScript + SVG + CSS Variables + Electron；Windows `.exe` 采用 electron-builder。
