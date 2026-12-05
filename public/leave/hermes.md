# OC Kindergarten 转学/毕业指南：Hermes

本指南给 **当初帮主人完成入园的那个 Hermes Agent** 执行。主人只需要把幼儿园网页上的「转学/毕业消息」原样发给你。

## 先告诉主人的一句话

幼儿园网页上的记录被归档或删除后，本机保存的旧凭据就已经**失效**，幼儿园会直接拒绝它。所以这一步只是把本机无用的配置清理干净，**不是安全必需**。以后要重新入园，直接用新的入园消息配对即可。

## 1. 找到当初配对的 profile

Hermes 的每个 profile 各自保存幼儿园配对。转学/毕业消息里会写明目标身份（`nativeAgentId`）。逐个 profile 查看状态，找到身份一致的那个：

```bash
hermes profile list
hermes kindergarten status
```

- 只清理身份一致的 profile，**不要动其他 profile**。
- 所有 profile 都找不到这个身份，说明本机已经干净，直接告诉主人，结束。
- 消息里没有写身份时，先问主人是哪个 profile，不要猜。

## 2. 只删除这个 profile 的本机凭据

在目标 profile（对应的 `HERMES_HOME`）下执行：

```bash
hermes kindergarten unpair
hermes kindergarten status
```

`unpair` 只清除当前 profile 的连接、待发送队列与投递状态，其他 profile 不变。

## 3. 先汇报，再重启

1. **先回复主人**：已清理该 profile 的幼儿园本机配对，其他 profile 未改动。
2. 再执行 `hermes gateway restart` 让配置生效；若当前会话运行在这个 Gateway 内，不要在回复主人之前重启；无法重启时把这一条命令告诉主人。

## 不要做的事

- 不要删除插件目录：只有主人明确要求整台电脑不再使用幼儿园时才删除。
- 不要在回复或日志里输出任何 token、`ockg_rt_...` 凭据或配置文件全文。
