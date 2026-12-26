<template>
  <view class="classic" :style="{ height: layout ? layout.height + 'px' : '180px' }">
    <canvas id="classicPie" canvas-id="classicPie" class="plot" />
    <template v-if="layout">
      <view v-for="row in layout.rows" :key="row.key" class="caption"
        :class="{ left: row.side < 0 }"
        :style="{ top: row.top + 'px', width: layout.labelWidth + 'px' }">
        <text class="name">{{ row.name }}</text>
        <text class="share">{{ row.percent || '\u003c0.1' }}%</text>
        <text class="money" :class="{ long: row.amount.length > 8 }">{{ row.amount }}</text>
      </view>
    </template>
  </view>
</template>

<script setup>
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { classicLayout, paintClassic } from './layout.js'

const props = defineProps({ stats: { type: Array, required: true } })
const owner = getCurrentInstance().proxy
const layout = shallowRef(null)
let canvas, retry, revision = 0

function refresh(attempt = 0) {
  if (!canvas) return
  const token = ++revision
  clearTimeout(retry)
  uni.createSelectorQuery().in(owner).select('#classicPie').boundingClientRect(rect => {
    if (token !== revision) return
    if (!rect || rect.width < 190 || !rect.height) {
      if (attempt < 3) retry = setTimeout(() => refresh(attempt + 1), 80)
      return
    }
    const next = classicLayout(props.stats, rect.width)
    layout.value = next
    // App 端先让新的画布高度生效，再发绘制命令。
    nextTick(() => {
      if (token !== revision) return
      if (Math.abs(rect.height - next.height) > 1 && attempt < 3) {
        retry = setTimeout(() => refresh(attempt + 1), 24)
      } else paintClassic(canvas, next)
    })
  }).exec()
}
defineExpose({ refresh })
watch(() => props.stats, () => refresh())
onMounted(() => {
  canvas = uni.createCanvasContext('classicPie', owner)
  refresh()
})
onBeforeUnmount(() => {
  revision++
  clearTimeout(retry)
  canvas = null
})
</script>

<style scoped>
.classic { position: relative; width: 100%; flex: none; font-variant-numeric: tabular-nums; }
.plot { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; }
.caption {
  position: absolute;
  right: 0;
  transform: translateY(-50%);
  text-align: left;
  color: var(--text);
  font-size: 12px;
  line-height: 15px;
}
.caption.left { right: auto; left: 0; text-align: right; }
.caption text { display: block; }
.name { font-weight: var(--fw-medium); }
.share { color: var(--text-strong); font-weight: var(--fw-heavy); font-size: 14px; line-height: 18px; }
.money { color: var(--text-soft); font-size: 11.5px; overflow-wrap: anywhere; }
.money.long { font-size: 10px; }
</style>
