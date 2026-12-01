# OC Kindergarten Playable 3D WebGL 工程管线与 Agent 指令

本规范改编自 `fofr.ai/monstera-pixel-to-3d` 的《Pixel-art character to playable 3D WebGL pipeline》，针对 **OC Kindergarten（像素风 AI 助手幼儿园）** 的业务形态（多 Agent 实时 SSE 状态同步、3 造型 × 3 配色轮式底盘宝宝、16×9 教室网格、首页 2D/3D 无缝切换与访客 WASD+Space 自由漫游）完成定制。

> **关联视觉基线**：所有角色与场景必须严格遵守 [`assets/design/specs/kindergarten-ai-agent-character-spec.md`](../../assets/design/specs/kindergarten-ai-agent-character-spec.md)——保留白壳复古显示器头、黑色发光 Terminal 屏脸、荧光浅蓝像素表情、背后书包与轮式底盘；**禁止出现人类双腿、脚、鞋，禁止绿色作为角色主色**。

---

## 选型范围说明

- **主路径（已落地）**：直接以项目已定稿的 2D 概念图（`kindergarten-ai-agent-trio-concept-v2-wheelbase.png`）与 8 方向像素精灵为基准，执行 **Playable 3D WebGL 五阶段管线**。
- **可选辅助路径（360° 像素体素转盘，已暂缓）**：原文章上半段的 360° Sprite-Stacking 体素转盘管线仅作为后续扩展备选（例如 `/family` 选角纯像素 360° 转盘），不阻塞 3D 教室主线。
- **Stage 3 仿真内核**：当前采用原指令同样允许的**零分配 TypeScript `Float32Array` 60Hz 固定步长内核**，并严格锁定与 `wasm32-freestanding` 一致的扁平内存布局与导出接口；后续切换为 Zig `simd128` WASM 的完整步骤见 [`zig-wasm-migration-memo.md`](./zig-wasm-migration-memo.md)。

---

## Stage 1 — 锁定角色 DNA 与 2K 四视图参考

1. **Character DNA 约束**
   - **共通头型（严格对标概念图）**：**圆润「馒头型」穹顶白壳头**（下颊略饱满、头顶平滑高拱圆弧，非方盒/长方体电视机）；额头中央带柔和白色小圆块细节；黑色圆角 Terminal 屏幕脸居中偏下；两侧耳垫贴合脸颊下半部；背后配圆润小书包。
   - `boy`（男孩）：贴合馒头圆顶的蓝黄鸭舌帽（黄前额双圆点 + 弧形黄帽檐）、背带裤（双肩扣 + 前兜）、浅蓝内衬、双大橡胶轮 + 前稳定脚轮、前保险杠发光青色状态条、后置书包。
   - `girl`（女孩）：贴合馒头右上圆顶斜面的红花配黄芯、彼得潘白领 + 蓬松背带裙、双圆扣、浅蓝内衬、白蓝裙式轮罩底盘 + 前稳定脚轮、后置书包。
   - `genderless`（无性别孩子）：位于馒头穹顶正顶端的浅蓝发光圆球天线（带阻尼弹簧摆动）、双蓝扣马甲 + 浅蓝内衬、三轮三角底盘 + 前部发光青色圆形核心徽章、后置书包。
   - **外观配色预设**：`classic`（阳光黄）、`meadow`（草地青绿，男孩紫罗兰帽）、`berry`（莓果珊瑚，男孩保留经典黄帽檐）。3 套配色在 3D 端通过材质槽位参数动态切换，无需复制几何网格。
   - **禁止项**：严禁人类腿/脚/鞋，严禁把黑屏改为白色面板或人类眼睛，严禁绿色作为角色主色。

2. **四视图参考验收（Gate 1）**
   - 生成每个角色的 2K 四视图参考（正面、斜 45°、侧面、背面），保存至 `assets/design/3d-references/`。
   - 与 2D 概念图逐项核对头身比、轮组离地高度、书包位置与配饰形状，不漂移后进入 Stage 2。

---

## Stage 2 — 参数化米制建模、净空检查与模块化 GLB 导出

- **真实米制单位**：角色本体高约 `0.55 m`（含头饰不超过 `0.68 m`），轮底精确贴合 `y = 0.000 m`，正面朝向 glTF 标准 `+Z`，上方为 `+Y`（行列式 `+1`，零镜像翻转）。
- **模块化命名枢轴**：
  - `Root` → `Chassis`（含 `Wheel_L`、`Wheel_R`、`Caster`）
  - `Torso` → `Arm_L`、`Arm_R`、`Backpack`
  - `Head` → `FaceScreen`、`HeadAccessory`（`Cap` / `Flower` / `AntennaPivot` + `AntennaTip`）
- **材质槽位命名规范**：
  - `Mat_Shell`（半哑光复古白塑料，带轻微 clearcoat）
  - `Mat_Screen`（深黑屏幕玻璃 + 自发光像素脸贴图）
  - `Mat_OutfitPrimary` / `Mat_OutfitAccent` / `Mat_Shirt` / `Mat_Backpack` / `Mat_AccessoryPrimary` / `Mat_AccessoryAccent`（随 `classic` / `meadow` / `berry` 动态切换）
  - `Mat_Tire` / `Mat_WheelHub` / `Mat_Chassis` / `Mat_ChassisAccent` / `Mat_Led`
- **自动化构建与门禁（Gate 2）**：
  - 运行 `node tools/3d/build-character-glbs.mjs` 在无头 Node.js 环境中构建并导出 `public/models/characters/{boy,girl,genderless}.glb`（单文件目标 `< 300 KB`）。
  - 脚本强制校验：所有顶点无 `NaN`、轮底 `minY` 误差 `< 1 mm`、+Y/+Z 朝向一致、运动姿态（移动/写画/阅读/积木/同步/故障/跳跃）下关键部件零非法穿透，全部通过后输出 `BUILD_OK`。

---

## Stage 3 — 零分配 60Hz 确定性仿真内核

- **实现位置**：[`lib/classroom-3d-sim.ts`](../../lib/classroom-3d-sim.ts)
- **内存模型**：初始化阶段一次性分配定长 `Float32Array` / `Int32Array` 内存区，支持最多 **24 个 AI 宝宝槽位** + **1 个访客漫游槽位** + **静态教室家具碰撞体表**；步进循环内 **0 动态对象分配**、**0 GC 压力**。
- **固定 `1 / 60 s` 累加步进**：
  1. **多 Agent 轮式动力学**：平滑追踪共享 A* 路径坐标、按位移同步轮子旋转角、启停俯仰悬挂、转弯侧倾、无性别宝宝天线二阶阻尼弹簧振荡、多 Agent 软排斥防重叠。
  2. **访客自由漫游（WASD + Space）**：相机相对方向转向、跳跃初速度 + 重力 + 土狼时间（coyote time）+ 落地挤压回弹（landing squash），并与教室四壁及 8 件家具碰撞体（`JUMPABLE_PLATFORM` / `FLOOR_DETAIL` / `SOLID_OBSTACLE`）做精确碰撞解析。
- **验收门禁（Gate 3）**：
  - 运行 `tools/verify-classroom-3d-sim.ts`（`1,000` 步预热 + `10,000` 步 60Hz 压测），断言 `0 NaN`、单步均值 `< 0.05 ms`、所有可跳平台落点高度精确、房间边界不越界、天线/悬挂弹簧收敛稳定。

---

## Stage 4 — Three.js WebGL 2 教室场景与首页 2D/3D 无缝切换

- **坐标映射**：严格映射 `16×9` 网格（`512×288 px`），`1 tile (32 px) = 0.5 m` → 教室内腔 **`8.0 m × 4.5 m`**，层高 `2.7 m`，中心原点 `(0, 0, 0)`：
  - `worldX = (px / 512 - 0.5) * 8.0`
  - `worldZ = (py / 288 - 0.5) * 4.5`
- **渲染管线**：`THREE.SRGBColorSpace` + `THREE.AgXToneMapping` + `pixelRatio <= 2` + 暖色主方向光柔影（PCFSoftShadowMap）+ 冷色半球环境光 + 程序化 Canvas 2D PBR 贴图（木地板、蓝白瓷砖墙、粉色阅读地毯，零额外贴图网络下载）。
- **8 件 3D 交互物件**：`entrance-door`（真实门扇开合动画）、`reading-bookshelf`、`reading-book-bin`、`writing-table`、`block-table`、`toy-bin`、`sync-mail-station`、`diagnostic-repair-station`——点击物件与 2D 保持一致，触发同一套管理员/主人动作回调。
- **相机与控制交接**：
  - 默认斜俯视教室全景，匹配 2D 构图认知；
  - 拖拽/滚轮平滑交由 `OrbitControls`（限定在教室墙内且 `y >= 0.14 m`）；
  - 双击/按钮可柔和跟随选中宝宝；
  - 点击「逛一逛教室」进入访客漫游模式（`W/A/S/D` 移动、`Space` 跳跃、`F` 回正、`Esc` 或按钮退出），不干扰任何真实 SSE Agent。
- **首页 `2D / 3D` 视图切换**：
  - `ClassroomSimulation.tsx` 负责统一维护 SSE、Registry、A* 路径、门状态、气泡和管理员面板；
  - 3D 视图通过 `next/dynamic({ ssr: false })` 按需懒加载，切回 2D 时立即释放 WebGL 资源，不支持 WebGL 2 时安全回退至 2D。

---

## Stage 5 — 端到端与视觉验证门禁

- 类型与运行时测试：`yarn verify:types && yarn verify:runtime && yarn build`（含 3D 物理压测、模型构建自检与坐标映射单元测试）。
- 浏览器渲染验证：在桌面（`1440×900`）与移动端（`390×844`）视口下校验 `0 console.error`、`0 pageerror`、`0 WebGL shader error`，实测 `2D ↔ 3D` 切换、Orbit 拖拽、访客漫游 `WASD + Space` 上桌落点与防穿墙，并截图人工视觉复核角色与教室还原度。
