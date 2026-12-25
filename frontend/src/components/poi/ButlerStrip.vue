<template>
  <div v-if="items.length" ref="railEl" class="butler-strip" role="tablist" :aria-label="t('butler.strip.label')">
    <button
      v-for="(row, index) in rows"
      :key="row.id"
      type="button"
      role="tab"
      class="butler-strip-item"
      :class="{ 'butler-strip-item--active': row.active }"
      :aria-selected="row.active"
      :aria-label="row.label"
      :tabindex="index === tabStop ? 0 : -1"
      @click="pick(row.id)"
      @keydown="onKeydown($event, index)"
    >
      <span class="butler-strip-stage">
        <ButlerAvatar class="butler-strip-avatar" :profile="row.profile" :mood="row.mood" :size="60" />
        <span class="butler-strip-base" />
        <span v-if="row.today" class="butler-strip-today">{{ t('butler.strip.today') }}</span>
      </span>
      <span class="butler-strip-trip">{{ row.trip }}</span>
      <span class="butler-strip-meta">
        <span class="butler-strip-name">{{ row.name }}</span>
        <span class="butler-strip-count">{{ row.visited }} / {{ row.total }}</span>
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButlerAvatar from '@/components/poi/ButlerAvatar.vue'
import { butlerName, localDate } from '@/butler/view'
import type { ButlerMood, ButlerSummary } from '@/types/butler'

const props = defineProps<{
  items: ButlerSummary[]
  activeId: string
}>()

const emit = defineEmits<{ select: [planId: string] }>()

const { t } = useI18n()
const railEl = ref<HTMLElement | null>(null)

const rows = computed(() => {
  const today = localDate(new Date())
  return props.items.map((item) => {
    const name = butlerName(item.profile, (key) => t(key))
    const trip = item.cities.length > 1 ? item.cities.join(' · ') : item.city
    const onTheWay = item.start_date <= today && today <= item.end_date
    const allDone = item.total > 0 && item.visited + item.skipped >= item.total
    // 走完了的管家在打瞌睡，和聊天面板里的表情一致
    const mood: ButlerMood = allDone && item.end_date < today ? 'sleep' : 'idle'
    const label = t('butler.strip.item', { name, trip, visited: item.visited, total: item.total })
    return {
      id: item.plan_id,
      profile: item.profile,
      name,
      trip,
      mood,
      today: onTheWay,
      active: item.plan_id === props.activeId,
      visited: item.visited,
      total: item.total,
      label: onTheWay ? `${t('butler.strip.today')} · ${label}` : label,
    }
  })
})

/** Tab 键只停在当前那个上，其余用左右键走，回车才换过去：每换一次都会多一条后退记录 */
const tabStop = computed(() => Math.max(0, rows.value.findIndex((row) => row.active)))

function pick(planId: string) {
  if (planId !== props.activeId) emit('select', planId)
}

function onKeydown(event: KeyboardEvent, index: number) {
  // Alt 加左右是浏览器前进后退，别抢
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const last = rows.value.length - 1
  let next: number
  if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
  else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  else return

  event.preventDefault()
  const buttons = railEl.value?.querySelectorAll<HTMLElement>('.butler-strip-item')
  buttons?.[next]?.focus()
}

/** 把当前那个挪到中间。只滚这一条，不用 scrollIntoView，免得整页跟着跳 */
function center(smooth: boolean) {
  const rail = railEl.value
  const active = rail?.querySelector<HTMLElement>('.butler-strip-item--active')
  if (!rail || !active) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  rail.scrollTo({
    left: active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2,
    behavior: smooth && !reduce ? 'smooth' : 'auto',
  })
}

onMounted(() => center(false))
watch(
  () => props.activeId,
  () => void nextTick(() => center(true))
)
watch(
  () => props.items.length,
  () => void nextTick(() => center(false))
)
</script>

<style scoped>
.butler-strip {
  position: relative;
  display: flex;
  gap: 4px;
  max-width: 100%;
  padding: 10px 4px 6px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--trip-blue-100) transparent;
}

.butler-strip-item {
  display: flex;
  flex: 0 0 116px;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  margin: 0;
  padding: 0 6px 8px;
  border: 0;
  border-radius: var(--trip-radius-md);
  background: transparent;
  color: var(--trip-text);
  font-weight: 400;
  line-height: 1.35;
  text-align: center;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.butler-strip-item:focus-visible {
  outline: 3px solid var(--trip-blue-300);
  outline-offset: -3px;
}

.butler-strip-stage {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: 82px;
  padding-bottom: 12px;
}

.butler-strip-avatar {
  position: relative;
  z-index: 1;
  opacity: 0.86;
  transform: scale(0.8);
  transform-origin: 50% 100%;
  transition: transform 0.26s cubic-bezier(0.3, 1.5, 0.5, 1), opacity 0.2s ease;
}

.butler-strip-base {
  position: absolute;
  bottom: 6px;
  left: 50%;
  width: 46px;
  height: 11px;
  margin-left: -23px;
  border-radius: 50%;
  background: rgba(18, 82, 138, 0.13);
  transition: width 0.2s ease, margin 0.2s ease, background 0.2s ease;
}

@media (hover: hover) {
  .butler-strip-item:not(.butler-strip-item--active):hover .butler-strip-avatar {
    opacity: 1;
    transform: translateY(-3px) scale(0.86);
  }
}

.butler-strip-item--active .butler-strip-avatar {
  opacity: 1;
  transform: none;
}

/* 当前这位站在白色圆台上 */
.butler-strip-item--active .butler-strip-base {
  bottom: 0;
  width: 84px;
  height: 22px;
  margin-left: -42px;
  background: #fff;
  box-shadow: 0 4px 0 var(--trip-blue-100), 0 9px 14px rgba(18, 82, 138, 0.18);
}

.butler-strip-today {
  position: absolute;
  top: 0;
  right: 8px;
  z-index: 2;
  padding: 3px 8px;
  border-radius: 999px 999px 999px 3px;
  background: var(--trip-blue-600);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
}

.butler-strip-trip {
  display: block;
  width: 100%;
  margin-top: 8px;
  overflow: hidden;
  color: var(--trip-text);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.butler-strip-item--active .butler-strip-trip {
  color: var(--trip-ink);
  font-size: 14px;
  font-weight: 800;
}

.butler-strip-meta {
  display: flex;
  justify-content: center;
  gap: 6px;
  width: 100%;
  color: #43586e;
  font-size: 12px;
}

.butler-strip-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.butler-strip-count {
  flex: none;
  font-variant-numeric: tabular-nums;
}

/* 手机上压扁：头像 60 缩到 40，字只留行程名一行 */
@media (max-width: 860px) {
  .butler-strip {
    padding-top: 4px;
    padding-bottom: 2px;
  }

  .butler-strip-item {
    flex-basis: 84px;
    padding: 0 4px 4px;
  }

  .butler-strip-stage {
    height: 76px;
    zoom: 0.6667;
  }

  /* “今天”两个字不跟着缩 */
  .butler-strip-today {
    right: 0;
    padding: 1px 6px;
    zoom: 1.5;
  }

  .butler-strip-trip {
    margin-top: 5px;
  }

  .butler-strip-meta {
    display: none;
  }
}
</style>
