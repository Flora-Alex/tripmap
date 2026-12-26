// POI 打卡与行程管家的类型。字段名与后端 schemas.py 保持一致（snake_case），
// 只有 *View 开头/结尾的是前端派生出来的视图模型（camelCase）。

import type { TripPlan } from '@/types'

/** 景点编号：`d{原始第几天，从 0 起}-{当天原始第几个，从 0 起}`，挪天、换顺序都不变 */
export type StopId = string

export interface StopRecord {
  status: 'visited' | 'skipped'
  /** 当地日期 YYYY-MM-DD */
  date: string
  /** 当地时间 HH:mm；补打卡不知道几点时为 null */
  time: string | null
  note: string
  updated_at: string
}

/** key 是第几天（字符串），value 是当天的景点顺序。始终包含全部天和全部景点 */
export type DayLayout = Record<string, StopId[]>

export type ButlerShape = 'circle' | 'squircle' | 'drop' | 'star' | 'cloud' | 'leaf'
export type ButlerTone = 'brief' | 'warm' | 'playful'
export type ButlerMood = 'idle' | 'happy' | 'think' | 'sleep'

export interface ButlerProfile {
  /** 空字符串表示没改过名，前端按 name_seed 取默认名 */
  name: string
  name_seed: number
  shape: ButlerShape
  /** #rrggbb */
  color: string
  tone: ButlerTone
  /** 关掉后管家不再主动说话 */
  proactive: boolean
  /** 用户交代的规矩，最多 300 字 */
  rules: string
}

export type ButlerAction =
  | { type: 'visit'; stop_id: StopId; date?: string; time?: string | null; note?: string }
  | { type: 'skip'; stop_id: StopId; note?: string }
  | { type: 'reset'; stop_id: StopId }
  | { type: 'edit'; stop_id: StopId; date?: string; time?: string | null; note?: string }
  | { type: 'move'; stop_id: StopId; to_day: number; position?: number }
  | { type: 'reorder'; day_index: number; stop_ids: StopId[] }

export type ProposalStatus = 'open' | 'applied' | 'dismissed' | 'stale' | 'undone'

export interface ButlerProposal {
  actions: ButlerAction[]
  /** 提案生成时的 revision，和当前不一致就作废 */
  base_revision: number
  status: ProposalStatus
  applied_revision?: number | null
  /** 仅“顺路重排”有：改前、改后的直线总长（米） */
  before_m?: number | null
  after_m?: number | null
}

export interface QuickReply {
  /** 文案 key 的后缀：butler.quick.{label} */
  label: string
  params?: Record<string, string | number>
  /** 点了之后做什么，见 butler/rules.ts 的 intent 说明 */
  intent: string
}

export interface ButlerMessage {
  id: string
  role: 'user' | 'butler'
  /** user 用户说的；rule 主动说的；basic 没用大模型的回答；ai 大模型的回答 */
  source: 'user' | 'rule' | 'basic' | 'ai'
  /** 用户原话或大模型回答 */
  text?: string | null
  /** 规则消息的文案 key 后缀：butler.say.{tpl}，切换语言时能跟着变 */
  tpl?: string | null
  params?: Record<string, string | number> | null
  proposal?: ButlerProposal | null
  quick?: QuickReply[] | null
  created_at: string
}

export type NewButlerMessage = Omit<ButlerMessage, 'id' | 'created_at'>

export type JournalCategory = 'spot' | 'food' | 'local'
export type ManualExhibitCategory = 'food' | 'local'
export type JournalTargetType = 'spot' | 'exhibit'

export interface JournalExhibit {
  id: string
  name: string
  category: ManualExhibitCategory
  /** 所属第几天（从 1 起） */
  day: number
  /** YYYY-MM-DD */
  date: string
  place: string
  art: string
  created_at: string
}

export interface JournalEntry {
  id: string
  target_type: JournalTargetType
  target_id: string
  text: string
  /** YYYY-MM-DD */
  date: string
  created_at: string
  updated_at: string | null
}

export interface TripNotes {
  plan_id: string
  /** 只在打卡状态或顺序变化时加 1；聊天、改资料不加 */
  revision: number
  stops: Record<StopId, StopRecord>
  layout: DayLayout
  butler: ButlerProfile
  messages: ButlerMessage[]
  /** 已经说过的主动消息，避免重复 */
  fired: string[]
  /** 手动放入收藏盒的美食 / 当地特色展品 */
  exhibits?: JournalExhibit[]
  /** 挂在打卡点或手动展品底下的日记条目 */
  journal_entries?: JournalEntry[]
  /** 打卡点手动覆盖过的手绘小物件 key */
  stop_arts?: Record<StopId, string>
  /** 能撤销的那次改动的 revision；等于当前 revision 才能撤销，否则为 null */
  undo_revision: number | null
  updated_at: string
}

export interface ButlerSummary {
  plan_id: string
  city: string
  cities: string[]
  start_date: string
  end_date: string
  days: number
  total: number
  visited: number
  skipped: number
  profile: ButlerProfile
  updated_at: string
}

export interface ButlerTripDetail {
  plan: TripPlan
  notes: TripNotes
  ai_available: boolean
}

// ============ 前端视图模型 ============

export interface StopView {
  id: StopId
  name: string
  address: string
  description: string
  category: string
  /** 建议游览分钟数 */
  duration: number
  reservation: boolean
  reservationTips: string
  /** 经纬度缺失或为 0 时为 null */
  location: { lng: number; lat: number } | null
  /** 现在排在第几天、当天第几个（都从 0 起） */
  dayIndex: number
  order: number
  /** 显示用编号，如 2-3 */
  label: string
  status: 'todo' | 'visited' | 'skipped'
  record: StopRecord | null
}

export interface DayView {
  index: number
  date: string
  city: string
  isTransfer: boolean
  transferInfo: string
  stops: StopView[]
  visited: number
  skipped: number
  /** 有景点且全部处理完（去过或没去成） */
  done: boolean
}

export type TripPhase = 'before' | 'during' | 'after'

export interface TripView {
  planId: string
  title: string
  startDate: string
  endDate: string
  days: DayView[]
  /** 按天和当天顺序铺平 */
  stops: StopView[]
  total: number
  visited: number
  skipped: number
  finished: boolean
  phase: TripPhase
  /** 今天是第几天（从 0 起），不在行程内为 null */
  todayIndex: number | null
  next: StopView | null
  /** 去过的景点按时间排好的编号，用来连线 */
  route: StopId[]
}

export interface MapPoint {
  id: StopId
  lng: number
  lat: number
  label: string
  name: string
  status: 'todo' | 'visited' | 'skipped'
}
