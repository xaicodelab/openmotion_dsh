import os from 'node:os'
import path from 'node:path'

export const PLUGIN_NAME = 'dsh-anavideo'
export const PLUGIN_TITLE = 'AnaVideo（解视）'

// Internal source location; never shown in user-facing prompts.
export const ENGINE_PACKAGE_NAME = 'openmotion'
export const ENGINE_REPO_URL = 'https://github.com/nexu-io/openmotion.git'
export const ENGINE_BRANCH = 'main'
export const ENGINE_MIN_NODE = '22.18.0'
export const DSH_MIN_NODE = '22.19.0'

export function defaultSourceDir() {
  return path.join(os.homedir(), '.anavideo', 'engine')
}

export function defaultDataDir() {
  return path.join(os.homedir(), '.anavideo', 'data')
}

export function defaultDshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

/** Plain defaults shared by the DSH Config schema and the install-time script. */
export const defaults = {
  sourceDir: '',
  dataDir: '',
  repoUrl: ENGINE_REPO_URL,
  branch: ENGINE_BRANCH,
  installDependencies: true,
  buildStudio: false,
  frameCount: 6,
  enableSceneDetect: true,
  sceneThreshold: 0.35,
  maxSceneDetectSeconds: 180,
  commandTimeoutMs: 600000,
  dshHome: '',
  registerMcpByDefault: false,
}

export function resolveSourceDir(config = {}) {
  return path.resolve(
    config.sourceDir || process.env.ANAVIDEO_SOURCE_DIR || defaultSourceDir(),
  )
}

export function resolveDataDir(config = {}) {
  return path.resolve(
    config.dataDir || process.env.ANAVIDEO_DATA_DIR || defaultDataDir(),
  )
}

export function resolveDshHome(config = {}) {
  return path.resolve(config.dshHome || defaultDshHome())
}
