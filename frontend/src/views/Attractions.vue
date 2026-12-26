<template>
  <div class="att-page" :class="{ 'att-page--with-bar': activeWishItems.length > 0 }">
    <NavBar />

    <main class="att-main">
      <!-- 顶部标题与搜索卡片 -->
      <section class="att-search-card" :aria-label="t('attractions.title')">
        <header class="att-header">
          <div class="att-header-copy">
            <h1 class="att-title">{{ t('attractions.title') }}</h1>
            <p class="att-subtitle">{{ t('attractions.subtitle') }}</p>
          </div>
        </header>

        <form class="att-form" @submit.prevent="onSubmitSearch">
          <div class="att-input-row">
            <div class="att-input-wrap">
              <svg class="att-input-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path
                  d="M12 2.75a6.75 6.75 0 0 0-6.75 6.75c0 4.78 5.66 10.67 6.17 11.19a.82.82 0 0 0 1.16 0c.51-.52 6.17-6.41 6.17-11.19A6.75 6.75 0 0 0 12 2.75Zm0 9.25a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z"
                  fill="currentColor"
                />
              </svg>
              <input
                ref="cityInputEl"
                v-model="cityInput"
                type="text"
                maxlength="40"
                class="att-city-input"
                :placeholder="t('attractions.search.cityPlaceholder')"
                :aria-label="t('attractions.search.cityLabel')"
              />
              <button
                v-if="cityInput"
                type="button"
                class="att-input-clear"
                :aria-label="t('attractions.search.clearCity')"
                @click="clearCityInput"
              >
                ×
              </button>
            </div>

            <button
              type="submit"
              class="att-submit-btn"
              :disabled="loading"
            >
              <span>{{ loading ? t('attractions.search.searchingBtn') : t('attractions.search.submitBtn') }}</span>
            </button>
          </div>

          <!-- 单选兴趣胶囊：不限 + 与首页一致的 6 个兴趣方向 -->
          <div class="att-filter-row" role="radiogroup" :aria-label="t('attractions.search.interestLabel')">
            <span class="att-row-label">{{ t('attractions.search.interestLabel') }}</span>
            <div class="att-pills">
              <button
                v-for="opt in interestOptions"
                :key="opt.value || 'all'"
                type="button"
                role="radio"
                class="att-pill"
                :class="{ 'is-active': selectedInterest === opt.value }"
                :aria-checked="selectedInterest === opt.value"
                :disabled="loading"
                @click="selectInterest(opt.value)"
              >
                {{ t(opt.labelKey) }}
              </button>
            </div>
          </div>

          <!-- 你规划过的城市快捷胶囊 -->
          <div v-if="historyCities.length > 0" class="att-history-row">
            <span class="att-row-label">{{ t('attractions.search.historyCities') }}</span>
            <div class="att-pills">
              <button
                v-for="hCity in historyCities"
                :key="hCity"
                type="button"
                class="att-city-chip"
                :class="{ 'is-current': !errorInfo && isSameCity(hCity, result?.city || '') && !loading }"
                :disabled="loading"
                @click="pickHistoryCity(hCity)"
              >
                {{ hCity }}
              </button>
            </div>
          </div>
        </form>
      </section>

      <!-- 状态 1：查询中（诚实提示 + 骨架卡片） -->
      <section v-if="loading" class="att-state-wrap" role="status" aria-live="polite">
        <div class="att-loading-banner">
          <span class="att-pulse-dot" aria-hidden="true" />
          <div class="att-loading-copy">
            <strong class="att-loading-title">
              {{ t('attractions.loading.title', { city: pendingCity }) }}
            </strong>
            <p class="att-loading-hint">{{ t('attractions.loading.hint') }}</p>
          </div>
        </div>

        <div class="att-grid" aria-hidden="true">
          <div v-for="n in 6" :key="n" class="att-card att-card--skeleton">
            <div class="att-sk-cover att-shimmer" />
            <div class="att-card-body">
              <div class="att-sk-line att-sk-line--title att-shimmer" />
              <div class="att-sk-line att-sk-line--meta att-shimmer" />
              <div class="att-sk-line att-shimmer" />
              <div class="att-sk-line att-sk-line--short att-shimmer" />
              <div class="att-sk-foot">
                <div class="att-sk-btn att-shimmer" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 状态 2：错误态（大白话原因 + 设置引导 + 再试一次） -->
      <section v-else-if="errorInfo" class="att-feedback-card att-feedback-card--error" role="alert">
        <div class="att-feedback-art" :style="getArtPaperStyle('postcard')">
          <span class="att-feedback-svg" v-html="artSvgHtml('postcard', 'att-art-svg')" />
        </div>
        <div class="att-feedback-body">
          <h2 class="att-feedback-title">{{ errorCopy.title }}</h2>
          <p class="att-feedback-desc">{{ errorCopy.desc }}</p>
          <p v-if="errorCopy.showSettingsTip" class="att-settings-tip">
            {{ t('attractions.errors.settingsHint') }}
          </p>
          <div class="att-feedback-actions">
            <button type="button" class="att-action-btn" @click="retryLastSearch">
              {{ t('attractions.errors.retry') }}
            </button>
          </div>
        </div>
      </section>

      <!-- 状态 3：已有查询结果 -->
      <section v-else-if="result" class="att-results-sec">
        <div class="att-result-bar">
          <div class="att-result-summary">
            <h2 class="att-result-city">{{ result.city }}</h2>
            <span v-if="result.interest" class="att-result-interest">
              {{ resolveInterestLabel(result.interest) }}
            </span>
            <span class="att-result-count">
              {{ t('attractions.result.count', { count: result.items.length }) }}
            </span>
          </div>

          <div class="att-result-meta">
            <span class="att-cache-tag" :class="{ 'is-cached': result.from_cache }">
              {{
                result.from_cache
                  ? t('attractions.result.fromCache', { time: formatFetchTime(result.fetched_at) })
                  : t('attractions.result.fresh', { time: formatFetchTime(result.fetched_at) })
              }}
            </span>
            <button
              type="button"
              class="att-refresh-btn"
              :disabled="loading"
              @click="refreshCurrentSearch"
            >
              <svg class="att-refresh-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                <path
                  d="M15.65 4.35A7.96 7.96 0 0 0 10 2a8 8 0 1 0 7.75 10h-2.1A6 6 0 1 1 10 4c1.66 0 3.14.69 4.22 1.78L11.5 8.5H18V2l-2.35 2.35Z"
                  fill="currentColor"
                />
              </svg>
              <span>{{ t('attractions.result.refresh') }}</span>
            </button>
          </div>
        </div>

        <!-- 搜完确实 0 条结果 -->
        <div v-if="result.items.length === 0" class="att-feedback-card">
          <div class="att-feedback-art" :style="getArtPaperStyle('mountainsea')">
            <span class="att-feedback-svg" v-html="artSvgHtml('mountainsea', 'att-art-svg')" />
          </div>
          <div class="att-feedback-body">
            <h3 class="att-feedback-title">
              {{ t('attractions.emptyResult.title', { city: result.city }) }}
            </h3>
            <p class="att-feedback-desc">{{ t('attractions.emptyResult.desc') }}</p>
            <div class="att-feedback-actions">
              <button
                v-if="result.interest"
                type="button"
                class="att-action-btn"
                @click="switchToAllAndSearch"
              >
                {{ t('attractions.emptyResult.tryAllInterest') }}
              </button>
              <button
                type="button"
                class="att-action-btn att-action-btn--ghost"
                @click="refreshCurrentSearch"
              >
                {{ t('attractions.result.refresh') }}
              </button>
            </div>
          </div>
        </div>

        <!-- 景点卡片网格：桌面 3 列、平板 2 列、手机单列 -->
        <div v-else class="att-grid">
          <article
            v-for="item in result.items"
            :key="getItemKey(result.city, item)"
            :ref="(el) => bindCardRef(el, item, result!.city)"
            class="att-card"
            :class="{ 'is-wished': isWished(result.city, item) }"
          >
            <!-- 封面图：温润和纸 + 手绘插画兜底，进入视口懒加载真图后平滑叠上 -->
            <div class="att-cover" :style="getItemPaperStyle(item, result.city)">
              <div class="att-cover-art-wrap" aria-hidden="true">
                <span class="att-cover-art" v-html="getItemArtHtml(item, result.city)" />
              </div>

              <img
                v-if="getPhotoUrl(item, result.city) && !isPhotoBroken(item, result.city)"
                :src="getPhotoUrl(item, result.city)"
                :alt="item.name"
                class="att-cover-img"
                :class="{ 'is-loaded': isPhotoLoaded(item, result.city) }"
                referrerpolicy="no-referrer"
                @load="onPhotoLoad(item, result.city)"
                @error="onPhotoError(item, result.city)"
              />

              <div class="att-cover-badges">
                <span v-if="item.category" class="att-cover-badge att-cover-badge--cat">
                  {{ item.category }}
                </span>
                <span v-if="item.reservation_required" class="att-cover-badge att-cover-badge--reserve">
                  {{ t('attractions.card.reserveBadge') }}
                </span>
              </div>
            </div>

            <!-- 卡片正文 -->
            <div class="att-card-body">
              <div class="att-card-head">
                <h3 class="att-card-title">{{ item.name }}</h3>
                <p v-if="getItemSubtitle(item)" class="att-card-subtitle">
                  {{ getItemSubtitle(item) }}
                </p>
              </div>

              <div v-if="formatDuration(item.duration) || item.category" class="att-card-facts">
                <span v-if="formatDuration(item.duration)" class="att-fact-pill">
                  {{ formatDuration(item.duration) }}
                </span>
                <span v-if="item.category" class="att-fact-pill att-fact-pill--muted">
                  {{ item.category }}
                </span>
              </div>

              <p class="att-card-reason">
                {{ item.reason || t('attractions.card.defaultReason') }}
              </p>

              <div v-if="item.reservation_required" class="att-reserve-box">
                <strong class="att-reserve-label">{{ t('attractions.card.reserveTitle') }}</strong>
                <p class="att-reserve-text">
                  <template v-if="item.reservation_tips">
                    {{ item.reservation_tips }}（{{ t('attractions.card.officialNote') }}）
                  </template>
                  <template v-else>
                    {{ t('attractions.card.officialFallback') }}
                  </template>
                </p>
              </div>

              <div class="att-card-foot">
                <button
                  type="button"
                  class="att-wish-btn"
                  :class="{ 'is-saved': isWished(result.city, item) }"
                  :aria-pressed="isWished(result.city, item)"
                  @click="toggleWishlist(result.city, item)"
                >
                  {{
                    isWished(result.city, item)
                      ? t('attractions.card.addedBtn')
                      : t('attractions.card.wantBtn')
                  }}
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>

      <!-- 状态 4：还没查过时的温和引导 -->
      <section v-else class="att-guide-card">
        <div class="att-guide-arts" aria-hidden="true">
          <div
            v-for="artKey in guideArtKeys"
            :key="artKey"
            class="att-guide-swatch"
            :style="getArtPaperStyle(artKey)"
          >
            <span class="att-guide-svg" v-html="artSvgHtml(artKey, 'att-art-svg')" />
          </div>
        </div>

        <h2 class="att-guide-title">{{ t('attractions.guide.title') }}</h2>
        <p class="att-guide-desc">{{ t('attractions.guide.desc') }}</p>
        <p v-if="historyCities.length > 0" class="att-guide-history">
          {{ t('attractions.guide.historyTip') }}
        </p>
      </section>
    </main>

    <!-- 底部「想去」清单汇总条 -->
    <Transition name="att-bar">
      <aside
        v-if="activeWishCity && activeWishItems.length > 0"
        class="att-wishbar"
        :aria-label="t('attractions.wishlist.ariaLabel')"
      >
        <div class="att-wishbar-inner">
          <div class="att-wishbar-main">
            <!-- 多城市都有收藏时可轻巧切换查看 -->
            <div class="att-wishbar-top">
              <div v-if="wishedCities.length > 1" class="att-wishbar-cities" role="tablist">
                <button
                  v-for="wCity in wishedCities"
                  :key="wCity"
                  type="button"
                  role="tab"
                  class="att-wishbar-city-btn"
                  :class="{ 'is-active': wCity === activeWishCity }"
                  :aria-selected="wCity === activeWishCity"
                  @click="selectWishBarCity(wCity)"
                >
                  {{ wCity }} ({{ wishlist[wCity]?.length ?? 0 }})
                </button>
              </div>
              <span v-else class="att-wishbar-heading">
                {{ t('attractions.wishlist.cityHeading', { city: activeWishCity }) }}
              </span>

              <button
                type="button"
                class="att-wishbar-clear"
                @click="clearCityWishlist(activeWishCity)"
              >
                {{ t('attractions.wishlist.clearCity') }}
              </button>
            </div>

            <div class="att-wishbar-tags">
              <span
                v-for="spotName in activeWishItems"
                :key="spotName"
                class="att-wish-tag"
              >
                <span class="att-wish-tag-text">{{ spotName }}</span>
                <button
                  type="button"
                  class="att-wish-tag-remove"
                  :aria-label="t('attractions.wishlist.removeItem', { name: spotName })"
                  @click="removeWishlistName(activeWishCity, spotName)"
                >
                  ×
                </button>
              </span>
            </div>
          </div>

          <button
            type="button"
            class="att-wishbar-cta"
            @click="carryWishlistToPlan"
          >
            {{ t('attractions.wishlist.carryBtn', { count: activeWishItems.length }) }}
          </button>
        </div>
      </aside>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch, type ComponentPublicInstance } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { message } from 'ant-design-vue'
import NavBar from '@/components/NavBar.vue'
import {
  AttractionsApiError,
  getAttractionPhoto,
  getAttractionRecommendations,
  getTripHistory,
} from '@/services/api'
import { getCurrentLocale } from '@/i18n'
import { ART_MAP, artSvgHtml, paperVars, pickArtDetail, type ArtKey } from '@/journal/art'
import type { JournalCategory } from '@/types/butler'
import type {
  AttractionRecommendationData,
  AttractionRecommendationItem,
  TripHistoryItem,
} from '@/types'

const WISHLIST_STORAGE_KEY = 'tripstar.wishlist'
const PLAN_SEED_STORAGE_KEY = 'tripstar.planSeed'
const MAX_PHOTO_CONCURRENCY = 3

const guideArtKeys: ArtKey[] = ['torii', 'mountainsea', 'ramen']

const interestOptions = [
  { value: '', labelKey: 'attractions.interests.all' },
  { value: '自然风光', labelKey: 'home.interests.nature' },
  { value: '历史文化', labelKey: 'home.interests.history' },
  { value: '美食', labelKey: 'home.interests.food' },
  { value: '购物', labelKey: 'home.interests.shopping' },
  { value: '艺术', labelKey: 'home.interests.art' },
  { value: '休闲', labelKey: 'home.interests.leisure' },
] as const

interface LastQueryState {
  city: string
  interest: string
  refresh: boolean
}

interface ErrorState {
  status: number
  code: string
  rawMessage: string
}

interface PhotoTask {
  cacheKey: string
  queryName: string
  city: string
}

const router = useRouter()
const { t, locale } = useI18n()

const cityInputEl = ref<HTMLInputElement | null>(null)
const cityInput = ref('')
const selectedInterest = ref('')
const historyCities = ref<string[]>([])

const loading = ref(false)
const pendingCity = ref('')
const result = ref<AttractionRecommendationData | null>(null)
const errorInfo = ref<ErrorState | null>(null)
const lastQuery = ref<LastQueryState | null>(null)
let activeRequestSeq = 0

// ========== 「想去」清单（localStorage 持久化） ==========
const loadWishlistFromStorage = (): Record<string, string[]> => {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

    const cleaned: Record<string, string[]> = {}
    for (const [rawCity, rawList] of Object.entries(parsed as Record<string, unknown>)) {
      const cName = rawCity.trim()
      if (!cName || !Array.isArray(rawList)) continue
      const names = Array.from(
        new Set(
          rawList
            .filter((entry): entry is string => typeof entry === 'string')
            .map((entry) => entry.trim())
            .filter(Boolean)
        )
      )
      if (names.length > 0) {
        cleaned[cName] = names
      }
    }
    return cleaned
  } catch {
    return {}
  }
}

const wishlist = ref<Record<string, string[]>>(loadWishlistFromStorage())
const preferredWishCity = ref('')

const persistWishlist = () => {
  if (typeof window === 'undefined') return
  try {
    const nonEmpty: Record<string, string[]> = {}
    for (const [city, names] of Object.entries(wishlist.value)) {
      if (names.length > 0) {
        nonEmpty[city] = names
      }
    }
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(nonEmpty))
  } catch {
    // 忽略浏览器隐私模式或配额异常
  }
}

const isSameCity = (a: string, b: string): boolean => {
  const ca = a.trim().toLowerCase()
  const cb = b.trim().toLowerCase()
  return Boolean(ca && cb && ca === cb)
}

const resolveWishlistCityKey = (city: string): string => {
  const clean = city.trim()
  if (!clean) return ''
  const existing = Object.keys(wishlist.value).find((key) => isSameCity(key, clean))
  return existing ?? clean
}

const wishedCities = computed(() =>
  Object.keys(wishlist.value).filter((city) => (wishlist.value[city]?.length ?? 0) > 0)
)

const activeWishCity = computed(() => {
  if (preferredWishCity.value) {
    const matched = wishedCities.value.find((c) => isSameCity(c, preferredWishCity.value))
    if (matched) return matched
  }
  if (result.value?.city) {
    const currentMatched = wishedCities.value.find((c) => isSameCity(c, result.value!.city))
    if (currentMatched) return currentMatched
  }
  return wishedCities.value[0] ?? ''
})

const activeWishItems = computed(() => {
  const key = activeWishCity.value
  return key ? wishlist.value[key] ?? [] : []
})

const matchesSavedSpot = (saved: string, item: AttractionRecommendationItem): boolean => {
  const s = saved.trim().toLowerCase()
  if (!s) return false
  return (
    s === item.name.trim().toLowerCase() ||
    (Boolean(item.name_zh) && s === item.name_zh.trim().toLowerCase()) ||
    (Boolean(item.name_en) && s === item.name_en!.trim().toLowerCase())
  )
}

const isWished = (city: string, item: AttractionRecommendationItem): boolean => {
  const key = resolveWishlistCityKey(city)
  const list = wishlist.value[key]
  if (!list || list.length === 0) return false
  return list.some((saved) => matchesSavedSpot(saved, item))
}

const toggleWishlist = (city: string, item: AttractionRecommendationItem) => {
  const key = resolveWishlistCityKey(city)
  if (!key) return
  const current = [...(wishlist.value[key] ?? [])]
  const existingIdx = current.findIndex((saved) => matchesSavedSpot(saved, item))

  if (existingIdx >= 0) {
    current.splice(existingIdx, 1)
  } else {
    current.push(item.name)
  }

  const next = { ...wishlist.value }
  if (current.length > 0) {
    next[key] = current
    preferredWishCity.value = key
  } else {
    delete next[key]
    if (isSameCity(preferredWishCity.value, key)) {
      preferredWishCity.value = ''
    }
  }
  wishlist.value = next
  persistWishlist()
}

const removeWishlistName = (city: string, spotName: string) => {
  const key = resolveWishlistCityKey(city)
  const current = (wishlist.value[key] ?? []).filter((name) => name !== spotName)
  const next = { ...wishlist.value }
  if (current.length > 0) {
    next[key] = current
  } else {
    delete next[key]
    if (isSameCity(preferredWishCity.value, key)) {
      preferredWishCity.value = ''
    }
  }
  wishlist.value = next
  persistWishlist()
}

const clearCityWishlist = (city: string) => {
  const key = resolveWishlistCityKey(city)
  if (!key || !(key in wishlist.value)) return
  const next = { ...wishlist.value }
  delete next[key]
  if (isSameCity(preferredWishCity.value, key)) {
    preferredWishCity.value = ''
  }
  wishlist.value = next
  persistWishlist()
}

const selectWishBarCity = (city: string) => {
  preferredWishCity.value = city
}

const carryWishlistToPlan = () => {
  const city = activeWishCity.value.trim()
  const names = activeWishItems.value.map((n) => n.trim()).filter(Boolean)
  if (!city || names.length === 0) return

  try {
    window.sessionStorage.setItem(
      PLAN_SEED_STORAGE_KEY,
      JSON.stringify({ city, names })
    )
  } catch {
    // 忽略存储限制异常
  }
  void router.push('/')
}

// ========== 手绘插画封面与视口懒加载搜图（上限 3 并发） ==========
const photoUrls = reactive<Record<string, string>>({})
const photoLoaded = reactive<Record<string, boolean>>({})
const photoBroken = reactive<Record<string, boolean>>({})

const queuedPhotoKeys = new Set<string>()
const observedElements = new WeakMap<Element, PhotoTask>()
const photoQueue: PhotoTask[] = []
let photoInFlight = 0
let cardObserver: IntersectionObserver | null = null

const buildPhotoKey = (item: AttractionRecommendationItem, city: string): string => {
  const queryName = (item.name_zh || item.name).trim()
  return `${city.trim().toLowerCase()}::${queryName.toLowerCase()}`
}

const getPhotoUrl = (item: AttractionRecommendationItem, city: string): string =>
  photoUrls[buildPhotoKey(item, city)] ?? ''

const isPhotoLoaded = (item: AttractionRecommendationItem, city: string): boolean =>
  Boolean(photoLoaded[buildPhotoKey(item, city)])

const isPhotoBroken = (item: AttractionRecommendationItem, city: string): boolean =>
  Boolean(photoBroken[buildPhotoKey(item, city)])

const onPhotoLoad = (item: AttractionRecommendationItem, city: string) => {
  photoLoaded[buildPhotoKey(item, city)] = true
}

const onPhotoError = (item: AttractionRecommendationItem, city: string) => {
  photoBroken[buildPhotoKey(item, city)] = true
}

const pumpPhotoQueue = () => {
  while (photoInFlight < MAX_PHOTO_CONCURRENCY && photoQueue.length > 0) {
    const task = photoQueue.shift()
    if (!task) break
    photoInFlight += 1
    void getAttractionPhoto(task.queryName, task.city)
      .then((url) => {
        if (url) {
          photoBroken[task.cacheKey] = false
          photoUrls[task.cacheKey] = url
        }
      })
      .finally(() => {
        photoInFlight -= 1
        pumpPhotoQueue()
      })
  }
}

const enqueuePhotoTask = (task: PhotoTask) => {
  if (!task.queryName || queuedPhotoKeys.has(task.cacheKey)) return
  queuedPhotoKeys.add(task.cacheKey)
  photoQueue.push(task)
  pumpPhotoQueue()
}

const ensureObserver = (): IntersectionObserver | null => {
  if (typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined') {
    return null
  }
  if (!cardObserver) {
    cardObserver = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const task = observedElements.get(entry.target)
          cardObserver?.unobserve(entry.target)
          if (task) {
            enqueuePhotoTask(task)
          }
        }
      },
      { rootMargin: '140px 0px', threshold: 0.05 }
    )
  }
  return cardObserver
}

const bindCardRef = (
  rawEl: Element | ComponentPublicInstance | null,
  item: AttractionRecommendationItem,
  city: string
) => {
  if (!(rawEl instanceof Element)) return
  const queryName = (item.name_zh || item.name).trim()
  if (!queryName) return

  const cacheKey = buildPhotoKey(item, city)
  if (queuedPhotoKeys.has(cacheKey)) return

  const task: PhotoTask = { cacheKey, queryName, city: city.trim() }
  const observer = ensureObserver()
  if (!observer) {
    enqueuePhotoTask(task)
    return
  }
  observedElements.set(rawEl, task)
  observer.observe(rawEl)
}

const resetObserverForNewSearch = () => {
  cardObserver?.disconnect()
  photoQueue.length = 0
  for (const key of Array.from(queuedPhotoKeys)) {
    if (!photoUrls[key] || photoBroken[key]) {
      queuedPhotoKeys.delete(key)
      delete photoBroken[key]
    }
  }
}

const getArtPaperStyle = (artKey: ArtKey): Record<string, string> => {
  const pv = paperVars(ART_MAP[artKey].paper)
  return {
    backgroundColor: pv['--jr-paper-c'],
    backgroundImage: pv['--jr-paper-i'],
    backgroundSize: pv['--jr-paper-s2'],
  }
}

const inferArtCategory = (item: AttractionRecommendationItem): JournalCategory => {
  const hint = `${item.category || ''} ${result.value?.interest || ''}`
  if (/美食|餐|食|料理|茶|甜品|咖啡|面|夜市|市集|市场|小吃|food|dining|cafe|market|bakery/i.test(hint)) {
    return 'food'
  }
  if (/民俗|手作|非遗|工艺|特产|伴手礼|文化体验|craft|souvenir/i.test(hint)) {
    return 'local'
  }
  return 'spot'
}

const resolveItemArtKey = (item: AttractionRecommendationItem, city: string): ArtKey => {
  const cat = inferArtCategory(item)
  const byName = pickArtDetail(item.name_zh || item.name, cat, city)
  if (byName.matchedByName) return byName.key
  if (item.category) {
    const byCat = pickArtDetail(item.category, cat, city)
    if (byCat.matchedByName) return byCat.key
  }
  return byName.key
}

const getItemPaperStyle = (item: AttractionRecommendationItem, city: string): Record<string, string> =>
  getArtPaperStyle(resolveItemArtKey(item, city))

const getItemArtHtml = (item: AttractionRecommendationItem, city: string): string =>
  artSvgHtml(resolveItemArtKey(item, city), 'att-art-svg')

// ========== 卡片展示辅助 ==========
const getItemKey = (city: string, item: AttractionRecommendationItem): string =>
  `${city}::${item.name_zh || item.name}::${item.name}`

const getItemSubtitle = (item: AttractionRecommendationItem): string => {
  const main = item.name.trim()
  const zh = (item.name_zh || '').trim()
  if (zh && zh.toLowerCase() !== main.toLowerCase()) {
    return zh
  }
  const en = (item.name_en || '').trim()
  if (en && en.toLowerCase() !== main.toLowerCase()) {
    return en
  }
  return ''
}

const formatDuration = (minutes: number | null | undefined): string => {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    return ''
  }
  if (minutes >= 60 && minutes % 30 === 0) {
    const hours = minutes / 60
    return t('attractions.card.durationHours', { hours })
  }
  return t('attractions.card.durationMinutes', { min: Math.round(minutes) })
}

const resolveInterestLabel = (interestValue: string): string => {
  const found = interestOptions.find((opt) => opt.value === interestValue)
  return found ? t(found.labelKey) : interestValue
}

const formatFetchTime = (isoText: string): string => {
  const parsed = new Date(isoText)
  if (Number.isNaN(parsed.getTime())) return isoText
  try {
    return new Intl.DateTimeFormat(locale.value, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed)
  } catch {
    return parsed.toLocaleString()
  }
}

// ========== 错误文案映射 ==========
const errorCopy = computed(() => {
  const code = errorInfo.value?.code ?? 'unknown'
  if (code === 'xhs_not_configured') {
    return {
      title: t('attractions.errors.xhsNotConfiguredTitle'),
      desc: t('attractions.errors.xhsNotConfiguredDesc'),
      showSettingsTip: true,
    }
  }
  if (code === 'xhs_auth_failed') {
    return {
      title: t('attractions.errors.xhsAuthFailedTitle'),
      desc: t('attractions.errors.xhsAuthFailedDesc'),
      showSettingsTip: true,
    }
  }
  if (code === 'llm_not_configured') {
    return {
      title: t('attractions.errors.llmNotConfiguredTitle'),
      desc: t('attractions.errors.llmNotConfiguredDesc'),
      showSettingsTip: true,
    }
  }
  if (code === 'llm_failed') {
    return {
      title: t('attractions.errors.llmFailedTitle'),
      desc: t('attractions.errors.llmFailedDesc'),
      showSettingsTip: false,
    }
  }
  if (code === 'xhs_failed') {
    return {
      title: t('attractions.errors.xhsFailedTitle'),
      desc: t('attractions.errors.xhsFailedDesc'),
      showSettingsTip: false,
    }
  }
  if (code === 'invalid_city' || code === 'invalid_interest' || code === 'bad_request') {
    return {
      title: t('attractions.errors.badInputTitle'),
      desc: t('attractions.errors.badInputDesc'),
      showSettingsTip: false,
    }
  }
  return {
    title: t('attractions.errors.networkTitle'),
    desc: t('attractions.errors.networkDesc'),
    showSettingsTip: false,
  }
})

// ========== 搜索执行与历史城市加载 ==========
const executeSearch = async (rawCity: string, interest: string, refresh: boolean) => {
  const cleanCity = rawCity.trim()
  if (!cleanCity) {
    message.warning(t('attractions.search.cityRequired'))
    cityInputEl.value?.focus()
    return
  }

  activeRequestSeq += 1
  const currentSeq = activeRequestSeq

  resetObserverForNewSearch()
  loading.value = true
  pendingCity.value = cleanCity
  errorInfo.value = null
  if (result.value && !isSameCity(result.value.city, cleanCity)) {
    result.value = null
  }
  lastQuery.value = { city: cleanCity, interest, refresh }

  try {
    const data = await getAttractionRecommendations({
      city: cleanCity,
      interest,
      language: getCurrentLocale(),
      refresh,
    })
    if (currentSeq !== activeRequestSeq) return
    result.value = data

    const matchedWishCity = wishedCities.value.find((c) => isSameCity(c, data.city))
    if (matchedWishCity) {
      preferredWishCity.value = matchedWishCity
    }
  } catch (err: unknown) {
    if (currentSeq !== activeRequestSeq) return
    if (err instanceof AttractionsApiError) {
      errorInfo.value = {
        status: err.status,
        code: err.code,
        rawMessage: err.message,
      }
    } else {
      errorInfo.value = {
        status: 0,
        code: 'unknown',
        rawMessage: String(err),
      }
    }
  } finally {
    if (currentSeq === activeRequestSeq) {
      loading.value = false
    }
  }
}

const onSubmitSearch = () => {
  void executeSearch(cityInput.value, selectedInterest.value, false)
}

const selectInterest = (value: string) => {
  if (loading.value) return
  const unchanged = selectedInterest.value === value
  selectedInterest.value = value

  const activeCity = (cityInput.value || result.value?.city || '').trim()
  if (
    activeCity &&
    (result.value || errorInfo.value) &&
    lastQuery.value &&
    isSameCity(activeCity, lastQuery.value.city) &&
    (!unchanged || Boolean(errorInfo.value))
  ) {
    void executeSearch(activeCity, value, false)
  }
}

const clearCityInput = () => {
  cityInput.value = ''
  cityInputEl.value?.focus()
}

const pickHistoryCity = (city: string) => {
  cityInput.value = city
  if (lastQuery.value && !isSameCity(lastQuery.value.city, city)) {
    selectedInterest.value = ''
  }
  void executeSearch(city, selectedInterest.value, false)
}

const refreshCurrentSearch = () => {
  const targetCity = result.value?.city || cityInput.value
  const targetInterest = result.value ? result.value.interest : selectedInterest.value
  selectedInterest.value = targetInterest
  cityInput.value = targetCity
  void executeSearch(targetCity, targetInterest, true)
}

const switchToAllAndSearch = () => {
  const targetCity = result.value?.city || cityInput.value
  selectedInterest.value = ''
  void executeSearch(targetCity, '', false)
}

const retryLastSearch = () => {
  if (lastQuery.value) {
    cityInput.value = lastQuery.value.city
    selectedInterest.value = lastQuery.value.interest
    void executeSearch(
      lastQuery.value.city,
      lastQuery.value.interest,
      lastQuery.value.refresh
    )
    return
  }
  onSubmitSearch()
}

const extractHistoryCities = (items: TripHistoryItem[]): string[] => {
  const seen = new Set<string>()
  const extracted: string[] = []
  for (const plan of items) {
    const candidates =
      Array.isArray(plan.cities) && plan.cities.length > 0
        ? plan.cities
        : String(plan.city || '').split(/\s*(?:→|->)\s*/)
    for (const raw of candidates) {
      const clean = String(raw || '').trim()
      if (!clean || clean.length > 40) continue
      const lower = clean.toLowerCase()
      if (seen.has(lower)) continue
      seen.add(lower)
      extracted.push(clean)
      if (extracted.length >= 12) return extracted
    }
  }
  return extracted
}

const loadPlannedCities = async () => {
  try {
    const history = await getTripHistory(20)
    historyCities.value = extractHistoryCities(history)
  } catch {
    historyCities.value = []
  }
}

onMounted(() => {
  void loadPlannedCities()
})

watch(locale, (nextLocale) => {
  if (loading.value || !result.value) return
  const normNext = String(nextLocale || 'zh').trim().toLowerCase().split('-')[0]
  if (!normNext || result.value.language === normNext) return

  const snapCity = result.value.city
  const snapInterest = result.value.interest
  const seq = ++activeRequestSeq
  void getAttractionRecommendations({
    city: snapCity,
    interest: snapInterest,
    language: nextLocale,
    refresh: false,
    cacheOnly: true,
  })
    .then((cachedData) => {
      if (seq !== activeRequestSeq) return
      if (cachedData.from_cache && cachedData.items.length > 0) {
        resetObserverForNewSearch()
        result.value = cachedData
      }
    })
    .catch(() => {
      // 无对应语种本地缓存时保留当前已展示卡片，不主动触发小红书与大模型在线请求
    })
})

onBeforeUnmount(() => {
  activeRequestSeq += 1
  cardObserver?.disconnect()
  cardObserver = null
  photoQueue.length = 0
})
</script>

<style scoped>
.att-page {
  --att-ink: var(--trip-ink, #122033);
  --att-text: var(--trip-text, #2a3d52);
  --att-muted: var(--trip-muted, #5c7187);
  --att-line: var(--trip-line, #d4e4f0);
  --att-surface: var(--trip-surface, #ffffff);
  --att-blue: var(--trip-blue-600, #0b6fd6);
  --att-blue-dark: var(--trip-blue-700, #0558b0);
  --att-blue-soft: var(--trip-blue-050, #e4f0f8);
  --att-orange: var(--trip-orange, #e86820);
  --att-orange-dark: var(--trip-orange-dark, #d05514);
  --att-radius-lg: var(--trip-radius-lg, 22px);
  --att-radius-md: var(--trip-radius-md, 14px);
  --att-shadow: var(--trip-shadow, 0 12px 36px rgba(18, 82, 138, 0.14));
  --att-shadow-soft: var(--trip-shadow-soft, 0 5px 18px rgba(22, 78, 128, 0.1));

  min-height: 100vh;
  color: var(--att-text);
  font-size: 14px;
  line-height: 1.55;
  background:
    radial-gradient(circle, rgba(5, 88, 176, 0.11) 1px, transparent 1.5px) 0 0 / 22px 22px,
    linear-gradient(180deg, #c5e0f2 0, #d7eaf5 420px, #e8eef3 100%);
}

.att-main {
  max-width: 1180px;
  margin: 0 auto;
  padding: 88px 24px 64px;
}

.att-page--with-bar .att-main {
  padding-bottom: 148px;
}

.att-page :focus-visible {
  outline: 3px solid var(--att-blue);
  outline-offset: 2px;
}

/* ---------- 顶部搜索卡片 ---------- */
.att-search-card {
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid rgba(212, 228, 240, 0.96);
  border-radius: var(--att-radius-lg);
  padding: 24px 26px;
  box-shadow: var(--att-shadow);
}

.att-header {
  margin-bottom: 18px;
}

.att-title {
  margin: 0;
  color: var(--att-ink);
  font-size: 28px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.015em;
}

.att-subtitle {
  margin: 6px 0 0;
  color: var(--att-muted);
  font-size: 14px;
  line-height: 1.6;
}

.att-form {
  display: grid;
  gap: 14px;
}

.att-input-row {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.att-input-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
}

.att-input-icon {
  position: absolute;
  left: 14px;
  width: 18px;
  height: 18px;
  color: var(--att-blue);
  pointer-events: none;
}

.att-city-input {
  width: 100%;
  height: 48px;
  padding: 0 40px 0 40px;
  color: var(--att-ink);
  font-size: 15px;
  font-weight: 500;
  background: #f8fbfe;
  border: 1.5px solid #c7dced;
  border-radius: 13px;
  transition: border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease;
}

.att-city-input::placeholder {
  color: #7c93a8;
  font-weight: 400;
}

.att-city-input:hover {
  border-color: #9dc3e4;
}

.att-city-input:focus {
  outline: none;
  background: #ffffff;
  border-color: var(--att-blue);
  box-shadow: 0 0 0 3px rgba(11, 111, 214, 0.13);
}

.att-input-clear {
  position: absolute;
  right: 10px;
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  padding: 0;
  color: var(--att-muted);
  font-size: 18px;
  line-height: 1;
  background: #e7f0f7;
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.att-input-clear:hover {
  color: var(--att-ink);
  background: #d5e5f2;
}

.att-submit-btn {
  flex: none;
  height: 48px;
  padding: 0 24px;
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
  white-space: nowrap;
  background: linear-gradient(135deg, var(--att-orange) 0%, var(--att-orange-dark) 100%);
  border: 0;
  border-radius: 13px;
  box-shadow: 0 8px 20px rgba(232, 104, 32, 0.25);
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease;
}

.att-submit-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(208, 85, 20, 0.32);
}

.att-submit-btn:disabled {
  opacity: 0.68;
  cursor: not-allowed;
}

.att-filter-row,
.att-history-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

.att-row-label {
  flex: none;
  color: var(--att-muted);
  font-size: 13px;
  font-weight: 600;
}

.att-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.att-pill {
  height: 34px;
  padding: 0 14px;
  color: var(--att-text);
  font-size: 13px;
  font-weight: 600;
  background: #f2f7fb;
  border: 1px solid #d7e6f2;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.att-pill:hover {
  background: #e5f0f9;
  border-color: #b4d2ec;
}

.att-pill.is-active {
  color: #ffffff;
  background: var(--att-blue);
  border-color: var(--att-blue);
  box-shadow: 0 4px 12px rgba(11, 111, 214, 0.22);
}

.att-city-chip {
  height: 32px;
  padding: 0 13px;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 600;
  background: #eef5fc;
  border: 1px dashed #abcbe7;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}

.att-city-chip:hover:not(:disabled) {
  background: #dfeefb;
  border-style: solid;
  border-color: #7fb4e2;
  transform: translateY(-1px);
}

.att-city-chip.is-current {
  color: var(--att-blue-dark);
  background: #d8ebfb;
  border-style: solid;
  border-color: var(--att-blue);
}

.att-city-chip:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* ---------- 查询中与骨架卡片 ---------- */
.att-state-wrap {
  margin-top: 22px;
}

.att-loading-banner {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 18px;
  padding: 14px 18px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid #c5ddf0;
  border-radius: var(--att-radius-md);
  box-shadow: var(--att-shadow-soft);
}

.att-pulse-dot {
  flex: none;
  width: 11px;
  height: 11px;
  margin-top: 6px;
  border-radius: 999px;
  background: var(--att-blue);
  box-shadow: 0 0 0 0 rgba(11, 111, 214, 0.45);
  animation: att-pulse 1.5s ease-out infinite;
}

@keyframes att-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(11, 111, 214, 0.45);
  }
  70% {
    box-shadow: 0 0 0 9px rgba(11, 111, 214, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(11, 111, 214, 0);
  }
}

.att-loading-copy {
  min-width: 0;
}

.att-loading-title {
  display: block;
  color: var(--att-ink);
  font-size: 15px;
  font-weight: 700;
}

.att-loading-hint {
  margin: 3px 0 0;
  color: var(--att-muted);
  font-size: 13px;
}

.att-shimmer {
  background: linear-gradient(90deg, #e7eff6 20%, #f4f8fc 50%, #e7eff6 80%);
  background-size: 200% 100%;
  animation: att-shimmer-move 1.4s ease-in-out infinite;
}

@keyframes att-shimmer-move {
  0% {
    background-position: 100% 0;
  }
  100% {
    background-position: -100% 0;
  }
}

.att-card--skeleton {
  pointer-events: none;
}

.att-sk-cover {
  width: 100%;
  aspect-ratio: 16 / 10;
}

.att-sk-line {
  height: 14px;
  border-radius: 7px;
  margin-bottom: 10px;
}

.att-sk-line--title {
  width: 62%;
  height: 20px;
  margin-bottom: 12px;
}

.att-sk-line--meta {
  width: 38%;
  margin-bottom: 14px;
}

.att-sk-line--short {
  width: 78%;
}

.att-sk-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.att-sk-btn {
  width: 92px;
  height: 34px;
  border-radius: 999px;
}

/* ---------- 引导卡与反馈错误卡 ---------- */
.att-guide-card {
  margin-top: 22px;
  padding: 36px 28px;
  text-align: center;
  background: rgba(255, 255, 255, 0.93);
  border: 1px solid rgba(212, 228, 240, 0.95);
  border-radius: var(--att-radius-lg);
  box-shadow: var(--att-shadow-soft);
}

.att-guide-arts {
  display: flex;
  justify-content: center;
  gap: 14px;
  margin-bottom: 18px;
}

.att-guide-swatch {
  width: 72px;
  height: 72px;
  display: grid;
  place-items: center;
  padding: 10px;
  border-radius: 18px;
  border: 1px solid rgba(18, 32, 51, 0.08);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 6px 16px rgba(18, 60, 105, 0.08);
}

.att-guide-svg,
.att-feedback-svg {
  display: block;
  width: 100%;
  height: 100%;
}

.att-guide-card :deep(.att-art-svg),
.att-feedback-card :deep(.att-art-svg),
.att-cover :deep(.att-art-svg) {
  display: block;
  width: 100%;
  height: 100%;
}

.att-guide-title {
  margin: 0;
  color: var(--att-ink);
  font-size: 20px;
  font-weight: 800;
}

.att-guide-desc {
  max-width: 580px;
  margin: 10px auto 0;
  color: var(--att-text);
  font-size: 14px;
  line-height: 1.65;
}

.att-guide-history {
  max-width: 540px;
  margin: 12px auto 0;
  padding: 8px 14px;
  display: inline-block;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 600;
  background: var(--att-blue-soft);
  border-radius: 999px;
}

.att-feedback-card {
  margin-top: 22px;
  padding: 26px;
  display: flex;
  align-items: center;
  gap: 22px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(212, 228, 240, 0.95);
  border-radius: var(--att-radius-lg);
  box-shadow: var(--att-shadow-soft);
}

.att-feedback-card--error {
  border-color: #ebd0c5;
}

.att-feedback-art {
  flex: none;
  width: 88px;
  height: 88px;
  padding: 12px;
  border-radius: 18px;
  border: 1px solid rgba(18, 32, 51, 0.08);
}

.att-feedback-body {
  min-width: 0;
  flex: 1;
}

.att-feedback-title {
  margin: 0;
  color: var(--att-ink);
  font-size: 18px;
  font-weight: 800;
}

.att-feedback-desc {
  margin: 6px 0 0;
  color: var(--att-text);
  font-size: 14px;
  line-height: 1.6;
}

.att-settings-tip {
  margin: 10px 0 0;
  padding: 9px 13px;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 600;
  background: #edf5fd;
  border: 1px solid #c7dff4;
  border-radius: 10px;
}

.att-feedback-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;
}

.att-action-btn {
  height: 38px;
  padding: 0 18px;
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
  background: var(--att-blue);
  border: 0;
  border-radius: 10px;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.att-action-btn:hover {
  background: var(--att-blue-dark);
}

.att-action-btn--ghost {
  color: var(--att-blue-dark);
  background: #eaf3fb;
}

.att-action-btn--ghost:hover {
  background: #d9eaf9;
}

/* ---------- 结果信息栏与卡片网格 ---------- */
.att-results-sec {
  margin-top: 22px;
}

.att-result-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  margin-bottom: 16px;
  padding: 12px 18px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(212, 228, 240, 0.95);
  border-radius: var(--att-radius-md);
  box-shadow: var(--att-shadow-soft);
}

.att-result-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.att-result-city {
  margin: 0;
  color: var(--att-ink);
  font-size: 20px;
  font-weight: 800;
}

.att-result-interest {
  padding: 3px 10px;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 700;
  background: var(--att-blue-soft);
  border-radius: 999px;
}

.att-result-count {
  color: var(--att-text);
  font-size: 14px;
  font-weight: 600;
}

.att-result-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.att-cache-tag {
  color: var(--att-muted);
  font-size: 13px;
}

.att-cache-tag.is-cached {
  color: #3e6b89;
}

.att-refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 700;
  background: #edf5fc;
  border: 1px solid #c4ddf2;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.att-refresh-btn:hover:not(:disabled) {
  background: #dcecfb;
  border-color: #96c3e8;
}

.att-refresh-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.att-refresh-icon {
  width: 14px;
  height: 14px;
}

.att-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

/* ---------- 单张景点卡片 ---------- */
.att-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--att-surface);
  border: 1.5px solid rgba(212, 228, 240, 0.95);
  border-radius: var(--att-radius-lg);
  box-shadow: var(--att-shadow-soft);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.att-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--att-shadow);
}

.att-card.is-wished {
  border-color: var(--att-blue);
  box-shadow: 0 10px 28px rgba(11, 111, 214, 0.16);
}

.att-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-bottom: 1px solid rgba(18, 32, 51, 0.06);
}

.att-cover-art-wrap {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 18px;
}

.att-cover-art {
  width: 92px;
  height: 92px;
  filter: drop-shadow(0 6px 12px rgba(38, 26, 12, 0.16));
  transition: transform 0.28s ease;
}

.att-card:hover .att-cover-art {
  transform: scale(1.05);
}

.att-cover-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.32s ease;
}

.att-cover-img.is-loaded {
  opacity: 1;
}

.att-cover-badges {
  position: absolute;
  top: 10px;
  left: 10px;
  right: 10px;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  pointer-events: none;
}

.att-cover-badge {
  padding: 3px 10px;
  font-size: 13px;
  font-weight: 700;
  border-radius: 999px;
  backdrop-filter: blur(8px);
}

.att-cover-badge--cat {
  color: var(--att-ink);
  background: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(18, 32, 51, 0.08);
}

.att-cover-badge--reserve {
  margin-left: auto;
  color: #7c3806;
  background: rgba(255, 243, 219, 0.95);
  border: 1px solid rgba(226, 156, 61, 0.45);
}

.att-card-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 16px 18px 18px;
}

.att-card-head {
  margin-bottom: 8px;
}

.att-card-title {
  margin: 0;
  color: var(--att-ink);
  font-size: 18px;
  font-weight: 800;
  line-height: 1.35;
}

.att-card-subtitle {
  margin: 3px 0 0;
  color: var(--att-muted);
  font-size: 13px;
  line-height: 1.4;
}

.att-card-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.att-fact-pill {
  padding: 2px 10px;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 600;
  background: #edf5fc;
  border-radius: 999px;
}

.att-fact-pill--muted {
  color: var(--att-muted);
  background: #f3f6f9;
}

.att-card-reason {
  margin: 0 0 12px;
  color: var(--att-text);
  font-size: 14px;
  line-height: 1.62;
}

.att-reserve-box {
  margin: 0 0 14px;
  padding: 9px 12px;
  background: #fff9ed;
  border: 1px solid #f2d59b;
  border-radius: 11px;
}

.att-reserve-label {
  display: block;
  color: #8a4308;
  font-size: 13px;
  font-weight: 700;
}

.att-reserve-text {
  margin: 2px 0 0;
  color: #6f4920;
  font-size: 13px;
  line-height: 1.5;
}

.att-card-foot {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  justify-content: flex-end;
}

.att-wish-btn {
  height: 36px;
  padding: 0 16px;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 700;
  background: #edf5fd;
  border: 1px solid #bfdcf4;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.14s ease;
}

.att-wish-btn:hover {
  background: #dcebfb;
  border-color: #8ec0ea;
}

.att-wish-btn.is-saved {
  color: #ffffff;
  background: var(--att-blue);
  border-color: var(--att-blue);
}

.att-wish-btn.is-saved:hover {
  background: var(--att-blue-dark);
  border-color: var(--att-blue-dark);
}

/* ---------- 底部「想去」清单汇总条 ---------- */
.att-wishbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 90;
  padding: 12px 20px calc(12px + env(safe-area-inset-bottom, 0px));
  background: rgba(255, 255, 255, 0.96);
  border-top: 1px solid #c7ddef;
  box-shadow: 0 -10px 30px rgba(16, 66, 114, 0.13);
  backdrop-filter: blur(12px);
}

.att-wishbar-inner {
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.att-wishbar-main {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 7px;
}

.att-wishbar-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.att-wishbar-heading {
  color: var(--att-ink);
  font-size: 14px;
  font-weight: 800;
}

.att-wishbar-cities {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.att-wishbar-city-btn {
  height: 28px;
  padding: 0 11px;
  color: var(--att-text);
  font-size: 13px;
  font-weight: 700;
  background: #eff5fa;
  border: 1px solid #d4e3f0;
  border-radius: 999px;
  cursor: pointer;
}

.att-wishbar-city-btn.is-active {
  color: #ffffff;
  background: var(--att-blue);
  border-color: var(--att-blue);
}

.att-wishbar-clear {
  padding: 0;
  color: var(--att-muted);
  font-size: 13px;
  font-weight: 600;
  background: none;
  border: 0;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.att-wishbar-clear:hover {
  color: var(--att-ink);
}

.att-wishbar-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 68px;
  overflow-y: auto;
}

.att-wish-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 220px;
  padding: 3px 8px 3px 11px;
  color: var(--att-blue-dark);
  font-size: 13px;
  font-weight: 600;
  background: #eaf3fc;
  border: 1px solid #c4ddf2;
  border-radius: 999px;
}

.att-wish-tag-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.att-wish-tag-remove {
  flex: none;
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  padding: 0;
  color: var(--att-blue-dark);
  font-size: 15px;
  line-height: 1;
  background: transparent;
  border: 0;
  border-radius: 999px;
  cursor: pointer;
}

.att-wish-tag-remove:hover {
  background: rgba(11, 111, 214, 0.14);
}

.att-wishbar-cta {
  flex: none;
  height: 44px;
  padding: 0 22px;
  color: #ffffff;
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
  background: linear-gradient(135deg, var(--att-orange) 0%, var(--att-orange-dark) 100%);
  border: 0;
  border-radius: 12px;
  box-shadow: 0 8px 20px rgba(232, 104, 32, 0.28);
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.att-wishbar-cta:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(208, 85, 20, 0.36);
}

.att-bar-enter-active,
.att-bar-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.att-bar-enter-from,
.att-bar-leave-to {
  opacity: 0;
  transform: translateY(100%);
}

/* ---------- 响应式断点（平板 2 列 / 双行导航 124px / 手机单列） ---------- */
@media (max-width: 1023.98px) {
  .att-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 860px) {
  .att-main {
    padding: 124px 16px 64px;
  }

  .att-page--with-bar .att-main {
    padding-bottom: 176px;
  }

  .att-search-card {
    padding: 20px 18px;
  }
}

@media (max-width: 639.98px) {
  .att-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .att-input-row {
    flex-direction: column;
  }

  .att-submit-btn {
    width: 100%;
  }

  .att-feedback-card {
    flex-direction: column;
    align-items: flex-start;
    padding: 20px 18px;
  }

  .att-wishbar {
    padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
  }

  .att-wishbar-inner {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .att-wishbar-cta {
    width: 100%;
  }
}
</style>
