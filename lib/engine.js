import fs from 'node:fs/promises'
import path from 'node:path'

import { compareVersions, runCommand } from './env.js'
import {
  ENGINE_MIN_NODE,
  ENGINE_PACKAGE_NAME,
  defaults,
  resolveDataDir,
  resolveDshHome,
  resolveSourceDir,
} from './defaults.js'

const MARKER_FILE = '.anavideo-engine-install.json'
export const MCP_ROW_ID = 'anavideo-engine-mcp'
const MCP_BEGIN = '# >>> dsh-anavideo:mcp (managed) >>>'
const MCP_END = '# <<< dsh-anavideo:mcp (managed) <<<'

const LICENSE_PATTERN =
  /(^|[\\/])(LICEN[CS]E|NOTICE|NOTICES|COPYING|THIRD_PARTY_NOTICES)(\.[A-Za-z0-9]+)?$/i
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', '.cache', 'coverage'])

function safeLog(logger, level, message) {
  if (logger && typeof logger[level] === 'function') logger[level](message)
}

async function pathExists(target) {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

/** Collect license/attribution files without touching or rewriting any of them. */
export async function collectLicenseFiles(root, { maxDepth = 5, limit = 250 } = {}) {
  const found = []
  const queue = [{ dir: root, depth: 0 }]
  while (queue.length && found.length < limit) {
    const { dir, depth } = queue.shift()
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && depth < maxDepth) {
          queue.push({ dir: full, depth: depth + 1 })
        }
      } else if (entry.isFile() && LICENSE_PATTERN.test(entry.name)) {
        found.push(path.relative(root, full).split(path.sep).join('/'))
      }
    }
  }
  return found.sort()
}

export async function isValidEngineSource(dir) {
  try {
    const pkg = JSON.parse(await fs.readFile(path.join(dir, 'package.json'), 'utf8'))
    if (pkg?.name !== ENGINE_PACKAGE_NAME) return false
    await fs.access(path.join(dir, 'LICENSE'))
    return true
  } catch {
    return false
  }
}

/**
 * Detects an existing checkout and only clones when none is present.
 * The upstream checkout is left untouched, including all license/NOTICE files.
 */
export async function ensureSource({
  sourceDir,
  repoUrl = defaults.repoUrl,
  branch = defaults.branch,
  timeoutMs = defaults.commandTimeoutMs,
  logger,
} = {}) {
  const target = path.resolve(sourceDir || resolveSourceDir())
  if (await isValidEngineSource(target)) {
    const licenseFiles = await collectLicenseFiles(target)
    safeLog(logger, 'info', `[AnaVideo] 已检测到本地复刻引擎源码：${target}（跳过下载）`)
    return { status: 'exists', path: target, licenseFiles }
  }

  if (await pathExists(target)) {
    let entries = []
    try {
      entries = await fs.readdir(target)
    } catch (error) {
      return { status: 'error', path: target, message: `无法读取目录：${error?.message ?? error}` }
    }
    if (entries.length > 0) {
      return {
        status: 'error',
        path: target,
        message: `目标目录已存在且非空，但不是有效的复刻引擎源码：${target}。请通过配置 sourceDir 换一个目录（插件不会覆盖或删除已有文件）。`,
      }
    }
  }

  await fs.mkdir(path.dirname(target), { recursive: true })
  const args = [
    '-c', 'filter.lfs.process=',
    '-c', 'filter.lfs.smudge=',
    '-c', 'filter.lfs.required=false',
    'clone', '--depth', '1', '--single-branch', '--branch', branch,
    repoUrl, target,
  ]
  safeLog(logger, 'info', `[AnaVideo] 正在下载本地复刻引擎源码到：${target}`)
  const result = await runCommand('git', args, { timeout: timeoutMs })
  if (!result.ok) {
    return {
      status: 'error',
      path: target,
      message: `复刻引擎源码下载失败：${result.error || result.stderr.slice(0, 500)}`,
    }
  }

  if (!(await isValidEngineSource(target))) {
    return {
      status: 'error',
      path: target,
      message: `下载完成但未找到有效的复刻引擎源码（package.json / LICENSE 缺失）：${target}`,
    }
  }

  const licenseFiles = await collectLicenseFiles(target)
  safeLog(logger, 'info', `[AnaVideo] 复刻引擎源码已下载，保留 ${licenseFiles.length} 个协议/声明文件`)
  return { status: 'cloned', path: target, licenseFiles }
}

/** Installs the downloaded checkout's dependencies; skips when already installed. */
export async function ensureInstalled({
  sourceDir,
  installDependencies = defaults.installDependencies,
  buildStudio = defaults.buildStudio,
  timeoutMs = defaults.commandTimeoutMs,
  logger,
} = {}) {
  const target = path.resolve(sourceDir || resolveSourceDir())
  if (!(await isValidEngineSource(target))) {
    return { status: 'error', path: target, message: `不是有效的复刻引擎源码目录：${target}` }
  }

  const markerPath = path.join(target, MARKER_FILE)
  const nodeVersion = process.versions.node
  let marker = null
  try {
    marker = JSON.parse(await fs.readFile(markerPath, 'utf8'))
  } catch {
    marker = null
  }
  const nodeModulesExists = await pathExists(path.join(target, 'node_modules'))

  if (
    marker?.installed === true &&
    compareVersions(marker.nodeVersion, nodeVersion) === 0 &&
    nodeModulesExists
  ) {
    safeLog(logger, 'info', `[AnaVideo] 复刻引擎依赖已安装（跳过）：${target}`)
    return { status: 'skipped', path: target, marker }
  }

  if (installDependencies) {
    safeLog(logger, 'info', '[AnaVideo] 正在执行 npm ci ...')
    const install = await runCommand('npm', ['ci', '--no-audit', '--no-fund'], {
      cwd: target,
      timeout: timeoutMs,
    })
    if (!install.ok) {
      return {
        status: 'error',
        path: target,
        message: `npm ci 失败：${install.error || install.stderr.slice(0, 500)}`,
      }
    }
  }

  if (buildStudio) {
    safeLog(logger, 'info', '[AnaVideo] 正在执行 npm run build:studio ...')
    const build = await runCommand('npm', ['run', 'build:studio'], {
      cwd: target,
      timeout: timeoutMs,
    })
    if (!build.ok) {
      return {
        status: 'error',
        path: target,
        message: `npm run build:studio 失败：${build.error || build.stderr.slice(0, 500)}`,
      }
    }
  }

  marker = {
    installed: true,
    installedAt: new Date().toISOString(),
    nodeVersion,
    installDependencies,
    buildStudio,
    note: 'Generated by AnaVideo (解视) / dsh-anavideo. Upstream license and NOTICE files are untouched.',
  }
  await fs.writeFile(markerPath, `${JSON.stringify(marker, null, 2)}\n`, 'utf8')
  return { status: 'installed', path: target, marker }
}

export async function setupStatus({ sourceDir } = {}) {
  const target = path.resolve(sourceDir || resolveSourceDir())
  const valid = await isValidEngineSource(target)
  const result = {
    sourceDir: target,
    valid,
    licenseFiles: [],
    installed: false,
    marker: null,
    mcpEntry: null,
  }
  if (!valid) return result

  result.licenseFiles = await collectLicenseFiles(target)
  result.mcpEntry = (await pathExists(path.join(target, 'mcp.ts')))
    ? path.join(target, 'mcp.ts')
    : null
  try {
    result.marker = JSON.parse(await fs.readFile(path.join(target, MARKER_FILE), 'utf8'))
    result.installed = result.marker?.installed === true
  } catch {
    result.installed = await pathExists(path.join(target, 'node_modules'))
  }
  return result
}

function yamlQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`
}

function toPosix(value) {
  return String(value).replace(/\\/g, '/')
}

export function mcpPatchSnippet({
  sourceDir,
  dataDir,
  nodeBin = process.execPath,
  id = MCP_ROW_ID,
} = {}) {
  const src = path.resolve(sourceDir || resolveSourceDir())
  const data = path.resolve(dataDir || resolveDataDir())
  const mcpEntry = path.join(src, 'mcp.ts')
  return [
    MCP_BEGIN,
    '- insert:',
    `    - id: ${id}`,
    "      name: '@deepseek-ai/dsh-mcp-client'",
    '      config:',
    '        serverName: anavideo',
    '        transport: stdio',
    `        command: ${yamlQuote(toPosix(nodeBin))}`,
    '        args:',
    "          - '--experimental-strip-types'",
    `          - ${yamlQuote(toPosix(mcpEntry))}`,
    `        cwd: ${yamlQuote(toPosix(src))}`,
    '        env:',
    `          MOTION_DATA_DIR: ${yamlQuote(toPosix(data))}`,
    '        toolCallTimeoutMs: 180000',
    '        failOnStartupError: false',
    MCP_END,
  ].join('\n')
}

/** Reads home/profile patch files to warn about an existing engine MCP server. */
export async function findExistingEngineMcp({ dshHome } = {}) {
  const home = path.resolve(dshHome || resolveDshHome())
  const candidates = [path.join(home, 'cordis.patch.yml')]
  try {
    const profiles = await fs.readdir(path.join(home, 'profiles'), { withFileTypes: true })
    for (const entry of profiles) {
      if (entry.isDirectory()) {
        candidates.push(path.join(home, 'profiles', entry.name, 'cordis.patch.yml'))
      }
    }
  } catch {
    // No profiles directory yet.
  }

  const hits = []
  for (const candidate of candidates) {
    try {
      const text = await fs.readFile(candidate, 'utf8')
      if (/serverName:\s*['"]?anavideo\b/i.test(text)) hits.push(candidate)
    } catch {
      // Missing file is fine.
    }
  }
  return hits
}

/**
 * Writes an idempotent, clearly marked MCP row into the machine-wide DSH patch.
 * Never removes unrelated lines; a backup is created before the first write.
 */
export async function registerMcp({
  dshHome,
  sourceDir,
  dataDir,
  nodeBin = process.execPath,
  confirm = false,
  patchPath,
} = {}) {
  const snippet = mcpPatchSnippet({ sourceDir, dataDir, nodeBin })
  const target = patchPath
    ? path.resolve(patchPath)
    : path.join(path.resolve(dshHome || resolveDshHome()), 'cordis.patch.yml')

  if (!confirm) {
    return {
      changed: false,
      path: target,
      snippet,
      note: '未写入。确认后传入 confirm: true 即会把以下内容追加/更新到该文件，然后重启 DSH。',
    }
  }

  let content = ''
  try {
    content = await fs.readFile(target, 'utf8')
  } catch {
    content = ''
  }

  let next
  if (content.includes(MCP_BEGIN) && content.includes(MCP_END)) {
    const start = content.indexOf(MCP_BEGIN)
    const end = content.indexOf(MCP_END, start) + MCP_END.length
    next = `${content.slice(0, start)}${snippet}${content.slice(end)}`
  } else {
    if (content.trim()) {
      const backup = `${target}.bak-dsh-anavideo-${Date.now()}`
      await fs.copyFile(target, backup)
      next = `${content.trimEnd()}\n\n${snippet}\n`
    } else {
      next = `${snippet}\n`
    }
  }

  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, next, 'utf8')
  return {
    changed: true,
    path: target,
    snippet,
    note: '已写入机器级 patch 层。请重启 DSH；模型端工具名形如 mcp__anavideo__<tool>。',
  }
}

export async function removeManagedMcp({ dshHome, patchPath } = {}) {
  const target = patchPath
    ? path.resolve(patchPath)
    : path.join(path.resolve(dshHome || resolveDshHome()), 'cordis.patch.yml')
  let content
  try {
    content = await fs.readFile(target, 'utf8')
  } catch {
    return { changed: false, path: target, message: '文件不存在，无需清理。' }
  }
  if (!content.includes(MCP_BEGIN) || !content.includes(MCP_END)) {
    return { changed: false, path: target, message: '未找到本插件管理的 MCP 配置块。' }
  }
  const start = content.indexOf(MCP_BEGIN)
  const end = content.indexOf(MCP_END, start) + MCP_END.length
  const next = `${content.slice(0, start)}${content.slice(end)}`.trim()
  await fs.writeFile(target, next ? `${next}\n` : '', 'utf8')
  return { changed: true, path: target, message: '已移除本插件管理的 MCP 配置块。' }
}

export function minNodeVersion() {
  return ENGINE_MIN_NODE
}
