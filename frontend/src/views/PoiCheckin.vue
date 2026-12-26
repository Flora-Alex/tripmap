<template>
  <!-- 手机上打开管家面板时，整页设成 inert：焦点和读屏都只在面板里 -->
  <div class="poi-page" :inert="sheetOpen">
    <NavBar />

    <main class="poi-main">
      <ButlerStrip
        v-if="summaries.length"
        class="poi-strip"
        :items="summaries"
        :active-id="(loading && wanted) || planId"
        @select="pick"
      />

      <!-- 加载中：先把版面占住，出来时不跳 -->
      <div v-if="status === 'loading'" role="status">
        <span class="poi-sr">{{ t('poi.loading') }}</span>
        <div v-if="!summaries.length" class="poi-sk-strip" aria-hidden="true">
          <span v-for="n in 3" :key="n" class="poi-sk poi-sk-face" />
        </div>
        <div class="poi-board" aria-hidden="true">
          <div class="poi-head">
            <span class="poi-sk poi-sk-title" />
            <span class="poi-sk poi-sk-line" />
          </div>
          <div class="poi-list-col poi-sk-card">
            <div v-for="n in 4" :key="n" class="poi-sk-row">
              <span class="poi-sk poi-sk-stamp" />
              <span class="poi-sk-text">
                <span class="poi-sk poi-sk-name" />
                <span class="poi-sk poi-sk-line" />
              </span>
            </div>
          </div>
          <div class="poi-map-col"><span class="poi-sk poi-sk-fill" /></div>
          <div v-if="!compact" class="poi-butler-col"><span class="poi-sk poi-sk-fill" /></div>
        </div>
      </div>

      <section v-else-if="status === 'error'" class="poi-notice">
        <h1 class="poi-notice-title">{{ t('poi.error.title') }}</h1>
        <p class="poi-notice-text">{{ t('poi.error.text') }}</p>
        <div class="poi-notice-actions">
          <button type="button" class="poi-button" @click="retry">{{ t('poi.error.retry') }}</button>
          <button
            v-if="summaries.length && summaries[0].plan_id !== wanted"
            type="button"
            class="poi-button is-plain"
            @click="pick(summaries[0].plan_id)"
          >
            {{ t('poi.error.latest') }}
          </button>
        </div>
      </section>

      <section v-else-if="status === 'empty'" class="poi-notice">
        <div class="poi-notice-slots" aria-hidden="true">
          <span /><ButlerAvatar :profile="EMPTY_BUTLER" :size="84" /><span />
        </div>
        <h1 class="poi-notice-title">{{ t('poi.empty.title') }}</h1>
        <p class="poi-notice-text">{{ t('poi.empty.text') }}</p>
        <div class="poi-notice-actions">
          <button type="button" class="poi-button is-primary" @click="router.push('/')">
            {{ t('poi.empty.action') }}
          </button>
        </div>
      </section>

      <template v-else-if="view && notes">
        <!-- 换行程时旧的先留着、变淡，地图不用拆了重建 -->
        <div class="poi-board" :class="{ 'is-switching': loading }" :aria-busy="loading">
          <header class="poi-head">
            <h1 class="poi-head-title">{{ view.title }}</h1>
            <div class="poi-head-count">
              <span class="poi-sr">{{ t('poi.head.progress', { visited: view.visited, total: view.total }) }}</span>
              <span aria-hidden="true">
                <Transition name="poi-tick" mode="out-in">
                  <strong :key="view.visited">{{ view.visited }}</strong>
                </Transition>
                / {{ view.total }}
              </span>
            </div>
            <p class="poi-head-meta">
              <span v-if="view.startDate">{{ shortDay(view.startDate) }} – {{ shortDay(view.endDate) }}</span>
              <span v-if="phaseText" class="poi-head-phase">{{ phaseText }}</span>
              <button type="button" class="poi-head-journal" @click="goJournal">
                {{ t('poi.head.goJournal') }} →
              </button>
            </p>
            <div ref="barEl" class="poi-daybar" role="group" :aria-label="t('poi.head.days')">
              <button
                v-for="day in view.days"
                :key="day.index"
                type="button"
                class="poi-daybar-item"
                :class="{ 'is-active': day.index === activeDay }"
                :aria-pressed="day.index === activeDay"
                :aria-label="
                  t('poi.head.dayProgress', { day: day.index + 1, visited: day.visited, total: day.stops.length })
                "
                @click="jumpToDay(day.index, $event.detail === 0)"
              >
                <span class="poi-daybar-name">{{ t('common.dayNumber', { day: day.index + 1 }) }}</span>
                <span class="poi-daybar-dots">
                  <i v-for="stop in day.stops" :key="stop.id" :class="`is-${stop.status}`" />
                </span>
              </button>
            </div>
          </header>

          <div class="poi-list-col">
            <section v-if="showFinish" ref="finishEl" class="poi-finish">
              <h2 class="poi-finish-title">{{ t('poi.finish.title') }}</h2>
              <p class="poi-finish-facts">
                <span>{{ t('poi.finish.visited', { n: view.visited }) }}</span>
                <span v-if="view.skipped">{{ t('poi.finish.skipped', { n: view.skipped }) }}</span>
                <span v-if="walkedText">{{ t('poi.finish.distance', { distance: walkedText }) }}</span>
                <button type="button" class="poi-head-journal" @click="goJournal">
                  {{ t('poi.head.goJournal') }} →
                </button>
              </p>
              <div v-if="view.visited" class="poi-finish-stamps" aria-hidden="true" inert>
                <StampSlot v-for="stop in visitedStops" :key="stop.id" :stop="stop" :burst="false" :big="false" />
              </div>
            </section>
            <StopList
              ref="listRef"
              :key="view.planId"
              :view="view"
              :active-day="activeDay"
              :selected-id="selectedId"
              :stamped="stamped"
              @visit="visit"
              @skip="skip"
              @reset="reset"
              @edit="onEdit"
              @reorder="reorder"
              @move="move"
              @visit-day="visitDay"
              @select="selectedId = $event"
              @locate="locate"
              @update:active-day="pickDay"
              @ask-tidy="askTidy"
            />
          </div>

          <section class="poi-map-col" :aria-label="t('poi.map.label')">
            <div class="poi-map-bar">
              <div class="poi-seg" role="group" :aria-label="t('poi.map.scope')">
                <button
                  v-for="scope in MAP_SCOPES"
                  :key="scope"
                  type="button"
                  class="poi-seg-item"
                  :class="{ 'is-active': mapScope === scope }"
                  :aria-pressed="mapScope === scope"
                  @click="mapScope = scope"
                >
                  {{ t(`poi.map.${scope}`) }}
                </button>
              </div>
              <div v-if="mapScope === 'day' && currentDay" class="poi-map-day">
                <button
                  type="button"
                  class="poi-map-step"
                  :aria-label="t('poi.map.prevDay')"
                  :disabled="activeDay <= 0"
                  @click="pickDay(activeDay - 1)"
                >
                  <LeftOutlined />
                </button>
                <span class="poi-map-day-name">{{ mapDayText }}</span>
                <button
                  type="button"
                  class="poi-map-step"
                  :aria-label="t('poi.map.nextDay')"
                  :disabled="activeDay >= view.days.length - 1"
                  @click="pickDay(activeDay + 1)"
                >
                  <RightOutlined />
                </button>
              </div>
              <button
                type="button"
                class="poi-map-undo"
                :title="t('poi.head.undo')"
                :aria-label="t('poi.head.undo')"
                :disabled="!canUndo"
                @click="undo()"
              >
                <UndoOutlined /><span class="poi-map-undo-text">{{ t('poi.snack.undo') }}</span>
              </button>
            </div>
            <div class="poi-map-box">
              <PoiMap
                :points="mapPoints"
                :route="mapRoute"
                :selected-id="selectedId"
                :next-id="view.next?.id ?? null"
                :butler="notes.butler"
                :mood="mood"
                @select="onMapSelect"
              />
              <!-- 盖在上面而不是拆掉地图，切回有景点的那天不用重新加载 -->
              <p v-if="!mapStops.length" class="poi-map-empty">{{ t('poi.map.none') }}</p>
            </div>
            <p v-if="mapPoints.length && missingCount" class="poi-map-missing">
              {{ t('poi.map.missing', { n: missingCount }) }}
            </p>
          </section>

          <aside v-if="!compact && panelProps" class="poi-butler-col">
            <ButlerPanel :key="panelProps.view.planId" v-bind="panelProps" v-on="panelEvents" />
          </aside>
        </div>

        <ButlerProfileModal
          v-model:open="profileOpen"
          :profile="notes.butler"
          :name="name"
          :saving="savingProfile"
          @save="saveProfile"
        />
      </template>
    </main>

    <Teleport to="body">
      <!-- 手机：管家收在右下角 -->
      <div v-if="compact && status === 'ready' && notes" class="poi-dock" :inert="sheetOpen">
        <Transition name="poi-bubble">
          <div
            v-if="bubbleText"
            ref="bubbleEl"
            class="poi-bubble"
            @pointerdown="pressBubble(true)"
            @pointerup="pressBubble(false)"
            @pointerleave="pressBubble(false)"
          >
            <button type="button" class="poi-bubble-text" @click="openSheet">{{ bubbleText }}</button>
            <button type="button" class="poi-bubble-close" :aria-label="t('poi.butler.hush')" @click="markSeen">
              <CloseOutlined />
            </button>
          </div>
        </Transition>
        <button
          ref="fabEl"
          type="button"
          class="poi-fab"
          aria-haspopup="dialog"
          :aria-expanded="sheetOpen"
          :aria-label="t('poi.butler.open', { name })"
          @click="openSheet"
        >
          <ButlerAvatar :profile="notes.butler" :mood="mood" :size="48" />
        </button>
      </div>

      <!-- 收起时只是藏着：没发出去的字、提案卡里的“原来”都还在 -->
      <Transition v-if="compact && status === 'ready' && panelProps" name="poi-sheet" :duration="260">
        <div v-show="sheetOpen" class="poi-sheet" @keydown.esc="onSheetEsc">
          <div class="poi-sheet-mask" @click="closeSheet" @touchmove.prevent />
          <div
            ref="sheetEl"
            class="poi-sheet-body"
            :class="{ 'is-dragging': gripping }"
            :style="{ '--poi-sheet-y': `${sheetY}px` }"
            role="dialog"
            aria-modal="true"
            :aria-label="name"
            tabindex="-1"
          >
            <div
              class="poi-sheet-grip"
              aria-hidden="true"
              @pointerdown="onGripDown"
              @pointermove="onGripMove"
              @pointerup="onGripUp"
              @pointercancel="onGripUp"
            />
            <button type="button" class="poi-sheet-close" :aria-label="t('poi.butler.close')" @click="closeSheet">
              <CloseOutlined />
            </button>
            <ButlerPanel
              :key="panelProps.view.planId"
              v-bind="panelProps"
              class="poi-sheet-panel"
              v-on="panelEvents"
            />
          </div>
        </div>
      </Transition>

      <div class="poi-snack-zone" :class="{ 'is-top': sheetOpen }" role="status" aria-live="polite">
        <Transition name="poi-snack">
          <div
            v-if="snack"
            :key="snack.id"
            class="poi-snack"
            @pointerenter="$event.pointerType === 'mouse' && holdSnack('hover', true)"
            @pointerleave="holdSnack('hover', false)"
            @focusin="holdSnack('focus', true)"
            @focusout="holdSnack('focus', false)"
          >
            <span class="poi-snack-text">{{ t(`butler.snack.${snack.key}`, snack.params ?? {}) }}</span>
            <button v-if="snack.canUndo" type="button" class="poi-snack-undo" @click="undo()">
              {{ t('poi.snack.undo') }}
            </button>
          </div>
        </Transition>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { CloseOutlined, LeftOutlined, RightOutlined, UndoOutlined } from '@ant-design/icons-vue'
import NavBar from '@/components/NavBar.vue'
import ButlerAvatar from '@/components/poi/ButlerAvatar.vue'
import ButlerPanel from '@/components/poi/ButlerPanel.vue'
import ButlerProfileModal from '@/components/poi/ButlerProfileModal.vue'
import ButlerStrip from '@/components/poi/ButlerStrip.vue'
import PoiMap from '@/components/poi/PoiMap.vue'
import StampSlot from '@/components/poi/StampSlot.vue'
import StopList from '@/components/poi/StopList.vue'
import { formatDistance, routeLengthM } from '@/butler/geo'
import { formatDay, parseDay } from '@/butler/view'
import { useButlerTrip } from '@/composables/useButlerTrip'
import type { ButlerProfile, MapPoint, StopId } from '@/types/butler'

const MAP_SCOPES = ['day', 'all'] as const
const SNACK_MS = 6000
const BUBBLE_MS = 6000
/** 最后一枚章盖完，等动画演完再亮出“走完了” */
const FINISH_DELAY_MS = 1500
const EMPTY_BUTLER: Pick<ButlerProfile, 'shape' | 'color'> = { shape: 'circle', color: '#5aa6e4' }

const route = useRoute()
const router = useRouter()
const { t, te, locale } = useI18n()

const {
  summaries,
  planId,
  notes,
  view,
  aiAvailable,
  name,
  loading,
  loadError,
  sending,
  mood,
  selectedId,
  activeDay,
  snack,
  stamped,
  canUndo,
  init,
  switchTo,
  visit,
  visitDay,
  skip,
  reset,
  edit,
  reorder,
  move,
  undo,
  send,
  runIntent,
  applyProposal,
  dismissProposal,
  updateProfile,
} = useButlerTrip()

const useMedia = (query: string) => {
  const list = window.matchMedia(query)
  const matches = ref(list.matches)
  const update = () => {
    matches.value = list.matches
  }
  list.addEventListener('change', update)
  onBeforeUnmount(() => list.removeEventListener('change', update))
  return matches
}

/** 和下面样式里的 860 一致 */
const compact = useMedia('(max-width: 860px)')
const smooth = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

const listRef = ref<InstanceType<typeof StopList> | null>(null)
const barEl = ref<HTMLElement | null>(null)

// ============ 选哪条行程 ============

/** 最近一次想打开的行程；没取到时“再试一次”还是它 */
const wanted = ref('')

const queryPlanId = computed(() => {
  const value = route.query.plan_id
  return typeof value === 'string' ? value : ''
})

const status = computed(() => {
  if (view.value && notes.value) return 'ready'
  if (loading.value) return 'loading'
  return loadError.value ? 'error' : 'empty'
})

const syncUrl = () => {
  if (route.name !== 'Poi' || !planId.value || planId.value === queryPlanId.value) return
  void router.replace({ path: '/poi', query: { ...route.query, plan_id: planId.value } })
}

const go = async (id: string) => {
  listRef.value?.saveEdits()
  wanted.value = id
  await switchTo(id)
  // 没换成会留在原来那条，地址也跟着退回去；还在加载说明又点了别的
  if (loading.value || !planId.value) return
  wanted.value = planId.value
  syncUrl()
}

/** 点别的管家：只换地址，下面的侦听再去取，这样后退能回到上一个 */
const pick = (id: string) => {
  if (id === queryPlanId.value) void go(id)
  else void router.push({ path: '/poi', query: { plan_id: id } })
}

const goJournal = () => {
  void router.push({ path: '/journal', query: planId.value ? { plan_id: planId.value } : {} })
}

const retry = () => init(wanted.value || undefined)

watch(planId, (id) => {
  wanted.value = id
  syncUrl()
})

// 点了别的管家、浏览器前进后退、手动改地址
watch(queryPlanId, (id) => {
  if (route.name !== 'Poi') return
  if (!id) syncUrl()
  else if (id !== wanted.value) void go(id)
})

/** 当前这份行程已经画出来了；之前的状态变化都算“刚打开”，不滚页面、不放动画 */
let settledPlan = ''
let isFirstOpen = true

watch(
  () => (status.value === 'ready' ? view.value?.planId ?? '' : ''),
  async (id) => {
    settledPlan = ''
    if (!id || !view.value) return
    const qStop = isFirstOpen && typeof route.query.stop === 'string' ? findStop(route.query.stop) : null
    const rawDay = isFirstOpen ? Number(route.query.day) : NaN
    const qDay =
      Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= view.value.days.length ? rawDay - 1 : null

    if (qStop) {
      activeDay.value = qStop.dayIndex
      mapScope.value = 'day'
      selectedId.value = qStop.id
      await nextTick()
      settledPlan = id
      void listRef.value?.reveal(qStop.id)
    } else if (qDay !== null) {
      activeDay.value = qDay
      mapScope.value = 'day'
      await nextTick()
      settledPlan = id
      void listRef.value?.revealDay(qDay)
    } else {
      mapScope.value = view.value.phase === 'after' || view.value.finished ? 'all' : 'day'
      await nextTick()
      settledPlan = id
      // 只在刚进来时带一次。换管家时不滚，免得头像那一排跑掉
      if (isFirstOpen) listRef.value?.revealTodo()
    }
    isFirstOpen = false
  }
)

// ============ 标题区 ============

const shortDay = (value: string) => formatDay(value, locale.value, { month: 'short', day: 'numeric' })

const phaseText = computed(() => {
  const trip = view.value
  if (!trip) return ''
  if (trip.phase === 'after') return t('poi.head.after')
  if (trip.phase === 'during') return trip.todayIndex === null ? '' : t('poi.head.during', { n: trip.todayIndex + 1 })
  const first = parseDay(trip.startDate)
  if (!first) return ''
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return t('poi.head.before', { n: Math.max(1, Math.round((first.getTime() - today.getTime()) / 86400000)) })
})

// 天数多的时候，让当前这天在横条里看得见。只滚这一条，不带着整页动
watch(
  () => [activeDay.value, barEl.value] as const,
  async ([, bar]) => {
    if (!bar) return
    await nextTick()
    const item = bar.querySelector<HTMLElement>('.is-active')
    if (item) bar.scrollTo({ left: item.offsetLeft - (bar.clientWidth - item.offsetWidth) / 2, behavior: smooth() })
  }
)

// ============ 地图 ============

const mapScope = ref<(typeof MAP_SCOPES)[number]>('day')

const currentDay = computed(() => view.value?.days[activeDay.value] ?? null)

const mapDayText = computed(() => {
  const day = currentDay.value
  if (!day) return ''
  return [t('common.dayNumber', { day: day.index + 1 }), day.city].filter(Boolean).join(' · ')
})

const mapStops = computed(() =>
  mapScope.value === 'day' ? currentDay.value?.stops ?? [] : view.value?.stops ?? []
)

const mapPoints = computed<MapPoint[]>(() =>
  mapStops.value.flatMap((stop) =>
    stop.location
      ? [{
          id: stop.id,
          lng: stop.location.lng,
          lat: stop.location.lat,
          label: stop.label,
          name: stop.name,
          status: stop.status,
        }]
      : []
  )
)

const mapRoute = computed<StopId[]>(() => {
  const shown = new Set(mapPoints.value.map((point) => point.id))
  return (view.value?.route ?? []).filter((id) => shown.has(id))
})

const missingCount = computed(() => mapStops.value.length - mapPoints.value.length)

// ============ 地图、清单、管家联动 ============

const findStop = (id: StopId | null) => view.value?.stops.find((stop) => stop.id === id) ?? null

watch(selectedId, async (id) => {
  const stop = findStop(id)
  if (!stop) return
  activeDay.value = stop.dayIndex
  if (settledPlan !== planId.value || sheetOpen.value) return
  await nextTick()
  void listRef.value?.reveal(stop.id)
})

const onMapSelect = (id: StopId) => {
  // 再点一次已经选中的点：选中没变化，但清单可能早滚走了
  if (id === selectedId.value) void listRef.value?.reveal(id)
  selectedId.value = id
}

const pickDay = (index: number) => {
  activeDay.value = index
  mapScope.value = 'day'
  const selected = findStop(selectedId.value)
  if (selected && selected.dayIndex !== index) selectedId.value = null
}

/** 用键盘点的（detail 为 0），焦点也跟到那天去，不留在滚走的按钮上 */
const jumpToDay = (index: number, byKeyboard: boolean) => {
  pickDay(index)
  void listRef.value?.revealDay(index, byKeyboard)
}

// 地图一直粘在眼前，翻到清单里那一行就行
const locate = (id: StopId) => {
  if (!findStop(id)) return
  void closeSheet()
  void runIntent(`locate:${id}`)
}

const onEdit = async (id: StopId, patch: Parameters<typeof edit>[1]) => {
  const plan = planId.value
  const saved = await edit(id, patch)
  // 不同行程的景点编号会重复，已经换走了就不能再塞回去
  if (!saved && patch.note !== undefined && planId.value === plan) listRef.value?.reopenNote(id, patch.note)
}

const onIntent = (intent: string) => {
  if (intent === 'profile') return openProfile()
  if (intent.startsWith('locate:')) return locate(intent.slice('locate:'.length))
  const from = activeDay.value
  void runIntent(intent)
  // “看明天”“顺路重排”问的是某一天：地图和清单跟着翻过去
  if (/^(today|day|tidy)\b/.test(intent)) mapScope.value = 'day'
  if (activeDay.value !== from && !sheetOpen.value) void listRef.value?.revealDay(activeDay.value)
}

const askTidy = (day: number) => {
  // 重排方案是管家给的一张卡片，手机上得先把面板打开才看得到
  if (compact.value) void openSheet()
  onIntent(`tidy:${day}`)
}

// ============ 管家面板 ============

const panelProps = computed(() =>
  view.value && notes.value
    ? {
        profile: notes.value.butler,
        name: name.value,
        messages: notes.value.messages,
        view: view.value,
        mood: mood.value,
        sending: sending.value,
        aiAvailable: aiAvailable.value,
        revision: notes.value.revision,
        undoRevision: notes.value.undo_revision,
      }
    : null
)

const sheetOpen = ref(false)
const sheetEl = ref<HTMLElement | null>(null)
const fabEl = ref<HTMLElement | null>(null)

const lockScroll = (locked: boolean) => {
  document.documentElement.style.overflow = locked ? 'hidden' : ''
}

const openSheet = async () => {
  sheetY.value = 0
  sheetOpen.value = true
  lockScroll(true)
  await nextTick()
  sheetEl.value?.focus({ preventScroll: true })
}

const closeSheet = async () => {
  if (!sheetOpen.value) return
  sheetOpen.value = false
  gripping.value = false
  lockScroll(false)
  await nextTick()
  fabEl.value?.focus({ preventScroll: true })
}

const onSheetEsc = (event: KeyboardEvent) => {
  // 输入法用 Esc 取消选词，不算关面板
  if (!event.isComposing) void closeSheet()
}

watch([compact, status], () => {
  if (!compact.value || status.value !== 'ready') void closeSheet()
})

// 按住顶上的把手往下拉
const sheetY = ref(0)
const gripping = ref(false)
let gripFrom = 0
let gripAt = 0

const onGripDown = (event: PointerEvent) => {
  if (!event.isPrimary || event.button !== 0) return
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  gripping.value = true
  gripFrom = event.clientY
  gripAt = event.timeStamp
}

const onGripMove = (event: PointerEvent) => {
  if (gripping.value) sheetY.value = Math.max(0, event.clientY - gripFrom)
}

const onGripUp = (event: PointerEvent) => {
  if (!gripping.value) return
  gripping.value = false
  const speed = sheetY.value / Math.max(1, event.timeStamp - gripAt)
  if (event.type === 'pointerup' && (sheetY.value > 110 || (sheetY.value > 30 && speed > 0.5))) void closeSheet()
  else sheetY.value = 0
}

// ============ 头像旁的一句话 ============

const seenId = ref('')
const seenKey = () => `tripstar.poiSeen.${planId.value}`

const lastButlerMessage = computed(() => {
  const list = notes.value?.messages ?? []
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i].role === 'butler') return list[i]
  }
  return null
})

const bubbleText = computed(() => {
  const message = lastButlerMessage.value
  // 提示条就在气泡的位置，它在的时候先让开
  if (snack.value || sheetOpen.value) return ''
  if (!message || message.id === seenId.value || !notes.value?.butler.proactive) return ''
  const key = `butler.say.${message.tpl}`
  const text = (message.tpl && te(key) ? t(key, message.params ?? {}) : message.text ?? '').trim()
  // 只取第一句；开头是“早。”这种太短的，连着下一句一起
  return /^[\s\S]{6,}?(?:[。！？!?\n]|\.(?=\s)|$)/.exec(text)?.[0].trim() ?? text
})

const markSeen = () => {
  const id = lastButlerMessage.value?.id
  if (!id || id === seenId.value) return
  seenId.value = id
  localStorage.setItem(seenKey(), id)
}

watch(
  planId,
  () => {
    seenId.value = localStorage.getItem(seenKey()) ?? ''
  },
  { immediate: true }
)

// 面板就在眼前时，来一条算看过一条
watch(
  () => [lastButlerMessage.value?.id, compact.value, sheetOpen.value] as const,
  () => {
    if (!compact.value || sheetOpen.value) markSeen()
  },
  { immediate: true }
)

// 手机上提示条占着气泡的位置：管家一开口，“记下了”那条就让位，不用等它自己消失。撤销在地图栏上一直有
watch(
  () => lastButlerMessage.value?.id,
  (id) => {
    if (!id || !snack.value?.canUndo) return
    if (compact.value && !sheetOpen.value && notes.value?.butler.proactive) snack.value = null
  }
)

// 气泡盖着清单，露一会儿就自己收起
const bubbleEl = ref<HTMLElement | null>(null)
let bubbleTimer = 0
let isBubblePressed = false

const pressBubble = (pressed: boolean) => {
  isBubblePressed = pressed
}

const foldBubble = () => {
  // 正按着，或者焦点在里面：过一秒再看
  if (isBubblePressed || bubbleEl.value?.contains(document.activeElement)) {
    bubbleTimer = window.setTimeout(foldBubble, 1000)
  } else {
    markSeen()
  }
}

watch(
  () => (bubbleText.value ? lastButlerMessage.value?.id : ''),
  (id) => {
    window.clearTimeout(bubbleTimer)
    isBubblePressed = false
    if (id) bubbleTimer = window.setTimeout(foldBubble, BUBBLE_MS)
  },
  { immediate: true }
)

// ============ 管家资料 ============

const profileOpen = ref(false)
const savingProfile = ref(false)
let backToSheet = false

const openProfile = () => {
  // 先收起底部面板，免得两层叠着；改完再打开
  backToSheet = sheetOpen.value
  void closeSheet()
  profileOpen.value = true
}

const saveProfile = async (patch: Partial<Omit<ButlerProfile, 'name_seed'>>) => {
  if (savingProfile.value) return
  savingProfile.value = true
  try {
    await updateProfile(patch)
    // 没存上时会弹提示，窗口留着，刚改的不会白改
    if (snack.value?.key === 'profileSaved') profileOpen.value = false
  } finally {
    savingProfile.value = false
  }
}

watch(profileOpen, (open) => {
  if (open || !backToSheet) return
  backToSheet = false
  if (compact.value) void openSheet()
})

// 草稿是上一位管家的，换了行程就不能再存
watch(planId, () => {
  backToSheet = false
  profileOpen.value = false
})

// ============ 底部提示条 ============

const snackHeld = { hover: false, focus: false }
let snackTimer = 0
let snackLeft = SNACK_MS
let snackSince = 0

const pauseSnack = () => {
  if (!snackTimer) return
  window.clearTimeout(snackTimer)
  snackTimer = 0
  snackLeft -= Date.now() - snackSince
}

const runSnack = () => {
  if (snackTimer || !snack.value) return
  snackSince = Date.now()
  // 刚移开就消失会来不及反应，至少再留一秒
  snackTimer = window.setTimeout(() => {
    snackTimer = 0
    snack.value = null
  }, Math.max(1000, snackLeft))
}

const holdSnack = (by: 'hover' | 'focus', held: boolean) => {
  snackHeld[by] = held
  if (snackHeld.hover || snackHeld.focus) pauseSnack()
  else runSnack()
}

watch(
  () => snack.value?.id,
  () => {
    pauseSnack()
    snackHeld.hover = false
    snackHeld.focus = false
    snackLeft = SNACK_MS
    runSnack()
  },
  { immediate: true }
)

const panelEvents = {
  send,
  intent: onIntent,
  apply: applyProposal,
  dismiss: dismissProposal,
  undo,
  locate,
  'open-profile': openProfile,
}

// ============ 这趟走完了 ============

const visitedStops = computed(() => (view.value?.stops ?? []).filter((stop) => stop.status === 'visited'))

const walkedText = computed(() => {
  const meters = view.value ? routeLengthM(view.value) : 0
  return meters > 0 ? formatDistance(meters) : ''
})

const showFinish = ref(false)
const finishEl = ref<HTMLElement | null>(null)
let finishTimer = 0

/** 人最近一次自己滚页面、按键的时刻 */
let movedAt = 0
const MOVES = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
const noteMove = (event: Event) => {
  // 按下只认拖页面滚动条，那时点到的是整个文档
  if (event.type !== 'pointerdown' || event.target === document.documentElement) movedAt = performance.now()
}
MOVES.forEach((name) => window.addEventListener(name, noteMove, { capture: true, passive: true }))

/** since 之后自己滚过、按过键，或者正在写字 */
const isBusy = (since: number) => {
  const el = document.activeElement
  const isField = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
  // 刚在聊天里说完“去过了”，焦点还在空的输入框里，不算
  return movedAt > since || (isField && (el.value !== '' || !el.closest('.butler-panel')))
}

/** 不管滚到哪都亮出来，再把画面带过去；人正忙着就只插进去，不抢画面 */
const revealFinish = async (since: number) => {
  const busy = isBusy(since)
  showFinish.value = true
  await listRef.value?.unfoldAll()
  const card = finishEl.value
  if (!card || busy) return
  const isPast = card.getBoundingClientRect().top < parseFloat(getComputedStyle(card).scrollMarginTop)
  card.scrollIntoView({ block: isPast ? 'start' : 'nearest', behavior: smooth() })
}

watch(
  // 还没出发就都记完的，不算走完
  () => (view.value?.finished && view.value.phase !== 'before' ? view.value.planId : ''),
  (id) => {
    window.clearTimeout(finishTimer)
    showFinish.value = false
    if (!id) return
    if (settledPlan !== id) {
      showFinish.value = true
      return
    }
    const since = performance.now()
    finishTimer = window.setTimeout(() => void revealFinish(since), FINISH_DELAY_MS)
  },
  { immediate: true }
)

wanted.value = queryPlanId.value
void init(wanted.value || undefined)

onBeforeUnmount(() => {
  listRef.value?.saveEdits()
  window.clearTimeout(snackTimer)
  window.clearTimeout(finishTimer)
  window.clearTimeout(bubbleTimer)
  MOVES.forEach((name) => window.removeEventListener(name, noteMove, { capture: true }))
  if (sheetOpen.value) lockScroll(false)
})
</script>

<style scoped>
.poi-page {
  /* 固定导航的高度，和主题样式里的一致 */
  --poi-nav: 64px;
  min-height: 100vh;
  color: var(--trip-text);
  font-size: 14px;
  font-weight: 400;
  /* 点阵本的底纹，叠在站点的浅蓝底上 */
  background:
    radial-gradient(circle, rgba(5, 88, 176, 0.13) 1px, transparent 1.5px) 0 0 / 22px 22px,
    linear-gradient(180deg, #c5e0f2 0, #d7eaf5 420px, #e8eef3 100%);
}

.poi-main {
  max-width: 1288px;
  margin: 0 auto;
  padding: 88px 24px 64px;
}

/* 盖掉 global.css 给标题和段落定的字体、细字重 */
.poi-main :deep(:is(h1, h2, p)) {
  font-family: inherit;
}

.poi-main :deep(p) {
  font-weight: 400;
}

.poi-strip {
  margin-bottom: 14px;
}

.poi-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* ---------- 版面：≥1100 三栏 ---------- */

.poi-board {
  /* 首屏就要看得见聊天输入框：减去导航、管家那一排和留白 */
  --poi-pane-h: clamp(440px, calc(100vh - 280px), 800px);
  display: grid;
  grid-template-columns: clamp(340px, 31vw, 400px) minmax(0, 1fr) clamp(288px, 26vw, 328px);
  grid-template-rows: auto 1fr;
  grid-template-areas:
    'head map butler'
    'list map butler';
  gap: 16px 18px;
  align-items: start;
}

.poi-board > * {
  transition: opacity 0.15s ease;
}

/* 晚一点再变淡，很快就换好的时候不闪 */
.poi-board.is-switching > * {
  opacity: 0.45;
  pointer-events: none;
  transition-delay: 0.12s;
}

.poi-head {
  grid-area: head;
}

.poi-list-col {
  grid-area: list;
  min-width: 0;
}

.poi-map-col {
  grid-area: map;
}

.poi-butler-col {
  grid-area: butler;
}

.poi-map-col,
.poi-butler-col {
  position: sticky;
  top: 80px;
  min-width: 0;
  height: var(--poi-pane-h);
}

/* ---------- 标题区 ---------- */

.poi-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 16px;
  align-items: end;
  padding: 4px 6px 0;
}

.poi-head-title {
  margin: 0;
  color: var(--trip-ink);
  font-size: 27px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.poi-head-meta {
  display: flex;
  flex-wrap: wrap;
  grid-column: 1 / -1;
  gap: 0 12px;
  margin: 0;
  color: #45596e;
  font-size: 14px;
  line-height: 1.5;
}

.poi-head-phase {
  color: var(--trip-blue-700);
  font-weight: 700;
}

.poi-head-journal {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border: 1px solid #9cc3e2;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  color: var(--trip-blue-700);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.4;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.poi-head-journal:hover {
  background: #fff;
  border-color: var(--trip-blue-500);
}

.poi-head-journal:focus-visible {
  outline: 2px solid var(--trip-blue-600);
  outline-offset: 2px;
}

.poi-head-count {
  justify-self: end;
  color: #45596e;
  font-size: 19px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.poi-head-count strong {
  display: inline-block;
  color: var(--trip-ink);
  font-size: 44px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.poi-tick-enter-active,
.poi-tick-leave-active {
  transition: transform 0.14s ease, opacity 0.14s ease;
}

.poi-tick-enter-from {
  opacity: 0;
  transform: translateY(12px);
}

.poi-tick-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}

.poi-daybar {
  position: relative;
  grid-column: 1 / -1;
  display: flex;
  gap: 6px;
  margin: 6px -6px 0;
  padding: 2px 6px 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.poi-daybar::-webkit-scrollbar {
  display: none;
}

.poi-daybar-item {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  max-width: 96px;
  min-height: 48px;
  padding: 7px 10px 8px;
  color: #45596e;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
  background: rgba(255, 255, 255, 0.5);
  border: 0;
  border-radius: 12px;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.poi-daybar-item:hover {
  background: rgba(255, 255, 255, 0.8);
}

.poi-daybar-item.is-active {
  color: var(--trip-blue-700);
  font-weight: 800;
  background: #fff;
}

.poi-daybar-dots {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  max-width: 64px;
}

.poi-daybar-dots i {
  width: 8px;
  height: 8px;
  border: 1.5px solid #8fb9da;
  border-radius: 50%;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}

.poi-daybar-dots .is-visited {
  background: var(--trip-blue-600);
  border-color: var(--trip-blue-600);
}

.poi-daybar-dots .is-skipped {
  background: #c3cfda;
  border-color: #c3cfda;
}

/* ---------- 地图：像贴在本子上的一张照片 ---------- */

.poi-map-col {
  display: flex;
  flex-direction: column;
  padding: 10px;
  background: var(--trip-surface);
  border: 1px solid rgba(18, 82, 138, 0.1);
  border-radius: var(--trip-radius-lg);
}

.poi-map-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 10px;
  container-type: inline-size;
}

.poi-seg {
  flex: none;
  display: flex;
  padding: 3px;
  background: var(--trip-blue-050);
  border-radius: 11px;
}

.poi-seg-item {
  padding: 5px 13px;
  color: #45596e;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.poi-seg-item.is-active {
  color: var(--trip-blue-700);
  font-weight: 700;
  background: #fff;
}

.poi-map-day {
  display: flex;
  align-items: center;
  min-width: 0;
}

.poi-map-day-name {
  min-width: 0;
  overflow: hidden;
  color: var(--trip-ink);
  font-size: 14px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.poi-map-step {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 34px;
  padding: 0;
  color: var(--trip-blue-700);
  font-size: 12px;
  background: none;
  border: 0;
  border-radius: 9px;
  cursor: pointer;
}

.poi-map-step:hover:not(:disabled) {
  background: var(--trip-blue-050);
}

.poi-map-step:disabled {
  color: #b7c6d4;
  cursor: default;
}

/* 地图一直粘在眼前，撤销跟着它走；能撤的时候才亮 */
.poi-map-undo {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 34px;
  padding: 0 10px;
  color: var(--trip-blue-700);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
  background: var(--trip-blue-050);
  border: 0;
  border-radius: 9px;
  cursor: pointer;
  transition: color 0.16s ease, background-color 0.16s ease;
}

.poi-map-undo:hover:not(:disabled) {
  background: var(--trip-blue-100);
}

.poi-map-undo:disabled {
  color: #8fa3b5;
  background: none;
  cursor: default;
}

/* 三栏里最窄的时候，留地方给第几天 */
@container (max-width: 400px) {
  .poi-map-undo-text {
    display: none;
  }
}

.poi-map-box {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: #eef4f8;
  border-radius: 14px;
  isolation: isolate;
}

.poi-map-empty {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 16px;
  color: #45596e;
  font-size: 14px;
  line-height: 1.6;
  text-align: center;
  background: #eef4f8;
}

.poi-map-missing {
  margin: 8px 4px 0;
  color: #586d82;
  font-size: 13px;
  line-height: 1.4;
}

/* ---------- 这趟走完了 ---------- */

.poi-finish {
  margin-bottom: 14px;
  padding: 16px 18px 20px;
  background: var(--trip-surface);
  border: 1.5px dashed #9cc3e2;
  border-radius: var(--trip-radius-lg);
  /* 刚亮出来时从低 10px 的地方升上来，滚动按那时的位置算，补上才不会压在地图底下 */
  scroll-margin-top: calc(var(--poi-cover, 80px) + 10px);
  animation: poi-rise 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.poi-finish-title {
  margin: 0;
  color: var(--trip-ink);
  font-size: 20px;
  font-weight: 800;
  line-height: 1.3;
}

.poi-finish-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 16px;
  margin: 4px 0 0;
  color: var(--trip-text);
  font-size: 14px;
  line-height: 1.6;
}

.poi-finish-stamps {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 10px;
  margin-top: 14px;
}

@keyframes poi-rise {
  from { opacity: 0; transform: translateY(10px); }
}

/* ---------- 没有行程、没取到 ---------- */

.poi-notice {
  max-width: 460px;
  margin: 40px auto 0;
  padding: 36px 28px 32px;
  text-align: center;
  background: var(--trip-surface);
  border-radius: var(--trip-radius-lg);
}

.poi-notice-slots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  margin-bottom: 20px;
}

.poi-notice-slots > span:first-child,
.poi-notice-slots > span:last-child {
  width: 56px;
  height: 56px;
  border: 2px dashed #8fb9da;
  border-radius: 50%;
}

.poi-notice-title {
  margin: 0;
  color: var(--trip-ink);
  font-size: 23px;
  font-weight: 800;
  line-height: 1.35;
}

.poi-notice-text {
  margin: 10px 0 0;
  color: #45596e;
  font-size: 15px;
  line-height: 1.65;
}

.poi-notice-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 22px;
}

.poi-button {
  min-height: 44px;
  padding: 10px 22px;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
  background: var(--trip-blue-600);
  border: 0;
  border-radius: 13px;
  cursor: pointer;
}

.poi-button:hover {
  background: var(--trip-blue-700);
}

/* 比 --trip-orange-dark 再深一点，白字才看得清 */
.poi-button.is-primary {
  background: #c94f11;
}

.poi-button.is-primary:hover {
  background: #ab420c;
}

.poi-button.is-plain {
  color: var(--trip-blue-700);
  background: var(--trip-blue-050);
}

/* ---------- 骨架 ---------- */

.poi-sk {
  display: block;
  background: #dbe7f0;
  border-radius: 8px;
  animation: poi-breathe 1.3s ease-in-out infinite alternate;
}

.poi-sk-strip {
  display: flex;
  gap: 60px;
  padding: 20px 30px 58px;
}

.poi-sk-face {
  width: 58px;
  height: 58px;
  background: #b9d4e8;
  border-radius: 50%;
}

.poi-sk-title {
  width: 200px;
  height: 30px;
  background: #b9d4e8;
}

.poi-head .poi-sk-line {
  grid-column: 1 / -1;
  background: #b9d4e8;
}

.poi-sk-card {
  padding: 18px 16px;
  background: var(--trip-surface);
  border-radius: var(--trip-radius-lg);
}

.poi-sk-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
}

.poi-sk-stamp {
  flex: none;
  width: 56px;
  height: 56px;
  background: none;
  border: 2px dashed #c3d6e4;
  border-radius: 50%;
}

.poi-sk-text {
  flex: 1;
  display: grid;
  gap: 9px;
}

.poi-sk-name {
  width: 52%;
  height: 16px;
}

.poi-sk-line {
  width: 76%;
  height: 12px;
}

.poi-sk-fill {
  width: 100%;
  height: 100%;
  border-radius: 14px;
}

.poi-butler-col > .poi-sk-fill {
  border-radius: var(--trip-radius-lg);
}

@keyframes poi-breathe {
  from { opacity: 1; }
  to { opacity: 0.5; }
}

/* ---------- 底部提示条 ---------- */

.poi-snack-zone {
  position: fixed;
  right: 16px;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  left: 16px;
  z-index: 1060;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.poi-snack-zone.is-top {
  top: calc(16px + env(safe-area-inset-top, 0px));
  bottom: auto;
}

.poi-snack {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 520px;
  min-height: 48px;
  padding: 6px 8px 6px 18px;
  color: #fff;
  font-family: inherit;
  font-size: 15px;
  font-weight: 400;
  line-height: 1.45;
  background: #17324d;
  border-radius: 14px;
  box-shadow: var(--trip-shadow);
  pointer-events: auto;
}

.poi-snack-text {
  padding: 4px 10px 4px 0;
  overflow-wrap: anywhere;
}

.poi-snack-undo {
  flex: none;
  min-height: 36px;
  padding: 6px 12px;
  color: #a9d6ff;
  font-size: 15px;
  font-weight: 700;
  background: none;
  border: 0;
  border-radius: 9px;
  cursor: pointer;
}

.poi-snack-undo:hover {
  background: rgba(255, 255, 255, 0.12);
}

.poi-snack-enter-active,
.poi-snack-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.poi-snack-enter-from,
.poi-snack-leave-to {
  opacity: 0;
  transform: translateY(12px);
}

/* 新的一条直接顶掉旧的，不并排 */
.poi-snack-leave-active {
  position: absolute;
}

/* ---------- 手机：右下角的管家 ---------- */

.poi-dock {
  position: fixed;
  right: 14px;
  bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  /* 比弹窗低，弹窗打开时盖在遮罩下面 */
  z-index: 900;
  display: flex;
  align-items: flex-end;
  gap: 8px;
  max-width: calc(100vw - 28px);
  pointer-events: none;
}

.poi-dock > * {
  pointer-events: auto;
}

.poi-fab {
  flex: none;
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  padding: 0;
  background: #fff;
  border: 1.5px solid var(--trip-blue-100);
  border-radius: 50%;
  box-shadow: var(--trip-shadow);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.poi-fab:active {
  transform: scale(0.95);
}

.poi-bubble {
  display: flex;
  align-items: flex-start;
  /* 左边留出章位那一列，点得到 */
  max-width: min(272px, calc(100vw - 186px));
  margin-bottom: 10px;
  background: #fff;
  border: 1.5px solid var(--trip-blue-100);
  border-radius: 16px 16px 4px 16px;
  box-shadow: var(--trip-shadow-soft);
  transform-origin: 100% 100%;
}

.poi-bubble-text {
  display: -webkit-box;
  flex: 1;
  min-width: 0;
  margin: 10px 0 10px 14px;
  padding: 0;
  overflow: hidden;
  color: var(--trip-ink);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.45;
  text-align: left;
  background: none;
  border: 0;
  cursor: pointer;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.poi-bubble-close,
.poi-sheet-close {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 40px;
  padding: 0;
  color: #5f7488;
  font-size: 12px;
  background: none;
  border: 0;
  border-radius: 12px;
  cursor: pointer;
}

.poi-bubble-enter-active,
.poi-bubble-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.poi-bubble-enter-from,
.poi-bubble-leave-to {
  opacity: 0;
  transform: scale(0.85);
}

.poi-sheet {
  position: fixed;
  inset: 0;
  z-index: 1040;
}

.poi-sheet-mask {
  position: absolute;
  inset: 0;
  background: rgba(10, 32, 54, 0.42);
  transition: opacity 0.24s ease;
  touch-action: none;
}

.poi-sheet-body {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  height: min(82vh, 720px);
  height: min(82dvh, 720px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  overflow: hidden;
  background: #fff;
  border-radius: 22px 22px 0 0;
  outline: none;
  transform: translateY(var(--poi-sheet-y, 0));
  transition: transform 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.poi-sheet-body.is-dragging {
  transition: none;
}

.poi-sheet-grip {
  flex: none;
  height: 40px;
  cursor: grab;
  touch-action: none;
}

.poi-sheet-grip::before {
  content: '';
  display: block;
  width: 44px;
  height: 5px;
  margin: 0 auto;
  background: #bfd0de;
  border-radius: 999px;
  transform: translateY(10px);
}

.poi-sheet-close {
  position: absolute;
  top: 2px;
  right: 6px;
  z-index: 2;
  width: 44px;
  font-size: 15px;
}

.poi-sheet-body .poi-sheet-panel {
  flex: 1;
  width: 100%;
  height: auto;
  min-height: 0;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}

.poi-sheet-enter-from .poi-sheet-mask,
.poi-sheet-leave-to .poi-sheet-mask {
  opacity: 0;
}

.poi-sheet-enter-from .poi-sheet-body,
.poi-sheet-leave-to .poi-sheet-body {
  transform: translateY(100%);
}

.poi-daybar-item:focus-visible,
.poi-seg-item:focus-visible,
.poi-map-step:focus-visible,
.poi-map-undo:focus-visible,
.poi-button:focus-visible,
.poi-fab:focus-visible,
.poi-bubble-text:focus-visible,
.poi-bubble-close:focus-visible,
.poi-sheet-close:focus-visible {
  outline: 2px solid var(--trip-blue-600);
  outline-offset: 2px;
}

.poi-snack-undo:focus-visible {
  outline: 2px solid #a9d6ff;
}

/* ---------- 861–1099：左边地图和清单，右边管家 ---------- */

@media (max-width: 1099.98px) {
  .poi-page {
    --poi-map-h: clamp(220px, 36vh, 320px);
    /* 导航加地图盖住多高，清单滚动时按它留边 */
    --poi-cover: calc(var(--poi-nav) + var(--poi-map-h) + 18px);
  }

  .poi-board {
    grid-template-columns: minmax(0, 1fr) 300px;
    grid-template-areas:
      'head butler'
      'list butler';
  }

  /* 和清单放在同一格：只能在自己那一格里粘，这样才跟得到清单末尾。清单上面空出它的高度 */
  .poi-map-col {
    grid-area: list;
    top: calc(var(--poi-nav) + 8px);
    z-index: 10;
    height: var(--poi-map-h);
    /* 清单从底下滑过时，四周不露边 */
    box-shadow: 0 0 0 9px #dbeaf4;
  }

  .poi-list-col {
    margin-top: calc(var(--poi-map-h) + 12px);
  }

  .poi-daybar-item {
    flex-grow: 0;
  }
}

/* ---------- ≤860：单列 ---------- */

@media (max-width: 860px) {
  .poi-page {
    --poi-nav: 100px;
    --poi-map-h: 200px;
  }

  /* 底部留出头像的位置，最后一行不会被挡住 */
  .poi-main {
    padding: calc(var(--poi-nav) + 4px) 16px 116px;
  }

  .poi-main > .poi-strip {
    max-width: none;
    margin: 0 -16px 4px;
    padding-right: 12px;
    padding-left: 12px;
  }

  .poi-sk-strip {
    padding: 4px 30px 26px;
  }

  .poi-board {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'head'
      'list';
    gap: 10px;
  }

  .poi-head {
    gap: 0 12px;
    padding: 0 2px;
  }

  .poi-head-title {
    font-size: 21px;
  }

  .poi-head-meta {
    font-size: 13px;
  }

  .poi-head-count {
    font-size: 16px;
  }

  .poi-head-count strong {
    font-size: 28px;
  }

  .poi-daybar {
    margin-top: 4px;
  }

  .poi-daybar-item {
    gap: 4px;
    min-height: 40px;
    padding: 4px 9px 6px;
  }

  /* 左右顶到头，粘住时和导航连成一块 */
  .poi-map-col {
    top: var(--poi-nav);
    margin: 0 -16px;
    padding: 6px 10px 8px;
    border: 0;
    border-radius: 0 0 18px 18px;
    box-shadow: 0 6px 14px rgba(18, 82, 138, 0.1);
  }

  .poi-map-bar {
    gap: 6px;
    padding-bottom: 6px;
  }

  .poi-seg {
    padding: 2px;
  }

  .poi-seg-item {
    padding: 4px 10px;
  }

  .poi-map-step {
    width: 40px;
    height: 32px;
  }

  .poi-map-undo {
    width: 40px;
    height: 32px;
    padding: 0;
    font-size: 15px;
  }

  /* 看着和旁边一样高，按得到的地方有 40 */
  .poi-map-undo::after {
    content: '';
    position: absolute;
    inset: -4px 0;
  }

  .poi-map-undo-text {
    display: none;
  }

  .poi-finish {
    scroll-margin-bottom: 104px;
  }

  .poi-map-missing {
    margin: 2px 0 -4px;
    font-size: 11px;
  }

  .poi-notice {
    margin-top: 20px;
    padding: 30px 20px 26px;
  }

  /* 提示条占气泡的位置：左边让开章位，右边让开头像 */
  .poi-snack-zone:not(.is-top) {
    right: 86px;
    left: 100px;
    justify-content: flex-end;
  }

  .poi-snack {
    padding-left: 14px;
    font-size: 14px;
  }
}

/* 这一段宽度的导航高一点 */
@media (min-width: 769px) and (max-width: 860px) {
  .poi-page {
    --poi-nav: 108px;
  }
}

/* 触屏上在清单里打字：键盘已经占了半屏，地图先不粘 */
@media (max-width: 1099.98px) and (hover: none) {
  .poi-list-col:has(textarea:focus, input:focus) ~ .poi-map-col {
    position: static;
  }
}

/* 横着拿手机：地图再粘着就没地方看清单了 */
@media (max-width: 1099.98px) and (max-height: 560px) {
  .poi-page {
    --poi-cover: calc(var(--poi-nav) + 8px);
  }

  .poi-map-col {
    position: static;
  }
}
</style>
