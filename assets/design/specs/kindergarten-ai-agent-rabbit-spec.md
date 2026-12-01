# 幼儿园 AI Agent 新角色规范：纯毛绒小兔子（`rabbit`）

版本：v1.1（Phase 1–3 全链路落地基线）
2D 概念基准图：`assets/design/concepts/kindergarten-ai-agent-rabbit/kindergarten-ai-agent-rabbit-concept-v1-plush.png`
3D 四视图基准：`assets/design/3d-references/rabbit-4view-turnaround.jpg`
统一毛色配置源：`lib/rabbit-appearance.ts`

---

## 1. 角色定位与分期策略

`rabbit` 是「AI 助手幼儿园小社区」新增的第四个角色变体（与现有 `boy`、`girl`、`genderless` 并列），定位为**软萌治愈系的纯毛绒小兔子玩偶**。

- **一期（当前已落地）**：**100% 纯毛绒玩偶小兔子**，不穿校服、不背书包、无显示器外壳与轮式底盘，最大程度保留温暖蓬松的毛绒质感与可爱肉垫；当前先开放 `classic`（温和肉粉红）一套配色，`meadow` / `berry` 兔毛配色留待后续定色后扩展。
- **二期（扩展预留）**：在纯毛绒一期完全定稿后，按需提供**可配置轻度幼儿园配件**（挂点 `Socket_Neck`、`Socket_Back`、`Socket_Ear` 已在 `rabbit.glb` 中预留），不破坏一期纯毛绒基线。

---

## 2. Character DNA 与统一毛色配置（Option A）

### 统一单源配色架构（`lib/rabbit-appearance.ts`）
`rabbit` 的 2D 与 3D 均由 `lib/rabbit-appearance.ts` 中同一份配置驱动，后续微调或新增毛色无需重新生图，也无需重新导出 `.glb`：

| 预设 | 主毛色 `furMain` | 奶白绒毛 `furCream`（肚/嘴周/耳内/圆尾） | 肉垫 `pawPad` | 2D 描边倾向 `outlineTint` | 状态 |
|---|---|---|---|---|---|
| `classic`（经典肉粉） | `#F3D2CC`（温和肉粉红） | `#FDF5F1`（奶白粉绒） | `#D88E94`（柔和玫瑰粉） | `#6B4E4A` | 已启用 |
| `meadow` / `berry` | 待后续定色 | 待后续定色 | 待后续定色 | 待后续定色 | 暂未开放（UI 仅开放 `classic`） |

- **2D 运行时保形换色**：仓库保留 56 帧中性暖灰母版 PNG，前端加载每张贴图时在离屏 `<canvas>` 执行一次精准 HSL 掩码换色并写入内存缓存（单次 ~1–2 ms，渲染阶段零开销），100% 逐像素保留红爱心鼻、玻璃珠黑眼、白高光及 5 种任务道具原色。
- **3D GPU Uniform 实时染色**：`rabbit.glb` 顶点在 `uv.x` 中打包逐顶点绒毛长度倍率（`0.38..1.45`），在 `uv.y` 中打包奶白肚皮/嘴周/耳内/圆尾权重（`0.0..1.0`），`lib/classroom-3d-rabbit-fur.ts` 直接通过 `uFurMainColor` / `uFurCreamColor` uniform 驱动全部不透明梳毛层。

### 头部与身体约束
- **耳朵**：头顶一对柔软微折的毛绒兔耳，耳内侧短天鹅绒、耳外侧蓬松绒毛。
- **眼睛与鼻子**：宽间距圆亮深棕玻璃珠大眼 + 暖白双高光点；嘴部正中鲜亮**红色小爱心鼻子**（`#E0342E`）。
- **身体与四肢**：连续蓬松的幼猫感圆润梨形身躯（胸腹自然衔接，无珠状项圈），毛绒小短手 + 毛绒小短腿 + 玫瑰粉肉垫，采用轻快蹦跳 / 小碎步步态。

---

## 3. 2D 像素精灵技术规格（56/56 帧已验收）

沿用与 V2 角色一致的运行时契约，无缝融入 `32×32` 教室网格：

- **画布与锚点**：`48×64` RGBA 透明背景，脚底中心锚点 `[24, 64]`，可见底线 `y = 62`，零洋红残留与边缘裁剪。
- **完整资产清单（56 帧）**：
  - `static`：1 帧（`static/rabbit-child-static-plush-v1-48x64.png`）
  - `idle`：4 帧（`idle/rabbit-child-idle-plush-v1-strip-48x64.png`，`192×64`）
  - `moving`：8 方向 × 4 帧 = 32 帧（`moving/v1/rabbit-child-move-8dir-4frame-plush-v1-48x64.png`，`192×512`）
  - `actions`：5 状态 × 4 帧 = 20 帧（`researching` 绘本、`executing` 积木、`writing` 蜡笔、`syncing` 发光平板、`error` 诊断工具箱，各 `192×64` strip）

---

## 4. 3D WebGL 梳毛绒毛实现规范（`rabbit.glb` + `lib/classroom-3d-rabbit-fur.ts`）

- **低模本体（`public/models/characters/rabbit.glb`）**：由 `tools/3d/build-character-glbs.mjs` 参数化构建并经 Gate 2 校验，共 ~4,352 核心三角面、约 `200 KB`，高度 `0.655 m`、脚底贴合 `y = 0.000 m`、正面朝 `+Z`；球体经线法线焊接（消除接缝）。
- **不透明梳毛 Multi-Shell Fur（v5.1 定版）**：
  - 采用 **不透明深度写入（`transparent: false`, `depthWrite: true`）** 逐层梳毛镂空壳，彻底消除半透明叠层产生的“表面蒙一层白雾”假感。
  - 支持逐部位变长绒毛（脸部眼周/嘴周短天鹅绒 `0.38–0.55×`，脸颊/头顶/胸腹/臀尾蓬松长毛 `1.15–1.45×`）与重力微垂梳毛流向。
  - 完整接入 Three.js `#include <tonemapping_fragment>` 与 `#include <colorspace_fragment>`，确保 sRGB 温和肉粉红在教室光照与 `AgXToneMapping` 下通透柔和。
- **60Hz 弹簧二次运动**：复用 `lib/classroom-3d-sim.ts` 零分配物理弹簧通道驱动 `Ear_L`、`Ear_R`、`Tail` 弹性摆动，并结合 `Leg_L`、`Leg_R` 与垂直蹦跳步态表现轻快小碎步。
