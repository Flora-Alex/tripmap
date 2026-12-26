# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

本仓库为 **TripStar（旅途星辰）** —— 基于 HelloAgents 框架的多智能体 AI 文旅规划平台，Vue 3 + FastAPI 前后端分离。

> ⚠️ **README.md 有多处内容已过期**，与代码实际行为不一致。以本文件「README 过期之处」一节为准。

## 常用命令

### 后端（Python 3.10+）

```bash
cd backend
npm install                                   # 必需：小红书签名引擎依赖 Node.js 运行时（PyExecJS 调用本地 JS）
uv venv .venv && source .venv/bin/activate    # Windows: .venv\Scripts\activate
uv pip install -r requirements.txt
cp .env.example .env                          # 填 LLM_API_KEY / VITE_AMAP_WEB_KEY / XHS_COOKIE
uvicorn app.api.main:app --reload --port 8000  # 交互文档 http://localhost:8000/docs
```

`backend/npm install` 不可省略：`app/services/xhs_sign/sign_util.py` 在**模块导入时**就会通过 `execjs.compile()` 编译 `xhs_xs_xsc_56.js` / `xhs_xray.js`，缺少 Node.js 或 `crypto-js`、`jsdom` 依赖会导致整个后端启动失败。

### 前端（Node 18+）

```bash
cd frontend
npm install
cp .env.example .env         # 填 VITE_AMAP_WEB_JS_KEY / VITE_AMAP_SECURITY_JS_CODE
npm run dev                  # 端口 5173，/api 自动代理到 localhost:8000
npm run build                # vue-tsc 严格类型检查 + vite build
npm run preview
```

`npm run build` 是本仓库**唯一的自动化质量门禁**（`vue-tsc && vite build`）。提交前必须跑通，未使用变量、类型不匹配、严格模式错误都会导致失败。注意 `Dockerfile:25` 用 `npx vite build` **跳过了 vue-tsc**，所以 Docker 构建成功并不代表类型检查通过。

### Docker

```bash
cp .env.example .env         # 根目录 .env，容器不读取 backend/.env
docker compose up --build    # 暴露 7860 端口（前后端同源）
```

### 测试

**仓库当前没有任何测试框架、测试文件或 CI 配置**（无 pytest、无 vitest、无 `.github/workflows`）。验证只能手动进行，最低要求：

1. `cd frontend && npm run build` 通过；
2. 启动后端，在 `/docs` 验证受影响接口；
3. 改动规划链路时，实际提交一次规划任务，确认 WebSocket 进度推送与最终结果；
4. 改动 UI 时检查首页、结果页，并覆盖中/英/日三种语言。

新增测试请按 AGENTS.md 约定：后端 `backend/tests/test_<feature>.py`（pytest），前端 `*.spec.ts`。LLM、地图、小红书等外部服务**必须 mock**，避免依赖网络、真实密钥或产生费用。

## 架构总览

### 一次旅行规划请求的完整生命周期

这是理解本项目最关键的链路，跨越 6 个以上文件：

```
前端 Landing.vue
  └─ generateTripPlan()            frontend/src/services/api.ts:379
       ├─ POST /api/trip/plan      → 立即返回 {task_id, ws_url}，不等待结果
       └─ WebSocket /api/trip/ws/{task_id}  订阅进度直到 completed/failed

后端 routes/trip.py
  ├─ plan_trip()                   :287  建任务态 → 落盘 → asyncio.create_task 后台执行
  └─ _run_trip_planning()          :347  驱动 agent + 广播进度 + 构建知识图谱

agents/trip_planner_agent.py  MultiAgentTripPlanner.plan_trip()  :419
  └─ for 每个城市（串行）:
       [1] search_xhs_attractions()     services/xhs_service.py:284
             ├─ XhsNativeClient 原生签名直连 edith.xiaohongshu.com
             ├─ 失败降级 SSR 抓取 window.__INITIAL_STATE__
             ├─ LLM 从游记长文提纯景点 JSON（含 name_zh / name_en / 预约信息）
             └─ ThreadPoolExecutor(5) 并发补齐经纬度 → map_dispatcher
       [2] weather_agent.run()          MCP 工具调用；Google 失败则降级高德天气 REST
       [3] hotel_agent.run()            MCP 工具调用
  └─ _run_planner_with_retry()     :580  拼接全部上下文 + 用户偏好记忆 → 终极 Planner Prompt
  └─ _parse_response()             :960  6 层容错解析 LLM 返回的 JSON

services/knowledge_graph_service.py  build_knowledge_graph()  → ECharts 节点/边/分类
  └─ WebSocket 推送 TripPlanResponse（plan JSON + graph 拓扑）

前端 Result.vue
  ├─ sessionStorage 接收 tripPlan / graphData / planId，跳转 /result
  └─ 逐个景点异步懒加载图片：GET /api/poi/photo?name=xxx
```

### 后端分层（`backend/app/`）

| 目录 | 职责 |
| --- | --- |
| `api/routes/` | 接口与 WebSocket：`trip`（规划/任务/历史）、`poi`（景点图片）、`chat`（AI 问答）、`map`、`settings`（运行时配置）、`memory_routes`、`butlers`（行程管家、打卡记录与旅行展柜日记）、`attractions`（景点推荐与 7 天磁盘缓存） |
| `agents/` | `trip_planner_agent.py` —— 多智能体编排与 Prompt 模版，全局单例 |
| `services/` | 外部集成：`llm_service`、`xhs_service`、`amap_service`、`google_map_service`、`map_dispatcher`、`chat_service`、`knowledge_graph_service`；打卡、管家与展柜：`butler_service`（存储、动作、撤销、展品与日记）、`butler_ai`（提示词与回答解析） |
| `memory/` | 用户偏好记忆：权重衰减、合并、TOP-K 召回，内存/SQLite 双实现 |
| `models/schemas.py` | 全部 Pydantic 请求/响应模型 |

路由函数只做参数校验、调用业务逻辑、组装响应；第三方平台细节必须放进 `services/`。

## 关键机制与约定

### 运行时配置覆盖（`config.py`）优先级高于 .env

前端设置面板（`NavBar.vue` 的 `a-modal`）可在线修改 LLM Key、小红书 Cookie、地图 Key 等 8 个字段，经 `PUT /api/settings` 写入 **`backend/runtime_settings.json`**（已 gitignore），并在进程内覆盖 `settings` 实例、同步回 `os.environ`。`config.py` 在启动时记录初始 `_INITIAL_LLM_ENV`，清空运行时覆盖项时会还原初始环境或移除残留 `OPENAI_*` / `LLM_*` 变量；同时 `llm_service.get_llm()` 每次按当前有效 `api_key` / `base_url` / `model` 比对缓存实例，配置变更后无需重启即自动重建 `DirectOpenAILLM`。

**改动配置相关代码时必须同步维护三处**，否则新配置不会生效：

1. `config.py:77` `_RUNTIME_SETTING_KEYS` —— 允许覆盖的字段白名单；
2. `routes/settings.py:49-53` —— 保存后重置全部受影响单例（`reset_llm` / `reset_amap_service` / `reset_google_map_service` / `reset_google_geo_failure` / `reset_trip_planner_agent`）；
3. `config.py:134` `_SECRET_SETTING_KEYS` —— 需要掩码返回的机密字段。

掩码约定：`GET /api/settings` 对机密字段返回不可还原的 `••••` 掩码；保存时若提交值**含掩码字符 `•` 则跳过该字段**（`config.py:187`），保持后端真实值不变。因此不要在前端对密码框做「回填即保存」的改造。

### 双地图引擎调度与失败短路

`services/map_dispatcher.py` 是统一入口。`get_map_provider()` 仅凭「`google_maps_api_key` 是否非空」决定供应商，Google 优先、高德兜底。

两个易踩的点：

- **语言路由**：`geocode_unified()` 会按供应商选地址语言 —— Google 用 `address_en`，高德用 `address_zh`。这也是 `xhs_service` 提纯 Prompt 强制 LLM 同时输出 `name_zh` 与 `name_en` 的原因，不要删掉这两个字段。
- **进程级失败短路**：Google 地理编码首次失败会置 `_google_geo_failed_flag = True`，此后**本进程所有**景点直接走高德，避免逐个超时。只有 `reset_google_geo_failure()` 能清除该标记。调试 Google 地理编码时注意这个粘滞状态。
- 地理编码失败返回 `None`，**严禁伪造默认坐标**兜底（会把景点静默标到错误城市）。

### 代理隔离

`GOOGLE_MAPS_PROXY` **只作用于 Google Maps 服务**。为保证这一点：

- `llm_service.py:13` `_clear_system_proxy_env()` 在初始化 LLM 前主动删除 `HTTP_PROXY` / `HTTPS_PROXY` / `ALL_PROXY` 等环境变量；
- 所有 httpx / requests 客户端一律显式 `trust_env=False`。

新增任何出网调用时请沿用 `trust_env=False`，否则会意外继承系统代理，导致小红书或高德请求走错通道。

### LLM 返回 JSON 的容错解析

`_parse_response()`（`trip_planner_agent.py:960`）按顺序尝试：基础清理 → 修复未转义引号 → 截断修复（补齐括号）→ 截断+引号 → 正则暴力提取 → 正则+截断 → **最后求助 LLM 修补**。

`_sanitize_json_str()` 处理的典型污染包括：markdown 代码块标记、JS 注释、控制字符、尾随逗号、中文全角引号/冒号/逗号，以及 LLM 在 `budget` 字段输出算术表达式（`"total": 30+54=84`）。这些都是真实踩过的坑，改动时不要随手简化。

同理，`PLANNER_AGENT_PROMPT` 中「费用字段必须是纯数字」等约束是对应的防御，请勿删减。

### 多智能体工具名必须与 Prompt 对齐

`_build_weather_agent_prompt(tool_prefix)` / `_build_hotel_agent_prompt(tool_prefix)` 按 `amap` / `google` 动态生成工具名（如 `amap_maps_weather`、`google_maps_text_search`），Agent 被要求严格输出 `[TOOL_CALL:工具名:key=值]` 单行格式。**工具注册名与 Prompt 中的名字必须完全一致**，否则工具调用直接失败。

- 高德走真 MCP：`MCPTool(server_command=["uvx", "amap-mcp-server"])`，依赖 `uvx`；
- Google 走本地鸭子类型适配器 `GoogleMapsNativeTool`（`trip_planner_agent.py:267`），通过模拟 `name` / `expandable` / `_available_tools` / `get_expanded_tools()` / `run()` 冒充 MCPTool，不继承任何基类。

### 任务状态持久化

任务同时存在内存 `_tasks` 与磁盘 `backend/data/trip_tasks/{task_id}.json`（已 gitignore，运行时自动创建）。

- 写盘用 `.json.tmp` + `replace()` 保证原子性；
- **服务重启后，状态非 completed/failed 的任务会被强制标记为 failed**（`_normalize_loaded_task`），避免前端无限等待；
- `GET /api/trip/history` 只返回 completed 任务的摘要，按文件 mtime 倒序。

### POI 打卡与行程管家

一条行程一份 `backend/data/trip_notes/{plan_id}.json`（已 gitignore），记打卡状态、每天顺序、管家资料和聊天；行程文件本身不改。

- 景点编号 `d{第几天}-{当天第几个}`（从 0 起，按行程原文里的位置算），挪天、换顺序都不变；挪天和排序只改 `layout`。
- 改动都走 `POST /api/butlers/{plan_id}/actions`，一批动作要么全成、要么全不成。`revision` 只在打卡状态或顺序真的变了才加 1，只能撤销最近一次（`undo_revision`）。
- 管家提的改动（顺路重排、挪天、大模型的建议）一律是提案卡：带 `base_revision`，行程变过就作废，用户点了才执行。
- 没配大模型时走基础模式（`frontend/src/butler/rules.ts`）：自由输入里只有「某某去过了」「撤销」这类整句对得上的话会直接改记录，其余只回答并给按钮。要放宽，先拿否定句、疑问句对一遍会不会误改。
- 管家不知道营业时间、实时天气、票价、步行时间，文案和提示词里都不能说；距离只有直线距离。
- 前端：`views/PoiCheckin.vue` + `composables/useButlerTrip.ts`（状态、先变后存、写队列）+ `butler/`（规则、视图、距离）+ `components/poi/`。地图按 Google → 高德 → 手绘示意图（`SketchMap.vue`）依次回落，没有 key 时直接用示意图。

### 旅行展柜与日记

与打卡共用同一份 `backend/data/trip_notes/{plan_id}.json`（`TripNotes` 增量字段：`exhibits`、`journal_entries`、`stop_arts`），增删改展品、日记和外观不改 `revision`，也不影响打卡撤销栈。

- **展柜来源**：行程景点作为打卡点自动入盒（已去亮出彩绘小物件，待去压出木盒凹槽，跳过不入盒）；用户还可手动放入美食（`food`）或当地特色（`local`）展品（`exhibits`，单盒上限 200 件，创建时可原子附带首条日记）。
- **日记依附**：每条日记（`journal_entries`，单盒上限 500 条）通过 `target_type`（`spot` | `exhibit`）+ `target_id` 挂在具体打卡点或手动展品下，记录日期与正文；删除手动展品会级联清理其下全部日记。
- **手绘物件外观**：`frontend/src/journal/art.ts` 内置 36 款 100×100 无内部 ID 冲突的手绘 SVG 小物件与 6 款和纸衬底（后端 `VALID_ARTS` 白名单同步校验）；打卡点默认按名称正则匹配物件，也可写 `stop_arts[stop_id]` 手动覆盖或恢复默认。
- **接口**：均挂在 `/api/butlers/{plan_id}/` 下 —— `POST /exhibits`、`PUT|DELETE /exhibits/{exhibit_id}`、`POST /journal-entries`、`PUT|DELETE /journal-entries/{entry_id}`、`PUT /stop-arts/{stop_id}`，同进程按 `plan_id` 加锁原子落盘并返回最新 `TripNotes`。
- **前端**：路由 `/journal` → `frontend/src/views/Journal.vue` + `frontend/src/journal/art.ts`，复用 `composables/useButlerTrip.ts` 的行程切换与写队列，并与 `/result`、`/poi`（支持 `?plan_id=&stop=&day=` 定位）双向跳转联动。

### 景点推荐与定制接力（`/attractions`）

独立于整趟行程生成的轻量城市种草页，直接复用小红书游记提纯链路并带本地缓存：

- **无损结构化抽取**：`services/xhs_service.py` 提供 `fetch_xhs_attraction_items(city, interest, language)`，从小红书笔记提纯结构化景点列表（中英名称、分类、推荐理由、建议时长、预约要求与并发地理编码坐标），供规划主链路 `search_xhs_attractions()` 与推荐接口共用；签名引擎与 `requests` 改为按需加载，未装签名依赖或未配密钥时仍可启动并读取本地缓存。
- **7 天磁盘缓存**：`GET /api/attractions/recommend`（`api/routes/attractions.py`）按 `(city, interest, language)` 计算 16 位 SHA-256 键，原子落盘至 `backend/data/attraction_cache/{hash}.json`（已 gitignore，有效期 7 天，仅非空列表写盘）。`refresh=false` 时优先命中缓存（无需在线请求小红书或大模型），`cache_only=true` 供前端切换界面语言时仅探测本地缓存；异常统一包装为结构化 `{"detail": {"code", "message"}}`。
- **想去清单与首页接力**：`frontend/src/views/Attractions.vue` 采用手绘和纸插画兜底 + `IntersectionObserver`（上限 3 并发）懒加载 `/api/poi/photo` 实景封面。「想去」清单按城市持久化在 `localStorage['tripstar.wishlist']`；点击「带入定制行程」写入一次性 `sessionStorage['tripstar.planSeed']`（`{ city, names }`）并跳转 `/`，由 `Landing.vue` 挂载时自动消费填入首城与补充意向框。

### 用户偏好记忆（默认关闭）

由 `ENABLE_USER_MEMORY` 总开关控制，默认 `false`。开启后：规划时注入 TOP-K 高权重偏好到 Planner Prompt；行程生成成功后异步提取偏好入库（失败不影响主流程）。权重机制为惰性衰减（读取时按天数衰减 `MEMORY_DECAY_FACTOR`）、相同文本合并（上限 10.0）、低于 `MEMORY_THRESHOLD` 永久删除、低于 `MIN_INIT_WEIGHT` 拒绝入库。`MEMORY_USE_SQLITE` 切换内存/SQLite 存储。

`user_id` 由前端生成并存 localStorage（`tripstar.user_id`，匿名 UUID），没有登录体系。

## 前端要点

### 路由与视图现状

路由在 `main.ts:10` 内联定义，5 条业务路由均已完整实现并懒加载（原占位视图 `views/SectionPlaceholder.vue` 已移除，`vite.config.ts` 对 echarts / html2canvas / swiper / maps 做了 manualChunks 拆分）：

- `/` → `views/Landing.vue`（导航栏 + 三步表单 + 历史计划，支持 1–5 个城市各自设置天数，并接收 `tripstar.planSeed` 接力填表）
- `/result` → `views/Result.vue`
- `/attractions` → `views/Attractions.vue`（小红书游记景点推荐、想去清单与首页定制接力）
- `/poi` → `views/PoiCheckin.vue`（POI 打卡与行程管家）
- `/journal` → `views/Journal.vue`（旅行收藏格子盒展柜与日记）

**`views/Home.vue`（885 行）是无人引用的遗留视图**，未挂路由。README 描述的「暗黑玻璃拟物风」实际只存在于这个死文件里。修改表单逻辑请改 `Landing.vue`，不要误改 `Home.vue`。

### 主题层叠：ctrip-theme.css 用 !important 覆盖

`styles/ctrip-theme.css`（1704 行，携程风浅色蓝主题，变量以 `--trip-` 前缀）**仅在 `main.ts:6` 全局副作用导入**，没有任何视图或组件 import 它。它靠选择器 + `!important` 覆盖 `Landing.vue` / `Result.vue` 的 scoped 样式（二者的 scoped 样式仍写成深色，作为被覆盖的下层）。

调整视觉时请注意这个层叠关系：改 scoped 样式往往无效，需要改 `ctrip-theme.css`。另外 `styles/global.css`（8899 行）是 vendored 的 Paper Kit 2 Bootstrap 模板，不是本项目自有主题，`NavBar.vue` / `AIChat.vue` 依赖其中的工具类。

### 无状态管理库

没有 Pinia / Vuex。跨层协作依赖三种机制：

- **视图间数据**：`sessionStorage`（`tripPlan` / `graphData` / `planId` / `tripstar.planSeed`）；
- **配置变更广播**：`window` 自定义事件 `tripstar:runtime-settings-updated`（`api.ts:164` 派发，`Result.vue` 监听后重建地图）；
- **用户身份与收藏**：`localStorage['tripstar.user_id']`、`localStorage['tripstar.wishlist']`。

### 三个 AMap 密钥概念不可混用

| 变量 | 类型 | 用途 |
| --- | --- | --- |
| `VITE_AMAP_WEB_KEY` | Web 服务 Key | **后端** REST：地理编码、POI、天气 |
| `VITE_AMAP_WEB_JS_KEY` | Web端(JS API) Key | **前端**地图渲染 |
| `VITE_AMAP_SECURITY_JS_CODE` | 安全密钥 JSCode | 构建期由 `vite.config.ts:16` 自定义插件替换 `index.html` 中的 `%VITE_AMAP_SECURITY_JS_CODE%` 占位符 |

前两个虽然都带 `VITE_` 前缀，但 `VITE_AMAP_WEB_KEY` 实际是后端变量（历史命名遗留）。**严禁把真实 JSCode 直接写进 `frontend/index.html`**；未配置时插件会注入空串而非保留占位符原文。

### Result.vue（4699 行）

单页 Tab 切换而非滚动页：`activeSection` 驱动 6 个卡片的 `v-show`（`overview | budget | map | days | knowledge-graph | weather`），并在 watch 中按需懒初始化对应重组件。主要模块：Swiper 景点轮播、可编辑预算面板（增删改 + 撤销 + 客户端重算合计）、双引擎地图、日程手风琴（编辑模式含快照回滚）、ECharts 力导向知识图谱、纯 CSS 动画天气、`html2canvas` 图片导出。

地图引擎运行时选择逻辑（`initMap`，`Result.vue:2545`）：读 localStorage 中 Google Key（缺失时回查一次后端配置）→ 有 Key 则给 `initGoogleMap` **5 秒超时**竞速 → 任何抛错/超时即销毁并 fallback `initAMap()`。`mapInitGeneration` 单调计数器用于丢弃配置中途变更产生的过期异步初始化。

两处与 html2canvas 相关的必要 hack，改地图代码时勿动：AMap 创建时传 `WebGLParams: { preserveDrawingBuffer: true }`（否则截图为空白），截图时 `ignoreElements` 排除 `gmnoprint` / `amap-controls`（否则原生地图控件渲染成白块）。

### i18n

`vue-i18n` Composition 模式（`legacy: false`）。支持 `zh-CN` / `ja-JP` / `en-US`，三个 bundle 扁平键与插值占位符严格一致（各 841 条）。语言解析顺序：localStorage(`tripstar-locale`) → `navigator.language`（按语言子标签前缀匹配）→ `zh-CN`。

语言通过**请求体字段** `language` 传给后端（`Landing.vue` 设 `language: getCurrentLocale()`），后端在三处按语言适配：Planner Prompt 追加语言要求、小红书提纯 Prompt 追加翻译指令、知识图谱标签走 `_I18N` 翻译表。注意 `/api/chat/ask` 与 `/api/poi/photo` **不传语言**，且 `chat_service.py` 的 SYSTEM_PROMPT 硬编码「使用中文回答」—— AI 问答目前实际不随界面语言切换。

## 编码风格

沿用 AGENTS.md 约定：

- **Python**：4 空格缩进；模块/函数/变量 `snake_case`，类与 Pydantic 模型 `PascalCase`；异步 I/O 用 `async`/`await`，阻塞调用必须包 `asyncio.to_thread`（现有代码对 `search_xhs_attractions`、`agent.run` 均如此处理）。
- **Vue/TypeScript**：2 空格缩进、单引号、无分号；组件 `PascalCase.vue`，函数/变量 `camelCase`，接口/类型 `PascalCase`；内部导入用 `@/` 别名。
- **提交**：Conventional Commits，如 `feat(trip): 支持多城市校验`、`fix(map): Google 失败时回退高德`；一次提交只处理一个主题，不混入格式化或无关重构。
- `frontend/src/types/index.ts` 手工镜像后端 Pydantic schema（字段名、`snake_case`、嵌套结构一致）。改 `models/schemas.py` 时必须同步这里，否则类型会静默漂移 —— 例如 `WeatherInfo.day_temp` 前端声明 `number` 而后端是 `Union[int, str]`。

## 安全约定

真实 API Key、小红书 Cookie、代理地址、`backend/runtime_settings.json` 和 SQLite 数据库**不得提交**。日志、异常、截图中也不得暴露完整密钥或 Cookie。`.env` 一律从对应 `.env.example` 复制。

注意当前 `GET /api/settings` 会把机密字段以掩码形式回传浏览器并渲染进设置表单，接口无鉴权 —— 部署到公网前需要自行加访问控制。

## 环境变量别名

LLM 配置同时接受两套命名（`config.py:48` 用 `AliasChoices`）：`LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL_ID` 与 `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` 等价。其他运行时变量：`LLM_TIMEOUT`（默认 60）、`TRIP_PLANNER_TIMEOUT`（规划阶段超时，默认 180 秒，超时后自动重试一次）。

Docker 部署**不读取 `backend/.env`**，配置必须通过容器环境变量传入；前端构建期变量 `VITE_AMAP_WEB_JS_KEY` / `VITE_AMAP_SECURITY_JS_CODE` 经 `build.args` 注入，修改后需重新构建镜像。

## README 过期之处

| README 说法 | 代码实际情况 |
| --- | --- |
| 「并发阶段 (asyncio.gather 优化)」，景点/天气/酒店三路并发 | **后端全仓库没有 `asyncio.gather`**。`plan_trip()` 按城市串行循环，每城市内也是景点→天气→酒店顺序执行。唯一的并发是 `xhs_service` 中用 `ThreadPoolExecutor(5)` 并发地理编码 |
| 「前端每 3 秒发起一次轻量请求」轮询 | 主通道是 **WebSocket** `/api/trip/ws/{task_id}`；`GET /trip/status/{task_id}` 仅作兼容回退与冷启动恢复 |
| 「奢华暗黑玻璃拟物风」界面 | 实际是携程风**浅色蓝**主题（`ctrip-theme.css`）。暗黑玻璃拟物只残留在未挂路由的 `Home.vue` 与 `App.vue` 中无对应 DOM 的死 CSS 里 |
| 目录结构列出 `views/Home.vue` 为表单页 | 表单页是 `Landing.vue`；`Home.vue` 已废弃无引用 |
| 目录结构未提及 | 实际还有 `Landing.vue`、`NavBar.vue`（含运行时设置面板）、`AIChat.vue`、`OverviewAttractionCard.vue`、`memory/` 模块、`settings.py` / `memory_routes.py` 路由 |
