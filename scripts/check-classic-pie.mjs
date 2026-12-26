import assert from 'node:assert/strict'
import { classicLayout, paintClassic } from '../src/components/ClassicPie/layout.js'

let cases = 0
// 七个分类、一块超过一半时，旧布局为左二右五。不要靠挪动引线归属来平分。
const uneven = [574, 145, 77, 70, 50, 48, 36].map((amount, key) => ({ amount, key }))
const sample = classicLayout(uneven, 316)
assert.deepEqual([-1, 1].map(side => sample.rows.filter(r => r.side === side).length).sort(), [3, 4])
assert.deepEqual(classicLayout(uneven, 316), sample)
for (const row of sample.rows) {
  assert.ok(Math.abs(row.sweep - uneven[row.key].amount / 1000 * 360) < 1e-6)
}
for (const width of [270, 310, 620]) {
  for (let n = 1; n <= 10; n++) {
    for (const amounts of [
      Array(n).fill(1),
      Array.from({ length: n }, (_, i) => n - i),
      [99999999999.99, ...Array(n - 1).fill(0.01)]
    ]) {
      const data = amounts.map((amount, i) => ({ key: i, color: '#D9805A', amount }))
      const layout = classicLayout(data, width)
      const { rows, cx, cy, height, radius } = layout
      assert.equal(cx, width / 2)
      assert.equal(cy, height / 2)
      assert.equal(rows.length, n)
      assert.equal(Math.abs(rows.reduce((sum, r) => sum + r.side, 0)), n % 2)
      assert.ok(Math.abs(rows.reduce((sum, r) => sum + r.sweep, 0) - 360) < 1e-6)
      for (const r of rows) {
        assert.ok(Math.abs(Math.hypot(r.ax - cx, r.ay - cy) - radius) < 1e-6)
        assert.equal(r.side, r.ax < cx ? -1 : 1)
        assert.ok((r.ax - cx) * (r.elbow - r.ax) + (r.ay - cy) * (r.top - r.ay) >= -1e-6)
        assert.ok((r.elbow - r.ax) * r.side > 0 && (r.tip - r.elbow) * r.side > 0)
        assert.ok(Math.abs(r.top - r.ay) > 1)
        assert.ok(r.top >= r.half && r.top + r.half <= height)
        assert.equal(r.amount, '¥' + amounts[r.key].toFixed(2))
      }
      for (const side of [-1, 1]) {
        const column = rows.filter(r => r.side === side).sort((a, b) => a.top - b.top)
        for (let i = 1; i < column.length; i++) {
          const a = column[i - 1], b = column[i]
          assert.ok(a.top + a.half < b.top - b.half)
          assert.ok(a.ay <= b.ay + 1e-6)
        }
      }
      const paths = []
      let path
      const noop = () => {}
      paintClassic({
        clearRect: noop, beginPath() { path = [] },
        moveTo(x, y) { path.push([x, y]) }, lineTo(x, y) { path.push([x, y]) },
        stroke() { if (path.length === 3) paths.push(path) },
        closePath: noop, setLineWidth: noop, setStrokeStyle: noop, setFillStyle: noop,
        arc: noop, fill: noop, draw: noop
      }, layout)
      assert.deepEqual(paths, rows.map(r => [[r.ax, r.ay], [r.elbow, r.top], [r.tip, r.top]]))
      cases++
    }
  }
}
console.log('经典饼图通过：七分类左右平衡及 ' + cases + ' 组居中、方向、引线、标签间距与极小扇区')
