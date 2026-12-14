import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { ENGINE_MIN_NODE } from './defaults.js'

const execFileAsync = promisify(execFile)
const MB = 1024 * 1024

export function parseVersion(value) {
  const cleaned = String(value ?? '').trim().replace(/^v/i, '')
  const parts = []
  for (const token of cleaned.split(/[.\-+]/)) {
    if (/^\d+$/.test(token)) parts.push(Number(token))
    else break
  }
  return parts
}

/** -1 | 0 | 1. Prerelease suffixes are intentionally ignored. */
export function compareVersions(a, b) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const l = left[i] ?? 0
    const r = right[i] ?? 0
    if (l !== r) return l < r ? -1 : 1
  }
  return 0
}

function commandSpec(command) {
  // Windows npm/npx are .cmd shims; Node cannot spawn them directly without a shell.
  // Prefer running their CLI scripts with the current Node binary to avoid shell=True.
  if (process.platform === 'win32' && /^(npm|npx)$/i.test(command)) {
    const cli = path.join(
      path.dirname(process.execPath),
      'node_modules', command, 'bin', `${command}-cli.js`,
    )
    if (existsSync(cli)) {
      return { executable: process.execPath, prefixArgs: [cli], shell: false }
    }
    return { executable: `${command}.cmd`, prefixArgs: [], shell: true }
  }
  return { executable: command, prefixArgs: [], shell: false }
}

export async function runCommand(command, args = [], options = {}) {
  const {
    cwd,
    timeout = 60000,
    maxBuffer = 8 * MB,
    env: extraEnv,
  } = options
  const spec = commandSpec(command)
  try {
    const { stdout, stderr } = await execFileAsync(spec.executable, [...spec.prefixArgs, ...args], {
      cwd,
      timeout,
      maxBuffer,
      shell: spec.shell,
      windowsHide: true,
      env: extraEnv ? { ...process.env, ...extraEnv } : undefined,
    })
    return { ok: true, code: 0, stdout: String(stdout), stderr: String(stderr) }
  } catch (error) {
    return {
      ok: false,
      code: error?.code ?? null,
      stdout: String(error?.stdout ?? ''),
      stderr: String(error?.stderr ?? ''),
      error: String(error?.message ?? error),
    }
  }
}

async function fileExists(target) {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

async function probeTool(command, versionArgs = ['--version']) {
  const result = await runCommand(command, versionArgs, { timeout: 15000 })
  const text = (result.stdout || result.stderr || '').split('\n')[0]?.trim().slice(0, 160)
  return {
    ok: result.ok,
    version: result.ok ? text : '',
    detail: result.ok ? '' : (result.error || text || 'not found'),
  }
}

async function findBrowser() {
  const pathCommands = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'chrome']
  for (const command of pathCommands) {
    const probe = await probeTool(command)
    if (probe.ok) {
      return {
        ok: true,
        name: command,
        version: probe.version,
        kind: /chrome/i.test(command) ? 'chrome' : 'chromium',
      }
    }
  }

  const pf = process.env.ProgramFiles || 'C:\\Program Files'
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const commonPaths = [
    [path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'), 'chrome'],
    [path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'), 'chrome'],
    [path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'), 'chrome'],
    [path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), 'edge'],
    [path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), 'edge'],
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'chrome'],
    ['/Applications/Chromium.app/Contents/MacOS/Chromium', 'chromium'],
    ['/usr/bin/google-chrome', 'chrome'],
    ['/usr/bin/chromium', 'chromium'],
    ['/usr/bin/chromium-browser', 'chromium'],
  ]
  for (const [candidate, kind] of commonPaths) {
    if (await fileExists(candidate)) {
      return { ok: true, name: candidate, version: '已安装（安装路径）', kind }
    }
  }
  return { ok: false, name: '', version: '', kind: '' }
}

export const INSTALL_GUIDANCE = {
  node: [
    `Node.js 当前版本不满足复刻引擎的最低要求 ${ENGINE_MIN_NODE}（推荐 26.11.1）。`,
    '请到 https://nodejs.org/ 安装新版；Windows: winget install OpenJS.NodeJS.LTS；macOS: brew install node；也可以用 nvm 切换版本。',
  ].join('\n'),
  npm: ['未检测到 npm。安装 Node.js 时请同时勾选 npm。'].join('\n'),
  git: [
    '未检测到 Git。本地复刻引擎源码通过 git clone 获取。',
    'Windows: winget install Git.Git；macOS: brew install git；Debian/Ubuntu: sudo apt install git。',
  ].join('\n'),
  ffmpeg: [
    '未检测到 ffmpeg。本地视频的帧抽取与场景分析需要它。',
    'Windows: winget install Gyan.FFmpeg；macOS: brew install ffmpeg；Debian/Ubuntu: sudo apt install ffmpeg。',
  ].join('\n'),
  ffprobe: [
    '未检测到 ffprobe（通常与 ffmpeg 一起安装）。本地视频的元数据解析需要它。',
    'Windows: winget install Gyan.FFmpeg；macOS: brew install ffmpeg；Debian/Ubuntu: sudo apt install ffmpeg。',
  ].join('\n'),
  browser: [
    '未检测到 Chrome/Chromium。本地预览与导出需要它（仅做元数据/帧分析时可选）。',
    '请安装 Google Chrome 或 Chromium：https://www.google.com/chrome/ 或 https://www.chromium.org/。',
  ].join('\n'),
  ytDlp: [
    '未检测到 yt-dlp。在线链接只做 URL 校验并生成待办清单；如需自动读取公开视频元数据，可自行安装：',
    'Windows: winget install yt-dlp.yt-dlp；macOS: brew install yt-dlp；Python: python -m pip install -U yt-dlp。',
  ].join('\n'),
}

export async function detectEnvironment() {
  const nodeVersion = process.versions.node
  const [npm, git, ffmpeg, ffprobe, browser, ytDlp] = await Promise.all([
    probeTool('npm', ['--version']),
    probeTool('git', ['--version']),
    probeTool('ffmpeg', ['-version']),
    probeTool('ffprobe', ['-version']),
    findBrowser(),
    probeTool('yt-dlp', ['--version']),
  ])

  const node = {
    ok: compareVersions(nodeVersion, ENGINE_MIN_NODE) >= 0,
    version: nodeVersion,
    required: ENGINE_MIN_NODE,
    recommended: '26.11.1',
  }

  const missing = []
  if (!node.ok) missing.push('node')
  if (!npm.ok) missing.push('npm')
  if (!git.ok) missing.push('git')
  if (!ffmpeg.ok) missing.push('ffmpeg')
  if (!ffprobe.ok) missing.push('ffprobe')
  if (!browser.ok) missing.push('browser')
  if (!ytDlp.ok) missing.push('ytDlp')

  return {
    node,
    npm,
    git,
    ffmpeg,
    ffprobe,
    browser,
    ytDlp,
    missing,
    analysisBlockers: missing.filter((key) => ['ffmpeg', 'ffprobe'].includes(key)),
    setupBlockers: missing.filter((key) => ['node', 'npm', 'git'].includes(key)),
    guidance: Object.fromEntries(
      missing.map((key) => [key, INSTALL_GUIDANCE[key]]),
    ),
  }
}

export function formatEnvironmentReport(report) {
  const line = (label, value) => `- ${label}: ${value}`
  const rows = [
    line('Node.js', `${report.node.version}（最低 ${report.node.required}，推荐 ${report.node.recommended}）${report.node.ok ? ' ✅' : ' ❌'}`),
    line('npm', report.npm.ok ? `${report.npm.version} ✅` : '未安装 ❌'),
    line('Git', report.git.ok ? `${report.git.version} ✅` : '未安装 ❌'),
    line('ffmpeg', report.ffmpeg.ok ? `${report.ffmpeg.version} ✅` : '未安装 ❌'),
    line('ffprobe', report.ffprobe.ok ? `${report.ffprobe.version} ✅` : '未安装 ❌'),
    line(
      'Chrome/Chromium',
      report.browser.ok
        ? `${report.browser.name}（${report.browser.kind}）${report.browser.kind === 'edge' ? ' ⚠️ Edge 作为 Chromium 内核替代，推荐 Chrome/Chromium' : ' ✅'}`
        : '未安装 ⚠️',
    ),
    line('yt-dlp（可选，用于链接元数据）', report.ytDlp.ok ? `${report.ytDlp.version} ✅` : '未安装 ⚠️'),
  ]
  const guidance = Object.entries(report.guidance)
    .map(([key, text]) => `**${key}**\n${text}`)
    .join('\n\n')
  return [
    '## 本地环境检测',
    ...rows,
    guidance ? `\n## 安装/升级指引\n${guidance}` : '\n环境检测通过，无需额外安装。',
  ].join('\n')
}
