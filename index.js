import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

import { analyzeLocalVideo, analyzeVideoUrl } from './lib/analysis.js'
import {
  DSH_MIN_NODE,
  ENGINE_MIN_NODE,
  defaults,
  resolveDataDir,
  resolveDshHome,
  resolveSourceDir,
} from './lib/defaults.js'
import { detectEnvironment, formatEnvironmentReport } from './lib/env.js'
import {
  DISCLAIMER,
  FIRST_USE_EXAMPLE,
  validateRequest,
} from './lib/messages.js'
import {
  ensureInstalled,
  ensureSource,
  findExistingEngineMcp,
  registerMcp,
  setupStatus,
} from './lib/engine.js'

export const name = 'anavideo'
export const inject = ['tools']

export const Config = Schema.object({
  sourceDir: Schema.string().default(defaults.sourceDir),
  dataDir: Schema.string().default(defaults.dataDir),
  installDependencies: Schema.boolean().default(defaults.installDependencies),
  buildStudio: Schema.boolean().default(defaults.buildStudio),
  frameCount: Schema.number().default(defaults.frameCount),
  enableSceneDetect: Schema.boolean().default(defaults.enableSceneDetect),
  sceneThreshold: Schema.number().default(defaults.sceneThreshold),
  maxSceneDetectSeconds: Schema.number().default(defaults.maxSceneDetectSeconds),
  commandTimeoutMs: Schema.number().default(defaults.commandTimeoutMs),
  dshHome: Schema.string().default(defaults.dshHome),
  registerMcpByDefault: Schema.boolean().default(defaults.registerMcpByDefault),
})

function configOf(config) {
  const merged = { ...defaults, ...(config || {}) }
  for (const key of Object.keys(defaults)) {
    if (merged[key] === undefined || merged[key] === null || merged[key] === '') {
      merged[key] = defaults[key]
    }
  }
  return merged
}

function paths(config) {
  return {
    sourceDir: resolveSourceDir(config),
    dataDir: resolveDataDir(config),
    dshHome: resolveDshHome(config),
  }
}

function textTool({ name: toolName, description, parameters, execute }) {
  return defineTool({
    name: toolName,
    description,
    parameters,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    async execute(args) {
      try {
        return await execute(args || {})
      } catch (error) {
        return `### 执行失败\n${error?.message ?? String(error)}`
      }
    },
  })
}

async function setupEngine(config, logger) {
  const location = paths(config)
  const source = await ensureSource({
    sourceDir: location.sourceDir,
    repoUrl: config.repoUrl,
    branch: config.branch,
    timeoutMs: config.commandTimeoutMs,
    logger,
  })
  if (source.status === 'error') return { source, install: null }

  const install = await ensureInstalled({
    sourceDir: source.path,
    installDependencies: config.installDependencies,
    buildStudio: config.buildStudio,
    timeoutMs: config.commandTimeoutMs,
    logger,
  })
  return { source, install }
}

function formatSetupResult({ source, install }) {
  const lines = []
  if (!source) return '- 本地复刻引擎：未执行检测'
  if (source.status === 'exists') {
    lines.push(`- 本地复刻引擎源码：已存在，跳过下载（\`${source.path}\`）`)
  } else if (source.status === 'cloned') {
    lines.push(`- 本地复刻引擎源码：已下载到独立目录（\`${source.path}\`）`)
  } else {
    lines.push(`- 本地复刻引擎源码：失败 — ${source.message}`)
  }
  if (source.licenseFiles) {
    lines.push(`- 开源协议/声明文件：保留 ${source.licenseFiles.length} 个（含 \`${source.licenseFiles[0] ?? 'LICENSE'}\`），未修改上游文件`)
  }
  if (install) {
    if (install.status === 'skipped') lines.push('- 本地复刻引擎依赖：已安装，跳过')
    else if (install.status === 'installed') lines.push('- 本地复刻引擎依赖：安装完成')
    else lines.push(`- 本地复刻引擎依赖：失败 — ${install.message}`)
  }
  return lines.join('\n')
}

export function apply(ctx, rawConfig) {
  const config = configOf(rawConfig)
  const logger = ctx.logger

  ctx.tools.register(textTool({
    name: 'anavideo_prepare',
    description:
      'AnaVideo（解视）：解析/分析参考视频，为后续复刻准备材料。必须二选一提供 videoUrl 或 localVideoPath，并给出 outputDir；本地视频只在本地解析，不上传。首次使用会显示示例与免责声明。',
    parameters: {
      videoUrl: { type: 'string', description: '视频链接（http/https）。与 localVideoPath 二选一。' },
      localVideoPath: { type: 'string', description: '本地视频文件路径。与 videoUrl 二选一；文件不会上传。' },
      outputDir: { type: 'string', description: '输出目录，用于保存分析材料。建议绝对路径。' },
      acknowledgeCompliance: { type: 'boolean', description: '确认已阅读合规与免责声明，且对视频拥有合法权利。' },
      setupEngine: { type: 'boolean', description: '是否同时检测/下载并安装本地复刻引擎（默认 true）。' },
      registerMcp: { type: 'boolean', description: '是否把本地引擎 MCP 写入 DSH 配置（默认 false）。' },
    },
    async execute(args) {
      const request = await validateRequest(args)
      if (!request.ok) return request.message
      if (args.acknowledgeCompliance !== true) {
        return [
          '### 需要确认合规声明',
          `来源：${request.kind === 'local' ? `本地文件 \`${request.source}\`（不会上传）` : request.source}`,
          `输出目录：\`${request.outputDir}\``,
          '',
          '请阅读以下内容，确认后带上 `acknowledgeCompliance: true` 重新调用即可开始分析：',
          '',
          DISCLAIMER,
          '',
          FIRST_USE_EXAMPLE,
        ].join('\n')
      }

      const environment = await detectEnvironment()
      const location = paths(config)
      const result = [
        '# AnaVideo（解视）— 参考视频分析',
        `- 来源类型：${request.kind === 'local' ? '本地视频（仅本地解析，未上传）' : '在线链接'}`,
        `- 来源：${request.source}`,
        `- 输出目录：\`${request.outputDir}\``,
        '',
        formatEnvironmentReport(environment),
      ]

      if (environment.analysisBlockers.length) {
        result.push(
          '',
          '### 暂无法开始分析',
          '缺少本地视频分析所需的 ffmpeg/ffprobe。请按上面的指引安装后重试；本次未创建任何输出文件。',
        )
        return result.join('\n')
      }

      if (args.setupEngine !== false && environment.setupBlockers.length === 0) {
        const setup = await setupEngine(config, logger)
        result.push('', '## 本地复刻引擎检测/安装', formatSetupResult(setup))
      } else if (environment.setupBlockers.length) {
        result.push(
          '',
          '## 本地复刻引擎检测/安装',
          '- 跳过：本机缺少 Git/npm 或 Node 版本过低，请先按上面的指引处理。',
        )
      }

      const status = await setupStatus({ sourceDir: location.sourceDir })
      const engine = {
        sourceDir: status.sourceDir,
        valid: status.valid,
        installed: status.installed,
        licenseFiles: status.licenseFiles,
      }
      let analysis
      if (request.kind === 'local') {
        analysis = await analyzeLocalVideo({
          source: request.source,
          outputDir: request.outputDir,
          config,
          environment,
          engine,
        })
      } else {
        analysis = await analyzeVideoUrl({
          source: request.source,
          outputDir: request.outputDir,
          config,
          environment,
          engine,
        })
      }

      result.push(
        '',
        '## 分析完成',
        `- 工作目录：\`${analysis.workDir}\``,
        `- 元数据：\`${analysis.analysisPath}\``,
        `- 复刻草稿：\`${analysis.briefPath}\``,
        `- 抽帧：${analysis.frames.length} 张（本地视频）`,
        `- 估算镜头切换点：${analysis.scenes.length} 个`,
      )
      if (analysis.metadataError) result.push(`- 在线元数据说明：${analysis.metadataError}`)

      if (args.registerMcp === true || config.registerMcpByDefault) {
        const registration = await registerMcp({
          dshHome: location.dshHome,
          sourceDir: location.sourceDir,
          dataDir: location.dataDir,
          confirm: true,
        })
        result.push('', '## DSH MCP 注册', registration.note, `- 配置文件：\`${registration.path}\``)
      }

      result.push(
        '',
        '## 下一步',
        '1. 人工查看抽帧与 `MOTION_DESIGN.md`，补全 Keep/Replace/Timing 判断。',
        '2. 用 `anavideo_register_mcp` 注册本地引擎后，重启 DSH，再使用其重建工作流。',
        '3. 发布复刻成品前完成权利与合规审查。',
        '',
        SHORT_DISCLAIMER_FOOTER,
      )
      return result.join('\n')
    },
  }))

  ctx.tools.register(textTool({
    name: 'anavideo_check_env',
    description: '检查 Node.js 版本、npm、Git、FFmpeg/FFprobe、Chrome/Chromium、yt-dlp，并给出安装或升级指引。',
    parameters: {},
    async execute() {
      const environment = await detectEnvironment()
      const status = await setupStatus({ sourceDir: paths(config).sourceDir })
      const existingMcp = await findExistingEngineMcp({ dshHome: paths(config).dshHome })
      return [
        formatEnvironmentReport(environment),
        '',
        '## 本地复刻引擎状态',
        `- 源码目录：\`${status.sourceDir}\``,
        `- 是否为有效源码：${status.valid ? '是' : '否'}`,
        `- 依赖是否已安装：${status.installed ? '是' : '否'}`,
        `- 协议/声明文件：${status.licenseFiles.length} 个`,
        `- mcp.ts：${status.mcpEntry ?? '未找到'}`,
        '',
        '## DSH 中的引擎 MCP',
        existingMcp.length
          ? `检测到已有 serverName=anavideo 的配置，注册前请确认是否冲突：\n${existingMcp.map((item) => `- \`${item}\``).join('\n')}`
          : '未检测到已有的 anavideo MCP 配置。',
        '',
        `说明：本地引擎最低 Node.js ${ENGINE_MIN_NODE}（推荐 26.11.1）；DSH 要求 Node.js ${DSH_MIN_NODE} 以上。`,
      ].join('\n')
    },
  }))

  ctx.tools.register(textTool({
    name: 'anavideo_setup',
    description: '幂等地检测/下载本地复刻引擎源码到独立目录，并安装依赖。已存在则跳过；不修改或删除上游 LICENSE/NOTICE 文件。',
    parameters: {},
    async execute() {
      const environment = await detectEnvironment()
      if (environment.setupBlockers.length) {
        return ['### 无法安装本地复刻引擎', formatEnvironmentReport(environment)].join('\n')
      }
      const setup = await setupEngine(config, logger)
      const status = await setupStatus({ sourceDir: paths(config).sourceDir })
      return [
        '# 本地复刻引擎安装状态',
        formatSetupResult(setup),
        '',
        `- 源码目录：\`${status.sourceDir}\``,
        `- 协议/声明文件：${status.licenseFiles.length} 个（保留原样）`,
        '- 提示：底层引擎也提供 Cloud MCP 免本地安装方案；本插件针对需要本地源码分析的场景。',
      ].join('\n')
    },
  }))

  ctx.tools.register(textTool({
    name: 'anavideo_register_mcp',
    description: '生成并将本地复刻引擎的 stdio MCP 配置写入 DSH 机器级 cordis.patch.yml（仅追加带标记的块，支持重复调用更新）。',
    parameters: {
      confirm: { type: 'boolean', description: 'true 表示确认写入配置文件；false 只预览 YAML。' },
    },
    async execute(args) {
      const location = paths(config)
      const status = await setupStatus({ sourceDir: location.sourceDir })
      if (!status.valid) {
        return `### 尚未就绪\n未找到有效的本地复刻引擎源码：\`${location.sourceDir}\`。请先调用 \`anavideo_setup\`。`
      }
      const existingMcp = await findExistingEngineMcp({ dshHome: location.dshHome })
      const result = await registerMcp({
        dshHome: location.dshHome,
        sourceDir: location.sourceDir,
        dataDir: location.dataDir,
        confirm: args.confirm === true,
      })
      return [
        '# 本地引擎 MCP 配置',
        result.note,
        `- 目标文件：\`${result.path}\``,
        ...(existingMcp.length
          ? ['', '⚠️ 已存在 anavideo MCP 配置，请确认不会重复挂载：', ...existingMcp.map((item) => `- \`${item}\``)]
          : []),
        '',
        '## YAML 预览',
        '```yaml',
        result.snippet,
        '```',
        '',
        '写入后请重启 DSH；模型可见工具名形如 `mcp__anavideo__<tool>`。若当前 profile 没有 `@deepseek-ai/dsh-mcp-client`，请先执行 `dsh plugin --profile <profile名> add @deepseek-ai/dsh-mcp-client`（`profile名` 是 DSH 的 profile 名称，不是插件名；Web UI 为 `web`，桌面客户端为 `desktop`）。',
      ].join('\n')
    },
  }))

  ctx.tools.register(textTool({
    name: 'anavideo_license_status',
    description: '查看已下载源码中的 LICENSE/NOTICE 等声明文件清单，用于合规核查。',
    parameters: {},
    async execute() {
      const status = await setupStatus({ sourceDir: paths(config).sourceDir })
      return [
        '# 协议声明核查',
        `- 源码目录：\`${status.sourceDir}\``,
        `- 有效源码：${status.valid ? '是' : '否'}`,
        `- mcp.ts：${status.mcpEntry ?? '未找到'}`,
        '',
        '## 保留的协议/声明文件',
        ...(status.licenseFiles.length
          ? status.licenseFiles.map((file) => `- \`${file}\``)
          : ['- （无源码目录）']),
        '',
        '本插件不打包底层引擎源码；下载后原样保留上游协议与 NOTICE 文件。',
      ].join('\n')
    },
  }))

  logger?.info?.('[AnaVideo] 工具已注册：anavideo_prepare / anavideo_check_env / anavideo_setup / anavideo_register_mcp / anavideo_license_status')
}

const SHORT_DISCLAIMER_FOOTER =
  '本插件仅提供本地技术分析，不对视频权利状态作判断，也不授予复制、改编或传播视频的权利。'
