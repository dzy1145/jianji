import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'

const store = new Map()
globalThis.uni = {
  getSystemInfoSync: () => ({ platform: globalThis.plus ? 'android' : 'web' }),
  getStorageSync: key => store.get(key),
  setStorageSync: (key, value) => store.set(key, structuredClone(value))
}
const db = new DatabaseSync(':memory:')
let failInsert = false
const bridge = (args, action) => {
  try { args.success(action()) } catch (error) { args.fail(error) }
}
const sqlite = {
  isOpenDatabase: () => true,
  transaction: args => bridge(args, () => db.exec(args.operation)),
  executeSql: args => bridge(args, () => {
    if (failInsert && /INSERT INTO bills /.test(args.sql) && args.sql.includes('故障')) throw Error('故障')
    db.exec(args.sql)
  }),
  selectSql: args => bridge(args, () => db.prepare(args.sql).all())
}
const make = (n, extra = {}) => ({
  date: '2026-03-01', month: '2026-03', timestamp: new Date(2026, 2, 1).getTime() + n * 60000,
  category: 'food', note: '记录' + n, amount: n + 1, ...extra
})
for (const mode of ['web', 'sqlite']) {
  if (mode === 'sqlite') globalThis.plus = { sqlite }
  const api = await import(`../src/services/ledger.js?${mode}`)
  const id = await api.addBill(make(1))
  await api.addBill(make(2, { is_private: true, refunded: true }))
  await api.addBill(make(3, { category: 'income', type: 'income' }))
  await api.addBill(make(4, { date: '2026-04-01', month: '2026-04' }))
  const before = await api.listBills()
  const rows = [make(1, { amount: 999 }), ...Array.from({ length: 100 }, (_, n) => make(n + 10))]
  await api.importBills(rows)
  const action = await api.getLastAction()
  assert.deepEqual([action.added, action.updated], [100, 1])
  await api.importBills(rows)
  assert.equal((await api.getLastAction()).token, action.token)
  const reopened = await import(`../src/services/ledger.js?again-${mode}`)
  await reopened.undoLastAction(action.token)
  await assert.rejects(api.undoLastAction(action.token))
  assert.deepEqual(await api.listBills(), before)
  const ids = (await api.listBills('2026-03')).map(row => row.id)
  await assert.rejects(api.deleteMonthBills('2026-03', ids.slice(1)))
  assert.equal(await api.deleteMonthBills('2026-03', ids), 3)
  assert.equal((await api.listBills()).length, 1)
  const clear = await api.getLastAction()
  if (mode === 'sqlite') {
    failInsert = true
    await assert.rejects(api.importBills([make(7), make(8, { note: '故障' })]))
    failInsert = false
    assert.equal((await api.listBills()).length, 1)
  }
  await api.undoLastAction(clear.token)
  assert.deepEqual(await api.listBills(), before)
  for (const change of [() => api.updateBill(id, make(1, { note: '改动' })), () => api.deleteBill(id),
    () => api.deleteBills(ids), () => api.addBill(make(9))]) {
    await change()
    await api.undoLastAction((await api.getLastAction()).token)
    assert.deepEqual(await api.listBills(), before)
  }
}
db.close()
console.log('撤销通过：整批新增与覆盖、重复导入、重启、月份隔离、写入失败、增删改')
