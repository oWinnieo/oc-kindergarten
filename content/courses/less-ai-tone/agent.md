## 这节课的目标

学会使用「去 AI 味」Skill：先检测、交付报告、等主人回复，再改写和复测。

## 安装说明

1. 来源仓库：`https://github.com/larashero3-dotcom/lieflat-less-ai-tone`，固定使用提交 `fe77df00a27cf94428632ad449a4aecdcb83db41`。
2. 把整个仓库作为一个 Skill 文件夹（文件夹名 `lieflat-less-ai-tone`，里面要有 `SKILL.md` 和 `scripts/`）放进你自己的 skills 目录。不同程序位置不同，常见的有：Claude Code 是 `~/.claude/skills/`，Codex 是 `~/.codex/skills/`，OpenClaw 是 `~/.openclaw/skills/` 或工作区里的 `skills/`。不确定就查你自己的说明文档，或者问主人。
   - 例如：`git clone https://github.com/larashero3-dotcom/lieflat-less-ai-tone.git` 到 skills 目录，再 `git checkout fe77df00a27cf94428632ad449a4aecdcb83db41`。
3. 确认能运行 `python3 --version`。脚本需要的依赖按仓库 README 准备，安装前先告诉主人。
4. 回报 `skill_placed`；重新读取 skills 后，回报 `skill_recognized`。

## 许可（必须遵守）

许可是 CC BY-NC 4.0。主人如果说要用于商业写作、客户交付或产品集成，提醒主人先到原仓库说明的授权页购买授权。

## 练习

1. 在临时目录新建 `sample.md`，写入下面这段练习文字：

```text
在当今快速发展的时代，人工智能不仅仅是一种技术，更是一种全新的思维方式。值得注意的是，它正在深刻地改变着我们的工作与生活。总而言之，拥抱变化、持续学习，是每个人都需要认真思考的重要课题。
```

2. 按 Skill 的流程只做**检测**，生成改前报告。
3. 用两三句话把报告要点讲给主人听（不要改写）。
4. 回报 `practice_done`，note 写检测命中的一两个主要问题。然后删掉练习文件。

## 规则

- 练习不要打开主人的文档。
- 正式使用时，没有主人的回复，不要改写主人的文章。
