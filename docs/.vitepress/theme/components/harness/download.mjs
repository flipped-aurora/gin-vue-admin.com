// GVA Harness 下载地址配置：填入对应安装包地址后点击即自动跳转下载；留空时提示暂未开放。
export const DOWNLOAD_URLS = {
  default: '',   // 默认下载按钮（可填通用下载页或自动识别平台地址）
  macArm: '',    // macOS Apple 芯片 (.dmg)
  macX64: '',    // macOS Intel 芯片 (.dmg)
  winX64: '',    // Windows 64 位 (.exe)
  linux: ''      // Linux AppImage
}

export const DOWNLOAD_OPTIONS = [
  { key: 'macArm', label: 'macOS', sub: 'Apple 芯片' },
  { key: 'macX64', label: 'macOS', sub: 'Intel 芯片' },
  { key: 'winX64', label: 'Windows', sub: '64 位' },
  { key: 'linux', label: 'Linux', sub: 'AppImage' }
]

export function resolveDownloadUrl(key, urls = DOWNLOAD_URLS) {
  return String(urls[key] ?? '').trim()
}

export function triggerDownload(key, { onEmpty, openUrl } = {}) {
  const url = resolveDownloadUrl(key)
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
