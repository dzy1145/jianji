// 窗口底色：WebView 自身（不是 HTML 里那层）的背景。
//
// 为什么需要它：页面之间做转场时，两个 WebView 之间会露出「窗口底色」，
// 系统返回手势（左滑）也会露出来。pages.json 的 globalStyle.backgroundColor
// 是静态的、改不了，所以冷启动那一下用中性浅色兜底，进 App 后立刻按主题覆盖。
//
// 之前只在 onLaunch / onShow 调，切主题时不调 —— 夜间主题下窗口底色还停在
// 浅色，左滑/转场就露出一条白边。现在主题一变就跟着换。

export const WINDOW_BG = {
  sakura: '#fff2f4',
  mint: '#eef8f7',
  amber: '#fff5e8',
  night: '#292731'
}

export function windowBgFor(theme) {
  return WINDOW_BG[theme] || WINDOW_BG.sakura
}

// 读主题。H5 打包后全局 `uni` 不一定是完整实例（实测 getStorageSync 会不存在），
// 所以这里每一步都要能失败而不抛——它在 App.vue 的 onLaunch 里跑，抛了会把
// initLedger() 一起带崩（H5 上表现为「账本读取失败」）。
function readSavedTheme() {
  try {
    if (typeof uni !== 'undefined' && typeof uni.getStorageSync === 'function') {
      return uni.getStorageSync('jianji_theme') || ''
    }
  } catch (error) {
    // 读不到就当没设过
  }
  return ''
}

// 把窗口底色换成当前主题的颜色。App 端同时设两处：
//   1. uni.setBackgroundColor —— 小程序/App 的窗口层
//   2. 当前 WebView 的 background —— 转场缝隙里露出来的就是它
// 两处都要设，只设一处还是会露白（实测过）。
export function applyWindowBackground(theme) {
  const key = theme || readSavedTheme() || 'sakura'
  const bg = windowBgFor(key)

  // #ifdef APP-PLUS
  try {
    if (typeof uni !== 'undefined' && typeof uni.setBackgroundColor === 'function') {
      uni.setBackgroundColor({ backgroundColor: bg })
    }
  } catch (error) {
    // 低版本没有这个 API，忽略
  }
  try {
    const webview = plus.webview.currentWebview()
    if (webview) webview.setStyle({ background: bg })
  } catch (error) {
    // 拿不到当前 WebView 时忽略，下一帧还有机会
  }
  // #endif

  // #ifdef H5
  try {
    document.documentElement.style.background = bg
    document.body.style.background = bg
  } catch (error) {
    // SSR 下没有 document
  }
  // #endif

  return bg
}
