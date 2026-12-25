<template>
  <section class="butler-panel" :style="{ '--butler-color': profile.color }" :aria-label="t('butler.panel.label', { name })">
    <header class="butler-head">
      <button type="button" class="butler-head-face" :aria-label="t('butler.panel.editProfile')" @click="emit('open-profile')">
        <ButlerAvatar :profile="profile" :mood="mood" :size="64" />
        <span class="butler-head-pen" aria-hidden="true"><EditOutlined /></span>
      </button>
      <div class="butler-head-text">
        <span class="butler-head-name">{{ name }}</span>
        <span class="butler-head-duty">{{ t('butler.panel.duty', { trip: view.title }) }}</span>
        <span class="butler-head-progress">
          <span class="butler-head-bar" aria-hidden="true">
            <i class="butler-head-bar-done" :style="{ flexGrow: view.visited }" />
            <i class="butler-head-bar-skip" :style="{ flexGrow: view.skipped }" />
            <i :style="{ flexGrow: Math.max(0, view.total - view.visited - view.skipped) }" />
          </span>
          <span class="butler-head-count">{{ view.visited }} / {{ view.total }}</span>
        </span>
        <span v-if="!aiAvailable" class="butler-head-basic">{{ t('butler.panel.basicNotice') }}</span>
      </div>
    </header>

    <div class="butler-log-wrap">
      <div ref="logEl" class="butler-log" role="log" :aria-label="t('butler.panel.log')" @scroll.passive="onScroll">
        <div ref="listEl" class="butler-list">
          <div v-if="!messages.length" class="butler-empty">
            <ButlerAvatar :profile="profile" :mood="mood" :size="88" />
            <span>{{ t('butler.panel.empty') }}</span>
          </div>

          <TransitionGroup name="butler-msg">
            <div v-for="row in rows" :key="row.id" class="butler-msg" :class="row.mine ? 'butler-msg--mine' : 'butler-msg--butler'">
              <ButlerAvatar v-if="row.face" class="butler-msg-face" :profile="profile" :mood="mood" :size="30" />
              <div class="butler-msg-body">
                <div v-if="row.segments.length" class="butler-bubble">
                  <template v-for="(part, i) in row.segments" :key="i">
                    <!-- 后面的标点跟着小标签，不单独掉到下一行开头 -->
                    <span v-if="part.id" class="butler-keep">
                      <button
                        type="button"
                        class="butler-place"
                        :title="t('butler.panel.locate')"
                        @click="emit('locate', part.id)"
                      ><EnvironmentOutlined aria-hidden="true" />{{ part.text }}</button>{{ part.tail }}</span>
                    <template v-else>{{ part.text }}</template>
                  </template>
                </div>

                <div v-if="row.card" class="butler-card" :class="`butler-card--${row.card.state}`">
                  <span class="butler-card-title">{{ row.card.title }}</span>

                  <template v-if="row.card.state !== 'dismissed'">
                    <ul v-if="row.card.changes.length" class="butler-card-list">
                      <li v-for="change in row.card.changes" :key="change.key">
                        <button type="button" class="butler-change" :title="t('butler.panel.locate')" @click="emit('locate', change.id)">
                          <EnvironmentOutlined aria-hidden="true" />
                          <span class="butler-change-text">
                            <span class="butler-change-name">{{ change.name }}</span>
                            <span class="butler-change-detail">{{ change.detail }}</span>
                          </span>
                        </button>
                      </li>
                    </ul>

                    <div v-for="(order, at) in row.card.orders" :key="at" class="butler-order">
                      <span v-if="row.card.orders.length > 1" class="butler-order-day">
                        {{ t('butler.panel.card.day', { day: order.day + 1 }) }}
                      </span>
                      <div class="butler-order-cols">
                        <div v-for="col in order.columns" :key="col.key" class="butler-order-col" :class="`butler-order-col--${col.key}`">
                          <span class="butler-order-head">{{ t(`butler.panel.card.${col.key}`) }}</span>
                          <ol class="butler-order-list">
                            <li v-for="(stop, i) in col.stops" :key="stop.id">
                              <button
                                type="button"
                                class="butler-order-stop"
                                :class="{ 'butler-order-stop--moved': stop.moved }"
                                :title="t('butler.panel.locate')"
                                @click="emit('locate', stop.id)"
                              >
                                <span class="butler-order-no">{{ i + 1 }}</span>
                                <span class="butler-order-name">{{ stop.name }}</span>
                              </button>
                            </li>
                          </ol>
                        </div>
                      </div>
                    </div>
                  </template>

                  <div v-if="row.card.state === 'open'" class="butler-card-actions">
                    <button type="button" class="butler-btn butler-btn--go" @click="emit('apply', row.id)">
                      {{ t('butler.panel.card.apply') }}
                    </button>
                    <button type="button" class="butler-btn butler-btn--no" @click="emit('dismiss', row.id)">
                      {{ t('butler.panel.card.dismiss') }}
                    </button>
                  </div>
                  <span v-else class="butler-card-state">
                    <CheckOutlined v-if="row.card.state === 'applied'" aria-hidden="true" />
                    {{ t(`butler.panel.card.state.${row.card.state}`) }}
                    <template v-if="row.card.canUndo">
                      <span aria-hidden="true">·</span>
                      <button type="button" class="butler-undo" @click="emit('undo')">
                        {{ t('butler.panel.card.undo') }}
                      </button>
                    </template>
                  </span>
                </div>

                <div v-if="row.quick.length" class="butler-quick">
                  <button v-for="item in row.quick" :key="item.key" type="button" class="butler-quick-btn" @click="tapQuick(row.id, item.intent)">
                    {{ item.label }}
                  </button>
                </div>

                <span v-if="row.basic" class="butler-msg-tag">{{ t('butler.panel.basicTag') }}</span>
              </div>
            </div>
          </TransitionGroup>

          <div v-if="sending" class="butler-msg butler-msg--butler">
            <ButlerAvatar class="butler-msg-face" :profile="profile" mood="think" :size="30" />
            <div class="butler-msg-body">
              <div class="butler-bubble butler-bubble--thinking">
                {{ t('butler.panel.thinking', { name }) }}
                <span class="butler-dots" aria-hidden="true"><i /><i /><i /></span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <button v-if="unseen" type="button" class="butler-unseen" @click="follow">
        <ArrowDownOutlined aria-hidden="true" />
        {{ t('butler.panel.unseen') }}
      </button>
    </div>

    <footer class="butler-foot">
      <div class="butler-ask">
        <button v-for="key in shortcuts" :key="key" type="button" class="butler-ask-btn" :disabled="sending" @click="emit('intent', key)">
          {{ t(`butler.panel.ask.${key}`) }}
        </button>
      </div>
      <form class="butler-composer" @submit.prevent="submit">
        <textarea
          ref="inputEl"
          v-model="draft"
          class="butler-input"
          rows="1"
          maxlength="1000"
          enterkeyhint="send"
          :placeholder="t('butler.panel.placeholder')"
          :aria-label="t('butler.panel.inputLabel', { name })"
          @keydown="onKeydown"
        />
        <button type="submit" class="butler-send" :disabled="!draft.trim() || sending" :aria-label="t('butler.panel.send')">
          <SendOutlined aria-hidden="true" />
        </button>
      </form>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDownOutlined, CheckOutlined, EditOutlined, EnvironmentOutlined, SendOutlined } from '@ant-design/icons-vue'
import ButlerAvatar from '@/components/poi/ButlerAvatar.vue'
import type {
  ButlerAction,
  ButlerMessage,
  ButlerMood,
  ButlerProfile,
  ProposalStatus,
  QuickReply,
  StopId,
  TripView,
} from '@/types/butler'

interface Segment {
  text: string
  id?: StopId
  /** 紧跟在地名后面的一个标点 */
  tail?: string
}

interface OrderStop {
  id: StopId
  name: string
  moved: boolean
}

interface Card {
  state: ProposalStatus
  title: string
  changes: { key: string; id: StopId; name: string; detail: string }[]
  orders: { day: number; columns: { key: 'before' | 'after'; stops: OrderStop[] }[] }[]
  canUndo: boolean
}

interface Row {
  id: string
  mine: boolean
  face: boolean
  basic: boolean
  segments: Segment[]
  card: Card | null
  quick: { key: string; label: string; intent: string }[]
}

const props = defineProps<{
  profile: ButlerProfile
  name: string
  messages: ButlerMessage[]
  view: TripView
  mood: ButlerMood
  sending: boolean
  aiAvailable: boolean
  revision: number
  undoRevision: number | null
}>()

const emit = defineEmits<{
  send: [text: string]
  intent: [intent: string]
  apply: [messageId: string]
  dismiss: [messageId: string]
  undo: []
  locate: [id: StopId]
  'open-profile': []
}>()

const { t, te } = useI18n()

const stopById = computed(() => new Map(props.view.stops.map((stop) => [stop.id, stop])))
const nameOf = (id: StopId) => stopById.value.get(id)?.name ?? t('butler.panel.card.unknown')

// ---------- 文字里的景点名变成可点的小标签 ----------

const places = computed(() => {
  const ids = new Map<string, StopId>()
  const add = (name: string, id: StopId) => {
    const key = name.trim().toLowerCase()
    // 一个字的名字太容易误伤，不认
    if (Array.from(key).length > 1 && !ids.has(key)) ids.set(key, id)
  }
  // 重名时优先指向还没去的那个
  const stops = [...props.view.stops].sort((a, b) => Number(a.status !== 'todo') - Number(b.status !== 'todo'))
  stops.forEach((stop) => add(stop.name, stop.id))

  // “故宫博物院（紫禁城）”这种，回答里多半只写括号前面；两个景点前半截一样就都不认
  const bare = stops.map((stop) => ({ id: stop.id, name: stop.name.replace(/\s*[（(【[].*$/, '').trim() }))
  bare
    .filter((item) => bare.filter((other) => other.name === item.name).length === 1)
    .forEach((item) => add(item.name, item.id))

  const words = [...ids.keys()].sort((a, b) => b.length - a.length)
  const pattern = words.length
    ? new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|'), 'giu')
    : null
  return { ids, pattern }
})

const TAIL = /[、。，．！？；：）」』】》…,.;:!?)]/

const isLatin = (ch: string | undefined) => ch !== undefined && /[\p{Script=Latin}\p{N}]/u.test(ch)

function split(text: string): Segment[] {
  const { ids, pattern } = places.value
  if (!text) return []
  if (!pattern) return [{ text }]
  const parts: Segment[] = []
  let from = 0
  pattern.lastIndex = 0
  for (let hit = pattern.exec(text); hit; hit = pattern.exec(text)) {
    const word = hit[0]
    const end = hit.index + word.length
    const id = ids.get(word.toLowerCase())
    // 英文名要整词才算，免得 Art 命中 Party
    const insideWord =
      (isLatin(word[0]) && isLatin(text[hit.index - 1])) || (isLatin(word[word.length - 1]) && isLatin(text[end]))
    if (!id || insideWord) continue
    if (hit.index > from) parts.push({ text: text.slice(from, hit.index) })
    const tail = TAIL.test(text.charAt(end)) ? text.charAt(end) : ''
    parts.push({ text: word, id, tail })
    from = end + tail.length
  }
  if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}

function textOf(message: ButlerMessage): string {
  const key = message.tpl ? `butler.say.${message.tpl}` : ''
  if (key && te(key)) return t(key, message.params ?? {})
  return message.text ?? ''
}

// ---------- 提案卡 ----------

/**
 * 提案只写了改完的样子，改之前的顺序要自己记：第一次看到还有效的提案时，把当时各天的顺序存下来。
 * 刷新页面后已经改过的提案就没有“原来”可比，只显示改完的顺序。
 */
const layoutsBefore = new Map<string, StopId[][]>()

function layoutBefore(message: ButlerMessage): StopId[][] | null {
  const { id, proposal } = message
  if (!layoutsBefore.has(id) && proposal?.status === 'open' && proposal.base_revision === props.revision) {
    layoutsBefore.set(id, props.view.days.map((day) => day.stops.map((stop) => stop.id)))
  }
  return layoutsBefore.get(id) ?? null
}

function describe(action: Exclude<ButlerAction, { type: 'reorder' }>, before: StopId[][] | null): string {
  if (action.type === 'reset') return t('butler.panel.card.reset')
  if (action.type === 'move') {
    const from = before?.findIndex((ids) => ids.includes(action.stop_id)) ?? -1
    const to = action.to_day + 1
    return from >= 0 && from !== action.to_day
      ? t('butler.panel.card.moveFrom', { from: from + 1, to })
      : t('butler.panel.card.move', { to })
  }

  const parts: string[] = []
  if (action.type === 'visit') parts.push(t('butler.panel.card.visit'))
  if (action.type === 'skip') parts.push(t('butler.panel.card.skip'))
  if (action.type !== 'skip') {
    if (action.date) parts.push(t('butler.panel.card.date', { date: action.date }))
    if (action.time) parts.push(t('butler.panel.card.time', { time: action.time }))
    else if (action.type === 'edit' && action.time === null) parts.push(t('butler.panel.card.timeClear'))
  }
  if (action.note) parts.push(t('butler.panel.card.note', { note: action.note }))
  else if (action.type === 'edit' && action.note === '') parts.push(t('butler.panel.card.noteClear'))
  return parts.join(' · ')
}

function cardOf(message: ButlerMessage): Card | null {
  const proposal = message.proposal
  if (!proposal) return null

  // 行程在别处又变过，后端也会拒绝，这里直接显示作废
  const outdated = proposal.status === 'open' && proposal.base_revision !== props.revision
  const state: ProposalStatus = outdated ? 'stale' : proposal.status
  const before = layoutBefore(message)

  const changes: Card['changes'] = []
  const orders: Card['orders'] = []
  proposal.actions.forEach((action, i) => {
    if (action.type !== 'reorder') {
      changes.push({
        key: `${i}-${action.stop_id}`,
        id: action.stop_id,
        name: nameOf(action.stop_id),
        detail: describe(action, before),
      })
      return
    }
    const old = before?.[action.day_index]?.filter((id) => action.stop_ids.includes(id)) ?? null
    const toStops = (ids: StopId[]): OrderStop[] =>
      ids.map((id, at) => ({ id, name: nameOf(id), moved: old !== null && old[at] !== action.stop_ids[at] }))
    const columns: Card['orders'][number]['columns'] = [{ key: 'after', stops: toStops(action.stop_ids) }]
    if (old) columns.unshift({ key: 'before', stops: toStops(old) })
    orders.push({ day: action.day_index, columns })
  })

  const appliedAt = proposal.applied_revision
  const onlyOrder = !changes.length && orders.length === 1
  return {
    state,
    title: onlyOrder
      ? t('butler.panel.card.titleReorder', { day: orders[0].day + 1 })
      : t(state === 'open' ? 'butler.panel.card.title' : 'butler.panel.card.titleDone', {
          count: proposal.actions.length,
        }),
    changes,
    orders,
    canUndo:
      state === 'applied' &&
      typeof appliedAt === 'number' &&
      appliedAt === props.undoRevision &&
      appliedAt === props.revision,
  }
}

// ---------- 快捷按钮 ----------

/** 点过“先不补”这类的消息，按钮收起来，不用再问 */
const closed = reactive(new Set<string>())

/** 事情已经办了，对应的按钮就不该再出现 */
function stillUseful({ label, intent }: QuickReply): boolean {
  const [kind, arg, to] = intent.split(':')
  const stop = stopById.value.get(arg)
  // 下一站已经换了，这两个按钮指的就不对了
  if (label === 'seeNext' || label === 'skipNext') return stop !== undefined && stop.id === props.view.next?.id
  if (kind === 'visit') return stop !== undefined && stop.status !== 'visited'
  if (kind === 'skip' || label === 'self') return stop?.status === 'todo'
  if (kind === 'reset') return stop !== undefined && stop.status !== 'todo'
  if (kind === 'undo') return props.undoRevision === props.revision
  if (kind === 'move') return stop !== undefined && stop.dayIndex !== Number(to)
  if (kind === 'visit_day' || kind === 'skip_day') return props.view.days[Number(arg)]?.done === false
  if (kind === 'mute') return props.profile.proactive
  return true
}

function quickOf(message: ButlerMessage): Row['quick'] {
  if (closed.has(message.id)) return []
  const items = (message.quick ?? []).filter(stillUseful)
  // 只剩“不用了”就整组收起
  if (items.every((item) => item.intent === 'noop')) return []
  return items.map((item) => ({
    key: `${item.label}-${item.intent}`,
    label: t(`butler.quick.${item.label}`, item.params ?? {}),
    intent: item.intent,
  }))
}

function tapQuick(messageId: string, intent: string) {
  if (intent === 'noop' || intent === 'mute') closed.add(messageId)
  emit('intent', intent)
}

const shortcuts = computed(() => {
  const { view } = props
  if (view.finished) return ['progress']
  const list = view.phase === 'during' ? ['today', 'next', 'progress'] : ['next', 'progress']
  if (view.stops.some((stop) => stop.reservation && stop.status === 'todo')) list.push('reserve')
  return list
})

// ---------- 消息列表 ----------

// 单独算好，打字时不用跟着重算
const rows = computed<Row[]>(() => {
  const last = props.messages.length - 1
  return props.messages.map((message, i) => {
    const mine = message.role === 'user'
    const text = textOf(message)
    return {
      id: message.id,
      mine,
      face: !mine && i === last && !props.sending,
      basic: message.source === 'basic',
      segments: mine ? [{ text }] : split(text),
      card: mine ? null : cardOf(message),
      // 只留最后一条的，老消息里的已经过时
      quick: !mine && i === last ? quickOf(message) : [],
    }
  })
})

// ---------- 发送 ----------

const draft = ref('')
const inputEl = ref<HTMLTextAreaElement | null>(null)

function submit() {
  const text = draft.value.trim()
  if (!text || props.sending) return
  draft.value = ''
  stick = true
  emit('send', text)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.shiftKey) return
  // 输入法选词的回车不算发送；Safari 选完词那一下 isComposing 已经是 false，只能靠 229 认
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  submit()
}

watch(draft, async () => {
  await nextTick()
  const el = inputEl.value
  const log = logEl.value
  if (!el || !log) return
  // 量高度时输入框先缩成一行，聊天框跟着变高，会把滚动位置压回去：量完放回原处
  const top = log.scrollTop
  el.style.height = 'auto'
  // 手机上面板收着的时候量不出高度，别把输入框压成 0
  if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, 112)}px`
  log.scrollTop = top
})

// ---------- 滚动 ----------

const logEl = ref<HTMLElement | null>(null)
const listEl = ref<HTMLElement | null>(null)
const unseen = ref(false)
/** 人在底部时跟着新消息走；他自己往上翻了就不动他 */
let stick = true
/** 跟着的时候停在哪。从这里再往上，才是翻走了 */
let restTop = 0
/** 上次量到的内容高度和面板高度 */
let knownSize = ''
let observer: ResizeObserver | null = null

const sizeOf = (el: HTMLElement) => `${el.scrollHeight}/${el.clientHeight}`

function onScroll() {
  const el = logEl.value
  if (!el) return
  // 按钮收起、来了新消息、面板变高变矮，也会带出滚动。那不是人翻的，接下来 observer 会跟到底
  const size = sizeOf(el)
  const isResized = size !== knownSize
  knownSize = size
  if (isResized) return
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 56) {
    stick = true
    restTop = el.scrollTop
    unseen.value = false
  } else if (el.scrollTop < restTop - 1) {
    stick = false
  }
}

/** 跟到最后。最后一条比面板还高时停在它的开头，先看到那句说明 */
function follow() {
  const el = logEl.value
  const list = listEl.value
  if (!el || !list) return
  // 正在撤下的那条还没从 DOM 里拿掉，不算
  const last = Array.from(list.querySelectorAll<HTMLElement>('.butler-msg:not(.butler-msg-leave-active)')).pop()
  const bottom = el.scrollHeight - el.clientHeight
  const top = last ? last.offsetTop - list.offsetTop - 10 : bottom
  // 只往下走：已经翻到卡片下半截的，不拽回开头
  el.scrollTop = Math.max(el.scrollTop, Math.min(top, bottom))
  stick = true
  restTop = el.scrollTop
  knownSize = sizeOf(el)
  unseen.value = false
}

onMounted(() => {
  follow()
  // 新消息、按钮出现收起、卡片变高、输入框长高、手机上面板从隐藏变显示，都会走到这里
  observer = new ResizeObserver(() => {
    const el = logEl.value
    if (!el) return
    // 手机上面板收起来了：下次打开从最后看起
    if (!el.clientHeight) stick = true
    if (stick) follow()
    else knownSize = sizeOf(el)
  })
  if (logEl.value) observer.observe(logEl.value)
  if (listEl.value) observer.observe(listEl.value)
})

watch(
  () => props.messages[props.messages.length - 1]?.id,
  (id) => {
    if (id && !stick && props.messages[props.messages.length - 1].role === 'butler') unseen.value = true
  }
)

onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.butler-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: 100dvh;
  overflow: hidden;
  border-radius: var(--trip-radius-lg);
  background: #fff;
  box-shadow: var(--trip-shadow-soft);
  color: var(--trip-text);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.6;
}

.butler-panel button {
  margin: 0;
  -webkit-tap-highlight-color: transparent;
}

.butler-panel button:focus-visible {
  outline: 3px solid var(--trip-blue-300);
  outline-offset: 2px;
}

.butler-panel button:disabled {
  cursor: default;
}

/* ---------- 头部 ---------- */

.butler-head {
  display: flex;
  flex: none;
  gap: 14px;
  align-items: center;
  padding: 16px 18px 14px;
  background: #eaf4fb;
  background: color-mix(in srgb, var(--butler-color) 13%, #fff);
}

.butler-head-face {
  position: relative;
  flex: none;
  padding: 4px;
  border: 0;
  border-radius: 24px;
  background: transparent;
  cursor: pointer;
}

.butler-head-pen {
  position: absolute;
  right: -2px;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 2px 6px rgba(18, 32, 51, 0.18);
  color: var(--trip-blue-700);
  font-size: 12px;
}

.butler-head-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.butler-head-name {
  overflow: hidden;
  color: var(--trip-ink);
  font-size: 19px;
  font-weight: 800;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.butler-head-duty {
  overflow: hidden;
  color: #45596e;
  font-size: 13px;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.butler-head-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 5px;
}

.butler-head-bar {
  display: flex;
  flex: 1;
  height: 6px;
  max-width: 160px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
}

.butler-head-bar i {
  flex-basis: 0;
  flex-shrink: 1;
  transition: flex-grow 0.4s ease;
}

.butler-head-bar-done {
  background: var(--butler-color);
}

.butler-head-bar-skip {
  background: #b4c0cc;
}

.butler-head-count {
  flex: none;
  color: var(--trip-ink);
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}

.butler-head-basic {
  margin-top: 5px;
  color: #52677f;
  font-size: 12px;
  line-height: 1.45;
}

/* ---------- 消息 ---------- */

.butler-log-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
}

.butler-log {
  height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  /* 停在哪由 follow 管。浏览器自带的位置补偿会在按钮收起、新消息进来时把它推离底部 */
  overflow-anchor: none;
  overscroll-behavior: contain;
}

.butler-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 14px 18px;
}

.butler-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 36px 20px;
  color: #52677f;
  text-align: center;
}

.butler-msg {
  position: relative;
  display: flex;
}

.butler-msg--mine {
  justify-content: flex-end;
  padding-left: 44px;
}

.butler-msg--butler {
  padding-right: 18px;
  padding-left: 38px;
}

.butler-msg-face {
  position: absolute;
  bottom: 0;
  left: 0;
}

.butler-msg-body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}

.butler-msg--mine .butler-msg-body {
  align-items: flex-end;
}

.butler-bubble {
  max-width: 100%;
  padding: 9px 13px;
  border-radius: 16px 16px 16px 5px;
  background: #f0f6fb;
  color: var(--trip-ink);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.butler-msg--mine .butler-bubble {
  border-radius: 16px 16px 5px 16px;
  background: var(--trip-blue-600);
  color: #fff;
}

.butler-msg-tag {
  color: #5d7187;
  font-size: 12px;
  line-height: 1.2;
}

.butler-keep {
  white-space: nowrap;
}

.butler-place {
  display: inline;
  /* 名字长到占满一行时，后面的标点落在气泡的内边距里 */
  max-width: 100%;
  padding: 1px 6px 1px 4px;
  border: 0;
  border-radius: 7px;
  background: #d5e8f7;
  color: var(--trip-blue-700);
  font-weight: 600;
  line-height: inherit;
  text-align: left;
  white-space: normal;
  cursor: pointer;
  transition: background 0.15s ease;
}

.butler-place :deep(.anticon) {
  margin-right: 2px;
  font-size: 0.88em;
}

.butler-place:hover {
  background: var(--trip-blue-100);
}

.butler-bubble--thinking {
  display: flex;
  white-space: normal;
  align-items: center;
  gap: 8px;
  color: #52677f;
}

.butler-dots {
  display: inline-flex;
  gap: 4px;
}

.butler-dots i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--butler-color);
  animation: butler-hop 1.1s ease-in-out infinite;
}

.butler-dots i:nth-child(2) {
  animation-delay: 0.14s;
}

.butler-dots i:nth-child(3) {
  animation-delay: 0.28s;
}

.butler-unseen {
  position: absolute;
  bottom: 10px;
  left: 50%;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: 0;
  border-radius: 999px;
  background: var(--trip-ink);
  box-shadow: var(--trip-shadow-soft);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  transform: translateX(-50%);
}

/* ---------- 提案卡 ---------- */

.butler-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: min(220px, 100%);
  padding: 11px;
  border: 1.5px solid var(--trip-blue-100);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 4px 14px rgba(22, 78, 128, 0.08);
  transition: border-color 0.2s ease, background 0.2s ease;
}

.butler-card-title {
  color: var(--trip-ink);
  font-size: 14px;
  font-weight: 800;
  line-height: 1.4;
}

.butler-card--applied {
  border-color: #b9dfc8;
  background: #f5fbf7;
  box-shadow: none;
}

.butler-card--dismissed,
.butler-card--stale,
.butler-card--undone {
  border-color: #dde5ec;
  background: #f8fafc;
  box-shadow: none;
}

.butler-card--dismissed .butler-card-title,
.butler-card--stale .butler-card-title,
.butler-card--undone .butler-card-title {
  color: #5d7187;
}

.butler-card--stale .butler-card-list,
.butler-card--stale .butler-order,
.butler-card--undone .butler-card-list,
.butler-card--undone .butler-order {
  opacity: 0.6;
}

.butler-card-list,
.butler-order-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.butler-order-list {
  gap: 1px;
}

.butler-change {
  display: flex;
  gap: 8px;
  align-items: baseline;
  width: 100%;
  padding: 7px 10px;
  border: 0;
  border-radius: 10px;
  background: #f0f6fb;
  color: var(--trip-blue-700);
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease;
}

.butler-change:hover,
.butler-order-stop:hover {
  background: #dcebf8;
}

.butler-change-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.butler-change-name {
  color: var(--trip-ink);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.butler-change-detail {
  color: #45596e;
  font-size: 13px;
  overflow-wrap: anywhere;
}

.butler-order-day {
  display: block;
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 700;
}

.butler-order-cols {
  display: flex;
  gap: 8px;
}

.butler-order-col {
  flex: 1 1 0;
  min-width: 0;
  padding: 6px;
  border-radius: 12px;
  background: #f4f7fa;
}

.butler-order-col--after {
  background: #e7f2fb;
}

.butler-order-head {
  display: block;
  margin: 0 4px 2px;
  color: #52677f;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}

.butler-order-stop {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  width: 100%;
  padding: 2px 4px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--trip-text);
  font-size: 13px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
}

.butler-order-no {
  flex: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  box-shadow: inset 0 0 0 1px #cbd9e5;
  color: #52677f;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}

.butler-order-name {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.butler-order-col--after .butler-order-stop--moved {
  color: var(--trip-ink);
  font-weight: 700;
}

.butler-order-col--after .butler-order-stop--moved .butler-order-no {
  background: var(--trip-blue-600);
  box-shadow: none;
  color: #fff;
}

/* 卡片比聊天框高时，按钮这一行粘在聊天框底部，不用滚就点得到。上下的留白借卡片自己的间距和内边距 */
.butler-card-actions {
  position: sticky;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: -8px 0 -10px;
  padding: 8px 0 10px;
  background: #fff;
}

.butler-btn {
  min-height: 40px;
  padding: 8px 16px;
  border: 0;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.1s ease;
}

.butler-btn:active {
  transform: scale(0.96);
}

.butler-btn--go {
  flex: 1;
  background: #c94f11;
  color: #fff;
}

.butler-btn--go:hover {
  background: #bb4a0e;
}

.butler-btn--no {
  background: #e9f0f6;
  color: var(--trip-text);
}

.butler-btn--no:hover {
  background: #dce7f0;
}

.butler-card-state {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  color: #52677f;
  font-size: 13px;
  font-weight: 600;
}

.butler-card--applied .butler-card-state {
  color: #2c7a4b;
}

.butler-undo {
  padding: 6px 4px;
  border: 0;
  background: transparent;
  color: var(--trip-blue-700);
  font-weight: 700;
  line-height: 1.4;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

/* ---------- 快捷按钮 ---------- */

.butler-quick {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.butler-quick-btn {
  min-height: 36px;
  padding: 6px 14px;
  border: 1.5px solid var(--trip-blue-300);
  border-radius: 999px;
  background: #fff;
  color: var(--trip-blue-700);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}

.butler-quick-btn:hover {
  background: var(--trip-blue-050);
}

.butler-quick-btn:active {
  background: var(--trip-blue-600);
  color: #fff;
}

/* ---------- 输入 ---------- */

.butler-foot {
  flex: none;
  padding: 8px 14px 14px;
  border-top: 1px solid #e6eff6;
}

.butler-ask {
  display: flex;
  flex-wrap: wrap;
  gap: 0 4px;
  margin: 0 -4px 6px;
}

.butler-ask-btn {
  padding: 6px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #45596e;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  white-space: nowrap;
  cursor: pointer;
}

.butler-ask-btn:hover:not(:disabled) {
  background: #eaf3fa;
  color: var(--trip-blue-700);
}

.butler-ask-btn:active:not(:disabled) {
  background: var(--trip-blue-100);
}

.butler-ask-btn:disabled {
  opacity: 0.5;
}

.butler-composer {
  display: flex;
  gap: 8px;
  align-items: flex-end;
  margin: 0;
  padding: 5px 5px 5px 14px;
  border: 1.5px solid var(--trip-line);
  border-radius: 20px;
  background: #fff;
  transition: border-color 0.15s ease;
}

.butler-composer:focus-within {
  border-color: var(--trip-blue-600);
}

.butler-input {
  display: block;
  flex: 1;
  min-width: 0;
  height: auto;
  max-height: 112px;
  margin: 0;
  padding: 7px 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--trip-ink);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.55;
  resize: none;
}

.butler-input::placeholder {
  color: #5d7187;
  opacity: 1;
}

.butler-send {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--trip-blue-600);
  color: #fff;
  font-size: 15px;
  cursor: pointer;
  transition: background 0.15s ease;
}

.butler-send:hover:not(:disabled) {
  background: var(--trip-blue-700);
}

.butler-send:disabled {
  background: #cfdde8;
}

@media (max-width: 860px) {
  /* 小于 16px 时 iOS 一点输入框就放大页面 */
  .butler-input {
    font-size: 16px;
  }

  .butler-send {
    width: 40px;
    height: 40px;
  }

  .butler-quick-btn,
  .butler-ask-btn {
    min-height: 40px;
  }

  /* 手指点，行距留回来 */
  .butler-order-stop {
    padding: 4px;
  }
}

.butler-msg-enter-active {
  transition: opacity 0.2s ease, transform 0.24s ease-out;
}

.butler-msg-leave-active {
  display: none;
}

.butler-msg--butler.butler-msg-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

@keyframes butler-hop {
  0%, 60%, 100% { transform: none; opacity: 0.55; }
  30% { transform: translateY(-4px); opacity: 1; }
}
</style>
