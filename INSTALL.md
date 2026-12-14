# AnaVideo（解视）安装说明

本文档说明两种安装方式：**从当前源码目录安装**，以及**插件上架到各 DSH 插件市场后由用户安装**。

插件包名：`dsh-anavideo`  
插件标识：`dsh-anavideo`  
bundle 挂载行：`cordis.patch.yml`（`dsh.bundle.patch` 已声明）

## 1. 安装前准备

| 依赖 | 要求 | 说明 |
| --- | --- | --- |
| DSH | 可运行 `dsh` 命令 | 若用 npx 运行，把下文 `dsh` 换成 `npx @deepseek-ai/dsh` |
| Node.js | `^22.19.0 || >=24.0.0` | DSH 自身要求；底层复刻引擎最低 `>=22.18.0`，推荐 `26.11.1` |
| Git | 需安装 | 安装时下载底层引擎源码 |
| npm | 随 Node.js 安装 | 安装引擎依赖 |
| FFmpeg / FFprobe | 需安装 | 本地视频解析必需 |
| Chrome / Chromium | 建议安装 | 引擎预览与导出需要；仅做元数据分析时可选 |

`yt-dlp` 为可选项，用于读取在线链接的公开元数据。

确认 DSH 可用：

```bash
dsh --version
```

若本机没有 DSH，可先按官方方式启动一次以完成安装：

```bash
npx @deepseek-ai/dsh web
```

注意：这里的 `web` 是启动 Web UI 的子命令；下文安装命令里的 `web` 是 profile 名，两者含义不同。

## 2. 源码安装（当前目录）

当前目录就是插件包根目录（含 `package.json`、`index.js`、`cordis.patch.yml`）。

```bash
# 语法：dsh plugin --profile <profile名> add <插件目录绝对路径>
dsh plugin --profile <profile名> add /absolute/path/to/anavideo-plugin
```

其中 `<profile名>` 是 **DSH 的 profile 名称（不是插件名）**，`<插件目录绝对路径>` 是当前插件包根目录。插件自身的包名是 `dsh-anavideo`，不要写在这个位置。

具体示例（Windows）：

```bash
dsh plugin --profile web add E:/path/to/anavideo-plugin
```

上面命令中：

- `web` = **profile 名称**（最常用的 Web UI profile），不是插件名；也可换成 `desktop`、`headless` 或你自建的 profile。
- `E:/path/to/anavideo-plugin` = 插件目录绝对路径。
- 插件名 `dsh-anavideo` 只出现在卸载命令和市场安装包名中。

如果机器上是 `npx` 方式运行 DSH：

```bash
npx @deepseek-ai/dsh plugin --profile <profile名> add /absolute/path/to/anavideo-plugin
```

说明：

- `--profile` 后的值决定把插件装进哪个运行组合；可用 `dsh plugin --profile <profile名> list --depth 0` 查看该 profile 已装的插件。
- `add` 的参数必须是**含 `package.json` 的目录**，不要指向 `lib/` 或 `src/`。
- 安装后需要**重启 DSH**，插件才会进入组合并注册工具。

安装时发生的事情：

1. `postinstall` 脚本检测 Node.js / npm / Git 等环境。
2. 若本地没有底层引擎源码，则克隆到独立目录 `~/.anavideo/engine`；已存在则跳过。
3. 克隆后执行 `npm ci`；已完成则跳过。
4. 上游 `LICENSE` / `NOTICE` 等文件原样保留，插件只新增自己的标记文件 `.anavideo-engine-install.json`。

如果 pnpm 阻止了生命周期脚本，或本机暂时缺依赖，安装不会被中断；首次使用插件时通过 `anavideo_setup` 或 `anavideo_prepare` 会自动重试。也可主动跳过安装时准备：

```bash
ANAVIDEO_SKIP_INSTALL=1 dsh plugin --profile web add /absolute/path/to/anavideo-plugin
```

### 2.1 使用 DSH 桌面客户端的用户

**可以使用本插件**，但要注意 profile 隔离：`web` 是 Web UI 的 profile，桌面客户端独占 `desktop` profile（`$DSH_HOME/profiles/desktop`）。装到 `web` 的插件不会出现在桌面端，两个 profile 之间不会自动同步。

安装步骤：

1. 先启动一次桌面客户端，让它初始化 `desktop` profile，然后**完全退出**桌面端（Windows 注意托盘图标也要退出）。
2. 使用**桌面客户端自带的 dsh 命令**（桌面端菜单「管理 dsh 命令…」中安装/修复的命令），而不是另外用 npm 安装的 `dsh`：

   ```bash
   # 插件目录绝对路径
   dsh plugin --profile desktop add /absolute/path/to/anavideo-plugin

   # 验证
   dsh plugin --profile desktop list --depth 0

   # 卸载
   dsh plugin --profile desktop remove dsh-anavideo
   ```

3. 重新打开桌面客户端，工具即可在桌面端会话中使用。

其他说明：

- `desktop` 是保留 profile 名：普通 CLI 不能用它 `boot` / `--dump-config`；只有桌面端自带命令能管理它的插件。
- 如果插件已上架市场，也可以直接在桌面客户端的插件管理界面搜索 `dsh-anavideo` 安装，无需命令行。
- 本插件的 MCP 注册写入机器级 `$DSH_HOME/cordis.patch.yml`，对所有 profile 生效；但 `@deepseek-ai/dsh-mcp-client` 需要安装在 `desktop` profile 中（用上面的 `dsh plugin --profile desktop add @deepseek-ai/dsh-mcp-client`）。
- 插件配置若需覆盖，请写在 `$DSH_HOME/profiles/desktop/cordis.patch.yml`；机器级 patch 同样会被加载。

## 3. 从 GitHub 源码安装

插件发布到 GitHub 后，可直接从仓库安装：

```bash
dsh plugin --profile web add github:<user>/<repo>
```

建议固定提交以保护本机：

```bash
dsh plugin --profile web add github:<user>/<repo>#<commit-sha>
```

注意：

- Git 安装拿到的是源码，不是构建产物。本插件是**纯 JavaScript、无需构建**，因此不需要 `prepare` 构建步骤。
- pnpm 10+ 默认禁止依赖的生命周期脚本。若首次 `add` 因脚本被阻止而失败，按 pnpm 输出把包 key 写入当前 profile 的 `pnpm-workspace.yaml`：

  ```yaml
  allowBuilds:
    dsh-anavideo: true
  ```

  然后重新执行 `add`。请只对你信任的源码允许此项。若不想授权，可用 `ANAVIDEO_SKIP_INSTALL=1` 跳过，运行时再手动执行 `anavideo_setup`。

## 4. 上架到 DSH 插件市场后的用户安装

插件上架后，具体命令以市场详情页展示为准。常见分发形式及对应安装方式如下。

**统一说明：以下命令中的 `web` 都是 DSH 的 profile 名称（不是插件名），请按你实际使用的 profile 替换；插件自身的包名是 `dsh-anavideo`。桌面客户端用户请替换为 `desktop`，并使用桌面端自带的 dsh 命令（见 2.1 节）。**

### 4.1 npm 包分发（最常见）

市场列表提供包名 `dsh-anavideo` 时：

```bash
dsh plugin --profile web add dsh-anavideo
```

若市场提供带版本或标签的包，按其页面给出的完整包名替换上面命令。

### 4.2 GitHub 仓库分发

市场链接指向 GitHub 仓库时：

```bash
dsh plugin --profile web add github:<user>/<repo>
```

### 4.3 ZIP 压缩包分发

若市场提供 ZIP，先解压到本地目录，确认根目录含 `package.json`、`index.js` 和 `cordis.patch.yml`，再按源码目录方式安装：

```bash
dsh plugin --profile web add ./dsh-anavideo
```

不要指向 ZIP 内的 `lib/`、`src/` 等子目录。

### 4.4 市场一键命令

部分 DSH 插件市场会给出“复制安装命令”按钮；复制后在终端执行，并把 `--profile` 后的 profile 名改成你实际使用的 profile。执行完同样需要重启 DSH。

## 5. 验证安装

```bash
# 查看插件是否已进入 profile
dsh plugin --profile web list --depth 0

# 查看组合配置中是否出现本插件层
dsh --profile web --dump-config
```

预期在 `--dump-config` 中看到 `# == dsh-anavideo` 配置层。重启 DSH 后，会话中应能调用以下工具：

- `anavideo_prepare`
- `anavideo_check_env`
- `anavideo_setup`
- `anavideo_register_mcp`
- `anavideo_license_status`

若想让 DSH 调用本地引擎能力，还需确保当前 profile 有 MCP 客户端：

```bash
dsh plugin --profile web add @deepseek-ai/dsh-mcp-client
```

然后调用 `anavideo_register_mcp({ confirm: true })` 并重启 DSH。

## 6. 卸载与更新

```bash
dsh plugin --profile web remove dsh-anavideo
```

更新时，如果是本地目录安装，改完代码重启 DSH 即可；如果改了 `package.json` 或依赖，需要重新执行 `add`。从 npm/Git 安装的，按市场页面给出的版本升级命令或重新 `add` 指定版本/提交。

卸载插件不会删除下载到 `~/.anavideo/engine` 的本地引擎源码，也不会删除用户指定的输出目录；如需清理请自行处理。

## 7. 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| `dsh plugin list` 里没有插件 | `add` 指向的不是包根目录，或包名/目录层级错误 |
| 列表里有但工具不出现 | 忘记重启 DSH；或缺少 `dsh.bundle.patch` 声明 |
| 安装后提示环境缺失 | 按 `anavideo_check_env` 输出安装 Node.js / Git / FFmpeg / FFprobe / Chrome |
| 引擎源码下载失败 | 检查网络与 Git；可通过 `sourceDir` 配置指向已存在的本地引擎源码 |
| MCP 工具未出现 | 先安装 `@deepseek-ai/dsh-mcp-client`，再执行 `anavideo_register_mcp({ confirm: true })` 并重启 |
| 提示已有同名 MCP | 避免重复挂载；先检查 `$DSH_HOME/cordis.patch.yml` 与各 profile 的 patch 文件 |

## 8. 协议与免责

- 本插件采用 **Apache-2.0**，见 `LICENSE` 与 `NOTICE.md`。
- 插件**不打包底层引擎源码**；下载后原样保留上游协议与声明文件。
- 插件只做本地视频技术分析；本地视频不上传服务端。用户需自行确认对视频拥有合法权利，成品发布前完成合规审查。
