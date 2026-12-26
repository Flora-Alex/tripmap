<template>
  <div class="jr-page" :style="{ '--jr-fiber': WOOD_FIBER_URI }" :inert="closeupOpen || benchOpen">
    <NavBar />

    <!-- 单例凹槽内阴影滤镜：拿每个小物件自己的轮廓压出木盒凹槽，无全局固定 ID 冲突 -->
    <svg class="jr-defs-svg" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter :id="hollowFilterId" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
          <feComponentTransfer in="SourceAlpha">
            <feFuncA type="discrete" tableValues="0 1 1 1" />
          </feComponentTransfer>
          <feMorphology operator="dilate" radius="1.3" />
          <feMorphology operator="erode" radius="1.3" result="solid" />
          <feFlood flood-color="#d3c6ab" />
          <feComposite in2="solid" operator="in" result="base" />
          <feOffset in="solid" dx="1.6" dy="2.6" />
          <feGaussianBlur stdDeviation="1.5" result="shift" />
          <feComposite in="solid" in2="shift" operator="out" result="rim" />
          <feFlood flood-color="#4b3a22" flood-opacity="0.62" />
          <feComposite in2="rim" operator="in" result="shade" />
          <feOffset in="solid" dx="0.9" dy="1.3" result="low" />
          <feComposite in="low" in2="solid" operator="out" result="lip" />
          <feFlood flood-color="#fffdf5" flood-opacity="0.95" />
          <feComposite in2="lip" operator="in" result="light" />
          <feMerge>
            <feMergeNode in="light" />
            <feMergeNode in="base" />
            <feMergeNode in="shade" />
          </feMerge>
        </filter>
      </defs>
    </svg>

    <main class="jr-main">
      <ButlerStrip
        v-if="summaries.length"
        class="jr-strip"
        :items="summaries"
        :active-id="(loading && wanted) || planId"
        @select="pickTrip"
      />

      <!-- 加载骨架 -->
      <div v-if="status === 'loading'" role="status">
        <span class="jr-sr">{{ t('journal.loading') }}</span>
        <div v-if="!summaries.length" class="jr-sk-strip" aria-hidden="true">
          <span v-for="n in 3" :key="n" class="jr-sk jr-sk-face" />
        </div>
        <div class="jr-board" aria-hidden="true">
          <div class="jr-side">
            <span class="jr-sk jr-sk-title" />
            <span class="jr-sk jr-sk-line" />
            <span class="jr-sk jr-sk-bubble" />
          </div>
          <div class="jr-sk-box">
            <span v-for="n in 9" :key="n" class="jr-sk jr-sk-cell" />
          </div>
        </div>
      </div>

      <!-- 读取出错 -->
      <section v-else-if="status === 'error'" class="jr-notice">
        <h1 class="jr-notice-title">{{ t('journal.error.title') }}</h1>
        <p class="jr-notice-text">{{ t('journal.error.text') }}</p>
        <div class="jr-notice-actions">
          <button type="button" class="jr-btn jr-btn--blue" @click="retry">{{ t('journal.error.retry') }}</button>
          <button
            v-if="summaries.length && summaries[0].plan_id !== wanted"
            type="button"
            class="jr-btn jr-btn--line"
            @click="pickTrip(summaries[0].plan_id)"
          >
            {{ t('journal.error.latest') }}
          </button>
        </div>
      </section>

      <!-- 没有任何历史行程 -->
      <section v-else-if="status === 'empty'" class="jr-notice">
        <div class="jr-notice-slots" aria-hidden="true">
          <span />
          <ButlerAvatar :profile="EMPTY_BUTLER" :size="84" />
          <span />
        </div>
        <h1 class="jr-notice-title">{{ t('journal.empty.title') }}</h1>
        <p class="jr-notice-text">{{ t('journal.empty.text') }}</p>
        <div class="jr-notice-actions">
          <button type="button" class="jr-btn jr-btn--go" @click="router.push('/')">
            {{ t('journal.empty.action') }}
          </button>
        </div>
      </section>

      <!-- 收藏格子盒主体 -->
      <template v-else-if="view && notes">
        <div class="jr-board" :class="{ 'is-switching': loading }" :aria-busy="loading">
          <aside class="jr-side">
            <header class="jr-head">
              <div class="jr-head-main">
                <h1 class="jr-title">{{ view.title }}</h1>
                <p class="jr-head-sub">
                  <span v-if="view.startDate">{{ shortDate(view.startDate) }} – {{ shortDate(view.endDate) }}</span>
                  <strong v-if="phaseText" class="jr-phase">{{ phaseText }}</strong>
                </p>
              </div>
              <p class="jr-tally">
                <b>{{ inBoxItems.length }}</b>
                <span>{{ t('journal.head.inBox') }}</span>
                <small>{{ t('journal.head.hollowLeft', { n: hollowCount }) }}</small>
              </p>
            </header>

            <!-- 管家看着这一盒 -->
            <div class="jr-say">
              <button
                type="button"
                class="jr-say-face"
                :title="t('butler.panel.editProfile')"
                :aria-label="t('butler.panel.editProfile')"
                @click="profileOpen = true"
              >
                <ButlerAvatar :profile="notes.butler" :mood="butlerMood" :size="56" />
              </button>
              <div :key="sayBump" class="jr-say-bubble" role="status" aria-live="polite">
                <span>{{ displayedSay }}</span>
              </div>
            </div>

            <!-- 主操作按钮 -->
            <div class="jr-acts">
              <button type="button" class="jr-btn jr-btn--go" @click="openBench(defaultAddDay, $event)">
                <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M9 3v12M3 9h12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
                </svg>
                {{ t('journal.actions.putIn') }}
              </button>
              <button type="button" class="jr-btn jr-btn--line" @click="startTour($event)">
                {{ t('journal.actions.tour') }}
              </button>
              <button type="button" class="jr-btn jr-btn--ghost" @click="goPoi()">
                {{ t('journal.actions.goPoi') }}
              </button>
            </div>

            <!-- 按天 & 按类筛选 -->
            <div class="jr-filters">
              <div class="jr-chips" role="group" :aria-label="t('journal.filter.byDay')">
                <span class="jr-chips-name">{{ t('journal.filter.dayLabel') }}</span>
                <button
                  type="button"
                  class="jr-chip"
                  :aria-pressed="filterDay === 0"
                  @click="setDayFilter(0)"
                >
                  {{ t('journal.filter.all') }}
                </button>
                <button
                  v-for="day in view.days"
                  :key="day.index"
                  type="button"
                  class="jr-chip"
                  :aria-pressed="filterDay === day.index + 1"
                  @click="setDayFilter(day.index + 1)"
                >
                  <span>{{ t('common.dayNumber', { day: day.index + 1 }) }}</span>
                  <span v-if="day.index === view.todayIndex" class="jr-chip-now">{{ t('poi.day.today') }}</span>
                </button>
              </div>

              <div class="jr-chips" role="group" :aria-label="t('journal.filter.byCat')">
                <span class="jr-chips-name">{{ t('journal.filter.catLabel') }}</span>
                <button
                  type="button"
                  class="jr-chip"
                  :aria-pressed="filterCat === 'all'"
                  @click="setCatFilter('all')"
                >
                  {{ t('journal.filter.all') }}
                </button>
                <button
                  v-for="cat in CATEGORIES"
                  :key="cat"
                  type="button"
                  class="jr-chip"
                  :aria-pressed="filterCat === cat"
                  @click="setCatFilter(cat)"
                >
                  <i class="jr-dot" :class="`jr-dot--${cat}`" />
                  <span>{{ t(`journal.cat.${cat}`) }}</span>
                  <small>{{ categoryCounts[cat] }}</small>
                </button>
              </div>
            </div>

            <!-- 宽屏顺手回顾最近写的 3 条纸条 -->
            <section v-if="recentWritten.length" class="jr-recent" :aria-label="t('journal.recent.title')">
              <h2 class="jr-recent-title">{{ t('journal.recent.title') }}</h2>
              <div class="jr-recent-list">
                <button
                  v-for="item in recentWritten"
                  :key="item.key"
                  type="button"
                  class="jr-slip"
                  @click="openCloseup(item.key, $event)"
                >
                  <span class="jr-slip-art" v-html="artSvgHtml(item.art)" />
                  <span class="jr-slip-body">
                    <q>{{ item.latestText }}</q>
                    <small>{{ item.name }} · {{ shortMonthDay(item.latestDate) }}</small>
                  </span>
                </button>
              </div>
            </section>
          </aside>

          <!-- 木制收藏格子盒 -->
          <section
            ref="boxEl"
            class="jr-box"
            :aria-label="t('journal.box.aria', { title: view.title })"
          >
            <div class="jr-box-days">
              <div
                v-for="daySec in visibleDaySections"
                :key="daySec.dayNum"
                class="jr-sec"
                :class="{ 'jr-sec--later': daySec.isLater }"
                :data-day-num="daySec.dayNum"
              >
                <div class="jr-sec-rail">
                  <button
                    type="button"
                    class="jr-stub"
                    :style="{ '--jr-stub-r': daySec.dayNum % 2 ? '-0.7deg' : '0.6deg' }"
                    :aria-pressed="filterDay === daySec.dayNum"
                    @click="toggleStubDay(daySec.dayNum)"
                  >
                    <span class="jr-stub-day">{{ t('common.dayNumber', { day: daySec.dayNum }) }}</span>
                    <span class="jr-stub-info">
                      <span>{{ shortMonthDay(daySec.date) }}</span>
                      <i v-if="daySec.weekday">{{ daySec.weekday }}</i>
                      <span v-if="daySec.city">· {{ daySec.city }}</span>
                      <span v-if="daySec.isToday" class="jr-stub-now">{{ t('poi.day.today') }}</span>
                      <i class="jr-stub-tally">
                        ·
                        {{
                          daySec.inCount
                            ? t('journal.box.dayCount', { n: daySec.inCount })
                            : daySec.isLater
                              ? t('journal.box.dayLater')
                              : t('journal.box.dayEmpty')
                        }}
                      </i>
                    </span>
                  </button>

                  <span v-if="daySec.railStamps.length" class="jr-rail-stamps" aria-hidden="true">
                    <template v-for="st in daySec.railStamps" :key="st.id">
                      <span v-if="st.kind === 'visited'" class="jr-rail-stamp" v-html="st.html" />
                      <span v-else class="jr-rail-void">{{ t('stamp.skipped') }}</span>
                    </template>
                  </span>
                </div>

                <!-- 每天实际格子自然折行，末尾带一个“＋ 放一件”，绝不硬塞大块空白假灰槽 -->
                <div class="jr-sec-cells">
                  <template v-for="cell in daySec.cells" :key="cell.key">
                    <!-- 已进盒展品 -->
                    <button
                      v-if="cell.state === 'in'"
                      type="button"
                      class="jr-cell jr-cell--in"
                      :class="[
                        `jr-cell--${cell.spanClass}`,
                        {
                          'jr-cell--dim': !matchesFilter(cell),
                          'jr-cell--away': closeupKey === cell.key,
                          'jr-cell--drop': droppedKey === cell.key,
                        },
                      ]"
                      :style="paperVars(cell.paper)"
                      :data-cell-key="cell.key"
                      :tabindex="matchesFilter(cell) ? 0 : -1"
                      :aria-disabled="!matchesFilter(cell) ? 'true' : undefined"
                      :aria-label="inCellAria(cell)"
                      @click="matchesFilter(cell) && openCloseup(cell.key, $event)"
                    >
                      <span class="jr-cell-art" v-html="artSvgHtml(cell.art)" />

                      <!-- 1×1 小格：还没写字 -->
                      <span v-if="cell.spanClass === 's11'" class="jr-cell-label">
                        <b>{{ cell.name }}</b>
                        <span class="jr-cell-blank">{{ t('journal.box.unwritten') }}</span>
                      </span>

                      <!-- 2×2 / 2×1 大格：直接露出第一句与日期时间 -->
                      <span v-else class="jr-cell-card">
                        <span class="jr-card-row">
                          <b>
                            <i class="jr-dot" :class="`jr-dot--${cell.category}`" />
                            <span>{{ cell.name }}</span>
                          </b>
                          <time>{{ cellTimeLabel(cell) }}</time>
                        </span>
                        <q>{{ cell.previewText }}</q>
                      </span>
                    </button>

                    <!-- 待去 / 没去成：木盒轮廓凹槽 -->
                    <button
                      v-else
                      type="button"
                      class="jr-cell jr-cell--hollow"
                      :class="{
                        'jr-cell--dim': !matchesFilter(cell),
                        'is-peeking': peekingKey === cell.key,
                      }"
                      :data-cell-key="cell.key"
                      :tabindex="matchesFilter(cell) ? 0 : -1"
                      :aria-disabled="!matchesFilter(cell) ? 'true' : undefined"
                      :aria-label="hollowCellAria(cell)"
                      @click.stop="matchesFilter(cell) && onHollowClick(cell, $event)"
                    >
                      <span class="jr-cell-hollow">
                        <span
                          class="jr-pit"
                          :style="{ filter: `url(#${hollowFilterId})` }"
                          v-html="artSvgHtml(cell.art)"
                        />
                        <span class="jr-ghost" v-html="artSvgHtml(cell.art)" />
                      </span>
                      <span v-if="cell.isNext" class="jr-cell-flag">{{ t('poi.stop.next') }}</span>
                      <span v-if="cell.state === 'skipped'" class="jr-cell-void">{{ t('stamp.skipped') }}</span>
                      <span class="jr-cell-label">
                        <b>{{ cell.name }}</b>
                      </span>
                    </button>
                  </template>

                  <!-- 每天格子末尾的自然收尾：＋ 放一件 -->
                  <button
                    type="button"
                    class="jr-cell jr-cell--spare"
                    :class="{ 'jr-cell--dim': filterCat === 'spot' }"
                    :tabindex="filterCat === 'spot' ? -1 : 0"
                    :aria-label="t('journal.box.addDayAria', { day: daySec.dayNum })"
                    @click="openBench(daySec.dayNum, $event)"
                  >
                    <span class="jr-plus">
                      <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true">
                        <path d="M9 3v12M3 9h12" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" />
                      </svg>
                      <span>{{ t('journal.box.addOne') }}</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <footer class="jr-box-foot">
              <span><i class="jr-key-big" />{{ t('journal.box.legendBig') }}</span>
              <span><i class="jr-key-pit" />{{ t('journal.box.legendHollow') }}</span>
            </footer>
          </section>
        </div>

        <ButlerProfileModal
          v-model:open="profileOpen"
          :profile="notes.butler"
          :name="name"
          :saving="savingProfile"
          @save="saveButlerProfile"
        />
      </template>
    </main>

    <Teleport to="body">
      <!-- 1. 点击空凹槽的原位小气泡（Popover） -->
      <div
        v-if="popover && notes"
        ref="popoverEl"
        class="jr-popover"
        :class="{ 'is-below': popoverPos.below }"
        :style="{
          left: `${popoverPos.left}px`,
          top: `${popoverPos.top}px`,
          '--jr-pop-ax': `${popoverPos.arrowX}px`,
        }"
        role="dialog"
        :aria-label="popover.cell.name"
      >
        <div class="jr-pop-avatar">
          <ButlerAvatar :profile="notes.butler" :size="38" />
        </div>
        <div class="jr-pop-body">
          <div class="jr-pop-top">
            <small>
              {{ t('common.dayNumber', { day: popover.cell.day }) }}
              <template v-if="popover.cell.date"> · {{ shortMonthDay(popover.cell.date) }}</template>
              ·
              {{
                popover.cell.state === 'skipped'
                  ? t('stamp.skipped')
                  : popover.cell.isNext
                    ? t('poi.stop.next')
                    : t('journal.popover.todo')
              }}
            </small>
            <button
              type="button"
              class="jr-pop-close"
              :aria-label="t('poi.butler.close')"
              @click="closePopover(true)"
            >
              ×
            </button>
          </div>
          <strong class="jr-pop-title">{{ popover.cell.name }}</strong>
          <p class="jr-pop-desc">
            {{
              popover.cell.state === 'skipped'
                ? t('journal.popover.skippedDesc')
                : t('journal.popover.todoDesc')
            }}
          </p>
          <button type="button" class="jr-pop-cta" @click="goPoiForStop(popover.cell)">
            {{ t('journal.popover.goStamp') }} →
          </button>
        </div>
      </div>

      <!-- 2. 走近看回顾遮罩层（左物右说明牌同屏，无翻面，Esc 随时立刻关） -->
      <div
        v-if="closeupOpen && activeItem"
        class="jr-modal-root jr-cu-root"
        role="dialog"
        aria-modal="true"
        :aria-label="activeItem.name"
      >
        <div class="jr-backdrop" @click="closeCloseup" />
        <div class="jr-cu-shell">
          <header class="jr-cu-bar">
            <button ref="putbackBtnEl" type="button" class="jr-btn jr-btn--dark jr-btn--sm" @click="closeCloseup">
              ← {{ t('journal.closeup.putBack') }}
            </button>
            <span class="jr-cu-where">
              <b>{{ t('common.dayNumber', { day: activeItem.day }) }}</b>
              <template v-if="activeItem.city"> · {{ activeItem.city }}</template>
              · {{ activeWalkIndex + 1 }} / {{ walkItems.length }}
            </span>
          </header>

          <div class="jr-cu-grid">
            <!-- 左侧：顶光照射 + 和纸木匣放大实物 -->
            <div class="jr-cu-stage">
              <div class="jr-cu-frame" :style="paperVars(activeItem.paper)">
                <div class="jr-cu-paper">
                  <div class="jr-cu-spotlight" aria-hidden="true" />
                  <div class="jr-cu-glow" aria-hidden="true" />
                  <div class="jr-cu-shadow" aria-hidden="true" />
                  <div :key="`${activeItem.key}-${activeItem.art}`" class="jr-cu-art" v-html="artSvgHtml(activeItem.art)" />
                  <div class="jr-cu-glass" aria-hidden="true" />
                </div>
              </div>

              <button
                v-if="walkItems.length > 1"
                type="button"
                class="jr-stage-arrow is-prev"
                :disabled="activeWalkIndex <= 0"
                :aria-label="t('journal.closeup.prev')"
                @click="stepWalk(-1)"
              >
                ‹
              </button>
              <button
                v-if="walkItems.length > 1"
                type="button"
                class="jr-stage-arrow is-next"
                :disabled="activeWalkIndex >= walkItems.length - 1"
                :aria-label="t('journal.closeup.next')"
                @click="stepWalk(1)"
              >
                ›
              </button>
            </div>

            <!-- 右侧：方格手账纸说明牌 -->
            <article class="jr-plaque">
              <!-- 右上角印章：打卡点盖红圆章，美食/当地特色盖小方朱文印 -->
              <div class="jr-plaque-stamp" aria-hidden="true">
                <span
                  v-if="activeItem.category === 'spot'"
                  v-html="
                    stampSvgHtml({
                      name: activeItem.name,
                      dateText: shortMonthDay(activeItem.date),
                      seedText: activeItem.targetId,
                      size: 80,
                    })
                  "
                />
                <span v-else class="jr-seal">
                  {{ activeItem.category === 'food' ? t('journal.seal.food') : t('journal.seal.local') }}
                </span>
              </div>

              <div class="jr-plaque-head">
                <p class="jr-plaque-cat">
                  <i class="jr-dot" :class="`jr-dot--${activeItem.category}`" />
                  <strong>{{ t(`journal.cat.${activeItem.category}`) }}</strong>
                  <span>
                    ·
                    {{
                      activeItem.targetType === 'spot'
                        ? t('journal.closeup.fromStamp')
                        : t('journal.closeup.fromManual')
                    }}
                  </span>
                </p>
                <h2 class="jr-plaque-title">{{ activeItem.name }}</h2>

                <dl class="jr-plaque-meta">
                  <dt>{{ t('journal.fields.when') }}</dt>
                  <dd>
                    {{ t('common.dayNumber', { day: activeItem.day }) }} · {{ formatFullDate(activeItem.date) }}
                    <span v-if="activeItem.time" class="jr-plaque-time">{{ activeItem.time }}</span>
                  </dd>
                  <dt>{{ t('journal.fields.where') }}</dt>
                  <dd>{{ activeItem.place || activeItem.city || t('journal.closeup.noPlace') }}</dd>
                </dl>

                <!-- 操作栏：换个样子 /（手动展品）修改信息 / 移出收藏盒 -->
                <div class="jr-plaque-tools">
                  <button
                    type="button"
                    class="jr-tool-link"
                    :aria-expanded="swapOpen"
                    @click="toggleSwap"
                  >
                    {{ swapOpen ? t('journal.closeup.hideLooks') : t('journal.closeup.changeLook') }}
                  </button>
                  <template v-if="activeItem.targetType === 'exhibit'">
                    <button
                      type="button"
                      class="jr-tool-link"
                      :aria-expanded="editingExhibitInfo"
                      @click="toggleEditExhibitInfo"
                    >
                      {{ editingExhibitInfo ? t('common.cancel') : t('journal.closeup.editInfo') }}
                    </button>
                    <button
                      type="button"
                      class="jr-tool-link is-danger"
                      @click="confirmRemoveExhibit = true"
                    >
                      {{ t('journal.closeup.removeExhibit') }}
                    </button>
                  </template>
                </div>

                <!-- 移出收藏盒内联确认 -->
                <div v-if="confirmRemoveExhibit && activeItem.targetType === 'exhibit'" class="jr-confirm-box">
                  <p>{{ t('journal.closeup.removeConfirm') }}</p>
                  <div class="jr-confirm-acts">
                    <button
                      type="button"
                      class="jr-btn jr-btn--danger jr-btn--xs"
                      :disabled="busyMutating"
                      @click="handleRemoveExhibit"
                    >
                      {{ t('journal.closeup.confirmRemoveBtn') }}
                    </button>
                    <button
                      type="button"
                      class="jr-btn jr-btn--ghost-light jr-btn--xs"
                      @click="confirmRemoveExhibit = false"
                    >
                      {{ t('common.cancel') }}
                    </button>
                  </div>
                </div>

                <!-- 修改手动展品信息内联表单 -->
                <form
                  v-if="editingExhibitInfo && activeItem.targetType === 'exhibit'"
                  class="jr-inline-form"
                  @submit.prevent="saveExhibitInfo"
                >
                  <div class="jr-inline-row">
                    <label class="jr-field">
                      <span>{{ t('journal.bench.nameLabel') }}</span>
                      <input
                        v-model="exhibitInfoDraft.name"
                        type="text"
                        maxlength="40"
                        required
                        class="jr-input"
                      />
                    </label>
                    <div class="jr-field">
                      <span>{{ t('journal.bench.catLabel') }}</span>
                      <div class="jr-seg">
                        <button
                          v-for="cat in MANUAL_CATEGORIES"
                          :key="cat"
                          type="button"
                          class="jr-seg-btn"
                          :class="{ 'is-active': exhibitInfoDraft.category === cat }"
                          @click="exhibitInfoDraft.category = cat"
                        >
                          <i class="jr-dot" :class="`jr-dot--${cat}`" />
                          {{ t(`journal.cat.${cat}`) }}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div class="jr-inline-row">
                    <label class="jr-field">
                      <span>{{ t('journal.bench.dayLabel') }}</span>
                      <select v-model.number="exhibitInfoDraft.day" class="jr-input" @change="onEditInfoDayChange">
                        <option v-for="d in view?.days ?? []" :key="d.index" :value="d.index + 1">
                          {{ t('common.dayNumber', { day: d.index + 1 }) }} ({{ shortMonthDay(d.date) }})
                        </option>
                      </select>
                    </label>
                    <label class="jr-field">
                      <span>{{ t('poi.stop.date') }}</span>
                      <input v-model="exhibitInfoDraft.date" type="date" required class="jr-input" />
                    </label>
                  </div>
                  <label class="jr-field">
                    <span>{{ t('journal.bench.placeLabel') }}</span>
                    <input v-model="exhibitInfoDraft.place" type="text" maxlength="60" class="jr-input" />
                  </label>
                  <div class="jr-inline-acts">
                    <button type="button" class="jr-btn jr-btn--ghost-light jr-btn--xs" @click="editingExhibitInfo = false">
                      {{ t('common.cancel') }}
                    </button>
                    <button type="submit" class="jr-btn jr-btn--blue jr-btn--xs" :disabled="busyMutating">
                      {{ t('common.save') }}
                    </button>
                  </div>
                </form>

                <!-- 换个样子选择器 -->
                <div v-if="swapOpen" class="jr-swap-box">
                  <div class="jr-swap-head">
                    <span>{{ t('journal.closeup.pickLookHint') }}</span>
                    <button
                      v-if="activeItem.targetType === 'spot' && activeItem.hasCustomArt"
                      type="button"
                      class="jr-tool-link"
                      @click="resetSpotLook"
                    >
                      {{ t('journal.closeup.resetAutoLook') }}
                    </button>
                  </div>
                  <div class="jr-looks-grid" role="group" :aria-label="t('journal.closeup.changeLook')">
                    <button
                      v-for="artDef in sortedLooksFor(activeItem.category)"
                      :key="artDef.key"
                      type="button"
                      class="jr-look-btn"
                      :aria-pressed="artDef.key === activeItem.art"
                      :aria-label="t(`journal.art.${artDef.key}`)"
                      :title="t(`journal.art.${artDef.key}`)"
                      @click="selectActiveLook(artDef.key)"
                    >
                      <span v-html="artSvgHtml(artDef.key)" />
                      <em v-if="artDef.key === activeItem.autoArt" class="jr-look-auto">
                        {{ t('journal.bench.autoTag') }}
                      </em>
                    </button>
                  </div>
                </div>
              </div>

              <!-- 打卡页随手记（若有，温和标出，不影响底下独立日记增删改） -->
              <div v-if="activeItem.checkinNote" class="jr-checkin-note">
                <span class="jr-checkin-tag">{{ t('journal.closeup.checkinNoteTag') }}</span>
                <p>{{ activeItem.checkinNote }}</p>
              </div>

              <!-- 挂在这件展品底下的日记条目 -->
              <section class="jr-entries-sec" :aria-label="t('journal.closeup.entriesTitle')">
                <h3 class="jr-entries-head">
                  <span>{{ t('journal.closeup.entriesTitle') }}</span>
                  <small v-if="activeItem.entries.length">
                    {{ t('journal.closeup.entriesCount', { n: activeItem.entries.length }) }}
                  </small>
                </h3>

                <ol v-if="activeItem.entries.length" class="jr-entries-list">
                  <li
                    v-for="entry in activeItem.entries"
                    :key="entry.id"
                    class="jr-entry-item"
                    :class="{ 'is-fresh': freshEntryId === entry.id }"
                  >
                    <form
                      v-if="editingEntryId === entry.id"
                      class="jr-entry-edit"
                      @submit.prevent="saveEditedEntry(entry.id)"
                    >
                      <textarea
                        v-model="entryEditDraft.text"
                        rows="3"
                        maxlength="500"
                        required
                        class="jr-textarea"
                      />
                      <div class="jr-entry-edit-bar">
                        <input v-model="entryEditDraft.date" type="date" required class="jr-input jr-date-sm" />
                        <span class="jr-char-count">{{ entryEditDraft.text.length }} / 500</span>
                        <div class="jr-entry-btns">
                          <button
                            type="button"
                            class="jr-btn jr-btn--ghost-light jr-btn--xs"
                            @click="editingEntryId = ''"
                          >
                            {{ t('common.cancel') }}
                          </button>
                          <button type="submit" class="jr-btn jr-btn--blue jr-btn--xs" :disabled="busyMutating">
                            {{ t('common.save') }}
                          </button>
                        </div>
                      </div>
                    </form>

                    <template v-else>
                      <div class="jr-entry-meta">
                        <time>
                          {{ formatFullDate(entry.date) }}
                          <em v-if="entry.updated_at" class="jr-edited-tag">{{ t('journal.closeup.edited') }}</em>
                        </time>
                        <div class="jr-entry-actions">
                          <button type="button" class="jr-mini-act" @click="startEditEntry(entry)">
                            {{ t('common.edit') }}
                          </button>
                          <button
                            type="button"
                            class="jr-mini-act is-danger"
                            @click="deletingEntryId = deletingEntryId === entry.id ? '' : entry.id"
                          >
                            {{ t('common.delete') }}
                          </button>
                        </div>
                      </div>
                      <p class="jr-entry-text">{{ entry.text }}</p>
                      <div v-if="deletingEntryId === entry.id" class="jr-entry-del-confirm">
                        <span>{{ t('journal.closeup.deleteEntryConfirm') }}</span>
                        <button
                          type="button"
                          class="jr-btn jr-btn--danger jr-btn--xs"
                          :disabled="busyMutating"
                          @click="confirmDeleteEntry(entry.id)"
                        >
                          {{ t('common.delete') }}
                        </button>
                        <button
                          type="button"
                          class="jr-btn jr-btn--ghost-light jr-btn--xs"
                          @click="deletingEntryId = ''"
                        >
                          {{ t('common.cancel') }}
                        </button>
                      </div>
                    </template>
                  </li>
                </ol>

                <p v-else class="jr-entries-empty">{{ t('journal.closeup.emptyEntries') }}</p>

                <!-- 新增一则日记 -->
                <form class="jr-compose" @submit.prevent="submitNewEntry">
                  <div class="jr-compose-top">
                    <label for="jr-new-entry-input">
                      {{
                        activeItem.entries.length
                          ? t('journal.closeup.writeAnother')
                          : t('journal.closeup.writeFirst')
                      }}
                    </label>
                    <input
                      v-model="newEntryDate"
                      type="date"
                      class="jr-input jr-date-sm"
                      :aria-label="t('poi.stop.date')"
                    />
                  </div>
                  <textarea
                    id="jr-new-entry-input"
                    v-model="newEntryText"
                    rows="2"
                    maxlength="500"
                    class="jr-textarea"
                    :placeholder="t('journal.closeup.writePlaceholder')"
                  />
                  <div class="jr-compose-foot">
                    <span class="jr-char-count">{{ newEntryText.length }} / 500</span>
                    <button
                      type="submit"
                      class="jr-btn jr-btn--blue jr-btn--sm"
                      :disabled="busyMutating || !newEntryText.trim()"
                    >
                      {{ t('journal.closeup.writeSubmit') }}
                    </button>
                  </div>
                </form>
              </section>
            </article>
          </div>

          <!-- 底部：按天分组进度点导航条 -->
          <footer class="jr-cu-foot">
            <button
              type="button"
              class="jr-btn jr-btn--dark jr-btn--sm"
              :disabled="activeWalkIndex <= 0"
              @click="stepWalk(-1)"
            >
              ‹ {{ t('journal.closeup.prev') }}
            </button>

            <nav ref="progressRailEl" class="jr-day-dots" :aria-label="t('journal.closeup.progressAria')">
              <div v-for="grp in walkGroupsByDay" :key="grp.day" class="jr-dot-group">
                <span class="jr-dot-day">{{ t('common.dayNumber', { day: grp.day }) }}</span>
                <button
                  v-for="wItem in grp.items"
                  :key="wItem.key"
                  type="button"
                  class="jr-step-dot"
                  :class="{ 'has-text': wItem.hasText }"
                  :aria-current="wItem.key === activeItem.key ? 'true' : undefined"
                  :aria-label="`${wItem.name} (${t('common.dayNumber', { day: wItem.day })})`"
                  :title="wItem.name"
                  @click="jumpCloseup(wItem.key)"
                >
                  <i />
                </button>
              </div>
            </nav>

            <button
              type="button"
              class="jr-btn jr-btn--dark jr-btn--sm"
              :disabled="activeWalkIndex >= walkItems.length - 1"
              @click="stepWalk(1)"
            >
              {{ t('journal.closeup.next') }} ›
            </button>
          </footer>
        </div>
      </div>

      <!-- 3. 放一件东西进来（新增美食 / 当地特色展品） -->
      <div
        v-if="benchOpen && view"
        class="jr-modal-root jr-bench-root"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jr-bench-title"
      >
        <div class="jr-backdrop" @click="closeBench" />
        <div class="jr-bench-card">
          <form novalidate @submit.prevent="submitBench">
            <header class="jr-bench-head">
              <div>
                <h2 id="jr-bench-title">{{ t('journal.bench.title') }}</h2>
                <p>{{ t('journal.bench.subtitle') }}</p>
              </div>
              <button
                type="button"
                class="jr-bench-x"
                :aria-label="t('poi.butler.close')"
                @click="closeBench"
              >
                ×
              </button>
            </header>

            <div class="jr-bench-grid">
              <!-- 左侧实时木格预览 -->
              <div class="jr-preview">
                <div class="jr-preview-cell" :style="paperVars(ART_MAP[benchDraft.art].paper)">
                  <span :key="benchDraft.art" class="jr-preview-art" v-html="artSvgHtml(benchDraft.art)" />
                  <span class="jr-cell-label">
                    <b>{{ benchDraft.name.trim() || t('journal.bench.unnamed') }}</b>
                  </span>
                </div>
                <small class="jr-preview-hint">{{ benchPreviewHint }}</small>
                <button
                  v-if="benchDraft.manualArt"
                  type="button"
                  class="jr-tool-link"
                  @click="resetBenchAutoArt"
                >
                  {{ t('journal.closeup.resetAutoLook') }}
                </button>
              </div>

              <!-- 右侧表单 -->
              <div class="jr-fields">
                <label class="jr-field">
                  <span>{{ t('journal.bench.nameLabel') }}</span>
                  <input
                    ref="benchNameEl"
                    v-model="benchDraft.name"
                    type="text"
                    maxlength="40"
                    autocomplete="off"
                    class="jr-input"
                    :placeholder="t('journal.bench.namePlaceholder')"
                    @input="onBenchNameOrCatInput"
                  />
                  <span v-if="benchNameError" class="jr-field-err">{{ t('journal.bench.nameRequired') }}</span>
                </label>

                <div class="jr-field">
                  <span>{{ t('journal.bench.catLabel') }}</span>
                  <div class="jr-seg" role="radiogroup" :aria-label="t('journal.bench.catLabel')">
                    <button
                      v-for="cat in MANUAL_CATEGORIES"
                      :key="cat"
                      type="button"
                      role="radio"
                      class="jr-seg-btn"
                      :class="{ 'is-active': benchDraft.category === cat }"
                      :aria-checked="benchDraft.category === cat"
                      @click="onBenchCatPick(cat)"
                    >
                      <i class="jr-dot" :class="`jr-dot--${cat}`" />
                      {{ t(`journal.cat.${cat}`) }}
                    </button>
                  </div>
                </div>

                <div class="jr-inline-row">
                  <div class="jr-field">
                    <span>{{ t('journal.bench.dayLabel') }}</span>
                    <div class="jr-seg">
                      <button
                        v-for="d in view.days"
                        :key="d.index"
                        type="button"
                        class="jr-seg-btn"
                        :class="{ 'is-active': benchDraft.day === d.index + 1 }"
                        @click="onBenchDayPick(d.index + 1)"
                      >
                        {{ t('common.dayNumber', { day: d.index + 1 }) }}
                        <small v-if="d.date">{{ shortMonthDay(d.date) }}</small>
                      </button>
                    </div>
                  </div>
                  <label class="jr-field jr-field-date">
                    <span>{{ t('poi.stop.date') }}</span>
                    <input v-model="benchDraft.date" type="date" class="jr-input" />
                  </label>
                </div>

                <label class="jr-field">
                  <span>{{ t('journal.bench.placeLabel') }}</span>
                  <input
                    v-model="benchDraft.place"
                    type="text"
                    maxlength="60"
                    autocomplete="off"
                    class="jr-input"
                    :placeholder="t('journal.bench.placePlaceholder', { city: benchDayCity })"
                  />
                </label>

                <label class="jr-field">
                  <span>{{ t('journal.bench.noteLabel') }}</span>
                  <textarea
                    v-model="benchDraft.firstEntry"
                    rows="2"
                    maxlength="500"
                    class="jr-textarea"
                    :placeholder="t('journal.bench.notePlaceholder')"
                  />
                </label>

                <div class="jr-field">
                  <span>{{ t('journal.bench.lookLabel') }}</span>
                  <div
                    class="jr-looks-grid jr-looks-grid--bench"
                    role="radiogroup"
                    :aria-label="t('journal.bench.lookLabel')"
                    @keydown="onBenchLooksKeydown"
                  >
                    <button
                      v-for="artDef in sortedLooksFor(benchDraft.category)"
                      :key="artDef.key"
                      type="button"
                      role="radio"
                      class="jr-look-btn"
                      :data-art-key="artDef.key"
                      :aria-checked="benchDraft.art === artDef.key"
                      :tabindex="benchDraft.art === artDef.key ? 0 : -1"
                      :aria-label="t(`journal.art.${artDef.key}`)"
                      :title="t(`journal.art.${artDef.key}`)"
                      @click="onBenchLookPick(artDef.key)"
                    >
                      <span v-html="artSvgHtml(artDef.key)" />
                      <em v-if="artDef.key === benchAutoArt.key" class="jr-look-auto">
                        {{ t('journal.bench.autoTag') }}
                      </em>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <footer class="jr-bench-foot">
              <button type="button" class="jr-btn jr-btn--ghost-light" @click="closeBench">
                {{ t('common.cancel') }}
              </button>
              <button type="submit" class="jr-btn jr-btn--go" :disabled="busyMutating">
                {{ t('journal.bench.submit') }}
              </button>
            </footer>
          </form>
        </div>
      </div>

      <!-- 底部错误/状态轻提示 -->
      <div v-if="snack" class="jr-snack-zone" role="status" aria-live="polite">
        <div class="jr-snack">
          <span>{{ t(`butler.snack.${snack.key}`, snack.params ?? {}) }}</span>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import NavBar from '@/components/NavBar.vue'
import ButlerAvatar from '@/components/poi/ButlerAvatar.vue'
import ButlerProfileModal from '@/components/poi/ButlerProfileModal.vue'
import ButlerStrip from '@/components/poi/ButlerStrip.vue'
import { formatDay, localDate, parseDay } from '@/butler/view'
import { useButlerTrip } from '@/composables/useButlerTrip'
import {
  ART_LIST,
  ART_MAP,
  WOOD_FIBER_URI,
  artSvgHtml,
  paperVars,
  pickArt,
  pickArtDetail,
  resolveArt,
  stampSvgHtml,
  type ArtDef,
  type ArtKey,
  type PaperKey,
} from '@/journal/art'
import type {
  ButlerMood,
  ButlerProfile,
  DayView,
  JournalCategory,
  JournalEntry,
  JournalTargetType,
  ManualExhibitCategory,
  StopId,
} from '@/types/butler'

const CATEGORIES: JournalCategory[] = ['spot', 'food', 'local']
const MANUAL_CATEGORIES: ManualExhibitCategory[] = ['food', 'local']
const EMPTY_BUTLER: Pick<ButlerProfile, 'shape' | 'color'> = { shape: 'circle', color: '#5aa6e4' }

interface CabinetCell {
  /** 全局唯一键：`spot:${stopId}` 或 `exhibit:${exhibitId}` */
  key: string
  targetType: JournalTargetType
  targetId: string
  stopId?: StopId
  name: string
  category: JournalCategory
  day: number
  date: string
  time: string | null
  place: string
  city: string
  state: 'in' | 'todo' | 'skipped'
  isNext: boolean
  art: ArtKey
  autoArt: ArtKey
  hasCustomArt: boolean
  paper: PaperKey
  checkinNote: string
  entries: JournalEntry[]
  hasText: boolean
  previewText: string
  latestText: string
  latestDate: string
  spanClass: 's11' | 's21' | 's22'
  order: number
}

interface DaySection {
  dayNum: number
  date: string
  weekday: string
  city: string
  isToday: boolean
  isLater: boolean
  inCount: number
  cells: CabinetCell[]
  railStamps: { id: string; kind: 'visited' | 'skipped'; html: string }[]
}

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const uid = useId()
const hollowFilterId = `jr-hollow-${uid.replace(/[^a-zA-Z0-9_-]/g, '')}`
let snackTimer = 0

const {
  summaries,
  planId,
  notes,
  view,
  name,
  loading,
  loadError,
  mood,
  snack,
  init,
  switchTo,
  updateProfile,
  addExhibit,
  editExhibit,
  removeExhibit,
  addJournalEntry,
  editJournalEntry,
  removeJournalEntry,
  changeStopArt,
} = useButlerTrip({ autoGreet: false })

interface SaySpec {
  key: string
  params?: Record<string, string | number>
  artKey?: ArtKey
}

const boxEl = ref<HTMLElement | null>(null)
const wanted = ref('')
const filterDay = ref(0)
const filterCat = ref<'all' | JournalCategory>('all')
const customSay = ref<SaySpec | null>(null)
const sayBump = ref(0)
const localHappy = ref(false)
let happyTimer = 0

const butlerMood = computed<ButlerMood>(() => (localHappy.value ? 'happy' : mood.value))

const triggerCheer = (key?: string, params?: Record<string, string | number>) => {
  if (key) {
    customSay.value = { key, params }
    sayBump.value += 1
  }
  window.clearTimeout(happyTimer)
  localHappy.value = true
  happyTimer = window.setTimeout(() => {
    localHappy.value = false
  }, 2200)
}

const sayKey = (key: string, params?: Record<string, string | number>, artKey?: ArtKey) => {
  customSay.value = { key, params, artKey }
  sayBump.value += 1
}

// ============ 选哪条行程（与 /poi 同步 URL plan_id 与 sessionStorage.planId） ============

const queryPlanId = computed(() => {
  const val = route.query.plan_id
  return typeof val === 'string' ? val : ''
})

const status = computed(() => {
  if (view.value && notes.value) return 'ready'
  if (loading.value) return 'loading'
  return loadError.value ? 'error' : 'empty'
})

const syncUrl = () => {
  if (route.name !== 'Journal' || !planId.value || planId.value === queryPlanId.value) return
  void router.replace({ path: '/journal', query: { ...route.query, plan_id: planId.value } })
}

const switchTrip = async (id: string) => {
  closePopover()
  closeupOpen.value = false
  benchOpen.value = false
  filterDay.value = 0
  filterCat.value = 'all'
  customSay.value = null
  window.clearTimeout(peekTimer)
  window.clearTimeout(dropTimer)
  peekingKey.value = ''
  droppedKey.value = ''
  freshEntryId.value = ''
  wanted.value = id
  await switchTo(id)
  if (loading.value || !planId.value) return
  wanted.value = planId.value
  syncUrl()
}

const pickTrip = (id: string) => {
  if (id === queryPlanId.value) void switchTrip(id)
  else void router.push({ path: '/journal', query: { plan_id: id } })
}

const retry = () => void init(wanted.value || undefined)

watch(planId, (id) => {
  wanted.value = id
  customSay.value = null
  peekingKey.value = ''
  droppedKey.value = ''
  freshEntryId.value = ''
  syncUrl()
})

watch(queryPlanId, (id) => {
  if (route.name !== 'Journal') return
  if (!id) syncUrl()
  else if (id !== wanted.value) void switchTrip(id)
})

// ============ 日期与标题状态 ============

const shortDate = (value: string): string =>
  formatDay(value, locale.value, { month: 'short', day: 'numeric' })

const shortMonthDay = (value: string): string => {
  const parts = value.split('-').map(Number)
  return parts.length === 3 && parts[1] && parts[2] ? `${parts[1]}.${parts[2]}` : value
}

const formatFullDate = (value: string): string =>
  formatDay(value, locale.value, { year: 'numeric', month: 'short', day: 'numeric' })

const phaseText = computed(() => {
  const trip = view.value
  if (!trip) return ''
  if (trip.phase === 'after') return t('poi.head.after')
  if (trip.phase === 'during') {
    return trip.todayIndex === null ? '' : t('poi.head.during', { n: trip.todayIndex + 1 })
  }
  const first = parseDay(trip.startDate)
  if (!first) return ''
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return t('poi.head.before', { n: Math.max(1, Math.round((first.getTime() - today.getTime()) / 86400000)) })
})

// ============ 组装收藏盒的全部格子 ============

const entriesByTarget = computed(() => {
  const map = new Map<string, JournalEntry[]>()
  for (const entry of notes.value?.journal_entries ?? []) {
    const key = `${entry.target_type}:${entry.target_id}`
    const list = map.get(key)
    if (list) list.push(entry)
    else map.set(key, [entry])
  }
  return map
})

const daySections = computed<DaySection[]>(() => {
  const trip = view.value
  const currentNotes = notes.value
  if (!trip || !currentNotes) return []

  const todayStr = localDate(new Date())
  const stopArts = currentNotes.stop_arts ?? {}
  const exhibits = currentNotes.exhibits ?? []
  let orderCounter = 0

  return trip.days.map((day: DayView): DaySection => {
    const dayNum = day.index + 1
    const cells: CabinetCell[] = []
    const railStamps: DaySection['railStamps'] = []

    // 1. 打卡点：顺序严格跟随 TripNotes.layout（即 day.stops）
    for (const stop of day.stops) {
      const key = `spot:${stop.id}`
      const entries = entriesByTarget.value.get(key) ?? []
      const autoArt = pickArt(stop.name, 'spot', day.city)
      const savedArt = stopArts[stop.id]
      const art = resolveArt(savedArt, stop.name, 'spot', day.city)
      const checkinNote = stop.record?.note?.trim() ?? ''
      const state: CabinetCell['state'] =
        stop.status === 'visited' ? 'in' : stop.status === 'skipped' ? 'skipped' : 'todo'
      const date = stop.record?.date || day.date || todayStr
      const time = stop.status === 'visited' ? (stop.record?.time ?? null) : null
      const firstEntry = entries[0]
      const lastEntry = entries[entries.length - 1]
      const previewText = firstEntry?.text || checkinNote
      const hasText = state === 'in' && Boolean(previewText)

      if (stop.status === 'visited') {
        railStamps.push({
          id: stop.id,
          kind: 'visited',
          html: stampSvgHtml({
            name: stop.name,
            dateText: shortMonthDay(date),
            seedText: stop.id,
            size: 36,
            mini: true,
          }),
        })
      } else if (stop.status === 'skipped') {
        railStamps.push({ id: stop.id, kind: 'skipped', html: '' })
      }

      cells.push({
        key,
        targetType: 'spot',
        targetId: stop.id,
        stopId: stop.id,
        name: stop.name,
        category: 'spot',
        day: dayNum,
        date,
        time,
        place: day.city || stop.address || '',
        city: day.city,
        state,
        isNext: trip.next?.id === stop.id,
        art,
        autoArt,
        hasCustomArt: Boolean(savedArt && savedArt !== autoArt),
        paper: ART_MAP[art].paper,
        checkinNote,
        entries,
        hasText,
        previewText,
        latestText: lastEntry?.text || checkinNote,
        latestDate: lastEntry?.date || date,
        spanClass: hasText ? 's22' : 's11',
        order: orderCounter++,
      })
    }

    // 2. 手动放入的美食 / 当地特色展品
    const dayExhibits = exhibits.filter((ex) => ex.day === dayNum)
    for (const ex of dayExhibits) {
      const key = `exhibit:${ex.id}`
      const entries = entriesByTarget.value.get(key) ?? []
      const autoArt = pickArt(ex.name, ex.category, ex.place || day.city)
      const art = resolveArt(ex.art, ex.name, ex.category, ex.place || day.city)
      const firstEntry = entries[0]
      const lastEntry = entries[entries.length - 1]
      const previewText = firstEntry?.text ?? ''
      const hasText = Boolean(previewText)

      cells.push({
        key,
        targetType: 'exhibit',
        targetId: ex.id,
        name: ex.name,
        category: ex.category,
        day: dayNum,
        date: ex.date || day.date || todayStr,
        time: null,
        place: ex.place || day.city || '',
        city: day.city,
        state: 'in',
        isNext: false,
        art,
        autoArt,
        hasCustomArt: art !== autoArt,
        paper: ART_MAP[art].paper,
        checkinNote: '',
        entries,
        hasText,
        previewText,
        latestText: lastEntry?.text ?? '',
        latestDate: lastEntry?.date || ex.date || day.date || todayStr,
        spanClass: hasText ? 's21' : 's11',
        order: orderCounter++,
      })
    }

    const inCount = cells.filter((c) => c.state === 'in').length
    const isToday = trip.todayIndex === day.index
    const isLater = Boolean(day.date && day.date > todayStr && inCount === 0)

    return {
      dayNum,
      date: day.date,
      weekday: day.date ? formatDay(day.date, locale.value, { weekday: 'short' }) : '',
      city: day.city,
      isToday,
      isLater,
      inCount,
      cells,
      railStamps,
    }
  })
})

const allCells = computed(() => daySections.value.flatMap((sec) => sec.cells))
const inBoxItems = computed(() => allCells.value.filter((cell) => cell.state === 'in'))
const hollowCount = computed(() => allCells.value.filter((cell) => cell.state !== 'in').length)

const categoryCounts = computed<Record<JournalCategory, number>>(() => ({
  spot: inBoxItems.value.filter((c) => c.category === 'spot').length,
  food: inBoxItems.value.filter((c) => c.category === 'food').length,
  local: inBoxItems.value.filter((c) => c.category === 'local').length,
}))

const visibleDaySections = computed(() =>
  filterDay.value ? daySections.value.filter((sec) => sec.dayNum === filterDay.value) : daySections.value
)

const matchesFilter = (cell: CabinetCell): boolean => {
  if (filterDay.value && cell.day !== filterDay.value) return false
  if (filterCat.value !== 'all' && cell.category !== filterCat.value) return false
  return true
}

const walkItems = computed(() => inBoxItems.value.filter(matchesFilter))

const recentWritten = computed(() =>
  inBoxItems.value
    .filter((item) => item.hasText)
    .slice()
    .sort((a, b) => (a.latestDate === b.latestDate ? b.order - a.order : a.latestDate < b.latestDate ? 1 : -1))
    .slice(0, 3)
)

const openingSay = computed(() => {
  const trip = view.value
  if (!trip) return ''
  const totalIn = inBoxItems.value.length
  if (totalIn === 0) {
    return t('journal.say.zeroBox', { total: trip.total })
  }
  const written = inBoxItems.value.filter((i) => i.hasText).length
  if (hollowCount.value === 0) {
    return t('journal.say.allCollected', { count: totalIn, written })
  }
  return t('journal.say.opening', { count: totalIn, written, left: hollowCount.value })
})

const filterSay = computed(() => {
  if (!filterDay.value && filterCat.value === 'all') return ''
  const count = walkItems.value.length
  const scopeParts: string[] = []
  if (filterDay.value) scopeParts.push(t('common.dayNumber', { day: filterDay.value }))
  if (filterCat.value !== 'all') scopeParts.push(t(`journal.cat.${filterCat.value}`))
  const scope = scopeParts.join(' · ')
  return count > 0
    ? t('journal.say.filtered', { scope, count })
    : t('journal.say.filteredEmpty', { scope })
})

const customSayText = computed(() => {
  const spec = customSay.value
  if (!spec) return ''
  const params = spec.artKey
    ? { ...(spec.params ?? {}), look: t(`journal.art.${spec.artKey}`) }
    : (spec.params ?? {})
  return t(spec.key, params)
})

const displayedSay = computed(() => customSayText.value || filterSay.value || openingSay.value)

const defaultAddDay = computed(() => {
  if (filterDay.value) return filterDay.value
  if (view.value?.todayIndex !== null && view.value?.todayIndex !== undefined) {
    return view.value.todayIndex + 1
  }
  return 1
})

// ============ 筛选与格子辅助文案 ============

const setDayFilter = (dayNum: number) => {
  closePopover()
  filterDay.value = dayNum
  customSay.value = null
  sayBump.value += 1
}

const toggleStubDay = (dayNum: number) => {
  setDayFilter(filterDay.value === dayNum ? 0 : dayNum)
}

const setCatFilter = (cat: 'all' | JournalCategory) => {
  closePopover()
  filterCat.value = cat
  customSay.value = null
  sayBump.value += 1
}

const cellTimeLabel = (cell: CabinetCell): string => {
  const md = shortMonthDay(cell.date)
  if (cell.spanClass === 's22') {
    return cell.time ? `${md} ${cell.time}` : md
  }
  return md
}

const inCellAria = (cell: CabinetCell): string =>
  t('journal.box.inCellAria', {
    name: cell.name,
    cat: t(`journal.cat.${cell.category}`),
    day: cell.day,
    notes: cell.entries.length,
  })

const hollowCellAria = (cell: CabinetCell): string =>
  t(cell.state === 'skipped' ? 'journal.box.skippedCellAria' : 'journal.box.todoCellAria', {
    name: cell.name,
    day: cell.day,
  })

const sortedLooksFor = (cat: JournalCategory): ArtDef[] =>
  ART_LIST.slice().sort((a, b) => Number(b.kind === cat) - Number(a.kind === cat))

// ============ 打卡页跳转 ============

const goPoi = () => {
  void router.push({ path: '/poi', query: planId.value ? { plan_id: planId.value } : {} })
}

const goPoiForStop = (cell: CabinetCell) => {
  closePopover()
  void router.push({
    path: '/poi',
    query: {
      plan_id: planId.value,
      day: String(cell.day),
      ...(cell.stopId ? { stop: cell.stopId } : {}),
    },
  })
}

// ============ 点击空凹槽：原位 Popover 小气泡 ============

const popover = ref<{ cell: CabinetCell; anchorEl: HTMLElement } | null>(null)
const popoverEl = ref<HTMLElement | null>(null)
const popoverPos = reactive({ left: 16, top: 16, arrowX: 120, below: false })
const peekingKey = ref('')
let peekTimer = 0

const positionPopover = () => {
  const current = popover.value
  const popEl = popoverEl.value
  if (!current || !popEl) return
  const rect = current.anchorEl.getBoundingClientRect()
  if (rect.bottom < 0 || rect.top > window.innerHeight) {
    closePopover()
    return
  }
  const pw = popEl.offsetWidth || 284
  const ph = popEl.offsetHeight || 136
  const vw = window.innerWidth
  const cx = rect.left + rect.width / 2
  const left = Math.min(Math.max(12, cx - pw / 2), Math.max(12, vw - pw - 12))
  const aboveTop = rect.top - ph - 12
  const navSafeTop = vw <= 860 ? 116 : 74
  const below = aboveTop < navSafeTop
  const top = below ? rect.bottom + 12 : aboveTop

  popoverPos.left = Math.round(left)
  popoverPos.top = Math.round(top)
  popoverPos.below = below
  popoverPos.arrowX = Math.round(Math.min(pw - 22, Math.max(22, cx - left)))
}

const onHollowClick = async (cell: CabinetCell, event: MouseEvent) => {
  const anchorEl = event.currentTarget as HTMLElement
  if (popover.value?.cell.key === cell.key) {
    closePopover()
    return
  }

  window.clearTimeout(peekTimer)
  peekingKey.value = ''
  await nextTick()
  peekingKey.value = cell.key
  peekTimer = window.setTimeout(() => {
    peekingKey.value = ''
  }, 1500)

  popover.value = { cell, anchorEl }
  sayKey(
    cell.state === 'skipped' ? 'journal.say.hollowSkipped' : 'journal.say.hollowTodo',
    { name: cell.name, day: cell.day }
  )
  await nextTick()
  positionPopover()
}

function closePopover(restoreFocus = false) {
  const anchor = popover.value?.anchorEl
  popover.value = null
  if (restoreFocus) anchor?.focus({ preventScroll: true })
}

// ============ 走近看（左物右说明牌同屏，无翻面） ============

const closeupOpen = ref(false)
const closeupKey = ref('')
const putbackBtnEl = ref<HTMLElement | null>(null)
const progressRailEl = ref<HTMLElement | null>(null)
let closeupTriggerEl: HTMLElement | null = null

const swapOpen = ref(false)
const editingExhibitInfo = ref(false)
const confirmRemoveExhibit = ref(false)
const newEntryText = ref('')
const newEntryDate = ref('')
const freshEntryId = ref('')
const editingEntryId = ref('')
const deletingEntryId = ref('')
const entryEditDraft = reactive({ text: '', date: '' })
const exhibitInfoDraft = reactive({
  name: '',
  category: 'food' as ManualExhibitCategory,
  day: 1,
  date: '',
  place: '',
})
const busyMutating = ref(false)

const activeItem = computed<CabinetCell | null>(
  () => allCells.value.find((cell) => cell.key === closeupKey.value && cell.state === 'in') ?? null
)

const activeWalkIndex = computed(() =>
  activeItem.value ? walkItems.value.findIndex((item) => item.key === activeItem.value?.key) : -1
)

const walkGroupsByDay = computed(() => {
  const groups: { day: number; items: CabinetCell[] }[] = []
  for (const item of walkItems.value) {
    const last = groups[groups.length - 1]
    if (last && last.day === item.day) last.items.push(item)
    else groups.push({ day: item.day, items: [item] })
  }
  return groups
})

const resetCloseupSubstates = (cell: CabinetCell | null) => {
  swapOpen.value = false
  editingExhibitInfo.value = false
  confirmRemoveExhibit.value = false
  editingEntryId.value = ''
  deletingEntryId.value = ''
  newEntryText.value = ''
  newEntryDate.value = cell?.date || localDate(new Date())
}

const centerActiveProgressDot = async () => {
  await nextTick()
  const rail = progressRailEl.value
  const active = rail?.querySelector<HTMLElement>('[aria-current="true"]')
  if (!rail || !active) return
  rail.scrollTo({
    left: active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2,
    behavior: 'auto',
  })
}

const openCloseup = async (key: string, event?: Event) => {
  closePopover()
  const target = allCells.value.find((c) => c.key === key && c.state === 'in')
  if (!target) return
  if (!matchesFilter(target)) {
    filterDay.value = 0
    filterCat.value = 'all'
  }
  closeupTriggerEl = (event?.currentTarget as HTMLElement | null) ?? (document.activeElement as HTMLElement | null)
  closeupKey.value = key
  resetCloseupSubstates(target)
  closeupOpen.value = true
  document.documentElement.style.overflow = 'hidden'
  await nextTick()
  putbackBtnEl.value?.focus({ preventScroll: true })
  void centerActiveProgressDot()
}

const startTour = (event: Event) => {
  const first = walkItems.value[0]
  if (!first) {
    sayKey(inBoxItems.value.length === 0 ? 'journal.say.tourEmptyBox' : 'journal.say.tourEmptyFilter')
    return
  }
  void openCloseup(first.key, event)
}

const closeCloseup = () => {
  if (!closeupOpen.value) return
  const key = closeupKey.value
  closeupOpen.value = false
  closeupKey.value = ''
  document.documentElement.style.overflow = ''
  void nextTick(() => {
    const cellEl = boxEl.value?.querySelector<HTMLElement>(`[data-cell-key="${key}"]`)
    ;(cellEl ?? closeupTriggerEl)?.focus?.({ preventScroll: true })
    closeupTriggerEl = null
  })
}

const jumpCloseup = (key: string) => {
  const target = allCells.value.find((c) => c.key === key && c.state === 'in')
  if (!target || target.key === closeupKey.value) return
  closeupKey.value = target.key
  resetCloseupSubstates(target)
  void centerActiveProgressDot()
}

const stepWalk = (delta: number) => {
  const next = walkItems.value[activeWalkIndex.value + delta]
  if (next) jumpCloseup(next.key)
}

const toggleSwap = () => {
  swapOpen.value = !swapOpen.value
  if (swapOpen.value) editingExhibitInfo.value = false
}

const selectActiveLook = async (artKey: ArtKey) => {
  const item = activeItem.value
  if (!item || item.art === artKey) return
  const ok =
    item.targetType === 'spot'
      ? await changeStopArt(item.targetId, artKey)
      : await editExhibit(item.targetId, { art: artKey })
  if (ok) {
    sayKey('journal.say.lookChanged', undefined, artKey)
  }
}

const resetSpotLook = async () => {
  const item = activeItem.value
  if (!item || item.targetType !== 'spot') return
  const ok = await changeStopArt(item.targetId, null)
  if (ok) {
    sayKey('journal.say.lookChanged', undefined, item.autoArt)
  }
}

const toggleEditExhibitInfo = () => {
  const item = activeItem.value
  if (!item || item.targetType !== 'exhibit') return
  editingExhibitInfo.value = !editingExhibitInfo.value
  if (editingExhibitInfo.value) {
    swapOpen.value = false
    confirmRemoveExhibit.value = false
    exhibitInfoDraft.name = item.name
    exhibitInfoDraft.category = item.category === 'local' ? 'local' : 'food'
    exhibitInfoDraft.day = item.day
    exhibitInfoDraft.date = item.date
    exhibitInfoDraft.place = item.place
  }
}

const onEditInfoDayChange = () => {
  const planned = view.value?.days[exhibitInfoDraft.day - 1]?.date
  if (planned) exhibitInfoDraft.date = planned
}

const saveExhibitInfo = async () => {
  const item = activeItem.value
  const cleanName = exhibitInfoDraft.name.trim()
  if (!item || item.targetType !== 'exhibit' || !cleanName || busyMutating.value) return
  busyMutating.value = true
  try {
    const ok = await editExhibit(item.targetId, {
      name: cleanName,
      category: exhibitInfoDraft.category,
      day: exhibitInfoDraft.day,
      date: exhibitInfoDraft.date,
      place: exhibitInfoDraft.place.trim(),
    })
    if (ok) {
      if (filterDay.value && filterDay.value !== exhibitInfoDraft.day) filterDay.value = 0
      if (filterCat.value !== 'all' && filterCat.value !== exhibitInfoDraft.category) filterCat.value = 'all'
      editingExhibitInfo.value = false
      triggerCheer('journal.say.exhibitUpdated', { name: cleanName })
    }
  } finally {
    busyMutating.value = false
  }
}

const handleRemoveExhibit = async () => {
  const item = activeItem.value
  if (!item || item.targetType !== 'exhibit' || busyMutating.value) return
  const neighbors = walkItems.value
  const idx = activeWalkIndex.value
  const nextNeighbor = neighbors[idx + 1] ?? neighbors[idx - 1] ?? null
  const removedName = item.name

  busyMutating.value = true
  try {
    const ok = await removeExhibit(item.targetId)
    if (ok) {
      sayKey('journal.say.exhibitRemoved', { name: removedName })
      if (nextNeighbor) jumpCloseup(nextNeighbor.key)
      else closeCloseup()
    }
  } finally {
    busyMutating.value = false
  }
}

// ============ 日记增 / 改 / 删 ============

const submitNewEntry = async () => {
  const item = activeItem.value
  const clean = newEntryText.value.trim()
  if (!item || !clean || busyMutating.value) return
  const wasFirst = !item.hasText
  const entryDate = newEntryDate.value || item.date || localDate(new Date())

  busyMutating.value = true
  try {
    const updated = await addJournalEntry({
      target_type: item.targetType,
      target_id: item.targetId,
      text: clean,
      date: entryDate,
    })
    if (updated) {
      newEntryText.value = ''
      const list = updated.journal_entries ?? []
      const last = list[list.length - 1]
      freshEntryId.value = last?.id ?? ''
      const nextCount = activeItem.value?.entries.length ?? item.entries.length + 1
      triggerCheer(
        wasFirst ? 'journal.say.firstEntryAdded' : 'journal.say.moreEntryAdded',
        { name: item.name, n: nextCount }
      )
    }
  } finally {
    busyMutating.value = false
  }
}

const startEditEntry = (entry: JournalEntry) => {
  deletingEntryId.value = ''
  editingEntryId.value = entry.id
  entryEditDraft.text = entry.text
  entryEditDraft.date = entry.date
}

const saveEditedEntry = async (entryId: string) => {
  const clean = entryEditDraft.text.trim()
  if (!clean || busyMutating.value) return
  busyMutating.value = true
  try {
    const ok = await editJournalEntry(entryId, {
      text: clean,
      date: entryEditDraft.date,
    })
    if (ok) {
      editingEntryId.value = ''
      sayKey('journal.say.entryUpdated')
    }
  } finally {
    busyMutating.value = false
  }
}

const confirmDeleteEntry = async (entryId: string) => {
  if (busyMutating.value) return
  busyMutating.value = true
  try {
    const ok = await removeJournalEntry(entryId)
    if (ok) {
      deletingEntryId.value = ''
      sayKey('journal.say.entryDeleted')
    }
  } finally {
    busyMutating.value = false
  }
}

// ============ 放一件东西进来（Bench 弹窗） ============

const benchOpen = ref(false)
const benchNameEl = ref<HTMLInputElement | null>(null)
const benchNameError = ref(false)
const droppedKey = ref('')
let dropTimer = 0
let benchTriggerEl: HTMLElement | null = null

const benchDraft = reactive({
  name: '',
  category: 'food' as ManualExhibitCategory,
  day: 1,
  date: '',
  place: '',
  firstEntry: '',
  art: 'coffee' as ArtKey,
  manualArt: false,
})

const benchDayCity = computed(() => view.value?.days[benchDraft.day - 1]?.city || view.value?.title || '')

const benchAutoArt = computed(() =>
  pickArtDetail(benchDraft.name, benchDraft.category, `${benchDayCity.value} ${benchDraft.place}`)
)

const benchPreviewHint = computed(() => {
  const lookName = t(`journal.art.${benchDraft.art}`)
  if (benchDraft.manualArt) return t('journal.bench.hintManual', { look: lookName })
  if (!benchDraft.name.trim()) return t('journal.bench.hintEmpty')
  return benchAutoArt.value.matchedByName
    ? t('journal.bench.hintMatched', { look: lookName })
    : t('journal.bench.hintFallback', { look: lookName })
})

const syncBenchAutoArt = () => {
  if (!benchDraft.manualArt) {
    benchDraft.art = benchAutoArt.value.key
  }
}

const onBenchNameOrCatInput = () => {
  if (benchDraft.name.trim()) benchNameError.value = false
  syncBenchAutoArt()
}

const onBenchCatPick = (cat: ManualExhibitCategory) => {
  benchDraft.category = cat
  syncBenchAutoArt()
}

const onBenchDayPick = (dayNum: number) => {
  benchDraft.day = dayNum
  const planned = view.value?.days[dayNum - 1]?.date
  benchDraft.date = planned || localDate(new Date())
  syncBenchAutoArt()
}

const onBenchLookPick = (key: ArtKey) => {
  benchDraft.manualArt = true
  benchDraft.art = key
}

const resetBenchAutoArt = () => {
  benchDraft.manualArt = false
  benchDraft.art = benchAutoArt.value.key
}

const onBenchLooksKeydown = (event: KeyboardEvent) => {
  const delta =
    event.key === 'ArrowRight' || event.key === 'ArrowDown'
      ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
        ? -1
        : 0
  if (!delta) return
  event.preventDefault()
  const list = sortedLooksFor(benchDraft.category)
  const idx = list.findIndex((item) => item.key === benchDraft.art)
  const next = list[(idx + delta + list.length) % list.length]
  if (!next) return
  onBenchLookPick(next.key)
  const container = event.currentTarget as HTMLElement
  void nextTick(() => {
    container.querySelector<HTMLElement>(`[data-art-key="${next.key}"]`)?.focus()
  })
}

const openBench = async (dayNum: number, event?: Event) => {
  closePopover()
  const safeDay = Math.min(Math.max(1, dayNum), Math.max(1, view.value?.days.length ?? 1))
  benchTriggerEl = (event?.currentTarget as HTMLElement | null) ?? (document.activeElement as HTMLElement | null)
  benchDraft.name = ''
  benchDraft.category = filterCat.value === 'local' ? 'local' : 'food'
  benchDraft.day = safeDay
  benchDraft.date = view.value?.days[safeDay - 1]?.date || localDate(new Date())
  benchDraft.place = ''
  benchDraft.firstEntry = ''
  benchDraft.manualArt = false
  benchDraft.art = pickArt('', benchDraft.category, view.value?.days[safeDay - 1]?.city)
  benchNameError.value = false
  benchOpen.value = true
  document.documentElement.style.overflow = 'hidden'
  await nextTick()
  benchNameEl.value?.focus({ preventScroll: true })
}

const closeBench = () => {
  if (!benchOpen.value) return
  benchOpen.value = false
  document.documentElement.style.overflow = ''
  void nextTick(() => {
    benchTriggerEl?.focus?.({ preventScroll: true })
    benchTriggerEl = null
  })
}

const submitBench = async () => {
  const cleanName = benchDraft.name.trim()
  if (!cleanName) {
    benchNameError.value = true
    benchNameEl.value?.focus()
    return
  }
  if (busyMutating.value) return

  const firstText = benchDraft.firstEntry.trim()
  busyMutating.value = true
  try {
    const updated = await addExhibit({
      name: cleanName,
      category: benchDraft.category,
      day: benchDraft.day,
      date: benchDraft.date || undefined,
      place: benchDraft.place.trim(),
      art: benchDraft.art,
      first_entry: firstText || undefined,
      entry_date: benchDraft.date || undefined,
    })
    if (!updated) return

    const createdList = updated.exhibits ?? []
    const created = createdList[createdList.length - 1]
    if (filterDay.value && filterDay.value !== benchDraft.day) filterDay.value = 0
    if (filterCat.value !== 'all' && filterCat.value !== benchDraft.category) filterCat.value = 'all'

    benchOpen.value = false
    document.documentElement.style.overflow = ''
    benchTriggerEl = null

    if (created) {
      const cellKey = `exhibit:${created.id}`
      window.clearTimeout(dropTimer)
      droppedKey.value = cellKey
      dropTimer = window.setTimeout(() => {
        droppedKey.value = ''
      }, 1400)
      await nextTick()
      const el = boxEl.value?.querySelector<HTMLElement>(`[data-cell-key="${cellKey}"]`)
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
      el?.focus({ preventScroll: true })
    }

    triggerCheer(
      firstText ? 'journal.say.exhibitAddedWithNote' : 'journal.say.exhibitAdded',
      { name: cleanName, day: benchDraft.day }
    )
  } finally {
    busyMutating.value = false
  }
}

// ============ 管家资料修改 ============

const profileOpen = ref(false)
const savingProfile = ref(false)

const saveButlerProfile = async (patch: Partial<Omit<ButlerProfile, 'name_seed'>>) => {
  if (savingProfile.value) return
  savingProfile.value = true
  try {
    await updateProfile(patch)
    if (snack.value?.key === 'profileSaved') profileOpen.value = false
  } finally {
    savingProfile.value = false
  }
}

// ============ 全局键盘与点击事件（Esc 随时立刻关，绝不被动画吞掉） ============

const onGlobalKeydown = (event: KeyboardEvent) => {
  if (event.isComposing) return

  if (event.key === 'Escape') {
    if (popover.value) {
      event.preventDefault()
      closePopover(true)
      return
    }
    if (benchOpen.value) {
      event.preventDefault()
      closeBench()
      return
    }
    if (closeupOpen.value) {
      event.preventDefault()
      closeCloseup()
      return
    }
  }

  if (closeupOpen.value && !event.altKey && !event.ctrlKey && !event.metaKey) {
    const target = event.target instanceof Element ? event.target : null
    const isTyping = target ? /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) : false
    if (!isTyping) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        stepWalk(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        stepWalk(1)
      }
    }
  }
}

const onGlobalPointerDown = (event: PointerEvent) => {
  if (!popover.value) return
  const target = event.target
  if (
    target instanceof Element &&
    (popoverEl.value?.contains(target) || popover.value.anchorEl.contains(target))
  ) {
    return
  }
  closePopover()
}

const onViewportShift = () => {
  if (popover.value) positionPopover()
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  document.addEventListener('pointerdown', onGlobalPointerDown)
  window.addEventListener('scroll', onViewportShift, { passive: true })
  window.addEventListener('resize', onViewportShift, { passive: true })
})

watch(
  () => snack.value?.id,
  (id) => {
    window.clearTimeout(snackTimer)
    if (id) {
      snackTimer = window.setTimeout(() => {
        if (snack.value?.id === id) snack.value = null
      }, 4500)
    }
  }
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  document.removeEventListener('pointerdown', onGlobalPointerDown)
  window.removeEventListener('scroll', onViewportShift)
  window.removeEventListener('resize', onViewportShift)
  window.clearTimeout(happyTimer)
  window.clearTimeout(peekTimer)
  window.clearTimeout(dropTimer)
  window.clearTimeout(snackTimer)
  document.documentElement.style.overflow = ''
})

wanted.value = queryPlanId.value
void init(wanted.value || undefined)
</script>

<style scoped>
.jr-page,
.jr-popover,
.jr-modal-root,
.jr-snack-zone {
  --jr-blue: #2f6bd0;
  --jr-blue-d: #1c4ea6;
  --jr-blue-l: #e4eefb;
  --jr-ink: #122033;
  --jr-text: #2a3d52;
  --jr-muted: #55697f;
  --jr-orange: #e86820;
  --jr-orange-d: #c9520e;
  --jr-wood: #e9d4b0;
  --jr-wood-hi: #f8ebd2;
  --jr-wood-lo: #c5a676;
  --jr-wood-ink: #6d5330;
  --jr-board: #ece3d2;
  --jr-hand: 'Kaiti SC', 'STKaiti', 'KaiTi', 'BiauKai', 'Yu Mincho', 'Hiragino Mincho ProN', 'Songti SC', serif;
  --jr-spring: cubic-bezier(0.3, 1.42, 0.45, 1);
}

.jr-page {
  min-height: 100vh;
  color: var(--jr-text);
  font-size: 15px;
  line-height: 1.5;
  background:
    radial-gradient(circle, rgba(5, 88, 176, 0.12) 1px, transparent 1.5px) 0 0 / 22px 22px,
    linear-gradient(180deg, #c5e0f2 0, #d7eaf5 420px, #e8eef3 100%);
}

.jr-defs-svg {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
}

.jr-main {
  max-width: 1240px;
  margin: 0 auto;
  padding: 88px 24px 64px;
}

.jr-main :deep(:is(h1, h2, h3, p)),
.jr-popover :is(h1, h2, h3, p),
.jr-modal-root :is(h1, h2, h3, p) {
  font-family: inherit;
}

.jr-main :deep(p),
.jr-popover p,
.jr-modal-root p {
  font-weight: 400;
}

.jr-strip {
  margin-bottom: 14px;
}

.jr-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* 焦点可见性 */
.jr-page :focus-visible,
.jr-modal-root :focus-visible,
.jr-popover :focus-visible {
  outline: 3px solid var(--jr-blue);
  outline-offset: 2px;
}

.jr-cu-root :focus-visible {
  outline-color: #ffd27a;
}

/* ---------- 整体版面：宽屏左管家右收藏盒，窄屏上下排 ---------- */

.jr-board {
  display: grid;
  grid-template-columns: 332px minmax(0, 1fr);
  gap: 26px;
  align-items: start;
}

.jr-board.is-switching > * {
  opacity: 0.48;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.jr-side {
  position: sticky;
  top: 84px;
  display: grid;
  gap: 16px;
}

/* ---------- 顶部标题与管家气泡 ---------- */

.jr-head {
  display: grid;
  gap: 8px;
}

.jr-title {
  margin: 0;
  color: var(--jr-ink);
  font-size: 30px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.jr-head-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin: 6px 0 0;
  color: var(--jr-muted);
  font-size: 14px;
}

.jr-phase {
  color: var(--jr-blue);
  font-weight: 700;
}

.jr-tally {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin: 0;
  color: var(--jr-muted);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

.jr-tally b {
  color: var(--jr-ink);
  font-size: 38px;
  font-weight: 800;
  line-height: 1;
}

.jr-tally small {
  font-size: 13px;
  color: var(--jr-muted);
}

.jr-say {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  align-items: center;
}

.jr-say-face {
  width: 58px;
  height: 58px;
  padding: 0;
  display: grid;
  place-items: center;
  background: transparent;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  transition: transform 0.2s var(--jr-spring);
}

.jr-say-face:hover {
  transform: scale(1.06);
}

.jr-say-bubble {
  position: relative;
  min-height: 46px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  background: #fff;
  color: var(--jr-text);
  font-size: 14px;
  line-height: 1.5;
  border-radius: 16px;
  box-shadow: 0 5px 18px rgba(22, 78, 128, 0.1);
  animation: jr-pop 0.36s var(--jr-spring);
}

.jr-say-bubble::before {
  content: '';
  position: absolute;
  left: -6px;
  top: 50%;
  width: 13px;
  height: 13px;
  background: #fff;
  border-radius: 3px;
  transform: translateY(-50%) rotate(45deg);
}

.jr-say-bubble span {
  position: relative;
}

@keyframes jr-pop {
  0% {
    transform: scale(0.96);
  }
  60% {
    transform: scale(1.015);
  }
  100% {
    transform: none;
  }
}

/* ---------- 按钮 ---------- */

.jr-acts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.jr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 42px;
  padding: 0 17px;
  border: 0;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.18s var(--jr-spring), background-color 0.18s ease, box-shadow 0.18s ease;
}

.jr-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.jr-btn:disabled {
  opacity: 0.42;
  cursor: default;
}

.jr-btn--sm {
  min-height: 38px;
  padding: 0 14px;
  font-size: 14px;
}

.jr-btn--xs {
  min-height: 32px;
  padding: 0 12px;
  font-size: 13px;
}

.jr-btn--go {
  color: #fff;
  background: linear-gradient(180deg, #f07b2e, #dd5d16);
  box-shadow: 0 6px 16px rgba(232, 104, 32, 0.3);
}

.jr-btn--go:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 9px 20px rgba(232, 104, 32, 0.38);
}

.jr-btn--blue {
  color: #fff;
  background: var(--jr-blue);
  box-shadow: 0 5px 14px rgba(47, 107, 208, 0.26);
}

.jr-btn--blue:hover:not(:disabled) {
  background: var(--jr-blue-d);
}

.jr-btn--line {
  color: var(--jr-blue-d);
  background: #fff;
  box-shadow: inset 0 0 0 2px #9dbbe9;
}

.jr-btn--line:hover:not(:disabled) {
  background: var(--jr-blue-l);
}

.jr-btn--ghost {
  color: var(--jr-muted);
  background: rgba(255, 255, 255, 0.55);
  box-shadow: inset 0 0 0 1.5px #b9cce0;
}

.jr-btn--ghost:hover:not(:disabled) {
  color: var(--jr-blue-d);
  background: rgba(255, 255, 255, 0.9);
}

.jr-btn--ghost-light {
  color: #5b4c39;
  background: rgba(255, 255, 255, 0.68);
  box-shadow: inset 0 0 0 1.5px #cbb996;
}

.jr-btn--ghost-light:hover:not(:disabled) {
  background: #fff;
}

.jr-btn--danger {
  color: #fff;
  background: #c63b2c;
}

.jr-btn--danger:hover:not(:disabled) {
  background: #a52d20;
}

.jr-btn--dark {
  color: #fff;
  background: rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.3);
}

.jr-btn--dark:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.24);
}

/* ---------- 筛选胶囊 ---------- */

.jr-filters {
  display: grid;
  gap: 8px;
}

.jr-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.jr-chips-name {
  margin-right: 2px;
  color: var(--jr-muted);
  font-size: 13px;
  font-weight: 700;
}

.jr-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.62);
  color: var(--jr-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, transform 0.16s var(--jr-spring);
}

.jr-chip:hover {
  background: #fff;
}

.jr-chip[aria-pressed='true'] {
  color: #fff;
  background: var(--jr-blue);
  box-shadow: 0 4px 12px rgba(47, 107, 208, 0.26);
}

.jr-chip small {
  font-size: 13px;
  opacity: 0.84;
}

.jr-chip-now {
  padding: 0 5px;
  border-radius: 5px;
  background: var(--jr-blue-l);
  color: var(--jr-blue);
  font-size: 13px;
  font-weight: 700;
}

.jr-chip[aria-pressed='true'] .jr-chip-now {
  color: #fff;
  background: rgba(255, 255, 255, 0.22);
}

.jr-dot {
  display: inline-block;
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 3px;
  background: #7d8b9a;
}

.jr-dot--spot {
  background: #2f6bd0;
}

.jr-dot--food {
  background: #dc9413;
}

.jr-dot--local {
  background: #d2578f;
}

/* ---------- 最近写的便签 ---------- */

.jr-recent-title {
  margin: 0 0 8px;
  color: var(--jr-muted);
  font-size: 13px;
  font-weight: 700;
}

.jr-recent-list {
  display: grid;
  gap: 8px;
}

.jr-slip {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  padding: 8px 12px 9px 9px;
  border: 0;
  border-radius: 7px;
  background: #fffdf7;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(60, 40, 20, 0.2), 0 6px 14px rgba(22, 78, 128, 0.09);
  transition: transform 0.22s var(--jr-spring), box-shadow 0.22s ease;
}

.jr-slip:nth-child(odd) {
  transform: rotate(-0.6deg);
}

.jr-slip:nth-child(even) {
  transform: rotate(0.5deg);
}

.jr-slip:hover {
  transform: translateY(-2px);
  box-shadow: 0 1px 2px rgba(60, 40, 20, 0.22), 0 10px 20px rgba(22, 78, 128, 0.15);
}

.jr-slip-art {
  width: 44px;
  height: 44px;
  display: block;
  filter: drop-shadow(0 1px 1px rgba(45, 30, 15, 0.38));
}

.jr-slip-body {
  min-width: 0;
}

.jr-slip-body q {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
  quotes: none;
  color: #2b2218;
  font-family: var(--jr-hand);
  font-size: 16px;
  line-height: 1.4;
}

.jr-slip-body small {
  display: block;
  margin-top: 2px;
  color: #7b6a50;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------- 收藏格子木盒 ---------- */

.jr-box {
  --jr-gap: 7px;
  --jr-cell-h: 122px;
  position: relative;
  padding: 15px;
  border-radius: 18px;
  background:
    repeating-linear-gradient(91deg, rgba(140, 100, 50, 0.075) 0 1.5px, transparent 1.5px 8px),
    repeating-linear-gradient(89.3deg, rgba(255, 255, 255, 0.16) 0 1px, transparent 1px 13px),
    linear-gradient(175deg, #f3e2c3 0%, #e7d0a8 55%, #dfc599 100%);
  box-shadow:
    inset 0 2px 0 var(--jr-wood-hi),
    inset 2px 0 0 rgba(255, 246, 226, 0.7),
    inset 0 -3px 0 rgba(150, 112, 62, 0.45),
    inset -2px 0 0 rgba(150, 112, 62, 0.28),
    0 2px 3px rgba(80, 55, 25, 0.24),
    0 22px 44px rgba(18, 72, 128, 0.18);
}

.jr-box-days {
  display: grid;
  gap: 14px;
}

.jr-sec {
  display: grid;
  gap: 7px;
  min-width: 0;
}

.jr-sec-rail {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
  padding: 0 2px;
}

/* 撕口票根标题 */
.jr-stub {
  display: inline-flex;
  align-items: stretch;
  max-width: 100%;
  min-width: 0;
  height: 32px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  filter: drop-shadow(0 1.5px 1.5px rgba(70, 45, 15, 0.32));
  transform: rotate(var(--jr-stub-r, -0.7deg));
  transform-origin: 18% 50%;
  transition: transform 0.22s var(--jr-spring);
}

.jr-stub:hover {
  transform: rotate(0deg) translateY(-1.5px);
}

.jr-stub-day {
  display: flex;
  align-items: center;
  padding: 0 10px;
  background: var(--jr-blue);
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  border-radius: 5px 0 0 5px;
  white-space: nowrap;
  -webkit-mask:
    radial-gradient(circle at 100% 0, transparent 4px, #000 4.5px) top / 100% 51% no-repeat,
    radial-gradient(circle at 100% 100%, transparent 4px, #000 4.5px) bottom / 100% 51% no-repeat;
  mask:
    radial-gradient(circle at 100% 0, transparent 4px, #000 4.5px) top / 100% 51% no-repeat,
    radial-gradient(circle at 100% 100%, transparent 4px, #000 4.5px) bottom / 100% 51% no-repeat;
}

.jr-sec--later .jr-stub-day {
  background: #7c90a8;
}

.jr-stub-info {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 0 10px 0 9px;
  background: #fffaf0;
  color: var(--jr-wood-ink);
  font-size: 13px;
  font-weight: 600;
  border-left: 1.5px dashed rgba(109, 83, 48, 0.45);
  border-radius: 0 5px 5px 0;
  overflow: hidden;
  white-space: nowrap;
  -webkit-mask:
    radial-gradient(circle at 0 0, transparent 4px, #000 4.5px) top / 100% 51% no-repeat,
    radial-gradient(circle at 0 100%, transparent 4px, #000 4.5px) bottom / 100% 51% no-repeat;
  mask:
    radial-gradient(circle at 0 0, transparent 4px, #000 4.5px) top / 100% 51% no-repeat,
    radial-gradient(circle at 0 100%, transparent 4px, #000 4.5px) bottom / 100% 51% no-repeat;
}

.jr-stub-info i {
  font-style: normal;
  color: #8a7350;
}

.jr-stub-now {
  padding: 0 5px;
  border-radius: 4px;
  background: var(--jr-orange);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.jr-stub[aria-pressed='true'] {
  transform: rotate(0deg);
  filter: drop-shadow(0 3px 5px rgba(47, 107, 208, 0.42));
}

.jr-stub[aria-pressed='true'] .jr-stub-info {
  background: #fff;
  color: var(--jr-ink);
}

.jr-rail-stamps {
  display: flex;
  align-items: center;
  flex: none;
}

.jr-rail-stamp {
  display: inline-block;
  margin-left: -6px;
  line-height: 0;
  mix-blend-mode: multiply;
}

.jr-rail-void {
  margin-left: 5px;
  padding: 0 4px;
  border: 2px solid #7d8b9a;
  border-radius: 4px;
  background: rgba(125, 139, 154, 0.08);
  color: #6d7a89;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.3;
  white-space: nowrap;
  transform: rotate(-8deg);
}

/* 格子网格：自然折行收尾，dense 自动补齐小格 */
.jr-sec-cells {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  grid-auto-rows: var(--jr-cell-h);
  grid-auto-flow: dense;
  gap: var(--jr-gap);
}

.jr-cell {
  --jr-at: translateX(-50%);
  position: relative;
  display: block;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: var(--jr-board);
  color: var(--jr-ink);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  transition: opacity 0.25s ease, filter 0.25s ease;
}

.jr-cell::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  pointer-events: none;
  box-shadow:
    inset 0 7px 8px -3px rgba(70, 45, 15, 0.48),
    inset 6px 0 7px -4px rgba(70, 45, 15, 0.25),
    inset 0 -2px 2px -1px rgba(255, 250, 235, 0.8),
    inset -2px 0 2px -1px rgba(255, 250, 235, 0.55),
    0 0 0 1px rgba(140, 104, 56, 0.22);
}

.jr-cell :deep(.jr-art) {
  display: block;
  width: 100%;
  height: 100%;
}

.jr-cell--s22 {
  grid-column: span 2;
  grid-row: span 2;
}

.jr-cell--s21 {
  --jr-at: translateY(-50%);
  grid-column: span 2;
  grid-row: span 1;
}

.jr-cell--in {
  background-color: var(--jr-paper-c);
  background-image: var(--jr-paper-i);
  background-size: var(--jr-paper-s);
}

.jr-cell-art {
  position: absolute;
  z-index: 2;
  top: 6%;
  left: 50%;
  width: 58%;
  aspect-ratio: 1;
  transform: translateX(-50%);
  filter: drop-shadow(0 1.5px 1px rgba(45, 30, 15, 0.42)) drop-shadow(0 5px 6px rgba(45, 30, 15, 0.2));
  transition: transform 0.28s var(--jr-spring), filter 0.28s ease;
}

.jr-cell--in:hover .jr-cell-art,
.jr-cell--in:focus-visible .jr-cell-art {
  transform: translateX(-50%) translateY(-5%) scale(1.06) rotate(-2deg);
  filter: drop-shadow(0 2px 1px rgba(45, 30, 15, 0.3)) drop-shadow(0 11px 10px rgba(45, 30, 15, 0.24));
}

.jr-cell-label {
  position: absolute;
  z-index: 3;
  right: 4px;
  bottom: 5px;
  left: 4px;
  width: fit-content;
  max-width: calc(100% - 8px);
  margin: 0 auto;
  padding: 1px 6px 2px;
  border-radius: 3px;
  background: #fffdf7;
  box-shadow: 0 1px 1.5px rgba(60, 40, 20, 0.28), inset 0 0 0 1px rgba(120, 90, 50, 0.14);
  font-size: 13px;
  line-height: 1.25;
  text-align: center;
}

.jr-cell-label b {
  display: block;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.jr-cell-blank {
  display: block;
  margin-top: 1px;
  border-top: 1px dashed #c9b999;
  color: #8a7a62;
  font-family: var(--jr-hand);
  font-size: 13px;
}

/* 2×2 大格（写了字的打卡点） */
.jr-cell--s22 .jr-cell-art {
  top: 4%;
  width: 60%;
}

.jr-cell-card {
  position: absolute;
  z-index: 3;
  min-width: 0;
  padding: 6px 9px 7px;
  border-radius: 5px;
  background: #fffdf7;
  box-shadow: 0 1px 2px rgba(60, 40, 20, 0.3), inset 0 0 0 1px rgba(120, 90, 50, 0.14);
}

.jr-cell--s22 .jr-cell-card {
  right: 8px;
  bottom: 8px;
  left: 8px;
  transform: rotate(-0.5deg);
}

/* 2×1 宽格（写了字的美食 / 当地特色） */
.jr-cell--s21 .jr-cell-art {
  top: 50%;
  left: 6px;
  width: 70px;
  transform: translateY(-50%);
}

.jr-cell--s21:hover .jr-cell-art,
.jr-cell--s21:focus-visible .jr-cell-art {
  transform: translateY(-54%) scale(1.06) rotate(-2deg);
}

.jr-cell--s21 .jr-cell-card {
  top: 50%;
  right: 7px;
  left: 82px;
  transform: translateY(-50%) rotate(0.5deg);
}

.jr-card-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.jr-card-row b {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 14px;
  font-weight: 800;
}

.jr-card-row b span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.jr-card-row time {
  flex: none;
  color: #7b6a50;
  font-size: 13px;
  white-space: nowrap;
}

.jr-cell-card q {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  margin-top: 2px;
  overflow: hidden;
  quotes: none;
  color: #3b3024;
  font-family: var(--jr-hand);
  font-size: 15px;
  line-height: 1.35;
}

.jr-cell--s22 .jr-cell-card q {
  -webkit-line-clamp: 2;
}

/* 拿在手上走近看时，格子里留阴影印记 */
.jr-cell--away .jr-cell-art {
  opacity: 0.14;
}

/* 待去 / 没去成木盒凹槽 */
.jr-cell--hollow {
  background-color: var(--jr-board);
  background-image: var(--jr-fiber);
}

.jr-cell-hollow {
  position: absolute;
  z-index: 2;
  top: 7%;
  left: 50%;
  width: 56%;
  aspect-ratio: 1;
  transform: translateX(-50%);
}

.jr-pit {
  display: block;
  width: 100%;
  height: 100%;
  transition: transform 0.2s ease;
}

.jr-ghost {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
}

.jr-cell--hollow:hover .jr-pit {
  transform: scale(1.04);
}

.jr-cell--hollow.is-peeking .jr-ghost {
  animation: jr-peek 1.45s ease-out;
}

.jr-cell--hollow.is-peeking .jr-pit {
  animation: jr-press 0.38s ease-out;
}

@keyframes jr-peek {
  0% {
    opacity: 0;
    transform: translateY(-8%) scale(1.06);
  }
  24% {
    opacity: 0.62;
    transform: none;
  }
  60% {
    opacity: 0.48;
  }
  100% {
    opacity: 0;
  }
}

@keyframes jr-press {
  0%,
  100% {
    transform: scale(1);
  }
  40% {
    transform: scale(0.93);
  }
}

.jr-cell--hollow .jr-cell-label {
  background: none;
  box-shadow: none;
  color: #695d49;
  font-weight: 600;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.88);
}

.jr-cell-flag {
  position: absolute;
  z-index: 3;
  top: 5px;
  left: 5px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--jr-blue);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.4;
  box-shadow: 0 1px 2px rgba(20, 50, 110, 0.38);
}

.jr-cell-void {
  position: absolute;
  z-index: 3;
  top: 36%;
  left: 50%;
  padding: 0 6px;
  border: 2px solid #7d8b9a;
  border-radius: 5px;
  background: rgba(236, 227, 210, 0.86);
  color: #626e7b;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.35;
  white-space: nowrap;
  transform: translate(-50%, -50%) rotate(-12deg);
}

/* 每天末尾的 ＋ 放一件 */
.jr-cell--spare {
  display: grid;
  place-items: center;
  background-color: var(--jr-board);
  background-image: var(--jr-fiber);
  color: #6b5d47;
}

.jr-plus {
  position: relative;
  z-index: 2;
  display: grid;
  justify-items: center;
  gap: 3px;
  padding: 7px 9px;
  border: 1.5px dashed #b3a184;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
  transition: transform 0.22s var(--jr-spring), background-color 0.18s ease, color 0.18s ease;
}

.jr-cell--spare:hover .jr-plus {
  background: #fffdf7;
  border-color: var(--jr-orange);
  color: var(--jr-orange-d);
  transform: scale(1.05);
}

/* 类别筛选时的半透明硫酸纸遮罩 */
.jr-cell--dim {
  pointer-events: none;
}

.jr-cell--dim::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 4;
  border-radius: inherit;
  background: rgba(244, 240, 232, 0.78);
  backdrop-filter: blur(1.5px) saturate(0.5);
}

/* 新增展品入盒动画 */
.jr-cell--drop .jr-cell-art {
  animation: jr-drop 0.72s cubic-bezier(0.3, 0, 0.4, 1) both;
}

@keyframes jr-drop {
  0% {
    opacity: 0;
    transform: var(--jr-at) translateY(-80%) scale(1.4) rotate(-8deg);
  }
  20% {
    opacity: 1;
  }
  60% {
    transform: var(--jr-at) translateY(3%) scale(0.95);
  }
  100% {
    transform: var(--jr-at);
  }
}

.jr-box-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 16px;
  padding: 12px 4px 0;
  color: var(--jr-wood-ink);
  font-size: 13px;
}

.jr-box-foot span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.jr-key-big {
  width: 15px;
  height: 15px;
  border-radius: 3px;
  background: #fffdf7;
  box-shadow: 0 1px 1.5px rgba(60, 40, 20, 0.4);
}

.jr-key-pit {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #dbd0bb;
  box-shadow: inset 0 2px 2px rgba(80, 55, 25, 0.5), 0 1px 0 #fff;
}

/* ---------- 空凹槽原位 Popover ---------- */

.jr-popover {
  position: fixed;
  z-index: 1080;
  width: min(296px, calc(100vw - 24px));
  padding: 12px 13px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px;
  background: #fff;
  color: var(--jr-text);
  font-size: 14px;
  line-height: 1.45;
  border-radius: 16px;
  box-shadow: 0 14px 34px rgba(16, 48, 92, 0.28), 0 0 0 1px rgba(47, 107, 208, 0.12);
  animation: jr-tipin 0.24s var(--jr-spring);
}

.jr-popover::after {
  content: '';
  position: absolute;
  bottom: -6px;
  left: var(--jr-pop-ax, 50%);
  width: 13px;
  height: 13px;
  background: #fff;
  border-radius: 2px;
  transform: translateX(-50%) rotate(45deg);
}

.jr-popover.is-below::after {
  top: -6px;
  bottom: auto;
}

@keyframes jr-tipin {
  from {
    opacity: 0;
    transform: translateY(5px) scale(0.96);
  }
}

.jr-pop-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.jr-pop-top small {
  color: var(--jr-muted);
  font-size: 13px;
  font-weight: 600;
}

.jr-pop-close {
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #eef4fa;
  color: var(--jr-muted);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.jr-pop-title {
  display: block;
  margin-top: 1px;
  color: var(--jr-ink);
  font-size: 15px;
  font-weight: 800;
}

.jr-pop-desc {
  margin: 4px 0 8px;
  color: var(--jr-text);
  font-size: 13px;
}

.jr-pop-cta {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: var(--jr-blue);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.jr-pop-cta:hover {
  background: var(--jr-blue-d);
}

/* ---------- 固定视口遮罩层（走近看 & 放一件） ---------- */

.jr-modal-root {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  padding: 16px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.jr-backdrop {
  position: fixed;
  inset: 0;
  background: radial-gradient(ellipse 75% 75% at 45% 45%, rgba(16, 30, 52, 0.84), rgba(9, 17, 30, 0.94));
  backdrop-filter: blur(4px);
}

/* ---------- 走近看（同屏左物右说明牌） ---------- */

.jr-cu-shell {
  position: relative;
  z-index: 1;
  width: min(940px, 100%);
  margin: auto;
  display: grid;
  gap: 14px;
  color: #eef4fb;
}

.jr-cu-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.jr-cu-where {
  color: #dbe6f3;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.jr-cu-where b {
  color: #ffd984;
}

.jr-cu-grid {
  display: grid;
  grid-template-columns: minmax(270px, 0.88fr) minmax(320px, 1.12fr);
  gap: 20px;
  align-items: start;
}

/* 左侧聚光灯实物展匣 */
.jr-cu-stage {
  position: sticky;
  top: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.jr-cu-frame {
  width: 100%;
  max-width: 380px;
  aspect-ratio: 1 / 1.04;
  padding: 12px;
  border-radius: 16px;
  background:
    repeating-linear-gradient(91deg, rgba(140, 100, 50, 0.08) 0 1.5px, transparent 1.5px 8px),
    linear-gradient(170deg, #f6e7ca, #dcc296);
  box-shadow:
    inset 0 1.5px 0 #fff6e0,
    0 4px 10px rgba(0, 0, 0, 0.36),
    0 28px 50px rgba(0, 0, 0, 0.45);
}

.jr-cu-paper {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 7px;
  overflow: hidden;
  background-color: var(--jr-paper-c);
  background-image: var(--jr-paper-i);
  background-size: var(--jr-paper-s2);
  box-shadow:
    inset 0 6px 9px -2px rgba(60, 38, 10, 0.48),
    inset 6px 0 8px -4px rgba(60, 38, 10, 0.26),
    inset 0 -2px 3px -1px rgba(255, 250, 235, 0.7);
}

.jr-cu-spotlight {
  position: absolute;
  inset: -12% -20% 10%;
  pointer-events: none;
  background: conic-gradient(
    from 160deg at 50% 0,
    transparent 0deg,
    rgba(255, 242, 200, 0.14) 10deg,
    rgba(255, 245, 212, 0.38) 20deg,
    rgba(255, 242, 200, 0.14) 30deg,
    transparent 40deg
  );
}

.jr-cu-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 64% 52% at 50% 44%, rgba(255, 255, 255, 0.74), rgba(255, 255, 255, 0.16) 62%, transparent 80%),
    radial-gradient(ellipse 120% 95% at 50% 45%, transparent 55%, rgba(60, 40, 15, 0.24));
}

.jr-cu-shadow {
  position: absolute;
  left: 50%;
  bottom: 13%;
  width: 58%;
  height: 8%;
  border-radius: 50%;
  transform: translateX(-50%);
  background: radial-gradient(closest-side, rgba(55, 35, 10, 0.4), transparent);
}

.jr-cu-art {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 74%;
  aspect-ratio: 1;
  transform: translate(-50%, -53%);
  filter: drop-shadow(0 3px 2px rgba(45, 30, 15, 0.38)) drop-shadow(0 16px 12px rgba(45, 30, 15, 0.24));
  animation: jr-settle 0.42s var(--jr-spring);
}

.jr-cu-art :deep(.jr-art) {
  display: block;
  width: 100%;
  height: 100%;
}

@keyframes jr-settle {
  from {
    opacity: 0.4;
    transform: translate(-50%, -56%) scale(0.92);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -53%);
  }
}

.jr-cu-glass {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    118deg,
    transparent 0 16%,
    rgba(255, 255, 255, 0.22) 17% 21%,
    transparent 22% 26%,
    rgba(255, 255, 255, 0.1) 27% 29%,
    transparent 30%
  );
}

.jr-stage-arrow {
  position: absolute;
  top: 50%;
  z-index: 3;
  width: 40px;
  height: 40px;
  padding: 0 0 2px;
  display: grid;
  place-items: center;
  border: 1.5px solid rgba(255, 246, 224, 0.45);
  border-radius: 50%;
  background: rgba(15, 28, 46, 0.65);
  color: #fff;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  transform: translateY(-50%);
}

.jr-stage-arrow:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.22);
}

.jr-stage-arrow:disabled {
  opacity: 0.28;
  cursor: default;
}

.jr-stage-arrow.is-prev {
  left: -10px;
}

.jr-stage-arrow.is-next {
  right: -10px;
}

/* 右侧方格手账纸说明牌 */
.jr-plaque {
  position: relative;
  min-width: 0;
  padding: 20px 22px 18px;
  border-radius: 14px;
  color: #1c2a3a;
  background:
    linear-gradient(rgba(190, 160, 110, 0.16) 1px, transparent 1px) 0 -1px / 22px 22px,
    linear-gradient(90deg, rgba(190, 160, 110, 0.16) 1px, transparent 1px) -1px 0 / 22px 22px,
    #fbf3df;
  box-shadow:
    inset 0 0 0 1px rgba(150, 112, 62, 0.28),
    0 24px 48px rgba(0, 0, 0, 0.42);
}

.jr-plaque-stamp {
  position: absolute;
  top: 14px;
  right: 16px;
  z-index: 2;
  pointer-events: none;
}

.jr-plaque-stamp :deep(svg) {
  display: block;
  mix-blend-mode: multiply;
}

.jr-seal {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  padding: 2px;
  border: 3px solid #c4402f;
  border-radius: 7px;
  color: #c4402f;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.1;
  text-align: center;
  opacity: 0.86;
  transform: rotate(6deg);
}

.jr-plaque-head {
  padding-bottom: 12px;
  border-bottom: 1.5px dashed rgba(150, 112, 62, 0.45);
}

.jr-plaque-cat {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding-right: 84px;
  color: #6b5d47;
  font-size: 13px;
}

.jr-plaque-cat strong {
  color: #2b2218;
}

.jr-plaque-title {
  margin: 4px 0 10px;
  padding-right: 84px;
  color: #162231;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.jr-plaque-meta {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 4px 12px;
  margin: 0;
  font-size: 14px;
}

.jr-plaque-meta dt {
  color: #7e6c52;
  font-size: 13px;
}

.jr-plaque-meta dd {
  margin: 0;
  color: #2b2218;
  font-weight: 600;
}

.jr-plaque-time {
  margin-left: 6px;
  color: #5b4c39;
}

.jr-plaque-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin-top: 10px;
}

.jr-tool-link {
  padding: 2px 0;
  border: 0;
  background: none;
  color: var(--jr-blue-d);
  font-size: 13px;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.jr-tool-link.is-danger {
  color: #b93627;
}

.jr-confirm-box {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1.5px solid #e0a69e;
  border-radius: 10px;
  background: #fff5f3;
}

.jr-confirm-box p {
  margin: 0 0 8px;
  color: #7a261c;
  font-size: 13px;
}

.jr-confirm-acts {
  display: flex;
  gap: 8px;
}

/* 内联编辑展品信息 */
.jr-inline-form {
  display: grid;
  gap: 9px;
  margin-top: 10px;
  padding: 11px 12px;
  border: 1.5px dashed #cdb990;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.66);
}

.jr-inline-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: start;
}

.jr-inline-acts {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* 换样子网格 */
.jr-swap-box {
  margin-top: 10px;
  padding: 10px;
  border: 1.5px dashed #cdb990;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.62);
}

.jr-swap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  color: #6b5d47;
  font-size: 13px;
}

.jr-looks-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(52px, 1fr));
  gap: 6px;
  max-height: 196px;
  padding: 2px;
  overflow-y: auto;
}

.jr-looks-grid--bench {
  max-height: 186px;
}

.jr-look-btn {
  position: relative;
  aspect-ratio: 1;
  padding: 5px;
  border: 0;
  border-radius: 10px;
  background: #fffdf7;
  box-shadow: inset 0 0 0 1.5px rgba(150, 112, 62, 0.28);
  cursor: pointer;
  transition: transform 0.16s var(--jr-spring);
}

.jr-look-btn :deep(.jr-art) {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 1px 0.8px rgba(45, 30, 15, 0.36));
}

.jr-look-btn:hover {
  transform: translateY(-2px);
}

.jr-look-btn[aria-pressed='true'],
.jr-look-btn[aria-checked='true'] {
  background: var(--jr-blue-l);
  box-shadow: inset 0 0 0 2.5px var(--jr-blue);
}

.jr-look-auto {
  position: absolute;
  right: 2px;
  bottom: 2px;
  padding: 0 3px;
  border-radius: 4px;
  background: rgba(47, 125, 79, 0.92);
  color: #fff;
  font-style: normal;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.15;
}

/* 打卡页随手记提示条 */
.jr-checkin-note {
  margin-top: 12px;
  padding: 8px 12px;
  border-left: 3px solid var(--jr-blue);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.65);
}

.jr-checkin-tag {
  display: block;
  color: var(--jr-blue-d);
  font-size: 13px;
  font-weight: 700;
}

.jr-checkin-note p {
  margin: 2px 0 0;
  color: #2b2218;
  font-family: var(--jr-hand);
  font-size: 17px;
  line-height: 1.45;
}

/* 日记列表与编辑 */
.jr-entries-sec {
  display: grid;
  gap: 10px;
  margin-top: 14px;
}

.jr-entries-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: 0;
  color: #5b4c39;
  font-size: 14px;
  font-weight: 800;
}

.jr-entries-head small {
  color: #8a7350;
  font-size: 13px;
  font-weight: 600;
}

.jr-entries-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

.jr-entry-item {
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.68);
  box-shadow: inset 0 0 0 1px rgba(150, 112, 62, 0.2);
}

.jr-entry-item.is-fresh {
  animation: jr-fresh 0.55s var(--jr-spring);
}

@keyframes jr-fresh {
  from {
    opacity: 0.3;
    transform: translateY(-6px);
  }
}

.jr-entry-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.jr-entry-meta time {
  color: #7d694c;
  font-size: 13px;
  font-weight: 600;
}

.jr-edited-tag {
  margin-left: 6px;
  color: #9b8667;
  font-style: normal;
  font-weight: 500;
}

.jr-entry-actions {
  display: flex;
  gap: 10px;
}

.jr-mini-act {
  padding: 0;
  border: 0;
  background: none;
  color: var(--jr-blue-d);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.jr-mini-act:hover {
  text-decoration: underline;
}

.jr-mini-act.is-danger {
  color: #b93627;
}

.jr-entry-text {
  margin: 4px 0 0;
  color: #2b2218;
  font-family: var(--jr-hand);
  font-size: 18px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.jr-entry-del-confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed rgba(150, 112, 62, 0.32);
  color: #7a261c;
  font-size: 13px;
}

.jr-entry-edit {
  display: grid;
  gap: 7px;
}

.jr-entry-edit-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.jr-entry-btns {
  display: flex;
  gap: 6px;
}

.jr-entries-empty {
  margin: 0;
  padding: 8px 0 2px;
  color: #8a7a62;
  font-family: var(--jr-hand);
  font-size: 17px;
}

/* 写新日记表单 */
.jr-compose {
  display: grid;
  gap: 7px;
  padding-top: 8px;
  border-top: 1px dashed rgba(150, 112, 62, 0.35);
}

.jr-compose-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.jr-compose-top label {
  margin: 0;
  color: #6b5d47;
  font-size: 13px;
  font-weight: 700;
}

.jr-compose-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.jr-char-count {
  color: #8a7a62;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

/* 走近看底部：按天分组进度点 */
.jr-cu-foot {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
}

.jr-day-dots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px 14px;
  overflow-x: auto;
  padding: 4px 6px;
  scrollbar-width: thin;
}

.jr-dot-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.jr-dot-day {
  margin-right: 4px;
  color: rgba(233, 240, 248, 0.75);
  font-size: 13px;
  white-space: nowrap;
}

.jr-step-dot {
  width: 24px;
  height: 24px;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: none;
  cursor: pointer;
}

.jr-step-dot i {
  width: 9px;
  height: 9px;
  border: 1.5px solid rgba(233, 240, 248, 0.65);
  border-radius: 50%;
  background: transparent;
  transition: transform 0.2s var(--jr-spring), background-color 0.18s ease;
}

.jr-step-dot.has-text i {
  background: rgba(233, 240, 248, 0.65);
}

.jr-step-dot:hover i {
  border-color: #fff;
  background: #fff;
}

.jr-step-dot[aria-current='true'] i {
  border-color: #ffd573;
  background: #ffd573;
  transform: scale(1.45);
  box-shadow: 0 0 0 3px rgba(255, 213, 115, 0.25);
}

/* ---------- 放一件东西进来（Bench 弹窗） ---------- */

.jr-bench-card {
  position: relative;
  z-index: 1;
  width: min(700px, 100%);
  margin: auto;
  padding: 20px 22px;
  border-radius: 22px;
  background: #fff;
  color: var(--jr-text);
  box-shadow: 0 30px 60px rgba(0, 0, 0, 0.42);
  animation: jr-tipin 0.28s var(--jr-spring);
}

.jr-bench-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.jr-bench-head h2 {
  margin: 0;
  color: var(--jr-ink);
  font-size: 22px;
  font-weight: 800;
  line-height: 1.25;
}

.jr-bench-head p {
  margin: 4px 0 0;
  color: var(--jr-muted);
  font-size: 13px;
}

.jr-bench-x {
  flex: none;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 50%;
  background: #eef3f9;
  color: var(--jr-muted);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.jr-bench-x:hover {
  background: #dfe9f5;
}

.jr-bench-grid {
  display: grid;
  grid-template-columns: 184px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.jr-preview {
  display: grid;
  justify-items: center;
  gap: 8px;
}

.jr-preview-cell {
  position: relative;
  width: calc(100% - 18px);
  aspect-ratio: 1;
  margin: 9px;
  border-radius: 8px;
  background-color: var(--jr-paper-c);
  background-image: var(--jr-paper-i);
  background-size: var(--jr-paper-s);
  box-shadow:
    inset 0 5px 7px -2px rgba(70, 45, 15, 0.45),
    inset 5px 0 7px -3px rgba(70, 45, 15, 0.24),
    0 0 0 7px var(--jr-wood),
    0 0 0 8px var(--jr-wood-lo),
    0 10px 18px rgba(18, 72, 128, 0.18);
}

.jr-preview-art {
  position: absolute;
  top: 7%;
  left: 50%;
  width: 64%;
  aspect-ratio: 1;
  transform: translateX(-50%);
  filter: drop-shadow(0 2px 1px rgba(45, 30, 15, 0.4)) drop-shadow(0 6px 6px rgba(45, 30, 15, 0.2));
  animation: jr-swapin 0.34s var(--jr-spring);
}

.jr-preview-art :deep(.jr-art) {
  display: block;
  width: 100%;
  height: 100%;
}

@keyframes jr-swapin {
  from {
    opacity: 0.35;
    transform: translateX(-50%) scale(0.76) rotate(-7deg);
  }
}

.jr-preview-hint {
  color: var(--jr-muted);
  font-size: 13px;
  text-align: center;
}

.jr-fields {
  display: grid;
  gap: 11px;
  min-width: 0;
}

.jr-field {
  display: grid;
  gap: 4px;
  min-width: 0;
  margin: 0;
}

.jr-field > span {
  color: #55697f;
  font-size: 13px;
  font-weight: 700;
}

.jr-plaque .jr-field > span {
  color: #6b5d47;
}

.jr-field-date {
  min-width: 138px;
}

.jr-input,
.jr-textarea {
  width: 100%;
  padding: 7px 10px;
  border: 1.5px solid #c5d5e6;
  border-radius: 10px;
  background: #f8fbfe;
  color: var(--jr-ink);
  font-size: 14px;
  line-height: 1.45;
}

.jr-input {
  min-height: 38px;
}

.jr-date-sm {
  width: auto;
  min-height: 34px;
  padding: 4px 8px;
  font-size: 13px;
}

.jr-plaque .jr-input,
.jr-plaque .jr-textarea {
  border-color: #cdb990;
  background: rgba(255, 255, 255, 0.8);
  color: #2b2218;
}

.jr-textarea {
  resize: vertical;
  font-family: var(--jr-hand);
  font-size: 17px;
}

.jr-field-err {
  color: #c0341d;
  font-size: 13px;
  font-weight: 600;
}

.jr-seg {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.jr-seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 34px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: #eef3f9;
  color: var(--jr-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.jr-seg-btn small {
  font-size: 13px;
  opacity: 0.8;
}

.jr-seg-btn.is-active {
  background: var(--jr-blue);
  color: #fff;
}

.jr-bench-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}

/* ---------- 空行程 / 报错 / 骨架 / 提示条 ---------- */

.jr-notice {
  max-width: 460px;
  margin: 36px auto 0;
  padding: 36px 28px 32px;
  border-radius: 22px;
  background: #fff;
  text-align: center;
  box-shadow: 0 12px 36px rgba(18, 82, 138, 0.12);
}

.jr-notice-slots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  margin-bottom: 18px;
}

.jr-notice-slots > span:first-child,
.jr-notice-slots > span:last-child {
  width: 56px;
  height: 56px;
  border: 2px dashed #c8b28d;
  border-radius: 12px;
  background: #f6efe2;
}

.jr-notice-title {
  margin: 0;
  color: var(--jr-ink);
  font-size: 23px;
  font-weight: 800;
  line-height: 1.35;
}

.jr-notice-text {
  margin: 10px 0 0;
  color: var(--jr-muted);
  font-size: 15px;
  line-height: 1.65;
}

.jr-notice-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 22px;
}

.jr-sk {
  display: block;
  border-radius: 10px;
  background: #d5e4f0;
  animation: jr-breathe 1.3s ease-in-out infinite alternate;
}

.jr-sk-strip {
  display: flex;
  gap: 48px;
  padding: 16px 24px 36px;
}

.jr-sk-face {
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: #b9d4e8;
}

.jr-sk-title {
  width: 200px;
  height: 30px;
}

.jr-sk-line {
  width: 140px;
  height: 16px;
}

.jr-sk-bubble {
  width: 100%;
  height: 58px;
  border-radius: 16px;
}

.jr-sk-box {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 18px;
  border-radius: 18px;
  background: rgba(235, 217, 186, 0.6);
}

.jr-sk-cell {
  height: 112px;
  background: rgba(255, 250, 240, 0.65);
}

@keyframes jr-breathe {
  from {
    opacity: 1;
  }
  to {
    opacity: 0.48;
  }
}

.jr-snack-zone {
  position: fixed;
  right: 16px;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  left: 16px;
  z-index: 1200;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.jr-snack {
  max-width: 480px;
  padding: 10px 18px;
  border-radius: 14px;
  background: #17324d;
  color: #fff;
  font-size: 14px;
  box-shadow: 0 12px 30px rgba(10, 32, 58, 0.28);
  pointer-events: auto;
}

/* ---------- 响应式适配（1060px / 860px / 760px / 390px） ---------- */

@media (max-width: 1059.98px) {
  .jr-board {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }

  .jr-side {
    position: static;
    gap: 13px;
  }

  .jr-head {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
  }

  .jr-tally {
    flex-direction: column;
    align-items: flex-end;
    gap: 1px;
    text-align: right;
  }

  .jr-recent {
    display: none;
  }
}

@media (max-width: 860px) {
  .jr-main {
    padding: 124px 16px 56px;
  }

  .jr-strip {
    margin: 0 -16px 8px;
    padding-right: 12px;
    padding-left: 12px;
  }
}

@media (max-width: 759.98px) {
  .jr-sec-cells {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .jr-cu-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }

  .jr-cu-stage {
    position: static;
  }

  .jr-cu-frame {
    max-width: 250px;
    aspect-ratio: 1;
  }

  .jr-stage-arrow.is-prev {
    left: 4px;
  }

  .jr-stage-arrow.is-next {
    right: 4px;
  }

  .jr-bench-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .jr-preview {
    grid-template-columns: 112px minmax(0, 1fr);
    align-items: center;
    justify-items: start;
  }

  .jr-preview-hint {
    text-align: left;
  }

  .jr-inline-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 479.98px) {
  .jr-main {
    padding: 116px 10px 48px;
  }

  .jr-title {
    font-size: 24px;
  }

  .jr-tally b {
    font-size: 30px;
  }

  .jr-chips {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    margin: 0 -10px;
    padding: 2px 10px;
  }

  .jr-chips::-webkit-scrollbar {
    display: none;
  }

  .jr-chip,
  .jr-chips-name {
    flex: none;
  }

  .jr-box {
    --jr-gap: 6px;
    --jr-cell-h: 112px;
    padding: 10px;
    border-radius: 14px;
  }

  /* 390px 手机端每行 3 列，单格约 110px 宽，地名和 2×1 卡片都不挤不截断 */
  .jr-sec-cells {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .jr-stub-tally {
    display: none;
  }

  .jr-cell--s21 .jr-cell-art {
    left: 6px;
    width: 68px;
  }

  .jr-cell--s21 .jr-cell-card {
    right: 6px;
    left: 78px;
    padding: 5px 7px;
  }

  .jr-modal-root {
    padding: 10px;
  }

  .jr-plaque {
    padding: 16px 14px 14px;
  }

  .jr-plaque-title {
    font-size: 21px;
  }

  .jr-cu-foot {
    grid-template-columns: 1fr 1fr;
  }

  .jr-day-dots {
    order: -1;
    grid-column: 1 / -1;
    justify-content: flex-start;
  }

  .jr-bench-card {
    padding: 16px 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .jr-page *,
  .jr-page *::before,
  .jr-page *::after,
  .jr-modal-root *,
  .jr-popover {
    animation-duration: 0.01ms !important;
    animation-delay: 0s !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
