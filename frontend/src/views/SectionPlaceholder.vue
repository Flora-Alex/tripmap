<template>
  <div class="section-page">
    <NavBar />
    <main class="section-page-main">
      <h1>{{ t(titleKey) }}</h1>
      <p>{{ t('home.nav.comingSoon') }}</p>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import NavBar from '@/components/NavBar.vue'

const route = useRoute()
const { t } = useI18n()

const titleKey = computed(() => String(route.meta.titleKey || 'home.nav.comingSoon'))
</script>

<style scoped>
.section-page {
  min-height: 100vh;
  background: linear-gradient(180deg, #c5e0f2 0, #d7eaf5 420px, #e8eef3 100%);
}

.section-page-main {
  max-width: 720px;
  margin: 0 auto;
  padding: 120px 24px 48px;
}

.section-page-main h1 {
  margin: 0 0 10px;
  color: #122033;
  font-size: 32px;
  font-weight: 800;
}

.section-page-main p {
  margin: 0;
  color: #52677f;
  font-size: 15px;
}
</style>
