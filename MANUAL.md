# AnaVideo（解视）操作说明

AnaVideo（解视）意为「解析视频」。它帮你在本地解析/分析一个参考视频，产出用于后续视频复刻的分析材料。**本地视频不会上传到服务端**，一次只处理一个视频。

安装与排障见 [INSTALL.md](./INSTALL.md)；协议与来源见 [NOTICE.md](./NOTICE.md)。

## 1. 使用前的三条规则

1. **来源二选一**：给出视频链接（`videoUrl`）**或**本地视频文件（`localVideoPath`），不能同时给两个。
2. **必须给输出目录**（`outputDir`）：分析材料会写到这个目录；目录不存在会自动创建。
3. **确认合规声明**：第一次调用会先展示免责声明；确认你对视频有合法权利后，再带 `acknowledgeCompliance: true` 重新调用，分析才会开始。

如果漏填来源、两个来源都填了，或没填输出目录，插件会提示你补齐，不会开始分析。

## 2. 典型使用流程

```text
用户提出分析请求
   ↓
插件校验输入（来源二选一 + 输出目录）
   ↓
展示合规与免责声明 → 用户确认
   ↓
检测本地环境（Node / ffmpeg / ffprobe / Chrome 等）
   ↓
检测或安装本地复刻引擎（已有则跳过）
   ↓
解析视频 → 输出 analysis.json / MOTION_DESIGN.md / 抽帧
   ↓
用户人工审片，补全复刻草稿
```

## 3. 具体示例

以下示例提示词都以插件名 **AnaVideo（解视）** 开头，便于 DSH 明确选择本插件的工具，避免与其他插件混淆。

### 示例 1：分析本地视频

你说：

```text
用 AnaVideo（解视）分析本地视频 D:/refs/promo.mp4，输出目录 D:/video-out，为视频复刻做准备
```

插件会先返回合规声明；你确认后，模型会用类似下面的参数调用工具：

```js
anavideo_prepare({
  localVideoPath: "D:/refs/promo.mp4",
  outputDir: "D:/video-out",
  acknowledgeCompliance: true
})
```

完成后得到：

```text
D:/video-out/
└── anavideo-local-<时间戳>/
    ├── analysis.json
    ├── MOTION_DESIGN.md
    └── frames/frame-01.jpg ... frame-06.jpg
```

`analysis.json` 包含时长、编码、分辨率、帧率等元数据，以及估算的镜头切换点和抽帧时间。`MOTION_DESIGN.md` 是按 Keep / Replace / Timing / Materials and sound / Review 组织的人工审片草稿。

### 示例 2：分析在线链接

你说：

```text
用 AnaVideo（解视）分析这个视频链接 https://video.example.invalid/videos/demo-001.mp4，输出目录 D:/video-out
```

确认合规声明后：

```js
anavideo_prepare({
  videoUrl: "https://video.example.invalid/videos/demo-001.mp4",
  outputDir: "D:/video-out",
  acknowledgeCompliance: true
})
```

说明：

- 插件**默认不下载**第三方视频内容，只做 URL 校验。
- 如果本机安装了 `yt-dlp`，会额外读取公开元数据（标题、时长、上传者等）写入 `analysis.json`；否则只生成待办清单。
- 在线链接不会产生抽帧图片，因为本地没有媒体文件。若你已获授权并想做帧级分析，请先把视频合法保存到本地，再按示例 1 处理。

### 示例 3：只检查环境

```text
用 AnaVideo（解视）检查一下我的环境能不能用这个插件
```

```js
anavideo_check_env({})
```

返回 Node.js、npm、Git、FFmpeg/FFprobe、Chrome/Chromium、yt-dlp 的检测结果，以及缺失时的安装/升级指引。也会显示本地复刻引擎的源码目录、是否已安装、保留了多少协议声明文件，以及 DSH 中是否已有同名 MCP 配置。

### 示例 4：只准备本地复刻引擎

```text
用 AnaVideo（解视）把本地复刻引擎准备好，先不要分析视频
```

```js
anavideo_setup({})
```

已存在源码或依赖时会跳过；不存在时会下载到 `~/.anavideo/engine` 并安装依赖。上游 `LICENSE` / `NOTICE` 等文件原样保留。

### 示例 5：让 DSH 能调用本地引擎能力

```text
用 AnaVideo（解视）把本地引擎注册到 DSH，先给我看配置预览
```

先预览配置：

```js
anavideo_register_mcp({ confirm: false })
```

确认无误后写入：

```js
anavideo_register_mcp({ confirm: true })
```

然后**重启 DSH**。之后模型可以看到形如 `mcp__anavideo__<tool>` 的工具，用于继续视频复刻流程。

如果当前 profile 没有 MCP 客户端，先执行：

```bash
dsh plugin --profile <profile名> add @deepseek-ai/dsh-mcp-client
```

其中 `<profile名>` 是 **DSH 的 profile 名称**（Web UI 用 `web`，桌面客户端用 `desktop`），不是插件名；插件自身的包名是 `dsh-anavideo`。

如果你用的是 DSH 桌面客户端：本插件可用，但必须把 `--profile` 换成 `desktop`，并使用桌面端菜单「管理 dsh 命令…」安装的命令；先启动一次桌面端完成初始化、完全退出后再安装，装完重新打开桌面端。详见 [INSTALL.md](./INSTALL.md) 的 2.1 节。

### 示例 6：核查协议声明

```text
用 AnaVideo（解视）核查已下载源码的协议声明文件
```

```js
anavideo_license_status({})
```

列出已下载源码中的 `LICENSE` / `NOTICE` / `NOTICES.txt` 等文件清单，用于合规核查。

## 4. 工具与参数速查

| 工具 | 常用参数 | 作用 |
| --- | --- | --- |
| `anavideo_prepare` | `videoUrl` 或 `localVideoPath`、`outputDir`、`acknowledgeCompliance`、`setupEngine`、`registerMcp` | 完整分析流程 |
| `anavideo_check_env` | 无 | 环境检测与指引 |
| `anavideo_setup` | 无 | 本地引擎源码/依赖准备 |
| `anavideo_register_mcp` | `confirm` | 预览或写入 MCP 配置 |
| `anavideo_license_status` | 无 | 协议声明文件清单 |

`setupEngine` 默认 `true`；若你只想做纯分析、不想触发引擎准备，可传 `setupEngine: false`。`registerMcp` 默认 `false`，需要时再传 `true`。

## 5. 分析结果怎么用

1. **看抽帧**：打开 `frames/` 里的图片，确认构图、文字层级、色彩和节奏。
2. **改草稿**：在 `MOTION_DESIGN.md` 里补全 Keep（保留的运动语言）、Replace（要替换的品牌/文案/素材）、Timing（人工校准的时间点）。
3. **继续复刻**：注册本地引擎 MCP 后，在 DSH 中使用其重建工作流，把素材和草稿作为参考。
4. **审片校验**：对照原片逐段检查钩子、转场、文字安全区、声音落点。

注意：抽帧和场景切点是机器估算，**不能推断逐字字幕时间**，也不能替代人工审片与版权判断。

## 6. 常见问题

| 问题 | 处理 |
| --- | --- |
| 提示“缺少视频输入” | 二选一提供视频链接或本地视频路径 |
| 提示“输入冲突” | 一次只给一个来源，删掉另一个 |
| 提示“缺少输出目录” | 给出一个目录，如 `D:/video-out` |
| 提示缺少 ffmpeg/ffprobe | 按 `anavideo_check_env` 给出的命令安装 |
| 本地视频路径报错 | 用绝对路径，确认文件存在且非空 |
| 在线链接没有抽帧 | 正常现象；链接默认不下载媒体 |
| 想一次处理多个视频 | 不支持；请逐个调用，每次给不同输出目录 |
| 工具没出现 | 重启 DSH；确认插件已安装且 profile 正确 |
| MCP 工具没出现 | 安装 `@deepseek-ai/dsh-mcp-client`，执行 `anavideo_register_mcp({ confirm: true })` 后重启 |

## 7. 配置覆盖（进阶）

在 profile 或机器级 `cordis.patch.yml` 中按 `id` 覆盖配置；DSH 的 `config` 是整行替换，覆盖时请写全需要的字段：

```yaml
- id: anavideo
  name: dsh-anavideo
  config:
    sourceDir: ''
    dataDir: ''
    installDependencies: true
    buildStudio: false
    frameCount: 6
    enableSceneDetect: true
    sceneThreshold: 0.35
    maxSceneDetectSeconds: 180
    commandTimeoutMs: 600000
    dshHome: ''
    registerMcpByDefault: false
```

## 8. 免责声明

本插件仅做本地技术分析，不授予任何复制、改编、传播视频的权利。请确认你对所分析/复刻的视频拥有合法权利（著作权、肖像权、商标权、平台条款等），不要用于侵权或违法用途。成品发布前请自行完成合规审查。
