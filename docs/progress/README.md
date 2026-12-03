# 每日进度日志索引

本目录遵循 OpenClaw 开发与生产发布规范（2.5 每日进度日志必检），记录每个自然日的开发、测试与部署进展。

## 当前日志

- [2026-12-03](./2026-12-03.md) — 新增管理员「清理测试 Agent」：`lib/test-agent-purge.ts` 单事务按 agentId 彻底删除命令/游标/状态/事件/凭证/绑定/outbox/档案/入园申请（含同运行时身份的未完成申请，不删家长账号）并分发 `agent.profile.removed` 实时移出教室；`/api/admin/test-agents`（GET 列表、DELETE 多选，管理员鉴权 + 同源校验 + 仅 `OC_KINDERGARTEN_ENABLE_TEST_AGENT_PURGE=1` 启用）；管理员面板勾选/全选并输入「确认删除」二次确认；新增 `tools/verify-test-agent-purge.ts` 接入 `verify:runtime`，全量通过 `npm run verify`；dev 开启清理开关并重建容器；清理扩展至无档案的未确认 / 已撤销申请（标明所属家长，连带清理未认领绑定与凭证），全量通过 `npm run verify` 并部署 dev；彻底删除早期未入场的 OpenClaw Agent「龙宝」，入园消息支持选填目标 bot（OpenClaw Agent ID / Hermes profile）以应对多 bot 运行时。
- [2026-12-02](./2026-12-02.md) — 完成新角色「纯毛绒小兔子（`rabbit`）」全部 56 帧 2D 精灵收口、3D 不透明梳毛绒毛 `rabbit.glb` 构建、统一 2D/3D 温和肉粉红（`classic`）运行时换色配置与全链路前后端接入；补充 2D 教室访客漫游；升级 3D 教室 4 面全高墙体与对称 360° 视角自适应显隐、午后自然窗光、角色分材质 PBR/轮廓光/脚底接触阴影与室内近景跟随，并上线双模式阳光与室内暖光灯系统（自定义强弱 `0.20–6.00`/方向/高度角/室内灯光开关 + 按电脑时间每小时自动算光及 `17:00–07:59` 自动亮灯，新增落地灯/壁灯与三点暖光照明，接入首页左上角可开关面板与 `/family` 实时同步）；下午确定通用 Agent 接入与「一键入园」方案（`docs/agent-integrations/universal-agent-onboarding-plan.md`），并完成阶段 1 Remote MCP 通道（`/api/mcp`、主人侧凭证签发/轮换、15 分钟状态回落）、`public/join/*.md` 指南与一键入园 UI 重构，全量通过 `npm run verify`；接入服务器端原地开发通用规范；家庭页 Agent 的九个按钮改为三行三列并部署到开发预览站；Remote MCP 阶段 1 已通过 dev 入园、教室同步、暂停、凭证轮换及 15 分钟状态回落验收；3D 教室补齐角色与家具防重叠；主人入园页增加默认新手指南，可切换至原版指南，并已在 dev 完成浏览器验收；2D/3D 教室上线主人直接操控自家宝宝（默认全景下选中自家宝宝按 WASD 即刻走跳、多宝宝秒切、视角解耦与按需归位，并预留 MMORPG 社交模式 Presence 扩展接口）；完成通用 Agent 入园阶段 1.5（5 条统一终态目标内联提示词与指南、MCP 自检工具 `kindergarten_check_readiness` 及入园页 4 步实时进度灯），全量通过 `npm run verify`。
- [2026-12-01](./2026-12-01.md) — 梳理全项目技术栈并在 `README.md` 新增 `## Tech Stack` 展示表、完成 prod 桥接机发布前只读分叉核查；完成新角色「纯毛绒小兔子（`rabbit`）」Phase 1 定妆概念/规范、Phase 2A `static`、Phase 2B `idle` 与 Phase 2C-1 正交 4 方向蹦跳移动（16 帧）验收并入仓。
- [2026-11-30](./2026-11-30.md) — 对标 2D 概念图将 3 个 3D Voxel 宝宝头部重构为圆润「馒头型」穹顶头（含细化 5 瓣红花），并完成角色去脏提亮（关闭体素自接收阴影 + 柔化冷暖补光）与默认高清 MSAA 抗锯齿 + 去噪 `640×360` 像素轮廓升级。
- [2026-11-29](./2026-11-29.md) — 写入 OpenClaw 开发与生产发布规范并建立 `docs/progress/` 日志机制；完成 OC Kindergarten Playable 3D 教室（含组合 2 升级：3 个 Voxel 体素轮式宝宝 `.glb`、零分配 60Hz 物理内核、像素化 1px 描边 3D 渲染管线、首页 `2D / 3D` 切换及 WASD+Space 访客漫游），并沉淀 Zig WASM 迁移备忘与 3D 去锯齿视觉优化备忘文档。
