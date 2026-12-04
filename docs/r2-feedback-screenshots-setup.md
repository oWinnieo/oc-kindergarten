# 家长反馈截图：Cloudflare R2 配置步骤

「告诉老师」反馈支持两种截图方式：**上传截图**（存到 Cloudflare R2）和**添加截图链接**（家长粘贴 https 链接）。R2 没配置时，反馈功能照常可用，只是没有「上传截图」按钮。

与 winnie-world 的区别：winnie-world 用的是公开 bucket（`R2_PUBLIC_BASE_URL`），本项目的截图可能含家长隐私，所以 **bucket 保持私有**，图片只能经本站接口 `/api/feedback/screenshots/...` 查看，并且只有老师（管理员）和提交反馈的家长本人能看。因此只需要 4 个变量，不需要公开域名，也不需要配置 CORS（上传由本站服务器转发）。

> 安全红线：Access Key / Secret 只写进服务器上的 `.env`，不要贴到聊天、文档、代码或提交里。

## 1. 开通 R2

1. 登录 Cloudflare Dashboard，左侧菜单进入 **R2 Object Storage**。
2. 第一次使用需要点 **Enable R2** / 绑定付款方式（有免费额度：每月 10 GB 存储，反馈截图远用不完）。

## 2. 创建 bucket（dev 与 prod 分开）

1. R2 页面点 **Create bucket**。
2. 名称建议：dev 用 `oc-kindergarten-feedback-dev`，prod 用 `oc-kindergarten-feedback-prod`。
3. Location 选 **Automatic**，Storage class 默认 **Standard**。
4. 创建后进入 bucket 的 **Settings**：
   - **Public access / R2.dev subdomain：保持关闭（Disabled）**。
   - **Custom domains：不要绑定**。

## 3. 记下 S3 API 地址

R2 总览页右侧 **Account details** 里有 **S3 API**，形如：

```
https://<你的 Account ID>.r2.cloudflarestorage.com
```

这就是 `R2_ENDPOINT`（只要到 `.com` 为止，后面不要带 bucket 名或 `/`）。

## 4. 创建只读写这个 bucket 的 API Token

1. R2 总览页点 **Manage R2 API Tokens**（或 **API → Manage API tokens**）→ **Create API token**。
2. Token name：例如 `oc-kindergarten-feedback-dev`。
3. Permissions：选 **Object Read & Write**。
4. Specify bucket(s)：选 **Apply to specific buckets only**，只勾第 2 步建的那个 bucket。
5. TTL：可以留 Forever，或设一个到期时间（到期后需要换新 token）。
6. 点 **Create API Token**，页面会显示：
   - **Access Key ID** → `R2_ACCESS_KEY_ID`
   - **Secret Access Key** → `R2_SECRET_ACCESS_KEY`（**只显示这一次**，先保存到密码管理器）

prod 重复第 4 步，单独建一个只能访问 prod bucket 的 token。

## 5. 写入服务器 `.env`

dev（在 rococo-root 上，和开发仓库共享同一份 `.env`）：

```bash
ssh rococo-root
nano /opt/docker/oc-projects/oc-kindergarten/dev/.env
```

在文件末尾加上（换成你自己的值）：

```
R2_ENDPOINT=https://<Account ID>.r2.cloudflarestorage.com
R2_BUCKET=oc-kindergarten-feedback-dev
R2_ACCESS_KEY_ID=<Access Key ID>
R2_SECRET_ACCESS_KEY=<Secret Access Key>
```

保存后重建容器让配置生效（`.env` 只在容器创建时读取）：

```bash
cd /opt/docker/oc-projects/oc-kindergarten/dev
docker compose up -d --no-build --no-deps --force-recreate oc-kindergarten
```

prod 同理，写入 prod 部署目录的 `.env`，填 prod bucket 和 prod token。

## 6. 验证

1. 用管理员身份打开 `/admin/feedback`：页面顶部不再显示「截图上传未开启」。
2. 用家长账号点任意「告诉老师」→ 应该出现 **上传截图** 按钮；传一张 PNG，提交。
3. 回到 `/admin/feedback`，能看到缩略图；点开是原图。
4. 退出登录后直接打开这张截图的地址，应返回 404（说明私有访问生效）。
5. 在 Cloudflare R2 bucket 的 **Objects** 里能看到 `feedback/<家长 id>/<年>/<月>/<随机名>.png`。

## 7. 日常维护

- **换 token**：Cloudflare 里新建 token → 更新 `.env` → 重建容器 → 删除旧 token。
- **清理**：可在 bucket 的 **Settings → Object lifecycle rules** 给前缀 `feedback/` 设自动删除（例如 365 天）。注意删除后，旧反馈里的截图会显示不出来。
- **限制**：每条反馈最多 3 张，每张不超过 5 MB，只接受 PNG / JPG / WEBP / GIF（服务器按文件内容判断，不接受 SVG）。
