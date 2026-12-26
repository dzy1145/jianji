// 输入途中保留小数点和尾零，交给保存逻辑时再转成数字。
export function amountAfterKey(value, key) {
  if (key === 'backspace') return value.slice(0, -1)
  if (key === '.') return value.includes('.') ? value : (value || '0') + '.'
  if (!/^[0-9]$/.test(key) || /\.\d{2}$/.test(value)) return value
  const next = value === '0' ? key : value + key
  return Number.isSafeInteger(Math.round(Number(next) * 100)) ? next : value
}
