import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { createBillPress } from '../src/services/billPress.js'

mock.timers.enable({ apis: ['setTimeout'] })
const held = []
const press = createBillPress(item => held.push(item.id))
const row = { id: 8 }
const touch = (clientX, clientY) => ({ touches: [{ clientX, clientY, identifier: 1 }] })
const start = () => press.start(touch(10, 10), row)
for (const interrupt of [
  () => press.move(touch(10, 17)),
  () => press.move(touch(3, 10)),
  () => press.move(touch(15, 15)),
  () => press.move({ touches: [{}, {}] }),
  press.cancel
]) {
  start()
  mock.timers.tick(350)
  press.move(touch(10, 14))
  interrupt()
  press.move(touch(10, 10))
  mock.timers.tick(900)
  press.end()
  assert.equal(press.consumeClick(row), true)
}
assert.deepEqual(held, [])
start()
mock.timers.tick(200)
press.end()
assert.equal(press.consumeClick(row), false)
mock.timers.tick(600)
assert.deepEqual(held, [])
start()
press.move(touch(12, 9))
mock.timers.tick(499)
assert.deepEqual(held, [])
mock.timers.tick(1000)
press.end()
assert.deepEqual(held, [8])
assert.equal(press.consumeClick(row), true)
start()
press.end()
assert.equal(press.consumeClick(row), false)
mock.timers.reset()
console.log('明细手势通过：短按、静止长按、拖动停留、多指、取消和松手防重复')
