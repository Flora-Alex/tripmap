<template>
  <!-- 纯装饰：名字由外层写出来。butlerSvg 自己校验颜色，不会带进用户输入 -->
  <span
    class="butler-avatar"
    aria-hidden="true"
    :style="{ width: `${size}px`, height: `${size}px` }"
    v-html="svg"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { butlerSvg } from '@/butler/avatar'
import type { ButlerMood, ButlerProfile } from '@/types/butler'

const props = withDefaults(
  defineProps<{
    profile: Pick<ButlerProfile, 'shape' | 'color'>
    mood?: ButlerMood
    size?: number
  }>(),
  { mood: 'idle', size: 48 }
)

const svg = computed(() =>
  butlerSvg({ shape: props.profile.shape, color: props.profile.color }, props.mood, props.size)
)
</script>

<style scoped>
.butler-avatar {
  display: inline-block;
  flex: none;
  line-height: 0;
  vertical-align: middle;
}
</style>
