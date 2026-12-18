<template>
  <view class="turntable">
    <canvas id="pieCanvas" canvas-id="pieCanvas" class="disc" />
    <view class="touch wheel" @touchstart="start($event, false)" @touchmove.stop.prevent="move"
      @touchend="end" @touchcancel="cancel" />
    <view class="touch rail" @touchstart="start($event, true)" @touchmove.stop.prevent="move"
      @touchend="end" @touchcancel="cancel">
      <view v-for="row in rows" :key="row.key" class="entry"
        :style="{ top: row.y / H * 100 + '%', left: (row.x - 200) / 160 * 100 + '%',
          opacity: row.opacity, transform: 'translateY(-50%) scale(' + row.scale + ')' }">
        <view class="dot" :style="{ backgroundColor: row.color }" />
        <text class="name">{{ row.emoji }} {{ row.name }}</text>
        <text class="percent" :style="{ opacity: row.meta }">{{ row.percent || '\u003c0.1' }}%</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, watch, getCurrentInstance, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { W, H, angleAt, sectors, cardsAt, slotAt, rotationAt, hitTest, wrap, clamp } from './geometry.js'
import { createMotion, releaseSpeed } from './physics.js'
import { project, paint } from './renderer.js'

const props = defineProps({ stats: { type: Array, required: true } })
const owner = getCurrentInstance().proxy
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : fn => setTimeout(fn, 16)
const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout
const rows = ref([])
let data, motion, rect, canvas, gesture, bodies = []
let mounted = false, frame = null, last = 0, retry
let lastRotation = NaN

function schedule() {
  if (!mounted || frame !== null || !motion || !rect) return
  frame = raf(() => {
    frame = null
    const now = Date.now()
    const moving = motion.step(clamp(now - last, 1, 32))
    last = now
    bodies = project(data, motion.rotation, motion.springs, motion.spin, motion.reveal)
    if (motion.rotation !== lastRotation) {
      rows.value = cardsAt(data, slotAt(data, motion.rotation))
      lastRotation = motion.rotation
    }
    paint(canvas, rect, bodies)
    if (moving) schedule()
  })
}

function measure(done, attempts = 3) {
  uni.createSelectorQuery().in(owner).select('#pieCanvas').boundingClientRect(r => {
    if (!mounted) return
    if (r && r.width && r.height) rect = r
    else if (!done && attempts > 0) {
      clearTimeout(retry)
      retry = setTimeout(() => measure(null, attempts - 1), 100)
    }
    if (done) done()
    else schedule()
  }).exec()
}

function refresh() {
  if (mounted) measure()
}
defineExpose({ refresh })

watch(() => props.stats, stats => {
  gesture = null
  if (frame !== null) caf(frame)
  frame = null
  data = sectors(stats)
  lastRotation = NaN
  const first = !motion
  motion = data.length ? createMotion(data, reduced) : null
  if (motion && !first) motion.stop()
  nextTick(refresh)
}, { immediate: true })

onMounted(() => {
  mounted = true
  canvas = uni.createCanvasContext('pieCanvas', owner)
  refresh()
})
onBeforeUnmount(() => {
  mounted = false
  clearTimeout(retry)
  if (frame !== null) caf(frame)
})

function point(t) {
  return { x: (t.clientX - rect.left) * W / rect.width, y: (t.clientY - rect.top) * H / rect.height }
}

function start(e, cards) {
  if (e.touches.length !== 1 || !motion || !rect || data.length === 1) return cancel()
  const t = e.touches[0]
  motion.stop()
  const pos = slotAt(data, motion.rotation)
  const g = { cards, id: t.identifier, x: t.clientX, y: t.clientY, pos, samples: [],
    value: cards ? pos : motion.rotation, time: Date.now(), queue: [] }
  gesture = g
  // 页面滚动后重新测量。保留查询期间的移动和抬手，避免快点命中旧位置。
  measure(() => {
    if (gesture !== g) return
    const p = point({ clientX: g.x, clientY: g.y })
    g.angle = angleAt(p.x, p.y)
    g.samples.push({ time: g.time, value: g.value })
    g.ready = true
    for (const q of g.queue) update(g, q)
    g.queue.length = 0
    if (g.ended) finish(g)
  })
}

function move(e) {
  const g = gesture, t = e.touches[0]
  if (!g) return
  if (e.touches.length !== 1 || t.identifier !== g.id) return cancel()
  const q = { clientX: t.clientX, clientY: t.clientY, time: Date.now() }
  if (g.ready) update(g, q)
  else g.queue.push(q)
}

function update(g, q) {
  const dx = q.clientX - g.x, dy = q.clientY - g.y
  if (!g.drag && Math.hypot(dx, dy) < 5) return
  g.drag = true
  if (data.length < 2) return
  const before = motion.rotation
  if (g.cards) {
    g.value = g.pos - dy * H / rect.height / 44
    motion.rotation = rotationAt(data, g.value)
  } else {
    const p = point(q)
    const angle = angleAt(p.x, p.y)
    if (angle !== null && g.angle !== null) g.value += wrap(angle - g.angle)
    g.angle = angle
    motion.rotation = g.value
  }
  const dt = Math.max(8, q.time - g.samples[g.samples.length - 1].time)
  motion.spin = Math.min(1, Math.abs(wrap(motion.rotation - before)) / dt / 1.4)
  g.samples.push({ time: q.time, value: g.value })
  while (g.samples.length > 2 && q.time - g.samples[0].time > 120) g.samples.shift()
  schedule()
}

function end(e) {
  const g = gesture
  if (!g) return
  const t = e.changedTouches?.[0]
  if (!t || t.identifier !== g.id) return cancel()
  g.ended = { clientX: t.clientX, clientY: t.clientY, time: Date.now() }
  if (g.ready) finish(g)
}

function finish(g) {
  gesture = null
  const p = point(g.ended)
  if (g.drag && data.length > 1) {
    motion.release(g.cards, releaseSpeed(g.samples, g.ended.time, g.cards ? 0.018 : 1.5))
  } else if (g.cards) {
    const row = rows.value.find(r => Math.abs(r.y - p.y) < 21 && r.opacity > 0.15)
    motion.focus(row?.i)
  } else {
    const slice = hitTest(bodies, p.x, p.y)
    motion.focus(slice ? data.indexOf(slice) : undefined)
  }
  schedule()
}

function cancel() {
  if (!gesture) return
  gesture = null
  motion.focus()
  schedule()
}
</script>

<style scoped>
.turntable { position: relative; width: 100%; aspect-ratio: 360 / 184; }
.disc, .touch { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
.disc { pointer-events: none; }
.touch { touch-action: none; }
.wheel { top: 10%; height: 80%; width: 54%; border-radius: 50%; }
.rail { left: 55.5556%; width: 44.4444%; overflow: hidden; }
.entry {
  position: absolute;
  display: flex;
  align-items: center;
  width: 87%;
  gap: var(--sp-2);
  transform-origin: left center;
  pointer-events: none;
  color: var(--text-strong);
  font-size: var(--fs-sm);
  font-weight: var(--fw-bold);
}
.dot { flex: none; width: 14rpx; height: 14rpx; border-radius: 50%; }
.name { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.percent { flex: none; font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>
