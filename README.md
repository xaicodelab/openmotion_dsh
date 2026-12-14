# AnaVideo（解视）

**AnaVideo（解视）**，意为「解析视频」。这是面向 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 的插件：在用户本地解析/分析一个参考视频（本地文件或在线链接），生成供后续视频复刻使用的分析材料。

**本插件不包含底层复刻引擎的源码。** 安装或首次使用时才会检测本地是否已有该引擎源码；没有时才下载到独立目录，并原样保留其 `LICENSE`、`NOTICE` 等上游声明文件。

## 功能

- 输入校验：一次只接受一个来源（`videoUrl` 或 `localVideoPath` 二选一），并要求提供输出目录；首次使用给出示例。
- 环境检测：Node.js 版本（本地引擎最低 `>=22.18.0`，推荐 `26.11.1`）、npm、Git、FFmpeg/FFprobe、Chrome/Chromium、可选 `yt-dlp`，缺失则给出安装/升级指引。
- 幂等安装：检测已有引擎源码则跳过；否则用官方命令克隆到 `~/.anavideo/engine` 并按需 `npm ci` / `npm run build:studio`。
- 本地分析：`ffprobe` 元数据、镜头切换估算、抽帧、`analysis.json`、`MOTION_DESIGN.md` 草稿。
- 在线链接：只做 URL 校验；若安装 `yt-dlp` 则读取公开元数据。**默认不下载第三方视频内容。**
- 可选：向 DSH 机器级 `cordis.patch.yml` 写入本地引擎 MCP 配置（带标记、可重复更新、写入前备份）。

## 安装

更多安装方式与排障说明见 [INSTALL.md](./INSTALL.md)；用户操作说明与示例见 [MANUAL.md](./MANUAL.md)。

```bash
# 从本目录安装到 web profile（目录必须含 package.json）
dsh plugin --profile web add /absolute/path/to/anavideo-plugin

# 说明：web 是 DSH 的 profile 名称（不是插件名），插件包名是 dsh-anavideo
# 桌面客户端用户请改为 --profile desktop，并使用桌面端自带的 dsh 命令；详见 INSTALL.md
# 或从 GitHub 安装（若为源码安装，pnpm 10+ 需在 profile 的 pnpm-workspace.yaml 允许构建脚本）
dsh plugin --profile web add github:<user>/<repo>
```

安装后重启 DSH。插件的 `postinstall` 会尝试准备本地引擎；如果 pnpm 阻止了生命周期脚本或环境缺依赖，插件在运行时会再次检测并提示，也可以手动调用 `anavideo_setup`。

跳过安装时准备：

```bash
ANAVIDEO_SKIP_INSTALL=1 dsh plugin --profile web add /absolute/path/to/anavideo-plugin
```

## 首次使用示例

一次只给一个视频来源，并给出输出目录。示例提示词以插件名 **AnaVideo（解视）** 开头，便于 DSH 明确选择本插件：

```text
用 AnaVideo（解视）分析本地视频 D:/refs/promo.mp4，输出目录 D:/video-out，为视频复刻做准备
```

```text
用 AnaVideo（解视）分析视频链接 https://video.example.invalid/videos/demo-001.mp4，输出目录 D:/video-out
```

模型需要先展示合规与免责声明，你确认后带着 `acknowledgeCompliance: true` 再调用 `anavideo_prepare`，分析才会开始。

## 工具

| 工具 | 作用 |
| --- | --- |
| `anavideo_prepare` | 主入口：校验输入、环境/引擎检测、生成分析材料 |
| `anavideo_check_env` | 只做环境检测并输出安装/升级指引 |
| `anavideo_setup` | 只做本地引擎源码检测/下载与依赖安装（幂等） |
| `anavideo_register_mcp` | 预览/写入本地引擎 MCP 配置（`confirm: true` 才写入） |
| `anavideo_license_status` | 查看已下载源码中的协议/声明文件清单 |

`anavideo_register_mcp` 写入的是机器级 `$DSH_HOME/cordis.patch.yml`（对所有 profile 生效），写入前会备份。若当前 profile 未安装 `@deepseek-ai/dsh-mcp-client`，先执行 `dsh plugin --profile web add @deepseek-ai/dsh-mcp-client`，然后重启 DSH。

主工具参数：

```js
{
  videoUrl: 'https://video.example.invalid/videos/demo-001.mp4',            // 与 localVideoPath 二选一
  localVideoPath: 'D:/refs/promo.mp4', // 与 videoUrl 二选一；不会上传
  outputDir: 'D:/video-out',          // 必填，目录不存在会自动创建
  acknowledgeCompliance: true,         // 确认合规声明后开始分析
  setupEngine: true,                   // 默认 true
  registerMcp: false                   // 默认 false
}
```

输出目录结构：

```text
D:/video-out/
└── anavideo-local-<timestamp>/
    ├── analysis.json        # ffprobe 元数据、镜头切点、抽帧路径、环境信息
    ├── MOTION_DESIGN.md     # Keep / Replace / Timing / Review 草稿
    └── frames/frame-01.jpg ...
```

`MOTION_DESIGN.md` 遵循 Motion.md / MOTION_DESIGN 思路，仅作为人工审片前的草稿；逐字字幕时间无法由抽帧推断。

## 配置

在 profile 或机器级 `cordis.patch.yml` 中按 `id` 覆盖本插件配置行。**注意 DSH 的 `config` 是整行替换而不是深合并**，覆盖时请把需要的字段全部写上。

```yaml
- id: anavideo
  name: dsh-anavideo
  config:
    sourceDir: ''                 # 空则用 ~/.anavideo/engine
    dataDir: ''                   # 空则用 ~/.anavideo/data
    installDependencies: true
    buildStudio: false
    frameCount: 6
    enableSceneDetect: true
    sceneThreshold: 0.35
    maxSceneDetectSeconds: 180
    commandTimeoutMs: 600000
    dshHome: ''                   # 空则用 $DSH_HOME 或 ~/.dsh
    registerMcpByDefault: false
```

可用环境变量：`ANAVIDEO_SKIP_INSTALL`、`ANAVIDEO_SOURCE_DIR`、`ANAVIDEO_DATA_DIR`、`DSH_HOME`。

## 环境要求

| 依赖 | 要求 | 用途 |
| --- | --- | --- |
| Node.js | `>=22.18.0`（推荐 `26.11.1`；DSH 自身要求 `^22.19.0 || >=24`） | 运行本地引擎 / DSH |
| npm / Git | 需安装 | 获取源码与依赖 |
| FFmpeg + FFprobe | 需安装 | 本地视频元数据、抽帧、场景检测 |
| Chrome / Chromium | 本地预览与导出需要 | 引擎渲染；仅做元数据分析时可选 |
| yt-dlp | 可选 | 读取在线链接的公开元数据 |

安装指引示例：Windows `winget install Gyan.FFmpeg`、`winget install Git.Git`；macOS `brew install ffmpeg git`；Debian/Ubuntu `sudo apt install ffmpeg git`。工具会在检测失败时输出对应指引。

## 协议合规

- 本插件许可证：**Apache-2.0**（见 [LICENSE](./LICENSE)）。
- 底层开源引擎及其第三方代码、模板、媒体、字体各自遵循其上游许可证；来源与归属详见 [NOTICE.md](./NOTICE.md)。
- 插件只调用官方源码安装命令克隆仓库，不复制、不删改上游 `LICENSE` / `NOTICE` / `NOTICES.txt` / `THIRD_PARTY_NOTICES` 等文件；只新增一个自己的 `.anavideo-engine-install.json` 标记文件。
- 若目标目录已存在但不是有效源码，插件拒绝覆盖并提示换目录。
- 底层引擎官方也为多数 Agent 场景提供 **Cloud MCP** 免本地安装路径；本插件面向需要本地源码与本地视频分析的场景，两者不要重复挂载同名 MCP。

## 免责声明

本插件仅在你的本地设备上做技术解析/分析，**本地视频不会上传到服务端**；在线链接只读取你明确提供的 URL。请自行确认你对所分析/复刻的视频拥有合法权利（著作权、肖像权、商标权、平台条款等），不要用于侵权或违法用途。插件不授予任何复制、改编、传播视频的权利，也不对分析结果或后续使用后果承担责任。成品发布前请自行完成合规审查。

## 自检

```bash
npm run check
```

自检只做本地校验与读取，不联网、不下载源码、不修改 DSH 配置；并会检查面向用户的文案是否出现底层引擎品牌名。
