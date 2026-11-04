// 检查更新的逻辑自测：版本比较 + 三个分支（已最新 / 有更新 / 请求失败）
// 用法: node test-update-check.mjs

let requests = 0
let nextResponse = { statusCode: 200, data: { tag_name: 'v1.4.6', name: '简记 1.4.6', body: '', html_url: 'https://x', assets: [] } }

// 最小 uni 桩
globalThis.uni = {
  getAppBaseInfo: () => ({ appVersion: '1.4.7' }),
  getStorageSync: () => '',
  setStorageSync: () => {},
  request: (options) => {
    requests += 1
    if (nextResponse === 'fail') {
      options.fail({ errMsg: 'request:fail timeout' })
      return
    }
    options.success(nextResponse)
  }
}

const mod = await import('../src/services/updateCheck.js')
const { parseVersion, compareVersion, checkNow, mirrorUrl } = mod

let pass = 0
let fail = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `  期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`}`)
  ok ? pass++ : fail++
}

// —— 版本解析 ——
check('parseVersion v1.4.6', parseVersion('v1.4.6'), [1, 4, 6])
check('parseVersion 1.4', parseVersion('1.4'), [1, 4, 0])
check('parseVersion 空', parseVersion(''), [0, 0, 0])
check('parseVersion 带后缀', parseVersion('1.4.7-beta.2'), [1, 4, 7])

// —— 版本比较：这三条是真正容易错的 ——
check('1.4.7 > 1.4.6', compareVersion('1.4.7', '1.4.6'), 1)
check('1.4.10 > 1.4.9（不能按字符串比）', compareVersion('1.4.10', '1.4.9'), 1)
check('v1.4.7 == 1.4.7', compareVersion('v1.4.7', '1.4.7'), 0)
check('1.3.9 < 1.4.0', compareVersion('1.3.9', '1.4.0'), -1)

// —— 分支 ——
nextResponse = { statusCode: 200, data: { tag_name: 'v1.4.6', name: '', body: '', html_url: 'https://x', assets: [] } }
let r = await checkNow()
check('本地 1.4.7 / 远端 1.4.6 -> 无更新', r.hasUpdate, false)

nextResponse = { statusCode: 200, data: { tag_name: 'v1.4.8', name: '', body: 'notes', html_url: 'https://x/releases', assets: [{ name: 'a.apk', browser_download_url: 'https://x/a.apk' }] } }
r = await checkNow()
check('远端 1.4.8 -> 有更新', r.hasUpdate, true)
check('有更新时能拿到 apk 地址', r.apkUrl, 'https://x/a.apk')

nextResponse = 'fail'
let threw = null
try { await checkNow() } catch (error) { threw = error.message }
check('网络失败会抛错（不静默）', threw && threw.includes('fail'), true)

nextResponse = { statusCode: 500, data: {} }
threw = null
try { await checkNow() } catch (error) { threw = error.message }
check('非 200 会抛错', threw, 'GitHub 返回 500')

// —— 镜像拼接 ——
const rawApk = 'https://github.com/dzy1145/jianji/releases/download/v1.4.8/jianji-v1.4.8.apk'
check('直连不加前缀', mirrorUrl('', rawApk), rawApk)
check('ghfast 前缀', mirrorUrl('https://ghfast.top/', rawApk), `https://ghfast.top/${rawApk}`)
check('ghproxy 前缀', mirrorUrl('https://ghproxy.net/', rawApk), `https://ghproxy.net/${rawApk}`)

console.log(`\n${pass} 通过, ${fail} 失败（共发了 ${requests} 次请求）`)
process.exit(fail ? 1 : 0)