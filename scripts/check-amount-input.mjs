import assert from 'node:assert/strict'
import { amountAfterKey } from '../src/services/amountInput.js'

const type = keys => [...keys].reduce(amountAfterKey, '')
assert.equal(type('00020'), '20')
assert.equal(type('.'), '0.')
assert.equal(type('.03'), '0.03')
assert.equal(type('3.0.20'), '3.02')
assert.equal(type('8.00'), '8.00')
assert.equal(type('1.234'), '1.23')
assert.equal(amountAfterKey('12.30', 'backspace'), '12.3')
assert.equal(amountAfterKey('12.', 'backspace'), '12')
assert.equal(amountAfterKey('', 'backspace'), '')
assert.equal(amountAfterKey('0', 'backspace'), '')
assert.equal(amountAfterKey('3', '-'), '3')
assert.equal(amountAfterKey('9999999999999', '9'), '9999999999999')
console.log('自带金额键盘通过：小数、前导零、退格、精度和上限')
