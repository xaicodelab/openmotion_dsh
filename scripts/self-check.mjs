import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { analyzeLocalVideo, analyzeVideoUrl } from '../lib/analysis.js'
import { defaults, resolveDataDir, resolveDshHome, resolveSourceDir } from '../lib/defaults.js'
import { compareVersions, detectEnvironment, formatEnvironmentReport } from '../lib/env.js'
import { validateRequest } from '../lib/messages.js'
import { collectLicenseFiles, mcpPatchSnippet } from '../lib/engine.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const failures = []

function check(label, condition) {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}`)
  if (!condition) failures.push(label)
}

check('compareVersions 10.2 < 10.11', compareVersions('10.2.0', '10.11.0') === -1)
check('compareVersions 22.18.0 == min', compareVersions('22.18.0', '22.18.0') === 0)

const required = ['package.json', 'index.js', 'cordis.patch.yml', 'LICENSE', 'NOTICE.md', 'INSTALL.md', 'MANUAL.md', 'plugin.json']
for (const file of required) {
  check(
    `文件存在 ${file}`,
    await fs.access(path.join(root, file)).then(() => true, () => false),
  )
}

const licenses = await collectLicenseFiles(root)
check('本插件保留 LICENSE', licenses.includes('LICENSE'))
check('本插件保留 NOTICE.md', licenses.includes('NOTICE.md'))

const emptyRequest = await validateRequest({})
check('缺少输入被拦截', emptyRequest.ok === false && emptyRequest.message.includes('二选一'))
const both = await validateRequest({
  videoUrl: 'https://video.example.invalid/videos/demo-001.mp4',
  localVideoPath: fileURLToPath(import.meta.url),
  outputDir: root,
})
check('同时提供两个来源被拦截', both.ok === false)
const badOutput = await validateRequest({ videoUrl: 'https://video.example.invalid/videos/demo-001.mp4' })
check('缺少输出目录被拦截', badOutput.ok === false && badOutput.message.includes('输出目录'))

// Regression: `stat` must be visible when building the successful local-file result.
const validLocal = await validateRequest({
  localVideoPath: path.join(root, 'package.json'),
  outputDir: root,
})
check('有效本地文件通过校验（stat 作用域回归）', validLocal.ok === true && validLocal.size > 0)

const env = await detectEnvironment()
console.log('\n' + formatEnvironmentReport(env))
check('环境报告包含 Node 版本', env.node.version === process.versions.node)

const snippet = mcpPatchSnippet({
  sourceDir: resolveSourceDir(),
  dataDir: resolveDataDir(),
  nodeBin: process.execPath,
})
check('MCP patch 使用 stdio', snippet.includes('transport: stdio'))
check('MCP patch 指向 mcp.ts', snippet.includes('mcp.ts'))
check('MCP patch 使用 anavideo 命名空间', snippet.includes('serverName: anavideo'))
check('DSH_HOME 已解析', Boolean(resolveDshHome()))

check('分析模块导出', typeof analyzeLocalVideo === 'function' && typeof analyzeVideoUrl === 'function')

// User-facing text must never expose the underlying engine's brand name.
// NOTICE.md is a legal attribution document and is intentionally excluded.
const userFacingFiles = [
  'index.js',
  'README.md',
  'INSTALL.md',
  'MANUAL.md',
  'USAGE.md',
  'package.json',
  'plugin.json',
  'lib/messages.js',
  'lib/env.js',
  'lib/analysis.js',
  'lib/engine.js',
  'scripts/install.js',
]
const brandHits = []
for (const file of userFacingFiles) {
  const text = await fs.readFile(path.join(root, file), 'utf8')
  const forbidden = new RegExp(['open', 'motion'].join(''), 'i')
  if (forbidden.test(text)) brandHits.push(file)
}
check('面向用户的文案不含底层引擎品牌名', brandHits.length === 0)
if (brandHits.length) console.log(`  命中文件：${brandHits.join(', ')}`)

if (failures.length) {
  console.error(`\n${failures.length} 项自检失败：${failures.join('; ')}`)
  process.exitCode = 1
} else {
  console.log('\n全部自检通过。')
}
