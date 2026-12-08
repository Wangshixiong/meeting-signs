# 中粮会务助手 · 职级排座与台签系统（v1.0.0）

面向央企会务筹备场景的一体化前端工作台，基于 **Vue 3 + TypeScript + Vite + Pinia + Tailwind CSS v4 + shadcn-vue（Reka UI）+ Lucide Icons** 构建。现阶段支持纯浏览器离线持久化（`localStorage`）开箱即用，同时已预置 **人大金仓（KingbaseES）后端接口契约与建表脚本** 以及 **与界面解耦的智能体工具层（Agent-Ready Tools）**，方便后续无缝演进为全栈系统与智能体能力底座。

---

## 核心功能模块

1. **名单与职级**：批量粘贴/Excel 粘贴导入参会人员，内置央企 **A–E 职级字典与排序权重**（支持自定义配置），保留 **部门 / 单位** 字段，支持一键按职级礼宾排序、双击编辑与拖拽微调。
2. **台签打印**：内置 8 种物理毫米级台签/座位签模版（标准模版、190×178mm、琴川 195×175、联盟村 200×180、200×120 桌签、A4 横向竖排座位签、对折大台签、紧凑小台签），支持副标题来源切换（部门 / 职级 / 职务）、自托管字体与浏览器直接打印。
3. **座位示意图**：支持长条桌（对坐 + 左右端位）、圆桌、主席台自由组合，内置礼宾序号自动排座、拖拽指派/互换、右键禁用席位、会议室布局库、撤销/重做（50 步）、A4 横向打印与高清 PNG 导出。
4. **会标大屏**：支持多会标管理、16:9 / 4:3 比例切换、国旗红 / 政务红 / 中粮生态绿等快捷配色、PPT 级字号与文字阴影参数、上下拖拽定位、全屏投放（支持方向键 / 滚轮切换）及 2160p 高清 PNG 导出。
5. **会议签到**：直接复用名单，支持姓名首字母、全拼（含多音姓氏/多音字）、汉字、职级与部门检索，回车极速签到、按部门/单位实时统计、防手滑提醒、签到表多场次管理、A4 打印与带部门统计工作表的 Excel（`.xlsx`）导出。

---

## 企业定制特性

### 1. 统一组件库与主题令牌
- **全站组件统一**：全部按钮、选择器、输入框、复选框、开关、表格、标签页、折叠面板与弹窗均统一使用 **shadcn-vue（Reka UI）** 与 **@lucide/vue** 图标，避免手写零散控件。
- **集中式主题切换**：默认启用 **党建国旗红**（中国国旗正红顶栏 + `2px` 礼仪微金边线 + 纯白高亮选中态），顶栏支持一键切换 **中粮生态绿** 与 **央企商务蓝**，并自动同步座位画布配色与本地记忆。
- **零抖动布局**：全局通过 `scrollbar-gutter: stable` 锁定滚动条槽位，并统一导航按钮字重，在五大功能页之间切换时顶部导航栏保持水平零偏移。
- 后续调整主题只需修改 `src/theme.ts` 与 `src/style.css` 顶部的 CSS 变量令牌即可全局生效。

### 2. A–E 职级字典与旧数据兼容
- 默认内置 `A1 / A2 / B1 / B2 / C1 / C2 / D1 / D2 / E` 九级体系（权重数值越小礼宾序越靠前），可在「名单与职级 → 职级配置」弹窗中增删改权重或一键恢复默认。
- 批量导入支持 `姓名｜职级｜部门/单位`、`姓名｜部门`、Tab 分隔（Excel 直接粘贴）与纯姓名导入。
- 100% 向下兼容旧版 `meeting-signs-v4` 本地数据与历史 JSON 备份文件，加载时自动完成字段迁移。

### 3. 人大金仓（KingbaseES）后端预留
- 标准响应信封、分页结构、REST 端点常量与 `snake_case` DTO 双向映射位于 `src/services/contracts.ts`。
- 数据仓储抽象位于 `src/services/repository.ts`，默认启用 `LocalStorageRepository`（无需配置环境变量即可运行）；后端上线后仅需在本地创建 `.env.local` 配置 `VITE_DATA_SOURCE=api` 与 `VITE_API_BASE_URL` 即可切换为 `HttpApiRepository`。
- 8 张 PostgreSQL 兼容模式参考建表脚本（含默认职级初始化数据）见 `docs/kingbase-schema.sql`。

### 4. 智能体工具层（Agent-Ready Tools）
- 六大核心业务能力已抽离为纯 TypeScript、与 Vue UI 完全解耦的标准工具模块，并在 `src/tools/registry.ts` 统一注册（含标准 JSON Schema）：
  - `parse_and_import_roster` — 解析并结构化导入参会名单
  - `sort_roster_by_rank` — 按职级权重与同级规则礼宾排序
  - `generate_table_signs` — 生成台签打印数据与分页计划
  - `auto_assign_seats` — 按会场桌型与礼宾序自动排座
  - `build_banner_spec` — 规范化会标大屏渲染参数
  - `compute_checkin_summary` — 计算签到率与分部门统计汇总
- 前端界面直接调用同一套工具实现，并同步挂载于 `window.__MEETING_TOOLS__` 便于联调与自动化调用。
- 详细对接方案见 [`docs/backend-and-agent-integration.md`](docs/backend-and-agent-integration.md)。

---

## 本地开发与构建

环境要求：Node.js 20+（推荐 22+）。

```bash
# 安装依赖
npm install

# 启动本地开发服务（端口 3000）
npm run dev

# 类型检查
npm run lint

# 运行智能体工具层与 DTO 单元测试
npx --yes tsx --test src/tools/tools.test.ts

# 生产构建（输出至 dist/，含 fonts/ 与历史存档兼容文件，支持离线双击打开）
npm run build
```

---

## 目录文档索引

- [`docs/backend-and-agent-integration.md`](docs/backend-and-agent-integration.md) — 人大金仓后端接口与智能体工具接入指南
- [`docs/kingbase-schema.sql`](docs/kingbase-schema.sql) — 人大金仓（KingbaseES V8/V9）建表参考脚本与默认职级数据
- [`docs/会标云同步-WPS多维表格设置指南.md`](docs/会标云同步-WPS多维表格设置指南.md) — 会标 WPS 多维表格云端共享配置参考
- [`UPDATE.md`](UPDATE.md) — 版本更新记录
