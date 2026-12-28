// GVA Harness 下载地址配置：默认走国内镜像源（Cloudflare R2），同时提供国外源（GitHub Releases）可选。
export const RELEASES_PAGE_URL = 'https://pixelmaxqm.github.io/gin-vue-admin-harness-releases/'
export const DEFAULT_DOWNLOAD_SOURCE = 'cn'

export const DOWNLOAD_SOURCES = {
  cn: {
    key: 'cn',
    label: '国内镜像源',
    shortLabel: '国内镜像',
    base: 'https://releases.gin-vue-a.site/latest',
    pageUrl: `${RELEASES_PAGE_URL}?source=r2`
  },
  global: {
    key: 'global',
    label: '国外源（GitHub）',
    shortLabel: 'GitHub 源',
    base: 'https://github.com/pixelmaxQm/gin-vue-admin-harness-releases/releases/latest/download',
    pageUrl: `${RELEASES_PAGE_URL}?source=github`
  }
}

export const DOWNLOAD_OPTIONS = [
  { key: 'macArm', label: 'macOS', sub: 'Apple 芯片', file: 'GVA-Harness-mac-arm64.dmg' },
  { key: 'macX64', label: 'macOS', sub: 'Intel 芯片', file: 'GVA-Harness-mac-x64.dmg' },
  { key: 'winX64', label: 'Windows', sub: '64 位', file: 'GVA-Harness-win-x64.exe' },
  { key: 'linux', label: 'Linux', sub: 'AppImage', file: 'GVA-Harness-linux-x64.AppImage' }
]

function buildSourceUrls(sourceKey) {
  const source = DOWNLOAD_SOURCES[sourceKey] || DOWNLOAD_SOURCES[DEFAULT_DOWNLOAD_SOURCE]
  const map = { default: source.pageUrl }
  for (const opt of DOWNLOAD_OPTIONS) {
    map[opt.key] = `${source.base}/${opt.file}`
  }
  return map
}

export const DOWNLOAD_URLS_BY_SOURCE = {
  cn: buildSourceUrls('cn'),
  global: buildSourceUrls('global')
}

// 默认导出国内镜像源地址映射，保持对外接口向后兼容
export const DOWNLOAD_URLS = DOWNLOAD_URLS_BY_SOURCE[DEFAULT_DOWNLOAD_SOURCE]

function isCustomUrlMap(arg) {
  if (!arg || typeof arg !== 'object') return false
  const keys = Object.keys(arg)
  if (keys.length === 0) return false
  return !('source' in arg || 'platformKey' in arg || 'urls' in arg)
}

export function resolveDownloadUrl(key, optionsOrUrls = {}) {
  if (isCustomUrlMap(optionsOrUrls)) {
    return String(optionsOrUrls[key] ?? '').trim()
  }
  const {
    source = DEFAULT_DOWNLOAD_SOURCE,
    platformKey = '',
    urls = DOWNLOAD_URLS_BY_SOURCE[source] || DOWNLOAD_URLS
  } = optionsOrUrls || {}

  if (key === 'default' && platformKey && urls[platformKey]) {
    return String(urls[platformKey]).trim()
  }
  return String(urls[key] ?? '').trim()
}

function isAppleSiliconByWebGL() {
  if (typeof document === 'undefined') return null
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (!gl) return null
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    if (!ext) return null
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
    if (/apple\s*m\d|apple\s*gpu/i.test(renderer)) return true
    if (/intel|amd|radeon|nvidia/i.test(renderer)) return false
  } catch {
    return null
  }
  return null
}

export async function detectPlatformKey() {
  if (typeof navigator === 'undefined') return ''
  const ua = String(navigator.userAgent || '').toLowerCase()
  let os = ''
  let arch = ''

  if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === 'function') {
    try {
      const info = await navigator.userAgentData.getHighEntropyValues(['platform', 'architecture'])
      os = String(info.platform || '').toLowerCase()
      arch = String(info.architecture || '').toLowerCase()
    } catch {
      // ignore UA-CH errors
    }
  }

  if (os.includes('win') || ua.includes('windows')) return 'winX64'
  if (os.includes('mac') || ua.includes('macintosh') || ua.includes('mac os')) {
    if (arch.includes('arm')) return 'macArm'
    if (arch.includes('x86')) return 'macX64'
    const appleGpu = isAppleSiliconByWebGL()
    return appleGpu === false ? 'macX64' : 'macArm'
  }
  if (os.includes('linux') || ua.includes('linux')) return 'linux'
  return ''
}

export function triggerDownload(
  key,
  { source = DEFAULT_DOWNLOAD_SOURCE, platformKey = '', urls, onEmpty, openUrl } = {}
) {
  const url = resolveDownloadUrl(key, { source, platformKey, urls })
  if (!url) {
    onEmpty?.(key)
    return false
  }
  if (openUrl) {
    openUrl(url)
  } else if (typeof window !== 'undefined') {
    window.location.href = url
  }
  return true
}
