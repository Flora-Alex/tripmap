<template>
  <div ref="rootEl" class="poi-map" @wheel.capture.passive="onWheel">
    <!-- 真地图的容器一直在，SDK 才量得到尺寸；每次尝试在里面新建一个 div -->
    <div ref="hostEl" class="poi-map__host" @pointerdown.capture="markTouched"></div>

    <template v-if="hasPoints">
      <SketchMap
        v-if="engine === 'sketch'"
        class="poi-map__sketch"
        :points="points"
        :route="route"
        :selected-id="selectedId"
        :next-id="nextId"
        :butler="butler"
        :mood="mood"
        @select="emit('select', $event)"
      />
      <div v-else-if="engine === 'pending'" class="poi-map__cover" role="status">
        <p class="poi-map__waiting">{{ t('poiMap.loading') }}</p>
      </div>
      <template v-else>
        <details v-if="board.route.length > 1" class="poi-map-note poi-map__note">
          <summary>{{ t('poiMap.lineNote') }}</summary>
          <div>{{ t('poiMap.routeNote') }}</div>
        </details>
        <div class="poi-map-ctl">
          <button type="button" :aria-label="t('poiMap.zoomIn')" @click="zoomBy(1)">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
          </button>
          <button type="button" :aria-label="t('poiMap.zoomOut')" @click="zoomBy(-1)">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
          </button>
          <button type="button" :aria-label="t('poiMap.showAll')" @click="fit">{{ t('poiMap.all') }}</button>
        </div>
      </template>
    </template>

    <div v-else class="poi-map__cover">
      <p>{{ t('poiMap.empty') }}</p>
    </div>

    <div v-if="isHinting" class="poi-map__hint" aria-hidden="true">{{ t('poiMap.wheelHint') }}</div>
  </div>
</template>

<script lang="ts">
// 被 Google 拒绝过的 key。脚本只加载一次，拒绝通知也只来一次，所以要跨组件实例记住
let refusedGoogleKey = ''
/** 滚轮怎么缩放，打开网站后只提示一次 */
let hasHintedWheel = false
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AMapLoader from '@amap/amap-jsapi-loader'
import { DEFAULT_ID as GOOGLE_SCRIPT_ID, Loader as GoogleMapsLoader } from '@googlemaps/js-api-loader'
import { butlerSvg } from '@/butler/avatar'
import {
  RUNTIME_SETTINGS_UPDATED_EVENT,
  getBackendRuntimeSettings,
  getRuntimeGoogleMapsApiKey,
  getRuntimeMapJsKey,
} from '@/services/api'
import type { ButlerMood, ButlerShape, MapPoint, StopId } from '@/types/butler'
import SketchMap from './SketchMap.vue'
import {
  BUTLER_DX,
  BUTLER_DY,
  BUTLER_SIZE,
  FIT_PAD,
  PIN_SIZE,
  createMarkerEl,
  cutPath,
  hopAt,
  makeBoard,
  markerTextKey,
  paintMarker,
  pointAt,
  popMarker,
  reducedMotion,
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

const { t, locale } = useI18n()

// ============ 两种真地图包成同一个样子。坐标统一用 x = 经度、y = 纬度 ============

interface PinOptions {
  /** 元素左上角相对坐标点的偏移 */
  dx: number
  dy: number
  z: number
  onPick?: () => void
}

interface Pin {
  move(at: XY): void
  raise(z: number): void
  remove(): void
}

interface Line {
  /** 少于两个点就是不画 */
  set(path: XY[]): void
  remove(): void
}

interface LiveMap {
  /** 真的能看了 */
  ready: Promise<void>
  putPin(el: HTMLElement, at: XY, options: PinOptions): Pin
  putLine(): Line
  fit(points: XY[]): void
  /** 在视野外才平移过去 */
  reveal(at: XY): void
  zoomBy(delta: number): void
  /** 拖动、缩放停下来以后 */
  onStill(run: () => void): void
  resize(): void
  destroy(): void
}

const LINE_COLOR = '#e86820'
const MAX_FIT_ZOOM = 16

const localeTag = computed(() => {
  const current = String(locale.value || 'en').toLowerCase()
  if (current.startsWith('zh')) return 'zh-CN'
  if (current.startsWith('ja')) return 'ja-JP'
  return 'en-US'
})

const loadGoogleLibrary = async (apiKey: string): Promise<google.maps.MapsLibrary> => {
  try {
    // 参数必须和 Result.vue 完全一致，否则单例 Loader 会抛错
    const loader = new GoogleMapsLoader({ apiKey, version: 'weekly', language: localeTag.value })
    return await loader.importLibrary('maps')
  } catch (error) {
    // 中途切过界面语言也会走到这里。脚本还是同一个 key 的话直接接着用
    const script = document.getElementById(GOOGLE_SCRIPT_ID)
    const isSameKey =
      script instanceof HTMLScriptElement && new URL(script.src).searchParams.get('key') === apiKey
    if (!isSameKey) throw error
    return google.maps.importLibrary('maps')
  }
}

const openGoogle = async (apiKey: string, box: HTMLElement, isDropped: () => boolean): Promise<LiveMap> => {
  const library = await loadGoogleLibrary(apiKey)
  if (isDropped()) throw new Error('这次加载已经作废')

  const toLatLng = ({ x, y }: XY) => new google.maps.LatLng(y, x)
  const map = new library.Map(box, {
    center: { lat: 0, lng: 0 },
    zoom: 3,
    disableDefaultUI: true,
    clickableIcons: false,
    gestureHandling: 'greedy',
    styles: [
      { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
      { stylers: [{ saturation: -35 }, { lightness: 12 }] },
    ],
  })

  return {
    ready: Promise.resolve(),
    putPin: (el, at, { dx, dy, z, onPick }) => {
      let position = toLatLng(at)
      el.style.position = 'absolute'
      el.style.zIndex = String(z)
      if (onPick) {
        let downAt: XY | null = null
        el.addEventListener('pointerdown', (event) => { downAt = { x: event.clientX, y: event.clientY } })
        el.addEventListener('click', (event) => {
          // 按着标记拖地图，松手时标记还在手指下面，不算点击
          const isDrag = downAt !== null && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6
          downAt = null
          if (!isDrag) onPick()
        })
        google.maps.OverlayView.preventMapHitsFrom(el)
      }
      const overlay = new google.maps.OverlayView()
      const draw = () => {
        const point = overlay.getProjection()?.fromLatLngToDivPixel(position)
        if (!point) return
        el.style.left = `${point.x + dx}px`
        el.style.top = `${point.y + dy}px`
      }
      overlay.onAdd = () => { overlay.getPanes()?.overlayMouseTarget.appendChild(el) }
      overlay.draw = draw
      overlay.onRemove = () => { el.remove() }
      overlay.setMap(map)
      return {
        move: (next) => {
          position = toLatLng(next)
          draw()
        },
        raise: (next) => { el.style.zIndex = String(next) },
        remove: () => overlay.setMap(null),
      }
    },
    putLine: () => {
      const line = new google.maps.Polyline({
        strokeColor: LINE_COLOR,
        strokeOpacity: 0.95,
        strokeWeight: 4,
        clickable: false,
        icons: [{
          icon: {
            path: google.maps.SymbolPath.FORWARD_OPEN_ARROW,
            scale: 2.4,
            strokeColor: LINE_COLOR,
            strokeOpacity: 1,
            strokeWeight: 2.5,
          },
          offset: '50%',
        }],
      })
      return {
        set: (path) => {
          line.setPath(path.map(toLatLng))
          line.setMap(path.length > 1 ? map : null)
        },
        remove: () => line.setMap(null),
      }
    },
    fit: (points) => {
      if (points.length === 0) return
      const bounds = new google.maps.LatLngBounds()
      // 每个点往外放一点，只有一个点时也不会放到最大
      points.forEach(({ x, y }) => {
        bounds.extend({ lat: y - 0.0015, lng: x - 0.0015 })
        bounds.extend({ lat: y + 0.0015, lng: x + 0.0015 })
      })
      map.fitBounds(bounds, FIT_PAD)
    },
    reveal: (at) => {
      const position = toLatLng(at)
      if (map.getBounds()?.contains(position)) return
      if (reducedMotion()) map.setCenter(position)
      else map.panTo(position)
    },
    zoomBy: (delta) => map.setZoom((map.getZoom() ?? 12) + delta),
    onStill: (run) => { map.addListener('idle', run) },
    resize: () => { google.maps.event.trigger(map, 'resize') },
    destroy: () => {
      google.maps.event.clearInstanceListeners(map)
      box.remove()
    },
  }
}

const loadAMap = async (key: string): Promise<any> => {
  const options = {
    key,
    version: '2.0',
    plugins: ['AMap.Marker', 'AMap.Polyline', 'AMap.InfoWindow', 'AMap.Driving', 'AMap.Walking'],
  }
  try {
    return await AMapLoader.load(options)
  } catch {
    // 失败过或换了 key 之后，加载器会一直拒绝，要重置才能再试。类型声明里漏了 reset
    const loader = AMapLoader as unknown as { reset?: () => void }
    loader.reset?.()
    return AMapLoader.load(options)
  }
}

const openAMap = async (key: string, box: HTMLElement, isDropped: () => boolean): Promise<LiveMap> => {
  const AMap = await loadAMap(key)
  if (isDropped()) throw new Error('这次加载已经作废')

  const map = new AMap.Map(box, { zoom: 4, viewMode: '2D', mapStyle: 'amap://styles/macaron' })
  const stopMarkers = new Set<any>()

  return {
    // key 不对时脚本也能加载成功，只是永远不出图，所以等到 complete 才算数
    ready: new Promise<void>((resolve) => { map.on('complete', () => resolve()) }),
    putPin: (el, at, { dx, dy, z, onPick }) => {
      const marker = new AMap.Marker({
        position: [at.x, at.y],
        content: el,
        anchor: 'top-left',
        offset: new AMap.Pixel(dx, dy),
        zIndex: z,
        clickable: Boolean(onPick),
      })
      if (onPick) {
        marker.on('click', onPick)
        stopMarkers.add(marker)
      }
      map.add(marker)
      return {
        move: (next) => marker.setPosition([next.x, next.y]),
        raise: (next) => marker.setzIndex(next),
        remove: () => {
          stopMarkers.delete(marker)
          map.remove(marker)
        },
      }
    },
    putLine: () => {
      let line: any = null
      return {
        set: (path) => {
          if (path.length < 2) {
            line?.hide()
            return
          }
          const points = path.map(({ x, y }) => [x, y])
          if (line) {
            line.setPath(points)
            line.show()
            return
          }
          line = new AMap.Polyline({
            path: points,
            strokeColor: LINE_COLOR,
            strokeOpacity: 0.95,
            strokeWeight: 6,
            lineJoin: 'round',
            lineCap: 'round',
            showDir: true,
            zIndex: 90,
          })
          map.add(line)
        },
        remove: () => { if (line) map.remove(line) },
      }
    },
    fit: () => {
      if (stopMarkers.size === 0) return
      // 高德的顺序是上、下、左、右
      const { top, right, bottom, left } = FIT_PAD
      map.setFitView([...stopMarkers], true, [top, bottom, left, right], MAX_FIT_ZOOM)
    },
    reveal: (at) => {
      const position = new AMap.LngLat(at.x, at.y)
      if (map.getBounds()?.contains(position)) return
      if (reducedMotion()) map.setCenter(position, true)
      else map.panTo(position)
    },
    zoomBy: (delta) => map.setZoom(map.getZoom() + delta),
    onStill: (run) => {
      map.on('moveend', run)
      map.on('zoomend', run)
    },
    resize: () => map.resize?.(),
    destroy: () => {
      try { map.destroy() } catch { /* 已经销毁过 */ }
      box.remove()
    },
  }
}

// ============ 画 ============

const rootEl = ref<HTMLElement | null>(null)
const hostEl = ref<HTMLElement | null>(null)
const engine = ref<'pending' | 'google' | 'amap' | 'sketch'>('pending')

const board = computed(() => makeBoard(props.points, props.route, props.nextId))
const hasPoints = computed(() => board.value.points.size > 0)

let live: LiveMap | null = null
/** 用户自己动过地图以后，容器变大变小就不再替他“看全部” */
let isTouched = false
const stopPins = new Map<StopId, { el: HTMLElement; pin: Pin }>()
let butlerPin: { el: HTMLElement; pin: Pin } | null = null
let lines: { head: Line; growing: Line; tail: Line } | null = null

const markTouched = () => { isTouched = true }

const isHinting = ref(false)
let hintTimer = 0

/** 滚轮平时留给页面滚动，在捕获阶段拦下，三种引擎都收不到；按住 ⌘/Ctrl 或触控板捏合（自带 ctrlKey）才缩放 */
const onWheel = (event: WheelEvent) => {
  if (event.ctrlKey || event.metaKey) {
    markTouched()
    isHinting.value = false
    return
  }
  event.stopPropagation()
  if (hasHintedWheel || !hasPoints.value || engine.value === 'pending') return
  hasHintedWheel = true
  isHinting.value = true
  hintTimer = window.setTimeout(() => { isHinting.value = false }, 2800)
}

const toPath = (ids: StopId[]): XY[] => {
  const out: XY[] = []
  ids.forEach((id) => {
    const point = board.value.points.get(id)
    if (point) out.push({ x: point.lng, y: point.lat })
  })
  return out
}

const { butlerAt, travel, progress } = useTravel(board, ({ same, fresh }) => {
  if (!live) return
  drawStops()
  drawRoute()
  drawButler()
  if (!same) fit()
  if (fresh.length === 0) return
  fresh.forEach((id) => popMarker(stopPins.get(id)?.el))
  reveal(fresh[fresh.length - 1])
})

const fit = () => {
  isTouched = false
  live?.fit(toPath([...board.value.points.keys()]))
}

const reveal = (id: StopId) => {
  const [at] = toPath([id])
  if (at) live?.reveal(at)
}

const zoomBy = (delta: number) => {
  isTouched = true
  live?.zoomBy(delta)
}

const drawStops = () => {
  const map = live
  if (!map) return
  const { points, nextId } = board.value
  stopPins.forEach(({ pin }, id) => {
    if (points.has(id)) return
    pin.remove()
    stopPins.delete(id)
  })
  let order = 0
  points.forEach((point, id) => {
    order += 1
    const state: MarkerState = {
      label: point.label,
      name: point.name,
      status: point.status,
      next: id === nextId,
      selected: id === props.selectedId,
    }
    const z = 100 + (state.selected ? 95 : state.next ? 94 : Math.min(order, 90))
    const at = { x: point.lng, y: point.lat }
    let entry = stopPins.get(id)
    if (entry) {
      entry.pin.move(at)
      entry.pin.raise(z)
    } else {
      const onPick = () => emit('select', id)
      const el = createMarkerEl(onPick)
      entry = { el, pin: map.putPin(el, at, { dx: -PIN_SIZE / 2, dy: -PIN_SIZE / 2, z, onPick }) }
      stopPins.set(id, entry)
    }
    paintMarker(entry.el, state, t(markerTextKey(state), { label: point.label, name: point.name }))
  })
}

const drawGrowing = () => {
  const now = travel.value
  lines?.growing.set(now?.grow && progress.value > 0.01 ? cutPath(toPath(now.path), progress.value) : [])
}

const drawRoute = () => {
  if (!live) return
  if (!lines) lines = { head: live.putLine(), growing: live.putLine(), tail: live.putLine() }
  const { head, tail } = splitRoute(board.value.route, travel.value?.grow ? travel.value.path : null)
  lines.head.set(toPath(head))
  lines.tail.set(toPath(tail))
  drawGrowing()
}

const paintButler = () => {
  const hop = butlerPin?.el.firstElementChild
  if (hop) hop.innerHTML = butlerSvg(props.butler, props.mood, BUTLER_SIZE)
}

const drawButler = () => {
  const map = live
  if (!map) return
  const now = travel.value
  const walkway = now ? toPath(now.path) : []
  const at = walkway.length > 1
    ? pointAt(walkway, progress.value)
    : toPath(butlerAt.value !== null ? [butlerAt.value] : [])[0]
  if (!at) {
    butlerPin?.pin.remove()
    butlerPin = null
    return
  }
  if (butlerPin) {
    butlerPin.pin.move(at)
  } else {
    const el = document.createElement('div')
    el.className = 'poi-map-butler'
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML = '<span class="poi-map-butler__hop"></span>'
    butlerPin = { el, pin: map.putPin(el, at, { dx: BUTLER_DX, dy: BUTLER_DY, z: 220 }) }
    paintButler()
  }
  const hop = butlerPin.el.firstElementChild
  if (hop instanceof HTMLElement) {
    hop.style.transform = now ? `translateY(${hopAt(progress.value, now.path.length)}px)` : ''
  }
  // 等引擎把头像摆好再量
  if (!now) requestAnimationFrame(dodge)
}

const boxOf = (el: Element, grow = 0): Box => {
  const rect = el.getBoundingClientRect()
  return { x: rect.left - grow, y: rect.top - grow, w: rect.width + grow * 2, h: rect.height + grow * 2 }
}

const centreOf = (el: Element): XY => {
  const box = boxOf(el)
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 }
}

/** 管家停下来时站在点的哪一边，躲开别的点、按钮和左上角的说明。位置都从屏幕上量 */
const dodge = () => {
  const root = rootEl.value
  const hop = butlerPin?.el.firstElementChild
  if (!butlerPin || !root || !(hop instanceof HTMLElement)) return
  // 量外层：里面那层可能已经挪开了
  const home = boxOf(butlerPin.el)
  const here = butlerAt.value
  const { nextId } = board.value
  const others: XY[] = []
  stopPins.forEach(({ el }, id) => {
    if (id !== here) others.push(centreOf(el))
  })
  const next = nextId !== null && nextId !== here ? stopPins.get(nextId) : undefined
  const shift = seatButler(
    { x: home.x - BUTLER_DX, y: home.y - BUTLER_DY },
    others,
    next ? centreOf(next.el) : null,
    [...root.querySelectorAll('.poi-map-ctl, .poi-map__note')].map((el) => boxOf(el, 6)),
    boxOf(root)
  )
  hop.style.translate = `${shift.x}px ${shift.y}px`
}

const clearDrawing = () => {
  stopPins.forEach(({ pin }) => pin.remove())
  stopPins.clear()
  butlerPin?.pin.remove()
  butlerPin = null
  lines?.head.remove()
  lines?.growing.remove()
  lines?.tail.remove()
  lines = null
}

const teardown = () => {
  clearDrawing()
  live?.destroy()
  live = null
  hostEl.value?.replaceChildren()
}

watch(travel, drawRoute)
watch(progress, () => {
  drawGrowing()
  drawButler()
})
watch(() => props.selectedId, (id) => {
  drawStops()
  if (id !== null) reveal(id)
})
watch(() => [props.butler.shape, props.butler.color, props.mood], paintButler)
watch(locale, drawStops)

// ============ 挑引擎：Google → 高德 → 示意图 ============

/** 每次重新挑引擎加一，晚到的结果一看不是自己就作废 */
let attempt = 0
let googleKeyInUse = ''

const readKeys = async (): Promise<{ google: string; amap: string }> => {
  const local = { google: getRuntimeGoogleMapsApiKey(), amap: getRuntimeMapJsKey() }
  if (local.google && local.amap) return local
  try {
    const backend = await Promise.race([
      getBackendRuntimeSettings(),
      new Promise<null>((resolve) => { window.setTimeout(() => resolve(null), 2500) }),
    ])
    return {
      google: local.google || backend?.google_maps_api_key || '',
      amap: local.amap || backend?.vite_amap_web_js_key || '',
    }
  } catch {
    return local
  }
}

const tryOpen = async (
  kind: 'google' | 'amap',
  limitMs: number,
  isCurrent: () => boolean,
  open: (box: HTMLElement, isDropped: () => boolean) => Promise<LiveMap>
): Promise<boolean> => {
  const host = hostEl.value
  if (!host) return false
  const box = document.createElement('div')
  box.style.cssText = 'width:100%;height:100%'
  host.appendChild(box)

  let hasGivenUp = false
  let made = null as LiveMap | null
  let timer = 0
  const isDropped = () => hasGivenUp || !isCurrent()

  const opening = open(box, isDropped).then(async (map) => {
    if (isDropped()) {
      map.destroy()
      throw new Error('这次加载已经作废')
    }
    made = map
    await map.ready
  })
  const limit = new Promise<void>((resolve, reject) => {
    timer = window.setTimeout(() => {
      // 标签页在后台时地图不出图，已经建好就先用着
      if (made && document.hidden) resolve()
      else reject(new Error('地图加载超时'))
    }, limitMs)
  })

  try {
    await Promise.race([opening, limit])
    if (!made || isDropped()) throw new Error('这次加载已经作废')
    live = made
    live.onStill(dodge)
    drawStops()
    drawRoute()
    drawButler()
    fit()
    engine.value = kind
    return true
  } catch {
    hasGivenUp = true
    if (isCurrent()) {
      // 报错内容里可能带着 key，不往外打
      console.warn(`[PoiMap] ${kind} 地图没打开，换下一种`)
      teardown()
    }
    made?.destroy()
    return false
  } finally {
    window.clearTimeout(timer)
  }
}

const start = async () => {
  attempt += 1
  const mine = attempt
  const isCurrent = () => mine === attempt
  teardown()
  engine.value = 'pending'

  const keys = await readKeys()
  if (!isCurrent()) return

  if (keys.google && keys.google !== refusedGoogleKey) {
    googleKeyInUse = keys.google
    if (await tryOpen('google', 5000, isCurrent, (box, isDropped) => openGoogle(keys.google, box, isDropped))) return
    if (!isCurrent()) return
  }
  if (keys.amap) {
    if (await tryOpen('amap', 8000, isCurrent, (box, isDropped) => openAMap(keys.amap, box, isDropped))) return
    if (!isCurrent()) return
  }
  engine.value = 'sketch'
}

const restart = () => { void start() }

/** key 无效或没开通结算时，Google 只调这个全局函数，不会抛错 */
const authWindow = window as unknown as { gm_authFailure?: () => void }
let previousAuthFailure: (() => void) | undefined

const onGoogleRefused = () => {
  previousAuthFailure?.()
  refusedGoogleKey = googleKeyInUse
  if (engine.value === 'google' || engine.value === 'pending') restart()
}

let observer: ResizeObserver | null = null
let resizeTimer = 0

const onResize = () => {
  window.clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(() => {
    if (!live) return
    live.resize()
    if (!isTouched) fit()
  }, 120)
}

onMounted(() => {
  previousAuthFailure = authWindow.gm_authFailure
  authWindow.gm_authFailure = onGoogleRefused
  window.addEventListener(RUNTIME_SETTINGS_UPDATED_EVENT, restart)
  if (rootEl.value) {
    observer = new ResizeObserver(onResize)
    observer.observe(rootEl.value)
  }
  restart()
})

onBeforeUnmount(() => {
  attempt += 1
  authWindow.gm_authFailure = previousAuthFailure
  window.removeEventListener(RUNTIME_SETTINGS_UPDATED_EVENT, restart)
  observer?.disconnect()
  observer = null
  window.clearTimeout(resizeTimer)
  window.clearTimeout(hintTimer)
  teardown()
})
</script>

<style scoped>
.poi-map {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  overflow: hidden;
  color: #3b4654;
  font-weight: 400;
  background: #fdf8ec;
  border-radius: inherit;
}

.poi-map__host,
.poi-map__sketch,
.poi-map__cover {
  position: absolute;
  inset: 0;
}

.poi-map__host {
  isolation: isolate;
}

.poi-map__sketch,
.poi-map__cover {
  z-index: 1;
}

.poi-map__cover {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background-color: #fdf8ec;
  background-image:
    linear-gradient(rgba(127, 169, 207, 0.17) 1px, transparent 1px),
    linear-gradient(90deg, rgba(127, 169, 207, 0.17) 1px, transparent 1px);
  background-size: 24px 24px;
}

.poi-map__cover p {
  max-width: 280px;
  margin: 0;
  color: #75664f;
  font-size: 14px;
  line-height: 1.6;
  text-align: center;
}

/* 一般几十毫秒就好了，等久了才出字，免得闪一下 */
.poi-map__waiting {
  animation: poi-map-appear 0.2s 0.4s both;
}

.poi-map__note {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 2;
  padding: 0 7px;
  background: rgba(253, 248, 236, 0.92);
  border-radius: 6px;
}

.poi-map__note div {
  top: calc(100% + 6px);
}

.poi-map__hint {
  position: absolute;
  top: 10px;
  left: 50%;
  z-index: 3;
  width: max-content;
  max-width: calc(100% - 140px);
  padding: 5px 10px;
  color: #5d5140;
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
  background: rgba(255, 253, 247, 0.9);
  border-radius: 8px;
  transform: translateX(-50%);
  animation: poi-map-appear 0.3s both;
  pointer-events: none;
}

/* ---------- 下面这些三种引擎共用。标记不是本组件模板里的元素，所以要 :deep ---------- */

/* 一个小字加 i，点开看全文。全文往上还是往下开，各用各的 */
.poi-map :deep(.poi-map-note) {
  color: #75664f;
  font-size: 11px;
  line-height: 18px;
  pointer-events: auto;
}

.poi-map :deep(.poi-map-note summary) {
  position: relative;
  white-space: nowrap;
  list-style: none;
  cursor: pointer;
}

.poi-map :deep(.poi-map-note summary::-webkit-details-marker) {
  display: none;
}

.poi-map :deep(.poi-map-note summary::before) {
  content: '';
  position: absolute;
  inset: -8px;
}

.poi-map :deep(.poi-map-note summary::after) {
  content: ' ⓘ';
}

.poi-map :deep(.poi-map-note div) {
  position: absolute;
  left: 0;
  width: max-content;
  max-width: 230px;
  padding: 6px 10px;
  font-size: 12px;
  line-height: 1.5;
  background: #fffdf7;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(41, 66, 92, 0.2);
}

.poi-map :deep(.poi-map-ctl) {
  position: absolute;
  right: 10px;
  bottom: 12px;
  z-index: 2;
  overflow: hidden;
  background: #fff;
  border: 1px solid var(--trip-line, #d4e4f0);
  border-radius: 12px;
  box-shadow: var(--trip-shadow-soft, 0 5px 18px rgba(22, 78, 128, 0.1));
}

.poi-map :deep(.poi-map-ctl button) {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 36px;
  margin: 0;
  padding: 0;
  color: var(--trip-blue-700, #0558b0);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  background: #fff;
  border: 0;
  cursor: pointer;
}

.poi-map :deep(.poi-map-ctl button + button) {
  border-top: 1px solid var(--trip-line, #d4e4f0);
}

.poi-map :deep(.poi-map-ctl button:hover:not(:disabled)) {
  background: var(--trip-blue-050, #e4f0f8);
}

.poi-map :deep(.poi-map-ctl button:focus-visible) {
  outline: 2px solid var(--trip-blue-500, #187ce4);
  outline-offset: -3px;
}

.poi-map :deep(.poi-map-ctl button:disabled) {
  color: #b4c3d1;
  cursor: default;
}

.poi-map :deep(.poi-map-ctl svg) {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}

/* 手机上地图只有一百多像素高，按钮收小，和指北针上下刚好排得下 */
@media (max-width: 860px) {
  .poi-map :deep(.poi-map-ctl) {
    right: 6px;
    bottom: 6px;
  }

  .poi-map :deep(.poi-map-ctl button) {
    width: 36px;
    height: 30px;
  }
}

.poi-map :deep(.poi-mk) {
  position: relative;
  box-sizing: border-box;
  width: 32px;
  height: 32px;
  margin: 0;
  padding: 0;
  color: inherit;
  text-align: center;
  background: none;
  border: 0;
  outline: none;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

/* 手指点得准一些 */
.poi-map :deep(.poi-mk::before) {
  content: '';
  position: absolute;
  inset: -4px;
}

.poi-map :deep(.poi-mk__face) {
  position: absolute;
  inset: 2px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--trip-blue-700, #0558b0);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
  white-space: nowrap;
  background: #fff;
  border: 2px solid var(--trip-blue-500, #187ce4);
  border-radius: 50%;
  box-shadow: 0 2px 6px rgba(41, 66, 92, 0.24);
  /* 用独立的 scale 属性，和盖章时弹一下的 transform 互不影响 */
  transition: scale 0.18s ease-out, background-color 0.18s, border-color 0.18s;
}

.poi-map :deep(.poi-mk__face svg) {
  display: block;
  width: 17px;
  height: 17px;
  fill: none;
  stroke: #fff;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.poi-map :deep(.poi-mk--visited .poi-mk__face) {
  background: var(--trip-orange, #e86820);
  border-color: #fff;
}

.poi-map :deep(.poi-mk--skipped .poi-mk__face) {
  color: #8c98a5;
  background: rgba(255, 255, 255, 0.55);
  border-color: #a9b3be;
  box-shadow: none;
}

.poi-map :deep(.poi-mk__halo) {
  position: absolute;
  inset: -3px;
  display: none;
  border: 3px solid var(--trip-blue-500, #187ce4);
  border-radius: 50%;
  opacity: 0.4;
  pointer-events: none;
}

.poi-map :deep(.is-next .poi-mk__halo) {
  display: block;
  animation: poi-map-breathe 2.2s ease-in-out infinite;
}

.poi-map :deep(.is-selected .poi-mk__face) {
  scale: 1.22;
  box-shadow: 0 5px 14px rgba(41, 66, 92, 0.34);
}

.poi-map :deep(.poi-mk:focus-visible .poi-mk__face) {
  outline: 3px solid var(--trip-blue-300, #5aa6e4);
  outline-offset: 2px;
}

.poi-map :deep(.poi-mk__name) {
  position: absolute;
  box-sizing: border-box;
  width: max-content;
  max-width: 140px;
  height: 20px;
  padding: 0 6px;
  overflow: hidden;
  color: var(--trip-ink, #122033);
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: rgba(255, 253, 247, 0.86);
  border-radius: 6px;
  visibility: hidden;
}

.poi-map :deep(.poi-mk--skipped .poi-mk__name) {
  color: #8c98a5;
}

.poi-map :deep(.poi-mk__name--r) {
  top: 6px;
  left: 36px;
}

.poi-map :deep(.poi-mk__name--l) {
  top: 6px;
  right: 36px;
}

.poi-map :deep(.poi-mk__name--b) {
  top: calc(34px + var(--far, 0px));
  left: 50%;
  transform: translateX(calc(var(--slide, 0%) - 50%));
}

.poi-map :deep(.poi-mk__name--t) {
  bottom: calc(34px + var(--far, 0px));
  left: 50%;
  transform: translateX(calc(var(--slide, 0%) - 50%));
}

.poi-map :deep(.poi-mk__name.is-shown),
.poi-map :deep(.poi-mk:hover .poi-mk__name),
.poi-map :deep(.poi-mk:focus-visible .poi-mk__name),
.poi-map :deep(.is-selected .poi-mk__name) {
  visibility: visible;
}

/* 放不下的名字，指到或聚焦时才露出来，盖在别人上面 */
.poi-map :deep(button.poi-mk:hover),
.poi-map :deep(button.poi-mk:focus-visible) {
  z-index: 60 !important;
}

.poi-map :deep(.is-selected .poi-mk__name) {
  color: #fff;
  background: var(--trip-ink, #122033);
}

.poi-map :deep(.poi-map-butler) {
  width: 34px;
  height: 34px;
  pointer-events: none;
}

.poi-map :deep(.poi-map-butler__hop) {
  display: block;
  width: 34px;
  height: 34px;
  filter: drop-shadow(0 2px 3px rgba(41, 66, 92, 0.3));
  /* 换边时滑过去。走路时的蹦跳用 transform，互不影响 */
  transition: translate 0.24s ease-out;
}

.poi-map :deep(.poi-map-butler__hop svg) {
  display: block;
}

@keyframes poi-map-breathe {
  0%,
  100% {
    opacity: 0.5;
    transform: scale(0.96);
  }

  50% {
    opacity: 0.12;
    transform: scale(1.32);
  }
}

@keyframes poi-map-appear {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}
</style>
