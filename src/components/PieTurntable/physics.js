import { clamp, mod, slotAt, rotationAt, wrap } from './geometry.js'

// 用最近 110ms 内的轨迹估速，抬手前停顿则不甩动。
export function releaseSpeed(samples, now, limit) {
  const last = samples[samples.length - 1]
  if (!last || now - last.time > 80) return 0
  let v = 0, weights = 0
  for (const p of samples) {
    const dt = last.time - p.time
    if (dt < 12 || dt > 110) continue
    const w = 120 - dt
    v += (last.value - p.value) / dt * w
    weights += w
  }
  return weights ? clamp(v / weights, -limit, limit) : 0
}

export function createMotion(data, reduced) {
  const m = { rotation: -data[0].mid, spin: 0, reveal: reduced ? 1 : 0,
    springs: data.map((_, i) => ({ value: i ? 0 : 1, v: 0 })) }
  let glide = null, snap = null
  m.stop = () => { glide = snap = null; m.reveal = 1 }
  m.focus = (index = Math.round(slotAt(data, m.rotation))) => {
    m.stop()
    const delta = wrap(-data[mod(index, data.length)].mid - m.rotation)
    if (reduced || Math.abs(delta) < 0.01) m.rotation = wrap(m.rotation + delta)
    else snap = { from: m.rotation, delta, elapsed: 0, duration: 180 + Math.abs(delta) }
  }
  m.release = (cards, speed) => {
    if (reduced || Math.abs(speed) < (cards ? 0.001 : 0.04)) return m.focus()
    glide = { cards, speed, pos: slotAt(data, m.rotation) }
  }
  m.step = dt => {
    m.reveal = Math.min(1, m.reveal + dt / 490)
    if (glide) {
      const decay = Math.exp(-dt / 235)
      const distance = glide.speed * 235 * (1 - decay)
      glide.speed *= decay
      if (glide.cards) m.rotation = rotationAt(data, glide.pos += distance)
      else m.rotation += distance
      m.spin = Math.min(1, Math.abs(glide.speed) * (glide.cards ? 45 : 0.75))
      if (Math.abs(glide.speed) < (glide.cards ? 0.00035 : 0.02)) m.focus()
    } else if (snap) {
      snap.elapsed += dt
      const t = Math.min(1, snap.elapsed / snap.duration)
      m.rotation = wrap(snap.from + snap.delta * (1 - (1 - t) ** 3))
      if (t === 1) snap = null
    }
    m.spin *= Math.exp(-dt / 95)
    if (m.spin < 0.003 || reduced) m.spin = 0
    const selected = mod(Math.round(slotAt(data, m.rotation)), data.length)
    let moving = false
    m.springs.forEach((s, i) => {
      const target = Number(i === selected)
      s.v += ((target - s.value) * 165 - 13 * s.v) * dt / 1000
      s.value += s.v * dt / 1000
      if (reduced || (Math.abs(s.value - target) < 0.001 && Math.abs(s.v) < 0.02)) {
        s.value = target
        s.v = 0
      } else moving = true
    })
    return !!(moving || glide || snap || m.spin || m.reveal < 1)
  }
  return m
}
