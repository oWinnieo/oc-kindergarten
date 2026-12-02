# OC Kindergarten 项目开发与发布规范（AGENTS Rules）

本文件为 `oc-kindergarten` 项目根目录常驻规则，依据 `oc-workspace/openclaw-workspace` 中的《OpenClaw 开发与生产发布脚本说明》（核查日期：2026-07-23）并结合本项目实际服务器目录整理而成。

> **核心总则（强制）**
> - 后续**所有开发工作**，以及**更新规范、文档、配置等项目相关文件**，均必须遵循本规范。
> - **默认一律在服务器上更新**：通过 `ssh rococo-oc-workplace` 登录 dev 环境进行开发、提交与推送；通过 `ssh rococo-root` 登录 prod 桥接环境进行生产发布。
> - **本机发起的远端编辑**：遵循本文 2.6 的 SSH 原地编辑流程。长期开发可使用文件工具和终端都在开发机上的 Remote-SSH 工作区。
> - **本地仓库仅作只读同步/查看**（通过 `git pull` 同步服务器已推送内容），不得跳过服务器流程直接从本地推送覆盖。
> - **遇到特殊情况须先向用户确认再操作**（例如：服务器目录结构与规范不符、remote 认证异常、分支分叉、需修改非 git 管理的本地工作区文件等）。

---

## 1. 整体架构与双机职责隔离

开发与生产发布脚本按职责分布在两台服务器上，不得混用：

```text
rococo-oc-workplace（dev，user: openclaw）
  开发、提交并推送 dev 仓库
        ↓
GitHub：oc-workspace/<repo>
        ↓
rococo-root（prod 桥接，user: root）
  在隔离目录检出 dev 仓库，创建或更新 prod 仓库
        ↓
GitHub：oWinnieo/<repo>
```

| 服务器 | SSH 名称 | 登录用户 | 主要职责 |
|---|---|---|---|
| OpenClaw 开发工作服务器 | `rococo-oc-workplace` | `openclaw` | 创建项目、创建 dev 仓库、日常开发/文档/规范更新、提交与推送 |
| 生产发布桥接服务器 | `rococo-root` | `root` | 从 dev 仓库隔离检出，通过 PR 流程发布到 prod 仓库 |

---

## 2. 开发工作服务器（`rococo-oc-workplace`）

### 2.1 服务器与目录

```bash
ssh rococo-oc-workplace
```

- 通用项目根目录：`/work/oc-projects`
- **本项目 `oc-kindergarten` 实际 dev 仓库目录**：
  ```text
  /work/oc-projects/oc-kindergarten/dev
  ```
  - 对应远端：`origin` → `git@github.com-oc-workspace-write:oc-workspace/oc-kindergarten.git`
  - 同级的 `/work/oc-projects/oc-kindergarten/prod` 指向 `oWinnieo/oc-kindergarten`，不属于 dev 日常推送目标，请勿在其中执行 dev 开发或 `oc-push`。

### 2.2 已安装命令

| 命令 | 实际路径 | 作用 |
|---|---|---|
| `oc-create-repo` | `/home/openclaw/bin/oc-create-repo` | 用当前目录名在 `oc-workspace` 下创建 private 仓库，初始化 Git、提交并推送 `main` |
| `oc-push` | `/home/openclaw/bin/oc-push` | 添加全部变更（`git add -A`）、按需提交，并推送当前分支到 upstream |

开发工作服务器上没有安装 `oc-prod-*` 命令。

### 2.3 创建新项目并首次推送

假设新项目目录已位于 `/work/oc-projects/<repo>` 并写入文件：

```bash
ssh rococo-oc-workplace

cd /work/oc-projects/<repo>
source ~/.profile
oc-create-repo
```

`oc-create-repo` 会校验当前目录位于 `/work/oc-projects` 下、以目录名在 `oc-workspace` 下创建同名 private 仓库、初始化本地 Git、提交当前内容、设置 `main` 与 `origin` 并通过 SSH 推送。

### 2.4 后续日常提交与推送

```bash
ssh rococo-oc-workplace

cd /work/oc-projects/oc-kindergarten/dev
source ~/.profile
oc-push "提交说明"
```

- 不传提交信息时默认使用 `Update project`。
- `oc-push` 执行：`git add -A` → 有变更时创建 commit → 推送当前分支到对应 upstream。

### 2.5 每日进度日志必检（强制）

凡使用本流程维护的开发仓库，每个自然日都必须使用 `docs/progress/YYYY-MM-DD.md` 记录当天进度；**同一天的后续工作继续追加到同一个文件，不得为同一天创建多份日志**。

**当天最后一次推送前，必须完成以下检查：**

1. 创建或更新当天的 `docs/progress/YYYY-MM-DD.md`。
2. 更新 `docs/progress/README.md` 中的“当前日志”索引，加入当天日志链接和摘要。
3. 日志至少记录当天的：范围、关键决策、完成内容、提交、测试/构建结果、部署证据、阻塞点和下一步行动（未发生的项目可省略）。
4. 运行 `git status --short` 和 `git diff --check`，确认当天日志及 README 索引已经包含在待推送提交中且无空白格式错误。
5. 日志严禁记录密码、API Key、授权码、cookie、数据库连接串、完整用户数据、`ockg_rt_...` 凭证或其他敏感信息。

`oc-push` 不会自动生成进度日志，执行提交和推送的人必须自行完成上述必检项。若推送后才发现当天日志遗漏，必须在当天立即补充日志与 README 索引并追加文档提交推送到同一远程分支，不得拖延到下一天。

### 2.6 服务器端原地编辑（强制）

从本机工作区操作时，先确认目标是 `rococo-oc-workplace:/work/oc-projects/oc-kindergarten/dev`，再按通用规范在开发机原地编辑。[《服务器端原地开发与 AI Agent 远程编辑操作规范》](https://github.com/oc-workspace/openclaw-workspace/blob/main/docs/server-side-agent-editing-standard.md)提供完整命令示例。

- 新建或整写文件使用 SSH 标准输入和带单引号定界符的 Here-Doc。新建时用 `set -C` 防止覆盖已有文件。
- 局部修改使用开发机已安装的 `node -`。旧文本块必须恰好匹配一次，匹配缺失或重复时退出。小范围跨文件改动通过 SSH 向远端 `git apply` 传入补丁，先执行 `git apply --check`。
- 长期开发可通过 Remote-SSH 打开上面的开发机目录，先确认文件编辑工具和终端都在同一个远端仓库中工作。
- 禁止在本地仓库、`scratch/` 或临时目录先写源码、文档、配置或补丁，再通过 `scp` 或 `rsync` 传到服务器。本地镜像用 `git pull --ff-only` 同步。
- 执行 `oc-push` 前核对 `git status --short` 和 `git diff --check`。发现来源不明或其他会话的未提交改动时先确认范围，避免 `git add -A` 把它们一起提交。

---

## 3. 生产发布桥接服务器（`rococo-root`）

### 3.1 服务器与隔离目录

```bash
ssh rococo-root
```

- 隔离发布根目录：`/opt/docker/for-oc-dev2prod`
- 本项目隔离检出路径：
  ```text
  /opt/docker/for-oc-dev2prod/oc-kindergarten
  ```
  远端关系：
  ```text
  origin → oc-workspace/oc-kindergarten
  prod   → oWinnieo/oc-kindergarten
  ```
- `/work/oc-projects` 不在此服务器上。

### 3.2 已安装命令

| 命令 | 实际路径 | 作用 |
|---|---|---|
| `oc-prod-clone` | `/usr/local/bin/oc-prod-clone` | 把 dev 仓库克隆到隔离目录，并添加 `prod` remote |
| `oc-prod-create-repo` | `/usr/local/bin/oc-prod-create-repo` | 在 `oWinnieo` 下创建 prod 仓库并配置可写 deploy key |
| `oc-prod-init` | `/usr/local/bin/oc-prod-init` | 首次把 dev 的 `main` 和 tags 推送到空的 prod 仓库 |
| `oc-prod-release` | `/usr/local/bin/oc-prod-release` | 更新 dev 的 `main`/tags，创建 `release/YYYY-MM-DD-HHMMSS` 分支推送到 prod 并输出 PR 地址 |

生产桥接服务器上没有安装 `oc-create-repo` 和 `oc-push`。

### 3.3 按仓库状态选择发布命令

1. **首次建立隔离检出**：
   ```bash
   ssh rococo-root
   cd /opt/docker/for-oc-dev2prod
   source ~/.profile
   oc-prod-clone <repo>
   ```
2. **情况 A：prod 仓库不存在**：
   ```bash
   cd /opt/docker/for-oc-dev2prod/<repo>
   source ~/.profile
   oc-prod-create-repo
   oc-prod-init
   ```
3. **情况 B：prod 仓库已存在但为空仓库**：
   ```bash
   cd /opt/docker/for-oc-dev2prod/<repo>
   source ~/.profile
   oc-prod-init
   ```
4. **情况 C：prod 已有 `main` 和代码（日常正式发布）**：
   ```bash
   cd /opt/docker/for-oc-dev2prod/oc-kindergarten
   source ~/.profile
   oc-prod-release "Release YYYY-MM-DD"
   ```
   - `oc-prod-release` **不会**直接覆盖 `prod/main`，而是推送 `release/YYYY-MM-DD-HHMMSS` 分支并输出 GitHub PR 创建地址；发布后必须在 GitHub 检查差异并合并 PR。

### 3.4 本项目发布前特别注意

核查记录显示 `/opt/docker/for-oc-dev2prod/oc-kindergarten` 的本地 `main` 曾存在相对 `origin/main` 超前/分叉提交。正式发布前必须先执行只读核查，确认差异来源并经用户确认后再处理，避免将仅存在于桥接机上的提交意外发布到 prod：

```bash
cd /opt/docker/for-oc-dev2prod/oc-kindergarten
git status --short --branch
git log --oneline origin/main..main
```

---

## 4. 安全注意事项与发布前检查

### 4.1 凭证与敏感信息红线

- 严禁在聊天、Markdown、代码仓库、进度日志或提交历史中写入 GitHub PAT、数据库密码、NextAuth/Admin Secret、API Key、cookie、数据库连接串或 `ockg_rt_...` 凭证明文。
- 若 GitHub token 曾被完整粘贴到聊天或文档中，视同已泄露：立即撤销旧 token → 创建最小权限新 token → 更新服务器配置 → 不写入任何文档。
- 生产桥接机 token 文件 `/root/.config/oc-prod/github-token` 须保持所有者 `root`、权限 `chmod 600`。

### 4.2 发布前必检清单

执行 `oc-prod-init` 或 `oc-prod-release` 前必须确认：

```bash
git status --short --branch
git remote -v
```

- 工作区干净，无未提交改动。
- 当前目录位于 `/opt/docker/for-oc-dev2prod/<repo>`。
- `origin` 指向 `oc-workspace/<repo>`，`prod` 指向 `oWinnieo/<repo>`。
- 发布分支与提交内容符合预期（未混入意外本地提交）。

---

## 5. 快速命令清单与关联运维文档

### 开发侧（`rococo-oc-workplace`）

```bash
ssh rococo-oc-workplace
cd /work/oc-projects/oc-kindergarten/dev
source ~/.profile

# 当天最后一次推送前：更新 docs/progress/YYYY-MM-DD.md 和 docs/progress/README.md
git status --short
git diff --check

# 提交并推送到 dev 仓库
oc-push "提交说明"
```

### 生产发布侧（`rococo-root`）

```bash
ssh rococo-root
cd /opt/docker/for-oc-dev2prod/oc-kindergarten
source ~/.profile

git status --short --branch
git remote -v
oc-prod-release "Release YYYY-MM-DD"
```

### 关联项目运维文档

- 环境隔离、容器部署、数据库迁移与验收详见 [`docs/operations.md`](docs/operations.md)。
- dev 到 prod 内测用户迁移详见 [`docs/dev-to-prod-user-migration.md`](docs/dev-to-prod-user-migration.md)。
