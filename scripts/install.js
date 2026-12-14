import { defaults, resolveSourceDir } from '../lib/defaults.js'
import { detectEnvironment } from '../lib/env.js'
import { ensureInstalled, ensureSource } from '../lib/engine.js'

const SKIP = process.env.ANAVIDEO_SKIP_INSTALL
if (SKIP && SKIP !== '0' && SKIP !== 'false') {
  console.log('[AnaVideo] 已按 ANAVIDEO_SKIP_INSTALL 跳过安装时准备。')
  process.exit(0)
}

try {
  const environment = await detectEnvironment()
  if (environment.setupBlockers.length) {
    console.warn(
      `[AnaVideo] 安装时准备已跳过：环境缺少 ${environment.setupBlockers.join(', ')}。\n` +
        environment.setupBlockers.map((key) => environment.guidance[key]).join('\n'),
    )
    process.exit(0)
  }

  const sourceDir = resolveSourceDir()
  const source = await ensureSource({ sourceDir, repoUrl: defaults.repoUrl, branch: defaults.branch })
  if (source.status === 'error') {
    console.warn(`[AnaVideo] ${source.message}`)
    process.exit(0)
  }

  const install = await ensureInstalled({
    sourceDir,
    installDependencies: defaults.installDependencies,
    buildStudio: defaults.buildStudio,
  })
  if (install.status === 'error') {
    console.warn(`[AnaVideo] ${install.message}`)
    process.exit(0)
  }

  console.log(
    `[AnaVideo] 本地复刻引擎就绪：${sourceDir}（源码：${source.status}，依赖：${install.status}）。`,
  )
} catch (error) {
  // Never break plugin installation because of an optional local setup.
  console.warn(`[AnaVideo] 安装时准备失败，可稍后调用 anavideo_setup 重试：${error?.message ?? error}`)
}
