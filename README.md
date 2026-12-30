# 旅途星辰 TripStar

多城市旅行规划与旅途管理 Web 应用：从小红书真实游记里提取景点，由多智能体工作流生成逐日行程，出发后还能接着打卡、记日记。界面支持中文、英文、日文，地图支持 Google Maps 与高德，Google 不可用时自动切换到高德。

后端是 FastAPI + [HelloAgents](https://pypi.org/project/hello-agents/)，前端是 Vue 3 + TypeScript + Ant Design Vue。

<img width="1606" height="740" alt="行程路书的景点地图：西安两日行程，按天编号的景点与路线" src="https://github.com/user-attachments/assets/699fa242-b959-460d-9442-90be0b19db22" />

*行程路书中的「景点地图」。截图来自早期的深色界面，当前版本为浅色蓝主题，功能分区一致。*

> [!WARNING]
> 服务没有登录和鉴权。能访问端口的人都可以查看、修改你的行程和打卡记录，也能打开设置页改配置。不要在公共 Wi-Fi 或公网上直接开放；只在本机使用时，请把 `docker-compose.yaml` 的端口改成 `127.0.0.1:7860:7860`。

## 页面与功能

| 路由 | 页面 | 功能 |
| --- | --- | --- |
| `/` | 定制行程 | 添加 1～5 个城市并分别设置停留天数，选择交通、住宿和兴趣偏好，填写补充要求；生成时显示实时进度；可打开最近的历史计划 |
| `/result` | 行程路书 | 地图路线、逐日日程与预约提醒、可编辑的预算明细、天气、ECharts 知识图谱、针对当前行程的悬浮问答、导出长图 |
| `/attractions` | 景点推荐 | 按城市和兴趣从小红书游记提取景点，结果在本地缓存 7 天；选中的景点进入「想去」清单，可一键带回首页定制 |
| `/poi` | 打卡与行程管家 | 标记去过或没去成，补记时间和备注，拖动排序、挪到别的日期、撤销最近一次改动；管家回答行程问题，改动建议要你确认后才执行 |
| `/journal` | 旅行展柜与日记 | 打过卡的景点自动变成展柜里的手绘小物件，也可以手动放入美食和当地特色，并在每件物品下写日记 |

几点说明：

- **预约提醒**来自游记内容，请以景点官方信息为准。
- **行程管家**没有配置大模型时进入基础模式，只识别常见问法。
- **打卡地图**按 Google Maps、高德、手绘示意图的顺序回退，没有地图 Key 也能使用。
- **偏好记忆**默认关闭。设置 `ENABLE_USER_MEMORY=true` 后，行程生成成功时会提取偏好并打分保存，下次规划时取权重最高的若干条写入提示词。权重随时间衰减，过低的会被删除。记忆默认只存在内存中，重启后清空；设置 `MEMORY_USE_SQLITE=true` 可写入本地 SQLite。
- **悬浮问答**目前固定用中文回答，不跟随界面语言。

## 快速开始

### 准备密钥

| 用途 | 说明 |
| --- | --- |
| 大模型 | 任意兼容 OpenAI 接口的服务，需要 API Key、Base URL 和模型名 |
| 小红书 | [网页端](https://www.xiaohongshu.com/)登录后，从浏览器开发者工具复制 Cookie；失效后需要更换 |
| 高德地图 | 在[高德开放平台](https://lbs.amap.com/)申请两种 Key：「Web 服务」供后端使用，「Web 端 (JS API)」供前端地图使用，后者还附带一个安全密钥 |
| Google Maps（可选） | 在 [Google Cloud](https://developers.google.com/maps) 开通 Geocoding API、Places API (New)、Directions API、Maps JavaScript API 和 Weather API |

### 方式一：Docker Compose（推荐）

```bash
git clone https://github.com/Flora-Alex/tripmap.git
cd tripmap
cp .env.example .env
```

编辑 `.env`，填入下表中的变量，然后启动：

```bash
docker compose up --build
```

启动后访问 <http://localhost:7860>，前端和接口使用同一个端口。

| 变量 | 是否必填 | 用途 |
| --- | --- | --- |
| `LLM_API_KEY` | 必填 | 大模型 API Key |
| `LLM_BASE_URL` | 必填 | 大模型接口地址，通常以 `/v1` 结尾 |
| `LLM_MODEL_ID` | 必填 | 模型名称 |
| `XHS_COOKIE` | 必填 | 小红书 Cookie，用于搜索游记和景点图片 |
| `VITE_AMAP_WEB_KEY` | 必填 | 高德「Web 服务」Key，**后端**用于地理编码、POI 和天气 |
| `VITE_AMAP_WEB_JS_KEY` | 使用高德地图时必填 | 高德「Web 端 (JS API)」Key，**前端**地图使用，构建期注入 |
| `VITE_AMAP_SECURITY_JS_CODE` | 使用高德地图时必填 | 与上一项配套的安全密钥，构建期注入 |
| `GOOGLE_MAPS_API_KEY` | 选填 | 填写后优先使用 Google Maps |
| `GOOGLE_MAPS_PROXY` | 选填 | 仅作用于后端的 Google 服务，不影响大模型、小红书和高德请求，也不影响浏览器加载 Google 地图 |
| `LLM_TIMEOUT` | 选填 | 大模型超时秒数，模板中为 `600` |
| `ENABLE_USER_MEMORY` | 选填 | 偏好记忆开关，默认 `false`；其余 `MEMORY_*` 参数见 [.env.example](.env.example) |

使用时需要注意：

- 两个「构建期注入」的变量修改后，要重新执行 `docker compose up --build`。
- 容器不读取 `backend/.env`，配置请写在根目录的 `.env`。根目录的 `.env` 目前没有列入 `.gitignore`，提交代码时不要把它加进去。
- 页面右上角的设置可以在线修改大模型、小红书和地图配置，保存后立即生效，优先级高于环境变量。安全密钥 `VITE_AMAP_SECURITY_JS_CODE` 不能在这里改。
- 设置接口会遮罩大模型 Key、小红书 Cookie 和高德「Web 服务」Key，原样保存遮罩值不会覆盖真实密钥。Google Maps Key、高德 JS Key 和代理地址以明文返回，建议在服务商后台限制 Key 的使用来源。
- 行程、打卡和景点缓存保存在 `trip_data` 数据卷中。在线修改的配置和 SQLite 偏好库不在卷内，重建容器后会丢失，长期配置请写进 `.env`。

### 方式二：本地开发

需要 Python 3.10+、Node.js 18+ 和 [uv](https://docs.astral.sh/uv/)。

**后端**，端口 `8000`。小红书签名脚本依赖 Node.js，`npm install` 不能省略；Windows 上激活虚拟环境请改用 `.venv\Scripts\activate`：

```bash
cd backend
npm install
uv venv .venv
source .venv/bin/activate
uv pip install -r requirements.txt
cp .env.example .env
```

编辑 `backend/.env`，填入大模型、小红书和高德「Web 服务」配置，然后启动：

```bash
uvicorn app.api.main:app --host 127.0.0.1 --port 8000 --reload
```

接口文档在 <http://localhost:8000/docs>。

**前端**，端口 `5173`，另开一个终端：

```bash
cd frontend
npm install
cp .env.example .env
```

编辑 `frontend/.env`，填入 `VITE_AMAP_WEB_JS_KEY` 和 `VITE_AMAP_SECURITY_JS_CODE`，然后启动：

```bash
npm run dev
```

访问 <http://localhost:5173>。

根目录的 `start.sh` 是容器内的启动脚本，工作目录固定为 `/app`，不能用于本地启动。

## 系统架构

### 生成一次行程

提交后接口立即返回任务编号，规划在后台执行，进度和最终结果通过 WebSocket 推送。各城市依次处理，城市内按景点、天气、酒店的顺序执行，最后统一生成行程。

```mermaid
sequenceDiagram
    autonumber
    participant Web as 前端
    participant Route as trip.py 路由
    participant Planner as 智能体编排
    participant XHS as 小红书服务
    participant Map as 地图与天气工具
    participant LLM as 大模型
    participant KG as 知识图谱

    Web->>Route: POST /api/trip/plan
    Route-->>Web: 返回 task_id 和 ws_url
    Route->>Planner: 创建后台异步任务
    Web->>Route: 连接 WebSocket /api/trip/ws/{task_id}
    Note over Web,Route: 每个阶段推送状态、进度和说明

    loop 逐个城市顺序执行
        Planner->>XHS: 搜索景点游记
        XHS->>XHS: 签名直连接口，详情请求失败时改抓 SSR 页面
        XHS->>LLM: 从游记中提取景点
        LLM-->>XHS: 景点、时长与预约信息
        XHS->>Map: 并发查询景点坐标
        Map-->>XHS: Google 优先，失败改用高德
        XHS-->>Planner: 景点候选
        Planner->>LLM: 天气智能体
        LLM->>Map: 查询天气，Google 失败改用高德
        Map-->>Planner: 天气信息
        Planner->>LLM: 酒店智能体
        LLM->>Map: 搜索酒店
        Map-->>Planner: 酒店候选
    end

    opt 已开启偏好记忆
        Planner->>Planner: 读取高权重历史偏好
    end
    Planner->>LLM: 汇总信息，生成完整行程
    LLM-->>Planner: 行程 JSON，解析时容错修复
    Planner-->>Route: 行程数据
    opt 已开启偏好记忆
        Route->>LLM: 异步提取本次偏好并入库
    end
    Route->>KG: 构建节点与关系
    KG-->>Route: 图谱数据
    Route-->>Web: WebSocket 推送行程与图谱

    loop 结果页加载景点图片
        Web->>XHS: GET /api/poi/photo
        XHS-->>Web: 笔记首图地址
    end
```

- 任务状态会写入 `backend/data/trip_tasks/`。服务重启后，未完成的任务标记为失败，需要重新提交。
- `GET /api/trip/status/{task_id}` 是辅助接口，用于从历史记录或链接重新打开行程，不负责推送进度。
- 地理编码失败时不填默认坐标，避免把景点标到错误的城市。

### 主要接口

| 接口 | 说明 |
| --- | --- |
| `POST /api/trip/plan` | 提交规划任务，立即返回 `task_id` |
| `WS /api/trip/ws/{task_id}` | 推送进度和最终结果 |
| `GET /api/trip/status/{task_id}` | 查询任务状态和结果 |
| `GET /api/trip/history` | 最近完成的行程 |
| `GET /api/attractions/recommend` | 景点推荐，带 7 天缓存 |
| `GET /api/poi/photo` | 按景点名查找小红书图片 |
| `POST /api/chat/ask` | 针对当前行程的问答 |
| `/api/butlers/*` | 打卡、行程管家、展柜和日记 |
| `/api/memory/*` | 查看、添加和删除偏好记忆 |
| `GET`、`PUT /api/settings` | 读取和修改运行时配置 |

## 目录结构

```text
tripmap/
├── backend/
│   ├── app/
│   │   ├── agents/
│   │   │   └── trip_planner_agent.py      # 智能体编排、提示词与结果解析
│   │   ├── api/
│   │   │   ├── main.py                    # FastAPI 入口，生产环境同时提供前端页面
│   │   │   └── routes/                    # trip、attractions、butlers、poi、chat、map、settings、memory_routes
│   │   ├── memory/                        # 偏好提取、权重衰减与存储
│   │   ├── models/schemas.py              # 请求与响应模型
│   │   ├── services/
│   │   │   ├── xhs_service.py             # 小红书搜索、景点提取与配图
│   │   │   ├── xhs_sign/                  # 小红书请求签名脚本
│   │   │   ├── map_dispatcher.py          # Google 与高德调度
│   │   │   ├── google_map_service.py
│   │   │   ├── amap_service.py
│   │   │   ├── butler_service.py          # 打卡、展柜与日记存储
│   │   │   ├── butler_ai.py               # 行程管家对话
│   │   │   ├── chat_service.py            # 行程问答
│   │   │   ├── knowledge_graph_service.py
│   │   │   └── llm_service.py
│   │   └── config.py                      # 环境变量与运行时配置
│   ├── data/                              # 运行时生成：任务、打卡记录、景点缓存
│   ├── package.json                       # 签名脚本的 Node 依赖
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── main.ts                        # 路由定义
│   │   ├── views/
│   │   │   ├── Landing.vue                # / 定制行程
│   │   │   ├── Result.vue                 # /result 行程路书
│   │   │   ├── Attractions.vue            # /attractions 景点推荐
│   │   │   ├── PoiCheckin.vue             # /poi 打卡与行程管家
│   │   │   └── Journal.vue                # /journal 旅行展柜与日记
│   │   ├── components/                    # 导航栏与设置、悬浮问答、打卡组件
│   │   ├── composables/useButlerTrip.ts   # 打卡页与展柜共用的状态
│   │   ├── butler/                        # 管家规则、形象与距离计算
│   │   ├── journal/art.ts                 # 展柜手绘图案
│   │   ├── services/api.ts                # HTTP 与 WebSocket 封装
│   │   ├── i18n/                          # 中、英、日文案
│   │   ├── styles/
│   │   └── types/
│   ├── index.html
│   └── vite.config.ts
├── .env.example                           # Docker Compose 配置模板
├── docker-compose.yaml
├── Dockerfile                             # 先构建前端，再打包 Python 与 Node.js 运行环境
└── start.sh                               # 容器启动脚本
```

## 开发说明

提交前在 `frontend/` 下运行 `npm run build`，它会先做 `vue-tsc` 类型检查再打包。Docker 构建跳过了类型检查，镜像构建成功不代表类型检查通过。更多约定见 [AGENTS.md](AGENTS.md)。
