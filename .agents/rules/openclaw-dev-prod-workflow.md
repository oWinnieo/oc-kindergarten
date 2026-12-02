# OpenClaw 开发与生产发布规范

本规则引用并强化项目根目录 [`AGENTS.md`](../../AGENTS.md) 中的 OpenClaw 工作流要求（来源：`oc-workspace/openclaw-workspace`《OpenClaw 开发与生产发布脚本说明》）：

- **非特殊情况一律在服务器上更新**（包括功能开发、修 Bug 以及更新规范/文档/配置等所有项目相关文件）；遇到路径异常、remote 异常、分支分叉或需修改本地非仓库文件等特殊情况时，先向用户确认再操作。
- **开发侧（dev）**：通过 `ssh rococo-oc-workplace` 登录，进入 `/work/oc-projects/oc-kindergarten/dev`，加载 `source ~/.profile`，使用 `oc-push "提交说明"` 推送至 `oc-workspace/oc-kindergarten`（新项目首次建仓使用 `oc-create-repo`）。本地工作区仅通过 `git pull` 同步。开发机上不使用 `oc-prod-*`。
- **远端原地编辑（强制）**：本机发起的修改通过 SSH 和带单引号定界符的 Here-Doc 在 dev 仓库写入。局部修改用远端 `node -` 进行唯一块匹配，跨文件小补丁先在远端运行 `git apply --check`。长期开发可使用已确认文件工具与终端位于同一远端仓库的 Remote-SSH。禁止在本机起草项目文件或补丁再上传。示例见[《服务器端原地开发与 AI Agent 远程编辑操作规范》](https://github.com/oc-workspace/openclaw-workspace/blob/main/docs/server-side-agent-editing-standard.md)。
- **生产发布侧（prod）**：通过 `ssh rococo-root` 登录，进入 `/opt/docker/for-oc-dev2prod/oc-kindergarten`，加载 `source ~/.profile`，核对 `git status --short --branch` 与 `git remote -v`（确认 `origin` → `oc-workspace/oc-kindergarten`、`prod` → `oWinnieo/oc-kindergarten` 且无意外分叉）后，使用 `oc-prod-release "Release YYYY-MM-DD"` 推送发布分支并在 GitHub 检查合并 PR（新项目按状态使用 `oc-prod-clone` / `oc-prod-create-repo` / `oc-prod-init`）。生产桥接机上不使用 `oc-create-repo` / `oc-push`。
- **每日进度日志必检（强制）**：每个自然日最后一次推送前，必须创建或追加当天的 `docs/progress/YYYY-MM-DD.md`（同一天只保留一份），同步更新 `docs/progress/README.md` 的“当前日志”索引，并执行 `git status --short` 与 `git diff --check`。
- **安全红线**：严禁在代码、文档、日志或提交中记录任何 GitHub PAT、密码、API Key、cookie、数据库连接串或 `ockg_rt_...` 凭证；桥接机 `/root/.config/oc-prod/github-token` 权限保持 `600`。
