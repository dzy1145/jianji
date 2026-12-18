// 检查更新：从 GitHub Releases 读最新版本号，和本机版本比。
//
// 隐私边界（这个 App 的卖点就是「不联网」）：
//   只有用户点「检查更新」、或启动后 24 小时内的那一次静默检查，才会发请求；
//   请求里只有一次普通的 GET，不带任何账目数据、不带设备标识。
//   GitHub 会看到你的 IP——这一点在设置里如实写出来。

const REPO = 'dzy1145/jianji'
const API = `https://api.github.com/repos/${REPO}/releases/latest`
const RELEASE_PAGE = `https://github.com/${REPO}/releases/latest`
const STORAGE_KEY = 'jianji_update_state_v1'
// 自动检查的间隔：24 小时
const AUTO_INTERVAL = 24 * 60 * 60 * 1000
// 网络不给力时最多等这么久
const TIMEOUT = 8000

function readState() {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (!raw) return {}
    return typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch (error) {
    return {}
  }
}

function writeState(patch) {
  try {
    const next = { ...readState(), ...patch }
    uni.setStorageSync(STORAGE_KEY, JSON.stringify(next))
  } catch (error) {
    // 存不进去不影响功能，下次重新检查就是
  }
}

// 当前版本：App 端读运行时版本（和 manifest 的 versionName 一致），H5 端读打包进来的
export function currentVersion() {
  try {
    // #ifdef APP-PLUS
    if (typeof plus !== 'undefined' && plus.runtime && plus.runtime.version) {
      return plus.runtime.version
    }
    // #endif
  } catch (error) {
    // 掉到下面的兜底分支
  }
  try {
    return uni.getAppBaseInfo ? uni.getAppBaseInfo().appVersion || '1.5.1' : '1.5.1'
  } catch (error) {
    return '1.5.1'
  }
}

// "v1.4.6" / "1.4.6" -> [1,4,6]；后缀（-beta）直接忽略
export function parseVersion(text) {
  const match = String(text || '').match(/(\d+)(?:\.(\d+))?(?:\.(\d+))?/)
  if (!match) return [0, 0, 0]
  return [Number(match[1] || 0), Number(match[2] || 0), Number(match[3] || 0)]
}

// a > b 返回 1，相等 0，小于 -1
export function compareVersion(a, b) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  for (let i = 0; i < 3; i += 1) {
    if (left[i] > right[i]) return 1
    if (left[i] < right[i]) return -1
  }
  return 0
}

// 拉最新 release。成功返回 { version, name, notes, pageUrl, apkUrl }，失败抛错
export function fetchLatestRelease() {
  return new Promise((resolve, reject) => {
    uni.request({
      url: API,
      method: 'GET',
      timeout: TIMEOUT,
      header: { Accept: 'application/vnd.github+json' },
      success: (res) => {
        if (res.statusCode === 404) {
          reject(new Error('仓库里还没有发布版本'))
          return
        }
        if (res.statusCode !== 200) {
          reject(new Error(`GitHub 返回 ${res.statusCode}`))
          return
        }
        const data = res.data || {}
        const apk = (data.assets || []).find((item) => /\.apk$/i.test(item.name || ''))
        resolve({
          version: String(data.tag_name || data.name || '').replace(/^v/i, ''),
          name: data.name || data.tag_name || '',
          notes: data.body || '',
          pageUrl: data.html_url || RELEASE_PAGE,
          apkUrl: apk ? apk.browser_download_url : data.html_url || RELEASE_PAGE
        })
      },
      fail: (error) => {
        reject(new Error(error && error.errMsg ? error.errMsg : '网络请求失败'))
      }
    })
  })
}

// 手动检查：总是发请求
export async function checkNow() {
  const local = currentVersion()
  const latest = await fetchLatestRelease()
  const hasUpdate = compareVersion(latest.version, local) > 0
  writeState({ checkedAt: Date.now(), latestVersion: latest.version })
  return { ...latest, localVersion: local, hasUpdate }
}

// 自动检查：24 小时内已经查过就直接返回缓存结果，不发请求
export async function checkAuto() {
  const state = readState()
  const local = currentVersion()
  const fresh = state.checkedAt && Date.now() - state.checkedAt < AUTO_INTERVAL
  if (fresh && state.latestVersion) {
    return {
      version: state.latestVersion,
      localVersion: local,
      hasUpdate: compareVersion(state.latestVersion, local) > 0,
      cached: true
    }
  }
  try {
    const result = await checkNow()
    return { ...result, cached: false }
  } catch (error) {
    // 自动检查失败不打扰用户：静默吞掉，等下次
    return { version: state.latestVersion || '', localVersion: local, hasUpdate: false, error: error.message, cached: true }
  }
}

// 用系统浏览器打开下载页（H5 / 兜底用）
export function openReleasePage(url) {
  const target = url || RELEASE_PAGE
  // #ifdef APP-PLUS
  if (typeof plus !== 'undefined' && plus.runtime) {
    plus.runtime.openURL(target)
    return
  }
  // #endif
  if (typeof window !== 'undefined') {
    window.open(target, '_blank')
    return
  }
  uni.setClipboardData({ data: target })
}

// ---------------------------------------------------------------------------
// App 内下载 + 安装
// ---------------------------------------------------------------------------

// GitHub 直连在国内经常限速/断流，这几个前缀是实测能用的镜像。
// 顺序不是固定的：上次成功的那条排最前（见 pickMirrors），卡住就换下一个。
const MIRRORS = [
  { key: 'direct', prefix: '' },
  { key: 'ghfast', prefix: 'https://ghfast.top/' },
  { key: 'ghproxy.net', prefix: 'https://ghproxy.net/' },
  { key: 'gh-proxy.org', prefix: 'https://gh-proxy.org/' }
]
const MIRROR_KEY = 'jianji_update_mirror_v1'
// 多久没有任何新字节算「卡住」，换下一个镜像
const STALL_MS = 8000

function pickMirrors() {
  let last = ''
  try {
    last = uni.getStorageSync(MIRROR_KEY) || ''
  } catch (error) {
    last = ''
  }
  if (!last) return MIRRORS.slice()
  const hit = MIRRORS.filter((item) => item.key === last)
  const rest = MIRRORS.filter((item) => item.key !== last)
  return [...hit, ...rest]
}

// 把 GitHub 下载地址套到镜像前缀上（这些镜像都认「前缀 + 完整 https 地址」）
export function mirrorUrl(prefix, url) {
  return prefix ? `${prefix}${url}` : url
}

// 下载 APK。onProgress({ received, total, percent, bytesPerSec })；onStatus(text)
// 依次尝试镜像，某个镜像卡住/报错就换下一个；成功的记进 storage，下次优先用
export function downloadApk(apkUrl, { onProgress, onStatus } = {}) {
  return new Promise((resolve, reject) => {
    const candidates = pickMirrors()
    let index = 0
    let task = null
    let stalled = false
    let watchdog = null
    let lastReceived = 0
    let lastTick = Date.now()
    let speed = 0

    const clearWatchdog = () => {
      if (watchdog) {
        clearInterval(watchdog)
        watchdog = null
      }
    }

    const tryNext = (reason) => {
      clearWatchdog()
      if (task) {
        try {
          task.abort()
        } catch (error) {
          // 已经结束了
        }
        task = null
      }
      if (index >= candidates.length) {
        reject(new Error(reason || '所有下载线路都失败了'))
        return
      }
      const mirror = candidates[index]
      index += 1
      const url = mirrorUrl(mirror.prefix, apkUrl)
      if (onStatus) onStatus(index === 1 ? '开始下载…' : `换线路重试（${mirror.key}）…`)
      lastReceived = 0
      lastTick = Date.now()
      stalled = false

      task = uni.downloadFile({
        url,
        timeout: 20000,
        success: (res) => {
          clearWatchdog()
          if (res.statusCode !== 200) {
            tryNext(`HTTP ${res.statusCode}`)
            return
          }
          try {
            uni.setStorageSync(MIRROR_KEY, mirror.key)
          } catch (error) {
            // 存不进去不影响本次
          }
          resolve({ tempFilePath: res.tempFilePath, mirror: mirror.key })
        },
        fail: (error) => {
          clearWatchdog()
          tryNext(error && error.errMsg ? error.errMsg : '下载失败')
        }
      })

      if (task && typeof task.onProgressUpdate === 'function') {
        task.onProgressUpdate((res) => {
          const now = Date.now()
          if (res.totalBytesExpectedToWrite > 0) {
            const delta = res.totalBytesWritten - lastReceived
            const dt = now - lastTick
            if (dt > 200) {
              speed = (delta / dt) * 1000
              lastTick = now
              lastReceived = res.totalBytesWritten
            }
            if (onProgress) {
              onProgress({
                received: res.totalBytesWritten,
                total: res.totalBytesExpectedToWrite,
                percent: Math.min(100, Math.round(res.progress || 0)),
                bytesPerSec: speed
              })
            }
          }
        })
      }

      // 一直没字节进来就判卡死，换线路
      watchdog = setInterval(() => {
        if (stalled) return
        if (Date.now() - lastTick > STALL_MS) {
          stalled = true
          tryNext('线路卡住')
        }
      }, 1500)
    }

    tryNext('')
  })
}

// 调系统安装器。Android 一定会弹「要安装此应用吗」，这是系统限制，App 无权跳过。
export function installApk(tempFilePath) {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    try {
      plus.runtime.install(
        tempFilePath,
        { force: false },
        () => resolve(true),
        (error) => reject(error || { message: '安装失败' })
      )
      return
    } catch (error) {
      reject(error)
      return
    }
    // #endif
    reject(new Error('只有 App 里才能直接安装'))
  })
}

// 打开「安装未知来源应用」的授权页（Android 8+ 必须给这个权限才能装）
export function openInstallPermissionSettings() {
  // #ifdef APP-PLUS
  try {
    const main = plus.android.runtimeMainActivity()
    const Intent = plus.android.importClass('android.content.Intent')
    const Uri = plus.android.importClass('android.net.Uri')
    const intent = new Intent('android.settings.MANAGE_UNKNOWN_APP_SOURCES', Uri.parse(`package:${main.getPackageName()}`))
    main.startActivity(intent)
    return true
  } catch (error) {
    return false
  }
  // #endif
  return false
}

// 判断安装失败是不是「没给安装权限」。各家 ROM 文案不同，只能宽匹配
export function looksLikePermissionError(error) {
  const text = String((error && (error.message || error.errMsg || error.code)) || '')
  return /permission|denied|not allowed|unknown|INSTALL|权限|未知来源|不允许/i.test(text)
}

export { RELEASE_PAGE }
