<template>
  <div ref="rootEl" class="poi-sketch" role="group" :aria-label="t('poiMap.sketchLabel')">
    <!-- 三块水彩底色固定在纸上，不跟着地点移动，免得被当成水面或绿地 -->
    <svg class="poi-sketch__wash poi-sketch__wash--a" viewBox="0 0 200 160" aria-hidden="true">
      <path :d="WASH_PATH" /><path :d="WASH_PATH" transform="translate(26 18) scale(0.72)" />
    </svg>
    <svg class="poi-sketch__wash poi-sketch__wash--b" viewBox="0 0 200 160" aria-hidden="true">
      <path :d="WASH_PATH" /><path :d="WASH_PATH" transform="translate(20 28) scale(0.7)" />
    </svg>
    <svg class="poi-sketch__wash poi-sketch__wash--c" viewBox="0 0 200 160" aria-hidden="true">
      <path :d="WASH_PATH" /><path :d="WASH_PATH" transform="translate(34 24) scale(0.66)" />
    </svg>

    <div
      ref="stageEl"
      :class="['poi-sketch__stage', { 'is-dragging': dragging }]"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @wheel.prevent="onWheel"
      @dblclick="onDouble"
    >
      <template v-if="ready">
        <svg class="poi-sketch__ink" :width="size.w" :height="size.h" aria-hidden="true">
          <defs>
            <pattern
              :id="`${uid}-grid`"
              width="120"
              height="120"
              patternUnits="userSpaceOnUse"
              :patternTransform="`translate(${offset.x % 120} ${offset.y % 120})`"
            >
              <path class="poi-sketch__grid" d="M24 0V120M48 0V120M72 0V120M96 0V120M0 24H120M0 48H120M0 72H120M0 96H120" />
              <path class="poi-sketch__grid poi-sketch__grid--bold" d="M0 0V120M0 0H120" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" :fill="`url(#${uid}-grid)`" />

          <g :transform="`translate(${offset.x} ${offset.y})`">
            <!-- 挤在一起的标记会互相推开，用细线指回真正的位置 -->
            <g v-for="lead in leaders" :key="lead.id" class="poi-sketch__lead">
              <path :d="lead.d" /><circle :cx="lead.x" :cy="lead.y" r="2.4" />
            </g>

            <template v-for="(line, index) in lines" :key="index">
              <path class="poi-sketch__route-edge" :d="line" />
              <path class="poi-sketch__route" :d="line" />
            </template>
            <template v-if="growingLine">
              <path
                class="poi-sketch__route-edge"
                :d="growingLine"
                pathLength="1"
                stroke-dasharray="1 1"
                :stroke-dashoffset="1 - progress"
              />
              <path
                class="poi-sketch__route"
                :d="growingLine"
                pathLength="1"
                stroke-dasharray="1 1"
                :stroke-dashoffset="1 - progress"
              />
            </template>
            <path
              v-for="(arrow, index) in arrows"
              :key="`arrow-${index}`"
              class="poi-sketch__arrow"
              d="M-3.4 -4.6L2.6 0L-3.4 4.6"
              :transform="arrow"
            />
            <path v-if="stem" class="poi-sketch__stem" :d="stem" />
          </g>
        </svg>

        <div class="poi-sketch__layer" :style="{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }">
          <button
            v-for="stop in stops"
            :key="stop.id"
            type="button"
            :class="stop.cls"
            :style="stop.style"
            :data-stop="stop.id"
            :aria-label="stop.aria"
            :aria-pressed="stop.selected"
            @click="pick(stop.id)"
            @focus="($event.target as HTMLElement).matches(':focus-visible') && reveal(stop.id)"
          >
            <span class="poi-mk__halo" aria-hidden="true"></span>
            <span class="poi-mk__face" aria-hidden="true">
              <svg v-if="stop.status === 'visited'" viewBox="0 0 16 16"><path :d="CHECK_PATH" /></svg>
              <template v-else>{{ stop.label }}</template>
            </span>
            <span
              :class="['poi-mk__name', `poi-mk__name--${stop.side}`, { 'is-shown': stop.shown }]"
              :style="stop.nameStyle"
              aria-hidden="true"
            >{{ stop.name }}</span>
          </button>

          <div v-if="butlerStyle" class="poi-map-butler" :style="butlerStyle" aria-hidden="true">
            <span
              class="poi-map-butler__hop"
              :style="{ transform: `translateY(${hop}px)`, translate: `${butlerShift.x}px ${butlerShift.y}px` }"
              v-html="avatar"
            ></span>
          </div>
        </div>
      </template>
    </div>

    <svg class="poi-sketch__compass" viewBox="0 0 48 52" role="img" :aria-label="t('poiMap.compass')">
      <text x="24" y="10">{{ t('poiMap.north') }}</text>
      <circle cx="24" cy="31" r="16.5" />
      <path class="poi-sketch__compass-ticks" d="M40.5 31h-3M7.5 31h3M24 47.5v-3M24 14.5v2" />
      <path class="poi-sketch__compass-north" d="M24 18.5L28 31H20Z" />
      <path class="poi-sketch__compass-south" d="M24 43.5L28 31H20Z" />
    </svg>

    <div class="poi-map-ctl">
      <button type="button" :aria-label="t('poiMap.zoomIn')" :disabled="scale >= limits.max * 0.999" @click="zoomBy(1.6)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
      </button>
      <button type="button" :aria-label="t('poiMap.zoomOut')" :disabled="scale <= limits.min * 1.001" @click="zoomBy(1 / 1.6)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
      </button>
      <button type="button" :aria-label="t('poiMap.showAll')" @click="fit(true)">{{ t('poiMap.all') }}</button>
    </div>

    <div class="poi-sketch__foot">
      <div class="poi-sketch__scale" role="img" :aria-label="t('poiMap.scale', { distance: ruler.text })">
        {{ t('poiMap.scaleText', { distance: ruler.text }) }}
        <span :style="{ width: `${ruler.px}px` }"></span>
      </div>
      <details class="poi-map-note">
        <summary>{{ t('poiMap.sketch') }}</summary>
        <div>
          {{ t('poiMap.sketchNote') }}
          <template v-if="board.route.length > 1"><br />{{ t('poiMap.routeNote') }}</template>
        </div>
      </details>
    </div>
  </div>
</template>

<script setup lang="ts">
// 没有地图 key 时用的手绘示意图：按经纬度摆位置，不画任何道路和水面。
// 标记（.poi-mk）、管家（.poi-map-butler）、缩放按钮（.poi-map-ctl）、说明（.poi-map-note）的样式在 PoiMap.vue 里。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { butlerSvg } from '@/butler/avatar'
import type { ButlerMood, ButlerShape, MapPoint, StopId } from '@/types/butler'
import {
  BUTLER_DX,
  BUTLER_DY,
  BUTLER_SIZE,
  CHECK_PATH,
  FIT_PAD,
  PIN_SIZE,
  hopAt,
  makeBoard,
  markerClass,
  markerTextKey,
  pointAt,
  popMarker,
  reducedMotion,
  runProgress,
  seatButler,
  splitRoute,
  useTravel,
  type Box,
  type MarkerState,
  type XY,
} from './mapMarkers'

const props = defineProps<{
  points: MapPoint[]
  route: StopId[]
  selectedId: StopId | null
  nextId: StopId | null
  butler: { shape: ButlerShape; color: string }
  mood: ButlerMood
}>()

const emit = defineEmits<{ select: [id: StopId] }>()

const { t } = useI18n()

const WASH_PATH = 'M42 22C74 2 128 8 158 34C190 62 186 108 152 132C116 156 62 152 32 122C4 94 10 42 42 22Z'
/** 只有一个点或全部重合时，按这么宽的范围来看 */
const MIN_SPAN_M = 400
/** 两个标记的圆心至少隔这么远 */
const PIN_GAP = 31
const LABEL_HEIGHT = 20
const LABEL_MAX_WIDTH = 140
const SIDES = ['r', 'l', 'b', 't'] as const

const uid = useId()
const rootEl = ref<HTMLElement | null>(null)
const stageEl = ref<HTMLElement | null>(null)

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

// ============ 投影 ============

const board = computed(() => makeBoard(props.points, props.route, props.nextId))

const size = shallowRef({ w: 0, h: 0 })
const ready = computed(() => size.value.w > 0 && size.value.h > 0)

/** 以所有点的正中间为原点，单位是米；经度按纬度修正 */
const world = computed(() => {
  const out = new Map<StopId, XY>()
  // 按编号排好，当天换顺序时位置才不会跟着抖
  const list = [...board.value.points.values()].sort((a, b) => (a.id < b.id ? -1 : 1))
  if (list.length === 0) return out

  const base = list[0].lng
  const lngs = list.map(({ lng }) => {
    if (lng - base > 180) return lng - 360
    if (lng - base < -180) return lng + 360
    return lng
  })
  const lats = list.map(({ lat }) => lat)
  const lng0 = (Math.min(...lngs) + Math.max(...lngs)) / 2
  const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2
  const perLng = 111320 * Math.max(Math.cos((lat0 * Math.PI) / 180), 0.01)
  list.forEach((point, i) => {
    out.set(point.id, { x: (lngs[i] - lng0) * perLng, y: (lat0 - lats[i]) * 110574 })
  })
  return out
})

const half = computed(() => {
  let x = MIN_SPAN_M / 2
  let y = MIN_SPAN_M / 2
  world.value.forEach((point) => {
    x = Math.max(x, Math.abs(point.x))
    y = Math.max(y, Math.abs(point.y))
  })
  return { x, y }
})

// ============ 视野 ============

interface View extends XY {
  /** 每米多少像素 */
  s: number
}

/** 去掉四周留的空，剩下能放标记的地方 */
const frame = computed(() => ({
  w: Math.max(size.value.w - FIT_PAD.left - FIT_PAD.right, 40),
  h: Math.max(size.value.h - FIT_PAD.top - FIT_PAD.bottom, 40),
}))

const fitView = computed<View>(() => {
  const { w, h } = frame.value
  return {
    s: Math.min(w / (half.value.x * 2), h / (half.value.y * 2)),
    x: FIT_PAD.left + w / 2,
    y: FIT_PAD.top + h / 2,
  }
})

const limits = computed(() => ({
  min: fitView.value.s * 0.6,
  max: Math.max(fitView.value.s * 3, 2),
}))

const scale = ref(1)
const offset = shallowRef<XY>({ x: 0, y: 0 })
/** 停下来以后的位置。标签只按它重排，拖动途中不闪 */
const settled = shallowRef<XY>({ x: 0, y: 0 })

let isFitted = true
let aim: View | null = null
let cancelFly: (() => void) | null = null

const stopFly = () => {
  cancelFly?.()
  cancelFly = null
  aim = null
}

const place = (view: View, isDone = true) => {
  scale.value = view.s
  offset.value = { x: view.x, y: view.y }
  if (isDone) settled.value = offset.value
}

const flyTo = (to: View) => {
  stopFly()
  if (reducedMotion()) {
    place(to)
    return
  }
  const from: View = { s: scale.value, x: offset.value.x, y: offset.value.y }
  aim = to
  cancelFly = runProgress(
    280,
    (k) => place({
      s: from.s + (to.s - from.s) * k,
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k,
    }, to.s !== from.s),
    () => {
      stopFly()
      place(to)
    }
  )
}

const fit = (smooth: boolean) => {
  isFitted = true
  if (smooth) {
    flyTo(fitView.value)
    return
  }
  stopFly()
  place(fitView.value)
}

/** 不让人把图拖到完全看不见 */
const keepNear = (view: View): View => {
  const { w, h } = size.value
  const rx = half.value.x * view.s
  const ry = half.value.y * view.s
  return { s: view.s, x: clamp(view.x, 48 - rx, w - 48 + rx), y: clamp(view.y, 48 - ry, h - 48 + ry) }
}

/** from 位置的内容缩放后落在 to 位置 */
const zoomed = (view: View, factor: number, from: XY, to: XY): View => {
  const s = clamp(view.s * factor, limits.value.min, limits.value.max)
  const k = s / view.s
  return keepNear({ s, x: to.x - (from.x - view.x) * k, y: to.y - (from.y - view.y) * k })
}

const currentView = (): View => ({ s: scale.value, x: offset.value.x, y: offset.value.y })

/** 按钮和双击：连点时从上一次的目标接着算 */
const zoomBy = (factor: number, at?: XY) => {
  const center = at ?? { x: size.value.w / 2, y: size.value.h / 2 }
  isFitted = false
  flyTo(zoomed(aim ?? currentView(), factor, center, center))
}

/** 看得见就不动，在视野外或压在按钮底下才平移过去 */
const reveal = (id: StopId) => {
  const spot = spots.value.get(id)
  if (!spot || !ready.value) return
  const view = aim ?? currentView()
  // 正飞往别处时，spots 还是当前缩放下的位置，换算到目标缩放
  const point = world.value.get(id)
  const at = point && aim ? { x: point.x * view.s, y: point.y * view.s } : spot
  const { w, h } = size.value
  const { top, right, bottom, left } = FIT_PAD
  const slack = left - PIN_SIZE / 2
  const sx = at.x + view.x
  const sy = at.y + view.y
  if (sx >= left - slack && sx <= w - right + slack && sy >= top - slack && sy <= h - bottom + slack) return
  isFitted = false
  flyTo({ s: view.s, x: w / 2 - at.x, y: h / 2 - at.y })
}

// ============ 标记位置：挤在一起时互相推开 ============

interface Spot extends XY {
  trueX: number
  trueY: number
}

/** 推开时不出 ±maxX、±maxY，免得被推到按钮底下 */
const spread = (points: XY[], maxX: number, maxY: number): XY[] => {
  const out = points.map(({ x, y }) => ({ x, y }))
  for (let round = 0; round < 24; round += 1) {
    let moved = false
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        let dx = out[j].x - out[i].x
        let dy = out[j].y - out[i].y
        let gap = Math.hypot(dx, dy)
        if (gap >= PIN_GAP - 0.1) continue
        if (gap < 0.01) {
          // 完全重合，给每一对一个固定的方向
          const angle = i * 2.4 + j * 1.1
          dx = Math.cos(angle)
          dy = Math.sin(angle)
          gap = 1
        }
        const push = (PIN_GAP - Math.min(gap, PIN_GAP)) / 2 / gap
        out[i].x -= dx * push
        out[i].y -= dy * push
        out[j].x += dx * push
        out[j].y += dy * push
        moved = true
      }
    }
    if (!moved) break
    out.forEach((point) => {
      point.x = clamp(point.x, -maxX, maxX)
      point.y = clamp(point.y, -maxY, maxY)
    })
  }
  return out
}

/** 只跟缩放有关，拖动时不用重算 */
const spots = computed(() => {
  const ids = [...world.value.keys()]
  const raw = [...world.value.values()].map((point) => ({ x: point.x * scale.value, y: point.y * scale.value }))
  // 放大以后，能推的范围跟着变大
  const k = Math.max(scale.value / fitView.value.s, 1) / 2
  const placed = spread(raw, frame.value.w * k, frame.value.h * k)
  return new Map<StopId, Spot>(
    ids.map((id, i) => [id, { x: placed[i].x, y: placed[i].y, trueX: raw[i].x, trueY: raw[i].y }] as const)
  )
})

const leaders = computed(() =>
  [...spots.value]
    .filter(([, spot]) => Math.hypot(spot.x - spot.trueX, spot.y - spot.trueY) > 6)
    .map(([id, spot]) => ({
      id,
      x: spot.trueX,
      y: spot.trueY,
      d: `M${spot.trueX} ${spot.trueY}L${spot.x} ${spot.y}`,
    }))
)

// ============ 连线和管家 ============

const { butlerAt, travel, progress } = useTravel(board, ({ same, fresh }) => {
  if (!same) fit(false)
  if (fresh.length === 0) return
  reveal(fresh[fresh.length - 1])
  void nextTick(() => {
    fresh.forEach((id) => popMarker(rootEl.value?.querySelector<HTMLElement>(`[data-stop="${id}"]`)))
  })
})

const spotsOf = (ids: StopId[]): XY[] => {
  const out: XY[] = []
  ids.forEach((id) => {
    const spot = spots.value.get(id)
    if (spot) out.push(spot)
  })
  return out
}

/** 每一段微微拱起来，像手画的，也免得来回两趟叠在一起 */
const bendPoint = (a: XY, b: XY): XY => {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length < 0.01) return { x: a.x, y: a.y }
  const lift = Math.min(length * 0.16, 34) / length
  return { x: (a.x + b.x) / 2 + (b.y - a.y) * lift, y: (a.y + b.y) / 2 - (b.x - a.x) * lift }
}

const curveOf = (ids: StopId[]): string => {
  const line = spotsOf(ids)
  if (line.length < 2) return ''
  return line.slice(1).reduce((d, to, i) => {
    const c = bendPoint(line[i], to)
    return `${d}Q${c.x} ${c.y} ${to.x} ${to.y}`
  }, `M${line[0].x} ${line[0].y}`)
}

const onCurve = (a: XY, c: XY, b: XY, k: number): XY => ({
  x: (1 - k) ** 2 * a.x + 2 * k * (1 - k) * c.x + k ** 2 * b.x,
  y: (1 - k) ** 2 * a.y + 2 * k * (1 - k) * c.y + k ** 2 * b.y,
})

const routeParts = computed(() => {
  const { head, tail } = splitRoute(board.value.route, travel.value?.grow ? travel.value.path : null)
  return [head, tail]
})

const lines = computed(() => routeParts.value.map(curveOf).filter((d) => d !== ''))

const growingLine = computed(() => (travel.value?.grow ? curveOf(travel.value.path) : ''))

/** 每段中间一个小箭头，说明先后；太短的不画 */
const arrows = computed(() => {
  const out: string[] = []
  routeParts.value.forEach((ids) => {
    const line = spotsOf(ids)
    line.slice(1).forEach((to, i) => {
      const from = line[i]
      if (Math.hypot(to.x - from.x, to.y - from.y) < 64) return
      const mid = onCurve(from, bendPoint(from, to), to, 0.5)
      const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
      out.push(`translate(${mid.x} ${mid.y}) rotate(${angle})`)
    })
  })
  return out
})

/** 管家要走的线，切成小段，和 SVG 曲线重合 */
const walkway = computed<XY[]>(() => {
  const now = travel.value
  if (!now) return []
  const line = spotsOf(now.path)
  if (!now.grow || line.length < 2) return line
  const out: XY[] = [line[0]]
  line.slice(1).forEach((to, i) => {
    const c = bendPoint(line[i], to)
    for (let step = 1; step <= 14; step += 1) out.push(onCurve(line[i], c, to, step / 14))
  })
  return out
})

const butlerStyle = computed(() => {
  const resting = butlerAt.value !== null ? spots.value.get(butlerAt.value) : undefined
  const at = walkway.value.length > 1 ? pointAt(walkway.value, progress.value) : resting
  if (!at) return ''
  return `position:absolute;left:0;top:0;z-index:50;transform:translate(${at.x + BUTLER_DX}px,${at.y + BUTLER_DY}px)`
})

const hop = computed(() => (travel.value ? hopAt(progress.value, travel.value.path.length) : 0))

const avatar = computed(() => butlerSvg(props.butler, props.mood, BUTLER_SIZE))

// ============ 名字标签：放得下才放 ============

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h

/** 估算宽度就够了，省得等字体加载 */
const labelWidth = (name: string): number => {
  let width = 16
  for (const char of name) width += char.charCodeAt(0) > 0x2e80 ? 12.5 : 7
  return Math.min(width, LABEL_MAX_WIDTH)
}

interface Place {
  side: (typeof SIDES)[number]
  /** 上下两边：离标记再远多少像素 */
  far: number
  /** 上下两边：左右错开自身宽度的几倍 */
  slide: number
}

const BESIDE: Place[] = SIDES.map((side) => ({ side, far: 0, slide: 0 }))
/** 选中的名字一定要露出来，四边都挤就再试这些 */
const AWAY: Place[] = [0, 14, 28, 42, 56, 70].flatMap((far) =>
  (['b', 't'] as const).flatMap((side) => [0, 0.4, -0.4].map((slide) => ({ side, far, slide })))
)

const labelBox = (spot: XY, width: number, { side, far, slide }: Place): Box => {
  const box = { w: width, h: LABEL_HEIGHT }
  if (side === 'r') return { ...box, x: spot.x + 20, y: spot.y - LABEL_HEIGHT / 2 }
  if (side === 'l') return { ...box, x: spot.x - 20 - width, y: spot.y - LABEL_HEIGHT / 2 }
  const x = spot.x + width * (slide - 0.5)
  return { ...box, x, y: side === 'b' ? spot.y + 18 + far : spot.y - 18 - far - LABEL_HEIGHT }
}

/** 指北针、缩放按钮、比例尺占着的地方 */
const controls = computed<Box[]>(() => {
  const { w, h } = size.value
  const { x: ox, y: oy } = settled.value
  return [
    { x: w - 58 - ox, y: -oy, w: 58, h: 64 },
    { x: w - 58 - ox, y: h - 132 - oy, w: 58, h: 132 },
    { x: -ox, y: h - 28 - oy, w: 200, h: 28 },
  ]
})
const hitsControl = (box: Box): boolean => controls.value.some((item) => overlaps(item, box))

const butlerBox = (spot: XY, shift: XY): Box => ({
  x: spot.x + BUTLER_DX + shift.x,
  y: spot.y + BUTLER_DY + shift.y,
  w: BUTLER_SIZE,
  h: BUTLER_SIZE,
})

/** 管家停下来时站在点的哪一边，躲开别的点、指北针和按钮 */
const butlerShift = computed<XY>(() => {
  const here = butlerAt.value
  const spot = here !== null ? spots.value.get(here) : undefined
  if (!spot) return { x: 0, y: 0 }
  const { nextId } = board.value
  const others = [...spots.value].filter(([id]) => id !== here).map(([, other]) => other)
  const next = nextId !== null && nextId !== here ? spots.value.get(nextId) : undefined
  const { w, h } = size.value
  const { x: ox, y: oy } = settled.value
  return seatButler(spot, others, next ?? null, controls.value, { x: -ox, y: -oy, w, h })
})

const labels = computed(() => {
  const out = new Map<StopId, Place & { shown: boolean }>()
  const { w, h } = size.value
  const { x: ox, y: oy } = settled.value
  const screen: Box = { x: -ox, y: -oy, w, h }
  const taken: Box[] = [...spots.value.values()].map((spot) => ({ x: spot.x - 15, y: spot.y - 15, w: 30, h: 30 }))
  const resting = butlerAt.value !== null ? spots.value.get(butlerAt.value) : undefined
  if (resting) taken.push(butlerBox(resting, butlerShift.value))

  const rank = (id: StopId): number => {
    if (id === props.selectedId) return 0
    if (id === board.value.nextId) return 1
    if (id === butlerAt.value) return 2
    return board.value.points.get(id)?.status === 'skipped' ? 4 : 3
  }
  const ids = [...spots.value.keys()].sort((a, b) => rank(a) - rank(b))

  ids.forEach((id) => {
    const spot = spots.value.get(id)
    const point = board.value.points.get(id)
    if (!spot || !point) return
    const width = labelWidth(point.name)
    const onScreen = overlaps(screen, { x: spot.x, y: spot.y, w: 1, h: 1 })
    const isSelected = id === props.selectedId
    const usable = (isSelected ? [...BESIDE, ...AWAY] : BESIDE).filter((place) => {
      const box = labelBox(spot, width, place)
      return !onScreen || (contains(screen, box) && !hitsControl(box))
    })
    const free = usable.find((place) => {
      const box = labelBox(spot, width, place)
      return !taken.some((item) => overlaps(item, box))
    })
    const place = free ?? usable[0] ?? BESIDE[2]
    const shown = free !== undefined
    // 选中的名字一定会显示，也要占位
    if (shown || isSelected) taken.push(labelBox(spot, width, place))
    out.set(id, { ...place, shown })
  })
  return out
})

/** 选中的名字挪远了，用一根线连回标记 */
const stem = computed(() => {
  if (props.selectedId === null) return ''
  const spot = spots.value.get(props.selectedId)
  const label = labels.value.get(props.selectedId)
  if (!spot || !label?.far) return ''
  return `M${spot.x} ${spot.y}v${label.side === 'b' ? 18 + label.far : -18 - label.far}`
})

// ============ 标记 ============

const stops = computed(() => {
  let order = 0
  const out = []
  for (const [id, point] of board.value.points) {
    const spot = spots.value.get(id)
    if (!spot) continue
    order += 1
    const state: MarkerState = {
      label: point.label,
      name: point.name,
      status: point.status,
      next: id === board.value.nextId,
      selected: id === props.selectedId,
    }
    const label = labels.value.get(id)
    const z = state.selected ? 45 : state.next ? 44 : Math.min(order, 40)
    out.push({
      ...state,
      id,
      cls: markerClass(state),
      style: `position:absolute;left:0;top:0;z-index:${z};transform:translate(${spot.x - PIN_SIZE / 2}px,${spot.y - PIN_SIZE / 2}px)`,
      aria: t(markerTextKey(state), { label: point.label, name: point.name }),
      side: label?.side ?? 'b',
      nameStyle: label ? `--far:${label.far}px;--slide:${label.slide * 100}%` : '',
      shown: label?.shown ?? false,
    })
  }
  return out
})

// ============ 比例尺：1、2、5 开头的整数 ============

const ruler = computed(() => {
  const most = 96 / scale.value
  const power = 10 ** Math.floor(Math.log10(most))
  const step = [5, 2, 1].find((n) => n * power <= most) ?? 1
  const metres = Math.max(step * power, 1)
  return {
    px: Math.round(metres * scale.value),
    text: metres >= 1000 ? `${Math.round(metres / 1000)} km` : `${Math.round(metres)} m`,
  }
})

// ============ 手势 ============

const dragging = ref(false)
const pointers = new Map<number, XY>()
let suppressClick = false

const localPoint = (event: MouseEvent): XY => {
  const rect = stageEl.value?.getBoundingClientRect()
  return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) }
}

const onDown = (event: PointerEvent) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (pointers.size >= 2) return
  stopFly()
  settled.value = offset.value
  pointers.set(event.pointerId, localPoint(event))
}

const release = (pointerId: number) => {
  if (!pointers.delete(pointerId) || pointers.size > 0) return
  settled.value = offset.value
  if (!dragging.value) return
  dragging.value = false
  // 拖完松手时浏览器可能还会补一个 click，别当成选中
  suppressClick = true
  window.setTimeout(() => { suppressClick = false }, 0)
}

const onUp = (event: PointerEvent) => release(event.pointerId)

const onMove = (event: PointerEvent) => {
  const before = pointers.get(event.pointerId)
  if (!before) return
  if (event.pointerType === 'mouse' && event.buttons === 0) {
    release(event.pointerId)
    return
  }
  const now = localPoint(event)
  if (!dragging.value) {
    if (pointers.size === 1 && Math.hypot(now.x - before.x, now.y - before.y) < 5) return
    dragging.value = true
  }
  const stage = stageEl.value
  if (stage && !stage.hasPointerCapture(event.pointerId)) stage.setPointerCapture(event.pointerId)
  stopFly()
  isFitted = false

  const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1]
  pointers.set(event.pointerId, now)
  if (!other) {
    const view = currentView()
    place(keepNear({ s: view.s, x: view.x + now.x - before.x, y: view.y + now.y - before.y }), false)
    return
  }
  const apartBefore = Math.max(Math.hypot(before.x - other.x, before.y - other.y), 1)
  const apartNow = Math.max(Math.hypot(now.x - other.x, now.y - other.y), 1)
  const midBefore = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 }
  const midNow = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
  place(zoomed(currentView(), apartNow / apartBefore, midBefore, midNow))
}

/** 没按 ⌘/Ctrl 的滚轮在 PoiMap 里就拦下了，到不了这里 */
const onWheel = (event: WheelEvent) => {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1
  const delta = clamp(event.deltaY * unit, -120, 120)
  if (delta === 0) return
  const at = localPoint(event)
  stopFly()
  isFitted = false
  // 触控板双指捏合会带 ctrlKey，数值小得多；封顶是为了按住 Ctrl 滚鼠标滚轮时一格不会放太多
  const power = event.ctrlKey ? clamp(delta * 0.01, -0.3, 0.3) : delta * 0.0016
  place(zoomed(currentView(), Math.exp(-power), at, at))
}

const onDouble = (event: MouseEvent) => {
  if (event.target instanceof Element && event.target.closest('[data-stop]')) return
  zoomBy(1.6, localPoint(event))
}

const pick = (id: StopId) => {
  if (!suppressClick) emit('select', id)
}

// ============ 生命周期 ============

watch(() => props.selectedId, (id) => {
  if (id !== null) reveal(id)
})

let observer: ResizeObserver | null = null

onMounted(() => {
  if (!rootEl.value) return
  observer = new ResizeObserver((entries) => {
    const rect = entries[entries.length - 1].contentRect
    const w = Math.round(rect.width)
    const h = Math.round(rect.height)
    const old = size.value
    if (w === 0 || h === 0 || (w === old.w && h === old.h)) return
    size.value = { w, h }
    if (isFitted || old.w === 0) {
      fit(false)
      return
    }
    stopFly()
    const view = currentView()
    place(keepNear({ s: view.s, x: view.x + (w - old.w) / 2, y: view.y + (h - old.h) / 2 }))
  })
  observer.observe(rootEl.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  stopFly()
  pointers.clear()
})
</script>

<style scoped>
.poi-sketch {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  overflow: clip;
  color: #3b4654;
  background-color: #fdf8ec;
  /* 纸的颗粒 */
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .38 0 0 0 0 .22 0 0 0 .5 -.18'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
}

.poi-sketch::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-shadow: inset 0 0 46px rgba(166, 122, 66, 0.14);
}

.poi-sketch__wash {
  position: absolute;
  overflow: visible;
  pointer-events: none;
}

.poi-sketch__wash path {
  fill: currentColor;
  fill-opacity: 0.13;
  stroke: currentColor;
  stroke-opacity: 0.12;
  stroke-width: 2.5;
}

.poi-sketch__wash--a {
  top: -46px;
  left: -54px;
  width: 230px;
  color: #f0935f;
}

.poi-sketch__wash--b {
  right: -70px;
  bottom: -40px;
  width: 270px;
  color: #eab94e;
  transform: rotate(150deg);
}

.poi-sketch__wash--c {
  top: 34%;
  left: 52%;
  width: 150px;
  color: #cf93ba;
  opacity: 0.7;
  transform: rotate(64deg);
}

.poi-sketch__stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  overflow: clip;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.poi-sketch__stage.is-dragging {
  cursor: grabbing;
}

.poi-sketch__ink {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
}

.poi-sketch__grid {
  fill: none;
  stroke: #7fa9cf;
  stroke-opacity: 0.17;
  stroke-width: 1;
}

.poi-sketch__grid--bold {
  stroke-opacity: 0.34;
}

.poi-sketch__lead path {
  fill: none;
  stroke: #9a8b74;
  stroke-width: 1;
  stroke-dasharray: 2 3;
}

.poi-sketch__lead circle {
  fill: #9a8b74;
}

.poi-sketch__route-edge,
.poi-sketch__route {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.poi-sketch__route-edge {
  stroke: #fffdf7;
  stroke-width: 8;
}

.poi-sketch__route {
  stroke: var(--trip-orange, #e86820);
  stroke-width: 3.6;
}

.poi-sketch__arrow {
  fill: none;
  stroke: var(--trip-orange-dark, #d05514);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.poi-sketch__stem {
  stroke: var(--trip-ink, #122033);
  stroke-width: 1.5;
}

.poi-sketch__layer {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  will-change: transform;
}

.poi-sketch__compass {
  position: absolute;
  top: 8px;
  right: 10px;
  z-index: 2;
  width: 44px;
  height: 48px;
  pointer-events: none;
}

.poi-sketch__compass text {
  fill: #6d5b43;
  font-size: 10px;
  font-weight: 700;
  text-anchor: middle;
}

.poi-sketch__compass circle {
  fill: rgba(255, 253, 247, 0.85);
  stroke: #a8967b;
  stroke-width: 1.2;
}

.poi-sketch__compass-ticks {
  fill: none;
  stroke: #a8967b;
  stroke-width: 1.2;
}

.poi-sketch__compass-north {
  fill: var(--trip-orange, #e86820);
}

.poi-sketch__compass-south {
  fill: #cbbda5;
}

.poi-sketch__foot {
  position: absolute;
  bottom: 4px;
  left: 6px;
  z-index: 2;
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 0 6px 2px;
  background: rgba(253, 248, 236, 0.86);
  border-radius: 6px;
  pointer-events: none;
}

.poi-sketch__foot details div {
  bottom: calc(100% + 6px);
}

/* 字在上，尺在下 */
.poi-sketch__scale {
  color: #6d5b43;
  font-size: 11px;
  font-weight: 600;
  line-height: 13px;
  white-space: nowrap;
}

.poi-sketch__scale span {
  display: block;
  box-sizing: border-box;
  height: 5px;
  border: 1.5px solid #8a7758;
  border-top: 0;
}

@media (max-width: 860px) {
  .poi-sketch__compass {
    top: 4px;
    right: 8px;
    width: 32px;
    height: 35px;
  }
}
</style>
