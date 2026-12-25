<template>
  <button
    type="button"
    class="stamp-slot"
    :class="[`stamp-slot--${stop.status}`, { 'stamp-slot--play': playing, 'stamp-slot--big': playing && playBig }]"
    :style="{ '--stamp-ink': ink, '--stamp-touch': `${TOUCH_MS}ms` }"
    :aria-label="ariaLabel"
    :aria-pressed="stop.status === 'visited'"
    :aria-disabled="disabled ? true : undefined"
    @click="onClick"
  >
    <svg class="stamp-outline" viewBox="0 0 56 56" aria-hidden="true">
      <circle cx="28" cy="28" r="26" pathLength="180" />
    </svg>
    <span class="stamp-hint" aria-hidden="true">{{ t('stamp.action') }}</span>

    <span v-if="stop.status !== 'todo'" ref="printEl" class="stamp-print" aria-hidden="true">
      <svg viewBox="0 0 120 120" width="68" height="68">
        <defs>
          <!-- 墨色不匀：大块深浅 + 细小漏墨，再把边缘抖毛。每枚章用自己的 seed。大字和日期另用一份磨得轻的 -->
          <filter
            v-for="wear in WEARS"
            :id="`${uid}-${wear.id}`"
            :key="wear.id"
            x="-6%"
            y="-6%"
            width="112%"
            height="112%"
            color-interpolation-filters="sRGB"
          >
            <feTurbulence type="fractalNoise" baseFrequency="0.055" numOctaves="3" :seed="seed % 100" result="blot" />
            <feColorMatrix
              in="blot"
              type="matrix"
              :values="`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${wear.patch}`"
              result="patch"
            />
            <feTurbulence type="fractalNoise" baseFrequency="0.42" numOctaves="2" :seed="seed % 89" result="grain" />
            <feColorMatrix
              in="grain"
              type="matrix"
              :values="`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${wear.speck}`"
              result="speck"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="grain"
              scale="1.7"
              xChannelSelector="R"
              yChannelSelector="G"
              result="rough"
            />
            <feComposite in="rough" in2="patch" operator="in" result="patched" />
            <feComposite in="patched" in2="speck" operator="in" />
          </filter>
          <path :id="`${uid}-top`" d="M15.5 60A44.5 44.5 0 0 1 104.5 60" />
          <path :id="`${uid}-bottom`" d="M7.5 60A52.5 52.5 0 0 0 112.5 60" />
        </defs>

        <g v-if="stop.status === 'visited'" :key="`ink-${playKey}`" class="stamp-ink">
          <g :transform="`rotate(${tilt} 60 60)`">
            <g :filter="`url(#${uid}-ink)`" :fill="ink" font-weight="800" text-anchor="middle">
              <circle cx="60" cy="60" r="57" fill="none" :stroke="ink" stroke-width="3.8" />
              <circle cx="60" cy="60" r="40" :fill-opacity="0.07" :stroke="ink" stroke-width="2.2" />
              <text font-size="10.5" letter-spacing="1">
                <textPath :href="`#${uid}-top`" startOffset="50%">{{ ringText }}</textPath>
              </text>
              <text font-size="9.5" letter-spacing="1">
                <textPath :href="`#${uid}-bottom`" startOffset="50%">{{ dayText }}</textPath>
              </text>
              <path d="M35 68H85" fill="none" :stroke="ink" stroke-width="2" />
            </g>
            <g :filter="`url(#${uid}-ink-soft)`" :fill="ink" font-weight="800" text-anchor="middle">
              <text x="60" y="61" :font-size="center.size">{{ center.text }}</text>
              <text x="60" y="88" font-size="20">{{ dateText }}</text>
            </g>
          </g>
        </g>

        <g v-else class="stamp-void" :class="{ 'stamp-void--fresh': skippedNow }">
          <g transform="rotate(-15 60 60)">
            <g :filter="`url(#${uid}-ink)`" fill="#7d8b9a" font-weight="800" text-anchor="middle">
              <rect x="8" y="37" width="104" height="46" rx="8" fill="#7d8b9a" fill-opacity="0.08" stroke="#7d8b9a" stroke-width="4" />
              <rect x="14" y="43" width="92" height="34" rx="4" fill="none" stroke="#7d8b9a" stroke-width="1.6" />
              <text x="60" :y="60 + skipText.size * 0.36" :font-size="skipText.size">{{ skipText.text }}</text>
            </g>
          </g>
        </g>
      </svg>
    </span>

    <span v-if="playing" :key="`fx-${playKey}`" class="stamp-fx" aria-hidden="true">
      <i class="stamp-shadow" />
      <i class="stamp-ring" />
      <i v-if="playBig" class="stamp-ring stamp-ring--second" />
      <i v-for="(style, i) in sparks" :key="i" class="stamp-spark" :style="style" />
      <svg class="stamp-tool" viewBox="0 0 64 76">
        <path d="M32 2c9 0 14 6 14 13 0 6-4 9-6 14-1.4 3.6-1.6 8-1.6 13H25.6c0-5-.2-9.4-1.6-13-2-5-6-8-6-14C18 8 23 2 32 2Z" fill="#dba066" />
        <path d="M26.5 8c-3 2-4.2 5-3.8 8.6" fill="none" stroke="#f7dcb4" stroke-width="3" stroke-linecap="round" />
        <path d="M9 47c0-4 3-7 7-7h32c4 0 7 3 7 7v14H9Z" fill="#c4854a" />
        <path d="M9 54h46v7H9Z" fill="#9d6535" />
        <rect x="7" y="61" width="50" height="9" rx="3.5" :fill="ink" />
      </svg>
    </span>
  </button>
</template>

<script lang="ts">
/** 从落下到碰到纸面的时间（毫秒）。墨迹、光圈、粒子、震动全都从这一刻开始算 */
const TOUCH_MS = 220

/**
 * 磨损的两档：把噪声换成透明度的那一行（倍数 0 0 0 偏移），偏移越低漏得越多。
 * 边框和环上的小字用 ink；大字和日期用 ink-soft，再淡也认得出是几月几号
 */
const WEARS = [
  { id: 'ink', patch: '3.2 0 0 0 -0.52', speck: '7 0 0 0 -1.7' },
  { id: 'ink-soft', patch: '1.5 0 0 0 0.25', speck: '7 0 0 0 -1.2' },
]

/** 墨色按类别取；类别是大模型写的自由文字，只能按关键词认，认不出就用朱红 */
const INKS: [RegExp, string][] = [
  [/乐园|主题|游乐|动物园|水族|海洋馆|娱乐|遊園|テーマ|動物園|theme|amusement|zoo|aquarium|entertain/i, '#b23a72'],
  [/寺|神社|庙|教堂|宗教|temple|shrine|church|cathedral|religio/i, '#c4402f'],
  [/塔|观景|展望|夜景|地标|ランドマーク|tower|view|landmark|observ/i, '#1c6fb8'],
  [/公园|公園|花园|庭園|园林|自然|山|湖|海|岛|島|森林|植物|park|garden|nature|beach|lake|mountain|island/i, '#2f7d4f'],
  [/博物|美术|美術|展览|历史|歴史|古迹|遗址|文化|museum|gallery|histor|heritage|cultur|\bart\b/i, '#3a4fa3'],
  [/美食|餐|市场|市場|购物|商|街|グルメ|ショッピング|food|market|shop|mall|street/i, '#b0561b'],
]
const DEFAULT_INK = '#c4402f'

const isWide = (ch: string) => /[\u2e80-\u9fff\uac00-\ud7ff\uf900-\ufaff\uff00-\uff60]/.test(ch)
/** 粗估文字宽度，单位是字号的倍数 */
const widthEm = (text: string) => Array.from(text).reduce((sum, ch) => sum + (isWide(ch) ? 1 : 0.66), 0)

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { StopView } from '@/types/butler'

const props = defineProps<{
  stop: StopView
  burst: boolean
  big: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{ stamp: [] }>()

const { t } = useI18n()
const uid = useId()

// ---------- 章面 ----------

const seed = computed(() => hash(props.stop.id))
const ink = computed(() => INKS.find(([words]) => words.test(props.stop.category))?.[1] ?? DEFAULT_INK)

/** 歪 4 到 12 度，方向和角度由编号决定，每次一样 */
const tilt = computed(() => (4 + (seed.value % 9)) * (seed.value % 2 ? 1 : -1))

/** 中间的大字：中日韩取前两个字，拉丁字母取第一个词 */
const center = computed(() => {
  const name = props.stop.name.replace(/^(the|a|an)\s+/i, '')
  const latin = name.match(/^[\p{Script=Latin}\p{N}]+/u)?.[0]
  const text = latin && latin.length > 1
    ? latin.slice(0, 7).toUpperCase()
    : Array.from(name.replace(/[^\p{L}\p{N}]/gu, '')).slice(0, 2).join('')
  return { text, size: Math.min(31, 66 / Math.max(1, widthEm(text))) }
})

/** 环上的小字：放不下就截断，拉丁字母尽量截在词尾 */
const ringText = computed(() => {
  const name = props.stop.name.toUpperCase()
  const room = 11.8
  if (widthEm(name) <= room) return name
  let cut = ''
  for (const ch of Array.from(name)) {
    if (widthEm(cut + ch) > room) break
    cut += ch
  }
  const space = cut.lastIndexOf(' ')
  return (space > 4 ? cut.slice(0, space) : cut).trim()
})

const dateText = computed(() => {
  const parts = (props.stop.record?.date ?? '').split('-').map(Number)
  return parts.length === 3 ? `${parts[1]}.${parts[2]}` : ''
})

const dayText = computed(() => t('stamp.day', { day: props.stop.dayIndex + 1 }))

const skipText = computed(() => {
  const text = t('stamp.skipped')
  return { text, size: Math.min(26, 82 / Math.max(1, widthEm(text))) }
})

const ariaLabel = computed(() => {
  const name = props.stop.name
  if (props.stop.status === 'visited') return t('stamp.aria.visited', { name, date: dateText.value })
  return t(props.stop.status === 'skipped' ? 'stamp.aria.skipped' : 'stamp.aria.todo', { name })
})

// ---------- 盖章动画 ----------

const playing = ref(false)
const playKey = ref(0)
/** 开演那一刻记下来，中途页面把 big 收回去也不影响这一次 */
const playBig = ref(false)
const skippedNow = ref(false)
const printEl = ref<HTMLElement | null>(null)
let touchTimer = 0
let endTimer = 0

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function clearTimers() {
  window.clearTimeout(touchTimer)
  window.clearTimeout(endTimer)
}

function play() {
  clearTimers()
  if (reducedMotion()) return
  const strong = props.big
  playBig.value = strong
  playKey.value += 1
  playing.value = true
  touchTimer = window.setTimeout(() => {
    // Safari 没有这个方法
    if ('vibrate' in navigator) navigator.vibrate(strong ? [26, 45, 38] : 16)
  }, TOUCH_MS)
  endTimer = window.setTimeout(
    () => {
      playing.value = false
    },
    TOUCH_MS + (strong ? 1150 : 780)
  )
}

// 两个条件凑齐才落章：页面说“这枚是刚盖的”，而且状态确实已经是去过。
// 不加 immediate，翻页回来不会重放。
watch(
  () => props.burst && props.stop.status === 'visited',
  (fresh) => {
    if (fresh) {
      play()
    } else if (props.stop.status !== 'visited') {
      // 提交失败退回来，动画立刻收掉
      clearTimers()
      playing.value = false
    }
  }
)

watch(
  () => props.stop.status,
  (status) => {
    skippedNow.value = status === 'skipped'
  }
)

/** 墨点和小纸屑：由编号决定，同一枚章每次飞出去的样子一样 */
const sparks = computed(() => {
  let state = seed.value || 1
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const big = playBig.value
  const colors = big
    ? [ink.value, '#e86820', '#ffb648', '#5aa6e4', '#58a873']
    : [ink.value, ink.value, '#ffb648']
  const count = big ? 28 : 12
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + rand() * 0.8) / count) * Math.PI * 2
    const distance = (big ? 46 : 36) + rand() * (big ? 48 : 16)
    const width = 3 + rand() * (big ? 5 : 3)
    const paper = big && i % 2 === 0
    return {
      '--stamp-x': `${(Math.cos(angle) * distance).toFixed(1)}px`,
      '--stamp-y': `${(Math.sin(angle) * distance - 6).toFixed(1)}px`,
      '--stamp-spin': `${Math.round(rand() * 540 - 270)}deg`,
      width: `${width.toFixed(1)}px`,
      height: `${(paper ? width * 1.7 : width).toFixed(1)}px`,
      borderRadius: paper ? '1.5px' : '50%',
      background: colors[i % colors.length],
    }
  })
})

function onClick() {
  // 点击照常冒泡，由外面那一行自己选中
  if (props.stop.status === 'visited') {
    if (!playing.value && !reducedMotion()) {
      printEl.value?.animate(
        [0, -8, 6, -3, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })),
        { duration: 340, easing: 'ease-out' }
      )
    }
    return
  }
  if (!props.disabled) emit('stamp')
}

onBeforeUnmount(clearTimers)
</script>

<style scoped>
.stamp-slot {
  position: relative;
  display: block;
  flex: none;
  width: 56px;
  height: 56px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--trip-blue-700);
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.14s ease;
}

.stamp-slot:focus-visible {
  outline: 3px solid var(--trip-blue-300);
  outline-offset: 4px;
}

.stamp-slot:not(.stamp-slot--play):active {
  transform: scale(0.92);
}

.stamp-slot--play {
  z-index: 6;
  animation: stamp-thud 260ms var(--stamp-touch) ease-out;
}

/* ---------- 还没盖：虚线圆 ---------- */

.stamp-outline {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  transition: opacity 0.2s ease;
}

.stamp-outline circle {
  fill: #f4f9fd;
  stroke: #8fb9da;
  stroke-width: 2;
  stroke-dasharray: 6 4;
  stroke-linecap: round;
  transition: fill 0.16s ease, stroke 0.16s ease;
}

.stamp-hint {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0.04em;
  transition: color 0.16s ease;
}

@media (hover: hover) {
  .stamp-slot--todo:hover .stamp-outline circle {
    fill: #fff;
    stroke: var(--stamp-ink);
  }

  .stamp-slot--todo:hover .stamp-outline {
    animation: stamp-turn 9s linear infinite;
  }

  .stamp-slot--todo:hover .stamp-hint {
    color: var(--stamp-ink);
  }
}

.stamp-slot--visited .stamp-outline,
.stamp-slot--visited .stamp-hint,
.stamp-slot--skipped .stamp-hint {
  opacity: 0;
}

.stamp-slot--skipped .stamp-outline {
  opacity: 0.45;
}

/* 章还在半空时，虚线圆和字留着，碰到纸才让位 */
.stamp-slot--play .stamp-outline,
.stamp-slot--play .stamp-hint {
  animation: stamp-give-way 70ms var(--stamp-touch) linear both;
}

/* ---------- 盖好的章 ---------- */

.stamp-print {
  position: absolute;
  top: -6px;
  left: -6px;
  width: 68px;
  height: 68px;
  pointer-events: none;
  mix-blend-mode: multiply;
}

.stamp-print svg {
  display: block;
  overflow: visible;
}

.stamp-ink,
.stamp-void {
  transform-origin: 60px 60px;
}

.stamp-slot--play .stamp-ink {
  animation: stamp-ink 210ms var(--stamp-touch) ease-out both;
}

.stamp-void--fresh {
  animation: stamp-void 200ms ease-out both;
}

/* ---------- 盖章那一下 ---------- */

.stamp-fx {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.stamp-tool {
  position: absolute;
  top: -10px;
  left: 50%;
  width: 48px;
  height: 57px;
  margin-left: -24px;
  transform-origin: 50% 100%;
  animation:
    stamp-fall var(--stamp-touch) cubic-bezier(0.5, 0, 0.9, 0.55) both,
    stamp-lift 420ms var(--stamp-touch) linear forwards;
}

.stamp-shadow {
  position: absolute;
  top: 38px;
  left: 50%;
  width: 50px;
  height: 12px;
  margin-left: -25px;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(18, 32, 51, 0.45), rgba(18, 32, 51, 0));
  animation:
    stamp-shade-in var(--stamp-touch) ease-in both,
    stamp-shade-out 380ms var(--stamp-touch) ease-out forwards;
}

.stamp-ring {
  position: absolute;
  inset: 0;
  border: 3px solid var(--stamp-ink);
  border-radius: 50%;
  /* 碰到纸面之前不露面 */
  opacity: 0;
  animation: stamp-ring 480ms var(--stamp-touch) cubic-bezier(0.15, 0.7, 0.3, 1);
}

.stamp-spark {
  position: absolute;
  top: 50%;
  left: 50%;
  animation: stamp-spark 560ms var(--stamp-touch) linear both;
}

.stamp-slot--big .stamp-tool {
  width: 58px;
  height: 69px;
  top: -21px;
  margin-left: -29px;
}

.stamp-slot--big .stamp-ring {
  border-width: 4px;
  animation-name: stamp-ring-big;
  animation-duration: 620ms;
}

.stamp-slot--big .stamp-ring--second {
  border-color: #ffb648;
  animation-duration: 840ms;
}

.stamp-slot--big .stamp-spark {
  animation-duration: 920ms;
}

.stamp-slot--big.stamp-slot--play {
  animation-name: stamp-thud-big;
  animation-duration: 380ms;
}

@keyframes stamp-turn {
  to { transform: rotate(360deg); }
}

@keyframes stamp-give-way {
  from { opacity: 1; }
  to { opacity: 0; }
}

@keyframes stamp-fall {
  0% { transform: translateY(-84px) rotate(-16deg) scale(1.14); opacity: 0; }
  30% { opacity: 1; }
  100% { transform: none; opacity: 1; }
}

@keyframes stamp-lift {
  0% { transform: scale(1.1, 0.82); opacity: 1; animation-timing-function: ease-out; }
  26% { transform: scale(1.03, 0.95); opacity: 1; animation-timing-function: ease-in; }
  100% { transform: translateY(-52px) rotate(11deg); opacity: 0; }
}

@keyframes stamp-shade-in {
  from { transform: scale(0.35); opacity: 0; }
  to { transform: none; opacity: 1; }
}

@keyframes stamp-shade-out {
  from { opacity: 1; }
  to { transform: scale(0.6); opacity: 0; }
}

@keyframes stamp-thud {
  0% { transform: none; }
  25% { transform: translateY(2px) scale(0.9); }
  65% { transform: scale(1.04); }
  100% { transform: none; }
}

@keyframes stamp-thud-big {
  0% { transform: none; }
  20% { transform: translateY(3px) scale(0.86); }
  48% { transform: scale(1.1) rotate(-2deg); }
  74% { transform: scale(0.98) rotate(1deg); }
  100% { transform: none; }
}

@keyframes stamp-ink {
  0% { transform: scale(1.18); opacity: 0; }
  30% { transform: scale(0.96); opacity: 1; }
  100% { transform: none; opacity: 1; }
}

@keyframes stamp-void {
  from { transform: scale(1.35); opacity: 0; }
  to { transform: none; opacity: 1; }
}

@keyframes stamp-ring {
  from { transform: scale(0.72); opacity: 0.85; }
  to { transform: scale(1.85); opacity: 0; }
}

@keyframes stamp-ring-big {
  from { transform: scale(0.72); opacity: 0.95; }
  to { transform: scale(2.7); opacity: 0; }
}

@keyframes stamp-spark {
  0% {
    transform: translate(-50%, -50%) scale(0.2);
    opacity: 0;
    animation-timing-function: cubic-bezier(0.1, 0.75, 0.3, 1);
  }
  8% {
    transform: translate(-50%, -50%) scale(1);
    opacity: 1;
    animation-timing-function: cubic-bezier(0.1, 0.75, 0.3, 1);
  }
  62% {
    transform: translate(calc(-50% + var(--stamp-x)), calc(-50% + var(--stamp-y))) rotate(var(--stamp-spin));
    opacity: 1;
    animation-timing-function: ease-in;
  }
  100% {
    transform: translate(calc(-50% + var(--stamp-x) * 1.08), calc(-50% + var(--stamp-y) + 18px))
      rotate(var(--stamp-spin)) scale(0.5);
    opacity: 0;
  }
}
</style>
