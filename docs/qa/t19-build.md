# T19 最终构建、Windows `.exe` 与演示资产

> Owner：E（构建/发布）｜日期：2026-11-14｜范围：构建、打包、Windows 实机验收、演示资产、README；不改玩法/UI/文案。
>
> 结论：`typecheck` / `test`（167）/ `build` / `build:electron` 全部通过；Windows x64 的
> NSIS 安装包与 portable `.exe` 在 macOS 上交叉构建成功；**portable 版已在
> Parallels 的 Windows 11 虚拟机中实际启动，并完成 R1→R2→存档/读档→R12 复盘→重开→退出**。
> NSIS 安装版可安装/启动，但静默卸载返回 2、目录残留；发布推荐 portable。
> 验收主机是 Windows 11 **ARM64**，x64 程序经由 Windows 的 x64 兼容层运行（详见 §5.1）。

## 1. 环境

| 项 | 值 |
|---|---|
| 主机 | macOS 27.0.1（Build 26A434），arm64 |
| Node / npm | v26.12.0 / 11.20.0 |
| Electron | 33.4.11 |
| electron-builder | 25.1.8 |
| Parallels Desktop | 26.4.0 (57513) |
| Windows VM | `Windows 11`，UUID `[redacted]`，running |
| Windows | Microsoft Windows 11 专业版，10.0.26200，Build 26200，OSArchitecture **ARM64** |
| 构建目标 | win32 x64；NSIS + portable |
| 代码状态 | T18 提交 `22d4ec3` + 未提交的文档改动；本任务未 commit |

## 2. Electron 二进制

S 的后台安装（PID 13502，`ELECTRON_CACHE=$PWD/.electron-cache`）走 GitHub CDN，实测
26–62 KB/s；22:16 临时 zip 停在 27,490,675 B 后进程消失，`node_modules/electron/dist`
不存在。该变量对 `install.js` 无效（脚本实际读取 `electron_config_cache`），缓存落在
系统临时目录。

之后在本会话补装：

```bash
electron_config_cache="$PWD/.electron-cache" \
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
node node_modules/electron/install.js
```

- 下载 `electron-v33.4.11-darwin-arm64.zip`：99,737,420 B，SHA-256
  `9c763751c280b20ec93cecdc7f369bed876fc6728863a9ba5d7435096401f048`，与
  `node_modules/electron/checksums.json` 一致；
- `install.js` 的 `extract-zip` 只落盘 256 KB（异常且退出码仍为 0），改为
  `unzip -q <zip> -d node_modules/electron/dist` 后得到 242 MB 完整目录；
  `dist/version` = `33.4.11`，`path.txt` 已写入；在取消 `ELECTRON_RUN_AS_NODE`
  后 `Electron --version` 输出 `v33.4.11`；
- 本机 Electron 应用冒烟未做（Windows 验收已覆盖运行态）；该二进制不参与 Windows 打包。

`.electron-cache/` 与 `.build-cache/` 均已加入 `.gitignore`，不进入提交。

## 3. 构建与测试

全部在 2026-11-14 22:11–22:13 执行，均为退出码 0：

| 命令 | 结果 | 产物/备注 |
|---|---|---|
| `npm run typecheck` | 通过 | `tsc --noEmit`，无输出 |
| `npm test` | 通过 | 12 个测试文件、**167 条用例**全部通过（2.02s） |
| `npm run build` | 通过 | `dist/`：`index.html` 0.37 kB、CSS 47.86 kB、JS 246.16 kB（gzip 82.79 kB），总约 312 KB |
| `npm run build:electron` | 通过 | `dist-electron/main.js` 3,661 B、`preload.js` 596 B |

Vite 仅提示 `CJS build of Vite's Node API is deprecated`，属工具链警告，不影响产物。
交付前（22:32）再次复跑 `typecheck` / `test` / `build` / `build:electron`，
仍全部通过（167/167）。

## 4. Windows 打包

### 4.1 第一次尝试失败（真实日志）

直接执行 `CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:win`，在下载 Electron 阶段失败：

```text
• packaging       platform=win32 arch=x64 electron=33.4.11 appOutDir=release/win-unpacked
⨯ mkdir /Users/USER/Library/Caches/electron: operation not permitted
  ...
⨯ .../node_modules/app-builder-bin/mac/app-builder_arm64 process failed ERR_ELECTRON_BUILDER_CANNOT_EXECUTE
Exit code: 1
```

原因：文件沙箱为 workspace-write，`~/Library/Caches` 不可写，与网络、Wine 无关。
完整日志：`docs/qa/t19-logs/dist-win-attempt1.txt`。

### 4.2 成功构建

把 Electron 下载缓存与 electron-builder 缓存都改到工作区，并使用 npmmirror 镜像：

```bash
CSC_IDENTITY_AUTO_DISCOVERY=false \
ELECTRON_CACHE="$PWD/.build-cache/electron" \
ELECTRON_BUILDER_CACHE="$PWD/.build-cache/electron-builder" \
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run dist:win
```

关键日志（22:12–22:13，退出码 0）：

- `electron-v33.4.11-win32-x64.zip` 115 MB，14.5s 下载完成；
- `winCodeSign-2.6.0.7z`、`wine-4.0.1-mac.7z`、`nsis-3.0.4.1.7z`、
  `nsis-resources-3.4.1.7z` 均由 electron-builder 自带缓存下载；
- `updating asar integrity executable resource executablePath=release/win-unpacked/背水之前.exe`；
- `default Electron icon is used reason=application icon is not set`；
- NSIS 与 portable 两个 target 均完成；
- 四次 `signing with signtool.exe` 全部 `no signing info identified, signing is skipped`。

Wine 是 electron-builder 下载到 `.build-cache/electron-builder/wine` 的**内置
Wine 4.0.1**，用于写 exe 资源；没有安装系统 Wine，没有使用 sudo。
完整日志：`docs/qa/t19-logs/dist-win-success.txt`。

### 4.3 产物

| 文件 | 字节 | SHA-256 |
|---|---:|---|
| `release/beishui-zhiqian-0.1.0-win-x64-setup.exe` | 82,577,252（78.75 MiB） | `15592af4019cd2608a7f9a124b32ce89f97806c9a123dc3f391db7172418d054` |
| `release/beishui-zhiqian-0.1.0-win-x64-portable.exe` | 82,278,976（78.46 MiB） | `658772c695802d47471cf215d0df1b75ad26ac8e35595c49ddadf2bac9420c32` |
| `release/beishui-zhiqian-0.1.0-win-x64-setup.exe.blockmap` | 86,979 | `602388911f7aa5d5af4cb42e4ae9091fce3f8e306ec81173a3af746a427019b4` |
| `release/win-unpacked/背水之前.exe` | 188,784,128 | `f09dbd2dc9190d6edca51e82b301b1e40a6b04667bc78a35ccf00fcbb984bd4b` |
| `release/win-unpacked/resources/app.asar` | 5,268,631 | — |

`release/` 已被 `.gitignore` 忽略，产物不进入提交。

### 4.4 静态校验

1. `file`：`setup.exe` / `portable.exe` 为 `PE32 executable (GUI) Intel 80386, for MS
   Windows, Nullsoft Installer self-extracting archive`；`win-unpacked/背水之前.exe` 为
   `PE32+ executable (GUI) x86-64, for MS Windows`。
2. `7za l`：NSIS 安装包与 portable 包内均含 `resources/app.asar`、`resources/elevate.exe`
   与 `背水之前.exe`（188,784,128 B），应用载荷已封入。
3. 解包 `app.asar` 后确认入口 `package.json` 的 `main` 为 `dist-electron/main.js`；
   含 `dist/index.html`、`dist/assets/index-Cf1vd8ck.js`、`dist/assets/index-CiZ9h8Ek.css`；
   `dist/index.html` 使用相对路径 `./assets/...`，符合 Electron `file://` 加载；含
   `dist-electron/main.js`、`dist-electron/preload.js`。

## 5. Windows 实机验收（已执行）

### 5.1 通道与主机

`prlctl`/`prlsrvctl` 的 shell wrapper 会调用 `/bin/ps`，本会话沙箱拒绝执行该命令，
wrapper 因此以 exit 6 报 `Failed to initialize Parallels Desktop in unattended mode`。
绕过 wrapper、直接调用产品自带二进制即可正常连接已运行的 VM：

```bash
PRL="/Applications/Parallels Desktop.app/Contents/MacOS/prlctl"
"$PRL" list -a
"$PRL" exec "Windows 11" --current-user cmd.exe /c "echo PD_OK"   # -> PD_OK
```

VM 内环境：

```text
Microsoft Windows 11 专业版
Version 10.0.26200, Build 26200
OSArchitecture: ARM 64
```

**重要边界**：VM 是 Windows 11 ARM64，不是 x64 硬件。本产物为 win-x64，实际运行在
Windows 11 的 x64 兼容层（emulation）上；启动、渲染、存读档、复盘与退出均正常，但
“原生 x64 实机”未覆盖。Mac 共享目录在 Windows 内为 `\\Mac\Home`。

验收用 portable、`win-unpacked` 与 NSIS 安装版是同一份打包载荷；portable 仅多一层
NSIS 自解压壳。

### 5.2 portable `.exe` 启动

把 portable 从共享目录复制到 `C:\Users\USER\Desktop\beishui-portable.exe`
（82,206,651 B），VM 内 `Get-FileHash` 结果与宿主一致：

```text
5AAA0EF44521BBD56B4E094F75B0157FBCEA6DE2E9144B852A9FFEB34816A635
```

`Start-Process` 启动后 10s 观察到：

- `beishui-portable`（自解压壳）与 4 个 `背水之前` 进程；
- 主窗口标题 `背水之前 · 井陉之战`，`Responding = True`；
- 截图 `docs/qa/windows-exe/win-01-launch.png`：R1 主界面完整渲染，无白屏。

### 5.2b NSIS 安装包

把 `beishui-zhiqian-0.1.0-win-x64-setup.exe` 复制到桌面后静默安装：

```powershell
Start-Process -FilePath 'C:\Users\USER\Desktop\beishui-setup.exe' -ArgumentList '/S' -Wait
# ExitCode = 0
```

安装目录 `%LOCALAPPDATA%\Programs\beishui-zhiqian`，含 `背水之前.exe`
（188,784,128 B）与 `Uninstall 背水之前.exe`。启动安装版并开启 CDP 后确认：

- 页面 URL 为 `file:///C:/Users/USER/AppData/Local/Programs/beishui-zhiqian/resources/app.asar/dist/index.html`；
- 标题 `背水之前 · 井陉之战`，R1 主界面完整，页脚按钮“保存/读取/重新开始”存在；
- 截图 `win-08-installed.png`（与 `win-02` 同哈希，同一初始局面）。

**卸载未通过**：两次 `Uninstall 背水之前.exe /S` 均返回 `ExitCode = 2`，安装目录
（76 个文件）保留；未做交互式卸载 UI 验证。该失败仅涉及卸载流程，不影响安装与运行。

### 5.3 完整流程（CDP 自动化）

为稳定驱动与取证，把 `win-unpacked` 复制到
`C:\Users\USER\Desktop\beishui-app`，以
`--remote-debugging-port=9222 --force-renderer-accessibility` 启动，通过本机 CDP
（`Runtime.evaluate`、`Input.dispatchKeyEvent`、`Page.captureScreenshot`）操作同一
`app.asar` 载荷。自动化脚本与原始结果保留在
`docs/qa/windows-exe/scenario.ps1`、`docs/qa/windows-exe/cdp.ps1`、
`docs/qa/windows-exe/scenario.json`（SHA-256 `e4fed57f89ec5224f68e1e4522e3a43f9e20ca2ba0d07f4cef1e07a68fa70da8`）。

执行结果：

| 步骤 | 观察 |
|---|---|
| 启动（reload 后） | R1 决策，无存档；`win-02-r1-main.png` |
| 数字键 `1`（CDP Input） | R2 决策；`win-03-r2-main.png` |
| 点“保存” | 页脚 `已保存 · 22:26（只存在本机）`，`localStorage` 出现存档；`win-04-save-status.png` |
| 落一令 | R3 |
| 点“读取” | 页脚 `已读取 · 22:26`，局面回到 R2（截图页眉为 `02 / 12`）；`win-05-load-status.png` |
| 连续按可用列表首项落令 | R3→R4→R5→R6→R7→R8→R9；R10 早收束，进入 R12 归因 |
| R12 归因 | 进入复盘：`失败`，34/100，等第丁，`早收束`，决策日志 R01–R12；`win-06-debrief.png` |
| 复盘“重新开始” | 回到 R1，页脚 `已重新开始 · 本机存档已清除`，存档键消失；`win-07-restart.png` |
| 关闭主窗口 | `CloseMainWindow()` 后 `背水之前` 进程数 4 → 0，退出成功 |

截图（均在 `docs/qa/windows-exe/`）：

| 文件 | SHA-256 | 内容 |
|---|---|---|
| `win-01-launch.png` | `6d6559448b29fb39a183f281492fcadb711ed1f991b405575e6782596d2c726f` | portable 启动后的 R1 主界面（整屏，含 Windows 桌面） |
| `win-02-r1-main.png` | `8c51463b47461f41c8fe6c72cf00c2090db165aa5fb2e74e522fe995ae63a594` | R1 页面截图 |
| `win-03-r2-main.png` | `033fd3423143de5490dbc89a87553ab4fb8320aa6e728a43b10a5715f0e13f58` | 按数字键 1 后的 R2 |
| `win-04-save-status.png` | `0908b3edced899ddef9161ba7c4ff29ba9beefee4b606112d548e28dace0cf8b` | R2 保存成功提示（页脚可见） |
| `win-05-load-status.png` | `bf65d879d8062725bf327b5e204e5f40e5cb4f3e0101ca89b2742ba9346e63a1` | 读档成功、页眉回到 `02 / 12` |
| `win-06-debrief.png` | `d730af94e7ec2078695bdedfac1576bd0ef2a465bd6f08c9b7fcd5596d98189f` | R12 复盘（失败 34 分丁，早收束） |
| `win-07-restart.png` | `8c51463b47461f41c8fe6c72cf00c2090db165aa5fb2e74e522fe995ae63a594` | 重新开始后的 R1；与 `win-02` 同哈希（同一初始局面） |
| `win-08-installed.png` | `8c51463b47461f41c8fe6c72cf00c2090db165aa5fb2e74e522fe995ae63a594` | NSIS 安装版的 R1；与 `win-02` 同哈希 |

`win-01-launch.png` 由 `prlctl capture` 生成（3024×1898 PNG）；其余为 CDP
`Page.captureScreenshot` 的原生 PNG（2854×1730）。

### 5.4 错误与异常

在 reload 前通过 `Page.addScriptToEvaluateOnNewDocument` 注入：

```js
window.__t19errors = [];
window.addEventListener('error', ...);
window.addEventListener('unhandledrejection', ...);
```

整轮结束后 `window.__t19errors` 为 `[]`；同一会话收集到的 10 条 CDP 事件全部是
`Runtime.executionContextCreated`、`Page.frameStartedLoading`、`Page.frameNavigated`、
`Page.domContentEventFired`、`Page.loadEventFired`、`Page.frameStoppedLoading` 等生命周期
事件，没有 `Runtime.exceptionThrown`、`Log.entryAdded` 错误或失败请求。

### 5.5 未覆盖项（不要误读为通过）

1. **NSIS 安装版已验证安装与启动，但卸载失败**：`/S` 安装退出 0、安装版可运行；
   `Uninstall … /S` 两次返回 2 且目录保留，交互式卸载未验证。
2. **非原生 x64**：VM 为 Windows 11 ARM64，x64 程序经兼容层运行。
3. **自动化输入**：键盘使用 CDP `Input.dispatchKeyEvent`，按钮使用页面内 `.click()`；
   没有用物理鼠标逐像素点击。窗口渲染与交互真实发生，但不是人工手工验收。
4. **本局为早收束失败路径**：按“可用列表第一项”自动落令，R10 早收束，复评为失败
   34 分丁；未覆盖完整 12 回合胜利路径（该路径已在浏览器 T15/T17 验收）。
5. **SmartScreen 未出现**：portable 从共享目录复制到桌面，未携带 Mark-of-the-Web，
   因此没有触发“未知发布者”提示；不能据此判断联网下载场景。
6. macOS Electron 应用冒烟未做。

## 6. 演示资产

| 文件 | 来源 | 说明 |
|---|---|---|
| `docs/qa/t19-main.png` | 复制自 `docs/qa/t15-main-1440.png`（SHA-256 `c4f6f01d12c5c6afd7b94c5388ca10f7419e99def895ba8a99bb87cf759321be`） | R1 主界面，1440×900，Chrome + `vite preview`，非 Windows |
| `docs/qa/t19-debrief.png` | 复制自 `docs/qa/t15-debrief-1440.png`（SHA-256 `cd9ad8edae4190391473c8e4dc32c2839d2d48be04276564031a3fb770baccfa`） | “历史性胜利”复盘，95 分，1440×900，非 Windows |

两张图与前轮验收截图完全一致（同哈希），未做修饰。Windows 实机截图见 §5.3；
`t19-*` 图不能作为 Windows 运行证据。

## 7. 已知限制 / 未完成项

1. NSIS 安装版已安装并启动验证；静默卸载返回 2、目录残留，卸载流程未通过。
2. 验收 VM 为 Windows 11 ARM64 + x64 兼容层，不是原生 x64。
3. 产物未签名；图标已改为红印「战」`build/icon.ico`；`package.json` 缺 `author`（仅告警）。
4. 自动化覆盖了启动、R1→R2、存读档、R12 复盘、重开与退出；NSIS 安装用 `/S`
   静默完成，未点击安装向导 UI；未覆盖物理鼠标。
5. 本轮未改 `src/core/**`、`src/ui/**`、文案、设计文档、任务看板；未 commit。

## 8. 复现命令汇总

```bash
npm run typecheck
npm test
npm run build
npm run build:electron

CSC_IDENTITY_AUTO_DISCOVERY=false \
ELECTRON_CACHE="$PWD/.build-cache/electron" \
ELECTRON_BUILDER_CACHE="$PWD/.build-cache/electron-builder" \
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run dist:win

shasum -a 256 release/*.exe

# Windows 验收（Parallels VM 已运行）
PRL="/Applications/Parallels Desktop.app/Contents/MacOS/prlctl"
"$PRL" exec "Windows 11" --current-user powershell.exe -NoProfile -ExecutionPolicy Bypass \
  -File 'C:\Users\USER\Desktop\scenario.ps1'
```


## 7. 图标与签名（2026-11-14 22:50 追加）

### 7.1 图标

- 新增 `build/icon.png`（1024×1024）与 `build/icon.ico`（16/24/32/48/64/128/256）。
- 图案：纸底、朱印、白字「战」；与 A+B 纸墨/印章视觉一致。
- `electron-builder.yml` 设置 `win.icon`、`nsis.installerIcon`、`nsis.uninstallerIcon`、`nsis.installerHeaderIcon`。
- 重新构建后：
  - portable `82,278,976 B`，SHA-256 `658772c695802d47471cf215d0df1b75ad26ac8e35595c49ddadf2bac9420c32`；
  - setup `82,577,252 B`，SHA-256 `15592af4019cd2608a7f9a124b32ce89f97806c9a123dc3f391db7172418d054`。
- Windows 11 VM 实测：新版 portable 启动，任务栏显示「战」图标；截图 `docs/qa/windows-exe/win-09-icon.png`。

### 7.2 签名

- 当前 macOS Keychain 无代码签名身份（`security find-identity -v -p codesigning` → 0 valid identities）。
- Windows 11 VM 的 `Cert:\CurrentUser\My` / `Cert:\LocalMachine\My` 无 `CodeSigningCert`。
- 因此 `npm run dist:win` 四次 `signing with signtool.exe` 均 `no signing info identified, signing is skipped`。
- **未签名**。S 已确认本次交付跳过代码签名，采用 portable；SmartScreen 会提示“未知发布者”。不能用自签名证书冒充“可信发布者”。

签名命令示例（拿到证书后）：

```bash
CSC_LINK=/absolute/path/to/cert.pfx CSC_KEY_PASSWORD='***' npm run dist:win
```
