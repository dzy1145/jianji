<template>
  <view class="money-pad" :class="{ expanded: open, invalid }">
    <button
      class="readout"
      :aria-expanded="open"
      :aria-label="'金额 ' + (modelValue || '0.00') + ' 元'"
      :disabled="disabled"
      @click="emit('toggle')"
    >
      <text class="currency">¥</text>
      <text class="digits" :class="{ empty: !modelValue, compact: modelValue.length > 12 }">{{ modelValue || '0.00' }}</text>
      <view v-if="open" class="caret"></view>
      <view class="chevron"></view>
    </button>
    <view v-if="open" class="keys">
      <button
        v-for="key in keys"
        :key="key"
        class="key"
        :class="{ erase: key === 'backspace' }"
        :aria-label="key === 'backspace' ? '删除一位' : key === '.' ? '小数点' : key"
        :disabled="disabled"
        :hover-start-time="0"
        :hover-stay-time="65"
        @click="press(key)"
      >
        <view v-if="key === 'backspace'" class="backspace"><text>×</text></view>
        <text v-else>{{ key }}</text>
      </button>
    </view>
  </view>
</template>

<script setup>
import { amountAfterKey } from '../services/amountInput'

const props = defineProps({
  modelValue: { type: String, default: '' },
  open: Boolean,
  disabled: Boolean,
  invalid: Boolean
})
const emit = defineEmits(['update:modelValue', 'toggle'])
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'backspace']

function press(key) {
  if (props.disabled || !props.open) return
  const next = amountAfterKey(props.modelValue, key)
  if (next !== props.modelValue) emit('update:modelValue', next)
}
</script>

<style scoped>
.money-pad {
  background: var(--surface-soft);
  border-radius: var(--r-md);
  border: 2rpx solid transparent;
  font-variant-numeric: tabular-nums;
}
.expanded { border-color: var(--accent); }
.invalid { border-color: var(--danger-text); }
.readout, .key {
  display: flex;
  align-items: center;
  color: var(--text-strong);
  line-height: 1;
}
.readout {
  width: 100%;
  min-height: max(44px, 94rpx);
  padding: 0 var(--sp-5);
  border-radius: var(--r-md);
  font-size: var(--fs-2xl);
  font-weight: var(--fw-heavy);
  letter-spacing: -0.02em;
}
.expanded .readout {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--surface-soft);
  border-radius: var(--r-md) var(--r-md) 0 0;
}
.currency { color: var(--accent-deep); font-size: var(--fs-xl); margin-right: var(--sp-3); }
.digits { white-space: nowrap; }
.digits.empty { color: var(--text-soft); font-weight: var(--fw-medium); }
.digits.compact { font-size: 34rpx; }
.caret { width: 2px; height: 1em; margin-left: 3px; background: var(--accent); }
.chevron {
  flex: none;
  width: 8px;
  height: 8px;
  margin-left: auto;
  border-right: 2px solid var(--text-soft);
  border-bottom: 2px solid var(--text-soft);
  transform: translateY(2px) rotate(225deg);
}
.expanded .chevron { transform: translateY(-2px) rotate(45deg); }
.keys {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--sp-3);
  padding: var(--sp-3);
  border-top: 1px solid var(--line);
}
.key {
  justify-content: center;
  height: clamp(44px, 6vh, 54px);
  border-radius: var(--r-sm);
  background: var(--surface-strong);
  font-size: max(20px, var(--fs-xl));
  font-weight: var(--fw-medium);
  touch-action: manipulation;
}
.key.button-hover { background: var(--accent-soft-2); color: var(--accent-deep); transform: scale(.97); }
.erase { color: var(--accent-deep); }
.backspace {
  position: relative;
  width: 16px;
  height: 14px;
  margin-left: 5px;
  border: 1.6px solid currentColor;
  border-left: 0;
  border-radius: 0 4px 4px 0;
  font-size: 16px;
  line-height: 13px;
}
.backspace::before {
  content: '';
  position: absolute;
  left: -5px;
  top: 50%;
  width: 10px;
  height: 10px;
  border-left: 1.6px solid currentColor;
  border-bottom: 1.6px solid currentColor;
  transform: translateY(-50%) rotate(45deg);
}
</style>
