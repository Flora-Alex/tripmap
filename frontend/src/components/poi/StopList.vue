<template>
  <div ref="rootEl" class="poi-list" :class="{ 'is-sorting': dragId !== null }">
    <section
      v-for="day in view.days"
      :key="day.index"
      :data-day-index="day.index"
      class="poi-day"
      :class="{ 'is-active': day.index === activeDay, 'is-folded': isFolded(day) }"
    >
      <header class="poi-day-head">
        <h2 class="poi-day-heading">
          <button
            type="button"
            class="poi-day-pick"
            :aria-pressed="canFold(day) ? undefined : day.index === activeDay"
            :aria-expanded="canFold(day) ? !isFolded(day) : undefined"
            @click="onDayHead(day)"
          >
            <span class="poi-day-tile" aria-hidden="true">
              <span class="poi-day-tile-week">{{ formatDay(day.date, locale, { weekday: 'short' }) }}</span>
              <span class="poi-day-tile-num">{{ dayOfMonth(day) }}</span>
            </span>
            <span class="poi-day-text">
              <span class="poi-day-name">
                {{ t('common.dayNumber', { day: day.index + 1 }) }}
                <span v-if="day.index === view.todayIndex" class="poi-day-today">{{ t('poi.day.today') }}</span>
              </span>
              <span class="poi-day-sub">{{ isFolded(day) ? day.city : daySubtitle(day) }}</span>
            </span>
          </button>
        </h2>
        <div v-if="isFolded(day)" class="poi-day-minis" aria-hidden="true" inert>
          <span v-for="stop in day.stops" :key="stop.id">
            <StampSlot class="poi-day-mini" :stop="stop" :burst="false" :big="false" />
          </span>
        </div>
        <div v-if="day.stops.length" class="poi-day-side">
          <span v-if="day.done && !isFolded(day)" class="poi-day-seal">{{ t('poi.day.done') }}</span>
          <span class="poi-day-count">{{ day.visited }} / {{ day.stops.length }}</span>
          <button v-if="todoOf(day).length" type="button" class="poi-text-button" @click="emit('visit-day', day.index)">
            {{ t('poi.day.visitAll') }}
          </button>
        </div>
        <DownOutlined v-if="canFold(day)" class="poi-day-caret" aria-hidden="true" />
      </header>

      <p v-if="day.isTransfer && day.stops.length && !isFolded(day)" class="poi-day-transfer">
        <SwapRightOutlined aria-hidden="true" />
        <span>{{ day.transferInfo || t('poi.day.transfer') }}</span>
      </p>

      <ol v-if="day.stops.length && !isFolded(day)" class="poi-rows">
        <li
          v-for="stop in day.stops"
          :key="stop.id"
          :data-stop-id="stop.id"
          class="poi-row"
          :class="{
            'is-next': stop.id === view.next?.id,
            'is-selected': stop.id === selectedId,
            'is-skipped': stop.status === 'skipped',
            'is-dragging': stop.id === dragId,
            'is-menu-open': stop.id === menu?.id,
          }"
          @click="emit('select', stop.id)"
        >
          <StampSlot
            class="poi-row-stamp"
            :stop="stop"
            :burst="burst !== null && burst.ids.includes(stop.id)"
            :big="burst !== null && burst.big && burst.ids[burst.ids.length - 1] === stop.id"
            @stamp="emit('visit', stop.id)"
          />

          <div class="poi-row-body">
            <div class="poi-row-top">
              <!-- 点名字就是选中这一行，由 li 上的 click 统一处理 -->
              <button type="button" class="poi-row-name">{{ stop.name }}</button>
              <span v-if="stop.id === view.next?.id" class="poi-row-next">{{ t('poi.stop.next') }}</span>
            </div>
            <p class="poi-row-meta">{{ stopMeta(stop) }}</p>

            <p v-if="stop.status === 'todo' && stop.description" class="poi-row-desc" :title="stop.description">
              {{ stop.description }}
            </p>
            <p v-if="stop.status === 'todo' && stop.reservation" class="poi-row-reserve">
              <strong>{{ t('poi.stop.reserve') }}</strong>
              {{ stop.reservationTips || t('poi.stop.reserveHint') }}
            </p>

            <template v-if="stop.record && stop.status === 'visited'">
              <form
                v-if="whenEdit && whenEdit.id === stop.id"
                class="poi-when-form"
                @submit.prevent="closeWhen(stop.id, true)"
                @focusout="onWhenFocusOut"
                @keydown.esc.stop.prevent="closeWhen(stop.id, false)"
                @click.stop
              >
                <input
                  v-model="whenEdit.date"
                  type="date"
                  class="poi-input"
                  :max="today()"
                  :aria-label="t('poi.stop.date')"
                />
                <input v-model="whenEdit.time" type="time" class="poi-input" :aria-label="t('poi.stop.time')" />
                <!-- mousedown.prevent：Safari 点按钮会先让输入框失焦，表单提前收掉就点不到了 -->
                <button type="submit" class="poi-text-button" @mousedown.prevent>{{ t('poi.stop.ok') }}</button>
                <button
                  v-if="whenEdit.time"
                  type="button"
                  class="poi-text-button is-quiet"
                  @mousedown.prevent
                  @click="clearTime"
                >
                  {{ t('poi.stop.clearTime') }}
                </button>
              </form>
              <button
                v-else
                type="button"
                class="poi-when"
                :title="t('poi.stop.editWhen')"
                @click.stop="openWhen(stop)"
              >
                {{ formatDay(stop.record.date, locale, { month: 'short', day: 'numeric' }) }}
                <span :class="{ 'poi-when-blank': !stop.record.time }">
                  {{ stop.record.time || t('poi.stop.noTime') }}
                </span>
              </button>
            </template>

            <template v-if="stop.record">
              <div v-if="noteEdit && noteEdit.id === stop.id" class="poi-note-form" @click.stop>
                <textarea
                  v-model="noteEdit.text"
                  class="poi-input poi-note-input"
                  rows="2"
                  :maxlength="NOTE_MAX"
                  :placeholder="t('poi.stop.notePlaceholder')"
                  :aria-label="t('poi.stop.note', { name: stop.name })"
                  @blur="onNoteBlur"
                  @keydown.enter="onNoteEnter($event, stop.id)"
                  @keydown.esc.stop.prevent="$event.isComposing || $event.keyCode === 229 || closeNote(stop.id, false)"
                />
                <span class="poi-note-count">{{ noteEdit.text.length }} / {{ NOTE_MAX }}</span>
              </div>
              <button
                v-else
                type="button"
                class="poi-note"
                :class="{ 'is-blank': !stop.record.note }"
                @click.stop="openNote(stop)"
              >
                {{ stop.record.note || t('poi.stop.addNote') }}
              </button>
            </template>
          </div>

          <div class="poi-row-side" :data-menu-for="stop.id" @click.stop>
            <button
              type="button"
              class="poi-icon-button poi-more"
              aria-haspopup="menu"
              :aria-expanded="menu?.id === stop.id"
              :aria-label="t('poi.menu.open', { name: stop.name })"
              @click="toggleMenu(stop, $event)"
            >
              <MoreOutlined />
            </button>
            <button
              v-if="stop.status === 'todo' && todoOf(day).length > 1"
              type="button"
              class="poi-icon-button poi-handle"
              :title="t('poi.stop.drag')"
              :aria-label="t('poi.stop.dragLabel', { name: stop.name })"
              @pointerdown="startDrag($event, day, stop)"
              @keydown.up.prevent="nudge(stop, -1)"
              @keydown.down.prevent="nudge(stop, 1)"
            >
              <HolderOutlined />
            </button>

            <div
              v-if="menu && menu.id === stop.id"
              class="poi-menu"
              :class="{ 'is-up': menu.up }"
              :style="{ maxHeight: `${menu.room}px` }"
              role="menu"
              :aria-label="stop.name"
              @keydown="onMenuKeydown"
            >
              <button
                v-for="item in menuItems"
                :key="item.key"
                type="button"
                role="menuitem"
                class="poi-menu-item"
                :disabled="item.disabled"
                @click="runMenu(item)"
              >
                {{ item.label }}
              </button>
              <template v-if="menuDays.length">
                <p class="poi-menu-title" role="presentation">{{ t('poi.menu.moveTo') }}</p>
                <button
                  v-for="item in menuDays"
                  :key="item.key"
                  type="button"
                  role="menuitem"
                  class="poi-menu-item"
                  @click="runMenu(item)"
                >
                  {{ item.label }}
                  <span class="poi-menu-note">{{ item.note }}</span>
                </button>
              </template>
            </div>
          </div>
        </li>
      </ol>

      <p v-else-if="!day.stops.length" class="poi-day-empty">
        {{ day.isTransfer ? t('poi.day.transferEmpty') : t('poi.day.empty') }}
        <span v-if="day.isTransfer && day.transferInfo">{{ day.transferInfo }}</span>
      </p>

      <footer v-if="canTidy(day)" class="poi-day-foot">
        <button type="button" class="poi-text-button" @click="emit('ask-tidy', day.index)">
          {{ t('poi.day.tidy') }}
        </button>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DownOutlined, HolderOutlined, MoreOutlined, SwapRightOutlined } from '@ant-design/icons-vue'
import StampSlot from '@/components/poi/StampSlot.vue'
import { formatDay, localDate, parseDay } from '@/butler/view'
import type { DayView, StopId, StopView, TripView } from '@/types/butler'

interface EditPatch {
  date?: string
  time?: string | null
  note?: string
}

const props = defineProps<{
  view: TripView
  activeDay: number
  selectedId: StopId | null
  stamped: { ids: StopId[]; big: boolean; at: number } | null
}>()

const emit = defineEmits<{
  (e: 'visit', id: StopId): void
  (e: 'skip', id: StopId): void
  (e: 'reset', id: StopId): void
  (e: 'edit', id: StopId, patch: EditPatch): void
  (e: 'reorder', day: number, ids: StopId[]): void
  (e: 'move', id: StopId, toDay: number): void
  (e: 'visit-day', day: number): void
  (e: 'select', id: StopId): void
  (e: 'locate', id: StopId): void
  (e: 'update:activeDay', day: number): void
  (e: 'ask-tidy', day: number): void
}>()

const { t, locale } = useI18n()

const NOTE_MAX = 200
const BURST_MS = 1800
const SETTLE_MS = 170
/** 输入框失焦后晚一点再收：马上收，下面的行会往上跳，正要点的“盖章”就点空了 */
const COLLAPSE_MS = 200
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

const rootEl = ref<HTMLElement | null>(null)

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** 固定导航（窄屏上还有粘住的地图）盖到哪里，和滚动时留的边是同一个数 */
const coverBottom = () => (rootEl.value ? parseFloat(getComputedStyle(rootEl.value).scrollMarginTop) : 0)

const findStop = (id: StopId) => props.view.stops.find((stop) => stop.id === id)
const todoOf = (day: DayView) => day.stops.filter((stop) => stop.status === 'todo')
const canTidy = (day: DayView) => todoOf(day).filter((stop) => stop.location).length >= 3
/** 按编号现查，不存元素表：景点会在两天之间搬家，存着容易留下旧的 */
const rowEl = (id: StopId) => rootEl.value?.querySelector<HTMLElement>(`[data-stop-id="${id}"]`) ?? null
const dayEl = (index: number) => rootEl.value?.querySelector<HTMLElement>(`[data-day-index="${index}"]`) ?? null

// ============ 文字 ============

const today = () => localDate(new Date())
const dayOfMonth = (day: DayView) => parseDay(day.date)?.getDate() ?? day.index + 1

const daySubtitle = (day: DayView) =>
  [
    formatDay(day.date, locale.value, { month: 'short', day: 'numeric' }),
    day.city,
    day.isTransfer ? t('poi.day.transfer') : '',
  ]
    .filter(Boolean)
    .join(' · ')

const durationText = (minutes: number) => {
  if (!(minutes > 0)) return ''
  return minutes >= 60 && minutes % 30 === 0
    ? t('poi.stop.hours', { n: minutes / 60 })
    : t('poi.stop.minutes', { n: minutes })
}

const stopMeta = (stop: StopView) =>
  [stop.label, stop.category, durationText(stop.duration)].filter(Boolean).join(' · ')

// ============ 走完的日子收成票根 ============

/** 收哪几天只在打开时定，之后听用户的：刚走完的那天不会自己收起来，眼前的行不会跳走 */
const folded = reactive(new Set<number>())
const canFold = (day: DayView) => day.done && day.index !== props.view.todayIndex
const isFolded = (day: DayView) => folded.has(day.index) && canFold(day)

if (!props.view.finished) {
  for (const day of props.view.days) {
    if (canFold(day) && day.index !== props.activeDay) folded.add(day.index)
  }
}

watch(() => props.activeDay, (index) => folded.delete(index))

const onDayHead = async (day: DayView) => {
  if (!canFold(day)) {
    emit('update:activeDay', day.index)
    return
  }
  const el = dayEl(day.index)
  const from = el?.offsetHeight ?? 0
  if (folded.delete(day.index)) emit('update:activeDay', day.index)
  else folded.add(day.index)
  await nextTick()
  if (!el || reduceMotion()) return
  el.getAnimations().forEach((animation) => animation.cancel())
  el.style.overflow = 'hidden'
  const slide = el.animate([{ height: `${from}px` }, { height: `${el.offsetHeight}px` }], { duration: 240, easing: EASE })
  slide.onfinish = () => {
    el.style.overflow = ''
  }
}

// ============ 盖章 ============

const burst = ref<{ ids: StopId[]; big: boolean } | null>(null)
let burstTimer = 0

watch(
  () => props.stamped,
  (value) => {
    window.clearTimeout(burstTimer)
    burst.value = value ? { ids: value.ids, big: value.big } : null
    if (value) {
      burstTimer = window.setTimeout(() => {
        burst.value = null
      }, BURST_MS)
    }
  }
)

// ============ 就地改日期时间、备注 ============

const whenEdit = ref<{ id: StopId; date: string; time: string } | null>(null)
const noteEdit = ref<{ id: StopId; text: string } | null>(null)

const focusIn = async (id: StopId, selector: string) => {
  await nextTick()
  rowEl(id)?.querySelector<HTMLElement>(selector)?.focus()
}

const openWhen = (stop: StopView) => {
  if (!stop.record) return
  saveWhen()
  const time = stop.record.time ?? ''
  whenEdit.value = { id: stop.id, date: stop.record.date, time }
  // 没记几点的，多半就是来补时间的
  void focusIn(stop.id, time ? 'input[type="date"]' : 'input[type="time"]')
}

const clearTime = () => {
  if (whenEdit.value) whenEdit.value.time = ''
}

const saveWhen = () => {
  const draft = whenEdit.value
  if (!draft) return
  // 还没到的日子不算去过；手打的日期不受 max 限制，这里再挡一次
  const date = draft.date <= today() ? draft.date : undefined
  emit('edit', draft.id, { date, time: draft.time || null })
}

const closeWhen = (id: StopId, save: boolean) => {
  if (save) saveWhen()
  whenEdit.value = null
  void focusIn(id, '.poi-when')
}

const onWhenFocusOut = (event: FocusEvent) => {
  const form = event.currentTarget as HTMLElement
  const draft = whenEdit.value
  const isLeft = () => whenEdit.value === draft && form.isConnected && !form.contains(document.activeElement)
  // 等焦点落定再看：从日期跳到时间不算离开
  window.setTimeout(() => {
    if (isLeft()) saveWhen()
  }, 0)
  window.setTimeout(() => {
    if (isLeft()) whenEdit.value = null
  }, COLLAPSE_MS)
}

const openNote = (stop: StopView) => {
  if (!stop.record) return
  noteEdit.value = { id: stop.id, text: stop.record.note }
  void focusIn(stop.id, 'textarea')
}

// 有没有变、去空白、截长度，都由 useButlerTrip.edit 管
const saveNote = () => {
  if (noteEdit.value) emit('edit', noteEdit.value.id, { note: noteEdit.value.text })
}

const isWriting = (id: StopId) => rowEl(id)?.querySelector('textarea')?.matches(':focus') ?? false

const onNoteBlur = () => {
  const draft = noteEdit.value
  if (!draft) return
  saveNote()
  window.setTimeout(() => {
    if (noteEdit.value === draft && !isWriting(draft.id)) noteEdit.value = null
  }, COLLAPSE_MS)
}

/** 备注没存上：带着原文重新打开。正在写别的就不打扰 */
const reopenNote = (id: StopId, text: string) => {
  const other = noteEdit.value && noteEdit.value.id !== id
  if (!other && !isWriting(id) && findStop(id)?.record) noteEdit.value = { id, text }
}

/** 焦点还在框里就要离开这一页或换行程时，页面来要一次 */
const saveEdits = () => {
  saveWhen()
  saveNote()
}

const closeNote = (id: StopId, save: boolean) => {
  if (save) saveNote()
  noteEdit.value = null
  void focusIn(id, '.poi-note')
}

const onNoteEnter = (event: KeyboardEvent, id: StopId) => {
  // 输入法选词时的回车不算；Shift + 回车换行
  if (event.isComposing || event.keyCode === 229 || event.shiftKey) return
  event.preventDefault()
  closeNote(id, true)
}

// ============ 更多菜单 ============

interface MenuItem {
  key: string
  label: string
  note?: string
  disabled?: boolean
  run: () => void
}

const menu = ref<{ id: StopId; up: boolean; room: number } | null>(null)

const menuStop = computed(() => (menu.value ? findStop(menu.value.id) ?? null : null))

const menuItems = computed<MenuItem[]>(() => {
  const stop = menuStop.value
  if (!stop) return []
  const items: MenuItem[] = []
  if (stop.status !== 'skipped') {
    items.push({ key: 'skip', label: t('poi.menu.skip'), run: () => emit('skip', stop.id) })
  }
  if (stop.status === 'todo') {
    const todo = todoOf(props.view.days[stop.dayIndex])
    const at = todo.findIndex((item) => item.id === stop.id)
    items.push(
      { key: 'up', label: t('poi.menu.up'), disabled: at <= 0, run: () => nudge(stop, -1) },
      { key: 'down', label: t('poi.menu.down'), disabled: at >= todo.length - 1, run: () => nudge(stop, 1) }
    )
  } else {
    items.push({ key: 'reset', label: t('poi.menu.reset'), run: () => emit('reset', stop.id) })
  }
  if (stop.location) {
    items.push({ key: 'locate', label: t('poi.menu.locate'), run: () => emit('locate', stop.id) })
  }
  return items
})

const menuDays = computed<MenuItem[]>(() => {
  const stop = menuStop.value
  if (!stop || stop.status !== 'todo') return []
  return props.view.days
    .filter((day) => day.index !== stop.dayIndex)
    .map((day) => ({
      key: `day-${day.index}`,
      label: t('common.dayNumber', { day: day.index + 1 }),
      note: formatDay(day.date, locale.value, { month: 'short', day: 'numeric' }),
      run: () => emit('move', stop.id, day.index),
    }))
})

const menuButtons = () =>
  Array.from(rootEl.value?.querySelectorAll<HTMLButtonElement>('.poi-menu-item:not([disabled])') ?? [])

const closeMenu = (returnFocus = false) => {
  const id = menu.value?.id
  menu.value = null
  if (returnFocus && id) rowEl(id)?.querySelector<HTMLElement>('.poi-more')?.focus()
}

const toggleMenu = async (stop: StopView, event: MouseEvent) => {
  if (menu.value?.id === stop.id) {
    closeMenu()
    return
  }
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const below = window.innerHeight - rect.bottom
  const above = rect.top - coverBottom()
  const up = below < 300 && above > below
  menu.value = { id: stop.id, up, room: Math.max(160, Math.min(316, (up ? above : below) - 12)) }
  await nextTick()
  menuButtons()[0]?.focus({ preventScroll: true })
}

const runMenu = (item: MenuItem) => {
  closeMenu(true)
  item.run()
}

const onMenuKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Tab') {
    closeMenu()
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    closeMenu(true)
    return
  }
  const buttons = menuButtons()
  const at = buttons.findIndex((button) => button === document.activeElement)
  let next = -1
  if (event.key === 'ArrowDown') next = (at + 1) % buttons.length
  else if (event.key === 'ArrowUp') next = (at - 1 + buttons.length) % buttons.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = buttons.length - 1
  if (next < 0) return
  event.preventDefault()
  buttons[next]?.focus()
}

const onOutsidePointer = (event: PointerEvent) => {
  if (!menu.value) return
  const target = event.target
  if (target instanceof Element && target.closest(`[data-menu-for="${menu.value.id}"]`)) return
  closeMenu()
}

// ============ 换顺序 ============

interface SortRow {
  id: StopId
  todo: boolean
  el: HTMLElement
  top: number
  height: number
}

interface DragSession {
  day: number
  id: StopId
  rows: SortRow[]
  gap: number
  /** 在当天“待去”里的第几个 */
  from: number
  to: number
  startY: number
  pointerY: number
  startScroll: number
  /** 离上边缘多近时带着页面滚 */
  topEdge: number
  settling: boolean
}

const dragId = ref<StopId | null>(null)
let session: DragSession | null = null
let frame = 0
let settleTimer = 0

/** 只在待去的空位之间换，去过和没去成的留在原位，所以结果一定是当天全部编号的一个排列 */
const moveTodo = (items: { id: StopId; todo: boolean }[], from: number, to: number): StopId[] => {
  const todo = items.filter((item) => item.todo).map((item) => item.id)
  todo.splice(to, 0, ...todo.splice(from, 1))
  let used = 0
  return items.map((item) => (item.todo ? todo[used++] : item.id))
}

const nudge = async (stop: StopView, step: number) => {
  const day = props.view.days[stop.dayIndex]
  const todo = todoOf(day)
  const from = todo.findIndex((item) => item.id === stop.id)
  const to = from + step
  if (from < 0 || to < 0 || to >= todo.length) return
  // 用方向键连着挪时，焦点要跟着这一行走
  const focused = document.activeElement
  const inRow = focused instanceof HTMLElement && rowEl(stop.id)?.contains(focused) ? focused : null
  emit(
    'reorder',
    day.index,
    moveTodo(day.stops.map((item) => ({ id: item.id, todo: item.status === 'todo' })), from, to)
  )
  await nextTick()
  inRow?.focus({ preventScroll: true })
  void reveal(stop.id)
}

const startDrag = (event: PointerEvent, day: DayView, stop: StopView) => {
  if (session || event.button !== 0 || !event.isPrimary) return
  const rows: SortRow[] = []
  for (const item of day.stops) {
    const el = rowEl(item.id)
    if (!el) return
    rows.push({ id: item.id, todo: item.status === 'todo', el, top: el.offsetTop, height: el.offsetHeight })
  }
  const from = rows.filter((row) => row.todo).findIndex((row) => row.id === stop.id)
  if (from < 0) return

  event.preventDefault()
  closeMenu()
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  session = {
    day: day.index,
    id: stop.id,
    rows,
    gap: rows.length > 1 ? rows[1].top - rows[0].top - rows[0].height : 0,
    from,
    to: from,
    startY: event.clientY,
    pointerY: event.clientY,
    startScroll: window.scrollY,
    topEdge: coverBottom() + 40,
    settling: false,
  }
  dragId.value = stop.id
  // 过渡写在行内：松手后和 transform 一起清掉，不会多滑一次
  for (const row of rows) {
    row.el.style.transition = row.id === stop.id ? 'none' : `transform 160ms ${EASE}`
  }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragDrop)
  window.addEventListener('pointercancel', onDragCancel)
  window.addEventListener('keydown', onDragKeydown, true)
  frame = window.requestAnimationFrame(dragTick)
}

const onDragMove = (event: PointerEvent) => {
  if (session && event.isPrimary) session.pointerY = event.clientY
}
const onDragDrop = (event: PointerEvent) => {
  if (!session || !event.isPrimary) return
  session.pointerY = event.clientY
  followPointer(session)
  endDrag(true)
}
const onDragCancel = () => endDrag(false)
const onDragKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  endDrag(false)
}

const stopTracking = () => {
  window.cancelAnimationFrame(frame)
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragDrop)
  window.removeEventListener('pointercancel', onDragCancel)
  window.removeEventListener('keydown', onDragKeydown, true)
}

const dragTick = () => {
  if (!session || session.settling) return
  edgeScroll(session)
  followPointer(session)
  frame = window.requestAnimationFrame(dragTick)
}

/** 手指靠近上下边缘、而这一天还有没露出来的部分时，带着页面滚 */
const edgeScroll = (current: DragSession) => {
  const first = current.rows[0].el.parentElement?.getBoundingClientRect()
  if (!first) return
  const { topEdge } = current
  const bottomEdge = window.innerHeight - 72
  let speed = 0
  if (current.pointerY < topEdge && first.top < topEdge) {
    speed = -Math.min(16, (topEdge - current.pointerY) / 5)
  } else if (current.pointerY > bottomEdge && first.bottom > bottomEdge) {
    speed = Math.min(16, (current.pointerY - bottomEdge) / 5)
  }
  if (speed) window.scrollBy(0, speed)
}

/** 换成 to 这个顺序后，每一行该从原位挪开多少。行高不一样也对得上，松手时不会跳 */
const offsetsFor = (current: DragSession, to: number) => {
  const byId = new Map(current.rows.map((row) => [row.id, row]))
  const offsets = new Map<StopId, number>()
  let cursor = current.rows[0].top
  for (const id of moveTodo(current.rows, current.from, to)) {
    const row = byId.get(id)
    if (!row) continue
    offsets.set(id, cursor - row.top)
    cursor += row.height + current.gap
  }
  return offsets
}

const followPointer = (current: DragSession) => {
  const row = current.rows.find((item) => item.id === current.id)
  if (!row) return
  const first = current.rows[0]
  const last = current.rows[current.rows.length - 1]
  const raw = current.pointerY - current.startY + window.scrollY - current.startScroll
  const lowest = last.top + last.height - row.height - row.top
  const offset = Math.min(lowest + 10, Math.max(first.top - row.top - 10, raw))
  row.el.style.transform = `translateY(${offset}px)`

  const center = row.top + row.height / 2 + offset
  const to = current.rows.filter(
    (item) => item.todo && item.id !== row.id && item.top + item.height / 2 < center
  ).length
  if (to === current.to) return
  current.to = to
  const offsets = offsetsFor(current, to)
  for (const item of current.rows) {
    if (item.id !== row.id) item.el.style.transform = `translateY(${offsets.get(item.id) ?? 0}px)`
  }
}

const releaseDrag = () => {
  if (!session) return
  stopTracking()
  window.clearTimeout(settleTimer)
  for (const row of session.rows) {
    row.el.style.transform = ''
    row.el.style.transition = ''
  }
  session = null
  dragId.value = null
}

const endDrag = (commit: boolean) => {
  const current = session
  if (!current || current.settling) return
  stopTracking()
  current.settling = true
  const to = commit ? current.to : current.from
  const offsets = offsetsFor(current, to)
  for (const row of current.rows) {
    row.el.style.transition = `transform 160ms ${EASE}`
    row.el.style.transform = `translateY(${offsets.get(row.id) ?? 0}px)`
  }

  settleTimer = window.setTimeout(
    async () => {
      if (to !== current.from) emit('reorder', current.day, moveTodo(current.rows, current.from, to))
      await nextTick()
      releaseDrag()
    },
    reduceMotion() ? 0 : SETTLE_MS
  )
}

const allRows = () => Array.from(rootEl.value?.querySelectorAll<HTMLElement>('[data-stop-id]') ?? [])
const rowTops = () => new Map(allRows().map((el) => [el.dataset.stopId ?? '', el.getBoundingClientRect().top]))

/** 顺序变了以后，让每一行从旧位置滑到新位置 */
const glide = (tops: Map<string, number>) => {
  if (reduceMotion()) return
  const list = allRows()
  list.forEach((el) => el.getAnimations().forEach((animation) => animation.cancel()))
  const deltas = list.map((el) => {
    const old = tops.get(el.dataset.stopId ?? '')
    return old === undefined ? 0 : old - el.getBoundingClientRect().top
  })
  list.forEach((el, index) => {
    if (Math.abs(deltas[index]) < 1) return
    el.animate([{ transform: `translateY(${deltas[index]}px)` }, { transform: 'none' }], {
      duration: 240,
      easing: EASE,
    })
  })
}

// 重排、挪天、撤销、失败退回，都走这里滑过去。
// 侦听器在改 DOM 之前跑，先记旧位置，等改完再比。
watch(
  () => props.view.days.map((day) => day.stops.map((stop) => stop.id).join()).join('|'),
  async () => {
    const tops = rowTops()
    if (session && !session.settling) stopTracking()
    await nextTick()
    releaseDrag()
    glide(tops)
  }
)

// ============ 滚到可见处 ============

const reveal = async (id: StopId) => {
  if (folded.delete(findStop(id)?.dayIndex ?? -1)) await nextTick()
  // nearest：已经看得见就不滚，上下留白由 scroll-margin 给
  rowEl(id)?.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' })
}

const revealDay = async (index: number, takeFocus = false) => {
  if (folded.delete(index)) await nextTick()
  const el = dayEl(index)
  if (!el) return
  if (takeFocus) el.querySelector<HTMLElement>('.poi-day-pick')?.focus({ preventScroll: true })
  const top = el.getBoundingClientRect().top
  if (top >= coverBottom() && top < window.innerHeight * 0.6) return
  el.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' })
}

/** 前面的日子太多或没记完，要盖的第一枚章落在第一屏外时，直接翻到那天 */
const revealTodo = () => {
  const stop = props.view.days[props.activeDay]?.stops.find((item) => item.status === 'todo')
  const slot = stop && rowEl(stop.id)?.querySelector('.poi-row-stamp')
  if (slot && slot.getBoundingClientRect().bottom > window.innerHeight) {
    dayEl(props.activeDay)?.scrollIntoView({ block: 'start' })
  }
}

/**
 * 全部展开，页面同时在清单上面插进“走完了”。
 * 清单开头已经滚过去，或者正在改备注、时间时，眼前那一天（那一行）留在原处，不往下跳
 */
const unfoldAll = async () => {
  const cover = coverBottom()
  const editing = noteEdit.value ?? whenEdit.value
  const isPast = rootEl.value !== null && rootEl.value.getBoundingClientRect().top < cover
  let anchor = editing ? rowEl(editing.id) : null
  if (!editing && isPast) {
    const shown = props.view.days.map((day) => dayEl(day.index))
    anchor = shown.find((el) => el !== null && el.getBoundingClientRect().bottom > cover) ?? null
  }
  const top = anchor?.getBoundingClientRect().top ?? 0
  folded.clear()
  await nextTick()
  if (anchor?.isConnected) window.scrollBy(0, anchor.getBoundingClientRect().top - top)
}

defineExpose({ reveal, revealDay, revealTodo, unfoldAll, saveEdits, reopenNote })

onMounted(() => document.addEventListener('pointerdown', onOutsidePointer))

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutsidePointer)
  window.clearTimeout(burstTimer)
  releaseDrag()
  // 草稿已经由 saveEdits 交出去了；拆输入框时可能再触发一次失焦，那时外面已经是另一条行程
  whenEdit.value = null
  noteEdit.value = null
})
</script>

<style scoped>
.poi-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* --poi-cover 由页面给：导航和粘住的地图一共盖住多高 */
.poi-list,
.poi-day,
.poi-row {
  scroll-margin-top: var(--poi-cover, 80px);
}

.poi-list.is-sorting {
  user-select: none;
  -webkit-user-select: none;
}

/* ---------- 一天 ---------- */

.poi-day {
  padding: 14px 10px 10px;
  background: var(--trip-surface);
  border: 1px solid rgba(18, 82, 138, 0.1);
  border-radius: var(--trip-radius-lg);
}

.poi-day.is-active {
  border-color: var(--trip-blue-300);
}

.poi-day-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 6px 12px;
  border-bottom: 1.5px dashed var(--trip-line);
}

.poi-day-heading {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.4;
}

.poi-day-pick {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 0;
  color: inherit;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 12px;
  cursor: pointer;
}

/* 整条标题都能点；右边的“这天都去了”浮在它上面 */
.poi-day-pick::after {
  content: '';
  position: absolute;
  inset: 0;
}

/* 撕下来的一页日历 */
.poi-day-tile {
  flex: none;
  display: flex;
  flex-direction: column;
  width: 46px;
  overflow: hidden;
  text-align: center;
  background: #fff;
  border: 1.5px solid #b9cfe0;
  border-radius: 10px;
  transition: border-color 0.18s ease;
}

.poi-day-tile-week {
  padding: 1px 0 2px;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.35;
  background: #8aa6bd;
  transition: background-color 0.18s ease;
}

.poi-day-tile-num {
  padding: 2px 0 3px;
  color: var(--trip-ink);
  font-size: 21px;
  font-weight: 800;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.poi-day.is-active .poi-day-tile {
  border-color: var(--trip-blue-600);
}

.poi-day.is-active .poi-day-tile-week {
  background: var(--trip-blue-600);
}

.poi-day-text {
  min-width: 0;
}

.poi-day-name {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--trip-ink);
  font-size: 17px;
  font-weight: 800;
}

.poi-day-today {
  padding: 1px 8px;
  color: var(--trip-blue-700);
  font-size: 12px;
  font-weight: 700;
  background: var(--trip-blue-050);
  border-radius: 999px;
}

.poi-day-sub {
  display: block;
  margin-top: 1px;
  color: #586d82;
  font-size: 13px;
}

.poi-day-side {
  position: relative;
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  pointer-events: none;
}

.poi-day-side > .poi-text-button {
  pointer-events: auto;
}

.poi-day-caret {
  flex: none;
  color: #6b7f94;
  font-size: 11px;
  transform: rotate(180deg);
  transition: transform 0.24s ease;
  pointer-events: none;
}

.poi-day-count {
  color: var(--trip-ink);
  font-size: 16px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.poi-day-seal {
  padding: 0 7px;
  color: var(--trip-blue-700);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.6;
  border: 1.5px solid currentColor;
  border-radius: 5px;
  transform: rotate(-5deg);
}

.poi-day-transfer {
  display: flex;
  gap: 8px;
  margin: 10px 6px 2px;
  color: #586d82;
  font-size: 13px;
  line-height: 1.55;
}

.poi-day-transfer > .anticon {
  margin-top: 3px;
}

.poi-day-empty {
  margin: 0;
  padding: 14px 6px 8px;
  color: #586d82;
  font-size: 14px;
  line-height: 1.6;
}

.poi-day-foot {
  display: flex;
  justify-content: flex-end;
  padding: 6px 6px 0;
}

/* ---------- 走完的一天：压扁的票根，左边撕口，右边是那天的小章 ---------- */

.poi-day.is-folded {
  padding: 0 14px 0 0;
  background: linear-gradient(90deg, #e9f3fa 60px, #fff 60px);
  border: 0;
  border-radius: 12px;
  mask:
    radial-gradient(circle at 60px 0, transparent 6px, #000 6.5px),
    radial-gradient(circle at 60px 100%, transparent 6px, #000 6.5px);
  mask-composite: intersect;
}

.poi-day.is-folded + .poi-day {
  margin-top: -6px;
}

.poi-day.is-folded .poi-day-head {
  height: 48px;
  padding: 0;
  border: 0;
}

.poi-day.is-folded .poi-day-heading {
  flex: 0 1 auto;
  max-width: 50%;
}

.poi-day.is-folded .poi-day-pick:focus-visible {
  outline-offset: -3px;
}

.poi-day.is-folded .poi-day-tile {
  justify-content: center;
  width: 61px;
  height: 48px;
  background: none;
  border: 0;
  border-right: 2px dashed #a9c3d8;
  border-radius: 0;
}

.poi-day.is-folded .poi-day-tile-week,
.poi-day.is-folded .poi-day-tile-num {
  padding: 0;
  color: #5a7189;
  background: none;
}

.poi-day.is-folded .poi-day-tile-num {
  font-size: 18px;
}

.poi-day.is-folded .poi-day-name {
  font-size: 15px;
  white-space: nowrap;
}

.poi-day.is-folded .poi-day-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.poi-day.is-folded .poi-day-caret {
  transform: none;
}

/* 排不下时每枚让出一点宽度，小章就一枚压着一枚 */
.poi-day-minis {
  flex: 1 1 0;
  display: flex;
  justify-content: flex-end;
  min-width: 0;
}

.poi-day-minis > span {
  flex: 0 1 37px;
  min-width: 6px;
  height: 34px;
}

.poi-day-minis > span:last-child {
  flex: none;
  width: 34px;
}

.poi-day-minis .poi-day-mini {
  transform: scale(0.6);
  transform-origin: 0 0;
}

/* ---------- 一行 ---------- */

.poi-rows {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.poi-row {
  position: relative;
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) auto;
  gap: 12px;
  align-items: start;
  padding: 10px 4px 10px 6px;
  background: #fff;
  border-radius: 16px;
  cursor: pointer;
  /* 落章时的光圈比这一行高出 14px，也别压在粘住的地图底下 */
  scroll-margin-top: calc(var(--poi-cover, 80px) + 14px);
  scroll-margin-bottom: 24px;
}

.poi-row.is-next {
  background: #eff7fd;
}

.poi-row.is-selected {
  box-shadow: inset 0 0 0 2px var(--trip-blue-300);
}

.poi-row.is-menu-open {
  z-index: 5;
}

.poi-row.is-dragging {
  z-index: 6;
  box-shadow: var(--trip-shadow);
}

@media (hover: hover) {
  .poi-row:not(.is-next):hover {
    background: #f8fbfe;
  }
}

.poi-row-stamp {
  grid-column: 1;
}

.poi-row-body {
  min-width: 0;
  padding-top: 3px;
}

.poi-row-top {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 8px;
}

.poi-row-name {
  min-width: 0;
  padding: 0;
  color: var(--trip-ink);
  font-size: 16px;
  font-weight: 700;
  line-height: 1.4;
  text-align: left;
  overflow-wrap: anywhere;
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

.poi-row.is-skipped .poi-row-name {
  color: #5f7488;
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.poi-row-next {
  padding: 0 7px;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.6;
  white-space: nowrap;
  background: var(--trip-blue-600);
  border-radius: 6px;
}

.poi-row-meta,
.poi-row-desc {
  margin: 1px 0 0;
  color: #5f7488;
  font-size: 13px;
  line-height: 1.5;
}

.poi-row-desc {
  overflow: hidden;
  color: var(--trip-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 贴在页边的一条纸胶带 */
.poi-row-reserve {
  margin: 6px 0 2px;
  padding: 4px 9px 5px;
  color: #6b4a00;
  font-size: 13px;
  line-height: 1.5;
  background: #fff1c9;
  border-radius: 3px;
}

.poi-row-reserve strong {
  margin-right: 4px;
  font-weight: 700;
}

.poi-when,
.poi-note {
  display: block;
  max-width: 100%;
  min-height: 26px;
  padding: 2px 0;
  color: var(--trip-text);
  font-size: 13px;
  line-height: 1.6;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}

.poi-when:hover,
.poi-note.is-blank:hover {
  color: var(--trip-blue-700);
}

.poi-when-blank {
  color: #5f7488;
}

/* 写在横线上的一句话 */
.poi-note {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  text-decoration: underline dotted #9fb8cc;
  text-underline-offset: 5px;
}

.poi-note.is-blank {
  color: #5f7488;
}

.poi-when-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}

.poi-input {
  min-width: 0;
  padding: 5px 8px;
  color: var(--trip-ink);
  font-size: 14px;
  line-height: 1.4;
  background: #f7fbfe;
  border: 1px solid #b9cfe0;
  border-radius: 9px;
  outline: none;
}

.poi-input:focus {
  background: #fff;
  border-color: var(--trip-blue-600);
  box-shadow: 0 0 0 3px rgba(11, 111, 214, 0.14);
}

.poi-note-form {
  margin-top: 4px;
}

.poi-note-input {
  display: block;
  width: 100%;
  min-height: 58px;
  resize: vertical;
}

.poi-note-count {
  display: block;
  margin-top: 2px;
  color: #5f7488;
  font-size: 12px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

/* ---------- 按钮和菜单 ---------- */

.poi-text-button {
  padding: 3px 6px;
  color: var(--trip-blue-700);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.poi-text-button.is-quiet {
  color: #586d82;
  font-weight: 400;
}

.poi-text-button:hover {
  background: var(--trip-blue-050);
}

.poi-day-side .poi-text-button {
  margin-right: -6px;
}

.poi-row-side {
  position: relative;
  display: flex;
  flex-direction: column;
  cursor: default;
}

.poi-icon-button {
  display: grid;
  place-items: center;
  width: 36px;
  height: 34px;
  padding: 0;
  color: #6b7f94;
  font-size: 17px;
  background: none;
  border: 0;
  border-radius: 10px;
  cursor: pointer;
}

.poi-icon-button:hover,
.poi-icon-button[aria-expanded='true'] {
  color: var(--trip-blue-700);
  background: var(--trip-blue-050);
}

/* 只有手柄不让浏览器接管滑动，手指在别处照常滚页面 */
.poi-handle {
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  cursor: grab;
}

.is-dragging .poi-handle {
  color: var(--trip-blue-700);
  cursor: grabbing;
}

.poi-menu {
  position: absolute;
  top: 38px;
  right: 0;
  z-index: 2;
  width: 184px;
  padding: 6px;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: #fff;
  border: 1px solid var(--trip-line);
  border-radius: 14px;
  box-shadow: var(--trip-shadow);
}

.poi-menu.is-up {
  top: auto;
  bottom: calc(100% + 4px);
}

.poi-menu-item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  color: var(--trip-ink);
  font-size: 14px;
  line-height: 1.4;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 9px;
  cursor: pointer;
}

.poi-menu-item:hover:not(:disabled),
.poi-menu-item:focus-visible {
  background: var(--trip-blue-050);
}

.poi-menu-item:disabled {
  color: #a9b8c6;
  cursor: default;
}

.poi-menu-title {
  margin: 6px 0 2px;
  padding: 8px 10px 2px;
  color: #5f7488;
  font-size: 12px;
  line-height: 1.4;
  border-top: 1px solid var(--trip-line);
}

.poi-menu-note {
  color: #5f7488;
  font-size: 12px;
}

.poi-day-pick:focus-visible,
.poi-row-name:focus-visible,
.poi-when:focus-visible,
.poi-note:focus-visible,
.poi-text-button:focus-visible,
.poi-icon-button:focus-visible,
.poi-menu-item:focus-visible {
  outline: 2px solid var(--trip-blue-600);
  outline-offset: 1px;
}

@media (max-width: 860px) {
  .poi-day {
    padding-top: 10px;
  }

  .poi-row {
    gap: 10px;
    scroll-margin-bottom: 104px;
  }

  .poi-icon-button {
    width: 40px;
    height: 40px;
  }

  .poi-menu:not(.is-up) {
    top: 44px;
  }

  /* 小于 16px 时 iOS 一聚焦就会放大整页 */
  .poi-input {
    font-size: 16px;
  }

  .poi-text-button {
    padding: 6px 8px;
  }
}
</style>
