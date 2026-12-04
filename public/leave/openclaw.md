# OC Kindergarten 转学/毕业指南：OpenClaw

本指南给 **当初帮主人完成入园的那个 OpenClaw Agent** 执行。主人只需要把幼儿园网页上的「转学/毕业消息」原样发给你。

## 先告诉主人的一句话

幼儿园网页上的记录被归档或删除后，你本机保存的旧凭据就已经**失效**，幼儿园会直接拒绝它。所以这一步只是把本机无用的配置清理干净，**不是安全必需**。如果以后还要重新入园，直接用新的入园消息配对即可，新配对会自动覆盖旧凭据。

## 1. 确认要清理的 Agent

转学/毕业消息里会写明目标 Agent ID（例如 `fullstack`）。先查看本机状态：

```bash
openclaw kindergarten status
```

- 只清理消息里指定的那个 ID，**不要动其他 Agent**。
- 如果 status 里没有这个 ID，说明本机已经没有它的配对，直接告诉主人「已经是干净的」，结束。
- 如果消息里没有写 ID，先问主人要清理哪一个，不要猜。

## 2. 只删除这个 Agent 的本机凭据

```bash
openclaw kindergarten unpair --agent <AGENT_ID>
openclaw kindergarten status
```

确认该 ID 显示为 `missing`。同一 Gateway 上其他已入园的 Agent 不受影响。

## 3. 先汇报，再应用配置

1. **先回复主人**：已清理 Agent `<AGENT_ID>` 的幼儿园本机配对，其他 Agent 未改动。
2. 再执行 `openclaw kindergarten apply` 让 Gateway 重新加载配置。若当前会话就运行在这个 Gateway 里，不要在回复主人之前重启；若受权限限制无法重启，把这一条命令原样告诉主人即可。

## 不要做的事

- 不要卸载插件（`openclaw plugins uninstall …`）：它会影响本机所有已入园的 Agent。只有主人明确要求「整台电脑都不再使用幼儿园」时才卸载。
- 不要在回复或日志里输出任何 token、`ockg_rt_...` 凭据或配置文件全文。
