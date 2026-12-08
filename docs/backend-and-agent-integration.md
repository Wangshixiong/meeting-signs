# 人大金仓后端与智能体工具接入指南

本文档用于指导后续将「中粮会务助手」从纯前端本地存储模式升级为 **后端服务 + 人大金仓（KingbaseES）持久化**，以及将核心会务算法暴露为 **AI 智能体（Function Calling / MCP）工具**。

---

## 一、人大金仓（KingbaseES）数据库初始化

1. 在人大金仓（KingbaseES V8 / V9，PostgreSQL 兼容模式）中创建业务库（例如 `cofco_meeting`）。
2. 执行仓库内置建表脚本：`docs/kingbase-schema.sql`。
3. 脚本包含 8 张核心表及默认 A–E 职级字典初始化数据：
   - `sys_rank_dict`：职级字典表（`rank_code`、`rank_group`、`sort_weight`、`rank_name`）
   - `mt_meeting`：会议主表（含台签配置与会场布局 JSONB）
   - `mt_participant`：参会人员表（含 `rank_code`、`department`、`title`、`sort_order`）
   - `mt_venue_template`：会议室布局模板库
   - `mt_seat_assignment`：座位指派明细表
   - `mt_banner`：会标大屏配置表
   - `mt_checkin_session`：签到场次表
   - `mt_checkin_record`：签到流水记录表

---

## 二、后端接口规范与前端无缝切换

### 1. 统一响应格式（`src/services/contracts.ts`）

所有后端 REST 接口按以下统一结构返回：

```json
{
  "code": 0,
  "message": "ok",
  "data": {},
  "request_id": "req_20261207_001"
}
```

分页接口返回 `PageResult<T>`：

```json
{
  "items": [],
  "total": 100,
  "page": 1,
  "page_size": 20
}
```

### 2. 预置 REST 端点映射（`API_ENDPOINTS`）

| 领域 | 方法与路径 | 说明 |
|---|---|---|
| 职级字典 | `GET /api/v1/ranks` | 拉取职级字典列表（按 `sort_weight` 升序） |
| 职级字典 | `PUT /api/v1/ranks/batch` | 批量保存职级字典 |
| 会议工作台 | `GET /api/v1/meetings/:meetingId` | 获取会议完整快照 |
| 参会名单 | `PUT /api/v1/meetings/:meetingId/participants/batch` | 批量同步参会名单与礼宾序 |
| 参会名单 | `POST /api/v1/meetings/:meetingId/participants/sort` | 服务端按职级排序（可选） |
| 会议室库 | `GET/PUT /api/v1/venues` | 读取/保存会议室布局模板库 |
| 排座结果 | `PUT /api/v1/meetings/:meetingId/seats/assign` | 保存座位指派映射 |
| 会标配置 | `PUT /api/v1/meetings/:meetingId/banners` | 保存多会标配置 |
| 会议签到 | `POST /api/v1/checkin-sessions/:sessionId/records` | 增量提交签到/取消签到记录 |

### 3. 开启后端模式（零业务代码改动）

当前端在本地运行且未配置环境变量时，默认使用 `LocalStorageRepository`；后端上线后，在前端根目录新建 `.env.local`（不提交到 Git）：

```env
VITE_DATA_SOURCE=api
VITE_API_BASE_URL=http://localhost:8080
```

重启前端后，`src/services/repository.ts` 中的 `createRepository()` 会自动切换为 `HttpApiRepository`，并通过 `contracts.ts` 中的双向转换器自动完成前端 `camelCase` 与数据库 `snake_case` DTO 的互转。

---

## 三、智能体（Agent / MCP）工具层接入指南

### 1. 工具设计原则
- 所有会务核心逻辑位于 `src/tools/`，**不依赖 Vue、Pinia 或 DOM**，可在浏览器、Node.js 服务或 MCP Server 中直接复用。
- 每个工具实现统一接口 `MeetingTool<TInput, TOutput>`，包含 `name`、`description`、`inputSchema`（标准 JSON Schema）与纯函数 `execute(input)`。
- 统一返回 `{ ok, summary, data, warnings, error }`，方便大模型读取 `summary` 生成自然语言反馈，同时使用 `data` 回写业务状态。

### 2. 已注册工具清单（`src/tools/registry.ts`）

| 工具名 (`name`) | 核心能力 | 典型智能体指令示例 |
|---|---|---|
| `parse_and_import_roster` | 解析原始粘贴文本，自动识别 A–E 职级与部门 | “把这段微信接龙名单导入并识别职级” |
| `sort_roster_by_rank` | 按职级权重升序重排参会人员礼宾次序 | “把当前名单按职级排好，同级按部门分组” |
| `generate_table_signs` | 生成台签打印项（自动处理两字加空、副标题与分页数） | “按标准模版生成台签并显示部门副标题” |
| `auto_assign_seats` | 按桌型礼宾序跳过禁用席位自动排座 | “按排好序的名单自动分配主席台和圆桌座位” |
| `build_banner_spec` | 规范化会标日期、字号边界与色值规格 | “生成一个 16:9 国旗红底黄字的年度会议会标” |
| `compute_checkin_summary` | 汇总应到/已到/未到人数、签到率与分部门进度 | “统计一下目前各部门签到率并列出未到名单” |

### 3. 调用方式

#### 方式 A：浏览器端联调 / 嵌入式 Agent 桥接
页面运行后可通过全局注册表直接获取 Schema 与调用：

```ts
// 获取所有工具的 JSON Schema（可直接传给大模型 Function Calling tools 参数）
const schemas = window.__MEETING_TOOLS__.listToolSchemas()

// 调用指定工具
const result = window.__MEETING_TOOLS__.invokeMeetingTool('sort_roster_by_rank', {
  people: window.__MS__.store.people,
  ranks: window.__MS__.store.ranks,
  tieBreaker: 'department',
})
```

#### 方式 B：后端 / MCP Server 直接导入复用
在 Node.js / TypeScript 后端或 MCP 服务中直接引入 `src/tools/registry.ts`，将 `listToolSchemas()` 注册为 MCP Tools 或 OpenAI / Gemini Function Calling 工具定义，并在回调中转发给 `invokeMeetingTool(name, args)` 即可实现“前端界面操作”与“智能体自动编排”共享同一套业务逻辑。
