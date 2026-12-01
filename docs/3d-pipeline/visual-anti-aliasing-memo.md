# 备忘：3D 教室去锯齿与视觉质感优化方案

> **文档状态**：已于 2026-11-30 按「方案一（默认高清 MSAA 抗锯齿体素手办 + 角色关闭自接收阴影去脏提亮）+ 方案二（升级版无内噪 `640×360` 可选像素外轮廓）」落地实施；方案三仍作为未来可选风格留存。
> **记录日期**：2026-11-29
> **关联文档**：[`oc-kindergarten-playable-3d-instructions.md`](./oc-kindergarten-playable-3d-instructions.md)、[`zig-wasm-migration-memo.md`](./zig-wasm-migration-memo.md)

---

## 1. 当前版本（`cf912d8`）视觉问题诊断

在 `https://kindergarten-dev.rococo.dev/?view=3d` 实机体验组合 2（Voxel 体素角色 + `448×252` 像素描边后处理）后，画面出现明显锯齿与表面噪点，根因有三：

1. **体素阶梯与法线折痕描边冲突**：`tools/3d/build-character-glbs.mjs` 生成的 `1.6 cm` 整数体素角色表面本身呈阶梯状；`lib/classroom-3d-pixel-pass.ts` 的 `normalBreak` 检测会把体素块之间 90° 夹角全部描暗，导致帽子、衣服等大色块出现密集黑褐噪点，丧失 2D 像素画“内部干净、仅外缘描边”的通透感。
2. **透视木地板 + 低分辨率硬采样产生摩尔纹**：`lib/classroom-3d-textures.ts` 的高对比度木板缝（`NearestFilter`、无 Mipmap）在 `448×252` 透视斜向渲染下容易断线与闪烁。
3. **死黑硬阈值外描边（`#151220`）偏生硬**：家具腿、墙角、门框在低分辨率下叠加强对比黑色硬边，进一步放大阶梯锯齿观感。

---

## 2. 三套可选优化方案

### 方案一：高清体素手办 + 干净卡通着色（推荐）
- **核心思路**：取消低分辨率马赛克降采样，恢复原生高清 + 开启 MSAA 抗锯齿，保留 Voxel 体素方块角色特征，做到**彻底零锯齿、画面干净通透**（类似 *Crossy Road* / *MagicaVoxel* / 任天堂体素潮玩质感）。
- **关键改动点**：
  1. `components/Classroom3DCanvas.tsx`：恢复 `WebGLRenderer({ antialias: true })`，默认走高清直接渲染（彻底消除低分辨率锯齿）；可选保留精简风格开关。
  2. 轮廓描边改造：取消 `normalBreak` 内部体素折痕描黑，改为仅对主体外轮廓施加柔和同色系深蓝灰描边（如 `#2a3c52`）或轻量化 Inverted-Hull 外轮廓。
  3. 角色与材质：`tools/3d/build-character-glbs.mjs` 与运行时材质采用干净的 3 阶柔和卡通着色（Toon / 柔和明暗），保持青色发光 Terminal 屏脸高对比可读。
  4. `lib/classroom-3d-textures.ts`：木地板与瓷砖墙恢复柔和 Mipmap / 各向异性过滤并降低木缝黑白反差，彻底消除斜向透视摩尔纹。

### 方案二：去噪精致版「Pixel-Art 3D」
- **核心思路**：保留屏幕像素颗粒风，但彻底清除三处噪点源（类似精致版 *A Short Hike* / 日系 3D 像素游戏）。
- **关键改动点**：
  1. `lib/classroom-3d-pixel-pass.ts`：
     - **彻底关闭或按对象遮罩屏蔽体素内部 `normalBreak` 折痕描黑**，仅保留基于深度差的干净外轮廓；
     - 将低分辨率缓冲从 `448×252` 提升至更细腻的 **`640×360`**（并支持像素细腻度切换）；
     - 描边颜色从死黑 `#151220` 调整为柔和深蓝灰（`#28364d`），并做平滑混合防断线。
  2. `lib/classroom-3d-textures.ts`：降低木地板板缝对比度、启用适度滤波，消除地面透视闪烁。

### 方案三：高清圆润绘本 3D + 暖光卡通质感
- **核心思路**：回归文章第 3 个标签页（*3D room*）的高清圆润路线，以软萌绘本/任天堂手办质感为最高优先级。
- **关键改动点**：
  1. `tools/3d/build-character-glbs.mjs`：恢复第一版圆润复古 CRT 手办几何（对应提交 `ff2e3ad`），保持零锯齿曲线轮廓。
  2. `components/Classroom3DCanvas.tsx`：开启高清 MSAA，改用柔和 3 阶卡通着色 + 极细柔和彩色外轮廓 + 暖阳氛围补光，提升材质细腻度与耐看度。

---

## 3. 恢复执行入口

后续决定切回视觉打磨时，只需指定 **方案一 / 方案二 / 方案三**（或其中任意组合），即可直接按本备忘在 `rococo-oc-workplace` 修改对应文件、跑通 `yarn verify` 并重建部署 `oc-kindergarten-dev` 验证。
