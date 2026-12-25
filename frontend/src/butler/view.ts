// 把行程原文和打卡记录拼成页面要用的视图，再从一句话里认出说的是哪个景点、哪天。
// 纯函数：现在几点由调用方传进来。

import type { Attraction, TripPlan } from '@/types'
import type {
  ButlerProfile,
  DayView,
  StopId,
  StopRecord,
  StopView,
  TripNotes,
  TripPhase,
  TripView,
} from '@/types/butler'

/** 后端有、但前端 Attraction 里没声明的两个字段 */
type PlanStop = Attraction & {
  reservation_required?: boolean | null
  reservation_tips?: string | null
}

const NAME_COUNT = 12

const pad = (value: number): string => String(value).padStart(2, '0')

/** 当地日期 YYYY-MM-DD */
export function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** 当地时间 HH:mm */
export function localTime(now: Date): string {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

/** 按当地日期读，不经过 UTC，免得差一天 */
export function parseDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

/** 按界面语言显示日期，读不出来就原样显示 */
export function formatDay(value: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  const date = parseDay(value)
  return date ? new Intl.DateTimeFormat(locale, options).format(date) : value
}

/** 现在盖章该记什么时候：过去的日子记那天、不写几点；今天和还没到的都记现在 */
export function stampTime(planned: string, now: Date): { date: string; time: string | null } {
  const today = localDate(now)
  return planned && planned < today ? { date: planned, time: null } : { date: today, time: localTime(now) }
}

/** 没改过名字时，按 name_seed 取一个当地读着顺口的默认名 */
export function butlerName(profile: ButlerProfile, t: (key: string) => string): string {
  return profile.name.trim() || t(`butler.names.${profile.name_seed % NAME_COUNT}`)
}

/** 第几天的日期。行程没写就从出发日往后推，和后端的算法一致；推不出来返回空字符串 */
export function dayDate(plan: TripPlan, index: number): string {
  const written = plan.days[index]?.date
  if (isDate(written)) return written
  if (!isDate(plan.start_date)) return ''
  const [year, month, day] = plan.start_date.split('-').map(Number)
  return localDate(new Date(year, month - 1, day + index))
}

/**
 * 去过的景点按时间先后排。传进来的要是行程里的顺序。
 * 没记几点的，跟在同一天里排在它前面的那个后面。
 */
export function sortVisited(stops: StopView[]): StopView[] {
  const lastTime = new Map<string, string>()
  return stops
    .filter((stop) => stop.status === 'visited')
    .map((stop) => {
      const date = stop.record?.date ?? ''
      const time = stop.record?.time ?? lastTime.get(date) ?? ''
      lastTime.set(date, time)
      return { stop, key: `${date} ${time}` }
    })
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((item) => item.stop)
}

export function buildTripView(planId: string, plan: TripPlan, notes: TripNotes, now: Date): TripView {
  const today = localDate(now)
  const planDays = plan.days ?? []

  const planStops = new Map<StopId, PlanStop>()
  planDays.forEach((day, dayIndex) => {
    const attractions = day.attractions ?? []
    attractions.forEach((stop, stopIndex) => planStops.set(`d${dayIndex}-${stopIndex}`, stop))
  })

  const days = planDays.map((day, index): DayView => {
    const stops: StopView[] = []
    for (const id of notes.layout[String(index)] ?? []) {
      const planStop = planStops.get(id)
      if (planStop) stops.push(toStopView(id, planStop, index, stops.length, notes.stops[id] ?? null))
    }
    const visited = stops.filter((stop) => stop.status === 'visited').length
    const skipped = stops.filter((stop) => stop.status === 'skipped').length
    return {
      index,
      date: dayDate(plan, index),
      city: day.city || plan.city || '',
      isTransfer: Boolean(day.is_transfer_day),
      transferInfo: day.transfer_info ?? '',
      stops,
      visited,
      skipped,
      done: stops.length > 0 && visited + skipped === stops.length,
    }
  })

  const stops = days.flatMap((day) => day.stops)
  const visited = days.reduce((sum, day) => sum + day.visited, 0)
  const skipped = days.reduce((sum, day) => sum + day.skipped, 0)

  const dates = days.map((day) => day.date).filter(Boolean).sort()
  const startDate = dates[0] ?? ''
  const endDate = dates[dates.length - 1] ?? ''
  const phase = phaseOf(today, startDate, endDate)
  const todayIndex = days.findIndex((day) => day.date === today)

  // 下一站：途中从今天往后找，前几天漏掉的不算；已结束就没有下一站
  const next =
    phase === 'after'
      ? undefined
      : stops.find(
          (stop) => stop.status === 'todo' && (phase === 'before' || days[stop.dayIndex].date >= today)
        )

  return {
    planId,
    title: (plan.cities?.length ? plan.cities : [plan.city]).join(' · '),
    startDate,
    endDate,
    days,
    stops,
    total: stops.length,
    visited,
    skipped,
    finished: stops.length > 0 && visited + skipped === stops.length,
    phase,
    todayIndex: todayIndex >= 0 ? todayIndex : null,
    next: next ?? null,
    route: sortVisited(stops).map((stop) => stop.id),
  }
}

/** 比一比撤销前后，说清撤了什么。key 是文案后缀，butler.snack 和 butler.say 里各有一句 */
export function whatUndone(
  before: TripView,
  after: TripView
): { key: string; params: Record<string, string | number> } {
  const facts = ({ status, record }: StopView): string =>
    [status, record?.date, record?.time, record?.note].join('|')
  const old = new Map(before.stops.map((stop) => [stop.id, stop]))
  const changed = after.stops
    .map((stop) => {
      const was = old.get(stop.id) ?? stop
      return { stop, was, moved: stop.dayIndex !== was.dayIndex, edited: facts(stop) !== facts(was) }
    })
    .filter((item) => item.moved || item.edited)
  // 挪进挪出的不算，只看两边都有的那些前后换了没有
  const reordered = after.days.filter((day) => {
    const ids = day.stops.map((stop) => stop.id)
    const oldIds = before.days[day.index].stops.map((stop) => stop.id)
    return ids.filter((id) => oldIds.includes(id)).join() !== oldIds.filter((id) => ids.includes(id)).join()
  })

  const count = changed.length + reordered.length
  if (!count) return { key: 'undone', params: {} }
  if (count > 1) {
    const allTodo = !reordered.length && changed.every(({ stop, moved }) => !moved && stop.status === 'todo')
    return { key: allTodo ? 'undoneTodoMany' : 'undoneMany', params: { count } }
  }
  if (!changed.length) return { key: 'undoneOrder', params: { day: reordered[0].index + 1 } }

  const { stop, was, moved } = changed[0]
  const { name, status } = stop
  const statusKey = { todo: 'undoneTodo', visited: 'undoneVisited', skipped: 'undoneSkipped' }[status]
  if (moved) {
    // 没去成的挪天时会先改回待去，撤销就两样一起回去
    const key = status === 'skipped' && was.status === 'todo' ? 'undoneMoveSkipped' : 'undoneMove'
    return { key, params: { name, day: stop.dayIndex + 1 } }
  }
  return { key: status === was.status ? 'undoneRecord' : statusKey, params: { name } }
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function phaseOf(today: string, startDate: string, endDate: string): TripPhase {
  if (!startDate || today < startDate) return 'before'
  return today > endDate ? 'after' : 'during'
}

function toStopView(
  id: StopId,
  stop: PlanStop,
  dayIndex: number,
  order: number,
  record: StopRecord | null
): StopView {
  const label = `${dayIndex + 1}-${order + 1}`
  const lng = Number(stop.location?.longitude)
  const lat = Number(stop.location?.latitude)
  return {
    id,
    name: stop.name?.trim() || label,
    address: stop.address ?? '',
    description: stop.description ?? '',
    category: stop.category ?? '',
    duration: stop.visit_duration || 0,
    reservation: Boolean(stop.reservation_required),
    reservationTips: stop.reservation_tips?.trim() ?? '',
    location: lng && lat ? { lng, lat } : null,
    dayIndex,
    order,
    label,
    status: record?.status ?? 'todo',
    record,
  }
}

// ============ 从一句话里认出景点和日期 ============

const CJK_DIGITS = '一二三四五六七八九'
const EN_NUMBERS =
  'one two three four five six seven eight nine ten first second third fourth fifth sixth seventh eighth ninth tenth'
const DAY_PATTERNS = [
  /第\s*([0-9]{1,2}|[一二两三四五六七八九十]{1,3})\s*[天日]/,
  /([0-9]{1,2}|[一二三四五六七八九十]{1,3})\s*日目/,
  /\bd(?:ay)? ?([0-9]{1,2})\b/,
  /\b([0-9]{1,2})(?:st|nd|rd|th) day\b/,
  new RegExp(`\\bday (${EN_NUMBERS.replace(/ /g, '|')})\\b`),
  new RegExp(`\\b(${EN_NUMBERS.replace(/ /g, '|')}) day\\b`),
]
const MONTH_DAY = /([0-9]{1,2})\s*[月/]\s*([0-9]{1,2})\s*[日号]?/
const LAST_DAY = /最后一天|最終日|\blast day\b/
/** 说了日子，但认不准是第几天，要问一句 */
const VAGUE_DAY =
  /大[前后]天|前天|[0-9两二三四五六七八九十]天|[这前后]几天|每天|周[一二三四五六日天末]|星期|礼拜|[0-9]{1,2}\s*[号日]|一昨日|おととい|しあさって|曜|来週|毎日|\b(day before yesterday|every day|week\w*|(mon|tues|wednes|thurs|fri|satur|sun)day)\b/
/** 先比长的：“day after tomorrow” 里也有 tomorrow */
const RELATIVE_DAYS: [RegExp, number][] = [
  [/后天|明後日|あさって|\bday after tomorrow\b/, 2],
  [/明天|明日|あした|\btomorrows?\b/, 1],
  [/昨天|昨日|きのう|\byesterdays?\b/, -1],
  [/今天|今日|今晚|きょう|\b(todays?|tonight)\b/, 0],
]
const ANY_DAY = [...DAY_PATTERNS, MONTH_DAY, LAST_DAY, VAGUE_DAY, ...RELATIVE_DAYS.map(([pattern]) => pattern)]

/** 太常见的词和字，不拿去对景点名 */
const COMMON_WORDS =
  /^(the|and|for|not|you|this|that|with|from|have|been|went|gone|going|visit\w*|skip\w*|move|mark|done|dont|didnt|see|saw|day|today|what|where|when|which|how|next|last|left|first|open|time|stop|place|plan|trip|best|route|order|some|here|there|now|can|get|got|did|are|was|all|any|need|want|show|tell|just|like|map|our|your|who|why|will|would|should|could|make|about)$/
const COMMON_CHARS =
  '我你他她们的地得了过没不去到来都也还又再就把给在是有和跟从这那个里上下中大小前后一二三四五六七八九十天日月年点时分今明昨刚才已经记成改回打卡盖章玩逛看走完想要先别行見間場所何'

/** 第几天（从 0 起）；out 不在行程里；away 说了“明天”之类但今天不在行程里；unknown 认不准；null 没提 */
export type SaidDay = number | 'out' | 'away' | 'unknown' | null

/** 全角转半角、去掉字母上的音调、转小写，英文单词里的 ' 和 - 去掉。浊音符号要留着，所以拆开后再合回去 */
const fold = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/([a-z])[-'’‘‐‑](?=[a-z])/g, '$1')

const onlyLetters = (text: string): string => text.replace(/[^\p{L}\p{N}\p{M}]+/gu, '')

const cityNames = (view: TripView): string => view.days.map((day) => fold(day.city)).join(' ')

/** 整个名字，中间允许夹空白和标点 */
const fullNamePattern = (clean: string): RegExp => {
  const head = /^[a-z0-9]/.test(clean) ? '(?:^|[^a-z0-9])' : ''
  const tail = /[a-z0-9]$/.test(clean) ? '(?![a-z0-9])' : ''
  return new RegExp(head + [...clean].join('[^\\p{L}\\p{N}]*') + tail, 'gu')
}

/** 名字里最长的、话里也有的那一段，没有就是空的。城市名不算：每个景点都可能带着它 */
function partSaid(name: string, text: string, cities: string): string {
  // 英文从单词开头对起，不然 art 会对上 department
  const words = text
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !COMMON_WORDS.test(word) && !cities.includes(word))
    .filter((word) => new RegExp(`(^|[^a-z0-9])${word}`).test(name))
  if (words.length) return words.join(' ')

  const letters = onlyLetters(name)
  for (let size = letters.length; size >= 2; size -= 1) {
    for (let at = 0; at + size <= letters.length; at += 1) {
      const part = letters.slice(at, at + size)
      // 两个假名太容易碰巧对上
      const isWeak = /[a-z0-9]/.test(part) || (size < 3 && /[\u3040-\u30ff]/.test(part))
      if (!isWeak && text.includes(part) && !cities.includes(part)) return part
    }
  }
  return ''
}

/**
 * 话里说到了哪些景点。rest 是剩下的话：说全名的换成 \uE000，只说了一部分的直接拿掉。
 * said 是说了几个名字：只说“神社”、对上好几个景点的，也只算一个。
 */
export function findStops(text: string, view: TripView): { stops: StopView[]; rest: string; said: number } {
  const names = new Map<string, StopView[]>()
  for (const stop of view.stops) {
    const name = fold(stop.name)
    const outside = name.replace(/\(.*?\)|\[.*?\]|【.*?】|〔.*?〕/g, ' ')
    for (const clean of new Set([name, outside].map(onlyLetters))) {
      if (clean.length >= 2) names.set(clean, [...(names.get(clean) ?? []), stop])
    }
  }

  // 先认长的并从话里拿掉，说“浅草寺商店街”时就不会又对上“浅草寺”
  let rest = fold(text)
  const found = new Set<StopView>()
  const said = new Set<string>()
  for (const [clean, stops] of [...names].sort(([a], [b]) => b.length - a.length)) {
    const without = rest.replace(fullNamePattern(clean), ' \uE000 ')
    if (without === rest) continue
    rest = without
    said.add(clean)
    stops.forEach((stop) => found.add(stop))
  }

  // 剩下的话里，只说了一部分的。几个都沾边时，留说得更全的那个
  const cities = cityNames(view)
  const words = ANY_DAY.reduce((said, pattern) => said.replace(pattern, ' '), rest)
  const hits = view.stops
    .filter((stop) => !found.has(stop))
    .map((stop) => ({ stop, part: partSaid(fold(stop.name), words, cities) }))
    .filter((hit) => hit.part)
  for (const { stop, part } of hits) {
    if (hits.some((other) => other.part.length > part.length && other.part.includes(part))) continue
    found.add(stop)
    said.add(part)
    rest = rest.split(part).join(' ')
  }
  return { stops: view.stops.filter((stop) => found.has(stop)), rest, said: said.size }
}

/** 名字里有用户打的那个字的，比如“寺去过了” */
export function findNear(text: string, view: TripView): StopView[] {
  const common = COMMON_CHARS + cityNames(view)
  const typed = [...text].filter((char) => /\p{Script=Han}/u.test(char) && !common.includes(char))
  return view.stops.filter((stop) => typed.some((char) => fold(stop.name).includes(char)))
}

/** 十二 → 12，两 → 2，third → 3 */
const toNumber = (text: string): number => {
  if (/^[0-9]+$/.test(text)) return Number(text)
  const english = EN_NUMBERS.split(' ').indexOf(text)
  if (english >= 0) return (english % 10) + 1
  if (text === '两') return 2
  if (!text.includes('十')) return CJK_DIGITS.indexOf(text) + 1
  const [tens, ones] = text.split('十')
  return (tens ? CJK_DIGITS.indexOf(tens) + 1 : 1) * 10 + CJK_DIGITS.indexOf(ones || ' ') + 1
}

/** 话里说的是哪天。对着 findStops 的 rest 用 */
export function findDay(text: string, view: TripView): SaidDay {
  const inTrip = (index: number): SaidDay => (view.days[index] ? index : 'out')

  if (LAST_DAY.test(text)) return inTrip(view.days.length - 1)
  for (const pattern of DAY_PATTERNS) {
    const found = pattern.exec(text)
    if (found) return inTrip(toNumber(found[1]) - 1)
  }
  const monthDay = MONTH_DAY.exec(text)
  if (monthDay) {
    const written = `${monthDay[1].padStart(2, '0')}-${monthDay[2].padStart(2, '0')}`
    return inTrip(view.days.findIndex((day) => day.date.slice(5) === written))
  }
  if (VAGUE_DAY.test(text)) return 'unknown'
  for (const [pattern, offset] of RELATIVE_DAYS) {
    if (pattern.test(text)) return view.todayIndex === null ? 'away' : inTrip(view.todayIndex + offset)
  }
  return null
}
