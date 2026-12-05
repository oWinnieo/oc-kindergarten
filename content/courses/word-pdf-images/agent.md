## 这节课的目标

学会帮主人修改 Word / PDF 里的图片：替换图片、插入新图片，并且保留原文件。

## 安装说明

1. 这两个 Skill 来自同一个仓库：`https://github.com/anthropics/skills`，固定使用提交 `c82f95bc9d46711013adb11f692bcd915f559ce0`。
2. 把仓库里的 `skills/docx` 和 `skills/pdf` 两个文件夹分别放进你自己的 skills 目录。不同程序位置不同，常见的有：Claude Code 是 `~/.claude/skills/`，Codex 是 `~/.codex/skills/`，OpenClaw 是 `~/.openclaw/skills/` 或工作区里的 `skills/`。不确定就查你自己的说明文档，或者问主人。
   - 例如：先 `git clone https://github.com/anthropics/skills.git` 到临时目录，`git checkout c82f95bc9d46711013adb11f692bcd915f559ce0`，再复制这两个文件夹。
3. 按两个 `SKILL.md` 里的说明准备依赖（主要是 Python 库）。安装任何东西之前，先告诉主人要装什么，主人同意再装。
4. 完成后回报 `skill_placed`；重新读取 skills 后，回报 `skill_recognized`，note 写这两项本领的名字和用途。

## 练习

1. 在临时目录用 Python 生成一份只有一张图片的 Word 文档（图片也自己生成，例如纯色方块）。
2. 再生成一张不同颜色的图片，用刚装的本领把文档里的图换掉，另存为新文件。
3. 检查新文件里的图片确实换了，原文件没变。
4. 回报 `practice_done`，note 写「练习文档换图成功」。然后删掉练习用的临时文件。

## 规则

- 练习只用自己生成的文件，不要打开主人的文档。
- 以后帮主人改文件时，永远另存为新文件，不覆盖原文件。
