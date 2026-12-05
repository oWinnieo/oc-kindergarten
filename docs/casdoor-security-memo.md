# Casdoor 安全加固与第三方登录备忘

> 2026-12-05 建立。记录 Casdoor（`https://casdoor.rococo.dev`，部署在 `rococo-root:/opt/docker/rococo`）被入侵事件的处理进度，以及开放第三方登录的待办。**本文不含任何密码或密钥。**

## 1. 事件摘要（2026-06-21）

- IP `121.199.28.20`（阿里云）**直接用正确的管理员密码**登录了 `built-in/admin`，不是钻了不用登录的漏洞。当时 Casdoor 的 8000 端口直接暴露在公网、走明文 HTTP，这是密码泄露的可能途径。
- 它利用 CVE-2026-6815（「本地文件系统」存储配置的路径穿越，需要管理员权限）新建了 5 个存储配置，上传了 8 个文件，目标是 `authorized_keys` 和网页首页。文件只写进了容器内部，容器 6-28 已重建，宿主机未受影响。
- 它还读取了：用户列表（built-in、RococoOrg、DevRococo 的密码当时是**明文**存储）、`cert-built-in` 签名证书、各应用的 client secret（Rococo、DevRococo）、邮件发送配置（Resend）。OCKindergarten 的用户密码是 bcrypt 加密的，幼儿园应用是事件之后才建的，不受影响。

## 2. 已完成（2026-12-05）

- 删除 5 个可疑存储配置和 8 条上传记录（备份在 `/opt/docker/rococo/backups/casdoor-incident-20261205T070419Z/`，仅 root 可读）。
- 更换 Casdoor 数据库账号 `casdoor_admin` 的密码，同步 `casdoor-app/.env` 与 `casdoor-app/conf/app.conf`，重启后确认正常。
- 更换 `built-in/admin` 管理员密码，新密码保存在 `rococo-root:/root/.config/rococo-development/casdoor-admin-password.secret`（仅 root 可读）。
- 8000 端口改为只监听 `127.0.0.1`（nginx 通过容器内网访问，不受影响），公网直连已不通。
- 幼儿园登录改为「幼儿园风格登录框 + 小窗口登录」，见 `docs/progress/2026-12-05.md`。

## 3. 待负责人处理（按优先级）

自动化助手尝试做 3.1 时被权限拦截，所以以下都需要你本人操作，或者明确授权后再交给助手。

### 3.1 密码改为加密存储（高）

1. 登录 Casdoor 后台 →「组织」，把 `built-in`、`RococoOrg`、`DevRococo` 的「密码类型」从 `plain` 改为 `bcrypt` 并保存。
2. 已有用户不受影响：下次登录时 Casdoor 会自动把该用户的密码转成 bcrypt。
3. 从不登录的用户，明文会一直留在库里。如需立即全部转换，可以授权助手批量处理（先备份，再逐个用 bcrypt 重新计算并校验）。

### 3.2 通知用户改密码（高）

- RococoOrg（13 人）和 DevRococo（1 人）的明文密码已被读走，请通知他们修改密码，尤其是在别处用了同一个密码的人。

### 3.3 更换签名证书（高）

1. Casdoor 后台 →「证书」→ 新建（RS256，4096 位，名称如 `cert-2026-12`）。
2. 逐个应用（`oc-kindergarten`、`Rococo`、`DevRococo`、`app-built-in`）把「证书」改为新证书并保存。
3. 依次验证各站登录：幼儿园 dev、rococo.dev、devtest.rococo.dev。各站已有的登录状态不受影响，只有新登录会用新证书。
4. 都正常后删除旧的 `cert-built-in`。

### 3.4 更换应用密钥（高）

1. Casdoor 后台 →「应用」→ `Rococo` → 重新生成 Client Secret。
2. 更新 `/opt/docker/rococo/main-app/.env` 和 `/opt/docker/rococo/main-app-dev/.env` 里的 `CASDOOR_CLIENT_SECRET`。
3. 重建这两个容器：`docker compose up -d --no-build --no-deps --force-recreate main-app main-app-dev`。
4. 验证 rococo.dev 能正常登录。
5. `DevRococo` 应用目前没有站点在用，直接重新生成即可。
6. 旧备份 `/opt/docker/rococo/main-app.backup-20260619-175500/.env` 里也有旧密钥，确认不用后删除。

### 3.5 更换邮件发送密钥（中）

- 在 Resend 后台吊销旧的 API Key 并新建，再到 Casdoor 后台「提供方」→ `resend-rococo-dev` 更新。

### 3.6 确认管理员登录 IP（中）

日志里用管理员身份操作过的 IP 如下，请确认哪些是你自己的：

| IP | 日期 | 操作 |
|---|---|---|
| `116.237.107.5` / `116.237.152.153` | 2025-09，2026-06 下旬 | 大量应用、组织、用户修改 |
| `38.146.29.221` | 2026-06 到 2026-12-04 | 邀请、删除用户、改应用 |
| `152.53.55.239` | 2026-06-22 | 只登录后查看账号 |
| `101.90.17.174`、`210.22.127.66` | 2025-09 | 建应用 / 只读 |

不认识的 IP，可以在 nginx 里屏蔽 Casdoor 后台路径。

### 3.7 升级 Casdoor（中，需要排期）

- 现状：`/opt/docker/rococo/casdoor-app` 是分叉 `oWinnieo/rococo-casdoor` 的快照（2025-12），有本地未提交改动（`controllers/account.go`、`go.mod`、`conf/app.conf`、`.env`、`object/ormer-*.go` 等），前端还有一个 `casdoorfix` 补丁。
- 修复版本：有来源称 3.54.1 修复了 CVE-2026-6815，但尚未见官方公告，升级前请到 Casdoor GitHub 安全公告核实。
- 建议流程：
  1. 先提交并整理本地改动。
  2. 在分叉仓库合并上游修复版本。
  3. 用数据库副本起一个临时容器测试登录、注册、各应用回调。
  4. 备份数据库后切换。
  5. 保留旧镜像以便回滚。
- 在升级之前：不要使用「本地文件系统」存储配置，并定期检查有没有可疑的存储配置。

### 3.8 清理事件备份（低）

- `backups/casdoor-incident-*` 里有改密码前的配置文件（含旧数据库密码）。3.1 到 3.4 完成后，确认不再需要就删除。

## 4. 开放第三方登录（Google、GitHub、Gitee、B 站）

负责人决定先开放这四个。回调地址统一填 **`https://casdoor.rococo.dev/callback`**。

| 平台 | 去哪申请 | 备注 |
|---|---|---|
| GitHub | GitHub → Settings → Developer settings → OAuth Apps | 个人免费 |
| Google | Google Cloud Console → API 和服务 → OAuth 同意屏幕 + 凭据（Web 应用） | 只用 `openid`、`email`、`profile`；同意屏幕要「发布」，否则只有测试用户能登录 |
| Gitee | Gitee → 设置 → 第三方应用 | 个人免费 |
| B 站 | open.bilibili.com | 网页登录权限可能需要企业认证或审核，先确认能否申请 |

申请好之后：

1. 把各平台的应用 ID 和密钥写进 `rococo-root` 上一个只有 root 能读的文件（例如 `/root/.config/rococo-development/casdoor-oauth.env`），**不要发在聊天里或写进仓库**，再告诉助手路径。
2. 助手会在 Casdoor 建好对应的登录方式，挂到 `oc-kindergarten`（以及你希望的其他应用）上。幼儿园代码不需要改，登录小窗口里会自动出现这些按钮。
3. 已有账号的用户可以在 Casdoor「我的账户」里绑定第三方账号。没绑定就直接用第三方登录，会新建一个账号（Casdoor 不会按邮箱自动合并），引导页需要提醒「已有账号的话先登录再绑定」。

QQ 登录：QQ 互联支持个人接入，但回调域名需要工信部 ICP 备案，`rococo.dev` 和境外服务器大概率无法备案，暂不考虑。
