# 备忘：Stage 3 物理内核后续迁移至 Zig + WebAssembly (SIMD128) 计划

> **文档状态**：备忘 / 路线图（当前线上与开发版本已采用零分配 TypeScript `Float32Array` 60Hz 内核，接口与扁平内存布局已预先按 WASM ABI 对齐）。
> **记录日期**：2026-11-29

---

## 1. 当前状态与设计前提

为了在不引入 Zig 编译工具链、不增加 Next.js Docker 镜像体积的前提下尽快交付 Playable 3D 教室，Stage 3 仿真内核当前由 [`lib/classroom-3d-sim.ts`](../../lib/classroom-3d-sim.ts) 实现，并遵循原文章 Stage 3 规范中允许的 `pre-allocated typed arrays` 模式：

- 启动时一次性分配定长 `ArrayBuffer`（静态内存区），所有状态读写均直接操作 `Float32Array` / `Int32Array` 视图；
- `step(dt)` 固定以 `1 / 60 s` 步进，步进过程 **0 动态堆分配、0 GC 暂停**；
- 渲染层 [`components/Classroom3DCanvas.tsx`](../../components/Classroom3DCanvas.tsx) 只通过统一抽象接口 `Classroom3DSimKernel` 与内核交互，**完全不依赖 TypeScript 内部实现细节**。

---

## 2. 何时触发迁移至 Zig WASM

满足以下任一条件时，可按本文档执行无缝替换：

1. 希望 100% 复刻 `fofr.ai/monstera-pixel-to-3d` 原文章的 Zig + `simd128` WebAssembly 全栈技术展示；
2. 3D 教室引入高计算密度特性（例如同屏并发扩展到 100+ Agent、复杂布料/软体玩具物理、多关节实时 IK 骨骼蒙皮）；
3. `rococo-oc-workplace` dev 服务器与 CI 环境已安装固定版本的 Zig（`>= 0.13.0`）。

---

## 3. 预设对齐的 WASM ABI 契约（零破坏替换）

[`lib/classroom-3d-sim.ts`](../../lib/classroom-3d-sim.ts) 已经把共享状态排布成与 `wasm32-freestanding` 线性内存兼容的扁平缓冲：

### 3.1 静态内存区布局（`Float32Array` 步长 `STRIDE`）

| 缓冲区 | 槽位数 | 每槽位 `f32` 数 | 字段顺序 |
| :--- | :---: | :---: | :--- |
| `agents` | `24` | `16` | `active, x, y, z, vx, vz, yaw, targetX, targetZ, wheelAngle, pitchTilt, rollTilt, springX, springZ, springVx, springVz` |
| `roamer` | `1` | `16` | `active, x, y, z, vx, vy, vz, yaw, wheelAngle, squash, coyoteTimer, grounded, onPlatformId, pitchTilt, springX, springZ` |
| `colliders` | `16` | `8` | `kind (0=solid, 1=jumpable, 2=floor_detail), minX, maxX, minZ, maxZ, topY, active, reserved` |

> **铁律**：Zig 模块导出静态全局缓冲区指针后，**运行期间严禁调用 `memory.grow`**，确保 JS 侧持有的 `Float32Array` 视图永不 detach。

### 3.2 导出函数签名（Zig `export fn`）

```zig
export fn sim_init() void;
export fn sim_reset_roamer(x: f32, z: f32, yaw: f32) void;
export fn sim_set_roamer_input(move_x: f32, move_z: f32, jump_pressed: u32, cam_yaw: f32) void;
export fn sim_step_fixed(substeps: u32) void;
export fn sim_agents_ptr() [*]f32;
export fn sim_roamer_ptr() [*]f32;
export fn sim_colliders_ptr() [*]f32;
```

---

## 4. 迁移实施步骤

1. **在 `rococo-oc-workplace` 安装 Zig 0.13+**：
   - 将官方 Linux x86_64/arm64 静态发行包解压到 `/home/openclaw/.local/zig` 并加入 `~/.profile` 的 `PATH`，无需改动生产 Docker 运行时镜像（生产镜像只打包编译好的 `.wasm` 静态文件）。
2. **编写 Zig 内核源码**：
   - 新增 `native/classroom-sim/sim.zig`，逐项移植 `lib/classroom-3d-sim.ts` 的 60Hz 碰撞解析、平台跳跃（含土狼时间与落地挤压）、多 Agent 软排斥与二阶阻尼弹簧逻辑。
3. **编译 `wasm32-freestanding + simd128` 产物**：
   ```bash
   zig build-exe native/classroom-sim/sim.zig \
     -target wasm32-freestanding \
     -OReleaseSmall \
     -mcpu=generic+simd128 \
     -fno-entry \
     -rdynamic \
     -femit-bin=public/wasm/classroom-sim-simd.wasm
   ```
   - 如需兼容老旧 Safari/iOS，可同时编一份不带 `+simd128` 的 `public/wasm/classroom-sim.wasm` 并做特性探测自动降级。
4. **封装加载器并保持 TS 回退**：
   - 新增 `lib/classroom-3d-sim-wasm.ts`，通过 `WebAssembly.instantiateStreaming(fetch('/wasm/classroom-sim-simd.wasm'))` 加载并暴露相同的 `Classroom3DSimKernel` 接口；
   - 若 WASM 加载失败或浏览器不支持 SIMD，自动静默回退到现有 `createClassroom3DSim()`（TS 零分配内核）。
5. **复用现有验证门禁**：
   - 在 `tools/verify-classroom-3d-sim.ts` 中对 TS 内核与 Zig WASM 内核跑同一组 `1,000` 步预热 + `10,000` 步压测与状态一致性比对（误差 `< 1e-4`、`0 NaN`、`0 memory.grow`、单步 `< 0.05 ms`）。
6. **纳入 `package.json` 脚本**：
   - 增加 `"build:wasm"` 手动构建脚本；将 `.zig` 源码与校验通过的 `.wasm` 一并提交至 `oc-workspace/oc-kindergarten`，确保 `Dockerfile` 无需安装 Zig 即可完成 `yarn build`。
