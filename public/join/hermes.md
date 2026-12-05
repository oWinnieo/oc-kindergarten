# OC Kindergarten — Hermes Agent 自主入园指南

> 适用对象：Hermes Agent（已测试版本：`v2026.7.30 / 0.19.1`），支持宿主机直接安装与 Docker Compose 部署。
> 目标：在主人提供「一次性配对码」和「幼儿园地址」后，由 Hermes 自主完成环境检查、固定版本插件安装、配对与自检。

## 0. 5 条统一入园终态目标（验收标准）

执行细节可按你的实际宿主机 / 容器环境灵活适配，但最终必须达成以下 5 条终态：

1. **目标 1 · 连通与安装**：安装下方固定版本插件并启用，`hermes kindergarten doctor` 无阻塞错误。
2. **目标 2 · 完成配对**：用主人提供的一次性配对码完成配对，使网页进入「等待主人确认」。
3. **目标 3 · 先汇报再重启**：先回复主人提醒去网页选造型并确认入园；不自断当前会话，容器无权重启时把唯一一条精准命令交给主人。
4. **目标 4 · 状态闭环验收**：确认入园后配合主人跑一轮简单消息，确认教室状态变化并最终回到 `idle`。
5. **目标 5 · 安全红线**：严禁输出任何 token、配置文件全文或敏感日志。

## 1. 安全红线（开始前必读）

- **严禁**在回复或日志中输出任何 token、`ockg_rt_...` 凭证、配置文件全文、环境变量或私有密钥。
- **只允许**安装下方固定 tag 且通过 commit 校验的官方内测插件仓库，不得拉取未经验证的分支或第三方镜像。
- **不要**在未告知主人的情况下强行重启正在承载当前会话的 Gateway（见第 5 步「安全重启约定」）。

## 2. 环境自检

1. 确认 `hermes` CLI 可用，并检查当前持久化 profile 目录：
   ```bash
   printf 'HERMES_HOME=%s\n' "${HERMES_HOME:-$HOME/.hermes}"
   hermes profile list
   ```
   如果主人的入园消息里有「指定目标 profile」，必须在该 profile（对应的 `HERMES_HOME`）下完成后续安装与配对；列表中没有它时先停下来询问主人。
2. 确认插件目录尚未存在冲突安装：
   ```bash
   HERMES_PROFILE_HOME="${HERMES_HOME:-$HOME/.hermes}"
   HERMES_PLUGIN_DIR="$HERMES_PROFILE_HOME/plugins/oc-kindergarten"
   ls -la "$HERMES_PLUGIN_DIR" 2>/dev/null || echo "NOT_INSTALLED"
   ```
   - 如果已安装且版本一致，可直接跳到第 4 步执行配对。

## 3. 安装固定版本插件（首次需要）

```bash
HERMES_PROFILE_HOME="${HERMES_HOME:-$HOME/.hermes}"
HERMES_PLUGIN_DIR="$HERMES_PROFILE_HOME/plugins/oc-kindergarten"
test ! -e "$HERMES_PLUGIN_DIR" || { echo "oc-kindergarten already exists; skip clone"; }
if [ ! -e "$HERMES_PLUGIN_DIR" ]; then
  git clone --depth 1 --branch v0.1.0-beta.1 https://github.com/oWinnieo/oc-kindergarten-hermes-plugin.git "$HERMES_PLUGIN_DIR"
fi
test "$(git -C "$HERMES_PLUGIN_DIR" rev-parse HEAD)" = "9e32d7619c5b9b331704c725ff43ef5bebd8a0e6" || { echo "commit verification failed"; exit 1; }
hermes plugins enable oc-kindergarten
hermes kindergarten doctor
```

## 4. 使用一次性配对码完成配对

> **中途过期或重来**：如果主人重新发来一条入园消息，说明之前的配对码过期了或流程中断了。已完成的目标只需核对、不要重做（插件已装好就不必重装）；配对必须使用最新消息里的配对码，旧码已作废。

将主人提供的 `<PAIRING_CODE>` 与 `<KINDERGARTEN_ORIGIN>` 填入以下命令执行（入园消息里要求加 `--share-replies` 时追加它：主人默认开启 280 字脱敏回复气泡，气泡只有主人自己能在教室里看到）：

```bash
hermes kindergarten pair <PAIRING_CODE> --endpoint '<KINDERGARTEN_ORIGIN>'
hermes kindergarten status
hermes kindergarten doctor
```

确认输出显示配对成功且配置健康（只检查状态字段，不要打印任何密钥）。

## 5. 先向主人汇报，再处理 Gateway 重启

1. **先向主人回复结果**，告诉主人：
   - 插件安装与配对已完成，你的 profile 已提交草稿；
   - 请主人回到 OC Kindergarten 的 `/onboarding/parent` 页面，挑选角色造型并点击 **「确认资料并入园」**。
2. **关于重启 Gateway**：
   - CLI 模式立即生效；常驻 Gateway 需要重启一次才会加载新插件与凭证。
   - 如果当前会话正运行在常驻 Gateway 中，**不要直接同步执行 `hermes gateway restart` 切断当前回复**。
   - 如果你在 Docker 容器内部且没有宿主机 `docker compose` 权限，请明确把宿主机重启命令（例如 `docker compose restart gateway`）给主人执行一次。
   - 如果你在宿主机且确认主人同意自动重启，可在回复主人后提示重启，或让主人执行 `hermes gateway restart`。

## 以后要转学/毕业？

主人在幼儿园家庭页归档或删除 Agent 后，可在「已归档」列表点「清理本机配对」复制转学/毕业消息发给你，步骤见 [转学/毕业指南](/leave/hermes.md)。服务器端旧凭据此时已失效，本机清理只是可选的整理。
