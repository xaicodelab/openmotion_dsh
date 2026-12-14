import fs from 'node:fs/promises'
import path from 'node:path'

export const DISCLAIMER = [
  '### 合规与免责声明（使用前请确认）',
  '- 本插件只在你的本地设备上做技术解析/分析，不会把本地视频上传到任何服务端；在线链接只会读取你明确提供的 URL。',
  '- 请确认你对所分析的视频拥有合法权利或已取得授权（著作权、肖像权、商标权、平台条款等），并且不用于侵权、绕过平台限制或任何违法用途。',
  '- 本插件仅生成分析材料，不代替你做出版权判断，也不授予任何复制、改编、传播视频的权利。复刻/发布成品前请自行完成合规审查。',
  '- 底层开源引擎及其依赖、模板、字体、媒体素材各自遵循其上游许可证；本插件不打包其源码，也不继承其第三方素材的额外权利。协议声明详见随附的 NOTICE 文件。',
  '- 本插件按「现状」提供，不对分析结果或后续使用后果承担责任。',
  '',
  '如已确认，请在调用主工具时传入 `acknowledgeCompliance: true`。',
].join('\n')

export const FIRST_USE_EXAMPLE = [
  '### 首次使用示例',
  '一次只提供一个视频来源（二选一），并给出一个输出目录。建议以插件名开头，便于明确调用：',
  '',
  '1. 本地视频（文件只在本地解析，不上传）：',
  '   `用 AnaVideo（解视）分析本地视频 D:/refs/promo.mp4，输出目录 D:/video-out，为视频复刻做准备`',
  '2. 在线链接：',
  '   `用 AnaVideo（解视）分析视频链接 https://video.example.invalid/videos/demo-001.mp4，输出目录 D:/video-out`',
  '',
  '对应工具参数示例：',
  '`anavideo_prepare({ localVideoPath: "D:/refs/promo.mp4", outputDir: "D:/video-out", acknowledgeCompliance: true })`',
  '`anavideo_prepare({ videoUrl: "https://video.example.invalid/videos/demo-001.mp4", outputDir: "D:/video-out", acknowledgeCompliance: true })`',
  '',
  '之后可以调用 `anavideo_check_env` 查看环境、`anavideo_setup` 检查本地复刻引擎源码/安装状态、`anavideo_register_mcp` 把本地引擎注册到 DSH。',
].join('\n')

export const NEED_INPUT = [
  '### 缺少视频输入',
  '请二选一提供：**视频链接** 或 **上传/指定一个本地视频**。一次只能处理一个视频。',
  '本地视频不会上传到服务端，只用于本地解析/分析。',
  '',
  FIRST_USE_EXAMPLE,
  '',
  DISCLAIMER,
].join('\n')

export const NEED_OUTPUT_DIR = [
  '### 缺少输出目录',
  '请指定或输入一个输出目录，用于保存本插件生成的分析材料（`analysis.json`、`MOTION_DESIGN.md`、抽帧图片等）。',
  '例如：`D:/video-out`、`/Users/me/video-out`。如果目录不存在，插件会自动创建。',
  '',
  FIRST_USE_EXAMPLE,
].join('\n')

export const BOTH_INPUTS = [
  '### 输入冲突',
  '一次只能处理一个视频：请在 `videoUrl` 与 `localVideoPath` 中**只选一个**，不要同时提供。',
  '',
  FIRST_USE_EXAMPLE,
].join('\n')

function clean(value) {
  if (typeof value !== 'string') return ''
  return value.trim()
}

/**
 * Validates the "one video source + output dir" contract before any side effect.
 * Returns either { ok: true, kind, source, outputDir } or { ok: false, message }.
 */
export async function validateRequest({ videoUrl, localVideoPath, outputDir } = {}) {
  const url = clean(videoUrl)
  const local = clean(localVideoPath)
  const out = clean(outputDir)

  if (url && local) return { ok: false, message: BOTH_INPUTS }
  if (!url && !local) return { ok: false, message: NEED_INPUT }
  if (!out) return { ok: false, message: NEED_OUTPUT_DIR }

  if (url) {
    let parsed
    try {
      parsed = new URL(url)
    } catch {
      return { ok: false, message: `### 视频链接无效\n无法解析：${url}\n请提供一个完整的 http(s) 链接。` }
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { ok: false, message: '### 视频链接无效\n仅支持 http/https 链接。' }
    }
    return {
      ok: true,
      kind: 'url',
      source: parsed.toString(),
      outputDir: path.resolve(out),
    }
  }

  const resolved = path.resolve(local)
  let stat
  try {
    stat = await fs.stat(resolved)
    if (!stat.isFile()) {
      return { ok: false, message: `### 本地视频无效\n不是文件：${resolved}` }
    }
    if (stat.size === 0) {
      return { ok: false, message: `### 本地视频无效\n文件为空：${resolved}` }
    }
  } catch (error) {
    return { ok: false, message: `### 本地视频不存在\n${resolved}\n${error?.message ?? ''}` }
  }

  return {
    ok: true,
    kind: 'local',
    source: resolved,
    outputDir: path.resolve(out),
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
  }
}
