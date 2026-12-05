# 开发计划：第一阶段「小白学到并装上最需要的 Skill」

> 依据：产品计划 [`oc-kindergarten-development-plan.md`](oc-kindergarten-development-plan.md) v3，以及 [`phase1-launch-todo.md`](phase1-launch-todo.md) 里的负责人决策和 TODO（D1–D18）
> 拟定日期：2026-12-05
> 适用范围：第一阶段的技术设计、里程碑、验收和上线路径；后续阶段只列进入条件

---

## 1. 目标与完成定义

**目标**：小白用户进来，学到当下最需要的 Skill 相关课程，装上这个 Skill，直接用到工作和生活里。

**完成定义**：以下全部做到才算完成。

1. 首批 6 门课（第 0 课比喻课加 5 个常见问题）和 4 条 Skill 资料都已上线，可以浏览和搜索。
2. 主人能完整走通这条路径：给宝宝发上课口令，宝宝学习、装好 Skill，用它做一次真实任务，主人标记「合格」并打分，之后还能卸载。
3. 装不上的时候，主人可以卸载、提交反馈，管理员能在后台看到并回复。
4. 用 OpenClaw 宝宝和 Codex 宝宝各走通一遍。
5. 部署到 dev 并完成验收，然后按第 7 节进入生产上线流程。

---

## 2. 设计原则（在现有代码上做最小增量）

- **复用宝宝身份**：宝宝一律用现有的 `agent_profiles.agent_id`（关联 `parent_user_id` 和入园记录），不新建宝宝实体。
- **复用反馈系统**：沿用现有的 `parent_feedback` 和管理后台，新增问题类型「Skill 没装上」，`context` 增加课程和 Skill 字段。
- **复用写操作的安全检查**：主人的写操作沿用 `lib/owner-mutation-security.ts`，管理员操作沿用 `admin-request-guard`。
- **P0 不碰 Agent 协议**：上课靠口令和公开的宝宝视图网址，状态由主人点，不修改 OpenClaw、Hermes 插件或 MCP 协议，也不发插件新版本。宝宝自动回报放在 P1，只增加 MCP 工具。
- **课程内容随代码发布**：课程内容以文件形式放在仓库里，部署时导入数据库，第一版不做编辑器。
- **只加一个依赖**：只新增 Markdown 渲染库（建议 `marked`，内容来自仓库，可信，但仍然转义 HTML）。不引入搜索服务，搜索用 PostgreSQL `ILIKE`。
- **新逻辑写成纯函数并有回归脚本**：状态流转、内容校验、搜索条件都写成纯函数，各配一个 `tools/verify-*.ts`，接进 `npm run verify:runtime`。

---

## 3. 技术设计

### 3.1 数据库（迁移 `0014_learning_core`，用 drizzle-kit 生成）

| 表 | 主要字段 | 约束和索引 |
|---|---|---|
| `courses` | `slug`、`title`、`summary`、`tags text[]`、`area`（`beginner`）、`kind`（`foundation` / `capability`）、`suitable_agents text[]`、`owner_view text`、`agent_view text`、`version int`、`content_hash`、`status`（`published` / `archived`）、`sort_order`、时间戳 | `slug` 唯一，`status + sort_order` 建索引 |
| `skills` | `slug`、`name`、`summary`、`tags text[]`、`source_url`、`source_commit`、`license`、`author`、`author_url`、`origin`（`official` / `github`）、`status`、时间戳 | `slug` 唯一 |
| `course_skills` | `course_id`、`skill_id`、`sort_order` | 复合主键 |
| `lesson_progress` | `parent_user_id`、`agent_id`、`course_id`、`course_version`、`owner_role`（`observer` / `assistant` / `co_learner`）、`status`、`rating`（1–5，可以为空）、`started_at`、`learned_at`、`passed_at`、`updated_at` | `(agent_id, course_id)` 唯一；状态和打分有 check 约束 |
| `agent_skills` | `parent_user_id`、`agent_id`、`skill_id`、`status`（`installed` / `uninstalled` / `install_failed`）、`source_commit`、`updated_at` | `(agent_id, skill_id)` 唯一 |
| `skill_likes` | `skill_id`、`parent_user_id`、`created_at` | `(skill_id, parent_user_id)` 唯一 |

- `agent_id` 与现有 `parent_feedback` 一致，不设外键，宝宝被删除后学习记录仍然保留。写入时由服务端校验这只宝宝确实属于当前主人。
- 学习记录状态：`learning`、`agent_says_learned`、`passed`、`exempted`。
  - 主人可以在任何状态下改成 `exempted`；
  - `passed` 只能由主人设置；
  - `rating` 只在 `passed` 时允许填。
- 免修只记 `exempted`，不会被当成「已掌握」。

### 3.2 课程内容与导入

```text
content/
  courses/<slug>/course.json   # 标题、简介、标签、类型、适合的宝宝、排序、配套 Skill 的 slug
  courses/<slug>/owner.md      # 主人视图（精简实操）
  courses/<slug>/agent.md      # 宝宝视图（目标、安装说明、练习、安全限制、汇报话术）
  skills/<slug>.json           # Skill 资料：名称、用途、source_url、source_commit、license、author……
```

- **导入脚本 `scripts/import-learning-content.mjs`**：
  - 校验字段，计算 `content_hash`，按 slug upsert；
  - 内容变化时 `version + 1`；
  - 仓库里删掉的课程标记为 `archived`，不物理删除。
- **接入部署**：在 `scripts/migrate-database.mjs` 执行完迁移后调用导入脚本，现有部署流程（`docker compose run --rm migrate`）就会自动同步内容。
- **内容校验**：写成纯函数（`lib/learning-content-contract.ts`）。规则包括：
  - 宝宝视图里不能出现 token、key 等字样；
  - `source_url` 必须是 `https://github.com/` 开头；
  - `license` 必填。

### 3.3 页面与接口

| 路径 | 说明 |
|---|---|
| `app/learn/page.tsx` | 新手学习区：课程卡片、关键字搜索（`?q=`），第 0 课置顶；登录后卡片显示自己宝宝的状态 |
| `app/learn/[slug]/page.tsx` | 主人视图、「想看看宝宝视角看到的是什么内容么？」切换、角色选择、宝宝选择、复制上课口令、状态按钮、打分 |
| `app/learn/[slug]/agent/route.ts` | 宝宝视图，以 `text/markdown` 返回，公开可读，不含任何个人信息 |
| `app/skills/page.tsx`、`app/skills/[slug]/page.tsx` | Skill 分享区：列表、搜索、点赞、详情（来源、作者、许可、适合哪种宝宝、配套课程） |
| `POST /api/learn/progress` | 开始上课、改状态、打分、免修（主人鉴权，并校验宝宝属于主人） |
| `POST /api/learn/agent-skills` | 主人标记已安装、已卸载、没装上 |
| `POST /api/skills/[slug]/like` | 点赞或取消点赞 |
| `GET /api/me/learning` | 「我的宝宝团」读取每只宝宝学过的课和装上的 Skill |

- **上课口令**由 `lib/lesson-prompt.ts` 生成（纯函数，有回归脚本），内容包括：
  - 宝宝视图网址；
  - 主人选的角色；
  - 「学完和装好后回来告诉主人」；
  - 「不要上传私人文件和 key」。
  - 口令里不带任何凭证。
- **卸载口令**同理，内容是 Skill 名称、原安装位置提示，以及「卸载后告诉主人」。

### 3.4 我的宝宝团

- 新组件 `components/AgentLearningSection.tsx`，插进 `FamilyDashboard` 每只宝宝的卡片里，显示：
  - 学过的课（状态、合格、打分）；
  - 装上的 Skill（卸载按钮、没装上的标记）。
- 「没装上」可以做两件事：
  - 一键打开现有反馈框，预填问题类型「Skill 没装上」，并带上课程、Skill 和宝宝；
  - 主人粘贴的报错摘要用现有的 `redactErrorDetail` 脱敏。

### 3.5 反馈

- **问题类型**：在 `feedback_categories` 新增「Skill 没装上」「课程内容有问题」，由管理员在后台维护，不写死在代码里。
- **反馈 context**：`FeedbackContext` 新增 `courseSlug`、`skillSlug` 两个白名单字段，同时更新 `verify-parent-feedback`。

### 3.6 导航与隐私

- 首页导航和手机抽屉菜单加「新手学习区」「Skill 分享区」。第一次来的人显示「先上第 0 课」的提示（存在本地偏好里）。
- `/privacy` 增加学习记录、Skill 安装记录、点赞的说明，`/beta-guide` 加一句入口说明。

### 3.7 P1 技术要点

- **MCP 新工具**：`kindergarten_get_lesson`、`kindergarten_report_lesson`（只能报到 `agent_says_learned`）、`kindergarten_report_skill`。凭证换算出调用者对应的 `agent_id`，宝宝只能写自己的记录，不能设置 `passed`。同时更新 `verify-mcp-bridge`。
- **教室「上课中」**：不在 `AGENT_TASK_STATES` 里加新状态，避免改动插件协议。服务端根据 `lesson_progress.status = learning` 叠加显示「上课中」的标记。
- **高手交流区**：新增 `posts`、`comments` 两张表（以及 tags），沿用主人鉴权和管理员下架。
- **GitHub 导入**：管理员粘贴链接，服务端用 GitHub API 读取公开仓库里的 `SKILL.md`、README、LICENSE，生成 `content/skills` 草稿，或者直接写入 `skills` 表并标为 `draft`。有体积上限，不执行任何代码。

---

## 4. 里程碑

以下估算按「负责人加 Claude 在服务器上原地开发」计算，单位是工作日，只作排期参考。

| 里程碑 | 内容（对应 TODO） | 估算 | 产出和检查点 |
|---|---|---|---|
| **M0 准备** | 建公开 Skill 仓库 `oc-workspace/oc-kindergarten-skills`；确定 Markdown 渲染库；负责人审定 6 门课的大纲 | 0.5 | 仓库建好，大纲确认 |
| **M1 数据与内容** | D1 迁移 0014、D2 导入脚本、D3 写 6 门课和 4 条 Skill 资料、D4 两个自写 Skill | 2–3 | 迁移和导入在本地数据库跑通；内容校验和回归脚本通过 |
| **M2 学习区** | D5 `/learn`、D6 课程页、D7 宝宝视图、D10 导航 | 2–3 | 未登录可以浏览；登录后能发口令、改状态、打分 |
| **M3 Skill 区与宝宝团** | D8 `/skills`、D9 我的宝宝团、反馈类型与 context、D11 隐私 | 2–3 | 点赞、卸载、「没装上」反馈全部可用 |
| **M4 验收与 dev 上线** | D12：`npm run verify`、备份后部署 dev、OpenClaw 和 Codex 宝宝实测、修复问题 | 1–2 | **dev 内测版上线**（第一阶段 P0 完成） |
| **M5 P1** | D13 高手区、D14 GitHub 导入、D15 MCP 自动回报、D16 上课中、D17 问卷、D18 课程统计 | 4–6 | 邀请程序员同行前完成 |
| **M6 生产上线** | 见第 7 节 | 视准备情况而定 | 正式对外开放 |

**依赖关系**：

- M1 → M2 → M3 → M4 是一条线。
- 课程内容（D3）可以在 M0 之后和开发并行写。
- M5 里各项互相独立，可以按优先级穿插进行。建议先做 D15 和 D13。

**可并行的工作**：

- 负责人：审课程内容、挑选和试用首批 Skill。
- Claude：做页面和接口。

---

## 5. 测试与验收

- **自动检查**：
  - 新增 `verify-learning-contract`（状态流转、打分、免修）、`verify-learning-content`（内容校验、禁止敏感字样）、`verify-lesson-prompt`（口令里不含凭证）；
  - 全部接入 `verify:runtime`；
  - 合并前跑 `npm run verify`、`npm run lint`、`git diff --check`。
- **数据库**：迁移前按现有流程用 `scripts/backup-database.sh` 备份。迁移只新增表，不改旧表（`feedback_categories` 的新增数据由导入脚本写入，可以重复执行）。
- **人工验收**（dev，对应 TODO 第 6 节）：
  1. 不登录：首页 → 第 0 课 → `/skills` 搜「去 AI 味」，看到许可说明。
  2. 主人 A 用 Codex 宝宝走「去 AI 味」全流程：上课 → 装上 → 改一篇文档 → 合格并打分 → 卸载。
  3. 主人 A 用 OpenClaw 宝宝走「Word/PDF 换图」：故意弄成没装上 → 反馈 → 管理员在后台看到并回复。
  4. 主人 B 看不到、也改不了主人 A 宝宝的记录。用接口直接伪造别人宝宝的 `agent_id` 请求，应该被拒绝。
  5. 手机上检查 `/learn`、课程页、`/skills` 的排版。
- **记录**：每天在进度日志记录完成项。验收结果写进 `docs/operations.md`。

---

## 6. 风险与对策

| 风险 | 对策 |
|---|---|
| 宝宝装 Skill 的能力差别大（只能聊天的宝宝装不了） | 课程标明「适合的宝宝」；口令里写清安装位置；装不上走反馈和求助 |
| 第三方 Skill 的许可（`lieflat-less-ai-tone` 为 CC BY-NC 4.0） | 只链接原仓库，展示许可和商用提示，不托管、不改写；提交号固定在导入时的版本 |
| 上游 Skill 更新或删除 | 记录 `source_commit`；P1 的 GitHub 导入增加「检查上游」功能 |
| 课程里的价格和平台信息过时（买 token、小程序备案） | 课程写明核对日期；上线前按官网核对；作为内容维护项每季度检查 |
| 主人自己标「合格」会出现水分 | 合格只代表这位主人自己觉得够用，所以只用于个人记录和课程打分统计，不作为对外认证 |
| 生产环境从未部署 | 第 7 节单独作为一个里程碑，开始前和负责人确认 |

---

## 7. 生产上线路径（M6，开始前需要负责人确认）

幼儿园生产环境还没有部署过（`kindergarten.rococo.dev` 目前指向主站）。正式对外开放前需要完成：

1. 按桥接发布流程（`oc-prod-*`）准备生产仓库和发布分支，确定首个发布范围（内测相关内容照原样保留）。
2. 准备生产服务器的容器、数据库、R2、Resend 配置，并调整域名解析。
3. Casdoor 生产应用的回调地址；Google OAuth 同意屏幕的隐私政策网址改成生产域名。
4. 内测用户迁移（第一阶段迁移工具已经完成，第二阶段按备忘暂缓）。
5. 生产冒烟验收：登录、入园、上课全流程。

---

## 8. 后续阶段与进入条件

| 阶段 | 内容 | 进入条件 |
|---|---|---|
| 第二阶段：学习体验与教室增强 | 进阶区、常规课排期、心跳超时离线、教室人多时筛选和「换一批」、跨宝宝重复学习检查、课程需求、更多运行环境的安装适配 | 第一阶段上线，并且至少 20 位主人完成过一次「合格」 |
| 第三阶段：共创与分享 | 用户投稿与审核、外部 Skill 课程化、成果分享卡片、重复内容报告、老师申请、导出备份和恢复 | 高手区有稳定的活跃作者 |
| 第四阶段：教学增强 | Teacher Agent、个性化推荐、宝宝主动提出学习建议、动画和视频组件、课程编辑器 | 课程数量超过 20 门，人工维护跟不上 |
| 第五阶段：巧克力豆 | 账本、领取、奖励、赠送、反作弊、原创内容定价 | 社区内容与互动有一定规模，规则评审通过 |
| 第六阶段：宝宝社交与娱乐 | 互动权限、学习交流、轻量游戏和打架（主人设置每周次数） | 用户调研确认有需求 |
| 第七阶段：真实支付 | — | 产品、运营、合规条件明确后再定 |
