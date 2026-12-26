// 打卡页的全部状态和动作。整个页面共用一份：PoiCheckin.vue 调一次，再用 props / emits 往下传。
//
// 每条行程有一个 Session，记着服务器最后确认的记录（server）和还没确认的改动（pending）。
// 界面看到的 notes = server 依次加上 pending。请求回来就换掉 server，失败就去掉那一条，界面自然退回。
// 同一条行程的写请求在 queue 里一个接一个发。请求的结果只写回自己的 Session，所以切走以后晚到也不会串。
// Session 放在模块里：离开打卡页再回来，没发完的改动、没存上的话、正在等的回答都还在。

import { computed, nextTick, onScopeDispose, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TripPlan } from '@/types'
import type {
  ButlerAction,
  ButlerMessage,
  ButlerMood,
  ButlerProfile,
  ButlerProposal,
  ButlerSummary,
  DayLayout,
  JournalTargetType,
  ManualExhibitCategory,
  NewButlerMessage,
  StopId,
  StopRecord,
  TripNotes,
  TripView,
} from '@/types/butler'
import {
  answerBasic,
  answerIntent,
  dueAfterAction,
  dueOnOpen,
  echoIntent,
  explainBasic,
  type DueMessage,
} from '@/butler/rules'
import { buildTripView, butlerName, dayDate, localDate, localTime, stampTime, whatUndone } from '@/butler/view'
import {
  RUNTIME_SETTINGS_UPDATED_EVENT,
  ButlerApiError,
  appendButlerMessages,
  applyButlerActions,
  chatWithButler,
  createJournalEntry,
  createJournalExhibit,
  deleteJournalEntry,
  deleteJournalExhibit,
  dismissButlerProposal,
  getButlerTrip,
  listButlers,
  setButlerStopArt,
  undoButlerActions,
  updateButlerProfile,
  updateJournalEntry,
  updateJournalExhibit,
} from '@/services/api'

type Params = Record<string, string | number>
type ProfilePatch = Partial<Omit<ButlerProfile, 'name_seed'>>

export interface ButlerSnack {
  /** 文案 key 的后缀：butler.snack.{key} */
  key: string
  params?: Params
  canUndo: boolean
  id: number
}

export interface StampedStops {
  ids: StopId[]
  big: boolean
  at: number
}

/** 一条还没得到服务器确认的改动 */
interface PendingChange {
  kind: 'actions' | 'undo' | 'other'
  apply: (notes: TripNotes) => TripNotes
  /** 能撤的是哪一版：打卡存上后记下，撤销发出前记下。没存上时没有；0 表示中间又有别的改动，撤不了 */
  revision?: number
  /** 撤销时，要撤的那次改动自己还没存完 */
  undoes?: PendingChange
}

/** 只在这台设备上看得到的话 */
interface LocalMessage {
  message: ButlerMessage
  /** 没存上的，插在当时服务器最后一条的后面；正在等回答的没有，放最后 */
  after?: string
}

type Progress = Pick<TripNotes, 'stops' | 'layout'>

interface Session {
  id: string
  plan: TripPlan
  server: TripNotes
  pending: PendingChange[]
  local: LocalMessage[]
  /** 撤销后会回到的样子。只用来让界面先变，真正恢复成什么以服务器为准 */
  undoTo: Progress | null
  queue: Promise<unknown>
  /** 打的字在等回答 */
  sending: boolean
  /** 点的快捷按钮在等回答 */
  asking: boolean
}

interface ActOptions {
  /** 确认某条提案时带上 */
  proposal?: { messageId: string; baseRevision: number }
  /** 是在聊天里说的：有了结果再把这一问一答存下来 */
  tell?: (saved: boolean) => Promise<void>
  /** 是点聊天里的按钮改的，写那个 intent：存上以后管家没有别的话要说，就回一句改成了什么 */
  echo?: string
}

const HAPPY_MS = 2000
/** 章落稳了，管家再说下一站 */
const NEXT_STOP_MS = 900
const CLOCK_MS = 30000
const NAME_MAX = 12
const NOTE_MAX = 200
const TEXT_MAX = 2000
/** 没收到回应时，再取一份记录核对，最多等这么久 */
const RECHECK_MS = 5000
/** 打卡页最近打开的行程，写成“当时的 planId|打开的编号” */
const LAST_PLAN_KEY = 'tripstar.poiPlanId'

const sessions = new Map<string, Session>()
let serial = 0
/** 把 Session 的最新样子放到界面上。换成新打开的页面后，旧页面发的请求回来也画到新页面上 */
let publish: (session: Session) => void = () => undefined

export function useButlerTrip(options: { autoGreet?: boolean } = {}) {
  const { autoGreet = true } = options
  const { t, locale } = useI18n()

  const summaries = shallowRef<ButlerSummary[]>([])
  const planId = ref('')
  const plan = shallowRef<TripPlan | null>(null)
  const notes = shallowRef<TripNotes | null>(null)
  const aiAvailable = ref(false)
  const loading = ref(false)
  const loadError = ref('')
  const sending = ref(false)
  const selectedId = ref<StopId | null>(null)
  const activeDay = ref(0)
  const snack = shallowRef<ButlerSnack | null>(null)
  const stamped = shallowRef<StampedStops | null>(null)

  const now = shallowRef(new Date())
  const happy = ref(false)
  const view = computed(() =>
    plan.value && notes.value ? buildTripView(planId.value, plan.value, notes.value, now.value) : null
  )
  const nameOf = (profile: ButlerProfile): string => butlerName(profile, (key) => t(key))
  const name = computed(() => (notes.value ? nameOf(notes.value.butler) : ''))
  const mood = computed<ButlerMood>(() => {
    if (happy.value) return 'happy'
    if (sending.value) return 'think'
    return view.value?.finished && view.value.phase === 'after' ? 'sleep' : 'idle'
  })

  const canUndo = computed(() => notes.value !== null && notes.value.undo_revision === notes.value.revision)

  let current: Session | null = null
  let loadCount = 0
  let happyTimer = 0
  /** 提示条上的“撤销”管的是哪次改动 */
  let snackFor: PendingChange | undefined

  // ============ Session：先改界面，再等服务器 ============

  /** 服务器的记录加上还没确认的改动 */
  const latest = (session: Session, changes = session.pending): TripNotes => {
    const result = changes.reduce((value, change) => change.apply(value), session.server)
    return session.local.length ? { ...result, messages: withLocal(result.messages, session.local) } : result
  }

  const viewOf = (session: Session, value = latest(session)): TripView =>
    buildTripView(session.id, session.plan, value, new Date())

  // 不是正在看的行程，只更新顶部那一排的进度
  publish = (session) => {
    const value = latest(session)
    if (session === current) {
      notes.value = value
      sending.value = session.sending || session.asking
      // 之后又有别的改动，再点就撤错了，把按钮收掉
      const revision = snackFor?.revision
      if (snack.value?.canUndo && revision !== undefined && revision !== value.undo_revision) {
        snack.value = { ...snack.value, canUndo: false }
      }
    }
    const statuses = Object.values(value.stops).map((record) => record.status)
    summaries.value = summaries.value.map((item) =>
      item.plan_id === session.id
        ? {
            ...item,
            visited: statuses.filter((status) => status === 'visited').length,
            skipped: statuses.filter((status) => status === 'skipped').length,
            profile: value.butler,
          }
        : item
    )
  }

  /** 收下服务器返回的整份记录 */
  const accept = (session: Session, incoming: TripNotes): void => {
    if (!isOlder(incoming, session.server)) {
      if (incoming.revision !== session.server.revision) {
        const isNextChange =
          incoming.undo_revision === incoming.revision && incoming.revision === session.server.revision + 1
        session.undoTo = isNextChange ? session.server : null
      }
      session.server = incoming
    }
    publish(session)
  }

  const enqueue = <T>(session: Session, task: () => Promise<T>): Promise<T> => {
    const result = session.queue.then(task)
    session.queue = result.catch(() => undefined)
    return result
  }

  /** 界面先变，再排队发请求。失败时退回，说明原因，返回 false */
  const commit = async (
    session: Session,
    change: PendingChange,
    request: () => Promise<TripNotes>,
    conflictKey = 'conflict'
  ): Promise<boolean> => {
    session.pending.push(change)
    publish(session)
    try {
      await enqueue(session, async () => {
        try {
          const result = await request()
          session.pending = session.pending.filter((item) => item !== change)
          accept(session, result)
        } catch (error) {
          session.pending = session.pending.filter((item) => item !== change)
          publish(session)
          throw error
        }
      })
      return true
    } catch (error) {
      // 可能在别处改过了，取一份最新的对一下
      void refresh(session)
      // 已经点了撤销的，没存上正好，不用再说
      if (session.pending.some((item) => item.undoes === change)) return false
      if (session !== current) {
        showSnack('failedElsewhere', { trip: viewOf(session).title })
        return false
      }
      cheer(false)
      if (isRefused(error)) showSnack(conflictKey)
      // 撤销没发出去的，按钮留着，还能再点
      else if (change.kind === 'undo') showSnack('undoFailed', undefined, change)
      else showSnack('failed')
      return false
    }
  }

  const refresh = (session: Session): Promise<void> =>
    enqueue(session, async () => {
      const detail = await getButlerTrip(session.id)
      aiAvailable.value = detail.ai_available
      accept(session, detail.notes)
    }).catch(() => undefined)

  // ============ 反馈 ============

  /** 给了 undoFor 才有“撤销”，而且只撤那一次改动 */
  const showSnack = (key: string, params?: Params, undoFor?: PendingChange): void => {
    serial += 1
    snackFor = undoFor
    snack.value = { key, params, canUndo: undoFor !== undefined, id: serial }
  }

  const cheer = (isHappy = true): void => {
    window.clearTimeout(happyTimer)
    happy.value = isHappy
    if (isHappy) happyTimer = window.setTimeout(() => cheer(false), HAPPY_MS)
  }

  // ============ 改打卡和顺序 ============

  /** 返回存上了没有 */
  const act = async (
    session: Session,
    actions: ButlerAction[],
    done: { key: string; params?: Params },
    options: ActOptions = {}
  ): Promise<boolean> => {
    const { proposal, tell, echo } = options
    const startNotes = latest(session)
    let before = viewOf(session, startNotes)
    let after = before

    const change: PendingChange = {
      kind: 'actions',
      apply: (value) => {
        // 提案已经过期的，界面先不动，等服务器说
        if (proposal && value.revision !== proposal.baseRevision) return value
        const next = applyActions(session.plan, value, actions)
        if (!proposal) return next
        const appliedRevision = next.revision === value.revision ? null : next.revision
        return withProposal(next, (item, messageId) =>
          messageId === proposal.messageId
            ? { ...item, status: 'applied', applied_revision: appliedRevision }
            : item
        )
      },
    }

    // commit 里到第一个 await 之前都是同步的，所以下一行界面已经变了
    const saving = commit(
      session,
      change,
      async () => {
        const previous = session.server
        const result = await applyButlerActions(session.id, {
          actions,
          base_revision: proposal?.baseRevision,
          message_id: proposal?.messageId,
        }).catch((error) => recheck(session.id, previous.revision, error))
        change.revision = result.revision === previous.revision + 1 ? result.revision : 0
        before = viewOf(session, previous)
        after = viewOf(session, result)
        return result
      },
      proposal ? 'stale' : 'conflict'
    )

    let stamp: StampedStops | null = null
    const shownNotes = latest(session)
    if (session === current && shownNotes.revision !== startNotes.revision) {
      const shown = viewOf(session, shownNotes)
      const ids = shown.stops
        .filter((stop) => stop.status === 'visited' && startNotes.stops[stop.id]?.status !== 'visited')
        .map((stop) => stop.id)
      if (ids.length) {
        const big = shown.days.some((day) => day.done && !before.days[day.index].done)
        stamp = { ids, big, at: Date.now() }
        stamped.value = stamp
      }
      if (ids.length || actions.some((action) => action.type === 'reset')) cheer()
      showSnack(done.key, done.params, change)
    }

    const saved = await saving
    if (!saved && stamped.value === stamp) stamped.value = null
    // 先存问答，下面主动说的话才会排在它后面
    const told = tell?.(saved)
    // 后面还排着撤销就先别说话
    if (saved && !session.pending.some((item) => item.kind === 'undo')) {
      const due = dueAfterAction(before, after, session.server)
      const reply = echo && !due.length ? echoIntent(echo, after, session.server.butler.tone) : null
      if (reply) {
        void post(session, [reply])
      } else if (!due[0]?.firedKey.startsWith('visited:')) {
        say(session, due)
      } else if (!tell) {
        // 连着盖几个，只说最后那次的下一站；马上又撤销的就不说。聊天里问的已经答过“记下了”，也不再说
        window.setTimeout(() => {
          if (latest(session).revision === change.revision) say(session, due)
        }, NEXT_STOP_MS)
      }
    }
    await told
    return saved
  }

  /** 盖章或标没去成。已经是那个状态的不动 */
  const mark = async (
    session: Session,
    type: 'visit' | 'skip',
    ids: StopId[],
    options?: ActOptions
  ): Promise<void> => {
    const status = type === 'visit' ? 'visited' : 'skipped'
    const { days, stops } = viewOf(session)
    const targets = stops.filter((stop) => ids.includes(stop.id) && stop.status !== status)
    if (!targets.length) return options?.tell?.(true)

    const time = new Date()
    const actions = targets.map((stop): ButlerAction =>
      type === 'skip'
        ? { type, stop_id: stop.id }
        : { type, stop_id: stop.id, ...stampTime(days[stop.dayIndex].date, time) }
    )
    const done: { key: string; params: Params } =
      targets.length > 1
        ? { key: `${status}Day`, params: { day: targets[0].dayIndex + 1, count: targets.length } }
        : { key: status, params: { name: targets[0].name } }
    await act(session, actions, done, options)
  }

  const findStop = (id: StopId) => view.value?.stops.find((stop) => stop.id === id)

  const visit = async (id: StopId): Promise<void> => {
    if (current) await mark(current, 'visit', [id])
  }

  const skip = async (id: StopId): Promise<void> => {
    if (current) await mark(current, 'skip', [id])
  }

  /** 那天还没记的，一次都标上 */
  const markDay = async (type: 'visit' | 'skip', day: number, options?: ActOptions): Promise<void> => {
    const todo = (view.value?.days[day]?.stops ?? []).filter((stop) => stop.status === 'todo')
    if (current) await mark(current, type, todo.map((stop) => stop.id), options)
  }

  const visitDay = (day: number): Promise<void> => markDay('visit', day)

  const reset = async (id: StopId, options?: ActOptions): Promise<void> => {
    const stop = findStop(id)
    if (!current || !stop?.record) return
    await act(current, [{ type: 'reset', stop_id: id }], { key: 'reset', params: { name: stop.name } }, options)
  }

  /** 返回存上了没有：没存上时，页面要把刚打的备注还给用户 */
  const edit = async (
    id: StopId,
    patch: { date?: string; time?: string | null; note?: string }
  ): Promise<boolean> => {
    const stop = findStop(id)
    if (!current || !stop?.record) return false
    const record = stop.record
    const changed: { date?: string; time?: string | null; note?: string } = {}
    if (patch.date && patch.date !== record.date) changed.date = patch.date
    if (patch.time !== undefined && (patch.time || null) !== record.time) changed.time = patch.time || null
    if (patch.note !== undefined) {
      const note = patch.note.trim().slice(0, NOTE_MAX)
      if (note !== record.note) changed.note = note
    }
    if (!Object.keys(changed).length) return true
    return act(current, [{ type: 'edit', stop_id: id, ...changed }], { key: 'edited', params: { name: stop.name } })
  }

  const reorder = async (day: number, ids: StopId[]): Promise<void> => {
    const existing = view.value?.days[day]?.stops.map((stop) => stop.id)
    if (!current || !existing || existing.join() === ids.join()) return
    await act(current, [{ type: 'reorder', day_index: day, stop_ids: [...ids] }], {
      key: 'reordered',
      params: { day: day + 1 },
    })
  }

  const move = async (id: StopId, toDay: number): Promise<void> => {
    const stop = findStop(id)
    if (!current || !stop || stop.dayIndex === toDay || !view.value?.days[toDay]) return
    const actions: ButlerAction[] = [{ type: 'move', stop_id: id, to_day: toDay }]
    // 没去成的挪到别天，是想再去一次，所以先恢复成待去
    if (stop.status === 'skipped') actions.unshift({ type: 'reset', stop_id: id })
    await act(current, actions, { key: 'moved', params: { name: stop.name, day: toDay + 1 } })
  }

  /** 撤销最近一次改动。返回撤掉了什么，没撤成是 null */
  const takeBack = async (session: Session): Promise<ReturnType<typeof whatUndone> | null> => {
    if (session.pending.some((item) => item.kind === 'undo')) return null

    // 上一次改动可能还没存完：那就退回它之前的样子，等它存完再真的撤销
    const waiting = session.pending.filter((item) => item.kind === 'actions').pop()
    const lastRevision = session.server.undo_revision
    if (!waiting && lastRevision === null) {
      if (session === current) showSnack('undoGone')
      return null
    }
    const target: Progress | null = waiting
      ? latest(session, session.pending.slice(0, session.pending.indexOf(waiting)))
      : session.undoTo
    let before = viewOf(session)
    let after = before

    const change: PendingChange = {
      kind: 'undo',
      undoes: waiting,
      apply: (value) => {
        if (!target) return value
        const undone = withProposal(value, (item) =>
          value.undo_revision !== null && item.applied_revision === value.undo_revision
            ? { ...item, status: 'undone' }
            : item
        )
        const { stops, layout } = target
        return { ...undone, stops, layout, revision: value.revision + 1, undo_revision: null }
      },
    }
    const saving = commit(
      session,
      change,
      async () => {
        const revision = waiting ? waiting.revision : lastRevision
        // 要撤的那次没存上，已经退回去了，再撤就撤到更早的了
        if (revision === undefined) return session.server
        if (!revision) throw new ButlerApiError(409, 'cannot_undo', 'changed elsewhere')
        change.revision = revision
        const previous = session.server
        const result = await undoButlerActions(session.id, revision)
        before = viewOf(session, previous)
        after = viewOf(session, result)
        return result
      },
      'undoGone'
    )
    if (session === current) {
      stamped.value = null
      cheer()
    }
    // 知道会退回什么样，就马上说；页面刚打开时还不知道，等服务器退好了再说
    let undone = target && whatUndone(before, viewOf(session))
    if (undone && session === current) showSnack(undone.key, undone.params)
    if (!(await saving)) return null
    if (!undone) {
      undone = whatUndone(before, after)
      // 等的时候又改了别的，提示条已经归那一次了
      const isBusy = session.pending.some((item) => item.kind === 'actions')
      if (session === current && !isBusy) showSnack(undone.key, undone.params)
    }
    return undone
  }

  const undo = async (): Promise<void> => {
    if (current) await takeBack(current)
  }

  // ============ 提案和资料 ============

  const findProposal = (messageId: string): ButlerProposal | null => {
    const proposal = notes.value?.messages.find((message) => message.id === messageId)?.proposal
    return proposal?.status === 'open' ? proposal : null
  }

  const applyProposal = async (messageId: string): Promise<void> => {
    const proposal = findProposal(messageId)
    if (!current || !proposal) return
    await act(current, proposal.actions, { key: 'applied' }, {
      proposal: { messageId, baseRevision: proposal.base_revision },
    })
  }

  const dismissProposal = async (messageId: string): Promise<void> => {
    const session = current
    if (!session || !findProposal(messageId)) return
    await commit(
      session,
      {
        kind: 'other',
        apply: (value) =>
          withProposal(value, (item, id) => (id === messageId ? { ...item, status: 'dismissed' } : item)),
      },
      () => dismissButlerProposal(session.id, messageId)
    )
  }

  const saveProfile = async (patch: ProfilePatch, doneKey: string): Promise<void> => {
    const session = current
    if (!session) return
    const clean = { ...patch }
    if (clean.name !== undefined) clean.name = clean.name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX)
    const saved = await commit(
      session,
      {
        kind: 'other',
        apply: (value) => ({ ...value, butler: { ...value.butler, ...clean } }),
      },
      () => updateButlerProfile(session.id, clean)
    )
    if (saved && session === current) showSnack(doneKey)
  }

  const updateProfile = (patch: ProfilePatch): Promise<void> => saveProfile(patch, 'profileSaved')

  // ============ 旅行展柜与日记 ============

  const addExhibit = async (payload: {
    name: string
    category: ManualExhibitCategory
    day: number
    date?: string
    place?: string
    art: string
    first_entry?: string
    entry_date?: string
  }): Promise<TripNotes | null> => {
    const session = current
    if (!session) return null
    try {
      const updated = await enqueue(session, async () => {
        const result = await createJournalExhibit(session.id, payload)
        accept(session, result)
        return result
      })
      cheer()
      return updated
    } catch {
      void refresh(session)
      if (session === current) showSnack('failed')
      return null
    }
  }

  const editExhibit = async (
    exhibitId: string,
    patch: Partial<{
      name: string
      category: ManualExhibitCategory
      day: number
      date: string
      place: string
      art: string
    }>
  ): Promise<boolean> => {
    const session = current
    if (!session) return false
    return commit(
      session,
      {
        kind: 'other',
        apply: (value) => ({
          ...value,
          exhibits: (value.exhibits ?? []).map((item) => (item.id === exhibitId ? { ...item, ...patch } : item)),
        }),
      },
      () => updateJournalExhibit(session.id, exhibitId, patch)
    )
  }

  const removeExhibit = async (exhibitId: string): Promise<boolean> => {
    const session = current
    if (!session) return false
    return commit(
      session,
      {
        kind: 'other',
        apply: (value) => ({
          ...value,
          exhibits: (value.exhibits ?? []).filter((item) => item.id !== exhibitId),
          journal_entries: (value.journal_entries ?? []).filter(
            (entry) => !(entry.target_type === 'exhibit' && entry.target_id === exhibitId)
          ),
        }),
      },
      () => deleteJournalExhibit(session.id, exhibitId)
    )
  }

  const addJournalEntry = async (payload: {
    target_type: JournalTargetType
    target_id: string
    text: string
    date: string
  }): Promise<TripNotes | null> => {
    const session = current
    if (!session) return null
    try {
      const updated = await enqueue(session, async () => {
        const result = await createJournalEntry(session.id, payload)
        accept(session, result)
        return result
      })
      cheer()
      return updated
    } catch {
      void refresh(session)
      if (session === current) showSnack('failed')
      return null
    }
  }

  const editJournalEntry = async (
    entryId: string,
    patch: Partial<{ text: string; date: string }>
  ): Promise<boolean> => {
    const session = current
    if (!session) return false
    const nowIso = new Date().toISOString()
    return commit(
      session,
      {
        kind: 'other',
        apply: (value) => ({
          ...value,
          journal_entries: (value.journal_entries ?? []).map((entry) =>
            entry.id === entryId ? { ...entry, ...patch, updated_at: nowIso } : entry
          ),
        }),
      },
      () => updateJournalEntry(session.id, entryId, patch)
    )
  }

  const removeJournalEntry = async (entryId: string): Promise<boolean> => {
    const session = current
    if (!session) return false
    return commit(
      session,
      {
        kind: 'other',
        apply: (value) => ({
          ...value,
          journal_entries: (value.journal_entries ?? []).filter((entry) => entry.id !== entryId),
        }),
      },
      () => deleteJournalEntry(session.id, entryId)
    )
  }

  const changeStopArt = async (stopId: StopId, art: string | null): Promise<boolean> => {
    const session = current
    if (!session) return false
    return commit(
      session,
      {
        kind: 'other',
        apply: (value) => {
          const nextArts = { ...(value.stop_arts ?? {}) }
          if (art) nextArts[stopId] = art
          else delete nextArts[stopId]
          return { ...value, stop_arts: nextArts }
        },
      },
      () => setButlerStopArt(session.id, stopId, art)
    )
  }

  // ============ 说话 ============

  /** 主动说的话，一条一条发。没发出去就算了，下次打开还会再说 */
  const say = (session: Session, due: DueMessage[]): void => {
    for (const { firedKey, message } of due) {
      // 打招呼要报名字，默认名跟着界面语言走，只有这里知道
      const params =
        firedKey === 'hello'
          ? { ...message.params, butler: nameOf(session.server.butler) }
          : message.params
      enqueue(session, async () => {
        accept(session, await appendButlerMessages(session.id, [{ ...message, params }], firedKey))
      }).catch(() => undefined)
    }
  }

  const greet = (session: Session): void => {
    say(session, dueOnOpen(viewOf(session), session.server, new Date()))
  }

  const asLocal = (message: NewButlerMessage): ButlerMessage => {
    serial += 1
    return { ...message, id: `local-${serial}`, created_at: new Date().toISOString() }
  }

  const dropLocal = (session: Session, shown?: ButlerMessage): void => {
    session.local = session.local.filter((item) => item.message !== shown)
  }

  /** 追加对话。没存上也留在界面上让人看完，刷新后就没了 */
  const post = async (session: Session, messages: NewButlerMessage[], shown?: ButlerMessage): Promise<void> => {
    // 出了新提案，之前还开着的马上收起，和后端存的时候一样
    const closing: PendingChange = {
      kind: 'other',
      apply: (value) =>
        withProposal(value, (item) => (item.status === 'open' ? { ...item, status: 'dismissed' } : item)),
    }
    if (messages.some((message) => message.proposal)) {
      session.pending.push(closing)
      publish(session)
    }
    const settle = (): void => {
      dropLocal(session, shown)
      session.pending = session.pending.filter((item) => item !== closing)
    }
    try {
      await enqueue(session, async () => {
        const result = await appendButlerMessages(session.id, messages)
        settle()
        accept(session, result)
      })
    } catch {
      // 没存上的提案点不了，不留
      const kept = messages.filter((message) => !message.proposal)
      const { messages: known } = session.server
      const after = known[known.length - 1]?.id
      settle()
      session.local.push(...kept.map((message) => ({ message: asLocal(message), after })))
      publish(session)
      // 只有用户那一句的，是前面打卡没存上，已经提示过了
      if (session !== current || messages.every((message) => message.role === 'user')) return
      showSnack(kept.length < messages.length ? 'failed' : 'notSaved')
    }
  }

  const send = async (raw: string): Promise<void> => {
    const session = current
    const text = raw.trim().slice(0, TEXT_MAX)
    if (!session || !text || session.sending) return

    const question: NewButlerMessage = { role: 'user', source: 'user', text }
    const shown = asLocal(question)
    session.local.push({ message: shown })
    session.sending = true
    publish(session)
    try {
      const reason = aiAvailable.value ? await askAi(session, text, shown) : 'noKey'
      if (reason) await answerLocally(session, question, shown, reason)
    } finally {
      session.sending = false
      publish(session)
    }
  }

  /** 问大模型。成功返回 null，不成返回原因 */
  const askAi = async (
    session: Session,
    text: string,
    shown: ButlerMessage
  ): Promise<'noKey' | 'offline' | null> => {
    // 刚盖的章先存好，它才知道最新进度。聊天本身不进队列，免得等回答时盖的章存不上
    await session.queue
    const lastQuestion = (): ButlerMessage | undefined =>
      session.server.messages.filter((message) => message.role === 'user').pop()
    const previousId = lastQuestion()?.id
    try {
      const time = new Date()
      const result = await chatWithButler(session.id, {
        message: text,
        language: locale.value,
        today: localDate(time),
        now: localTime(time),
        butler_name: nameOf(latest(session).butler),
      })
      dropLocal(session, shown)
      accept(session, result)
      return null
    } catch (error) {
      const code = error instanceof ButlerApiError ? error.code : ''
      if (code === 'network') {
        // 断线期间后端可能已经答完并存好了，那就不用再答一遍
        await refresh(session)
        const question = lastQuestion()
        if (question && question.id !== previousId && question.text === text) {
          dropLocal(session, shown)
          return null
        }
      }
      if (code !== 'ai_not_configured') return 'offline'
      aiAvailable.value = false
      return 'noKey'
    }
  }

  const answerLocally = async (
    session: Session,
    question: NewButlerMessage,
    shown: ButlerMessage,
    reason: 'noKey' | 'offline'
  ): Promise<void> => {
    const trip = viewOf(session)
    const { tone } = latest(session).butler
    const answer = answerBasic(question.text ?? '', trip, tone, session.plan.weather_info ?? [])
    let { reply } = answer
    const tell = async (saved: boolean): Promise<void> => {
      // 没改成的，不能说“记下了”，只留用户那句
      if (!saved) return post(session, [question], shown)
      const why = explainBasic(reason)
      if (session.server.fired.includes(why.firedKey)) return post(session, [question, reply], shown)
      // 头一回先说明为什么是基础模式再回答：快捷按钮只留在最后一条上，不能被它顶掉
      const asked = post(session, [question], shown)
      say(session, [why])
      await Promise.all([asked, post(session, [reply])])
    }
    const action = answer.run?.[0]
    if (answer.undo) {
      const none = latest(session).undo_revision === null && answerIntent('undo', trip, tone)
      const undone = none ? null : await takeBack(session)
      if (none) reply = { ...none, source: 'basic' }
      if (undone) reply = { ...reply, tpl: undone.key, params: undone.params }
      await tell(Boolean(none || undone))
    } else if (action?.type === 'visit') {
      await mark(session, 'visit', [action.stop_id], { tell })
    } else {
      await tell(true)
    }
  }

  const locate = async (id: StopId): Promise<void> => {
    const stop = findStop(id)
    if (!stop) return
    activeDay.value = stop.dayIndex
    // 已经选中的再点一次，也要让地图重新飞过去
    if (selectedId.value === id) {
      selectedId.value = null
      await nextTick()
    }
    selectedId.value = id
  }

  const runIntent = async (intent: string): Promise<void> => {
    const session = current
    const trip = view.value
    if (!session || !trip) return
    const [type, target = '', toDay = ''] = intent.split(':')
    const stop = findStop(target)
    const showDay = (day: number | null): void => {
      if (day !== null && trip.days[day]) activeDay.value = day
    }
    // 聊天里的旧按钮，可能早就改过了：那就带用户去看那个景点，不要点了没反应
    switch (type) {
      case 'visit':
        return stop?.status === 'visited' ? locate(target) : mark(session, 'visit', [target], { echo: intent })
      case 'skip':
        return stop?.status === 'skipped' ? locate(target) : mark(session, 'skip', [target], { echo: intent })
      case 'reset':
        return stop?.status === 'todo' ? locate(target) : reset(target, { echo: intent })
      case 'move':
        return stop?.dayIndex === Number(toDay) ? locate(target) : move(target, Number(toDay))
      case 'visit_day':
      case 'skip_day':
        showDay(Number(target))
        return markDay(type === 'visit_day' ? 'visit' : 'skip', Number(target), { echo: intent })
      case 'locate':
        return locate(target)
      case 'mute':
        return saveProfile({ proactive: false }, 'muted')
      case 'undo':
        return undo()
      default: {
        const reply = answerIntent(intent, trip, latest(session).butler.tone)
        if (!reply) return
        showDay(type === 'today' ? trip.todayIndex : target ? Number(target) : null)
        // 连点两次只答一次
        if (session.asking || isRepeat(session.server, reply)) return
        session.asking = true
        publish(session)
        await post(session, [reply])
        session.asking = false
        publish(session)
      }
    }
  }

  // ============ 打开和切换 ============

  /** 打开时先看哪天：今天，不在行程里就看第一个还有没去的那天 */
  const openingDay = (value: TripView): number =>
    value.todayIndex ?? value.stops.find((stop) => stop.status === 'todo')?.dayIndex ?? 0

  const load = async (id: string, count: number): Promise<void> => {
    const detail = await getButlerTrip(id)
    // 等的时候又点了别的，或者页面已经关了
    if (count !== loadCount) return

    const session: Session = sessions.get(id) ?? {
      id,
      plan: detail.plan,
      server: detail.notes,
      pending: [],
      local: [],
      undoTo: null,
      queue: Promise.resolve(),
      sending: false,
      asking: false,
    }
    session.plan = detail.plan
    sessions.set(id, session)
    current = session

    const prevPlanId = window.sessionStorage.getItem('planId') ?? ''
    if (prevPlanId !== id) {
      window.sessionStorage.removeItem('tripPlan')
      window.sessionStorage.removeItem('graphData')
      window.sessionStorage.setItem('planId', id)
    }
    window.sessionStorage.setItem(LAST_PLAN_KEY, `${id}|${id}`)
    planId.value = id
    plan.value = detail.plan
    aiAvailable.value = detail.ai_available
    selectedId.value = null
    snack.value = null
    stamped.value = null
    happy.value = false
    accept(session, detail.notes)
    activeDay.value = openingDay(viewOf(session))
    if (autoGreet) greet(session)
  }

  const init = async (wanted?: string): Promise<void> => {
    loadCount += 1
    const count = loadCount
    loading.value = true
    loadError.value = ''
    try {
      const list = await listButlers()
      if (count !== loadCount) return
      summaries.value = list

      // 在这页切换过的，回来还看那条；之后又新生成或打开了别的行程，就看新的
      const saved = window.sessionStorage.getItem('planId') ?? ''
      const [base, last] = (window.sessionStorage.getItem(LAST_PLAN_KEY) ?? '').split('|')
      const ids = new Set([wanted, base === saved ? last : '', saved, list[0]?.plan_id])
      let missing = false
      for (const id of ids) {
        if (!id) continue
        try {
          await load(id, count)
          if (wanted && id !== wanted && count === loadCount) showSnack('planMissing')
          return
        } catch (error) {
          // 地址里或上次留下的编号已经没有了，就看下一个；别的错误直接报
          if (!isRefused(error)) throw error
          missing = true
        }
      }
      if (missing && list.length) loadError.value = t('butler.snack.loadFailed')
    } catch {
      if (count === loadCount) loadError.value = t('butler.snack.loadFailed')
    } finally {
      if (count === loadCount) loading.value = false
    }
  }

  const switchTo = async (id: string): Promise<void> => {
    if (!id || (id === planId.value && !loading.value)) return
    loadCount += 1
    const count = loadCount
    loading.value = true
    loadError.value = ''
    try {
      await load(id, count)
    } catch (error) {
      if (count !== loadCount) return
      if (current) showSnack(isRefused(error) ? 'planMissing' : 'switchFailed')
      else loadError.value = t('butler.snack.loadFailed')
    } finally {
      if (count === loadCount) loading.value = false
    }
  }

  // ============ 页面开着时的变化 ============

  // 过了零点，“今天”就变了：重算第几天，管家说当天的第一句
  const checkDate = (): void => {
    const time = new Date()
    if (localDate(time) === localDate(now.value)) return
    now.value = time
    if (current && autoGreet) greet(current)
  }
  const clock = window.setInterval(checkDate, CLOCK_MS)

  // 切到后台时，可能在手机或别的标签页上改过
  const onVisible = (): void => {
    if (current && document.visibilityState === 'visible') void refresh(current).then(checkDate)
  }
  document.addEventListener('visibilitychange', onVisible)

  // 用户可能刚在设置里填了大模型的 key
  const onSettingsUpdated = (): void => {
    if (current) void refresh(current)
  }
  window.addEventListener(RUNTIME_SETTINGS_UPDATED_EVENT, onSettingsUpdated)

  onScopeDispose(() => {
    loadCount += 1
    current = null
    window.clearInterval(clock)
    window.clearTimeout(happyTimer)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener(RUNTIME_SETTINGS_UPDATED_EVENT, onSettingsUpdated)
  })

  return {
    summaries,
    planId,
    plan,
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
    addExhibit,
    editExhibit,
    removeExhibit,
    addJournalEntry,
    editJournalEntry,
    removeJournalEntry,
    changeStopArt,
  }
}

/** 后端明确说不行。断网、超时、服务出错都不算，那些可能已经存上了 */
function isRefused(error: unknown): boolean {
  return error instanceof ButlerApiError && error.status >= 400 && error.status < 500
}

/** 没收到回应不等于没存上：取一份最新的，正好多了一版就当是存上了，否则照旧算失败 */
async function recheck(planId: string, revision: number, error: unknown): Promise<TripNotes> {
  if (isRefused(error)) throw error
  const detail = await getButlerTrip(planId, RECHECK_MS).catch(() => null)
  if (detail?.notes.undo_revision !== revision + 1) throw error
  return detail.notes
}

/** 最后一条已经是这句话，提案也还能点 */
function isRepeat({ messages, revision }: TripNotes, reply: NewButlerMessage): boolean {
  const last = messages[messages.length - 1]
  if (!last || last.tpl !== reply.tpl || JSON.stringify(last.params) !== JSON.stringify(reply.params)) return false
  return !last.proposal || (last.proposal.status === 'open' && last.proposal.base_revision === revision)
}

/** 把本地的话插回当时的位置 */
function withLocal(messages: ButlerMessage[], local: LocalMessage[]): ButlerMessage[] {
  const known = new Set(messages.map((message) => message.id))
  const placed = messages.flatMap((message) => [
    message,
    ...local.filter((item) => item.after === message.id).map((item) => item.message),
  ])
  return [...placed, ...local.filter((item) => !item.after || !known.has(item.after)).map((item) => item.message)]
}

/** 晚到的旧结果。聊天和写请求是分开发的，可能后发先到 */
function isOlder(incoming: TripNotes, known: TripNotes): boolean {
  const incomingAt = Date.parse(incoming.updated_at) || 0
  const knownAt = Date.parse(known.updated_at) || 0
  if (incomingAt !== knownAt) return incomingAt < knownAt
  // 后端的时间只精确到秒，同一秒里再比内容
  return incoming.revision < known.revision || incoming.messages.length < known.messages.length
}

/** 逐条改提案的状态 */
function withProposal(
  notes: TripNotes,
  update: (proposal: ButlerProposal, messageId: string) => ButlerProposal
): TripNotes {
  return {
    ...notes,
    messages: notes.messages.map((message) =>
      message.proposal ? { ...message, proposal: update(message.proposal, message.id) } : message
    ),
  }
}

/**
 * 在本地推演一串动作，规则和后端 butler_service.apply_actions 一样。
 * 对不上的动作直接跳过，由服务器来报错；什么都没变就原样返回。
 */
function applyActions(plan: TripPlan, notes: TripNotes, actions: ButlerAction[]): TripNotes {
  const stops: Record<StopId, StopRecord> = { ...notes.stops }
  const layout: DayLayout = {}
  for (const [day, ids] of Object.entries(notes.layout)) layout[day] = [...ids]
  const updated_at = new Date().toISOString()

  for (const action of actions) {
    if (action.type === 'reorder') {
      const day = String(action.day_index)
      const same = [...(layout[day] ?? [])].sort().join() === [...action.stop_ids].sort().join()
      if (same) layout[day] = [...action.stop_ids]
      continue
    }

    const id = action.stop_id
    const day = Object.keys(layout).find((key) => layout[key].includes(id))
    if (day === undefined) continue
    const record: StopRecord | undefined = stops[id]

    if (action.type === 'move') {
      if (!layout[String(action.to_day)]) continue
      layout[day] = layout[day].filter((item) => item !== id)
      const target = layout[String(action.to_day)]
      target.splice(action.position ?? target.length, 0, id)
    } else if (action.type === 'reset') {
      delete stops[id]
    } else if (action.type === 'edit') {
      if (!record) continue
      stops[id] = {
        ...record,
        date: action.date ?? record.date,
        time: action.time === undefined ? record.time : action.time,
        note: action.note ?? record.note,
        updated_at,
      }
    } else {
      const status = action.type === 'visit' ? 'visited' : 'skipped'
      if (record?.status === status) continue
      stops[id] = {
        status,
        date: (action.type === 'visit' && action.date) || stampTime(dayDate(plan, Number(day)), new Date()).date,
        time: (action.type === 'visit' && action.time) || null,
        note: action.note ?? record?.note ?? '',
        updated_at,
      }
    }
  }

  const isSame = JSON.stringify([stops, layout]) === JSON.stringify([notes.stops, notes.layout])
  if (isSame) return notes
  const revision = notes.revision + 1
  return { ...notes, stops, layout, revision, undo_revision: revision }
}
