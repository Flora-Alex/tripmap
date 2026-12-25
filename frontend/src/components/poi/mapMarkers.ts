// 三种地图引擎共用的东西：标记的 DOM、打卡后连线怎么长、管家怎么走过去。
// 标记的样式写在 PoiMap.vue 里（:deep），SketchMap 是它的子组件，同样生效。

import { onBeforeUnmount, ref, shallowRef, watch, type ComputedRef } from 'vue'
import type { MapPoint, StopId } from '@/types/butler'

export interface XY {
  x: number
  y: number
}

export interface Box extends XY {
  w: number
  h: number
}

/** 标记根元素固定 32×32，管家头像固定 34×34，各引擎都按左上角加偏移来放 */
export const PIN_SIZE = 32
export const BUTLER_SIZE = 34
/** 平时站在点的右上方；那儿不合适时再挪，见 seatButler */
export const BUTLER_DX = 10
export const BUTLER_DY = -44
/** “看全部”时四周留的空：上面容得下管家，右边躲开按钮和指北针，下面躲开比例尺、说明和地图商的标志 */
export const FIT_PAD = { top: 46, right: 78, bottom: 42, left: 26 }

export const reducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ============ 图上有什么 ============

export interface Board {
  points: Map<StopId, MapPoint>
  /** 只留图上找得到的点 */
  route: StopId[]
  nextId: StopId | null
}

const isUsable = (point: MapPoint): boolean =>
  Number.isFinite(point.lng) &&
  Number.isFinite(point.lat) &&
  Math.abs(point.lng) <= 180 &&
  Math.abs(point.lat) <= 90 &&
  (point.lng !== 0 || point.lat !== 0)

export const makeBoard = (points: MapPoint[], route: StopId[], nextId: StopId | null): Board => {
  const usable = new Map(points.filter(isUsable).map((point) => [point.id, point] as const))
  return {
    points: usable,
    route: route.filter((id) => usable.has(id)),
    nextId: nextId !== null && usable.has(nextId) ? nextId : null,
  }
}

// 不同行程的编号会重复（都是 d0-0 这种），所以还要比地点
const samePlace = (a: MapPoint, b: MapPoint): boolean =>
  a.name === b.name && a.lng === b.lng && a.lat === b.lat

const isSameBoard = (a: Board, b: Board): boolean =>
  a.points.size === b.points.size &&
  [...b.points.values()].every((point) => {
    const old = a.points.get(point.id)
    return old !== undefined && samePlace(old, point)
  })

/** 连线正在长的那一段单独画，剩下的分成前后两截 */
export const splitRoute = (
  route: StopId[],
  growing: StopId[] | null
): { head: StopId[]; tail: StopId[] } => {
  if (!growing || growing.length < 2) return { head: route, tail: [] }
  const from = route.indexOf(growing[0])
  const to = route.indexOf(growing[growing.length - 1])
  if (from < 0 || to < 0) return { head: route, tail: [] }
  return { head: route.slice(0, from + 1), tail: route.slice(to) }
}

// ============ 动画 ============

/** 用 rAF 从 0 跑到 1（带缓动），返回取消函数 */
export const runProgress = (
  ms: number,
  step: (t: number) => void,
  done?: () => void
): (() => void) => {
  const from = performance.now()
  let frame = 0
  const tick = (now: number) => {
    const raw = Math.min(Math.max((now - from) / ms, 0), 1)
    step(raw < 0.5 ? 4 * raw ** 3 : 1 - (2 - 2 * raw) ** 3 / 2)
    if (raw < 1) frame = requestAnimationFrame(tick)
    else done?.()
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}

/** 折线从头截到长度的 t 倍处 */
export const cutPath = (path: XY[], t: number): XY[] => {
  if (path.length < 2) return path.slice()
  const legs = path.slice(1).map((to, i) => Math.hypot(to.x - path[i].x, to.y - path[i].y))
  let left = legs.reduce((sum, leg) => sum + leg, 0) * t
  const out = [path[0]]
  for (let i = 0; i < legs.length; i += 1) {
    const from = path[i]
    const to = path[i + 1]
    if (left >= legs[i]) {
      out.push(to)
      left -= legs[i]
      continue
    }
    const k = left / legs[i]
    out.push({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k })
    break
  }
  return out
}

/** path 至少要有一个点 */
export const pointAt = (path: XY[], t: number): XY => {
  const cut = cutPath(path, t)
  return cut[cut.length - 1]
}

/** 管家走路时一蹦一蹦的高度（负数是往上） */
export const hopAt = (t: number, stops: number): number =>
  -Math.abs(Math.sin(Math.PI * Math.min((stops - 1) * 3, 9) * t)) * 9

export interface Travel {
  path: StopId[]
  /** 连线跟着一起长；否则只是管家挪个位置 */
  grow: boolean
}

export interface BoardChange {
  /** 还是同一批地点，只是状态或顺序变了 */
  same: boolean
  /** 刚刚打卡的，按连线顺序 */
  fresh: StopId[]
}

const restingStop = (board: Board): StopId | null =>
  board.route.length > 0 ? board.route[board.route.length - 1] : board.nextId

const stillHolds = (travel: Travel, board: Board): boolean => {
  if (!travel.path.every((id) => board.points.has(id))) return false
  if (!travel.grow) return true
  const from = board.route.indexOf(travel.path[0])
  return from >= 0 && travel.path.every((id, i) => board.route[from + i] === id)
}

/** 管家停在哪、什么时候走、走哪条线。画面怎么画由各引擎自己决定 */
export const useTravel = (board: ComputedRef<Board>, onChange: (change: BoardChange) => void) => {
  const butlerAt = ref<StopId | null>(restingStop(board.value))
  const travel = shallowRef<Travel | null>(null)
  const progress = ref(1)
  let cancel: (() => void) | null = null

  const stop = () => {
    cancel?.()
    cancel = null
    travel.value = null
    progress.value = 1
  }

  const go = (path: StopId[], grow: boolean) => {
    stop()
    if (reducedMotion()) return
    travel.value = { path, grow }
    progress.value = 0
    const ms = Math.min(600 + (path.length - 2) * 260, 1600)
    cancel = runProgress(ms, (t) => { progress.value = t }, stop)
  }

  watch(board, (after, before) => {
    const same = isSameBoard(before, after)
    const from = butlerAt.value
    const fresh = after.route.filter((id) => {
      const old = before.points.get(id)
      const now = after.points.get(id)
      return old && now && old.status !== 'visited' && now.status === 'visited' && samePlace(old, now)
    })

    if (fresh.length > 0) {
      const first = after.route.indexOf(fresh[0])
      const last = after.route.indexOf(fresh[fresh.length - 1])
      const path = after.route.slice(Math.max(first - 1, 0), last + 1)
      const rest = path[path.length - 1]
      butlerAt.value = rest
      if (path.length > 1) go(path, true)
      else if (from !== null && from !== rest && after.points.has(from)) go([from, rest], false)
      else stop()
    } else {
      // 刚补过中间某一站时管家就待在那儿，不要被下一次刷新拽回末尾
      const stay = same && from !== null && after.points.get(from)?.status === 'visited'
      const rest = stay ? from : restingStop(after)
      butlerAt.value = rest
      if (same && from !== null && rest !== null && rest !== from) go([from, rest], false)
      else if (travel.value && !(same && stillHolds(travel.value, after))) stop()
    }

    onChange({ same, fresh })
  })

  onBeforeUnmount(stop)

  return { butlerAt, travel, progress }
}

// ============ 管家站哪儿 ============

const BUTLER_HOME: XY = { x: BUTLER_DX + BUTLER_SIZE / 2, y: BUTLER_DY + BUTLER_SIZE / 2 }

/** 头像中心相对落脚点能站的位置：先贴着点的右上、左上、右下、左下，都不行再远一圈 */
const BUTLER_SEATS: XY[] = [
  BUTLER_HOME,
  { x: -BUTLER_HOME.x, y: BUTLER_HOME.y },
  { x: BUTLER_HOME.x, y: -BUTLER_HOME.y },
  { x: -BUTLER_HOME.x, y: -BUTLER_HOME.y },
  { x: 0, y: -44 },
  { x: 44, y: 0 },
  { x: -44, y: 0 },
  { x: 0, y: 44 },
  { x: 40, y: -40 },
  { x: -40, y: -40 },
  { x: 40, y: 40 },
  { x: -40, y: 40 },
]

const around = (centre: XY, size: number): Box => ({
  x: centre.x - size / 2,
  y: centre.y - size / 2,
  w: size,
  h: size,
})

const overlapArea = (a: Box, b: Box): number =>
  Math.max(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), 0) *
  Math.max(Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y), 0)

/**
 * 管家停下来时站在落脚点的哪一边：不压别的点、不压四角的控件、不出画面；
 * 都躲不开就挑压得最少的，但绝不压“下一站”。
 * 几个参数用同一套像素坐标；返回头像要从右上方那个默认位置挪开多少。
 */
export const seatButler = (at: XY, pins: XY[], nextPin: XY | null, blocked: Box[], bounds: Box): XY => {
  let best = BUTLER_SEATS[0]
  let least = Infinity
  for (const seat of BUTLER_SEATS) {
    const centre = { x: at.x + seat.x, y: at.y + seat.y }
    const whole = around(centre, BUTLER_SIZE)
    // 头像和标记都是圆的，按里面那一圈算才不会把只是挨着的也当成压住
    const body = around(centre, BUTLER_SIZE - 6)
    let cost = BUTLER_SIZE ** 2 - overlapArea(bounds, whole)
    pins.forEach((pin) => { cost += overlapArea(around(pin, PIN_SIZE - 6), body) })
    blocked.forEach((box) => { cost += overlapArea(box, whole) })
    // “下一站”连外面那圈光晕也不碰
    if (nextPin && overlapArea(around(nextPin, PIN_SIZE + 8), whole) > 0) cost += 1e6
    // 面积是小数算的，同样不压东西的两处会差出一点零头：差不到一个像素算平手，按上面的先后挑
    if (cost < least - 1) {
      best = seat
      least = cost
    }
  }
  return { x: best.x - BUTLER_HOME.x, y: best.y - BUTLER_HOME.y }
}

// ============ 标记 ============

export interface MarkerState {
  label: string
  name: string
  status: MapPoint['status']
  next: boolean
  selected: boolean
}

export const CHECK_PATH = 'M3.6 8.5l3 3 5.9-6.7'

export const markerClass = (state: MarkerState): string => {
  const names = ['poi-mk', `poi-mk--${state.status}`]
  if (state.next) names.push('is-next')
  if (state.selected) names.push('is-selected')
  return names.join(' ')
}

/** 读屏文案的 key，参数是 label 和 name */
export const markerTextKey = (state: MarkerState): string =>
  `poiMap.marker.${state.next ? 'next' : state.status}`

/** Google 和高德用的标记元素。鼠标和触摸点击由各引擎自己接，这里只管键盘 */
export const createMarkerEl = (onPick: () => void): HTMLElement => {
  const el = document.createElement('div')
  el.setAttribute('role', 'button')
  el.tabIndex = 0
  el.innerHTML =
    '<span class="poi-mk__halo"></span><span class="poi-mk__face"></span><span class="poi-mk__name poi-mk__name--b"></span>'
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    event.stopPropagation()
    onPick()
  })
  return el
}

export const paintMarker = (el: HTMLElement, state: MarkerState, ariaLabel: string) => {
  el.className = markerClass(state)
  el.setAttribute('aria-label', ariaLabel)
  el.setAttribute('aria-pressed', String(state.selected))
  const face = el.querySelector('.poi-mk__face')
  if (face) {
    if (state.status === 'visited') {
      face.innerHTML = `<svg viewBox="0 0 16 16"><path d="${CHECK_PATH}"/></svg>`
    } else {
      face.textContent = state.label
    }
  }
  const name = el.querySelector('.poi-mk__name')
  if (name) name.textContent = state.name
}

/** 盖章时弹一下。动画加在子元素上，不碰引擎定位用的 transform */
export const popMarker = (el: HTMLElement | null | undefined) => {
  if (!el || reducedMotion()) return
  el.querySelector('.poi-mk__face')?.animate(
    [
      { transform: 'scale(0.6)' },
      { transform: 'scale(1.08)', offset: 0.7 },
      { transform: 'scale(1)' },
    ],
    { duration: 220, easing: 'ease-out' }
  )
}
