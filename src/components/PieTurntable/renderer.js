import { CX, CY, FLAT, DEPTH, W, H, wrap, clamp } from './geometry.js'

// 同一份投影同时供触摸测试和 Canvas 使用。弹簧只影响半径、抬升，不改变账目角度。
export function project(data, rotation, springs, spin, reveal) {
  return data.map((slice, i) => {
    const t = clamp((reveal - i * 0.035) / (1 - i * 0.035), 0, 1)
    const grow = 1 - (1 - t) ** 3
    const bounce = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2
    const focus = clamp(springs[i].value, 0, 1.22)
    const angle = (slice.mid + rotation) * Math.PI / 180
    const lift = focus * 7 * bounce
    const shift = spin * 5
    const a0 = wrap(slice.start + rotation)
    const bx = CX + shift * Math.cos(angle)
    // 只限制实际朝左伸出的部分，保留三点钟方向的弹出空间。
    const edge = Math.min(180, Math.abs(wrap(slice.mid + rotation)) + slice.sweep / 2)
    const left = Math.max(0.01, -Math.cos(edge * Math.PI / 180))
    const r = Math.min((62 + 44 * focus) * bounce, (bx - 1) / left, 193 - bx)
    return { slice, r, lift, th: DEPTH * grow, a0, a1: a0 + slice.sweep * grow,
      bx,
      by: CY + shift * Math.sin(angle) * FLAT - lift,
      depth: Math.sin(angle) }
  }).filter(b => b.r > 0 && b.a1 > b.a0)
    .sort((a, b) => a.lift - b.lift || a.depth - b.depth)
}

export function paint(c, rect, bodies) {
  c.save()
  c.clearRect(0, 0, rect.width, rect.height)
  c.scale(rect.width / W, rect.height / H)
  // 抬起时补齐原位置的暗槽，避免两块交替回弹时露出白底。
  for (const b of bodies) {
    if (b.lift < 0.1) continue
    const r = Math.min(62, b.r)
    c.beginPath()
    c.moveTo(b.bx, b.by + b.lift)
    traceCanvasArc(c, b.bx, b.by + b.lift, r, r * FLAT, b.a0, b.a1, false)
    c.closePath()
    c.setFillStyle(shadeHexColor(b.slice.color, -0.45))
    c.fill()
  }
  // 先画盘面以下的剖面，再铺朝向观察者的外壁。
  for (const b of bodies) {
    if (b.slice.sweep >= 360) continue
    for (const side of [-1, 1]) {
      drawPieCutFace(c, b.bx, b.by, b.r, b.r * FLAT, b.th - b.lift,
        side < 0 ? b.a0 : b.a1, side, b.slice.color, b.lift)
    }
  }
  for (const b of [...bodies].sort((a, b) => a.depth - b.depth)) {
    const { bx, by, r, th, slice } = b
    for (let turn = -360; turn <= 360; turn += 360) {
      const start = Math.max(0, b.a0 + turn), end = Math.min(180, b.a1 + turn)
      if (end <= start) continue
      c.beginPath()
      traceCanvasArc(c, bx, by, r, r * FLAT, start, end, true)
      traceCanvasArc(c, bx, by + th, r, r * FLAT, end, start, false)
      c.closePath()
      const g = c.createLinearGradient(bx - r * 0.2, by, bx + r * 0.2, by + r * FLAT + th)
      g.addColorStop(0, shadeHexColor(slice.color, -0.18))
      g.addColorStop(1, shadeHexColor(slice.color, -0.53))
      c.setFillStyle(g)
      c.fill()
    }
  }
  // 低块先画。交接时两块的悬空剖面随各自顶面升降，高块盖住低块。
  for (const b of bodies) {
    const { bx, by, r, a0, a1, slice, lift } = b
    if (lift > 0 && slice.sweep < 360) {
      drawPieCutFace(c, bx, by, r, r * FLAT, lift, a0, -1, slice.color)
      drawPieCutFace(c, bx, by, r, r * FLAT, lift, a1, 1, slice.color)
    }
    c.beginPath()
    c.moveTo(bx, by)
    traceCanvasArc(c, bx, by, r, r * FLAT, a0, a1, false)
    c.closePath()
    const g = c.createLinearGradient(bx - r, by - r * FLAT, bx + r, by + r * FLAT)
    g.addColorStop(0, shadeHexColor(slice.color, 0.13))
    g.addColorStop(0.5, slice.color)
    g.addColorStop(1, shadeHexColor(slice.color, -0.14))
    c.setFillStyle(g)
    c.fill()
    // 极小金额保留真实角度，另加一条可辨识的同色径向线。
    if (a1 - a0 < 0.9) {
      const tip = piePoint(bx, by, r, r * FLAT, (a0 + a1) / 2)
      c.beginPath()
      c.moveTo(bx, by)
      c.lineTo(tip.x, tip.y)
      c.setStrokeStyle(slice.color)
      c.setLineWidth(1)
      c.stroke()
    }
  }
  c.restore()
  c.draw()
}

function drawPieCutFace(canvas, bx, by, rx, ry, thickness, angle, side, color, offsetY = 0) {
  const radians = (angle * Math.PI) / 180
  // 可见性只看**法线是否朝相机**：facing = side × cos(angle)。
  // 这里曾经还有一道 `sin(angle) < -0.25 → return`（把上半圈的剖面一律跳过），
  // 那是错的：剖面的投影面积只跟「半径方向的水平分量」有关（∝|cos|），
  // 上半圈 -60° 的剖面 cos = 0.5、面积明明不小，却被那道门槛砍掉，
  // 拖动时就会看到「有些块的侧面不渲染」。
  const facing = side * Math.cos(radians)
  if (facing < 0.02) return
  if (thickness <= 0.2) return
  const top = by + offsetY
  const rim = piePoint(bx, top, rx, ry, angle)
  canvas.beginPath()
  canvas.moveTo(bx, top)
  canvas.lineTo(rim.x, rim.y)
  canvas.lineTo(rim.x, rim.y + thickness)
  canvas.lineTo(bx, top + thickness)
  canvas.closePath()
  // 正对观察者的那块亮一档，侧过去的压深，两个面之间才有转折
  canvas.setFillStyle(shadeHexColor(color, facing > 0.5 ? -0.3 : -0.44))
  canvas.fill()
}

function traceCanvasArc(canvas, cx, cy, rx, ry, startAngle, endAngle, move) {
  const steps = Math.max(4, Math.ceil(Math.abs(endAngle - startAngle) / 6))
  for (let index = 0; index <= steps; index += 1) {
    const angle = startAngle + ((endAngle - startAngle) * index) / steps
    const point = piePoint(cx, cy, rx, ry, angle)
    if (move && index === 0) canvas.moveTo(point.x, point.y)
    else canvas.lineTo(point.x, point.y)
  }
}

function shadeHexColor(color, amount) {
  const normalized = normalizeHexColor(String(color || '#8796b0').replace('#', ''))
  const number = Number.parseInt(normalized, 16)
  const target = amount >= 0 ? 255 : 0
  const weight = Math.min(1, Math.abs(amount))
  const red = Math.round(((number >> 16) & 255) + (target - ((number >> 16) & 255)) * weight)
  const green = Math.round(((number >> 8) & 255) + (target - ((number >> 8) & 255)) * weight)
  const blue = Math.round((number & 255) + (target - (number & 255)) * weight)
  return `rgb(${red}, ${green}, ${blue})`
}

function normalizeHexColor(value) {
  return value.length === 3
    ? value.split('').map((item) => `${item}${item}`).join('')
    : value.padEnd(6, '0').slice(0, 6)
}
function piePoint(cx, cy, rx, ry, angle, scale = 1) {
  const radians = (angle * Math.PI) / 180
  return {
    x: cx + rx * scale * Math.cos(radians),
    y: cy + ry * scale * Math.sin(radians)
  }
}
