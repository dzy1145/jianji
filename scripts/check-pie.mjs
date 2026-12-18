// 转盘回归：节点内运行，无需真机或真实账单。
import assert from 'node:assert/strict'
import { sectors, slotAt, rotationAt, cardsAt, angleAt, wrap, hitTest, mod } from '../src/components/PieTurntable/geometry.js'
import { createMotion, releaseSpeed } from '../src/components/PieTurntable/physics.js'
import { project, paint } from '../src/components/PieTurntable/renderer.js'

function settle(m) {
  for (let i = 0; i < 300; i++) if (!m.step(16)) return
  assert.fail('动画没有停下')
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)
near(wrap(-179 - 179), 2)
near(angleAt(92, 54), -90)
assert.equal(angleAt(92, 84), null)
const samples = [{ value: 0, time: 0 }, { value: 100, time: 25 }]
near(releaseSpeed(samples, 26, 1.5), 1.5)
near(releaseSpeed(samples, 106, 1.5), 0)

let draws = 0
const canvas = new Proxy({
  draw() { draws++ },
  createLinearGradient() { return { addColorStop() {} } }
}, { get(target, name) {
  return target[name] || ((...args) => assert.ok(args.every(x => typeof x !== 'number' || Number.isFinite(x))))
} })

for (let n = 1; n <= 10; n++) {
  const data = sectors(Array.from({ length: n }, (_, i) => ({
    key: i, amount: i ? 0.01 * i : 5000, color: '#dd8888'
  })))
  near(data.reduce((sum, s) => sum + s.sweep, 0), 360)
  const m = createMotion(data, false)
  for (let i = 0; i < n; i++) {
    m.focus(i)
    settle(m)
    near(wrap(data[i].mid + m.rotation), 0)
    const rows = cardsAt(data, slotAt(data, m.rotation))
    assert.equal(rows.length, Math.min(n, 3))
    assert.equal(rows.find(r => !r.offset).i, i)
    const bodies = project(data, m.rotation, m.springs, m.spin, m.reveal)
    assert.equal(bodies.length, n)
    const b = bodies.at(-1)
    assert.equal(hitTest(bodies, b.bx + b.r * 0.95, b.by).key, i)
    paint(canvas, { width: 320, height: 164 }, bodies)
  }
  for (let j = -100; j <= 100; j++) {
    const pos = j / 8
    const got = slotAt(data, rotationAt(data, pos))
    near(mod(got - pos + n / 2, n), n / 2)
    const rows = cardsAt(data, got)
    assert.equal(new Set(rows.map(r => r.key)).size, rows.length)
  }
  for (const cards of [true, false]) {
    m.release(cards, cards ? -0.018 : 1.5)
    settle(m)
    const p = slotAt(data, m.rotation)
    near(p, Math.round(p))
  }
  const reduced = createMotion(data, true)
  reduced.focus(n - 1)
  assert.equal(reduced.step(16), false)
  near(wrap(reduced.rotation + data[n - 1].mid), 0)
}
assert.equal(draws, 55)
console.log('转盘检查通过：1–10 类、极小金额、跨圈映射、命中、惯性、减弱动画、55 次绘制')
