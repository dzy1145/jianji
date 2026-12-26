import { sectors } from '../PieTurntable/geometry.js'

const rad = Math.PI / 180

// 中点越过竖直直径时才会换侧。半圈已覆盖所有分法，另半圈只是左右上下互换。
// 加入相邻临界角的中点，避免固定步长跳过几块小额分类间很窄的平分区间。
function candidateAngles(data) {
  const cuts = data.map(s => 90 - s.mid % 180).sort((a, b) => a - b)
  const angles = new Set()
  for (let i = 0; i < cuts.length; i++) {
    const end = cuts[i + 1] ?? cuts[0] + 180
    if (end > cuts[i]) angles.add((cuts[i] + end) / 2)
  }
  for (let angle = -90; angle < 90; angle += 3) angles.add(angle)
  return angles
}

// 引线按扇区中点就近分到左右，每侧折点共用一条竖线。
function arrange(data, rotation, radius) {
  const rows = data.map(slice => {
    const angle = (slice.mid + rotation) * rad
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    const amount = '¥' + slice.amount.toFixed(2)
    return { ...slice, angle, x, y, amount, side: x < 0 ? -1 : 1,
      half: amount.length > 10 ? 32 : 24, offset: Math.abs(y) + 6 }
  })
  let extent = radius + 10
  let length = 0
  let topEdge = extent, bottomEdge = extent
  for (const side of [-1, 1]) {
    const group = rows.filter(r => r.side === side).sort((a, b) => Math.abs(a.y) - Math.abs(b.y))
    const above = group.filter(r => r.y < 0)
    const below = group.filter(r => r.y >= 0)
    // 一侧的标签偏上或偏下时，靠近水平轴的标签可向中间收拢。
    // 折点必须在扇区切线外侧，且保留明显的斜线。
    for (const column of [above, below]) {
      if (column.length < 2 || column.length * 2 <= group.length) continue
      column.forEach((row, index) => {
        const y = Math.abs(row.y)
        const tangent = (radius * radius - Math.abs(row.x) * (radius + 11)) / Math.max(y, 0.01)
        const centered = (index + (group.length + 1) / 2 - column.length) * 53
        const offset = Math.max(0, tangent + 2, centered)
        if (offset <= y - 5) row.offset = offset
      })
    }
    if (above.length && below.length) {
      const a = above[0], b = below[0]
      const shift = Math.max(0, a.half + b.half + 5 - a.offset - b.offset) / 2
      a.offset += shift
      b.offset += shift
    }
    for (const column of [above, below]) {
      let edge = -Infinity
      for (const row of column) {
        row.offset = Math.max(row.offset, edge + 5 + row.half)
        if (Math.abs(row.offset - Math.abs(row.y)) < 5) row.offset = Math.abs(row.y) + 6
        edge = row.offset + row.half
        if (row.y < 0) topEdge = Math.max(topEdge, edge)
        else bottomEdge = Math.max(bottomEdge, edge)
        length += Math.hypot(radius + 11 - Math.abs(row.x), row.offset - Math.abs(row.y))
      }
    }
  }
  extent = Math.max(topEdge, bottomEdge)
  const imbalance = Math.abs(rows.reduce((sum, row) => sum + row.side, 0))
  const score = extent + Math.abs(topEdge - bottomEdge) * 0.25 + length * 0.06
  return { rows, extent, rotation, imbalance, score }
}

export function classicLayout(stats, width) {
  const data = sectors(stats)
  const cx = width / 2
  const labelWidth = Math.min(96, Math.max(62, Math.floor(width * .20)))
  const radius = Math.min(140, cx - labelWidth - 27)
  // 先平分标签，再比较留白和线长。只输出最终朝向，不旋转画布或接管手势。
  let best
  for (const deg of candidateAngles(data)) {
    const candidate = arrange(data, deg, radius)
    if (!best || candidate.imbalance < best.imbalance ||
        (candidate.imbalance === best.imbalance && candidate.score < best.score)) best = candidate
  }
  const cy = Math.ceil(best.extent) + 3
  const rows = best.rows.map(r => ({
    ...r,
    startAngle: (r.start + best.rotation) * rad,
    endAngle: (r.end + best.rotation) * rad,
    ax: cx + r.x, ay: cy + r.y,
    elbow: cx + r.side * (radius + 11),
    tip: r.side < 0 ? labelWidth + 5 : width - labelWidth - 5,
    top: cy + (r.y < 0 ? -r.offset : r.offset)
  }))
  return { width, height: cy * 2, cx, cy, radius, labelWidth, rows }
}

export function paintClassic(c, layout) {
  const { cx, cy, width, height, radius, rows } = layout
  c.clearRect(0, 0, width, height)
  for (const r of rows) {
    c.beginPath()
    c.moveTo(cx, cy)
    c.arc(cx, cy, radius, r.startAngle, r.endAngle, false)
    c.closePath()
    c.setFillStyle(r.color)
    c.fill()
  }
  rows.forEach((r, index) => {
    const previous = rows[(index + rows.length - 1) % rows.length]
    if (rows.length > 1 && Math.min(r.sweep, previous.sweep) > 2) {
      c.beginPath()
      c.moveTo(cx, cy)
      c.lineTo(cx + radius * Math.cos(r.startAngle), cy + radius * Math.sin(r.startAngle))
      c.setLineWidth(1)
      c.setStrokeStyle('rgba(255,255,255,0.85)')
      c.stroke()
    }
    c.beginPath()
    c.moveTo(r.ax, r.ay)
    c.lineTo(r.elbow, r.top)
    c.lineTo(r.tip, r.top)
    c.setStrokeStyle(r.color)
    c.setLineWidth(1.25)
    c.stroke()
    c.beginPath()
    c.arc(r.tip, r.top, 2, 0, 2 * Math.PI)
    c.setFillStyle(r.color)
    c.fill()
  })
  c.draw()
}
