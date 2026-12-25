<template>
  <!-- 固定导航栏的层级是 1030，弹窗要比它高 -->
  <a-modal
    :open="open"
    :z-index="1050"
    :title="t('butler.profile.title')"
    :width="700"
    centered
    :confirm-loading="saving"
    :mask-closable="!saving"
    :ok-text="t('butler.profile.save')"
    :cancel-text="t('butler.profile.cancel')"
    @update:open="emit('update:open', $event)"
    @ok="save"
  >
    <div class="butler-profile">
      <aside class="butler-profile-preview">
        <button type="button" class="butler-profile-face" :aria-label="t('butler.profile.poke')" @click="cheer">
          <ButlerAvatar :profile="draft" :mood="mood" :size="136" />
        </button>
        <span class="butler-profile-shown">{{ draft.name.trim() || defaultName }}</span>
        <span class="butler-profile-sample">{{ sample }}</span>
      </aside>

      <div class="butler-profile-form">
        <label class="butler-profile-row">
          <span class="butler-profile-label">{{ t('butler.profile.name') }}</span>
          <a-input
            v-model:value="draft.name"
            :maxlength="NAME_MAX"
            :placeholder="defaultName"
            allow-clear
          />
        </label>

        <fieldset class="butler-profile-row">
          <legend class="butler-profile-label">{{ t('butler.profile.shape') }}</legend>
          <div class="butler-profile-picks">
            <label v-for="shape in BUTLER_SHAPES" :key="shape" class="butler-profile-shape">
              <input
                v-model="draft.shape"
                type="radio"
                :name="`${uid}-shape`"
                :value="shape"
                :aria-label="t(`butler.profile.shapes.${shape}`)"
              />
              <span class="butler-profile-shape-box" :title="t(`butler.profile.shapes.${shape}`)">
                <ButlerAvatar :profile="{ shape, color: draft.color }" :size="40" />
              </span>
            </label>
          </div>
        </fieldset>

        <fieldset class="butler-profile-row">
          <legend class="butler-profile-label">{{ t('butler.profile.color') }}</legend>
          <div class="butler-profile-picks">
            <label v-for="item in BUTLER_COLORS" :key="item.value" class="butler-profile-color">
              <input
                v-model="draft.color"
                type="radio"
                :name="`${uid}-color`"
                :value="item.value"
                :aria-label="t(`butler.profile.colors.${item.key}`)"
              />
              <span
                class="butler-profile-dot"
                :title="t(`butler.profile.colors.${item.key}`)"
                :style="{ background: item.value }"
              />
            </label>
          </div>
        </fieldset>

        <fieldset class="butler-profile-row">
          <legend class="butler-profile-label">{{ t('butler.profile.tone') }}</legend>
          <div class="butler-profile-tones">
            <label v-for="tone in TONES" :key="tone" class="butler-profile-tone">
              <input v-model="draft.tone" type="radio" :name="`${uid}-tone`" :value="tone" />
              <span class="butler-profile-tone-box">{{ t(`butler.profile.tones.${tone}.name`) }}</span>
            </label>
          </div>
        </fieldset>

        <label class="butler-profile-row">
          <span class="butler-profile-label">{{ t('butler.profile.rules') }}</span>
          <a-textarea
            v-model:value="draft.rules"
            :maxlength="RULES_MAX"
            :placeholder="t('butler.profile.rulesPlaceholder')"
            :auto-size="{ minRows: 3, maxRows: 6 }"
          />
          <span class="butler-profile-hint">
            <span>{{ t('butler.profile.rulesHint') }}</span>
            <span class="butler-profile-count">{{ rulesLength }} / {{ RULES_MAX }}</span>
          </span>
        </label>

        <div class="butler-profile-switch">
          <span>
            <span :id="`${uid}-proactive`" class="butler-profile-label">{{ t('butler.profile.proactive') }}</span>
            <span class="butler-profile-hint">{{ t('butler.profile.proactiveHint') }}</span>
          </span>
          <a-switch v-model:checked="draft.proactive" :aria-labelledby="`${uid}-proactive`" />
        </div>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButlerAvatar from '@/components/poi/ButlerAvatar.vue'
import { BUTLER_COLORS, BUTLER_SHAPES } from '@/butler/avatar'
import { butlerName } from '@/butler/view'
import type { ButlerMood, ButlerProfile, ButlerTone } from '@/types/butler'

type Draft = Omit<ButlerProfile, 'name_seed'>

const NAME_MAX = 12
const RULES_MAX = 300
const TONES: ButlerTone[] = ['brief', 'warm', 'playful']

const props = defineProps<{
  open: boolean
  profile: ButlerProfile
  name: string
  saving: boolean
}>()

const emit = defineEmits<{
  'update:open': [open: boolean]
  save: [patch: Partial<Draft>]
}>()

const { t } = useI18n()
const uid = useId()

const pickDraft = (p: ButlerProfile): Draft => ({
  name: p.name,
  shape: p.shape,
  color: p.color.toLowerCase(),
  tone: p.tone,
  proactive: p.proactive,
  rules: p.rules,
})

const draft = reactive<Draft>(pickDraft(props.profile))

// 每次打开都从已保存的资料重新来；开着的时候资料在别处变了，不冲掉正在改的
watch(
  () => props.open,
  (open) => {
    if (open) Object.assign(draft, pickDraft(props.profile))
  }
)

/** 名字留空时用回默认名 */
const defaultName = computed(() =>
  props.profile.name ? butlerName({ ...props.profile, name: '' }, (key) => t(key)) : props.name
)

const rulesLength = computed(() => Array.from(draft.rules).length)

// ---------- 预览 ----------

/** 就是盖完章它真会说的那句，地名和距离是举例 */
const sample = computed(() =>
  t(draft.tone === 'warm' ? 'butler.say.visited' : `butler.say.visited_${draft.tone}`, {
    name: t('butler.profile.sampleStop'),
    next: t('butler.profile.sampleNext'),
    distance: '1.2 km',
  })
)

const mood = ref<ButlerMood>('idle')
let moodTimer = 0

function cheer() {
  window.clearTimeout(moodTimer)
  mood.value = 'happy'
  moodTimer = window.setTimeout(() => {
    mood.value = 'idle'
  }, 1300)
}

watch(
  () => [draft.shape, draft.color, draft.tone],
  () => {
    if (props.open) cheer()
  }
)

onBeforeUnmount(() => window.clearTimeout(moodTimer))

// ---------- 保存 ----------

function save() {
  const before = pickDraft(props.profile)
  const next: Draft = { ...draft, name: draft.name.trim(), rules: draft.rules.trim() }
  const patch: Partial<Draft> = {}
  if (next.name !== before.name) patch.name = next.name
  if (next.shape !== before.shape) patch.shape = next.shape
  if (next.color !== before.color) patch.color = next.color
  if (next.tone !== before.tone) patch.tone = next.tone
  if (next.proactive !== before.proactive) patch.proactive = next.proactive
  if (next.rules !== before.rules) patch.rules = next.rules

  // 什么都没改就当关掉，不发请求
  if (Object.keys(patch).length) emit('save', patch)
  else emit('update:open', false)
}
</script>

<style scoped>
.butler-profile {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 24px;
  padding: 8px 0 4px;
  color: var(--trip-text);
  font-size: 14px;
  font-weight: 400;
}

.butler-profile-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  align-self: start;
  gap: 10px;
  padding: 30px 16px 22px;
  border-radius: var(--trip-radius-lg);
  background: linear-gradient(180deg, #d7eaf5 0%, #eef6fb 100%);
  text-align: center;
}

.butler-profile-face {
  margin: 0 0 4px;
  padding: 0;
  border: 0;
  border-radius: 28px;
  background: transparent;
  cursor: pointer;
}

.butler-profile-face:focus-visible {
  outline: 3px solid var(--trip-blue-300);
  outline-offset: 6px;
}

.butler-profile-shown {
  max-width: 100%;
  color: var(--trip-ink);
  font-size: 20px;
  font-weight: 800;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.butler-profile-sample {
  position: relative;
  padding: 9px 12px;
  border-radius: 14px;
  background: #fff;
  color: var(--trip-text);
  font-size: 13px;
  line-height: 1.5;
}

.butler-profile-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.butler-profile-row {
  display: block;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.butler-profile-label {
  display: block;
  width: auto;
  margin: 0 0 8px;
  padding: 0;
  border: 0;
  color: var(--trip-ink);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
}

.butler-profile-picks,
.butler-profile-tones {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 单选框本体藏起来但留着，键盘和读屏照常能用 */
.butler-profile-shape,
.butler-profile-color,
.butler-profile-tone {
  position: relative;
  display: block;
  margin: 0;
  cursor: pointer;
}

.butler-profile-shape input,
.butler-profile-color input,
.butler-profile-tone input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.butler-profile-shape-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border: 2px solid transparent;
  border-radius: var(--trip-radius-md);
  background: #f1f7fb;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.butler-profile-shape input:checked + .butler-profile-shape-box {
  border-color: var(--trip-blue-600);
  background: #fff;
}

.butler-profile-dot {
  display: block;
  width: 36px;
  height: 36px;
  border: 3px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--trip-line);
  transition: box-shadow 0.15s ease;
}

.butler-profile-color input:checked + .butler-profile-dot {
  box-shadow: 0 0 0 3px var(--trip-ink);
}

.butler-profile-tone-box {
  display: block;
  padding: 8px 18px;
  border: 1.5px solid var(--trip-line);
  border-radius: 999px;
  background: #fff;
  color: var(--trip-text);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
}

.butler-profile-tone input:checked + .butler-profile-tone-box {
  border-color: var(--trip-blue-600);
  background: var(--trip-blue-600);
  color: #fff;
}

.butler-profile-shape input:focus-visible + .butler-profile-shape-box,
.butler-profile-color input:focus-visible + .butler-profile-dot,
.butler-profile-tone input:focus-visible + .butler-profile-tone-box {
  outline: 3px solid var(--trip-blue-300);
  outline-offset: 3px;
}

.butler-profile-hint {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
  color: #5d7187;
  font-size: 12px;
  line-height: 1.5;
}

.butler-profile-count {
  flex: none;
  font-variant-numeric: tabular-nums;
}

.butler-profile-switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border-radius: var(--trip-radius-md);
  background: #f1f7fb;
}

.butler-profile-switch .butler-profile-label {
  margin: 0;
}

.butler-profile-switch .butler-profile-hint {
  margin-top: 2px;
}

@media (max-width: 860px) {
  /* 小于 16px 时 iOS 一点输入框就放大页面 */
  .butler-profile :deep(.ant-input) {
    font-size: 16px;
  }
}

@media (max-width: 680px) {
  .butler-profile {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }

  .butler-profile-preview {
    align-self: stretch;
    padding: 20px 16px 16px;
  }
}
</style>
