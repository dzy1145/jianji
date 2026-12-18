// 坐标和绘制都以同一张 360 × 184 的画布为准。
export const W = 360, H = 184, CX = 92, CY = 84, FLAT = 0.5, DEPTH = 16
export const mod = (x, n) => ((x % n) + n) % n
export const wrap = a => mod(a + 180, 360) - 180
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

export function sectors(stats) {
  const data = stats.filter(s => s.amount > 0)
  const total = data.reduce((sum, s) => sum + s.amount, 0)
  let start = 0
  return data.map((s, i) => {
    const end = i === data.length - 1 ? 360 : start + 360 * s.amount / total
    const slice = { ...s, start, end, sweep: end - start, mid: (start + end) / 2 }
    start = end
    return slice
  })
}

// pos 为三点钟方向对应的连续分类序号。左右盘互为逆映射，大小扇区各走一格。
export function slotAt(data, rotation) {
  const a = mod(-rotation, 360)
  const i = data.findIndex(s => a < s.end)
  return i < 0 ? -0.5 : i - 0.5 + (a - data[i].start) / data[i].sweep
}

export function rotationAt(data, pos) {
  const p = mod(pos + 0.5, data.length)
  const i = Math.floor(p)
  return -data[i].start - (p - i) * data[i].sweep
}

export function cardsAt(data, pos) {
  const n = data.length
  const center = Math.round(pos)
  const rows = []
  for (let j = center - 1; j <= center + 1; j++) {
    const d = j - pos
    if (n === 1 && j !== center) continue
    if (n === 2 && Math.abs(d) >= 1 && (d < 0 || d > 1)) continue
    const i = mod(j, n)
    const t = n === 1 ? 0 : Math.abs(d)
    rows.push({ ...data[i], i, offset: j - center, y: CY + 74 * Math.sin((n === 1 ? 0 : d) * Math.PI / 5),
      x: 204 + 21 * t * t, scale: 1.1 - t * 0.16, opacity: clamp(1 - 0.46 * t, 0, 1) * clamp(3 - 2 * t, 0, 1),
      meta: clamp(1 - 1.8 * t, 0, 1) })
  }
  return rows
}

export function angleAt(x, y) {
  const dx = x - CX, dy = (y - CY) / FLAT
  return Math.hypot(dx, dy) < 13 ? null : Math.atan2(dy, dx) * 180 / Math.PI
}

export function hitTest(bodies, x, y) {
  // 按绘制逆序测试顶面，再试前侧壁
  for (let k = bodies.length - 1; k >= 0; k--) {
    const b = bodies[k]
    const dx = x - b.bx, dy = (y - b.by) / FLAT
    const a = Math.atan2(dy, dx) * 180 / Math.PI
    if (Math.hypot(dx, dy) <= b.r && mod(a - b.a0, 360) <= b.a1 - b.a0) return b.slice
  }
  for (let k = bodies.length - 1; k >= 0; k--) {
    const b = bodies[k], dx = x - b.bx
    if (Math.abs(dx) > b.r) continue
    const a = Math.acos(dx / b.r)
    const top = b.by + Math.sin(a) * b.r * FLAT
    if (y >= top && y <= top + b.th && mod(a * 180 / Math.PI - b.a0, 360) <= b.a1 - b.a0) return b.slice
  }
  return null
}
