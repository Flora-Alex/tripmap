// 管家的规则：什么时候主动说话、不用大模型时怎么听懂一句话。全是纯函数。
//
// intent 是快捷按钮点了之后要做的事，天数都从 0 起（和 to_day、day_index 一致）：
//   next / progress / today / reserve / day:{n} / tidy:{n} / ask:{stop_id}   管家回一条消息，见 answerIntent
//   visit:{stop_id} / skip:{stop_id} / reset:{stop_id} / visit_day:{n} / skip_day:{n} / move:{stop_id}:{to_day} / undo   直接改
//   locate:{stop_id} / mute / profile / noop
// 文案在 butler.say.{tpl}、butler.quick.{label}，里面显示的天数从 1 起。

import type { WeatherInfo } from '@/types'
import type {
  ButlerAction,
  ButlerProposal,
  ButlerTone,
  DayView,
  NewButlerMessage,
  QuickReply,
  StopView,
  TripNotes,
  TripView,
} from '@/types/butler'
import { distanceM, formatDistance, isLocated, nearestDay, routeLengthM, tidyOrder } from './geo'
import { findDay, findNear, findStops, localDate, type SaidDay } from './view'

export type DueMessage = { firedKey: string; message: NewButlerMessage }
export type BasicAnswer = {
  reply: NewButlerMessage
  run?: ButlerAction[]
  /** 要撤销上一步。撤成了，reply 里换上 whatUndone 的那句；撤不了就改发 answerIntent('undo') */
  undo?: true
}

type Params = Record<string, string | number>

/** 一条消息里最多列几个景点 */
const MAX_LISTED = 6

// ============ 拼消息的小工具 ============

const quick = (label: string, intent: string, params?: Params): QuickReply =>
  params ? { label, intent, params } : { label, intent }

const butler = (
  tpl: string,
  params: Params = {},
  replies: QuickReply[] = [],
  proposal: ButlerProposal | null = null
): NewButlerMessage => ({ role: 'butler', source: 'rule', tpl, params, quick: replies, proposal })

/** 要报“没去成几个”的话。一个都没有时换成不提这件事的那句，别说“没去成 0 个” */
const counted = (tpl: string, params: Params, replies?: QuickReply[]): NewButlerMessage =>
  butler(params.skipped ? tpl : `${tpl}Clean`, params, replies)

/** 最常说的这些，三种口气各写了一句。贴心（warm）用不带后缀的 */
const TONED =
  /^(hello|greet|backfill|day(Tidy|Done|DoneTomorrow|DoneTomorrowClean|DonePast)?|visited(Reserve)?|skipped(None|Day)?|finished(Clean)?|next(Plain)?|progress(Clean)?|mark(Visited|Skipped|Reset)|status(Todo|Visited))$/

const inTone = (message: NewButlerMessage, tone: ButlerTone): NewButlerMessage =>
  tone !== 'warm' && TONED.test(message.tpl ?? '') ? { ...message, tpl: `${message.tpl}_${tone}` } : message

/** base_revision 由后端改写成保存那一刻的值，这里填 0 占位 */
const propose = (actions: ButlerAction[], before_m?: number, after_m?: number): ButlerProposal => ({
  actions,
  base_revision: 0,
  status: 'open',
  before_m,
  after_m,
})

const isTodo = (stop: StopView): boolean => stop.status === 'todo'

const firstTodo = (view: TripView): StopView | undefined => view.stops.find(isTodo)

const leftCount = (view: TripView): number => view.total - view.visited - view.skipped

/** 2026-12-27 → 12/27 */
const shortDate = (date: string): string => date.split('-').slice(1).map(Number).join('/')

/** 名字里有汉字或假名就用顿号，否则用逗号 */
const joinNames = (stops: StopView[]): string => {
  const names = stops.slice(0, MAX_LISTED).map((stop) => stop.name)
  const separator = /[\u3040-\u30ff\u3400-\u9fff]/.test(names.join('')) ? '、' : ', '
  return names.join(separator) + (stops.length > MAX_LISTED ? '…' : '')
}

/** 行程里抄来的句子：去掉末尾标点，免得和文案里的句号叠在一起 */
const quoted = (text: string): string => {
  const clean = text.trim().replace(/[。．.！!；;，,\s]+$/u, '')
  return clean.length > 80 ? `${clean.slice(0, 80)}…` : clean
}

const straightTo = (from: StopView | undefined, to: StopView): string =>
  from?.location && to.location ? formatDistance(distanceM(from.location, to.location)) : ''

const notPast = (day: DayView, view: TripView): boolean => day.index >= (view.todayIndex ?? 0)

/** 每天一个按钮，点了是 {type}:{n} */
const dayButtons = (days: DayView[], label: string, type: string): QuickReply[] =>
  days.map((day) => quick(label, `${type}:${day.index}`, { day: day.index + 1 }))

const noSuchDay = (view: TripView): NewButlerMessage => butler('noSuchDay', { count: view.days.length })

const allDone = (view: TripView): NewButlerMessage =>
  counted('allDone', { visited: view.visited, skipped: view.skipped })

// ============ 主动说话 ============

/** 打开或切换行程时，最多两条 */
export function dueOnOpen(view: TripView, notes: TripNotes, now: Date): DueMessage[] {
  if (!notes.butler.proactive) return []
  const due: DueMessage[] = []
  const add = (firedKey: string, message: NewButlerMessage | null): void => {
    if (message && !notes.fired.includes(firedKey)) {
      due.push({ firedKey, message: inTone(message, notes.butler.tone) })
    }
  }

  add('hello', helloMessage(view))
  if (view.phase === 'after') {
    const day = view.days.find((item) => item.stops.some(isTodo))
    if (day) add(`backfill:${day.index}`, backfillMessage(day))
  } else {
    if (needReserve(view).length) add('reserve', reserveReply(view))
    if (view.todayIndex !== null) add(`day:${localDate(now)}`, dayStartMessage(view.days[view.todayIndex]))
  }
  return due.slice(0, 2)
}

/** 动作成功后，最多一条 */
export function dueAfterAction(before: TripView, after: TripView, notes: TripNotes): DueMessage[] {
  if (!notes.butler.proactive) return []
  const once = (firedKey: string, message: NewButlerMessage): DueMessage[] =>
    notes.fired.includes(firedKey) ? [] : [{ firedKey, message: inTone(message, notes.butler.tone) }]

  // 还没出发就全记完了，不算走完
  if (after.finished) {
    return before.finished || after.phase === 'before' ? [] : once('finished', finishedMessage(after))
  }

  const oldStatus = new Map(before.stops.map((stop) => [stop.id, stop.status]))
  const changed = after.stops.filter((stop) => stop.status !== oldStatus.get(stop.id))

  // 没去成、后面还有合适的一天：先问要不要挪，这个比“这天走完了”更要紧。一次好几个没去成的，不逐个问
  const missed = changed.filter((stop) => stop.status === 'skipped')
  const skipped = after.phase === 'after' || missed.length > 1 ? undefined : missed[0]
  const later = skipped ? after.days.filter((day) => day.index > skipped.dayIndex && notPast(day, after)) : []
  const target = skipped && nearestDay(skipped, after.days[skipped.dayIndex].city, later)
  if (skipped && target) {
    const params: Params = { name: skipped.name, day: target.index + 1 }
    if (target.meters !== null) params.distance = formatDistance(target.meters)
    return once(
      `skipped:${skipped.id}`,
      butler(params.distance ? 'skipped' : 'skippedPlain', params, [
        ...dayButtons([after.days[target.index]], 'moveTo', `move:${skipped.id}`),
        quick('dropIt', 'noop'),
      ])
    )
  }

  // 没去成的挪走以后，这一天也算刚处理完
  const doneDay = after.days.find((day) => {
    const old = before.days[day.index]
    return day.done && !(old?.done && old.stops.length <= day.stops.length)
  })
  if (doneDay) {
    const isOff = missed.length > 1 && after.phase !== 'after'
    const message = isOff ? dayOffMessage(after, doneDay) : dayDoneMessage(after, doneDay)
    return once(`day_done:${doneDay.index}`, message)
  }
  if (skipped && later.length) return once(`skipped:${skipped.id}`, butler('skippedNone', { name: skipped.name }))

  // 只在途中、打的是今天的卡时才说下一站；补前几天的不插话
  const visited = changed.find((stop) => stop.status === 'visited')
  if (visited && after.next && after.phase === 'during' && visited.dayIndex === after.todayIndex) {
    return once(`visited:${visited.id}`, visitedMessage(visited, after.next))
  }
  return []
}

function helloMessage(view: TripView): NewButlerMessage {
  const start = {
    before: quick('day', 'day:0', { day: 1 }),
    during: quick('today', 'today'),
    after: quick('progress', 'progress'),
  }
  return butler('hello', { title: view.title, days: view.days.length, total: view.total }, [
    start[view.phase],
    quick('profile', 'profile'),
  ])
}

function dayStartMessage(day: DayView): NewButlerMessage | null {
  if (day.done) return null
  const params: Params = { day: day.index + 1, city: day.city }
  const info = day.isTransfer ? quoted(day.transferInfo) : ''
  const todo = day.stops.filter(isTodo)
  if (!todo.length) return info ? butler('dayMoveOnly', { ...params, info }) : butler('dayFree', params)

  const first = todo[0]
  const replies = [quick('firstStop', `locate:${first.id}`)]
  Object.assign(params, { count: todo.length, name: first.name })
  const tidy = tidyOrder(day.stops)
  if (tidy) replies.push(quick('tidy', `tidy:${day.index}`))
  if (info) return butler('dayMove', { ...params, info }, replies)
  if (!tidy) return butler('day', params, replies)
  return butler('dayTidy', { ...params, saved: formatDistance(tidy.beforeM - tidy.afterM) }, replies)
}

function visitedMessage(stop: StopView, next: StopView): NewButlerMessage {
  const distance = straightTo(stop, next)
  const tpl = `visited${distance ? '' : 'Plain'}${next.reservation ? 'Reserve' : ''}`
  return butler(tpl, { name: stop.name, next: next.name, distance }, [
    quick('seeNext', `locate:${next.id}`),
    quick('skipNext', `skip:${next.id}`),
  ])
}

function dayDoneMessage(view: TripView, day: DayView): NewButlerMessage {
  const dayNumber = day.index + 1
  const other = view.phase === 'after' ? view.days.find((item) => item.stops.some(isTodo)) : undefined
  if (other) {
    const left = other.stops.filter(isTodo)
    const nextDay = other.index + 1
    return butler('dayDonePast', { day: dayNumber, nextDay, left: left.length }, [
      quick('dayVisited', `visit_day:${other.index}`, { day: nextDay }),
      quick('self', `locate:${left[0].id}`),
    ])
  }

  const next = view.next
  if (!next) return butler('dayDoneLast', { day: dayNumber })
  if (day.index === view.todayIndex && next.dayIndex === day.index + 1) {
    return counted('dayDoneTomorrow', { visited: day.visited, skipped: day.skipped, next: next.name }, [
      quick('tomorrow', `day:${next.dayIndex}`),
    ])
  }
  const nextDay = next.dayIndex + 1
  return butler('dayDone', { day: dayNumber, nextDay, next: next.name }, [
    quick('day', `day:${next.dayIndex}`, { day: nextDay }),
  ])
}

/** 一天里剩下的一次都标成了没去成 */
function dayOffMessage(view: TripView, day: DayView): NewButlerMessage {
  const next = view.next
  const replies = next ? dayButtons([view.days[next.dayIndex]], 'day', 'day') : []
  return butler('skippedDay', { day: day.index + 1, count: day.skipped }, replies)
}

function backfillMessage(day: DayView): NewButlerMessage {
  const left = day.stops.filter(isTodo)
  return butler('backfill', { day: day.index + 1, count: left.length, names: joinNames(left) }, [
    quick('allVisited', `visit_day:${day.index}`),
    quick('self', `locate:${left[0].id}`),
    quick('later', 'noop'),
  ])
}

function finishedMessage(view: TripView): NewButlerMessage {
  const meters = routeLengthM(view)
  if (!meters) return allDone(view)
  const { visited, skipped } = view
  return counted('finished', { visited, skipped, distance: formatDistance(meters) })
}

// ============ 问一句答一句：快捷按钮和基础模式共用 ============

/** 会得到一条回答的 intent；其余（直接改的、定位的、noop）返回 null。undo 是撤不了时说的那句 */
export function answerIntent(intent: string, view: TripView, tone: ButlerTone): NewButlerMessage | null {
  const reply = plainAnswer(intent, view)
  return reply && inTone(reply, tone)
}

/** 在聊天里点了按钮、改好以后又没有别的话要说时，回一句改成了什么。view 是改好以后的 */
export function echoIntent(intent: string, view: TripView, tone: ButlerTone): NewButlerMessage | null {
  const [type, target] = intent.split(':')
  if (type === 'skip_day' && view.phase !== 'after') return inTone(dayOffMessage(view, view.days[Number(target)]), tone)
  if (type === 'skip_day' || type === 'visit_day') return dayReply(view, Number(target))
  const stop = view.stops.find((item) => item.id === target)
  if (!stop) return null
  const tpl = { todo: 'markReset', visited: 'markVisited', skipped: 'markSkipped' }[stop.status]
  return inTone(butler(tpl, { name: stop.name }), tone)
}

function plainAnswer(intent: string, view: TripView): NewButlerMessage | null {
  const [type, target] = intent.split(':')
  if (type === 'next') return nextReply(view)
  if (type === 'progress') return progressReply(view)
  if (type === 'today') return todayReply(view)
  if (type === 'reserve') return reserveReply(view)
  if (type === 'day') return dayReply(view, Number(target))
  if (type === 'tidy') return tidyReply(view, Number(target))
  if (type === 'undo') return butler('undoNone')
  const stop = type === 'ask' ? view.stops.find((item) => item.id === target) : undefined
  return stop ? statusReply(stop, view) : null
}

/** 为什么是基础模式。同一种原因每条行程只说一次 */
export function explainBasic(reason: 'noKey' | 'offline'): DueMessage {
  return {
    firedKey: `basic:${reason}`,
    message: { ...butler(reason === 'noKey' ? 'whyNoKey' : 'whyOffline'), source: 'basic' },
  }
}

function nextReply(view: TripView): NewButlerMessage {
  if (!view.total) return butler('empty')
  if (view.finished) return allDone(view)

  const next = view.next
  if (!next) {
    const missed = firstTodo(view)
    const replies = missed ? [quick('locateName', `locate:${missed.id}`, { name: missed.name })] : []
    const params: Params = { left: leftCount(view), name: missed?.name ?? '' }
    return view.phase === 'after'
      ? butler('tripOver', { ...params, date: shortDate(view.endDate) }, replies)
      : butler('nextNone', params, replies)
  }

  const lastId = view.route[view.route.length - 1]
  const last = view.stops.find((stop) => stop.id === lastId)
  const distance = straightTo(last, next)
  const tpl = `next${distance ? '' : 'Plain'}${next.reservation ? 'Reserve' : ''}`
  const replies = [quick('seeNext', `locate:${next.id}`)]
  if (view.phase === 'during') replies.push(quick('went', `visit:${next.id}`))
  return butler(tpl, { name: next.name, day: next.dayIndex + 1, from: last?.name ?? '', distance }, replies)
}

function progressReply(view: TripView): NewButlerMessage {
  if (!view.total) return butler('empty')
  if (view.finished) return allDone(view)
  return counted(
    'progress',
    { visited: view.visited, total: view.total, skipped: view.skipped, left: leftCount(view) },
    view.phase === 'after' ? [] : [quick('next', 'next')]
  )
}

function todayReply(view: TripView): NewButlerMessage {
  if (view.todayIndex !== null) return dayReply(view, view.todayIndex)
  const first = firstTodo(view)
  if (view.phase === 'before' && first && view.startDate) {
    return butler('notStarted', { date: shortDate(view.startDate), name: first.name }, [
      quick('day', `day:${first.dayIndex}`, { day: first.dayIndex + 1 }),
    ])
  }
  return nextReply(view)
}

function dayReply(view: TripView, index: number): NewButlerMessage {
  const day = view.days[index]
  if (!day) return noSuchDay(view)
  const params: Params = { day: index + 1, date: shortDate(day.date), city: day.city }
  if (!day.stops.length) return butler('dayEmpty', params)
  if (day.done) return counted('dayHandled', { ...params, visited: day.visited, skipped: day.skipped })

  const left = day.stops.filter(isTodo)
  const replies = [quick('firstStop', `locate:${left[0].id}`)]
  if (tidyOrder(day.stops)) replies.push(quick('tidy', `tidy:${index}`))
  Object.assign(params, { count: day.stops.length, names: joinNames(left) })
  const handled = day.stops.length - left.length
  return handled ? butler('dayLeft', { ...params, handled }, replies) : butler('dayList', params, replies)
}

/** 待去、要预约的。已经过去的日子漏记的不算，再提醒也没用 */
const needReserve = (view: TripView): StopView[] =>
  view.phase === 'after'
    ? []
    : view.stops.filter((stop) => isTodo(stop) && stop.reservation && notPast(view.days[stop.dayIndex], view))

function reserveReply(view: TripView): NewButlerMessage {
  if (view.phase === 'after') return nextReply(view)
  const stops = needReserve(view)
  if (!stops.length) return butler('reserveNone')
  const tips = stops
    .filter((stop) => stop.reservationTips)
    .slice(0, 3)
    .map((stop) => (stops.length > 1 ? `${stop.name}: ` : '') + quoted(stop.reservationTips))
    .join('; ')
  return butler(tips ? 'reserveTips' : 'reserve', { count: stops.length, names: joinNames(stops), tips }, [
    quick('locateFirst', `locate:${stops[0].id}`),
  ])
}

/** 顺路重排只出提案，用户点了才改 */
function tidyReply(view: TripView, index: number): NewButlerMessage {
  const day = view.days[index]
  if (!day) return noSuchDay(view)
  const tidy = tidyOrder(day.stops)
  if (!tidy) {
    const todo = day.stops.filter(isTodo)
    const located = todo.filter(isLocated).length
    const why = todo.length < 2 ? 'tidyFew' : located < 3 && located < todo.length ? 'tidyNoSpot' : 'tidyNone'
    return butler(why, { day: index + 1 })
  }
  return butler(
    'tidy',
    { day: index + 1, before: formatDistance(tidy.beforeM), after: formatDistance(tidy.afterM) },
    [],
    propose([{ type: 'reorder', day_index: index, stop_ids: tidy.ids }], tidy.beforeM, tidy.afterM)
  )
}

/** 说到哪个景点，就说它现在记的是什么。要改，让用户自己点 */
function statusReply(stop: StopView, view: TripView): NewButlerMessage {
  const { id, name, record } = stop
  const locate = quick('locate', `locate:${id}`)
  const reset = quick('reset', `reset:${id}`)
  if (stop.status === 'visited' && record) {
    const date = shortDate(record.date)
    return record.time
      ? butler('statusVisited', { name, date, time: record.time }, [reset, locate])
      : butler('statusVisitedPlain', { name, date }, [reset, locate])
  }
  if (stop.status === 'skipped') return butler('statusSkipped', { name }, [reset, quick('wentAfterAll', `visit:${id}`)])
  // 行程结束后还没记的，去没去它并不知道
  return butler(
    view.phase === 'after' ? 'statusUnmarked' : 'statusTodo',
    { name, day: stop.dayIndex + 1, order: stop.order + 1 },
    [quick('went', `visit:${id}`), quick('missed', `skip:${id}`), locate]
  )
}

// ============ 基础模式：不用大模型，听懂中英日三种话 ============
//
// 话说得再像，也可能是“没去”“想去”“朋友去过”。所以听到的话几乎不直接改记录，只说现在记的是什么、给按钮。
// 会直接动手的只有 understand() 里那两处：整句话正好是“某某去过了”，或者正好是“撤销”。
// 下面这些对着 findStops() 的 rest 匹配：景点名已经拿掉，全角转半角、转小写，英文里没有 ' 和 -（didn't → didnt）。

/** “某某去过了”只认这几种说法，多一个字都不算。\uE000 是景点名 */
const VISITED = [
  /^[嗯哦噢啊]*(我们?)?(刚刚?|已经)?\uE000(我们?)?(刚|已经)?(去过了?|去了|打卡了|到了)[啦啊呀哦哈]*$/,
  /^[嗯哦噢啊]*(我们?)?(刚刚?|已经)?(去过|去了|打卡了)\uE000了?[啦啊呀哦哈]*$/,
  /^\uE000[にへは]?(行った|行きました)よ?$/,
  /^(i|we)( just| have|ve)? (visited|been to|went to) \uE000$/,
  /^\uE000 (is )?done$/,
]
const UNDO = [
  /^(我|帮我|请)?(刚才|刚刚)?(撤销|撤回|记错|点错|按错)(了|吧|一下|上一步|刚才的)*$/,
  /^(さっきの|今の)?[をは]?(取り消し|元に戻し)(てください|て)?$/,
  /^(please )?undo( it| that| this| please| the last (one|step|change))*$/,
]
const MENTIONS_UNDO = /撤销|撤回|[记点按弄搞]错|取消(刚才|上一)|取り消|元に戻|間違え|\b(undo|revert|mistake|thats wrong)\b/

/** 说了这些就不挪、不重排 */
const REFUSED = /不[要用想能挪移]|先不|别|甭|ないで|ません(?!でした)|たくない|\b(dont|do not|not|never|cant|wont)\b/
const MOVE = /挪|移[到去动]|[改换调放排]到(?=[第明后最下周星大0-9])|推迟|延后|移(し|す|動(して|させ))|ずら|変更し|後回し|延期|\b(move|shift|push|postpone|reschedule)\b/
const TIDY = /重排|重新排|[调换排理改].{0,3}(顺序|路线)|优化|並べ替|並び替|最適|効率|近い順|\b(tidy|reorder|rearrange|optimi[sz]e|shortest|(best|better) (route|order))\b/
/** 点了景点名时，“顺路去了某某”不是要重排 */
const LOOSE_TIDY = /顺路|順路|順番/
const RESERVE = /预约|预定|预订|订票|抢票|予約|\b(reserv\w*|book(ing|ed)?)\b/
const WEATHER = /天气|雨|气温|温度|天気|気温|\b(weather|rain(y|ing)?|temperature|forecast|sunny)\b/
const UNKNOWN = /营业|开门|关门|闭馆|开放|几点[开关]|票价|门票|多少钱|价格|走路|步行|多久|怎么[去走坐]|排队|人多|堵车|営業|開館|閉館|何時|料金|値段|いくら|徒歩|混雑|行き方|\b(open(s|ing)?|clos(e|es|ed|ing)|hours|price|cost|fee|how much|how long|walk(ing)?|crowd(ed)?|queue|traffic)\b/
/** 这两条用来分清是在说“二条城关门了”，还是在问“二条城几点关门” */
const TOLD = /[了过没]|済|閉ま|った|ました|\b(was|were|is|its|went|walked|booked|bought|got|didnt|couldnt)\b/
const ASKING = /[?吗嗎哪几]|多[少久远]|什么|怎么|有没有|[了过]没有?$|いつ|何|どこ|どう|いくら|か[。\s]*$|^\s*(is|are|was|were|do|does|did|can|could|should|will|has|have)\b|\b(what|when|how|which|where)\b/
const NEXT = /下一?[站个处]|接下来|次(は|の|に|へ|どこ)|つぎ|この後|このあと|\bnext\b/
const NOT_GOING = /不(想|打算|准备|能|用)?去|别去|去不[了成]|跳过|略过|取消|行か(ない|なく)|行きません|やめ|スキップ|飛ばし|\b(skip|cancel|not going|wont go|dont (want|go))\b/
/** 说的是一整天。“京都去过了”也会对上，反正只是把没记的列出来 */
const WHOLE_DAY =
  /[都全].{0,3}(没|不|打.?卡|[去逛玩看走][过了完成])|[走逛玩]完|整天|(全部|全て|すべて|ぜんぶ|どこも).{0,6}[行回見終]|\b(did|done|saw|finished|visited|been to|went to|skip(ped)?|missed) (it |them )?(all|every\w*)\b|\b(all|every\w*) (is |are )?(done|visited|finished)\b|\bdone for (today|the day)\b/
/** 说的是一整天一个都没去。“都没落下”“都没逛够”不是没去，“都去了没”是在问 */
const NONE_GONE = [
  /([都全]部?[还也]?|一个[都也]|哪[儿里个]?[都也])没(能|有|来得及)?([去逛玩看走到赶](?!.?[完够])|[\s.。!~]*$)/,
  /[都全]部?[还也]?(不(想|能|打算|准备)?再?去|去不[了成])|[天日][我们]*没(能|有)?去成?[了\s.。!~]*$/,
  /(((全部|全て|すべて|ぜんぶ|どれも)(?!は)|どこ[にへ]?も|(一|ひと)つも|[一1].所も).{0,4}|[今昨]日は?)行([けか]な(い|かった)(?!と)|[けき]ません|っ?てい?(ない|なかった|ません))/,
  /\b(didnt|did not|havent|have not|couldnt|could not) (go|been|visit|visited|see|seen|make it)( to)?( any\w*| at all| today| yesterday)\b/,
  /\b(skip(ped)?|missed) (it |them )?(all|every\w*)\b/,
]
const WHERE = /去哪|どこ(に|へ)?行|\bwhere\b/
const PROGRESS = /进度|走到哪|几个|多少个|还剩|剩下|还有(几|多少|哪)|去[了过]多少|哪些|進捗|進み|残り|いくつ|何(か所|箇所|ヶ所|カ所|個)|どこまで|\b(progress|how many|how far|remaining|left|status)\b/
/** 像是在说去没去某个地方 */
const GOING = /[去到逛玩][了过完成]|没[去逛]|不去|打卡|盖章|记成|行[っきけか]|スキップ|\b(visited|been|went|go|going|saw|did|didnt|done|skip(ped)?|missed|mark)\b/
const MUTE = /闭嘴|别(再)?(说|吵|主动|提醒)|不[要用](再)?(说|提醒|主动)|[请你]安静|安静(一?[点会]|一下)|^安静[!。.~]*$|静かに|黙|通知.*(いら|不要|止)|^quiet[!.]*$|\b(mute|be quiet|shut up|stop (talking|reminding)|dont (talk|remind))\b/
const THANKS = /谢谢|多谢|感谢|辛苦|ありがと|\b(thanks?|thx)\b/
const HELLO = /你好|您好|哈喽|嗨|早安|[早晚]上好|こんにち|こんばん|おはよう|はじめまして|\b(hi|hello|hey|good (morning|evening))\b/

export function answerBasic(text: string, view: TripView, tone: ButlerTone, weather: WeatherInfo[]): BasicAnswer {
  const answer = view.total ? understand(text, view, weather) : { reply: butler('empty') }
  return { ...answer, reply: { ...inTone(answer.reply, tone), source: 'basic' } }
}

function understand(text: string, view: TripView, weather: WeatherInfo[]): BasicAnswer {
  const { stops, rest, said } = findStops(text, view)
  const only = stops.length === 1 ? stops[0] : undefined
  // 排在今天以后的不直接记，多半是说错了
  const lastDay = view.phase === 'after' ? view.days.length : (view.todayIndex ?? -1)
  if (only && isTodo(only) && only.dayIndex <= lastDay && isExactly(VISITED, rest)) {
    return { reply: butler('markVisited', { name: only.name }), run: [{ type: 'visit', stop_id: only.id }] }
  }
  if (!stops.length && isExactly(UNDO, rest)) return { reply: butler('undone'), undo: true }
  return { reply: respond(rest, stops, said, view, weather) }
}

/** 整句话正好是其中一种说法。标点不算字，但带问号的是在问；中日文不看空格 */
function isExactly(patterns: RegExp[], text: string): boolean {
  if (text.includes('?')) return false
  const spaced = text.replace(/[\s\p{P}~]+/gu, ' ').trim()
  const joined = spaced.replace(/ /g, '')
  return patterns.some((pattern) => pattern.test(spaced) || pattern.test(joined))
}

/** 只回答，不改记录 */
function respond(
  rest: string,
  stops: StopView[],
  said: number,
  view: TripView,
  weather: WeatherInfo[]
): NewButlerMessage {
  const only = stops.length === 1 ? stops[0] : undefined
  const day = findDay(rest, view)

  // “能不能、要不要”里的“不能、不要”不是拒绝
  if (!REFUSED.test(rest.replace(/(.)不\1/g, ''))) {
    if (only && MOVE.test(rest)) return moveReply(only, day, view)
    if (TIDY.test(rest) || (!stops.length && LOOSE_TIDY.test(rest))) {
      if (day === 'out') return noSuchDay(view)
      return tidyReply(view, typeof day === 'number' ? day : (stops[0]?.dayIndex ?? defaultDay(view)))
    }
    if (!stops.length && MENTIONS_UNDO.test(rest)) return butler('undoAsk', {}, [quick('undo', 'undo')])
    if (!stops.length && MOVE.test(rest) && day !== null) return whichReply(rest, view)
  }

  if (!stops.length && MUTE.test(rest)) return butler('muteAsk', {}, [quick('mute', 'mute')])
  if (!stops.length || !TOLD.test(rest) || ASKING.test(rest)) {
    if (RESERVE.test(rest)) return only ? reserveStopReply(only) : reserveReply(view)
    if (WEATHER.test(rest)) return weatherReply(view, day ?? stops[0]?.dayIndex ?? defaultDay(view), weather)
    if (UNKNOWN.test(rest)) return butler('unknown')
  }

  if (only) return statusReply(only, view)
  if (said > 1) return butler('named', { names: joinNames(stops) }, askButtons(stops))
  if (stops.length) return butler('pick', {}, askButtons(stops))
  const noneGone = NONE_GONE.some((pattern) => pattern.test(rest))
  if (noneGone || WHOLE_DAY.test(rest)) return wholeDayReply(day, view, noneGone)
  if (NEXT.test(rest)) {
    const next = view.next
    if (!next || !NOT_GOING.test(rest)) return nextReply(view)
    return butler('skipNextAsk', { name: next.name, day: next.dayIndex + 1 }, [
      quick('missed', `skip:${next.id}`),
      quick('keepIt', 'noop'),
    ])
  }
  if (day === 'out') return noSuchDay(view)
  if (day === 'away') return todayReply(view)
  if (day === 'unknown') return butler('pickDay', {}, dayButtons(view.days, 'day', 'day'))
  if (day !== null) return dayReply(view, day)
  if (WHERE.test(rest)) return nextReply(view)
  if (PROGRESS.test(rest)) return progressReply(view)
  if (GOING.test(rest)) return whichReply(rest, view)
  if (THANKS.test(rest)) return butler('welcome')
  const topics = ['next', 'progress', 'reserve'].map((intent) => quick(intent, intent))
  return butler(HELLO.test(rest) ? 'greet' : 'help', {}, topics)
}

/** 没说哪天时，按今天算；今天不在行程里就按下一站那天 */
const defaultDay = (view: TripView): number =>
  view.todayIndex ?? view.next?.dayIndex ?? firstTodo(view)?.dayIndex ?? 0

const askButtons = (stops: StopView[]): QuickReply[] =>
  stops.slice(0, MAX_LISTED).map((stop) => quick('askName', `ask:${stop.id}`, { name: stop.name }))

/** 没对上景点：先列名字里有用户打的那个字的，比如“寺去过了”；没有就列待去的，当天的在前 */
function whichReply(rest: string, view: TripView): NewButlerMessage {
  const near = findNear(rest, view)
  const today = defaultDay(view)
  const rank = (stop: StopView): number => (isTodo(stop) ? 2 : 0) + (stop.dayIndex === today ? 1 : 0)
  const listed = [...(near.length ? near : view.stops)].sort((a, b) => rank(b) - rank(a))
  return butler(near.length ? 'pick' : 'noMatch', {}, askButtons(listed))
}

/** “今天都去了”“整天都没去”：把那天没记的列出来，由用户点 */
function wholeDayReply(day: SaidDay, view: TripView, noneGone: boolean): NewButlerMessage {
  if (day === 'out') return noSuchDay(view)
  if (view.finished) return allDone(view)
  if (day === 'unknown') {
    const days = view.days.filter((item) => item.stops.some(isTodo))
    const [label, type] = noneGone ? ['daySkipped', 'skip_day'] : ['dayVisited', 'visit_day']
    return butler('pickDay', {}, dayButtons(days, label, type))
  }
  const index = typeof day === 'number' ? day : defaultDay(view)
  const left = view.days[index].stops.filter(isTodo)
  if (!left.length) return dayReply(view, index)
  const [tpl, label, type] = noneGone
    ? ['dayMissed', 'thisDaySkipped', 'skip_day']
    : ['dayUnmarked', 'thisDayVisited', 'visit_day']
  return butler(tpl, { day: index + 1, names: joinNames(left) }, [
    quick(label, `${type}:${index}`, { count: left.length }),
    quick('self', `locate:${left[0].id}`),
  ])
}

/** 挪天只出提案，没说清哪天就给按钮选 */
function moveReply(stop: StopView, day: SaidDay, view: TripView): NewButlerMessage {
  const { id, name } = stop
  if (day === 'out') return noSuchDay(view)
  if (stop.status === 'visited') return butler('moveVisited', { name })
  if (typeof day !== 'number') {
    const days = view.days.filter((item) => item.index !== stop.dayIndex && notPast(item, view))
    return butler('moveWhen', { name }, dayButtons(days, 'moveTo', `move:${id}`))
  }
  if (stop.dayIndex === day) return butler('moveSame', { name, day: day + 1 })
  const actions: ButlerAction[] = [{ type: 'move', stop_id: id, to_day: day }]
  // 没去成的挪过去，是想再去一次
  if (stop.status === 'skipped') actions.unshift({ type: 'reset', stop_id: id })
  return butler('moveAsk', { name, day: day + 1 }, [], propose(actions))
}

function reserveStopReply(stop: StopView): NewButlerMessage {
  const { name } = stop
  if (!stop.reservation) return butler('reserveStopNone', { name })
  const tips = quoted(stop.reservationTips)
  return tips ? butler('reserveStopTips', { name, tips }) : butler('reserveStop', { name })
}

/** 只复述行程里写的，并说明不是实时 */
function weatherReply(view: TripView, index: Exclude<SaidDay, null>, weather: WeatherInfo[]): NewButlerMessage {
  const day = typeof index === 'number' ? view.days[index] : undefined
  if (!day) return butler('weatherNone')
  const sameDay = weather.filter((item) => item.date === day.date)
  const info = sameDay.find((item) => item.city === day.city) ?? sameDay[0]
  const words = [...new Set([info?.day_weather, info?.night_weather].filter(Boolean))].join(' / ')
  if (!info || !words) return butler('weatherNone')

  // 温度没解析出来时后端会写成 0，两个都是 0 就不说
  const temps = [Number(info.day_temp) || 0, Number(info.night_temp) || 0]
  const params: Params = { day: day.index + 1, weather: words }
  if (!temps.some(Boolean)) return butler('weatherPlain', params)
  return butler('weather', { ...params, low: Math.min(...temps), high: Math.max(...temps) })
}
