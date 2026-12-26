import axios, { type AxiosRequestConfig } from 'axios'
import type {
  AttractionRecommendationData,
  AttractionRecommendationResponse,
  BackendRuntimeSettings,
  RuntimeSettings,
  TripFormData,
  TripHistoryItem,
  TripPlanResponse,
  TripTaskEvent,
} from '@/types'
import type {
  ButlerAction,
  ButlerProfile,
  ButlerSummary,
  ButlerTripDetail,
  JournalTargetType,
  ManualExhibitCategory,
  NewButlerMessage,
  StopId,
  TripNotes,
} from '@/types/butler'
import { i18n } from '@/i18n'

const ENV_API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''
const ENV_AMAP_WEB_JS_KEY = import.meta.env.VITE_AMAP_WEB_JS_KEY ?? ''
const RUNTIME_API_BASE_STORAGE_KEY = 'tripstar.runtime.api_base_url'
const RUNTIME_AMAP_WEB_JS_KEY_STORAGE_KEY = 'tripstar.runtime.amap_web_js_key'
const RUNTIME_GOOGLE_MAPS_API_KEY_STORAGE_KEY = 'tripstar.runtime.google_maps_api_key'
const DEFAULT_RUNTIME_BACKEND_SETTINGS: BackendRuntimeSettings = {
  vite_amap_web_key: '',
  vite_amap_web_js_key: '',
  google_maps_api_key: '',
  google_maps_proxy: '',
  xhs_cookie: '',
  openai_api_key: '',
  openai_base_url: '',
  openai_model: '',
}

export const RUNTIME_SETTINGS_UPDATED_EVENT = 'tripstar:runtime-settings-updated'
const t = i18n.global.t

const normalizeBaseUrl = (value: string | null | undefined): string => {
  const text = String(value ?? '').trim()
  return text.replace(/\/+$/, '')
}

const normalizeText = (value: unknown): string => String(value ?? '').trim()

const resolveDefaultApiBaseUrl = (): string => {
  const fromEnv = normalizeBaseUrl(ENV_API_BASE_URL)
  if (fromEnv) return fromEnv
  // 同源部署（Docker / 云端）：API 与前端在同一 origin 下
  if (typeof window !== 'undefined' && window.location) {
    return normalizeBaseUrl(window.location.origin) || ''
  }
  // 仅本地开发 fallback
  return 'http://localhost:8000'
}

const DEFAULT_API_BASE_URL = resolveDefaultApiBaseUrl()
const DEFAULT_AMAP_WEB_JS_KEY = normalizeText(ENV_AMAP_WEB_JS_KEY)

interface SubmitTripPlanResponse {
  task_id: string
  plan_id: string
  status: 'processing'
  ws_url: string
  message: string
}

interface GenerateTripPlanOptions {
  onTaskCreated?: (task: SubmitTripPlanResponse) => void
  onTaskEvent?: (event: TripTaskEvent) => void
}

interface RuntimeSettingsApiResponse {
  success: boolean
  message?: string
  data?: Partial<BackendRuntimeSettings>
}

interface TripHistoryResponse {
  items?: TripHistoryItem[]
}

export const getRuntimeApiBaseUrl = (): string => {
  if (typeof window === 'undefined') {
    return DEFAULT_API_BASE_URL
  }
  const saved = normalizeBaseUrl(window.localStorage.getItem(RUNTIME_API_BASE_STORAGE_KEY))
  return saved || DEFAULT_API_BASE_URL
}

export const setRuntimeApiBaseUrl = (value: string): string => {
  const normalized = normalizeBaseUrl(value) || DEFAULT_API_BASE_URL
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(RUNTIME_API_BASE_STORAGE_KEY, normalized)
  }
  return normalized
}

export const getRuntimeMapJsKey = (): string => {
  if (typeof window === 'undefined') {
    return DEFAULT_AMAP_WEB_JS_KEY
  }
  const saved = normalizeText(window.localStorage.getItem(RUNTIME_AMAP_WEB_JS_KEY_STORAGE_KEY))
  return saved || DEFAULT_AMAP_WEB_JS_KEY
}

export const setRuntimeMapJsKey = (value: string): string => {
  const normalized = normalizeText(value)
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(RUNTIME_AMAP_WEB_JS_KEY_STORAGE_KEY, normalized)
  }
  return normalized
}

export const getRuntimeGoogleMapsApiKey = (): string => {
  if (typeof window === 'undefined') return ''
  return normalizeText(window.localStorage.getItem(RUNTIME_GOOGLE_MAPS_API_KEY_STORAGE_KEY))
}

export const setRuntimeGoogleMapsApiKey = (value: string): string => {
  const normalized = normalizeText(value)
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(RUNTIME_GOOGLE_MAPS_API_KEY_STORAGE_KEY, normalized)
  }
  return normalized
}

const getWsBaseUrl = (): string => getRuntimeApiBaseUrl().replace(/^http/i, 'ws').replace(/\/+$/, '')

// ========== 用户记忆：本地生成并持久化匿名 user_id ==========
const USER_ID_STORAGE_KEY = 'tripstar.user_id'

export const getOrCreateUserId = (): string => {
  if (typeof window === 'undefined') return ''
  let uid = window.localStorage.getItem(USER_ID_STORAGE_KEY)
  if (!uid) {
    const cryptoObj = window.crypto as Crypto | undefined
    uid =
      cryptoObj && typeof cryptoObj.randomUUID === 'function'
        ? cryptoObj.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`
    window.localStorage.setItem(USER_ID_STORAGE_KEY, uid)
  }
  return uid
}

const normalizeBackendRuntimeSettings = (
  data?: Partial<BackendRuntimeSettings>
): BackendRuntimeSettings => ({
  vite_amap_web_key: normalizeText(data?.vite_amap_web_key ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.vite_amap_web_key),
  vite_amap_web_js_key: normalizeText(
    data?.vite_amap_web_js_key ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.vite_amap_web_js_key
  ),
  google_maps_api_key: normalizeText(
    data?.google_maps_api_key ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.google_maps_api_key
  ),
  google_maps_proxy: normalizeText(
    data?.google_maps_proxy ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.google_maps_proxy
  ),
  xhs_cookie: normalizeText(data?.xhs_cookie ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.xhs_cookie),
  openai_api_key: normalizeText(data?.openai_api_key ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.openai_api_key),
  openai_base_url:
    normalizeText(data?.openai_base_url ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.openai_base_url) ||
    DEFAULT_RUNTIME_BACKEND_SETTINGS.openai_base_url,
  openai_model:
    normalizeText(data?.openai_model ?? DEFAULT_RUNTIME_BACKEND_SETTINGS.openai_model) ||
    DEFAULT_RUNTIME_BACKEND_SETTINGS.openai_model,
})

const emitRuntimeSettingsUpdated = () => {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(RUNTIME_SETTINGS_UPDATED_EVENT))
}

const apiClient = axios.create({
  timeout: 0, // 无超时限制，等待后端返回结果
  headers: {
    'Content-Type': 'application/json'
  }
})

// 请求拦截器
apiClient.interceptors.request.use(
  (config) => {
    config.baseURL = getRuntimeApiBaseUrl()
    if (import.meta.env.DEV) {
      console.log('发送请求:', config.method?.toUpperCase(), config.url)
    }
    return config
  },
  (error) => {
    console.error('请求错误:', error)
    return Promise.reject(error)
  }
)

// 响应拦截器
apiClient.interceptors.response.use(
  (response) => {
    if (import.meta.env.DEV) {
      console.log('收到响应:', response.status, response.config.url)
    }
    return response
  },
  (error) => {
    console.error('响应错误:', error.response?.status, error.message)
    return Promise.reject(error)
  }
)

export async function getBackendRuntimeSettings(): Promise<BackendRuntimeSettings> {
  try {
    const response = await apiClient.get<RuntimeSettingsApiResponse>('/api/settings')
    return normalizeBackendRuntimeSettings(response.data?.data)
  } catch (error: any) {
    console.error('读取运行时配置失败:', error)
    throw new Error(error.response?.data?.detail || error.message || '读取配置失败')
  }
}

export async function updateBackendRuntimeSettings(
  updates: Partial<BackendRuntimeSettings>
): Promise<BackendRuntimeSettings> {
  try {
    const response = await apiClient.put<RuntimeSettingsApiResponse>('/api/settings', updates)
    return normalizeBackendRuntimeSettings(response.data?.data)
  } catch (error: any) {
    console.error('保存运行时配置失败:', error)
    throw new Error(error.response?.data?.detail || error.message || '保存配置失败')
  }
}

export async function getRuntimeSettings(): Promise<RuntimeSettings> {
  const backend = await getBackendRuntimeSettings()
  const apiBaseUrl = getRuntimeApiBaseUrl()
  const mapJsKey = getRuntimeMapJsKey() || backend.vite_amap_web_js_key

  // 同步 Google Maps API Key 到 localStorage 供前端地图组件读取
  if (backend.google_maps_api_key) {
    setRuntimeGoogleMapsApiKey(backend.google_maps_api_key)
  }

  return {
    api_base_url: apiBaseUrl,
    ...backend,
    vite_amap_web_js_key: mapJsKey,
  }
}

export async function saveRuntimeSettings(settings: RuntimeSettings): Promise<RuntimeSettings> {
  const previousApiBaseUrl = getRuntimeApiBaseUrl()
  const targetApiBaseUrl = normalizeBaseUrl(settings.api_base_url) || previousApiBaseUrl
  const updates: Partial<BackendRuntimeSettings> = {
    vite_amap_web_key: settings.vite_amap_web_key,
    vite_amap_web_js_key: settings.vite_amap_web_js_key,
    google_maps_api_key: settings.google_maps_api_key,
    google_maps_proxy: settings.google_maps_proxy,
    xhs_cookie: settings.xhs_cookie,
    openai_api_key: settings.openai_api_key,
    openai_base_url: settings.openai_base_url,
    openai_model: settings.openai_model,
  }
  setRuntimeApiBaseUrl(targetApiBaseUrl)

  let backend: BackendRuntimeSettings
  try {
    backend = await updateBackendRuntimeSettings(updates)
  } catch (error) {
    setRuntimeApiBaseUrl(previousApiBaseUrl)
    throw error
  }

  const apiBaseUrl = setRuntimeApiBaseUrl(targetApiBaseUrl)
  const mapJsKey = setRuntimeMapJsKey(settings.vite_amap_web_js_key || backend.vite_amap_web_js_key)
  setRuntimeGoogleMapsApiKey(settings.google_maps_api_key || backend.google_maps_api_key)

  emitRuntimeSettingsUpdated()

  return {
    api_base_url: apiBaseUrl,
    ...backend,
    vite_amap_web_js_key: mapJsKey || backend.vite_amap_web_js_key,
  }
}

/**
 * 提交旅行规划任务（立即返回 task_id）
 */
export async function submitTripPlan(formData: TripFormData): Promise<SubmitTripPlanResponse> {
  try {
    const payload = { ...formData, user_id: getOrCreateUserId() }
    const response = await apiClient.post('/api/trip/plan', payload)
    return response.data
  } catch (error: any) {
    console.error('提交旅行计划失败:', error)
    throw new Error(error.response?.data?.detail || error.message || t('api.submitTripPlanFailed'))
  }
}

/**
 * 轮询任务状态
 */
export async function pollTaskStatus(taskId: string): Promise<any> {
  try {
    const response = await apiClient.get(`/api/trip/status/${taskId}`)
    return response.data
  } catch (error: any) {
    console.error('查询任务状态失败:', error)
    throw new Error(error.response?.data?.detail || error.message || t('api.queryTaskStatusFailed'))
  }
}

export async function getTripHistory(limit = 8): Promise<TripHistoryItem[]> {
  try {
    const response = await apiClient.get<TripHistoryResponse>('/api/trip/history', {
      params: { limit },
    })
    return Array.isArray(response.data?.items) ? response.data.items : []
  } catch (error: any) {
    console.error('查询历史计划失败:', error)
    throw new Error(error.response?.data?.detail || error.message || t('api.queryTaskStatusFailed'))
  }
}

const resolveTaskWsUrl = (wsUrl: string): string =>
  wsUrl.startsWith('ws://') || wsUrl.startsWith('wss://') ? wsUrl : `${getWsBaseUrl()}${wsUrl}`

function subscribeTripTask(
  wsUrl: string,
  options?: GenerateTripPlanOptions
): Promise<TripPlanResponse> {
  return new Promise((resolve, reject) => {
    let settled = false
    const socket = new WebSocket(wsUrl)

    const safeResolve = (value: TripPlanResponse) => {
      if (settled) return
      settled = true
      socket.close()
      resolve(value)
    }

    const safeReject = (error: unknown) => {
      if (settled) return
      settled = true
      socket.close()
      reject(error)
    }

    socket.onmessage = (ev) => {
      try {
        const event = JSON.parse(ev.data) as TripTaskEvent
        options?.onTaskEvent?.(event)

        if (event.status === 'completed') {
          if (!event.result) {
            safeReject(new Error(t('api.generateTripPlanFailed')))
            return
          }
          safeResolve(event.result)
          return
        }

        if (event.status === 'failed') {
          safeReject(new Error(event.error || event.message || t('api.generateTripPlanFailed')))
        }
      } catch (err) {
        safeReject(err)
      }
    }

    socket.onerror = () => {
      safeReject(new Error(t('api.generateTripPlanFailed')))
    }

    socket.onclose = () => {
      if (!settled) {
        safeReject(new Error(t('api.generateTripPlanFailed')))
      }
    }
  })
}

/**
 * 生成旅行计划
 */
export async function generateTripPlan(
  formData: TripFormData,
  options?: GenerateTripPlanOptions
): Promise<TripPlanResponse> {
  const task = await submitTripPlan(formData)
  options?.onTaskCreated?.(task)
  return subscribeTripTask(resolveTaskWsUrl(task.ws_url), options)
}

/**
 * 重新挂接一个已提交的任务。
 * 页面刷新、WebSocket 断线或代理空闲超时后，后端任务可能仍在继续执行。
 */
export async function resumeTripPlan(
  taskId: string,
  options?: GenerateTripPlanOptions
): Promise<TripPlanResponse> {
  const status = await pollTaskStatus(taskId)

  if (status?.status === 'completed' && status.result) {
    return status.result as TripPlanResponse
  }
  if (status?.status === 'failed') {
    throw new Error(status.error || t('api.generateTripPlanFailed'))
  }

  return subscribeTripTask(resolveTaskWsUrl(`/api/trip/ws/${taskId}`), options)
}

/**
 * 健康检查
 */
export async function healthCheck(): Promise<any> {
  try {
    const response = await apiClient.get('/health')
    return response.data
  } catch (error: any) {
    console.error('健康检查失败:', error)
    throw new Error(error.message || t('api.healthCheckFailed'))
  }
}

// ========== 用户偏好记忆管理 ==========
export interface UserMemoryItem {
  memory_id: string
  content: string
  source: string
  weight: number
  create_time: number
  last_access_time: number
}

export async function listUserMemory(userId: string): Promise<UserMemoryItem[]> {
  const response = await apiClient.get('/api/memory/list', { params: { user_id: userId } })
  return response.data?.data ?? []
}

export async function addExplicitMemory(userId: string, content: string) {
  const response = await apiClient.post('/api/memory/add-explicit', null, {
    params: { user_id: userId, content },
  })
  return response.data
}

export async function clearUserMemory(userId: string) {
  const response = await apiClient.delete('/api/memory/clear', { params: { user_id: userId } })
  return response.data
}

export async function deleteMemoryItem(userId: string, memoryId: string) {
  const response = await apiClient.delete('/api/memory/item', {
    params: { user_id: userId, memory_id: memoryId },
  })
  return response.data
}

// ========== 行程管家与 POI 打卡 ==========
const BUTLER_TIMEOUT_MS = 15000
// 后端等大模型最多 45 秒，这里要更长：前端先放弃的话，会出现一句话被回答两次
const BUTLER_CHAT_TIMEOUT_MS = 60000

/** 管家接口失败时统一抛这个。没收到回应（断网、超时）时 status 为 0、code 为 network */
export class ButlerApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ButlerApiError'
    this.status = status
    this.code = code
  }
}

const toButlerApiError = (error: unknown): ButlerApiError => {
  if (!axios.isAxiosError(error)) return new ButlerApiError(0, 'unknown', String(error))
  if (!error.response) return new ButlerApiError(0, 'network', error.message)
  const detail = error.response.data?.detail
  return new ButlerApiError(error.response.status, detail?.code ?? 'unknown', detail?.message ?? error.message)
}

async function requestButler<T>(config: AxiosRequestConfig): Promise<T> {
  let data: T | null | undefined
  try {
    const response = await apiClient.request<{ data?: T | null }>({ timeout: BUTLER_TIMEOUT_MS, ...config })
    data = response.data?.data
  } catch (error) {
    throw toButlerApiError(error)
  }
  // 后端还没更新时，同源部署会把不认识的地址当页面返回，状态码也是 200
  if (data === undefined || data === null) throw new ButlerApiError(0, 'bad_response', 'empty response')
  return data
}

const butlerPath = (planId: string): string => `/api/butlers/${encodeURIComponent(planId)}`

export function listButlers(limit = 50): Promise<ButlerSummary[]> {
  return requestButler({ method: 'get', url: '/api/butlers', params: { limit } })
}

export function getButlerTrip(planId: string, timeout = BUTLER_TIMEOUT_MS): Promise<ButlerTripDetail> {
  return requestButler({ method: 'get', url: butlerPath(planId), timeout })
}

export function applyButlerActions(
  planId: string,
  body: { actions: ButlerAction[]; base_revision?: number; message_id?: string }
): Promise<TripNotes> {
  return requestButler({ method: 'post', url: `${butlerPath(planId)}/actions`, data: body })
}

export function undoButlerActions(planId: string, revision: number): Promise<TripNotes> {
  return requestButler({ method: 'post', url: `${butlerPath(planId)}/undo`, data: { revision } })
}

export function updateButlerProfile(
  planId: string,
  patch: Partial<Omit<ButlerProfile, 'name_seed'>>
): Promise<TripNotes> {
  return requestButler({ method: 'put', url: `${butlerPath(planId)}/profile`, data: patch })
}

export function appendButlerMessages(
  planId: string,
  messages: NewButlerMessage[],
  firedKey?: string
): Promise<TripNotes> {
  return requestButler({
    method: 'post',
    url: `${butlerPath(planId)}/messages`,
    data: { messages, fired_key: firedKey },
  })
}

export function dismissButlerProposal(planId: string, messageId: string): Promise<TripNotes> {
  return requestButler({
    method: 'post',
    url: `${butlerPath(planId)}/messages/${encodeURIComponent(messageId)}/dismiss`,
  })
}

export function chatWithButler(
  planId: string,
  body: { message: string; language: string; today: string; now: string; butler_name: string }
): Promise<TripNotes> {
  return requestButler({
    method: 'post',
    url: `${butlerPath(planId)}/chat`,
    data: body,
    timeout: BUTLER_CHAT_TIMEOUT_MS,
  })
}

// ========== 旅行展柜与日记 ==========

export function createJournalExhibit(
  planId: string,
  body: {
    name: string
    category: ManualExhibitCategory
    day: number
    date?: string
    place?: string
    art: string
    first_entry?: string
    entry_date?: string
  }
): Promise<TripNotes> {
  return requestButler({
    method: 'post',
    url: `${butlerPath(planId)}/exhibits`,
    data: body,
  })
}

export function updateJournalExhibit(
  planId: string,
  exhibitId: string,
  body: Partial<{
    name: string
    category: ManualExhibitCategory
    day: number
    date: string
    place: string
    art: string
  }>
): Promise<TripNotes> {
  return requestButler({
    method: 'put',
    url: `${butlerPath(planId)}/exhibits/${encodeURIComponent(exhibitId)}`,
    data: body,
  })
}

export function deleteJournalExhibit(planId: string, exhibitId: string): Promise<TripNotes> {
  return requestButler({
    method: 'delete',
    url: `${butlerPath(planId)}/exhibits/${encodeURIComponent(exhibitId)}`,
  })
}

export function createJournalEntry(
  planId: string,
  body: {
    target_type: JournalTargetType
    target_id: string
    text: string
    date: string
  }
): Promise<TripNotes> {
  return requestButler({
    method: 'post',
    url: `${butlerPath(planId)}/journal-entries`,
    data: body,
  })
}

export function updateJournalEntry(
  planId: string,
  entryId: string,
  body: Partial<{ text: string; date: string }>
): Promise<TripNotes> {
  return requestButler({
    method: 'put',
    url: `${butlerPath(planId)}/journal-entries/${encodeURIComponent(entryId)}`,
    data: body,
  })
}

export function deleteJournalEntry(planId: string, entryId: string): Promise<TripNotes> {
  return requestButler({
    method: 'delete',
    url: `${butlerPath(planId)}/journal-entries/${encodeURIComponent(entryId)}`,
  })
}

export function setButlerStopArt(planId: string, stopId: StopId, art: string | null): Promise<TripNotes> {
  return requestButler({
    method: 'put',
    url: `${butlerPath(planId)}/stop-arts/${encodeURIComponent(stopId)}`,
    data: { art },
  })
}

// ========== 景点推荐与搜图 ==========
const ATTRACTIONS_RECOMMEND_TIMEOUT_MS = 90000
const POI_PHOTO_TIMEOUT_MS = 20000

export class AttractionsApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'AttractionsApiError'
    this.status = status
    this.code = code
  }
}

const toAttractionsApiError = (error: unknown): AttractionsApiError => {
  if (error instanceof AttractionsApiError) return error
  if (!axios.isAxiosError(error)) {
    return new AttractionsApiError(0, 'unknown', String(error))
  }
  if (!error.response) {
    return new AttractionsApiError(0, 'network', error.message)
  }
  const detail = error.response.data?.detail
  if (detail && typeof detail === 'object') {
    const code = typeof detail.code === 'string' ? detail.code : 'unknown'
    const msg = typeof detail.message === 'string' ? detail.message : error.message
    return new AttractionsApiError(error.response.status, code, msg)
  }
  if (typeof detail === 'string' && detail.trim()) {
    return new AttractionsApiError(error.response.status, 'unknown', detail.trim())
  }
  return new AttractionsApiError(error.response.status, 'unknown', error.message)
}

export async function getAttractionRecommendations(params: {
  city: string
  interest?: string
  language?: string
  refresh?: boolean
  cacheOnly?: boolean
}): Promise<AttractionRecommendationData> {
  try {
    const response = await apiClient.get<AttractionRecommendationResponse>('/api/attractions/recommend', {
      params: {
        city: params.city,
        interest: params.interest ?? '',
        language: params.language ?? 'zh-CN',
        refresh: Boolean(params.refresh),
        ...(params.cacheOnly ? { cache_only: true } : {}),
      },
      timeout: ATTRACTIONS_RECOMMEND_TIMEOUT_MS,
    })
    const payload = response.data?.data
    if (!payload || !Array.isArray(payload.items)) {
      throw new AttractionsApiError(0, 'bad_response', 'empty recommendation payload')
    }
    return payload
  } catch (error) {
    throw toAttractionsApiError(error)
  }
}

export async function getAttractionPhoto(name: string, city?: string): Promise<string> {
  const cleanName = name.trim()
  if (!cleanName) return ''
  try {
    const response = await apiClient.get<{ success?: boolean; data?: { photo_url?: string } }>('/api/poi/photo', {
      params: {
        name: cleanName,
        city: city?.trim() || undefined,
      },
      timeout: POI_PHOTO_TIMEOUT_MS,
    })
    return String(response.data?.data?.photo_url ?? '').trim()
  } catch {
    return ''
  }
}

export default apiClient

