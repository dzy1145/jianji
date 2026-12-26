// 同一轮触摸一旦拖动就不能重新计时。保留原生滚动，不拦截 touchmove。
export function createBillPress(onHold) {
  let timer = null
  let origin = null
  let blockedId = null

  function cancel() {
    if (!origin) return
    clearTimeout(timer)
    blockedId = origin.item.id
    origin = null
  }

  function start(event, item) {
    cancel()
    blockedId = null
    const touches = event.touches
    if (touches?.length !== 1) {
      blockedId = item.id
      return
    }
    const { clientX: x, clientY: y, identifier } = touches[0]
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    origin = { item, x, y, identifier }
    timer = setTimeout(() => {
      cancel()
      onHold(item)
    }, 500)
  }

  function move(event) {
    if (!origin) return
    const touch = event.touches?.[0]
    // 容忍指尖轻颤，始终和起点比较，慢慢拖也会取消。
    if (event.touches?.length !== 1 || touch.identifier !== origin.identifier ||
        Math.hypot(touch.clientX - origin.x, touch.clientY - origin.y) > 6) cancel()
  }

  function end() {
    clearTimeout(timer)
    origin = null
  }

  function consumeClick(item) {
    // Android WebView 有时会在长按松手后再补一次点击。
    const blocked = blockedId === item.id
    blockedId = null
    return blocked
  }

  return { start, move, end, cancel, consumeClick }
}
