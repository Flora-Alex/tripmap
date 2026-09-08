# Repository Guidelines

## 项目结构与模块划分

TripStar 采用 Vue 3 + FastAPI 前后端分离架构。前端代码位于 `frontend/src/`：页面放在 `views/`，可复用组件放在 `components/`，HTTP 请求封装在 `services/`，公共类型在 `types/`，多语言资源在 `i18n/locales/`，全局样式在 `styles/`。后端代码位于 `backend/app/`：接口与 WebSocket 路由在 `api/routes/`，旅行规划编排在 `agents/`，LLM、地图和小红书等外部集成在 `services/`，用户记忆与持久化逻辑在 `memory/`，Pydantic 数据模型在 `models/`。

根目录的 `Dockerfile`、`docker-compose.yaml` 和 `start.sh` 用于一体化部署。运行时数据应写入 `backend/data/` 或已被忽略的文件，例如 `runtime_settings.json`；不要把生成文件混入源码目录。

## 本地开发、构建与运行

- `cd frontend && npm install`：安装前端依赖。
- `cd frontend && npm run dev`：启动 Vite 开发服务器（默认端口 `5173`），并将 `/api` 代理到后端 `8000` 端口。
- `cd frontend && npm run build`：执行 `vue-tsc` 严格类型检查并生成生产构建。
- `cd frontend && npm run preview`：本地预览生产构建结果。
- `cd backend && npm install`：安装小红书签名脚本所需的 Node.js 依赖。
- `cd backend && uv venv .venv && uv pip install -r requirements.txt`：创建 Python 虚拟环境并安装后端依赖。
- `cd backend && uvicorn app.api.main:app --reload --port 8000`：启动 FastAPI；可通过 `http://localhost:8000/docs` 调试接口。
- `docker compose up --build`：构建并启动完整应用，默认暴露 `7860` 端口。

## 编码风格与命名约定

Python 使用 4 空格缩进；模块、函数和变量使用 `snake_case`，类与 Pydantic 模型使用 `PascalCase`。路由函数只负责参数校验、调用业务逻辑和组装响应，第三方平台细节应放入 `services/`。异步 I/O 使用 `async`/`await`，避免在请求处理流程中加入阻塞调用。

Vue/TypeScript 沿用现有的 2 空格缩进、单引号和无分号风格。组件命名为 `PascalCase.vue`，普通函数与变量使用 `camelCase`，接口和类型使用 `PascalCase`。前端内部导入优先使用 `@/` 别名。提交前必须解决 `vue-tsc` 报告的未使用变量、类型不匹配和严格模式错误。

## 测试与验证要求

仓库目前未配置自动化测试框架或覆盖率阈值。每次修改至少应完成以下验证：运行 `npm run build`；启动后端并检查受影响的 `/docs` 接口；涉及旅行规划时确认异步任务状态和 WebSocket/轮询结果；涉及 UI 时检查首页、结果页和中英日三种语言。

新增后端测试建议使用 `pytest`，放在 `backend/tests/`，文件命名为 `test_<feature>.py`；前端测试命名为 `*.spec.ts`，可与功能文件相邻或放入 `frontend/src/__tests__/`。LLM、地图、小红书等外部服务必须使用 mock，避免测试依赖网络、真实密钥或产生费用。

## 提交与 Pull Request 规范

当前分支尚无可用于归纳格式的提交历史，后续统一使用简洁的 Conventional Commits，例如 `feat(trip): 支持多城市校验`、`fix(map): Google 失败时回退高德`。一次提交只处理一个明确主题，不要混入格式化或无关重构。

Pull Request 应说明用户可见变化、实现范围、验证命令和已知限制，并关联相关 Issue。界面改动需附桌面端截图；接口或配置变更需列出字段、默认值及兼容性影响。不要提交构建产物、虚拟环境或本地运行数据。

## 配置与安全

从根目录、`backend/` 或 `frontend/` 下对应的 `.env.example` 复制本地配置。真实 API Key、Cookie、代理地址、`runtime_settings.json` 和 SQLite 数据库不得提交到 Git。高德 Web JS Key 与安全码应通过 `VITE_*` 环境变量注入，禁止直接写入 `frontend/index.html`。日志、异常和截图中也不得暴露完整密钥或小红书 Cookie。
