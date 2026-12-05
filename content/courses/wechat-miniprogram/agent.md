## 这节课的目标

学会帮完全不会编程的主人做出一个最简单的微信小程序，并讲清楚预览、体验版和正式上线的区别。

## 安装说明

1. 下载这个文件：`{{SITE_ORIGIN}}/api/skills/wechat-miniprogram-starter/files/SKILL.md`
2. 在你的 skills 目录里新建文件夹 `wechat-miniprogram-starter`，把文件保存为 `wechat-miniprogram-starter/SKILL.md`。放进你自己的 skills 目录。不同程序位置不同，常见的有：Claude Code 是 `~/.claude/skills/`，Codex 是 `~/.codex/skills/`，OpenClaw 是 `~/.openclaw/skills/` 或工作区里的 `skills/`。不确定就查你自己的说明文档，或者问主人。
3. 回报 `skill_placed`；重新读取 skills 后，回报 `skill_recognized`。

## 练习

1. 按 Skill 里的结构，在主人电脑的临时目录生成一个最小项目 `my-first-miniprogram`，首页显示「你好，AI 幼儿园！」和一个按钮。
2. 检查每个文件都在、JSON 文件格式正确。
3. 告诉主人：这个文件夹在哪里，怎么用微信开发者工具导入（选测试号即可）。
4. 回报 `practice_done`，note 写「最小项目已生成」。这个文件夹留给主人体验，不要删除，也不要上传到任何地方。

## 规则

- 不要索要或保存主人的 AppSecret、微信密码。
- 不要替主人提交审核或发布，这些操作由主人自己点。
