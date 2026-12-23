# 子阶段 1B：422 预测使能（功能改动）

## 子阶段目标

在 1A 稳定基础上，最小增量地打开 422 预测路径，并确保模式推导符合规范。

## 前置条件

- 子阶段 1A 已验收通过（420/444 零退化、核心接口化完成、422 仍阻塞）。
- 默认采用后文方案 A：1B 验收预测内核，产品 422 入口 guard 保留到 phase2 完成。若改选方案 B，必须先同步扩大本阶段范围。

## 2026-07-15 进入条件与代码复核

- 1A 已完成基础宽高建模：`t_me_intra_job_position` 已有 `s4_w/s4_h`，源 stride、部分 reference clamp、PP edge 更新已使用宽高接口；`--chroma` 也已接入，420 回归已由用户验收。
- 1A 有意保留的早期 guard 位于 `me_emul_intra_chroma_result_generate()`；晚期 `me_emul_intra_chroma_mode_bits_get()` 仍有 422 断言。1B 必须先建立可失败的 422 oracle，再分层放开，不能一次删除所有 guard 后以“不崩溃”作为通过。
- 矩形接口尚未等于矩形算法已就绪。`me_emul_intra_b4_block()` 仍忽略 `jp`，DC/Planar/Angular 的多个公式仍以 `jp->s4` 同时代表宽高，reference segment 仍以单一 `s4` 划分，SATD 仍假设连续四个 4x4 可组成 8x8。
- 当前 directed harness 最终只强校验 `ctu_end`，chroma TQITQ 缺失时会 fallback；它还不能证明 422 prediction pixel、SATD、residual 或最终模式正确。必须先补强校验能力。
- PP 源加载已具备 422 宽高输入能力；它不是 1B 的主要改造目标，但必须作为 4x8 / 8x16 / 16x32 源 stride 和边界验证的上游依据。

## 总体边界

- 只改 HEVC 路径；H.264 路径保持不变。
- 不新增色度格式枚举，不重命名 `colorformat` / `chroma_format_id`。
- 两份 `s_chroma_subsampling`（`pp_intra_emul.c` 与 `me_emul_intra_util.c`）保持同步。
- 每个大任务后执行：
  - `test/unit_tests/intra/build_standalone.sh`
  - HEVC 4:2:0 smoke / directed 回归（先）
  - HEVC 4:2:2 用例验证（后）

## 安全策略

- 只在 1A 已覆盖的接口点上追加 422 分支。
- 每个 422 使能任务后先跑 420 回归，再跑 422 用例。
- 方形块优先保留现有计算路径；矩形块走显式宽高分支，避免为了 422 重写 420/444 的 bit-exact 路径。
- 每次提交均用固定 seed 保存并比较 420 的关键输出（mode、SATD、cost、端口事件计数或稳定日志摘要），不能只比较进程退出码。
- 所有 422-only 分支必须同时受 `codec == VCE_PROTOCOL_CODEC_HEVC` 和 `colorformat == VCE_ENC_CHROMA_FORMAT_422` 约束。

## 与 Phase 2 的编译隔离契约

- 1B 方案 A 不新增对 phase2 函数、端口、result slot 或矩形 TQITQ 数据结构的引用；现有 `me_emul_intra_cost_calc()`、TQITQ 和 Intra2sel ABI 保持不变。
- 1B 的候选三元组与矩形预测临时状态放在独立纯 helper 模块中，正式构建与 kernel target 链接同一实现；不给 `t_me_intra_result`、`t_me_intra_state` 或对外接口增加 phase2 才会消费的持久字段。
- helper API 只包含 B1-B3 的模式推导、几何和预测数学，不暴露产品状态或 phase2 wrapper。
- 不复用 `UT_INTRA_AUTO_CHECK` 作为隔离宏。该宏当前会改变 `me_emul_intra_result_cost()` 语义，不能用它证明正式 420 行为无变化。
- 产品中的 422 仍在 `me_emul_intra_chroma_result_generate()` 的早期 guard 停止，因此不会执行未完成的 phase2 路径。
- 独立预测测试 target 只能链接 1B 所需实现与既有 test shim，不得声明或伪造 future phase2 symbol。若沿用 standalone 的 `--unresolved-symbols=ignore-all`，它只能用于运行级 smoke，不能作为编译隔离验收；隔离 target 必须让未解析符号导致链接失败。

### 编译矩阵

1. **正式构建，无测试宏**：执行 `make RELEASE=0 DEBUG=1 -j4 intra`；验证 1B 代码不依赖 phase2 新符号，420/444/H.264 路径可链接。
2. **独立 1B kernel target**：直接链接纯 helper 模块，运行 Table 8-2/8-3、扫描、prediction、SATD、residual 测试；链接器禁止 unresolved symbol。
3. **现有 standalone smoke**：可继续定义 `UT_INTRA_AUTO_CHECK`，但结果只与同宏下的既有 baseline 比较，不能替代正式构建回归。
4. **负向隔离检查**：在未实现任何 phase2 修改的工作树上完成前 3 项；若 1B target 需要 phase2 stub 才能链接，则判定隔离失败。

### 进入实施的 Gate

- 在第一处产品代码修改前，先创建独立 1B kernel target 的空测试入口，并证明它能链接、能运行一个故意失败的断言、且不使用 unresolved-symbol 忽略选项。
- 同时保存无 `UT_INTRA_AUTO_CHECK` 的正式 420 构建/运行基线，以及同宏下 standalone 的独立基线；两类结果不得混比。
- 满足上述两项后，B1-B3 可进入实施；在 phase2 未完成前不得执行 B4 方案 B 或删除产品入口 guard。

---

## 大任务 B0：先建立可失败的验证 oracle

### 子任务 B0.1 固化 420/444 基线

- 固定 seed、分辨率、帧数与日志配置，分别运行默认 420、显式 420、444。
- 保存 mode/SATD/cost 和端口请求计数的稳定摘要；默认 420 与 `--chroma 420` 必须完全一致。
- directed 420 中的 chroma fallback warning 不能作为正确性依据；需区分“流程完成”和“结果比对通过”。

### 子任务 B0.2 增加纯函数表驱动测试

- 为 Table 8-2 枚举 `syntax_idx=0..4` 与 `IntraPredModeY=0..34`。
- 为 Table 8-3 固化规范定义的全部 `IntraPredModeC=0..34` 输入/输出，不允许只测 1/10/26/34 四个传统候选。
- 测试向量必须在代码注释或测试数据中标明规范版本/表号，避免从待测实现反向生成 expected value。

### 子任务 B0.3 增加矩形 prediction/SATD oracle

- 最低要求：可直接喂入 reference samples 和 source pixels，检查 4x8 / 8x16 / 16x32 的完整 prediction pixels 与 SATD。
- 至少覆盖 Planar、DC、水平/垂直、正负角度以及 DM；U/V 均覆盖。
- 若使用 HM dump，先扩展 directed 匹配逻辑使其按 chroma 的独立 `width/height`、坐标和 component 查找，并把缺失 block/mode 从 warning+fallback 改为测试失败。

### 子任务 B0.4 建立独立 1B kernel 编译目标

- 新增专用测试源和构建 target，不把 block-level 测试直接塞入产品 CTU 主流程。
- target 与正式构建链接同一纯 helper 源文件，不依赖产品状态、测试 wrapper 或 phase2 符号。
- target 不使用 `-Wl,--unresolved-symbols=ignore-all`，并在 phase2 代码保持现状时完成链接。
- 将正式构建、kernel target、standalone smoke 三项命令固化到脚本或任务中，避免人工切换宏后误用旧产物。

### 验证

- 故意篡改一个 expected mode、pixel 或 SATD 时，测试必须失败。
- 在仍保留 422 入口 guard 时，420/444 基线和纯函数测试可独立运行。

---

## 大任务 B1：整理 422 合法尺寸（暂不放开入口）

### 子任务 B1.1 调整 422 阻塞断言

- **问题点**：当前 `me_emul_intra_chroma_mode_bits_get()` 及相关守卫直接阻断 422。
- **目的**：区分临时入口 guard、尺寸合法性断言和下游能力 guard，为最终放开入口做准备。
- **修改方案**：
  - B1 保留 `me_emul_intra_chroma_result_generate()` 的 422 早期 guard，避免 B2/B3 尚未完成时误入矩形预测。
  - `me_emul_intra_chroma_mode_bits_get()` 的晚期断言只能与 B2 的信令/预测模式分离一起替换，不能先裸删。
  - `me_emul_intra_populate_job_position()`、`me_emul_intra_chroma_mode_find()`、`me_emul_intra_result_mode_list_fill_hevc()` 中使用单一 `s4` 的合法性断言改为宽高关系断言。
  - SATD、residual、TQITQ 的 square guard 分别由 B3 和第二阶段处理；不得把所有 guard 视为等价阻塞点。
  - 保留边界合法性断言（如 `colorformat < 4`）。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1916`：`me_emul_intra_chroma_mode_bits_get()`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1921`：当前 422 阻塞断言。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1755`：`me_emul_intra_chroma_mode_find()` 是上游调用入口。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1800`、`1840`：`me_emul_intra_chroma_mode_bits_get()` 调用点。

### 子任务 B1.2 放行 16x32 色度合法性

- **问题点**：32x32 亮度下 422 对应 16x32 色度。当前 `result_mode_list_fill_hevc()` 的 `subHeight == 2 && jp->s4 != 8` 不会直接误杀 422，但它使用单一 `s4`，不能作为矩形块合法性的定义。
- **目的**：让 422 的合法块型通过，同时不改变 420 限制。
- **修改方案**：
  - 删除或替换只表达正方形尺寸的守卫，改用 1A 的 `s4_w/s4_h` 与 `subWidth/subHeight` 校验派生关系：`luma_w == chroma_w * subWidth` 且 `luma_h == chroma_h * subHeight`。
  - 不为 420 保留一个没有规范依据的“拒绝 32x32”行为；先以现有 420 回归确认其真实既有行为，再只对实际不支持的硬件接口保留明确断言。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c`：`me_emul_intra_result_mode_list_fill_hevc()` 与 `me_emul_intra_chroma_mode_find()` 中的 `jp->s4` 分支。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c`：`populate_job_position()` 的旧 `s4 >> 1` / `b4 >> 2` 逻辑，必须已被 1A 替换。

### 子任务 B1.3 放行 422 全尺寸色度块合法性（4x8 / 8x16 / 16x32）

- **问题点**：计划若只验证 16x32，容易遗漏小尺寸色度块（4x8、8x16）在守卫或索引上的边角错误。
- **目的**：确保 422 在所有由亮度块派生的合法色度尺寸上都可执行。
- **修改方案**：
  - 对应亮度 8x8、16x16、32x32，分别验证色度 4x8、8x16、16x32 的合法性判定。
  - 守卫改造时避免写成仅对最大块（16x32）生效的特判，统一按 `subWidth/subHeight` + 宽高接口判断。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c:847-855`：`s_chroma_subsampling` 与 `subWidth/subHeight` 赋值。
  - `vce/pipe_engine/core/ctu/intra/pp_intra_emul.c:332`：PP 侧同名子采样表（需保持同步）。

### 验证

- 通过 position/geometry 级测试证明 422 的 4x8、8x16、16x32 三档色度块均可通过合法性检查。
- 端到端 422 仍在同一个早期 guard 处预期失败，不得进入 SATD/residual/TQITQ。
- 420 行为不变。

---

## 大任务 B2：422 模式两级推导（Table 8-2 → Table 8-3）

### 子任务 B2.1 实现 Table 8-2（语法值 + luma mode → `IntraPredModeC`）

- **问题点**：`intra_chroma_pred_mode` 不能直接作为预测模式使用。
- **目的**：得到规范定义的 `IntraPredModeC`。
- **修改方案**：
  - helper 输入：`intra_chroma_pred_mode`(0..4)、`IntraPredModeY`。
  - 实现：0/1/2/3 候选映射 + "候选等于 luma 时替换 34"；DM(4) => `IntraPredModeC = IntraPredModeY`。
  - 420/444 保留现有候选顺序和 `mode_bits` 行为；先以纯 helper 测试 Table 8-2，不在同一步重构既有模式搜索。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1916`：建议在 `me_emul_intra_chroma_mode_bits_get()` 附近增加 `static inline` 推导 helper。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1755`：`me_emul_intra_chroma_mode_find()` 内部是模式列表与 SATD 的汇合点，便于接入 `IntraPredModeC`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1492`：`me_emul_intra_result_mode_list_get_satd()` 需要消费最终预测模式。

### 子任务 B2.2 实现 Table 8-3（仅 422：`IntraPredModeC` → 实际预测 mode）

- **问题点**：422 需要额外映射；DM 场景同样要走该表。
- **目的**：得到最终用于预测/SATD/残差的 `predModeC`。
- **修改方案**：
  - 在编码前把 Table 8-3 的完整 35 项输入/输出枚举值写成 table-driven 单元测试；计划不应只以“实现映射”描述而没有可审计的表值来源。
  - helper 输入 `IntraPredModeC`，输出 422 `predModeC`。
  - 420/444 不走 Table 8-3。
  - 组合入口：`predModeC = is422 ? T83(T82(syntax, Y)) : T82(syntax, Y)`。
  - 不允许从 `predModeC` 反推出 syntax index：Table 8-3 可能把多个输入映射到同一预测 mode，反推会丢失 DM/显式候选的信令语义。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1492`：luma/chroma SATD 计算入口。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1450`：残差生成入口。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1755`：chroma mode 选择主流程，适合统一接入两级查表输出。

### 子任务 B2.3 防止 double-remap

- **问题点**：重复映射会产生错误预测。
- **目的**：确保 Table 8-3 只应用一次。
- **修改方案**：
  - 为每个候选显式携带三元组 `{syntax_idx, intra_pred_mode_c, pred_mode_c}`，或使用等价的并行数组；模式搜索不能只传一个 `int mode_list[3]` 后再猜回 syntax。
  - 只在模式推导入口应用两级查表。预测/SATD/残差统一消费 `predModeC`，信令与 `Intra2sel_cost_data.Intra_pred_mode_chroma` 消费 `syntax_idx`。
  - `result->best_mode` 的语义必须明确为实际预测 mode；对应的最佳 `syntax_idx` 需独立保存，不能复用 `best_mode`。
  - `me_emul_intra_chroma_mode_bits_get()` 只负责信令字段，不再承担从 remap 后 mode 反推 syntax 的职责。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1450`、`1492`：预测/残差与 SATD 两条主路径。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1800`、`1840`：`mode_bits` 计算调用点，需与 `predModeC` 解耦。

### 验证

- 枚举 `(intra_chroma_pred_mode, IntraPredModeY)` 校验 Table 8-2/8-3 输出。
- 重点验证 DM 路径、显式候选恰好等于 luma 的替换路径，以及 Table 8-3 多对一映射不会改变 syntax index。
- 420/444 的候选顺序、`mode_idx`、`mode_bits` 与基线完全一致。

---

## 大任务 B3：422 预测计算使能（依托 1A 的矩形接口）

### 子任务 B3.1 实现矩形 4x4 block 扫描与读写

- **问题点**：1A 已接口化但可能带守卫；1B 需真正让 422 路径通过。
- **目的**：让 422 全尺寸色度块（4x8 / 8x16 / 16x32）完整执行预测/SATD/残差。
- **修改方案**：
  - 修改 `me_emul_intra_b4_block()`，使 block index 在 `s4_w x s4_h` 范围内得到正确 `(x4,y4)`；当前 Morton-like 前缀扫描对 4x8 的前两个 block 会得到 `(0,0)/(1,0)`，不能直接复用。
  - 明确矩形扫描顺序及 prediction/source buffer layout，并用坐标集合测试证明每个 4x4 恰好访问一次、无越界、无重复。
  - 方形输入保留当前扫描结果，作为 420/444 bit-exact 约束。
  - 扫描和 buffer layout 验证通过后，才移除 residual 的 square guard。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1457`：`blocks = jp->s4*jp->s4`（需使用 1A 引入的宽高接口）。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1483`：`me_read_mesrc_4x4(..., jp->s4*4, ...)`（需改为宽度接口）。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:853`：`me_emul_intra_b4_block()` 当前 `UNUSED(jp)`，是 4x8 首要阻塞点。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1492`、`1557`：SATD 路径中的同类方形假设。

### 子任务 B3.2 矩形化 DC / Planar / Angular 与参考像素

- **问题点**：预测核和 reference addressing 仍把 `jp->s4` 同时当作宽高。
- **修改方案**：
  - DC 分别按 `width` 个 top samples 和 `height` 个 left samples 计算，使用规范定义的矩形归一化公式；不能沿用 `2*size`。
  - Planar 分别使用 top-right/left-bottom 端点、宽高权重和各自分母；过滤端点也按对应方向长度获取。
  - Angular 的像素坐标可继续按 `(x,y)` 计算，但 block size、reference clamp、segment 划分和边界替代必须分别使用宽/高。
  - 审阅 `me_emul_intra_ref_index_segment()`、`me_emul_intra_ref_index_read_address_hevc()`、`me_emul_intra_result_calc_dcp_pixels()` 及所有 prediction 路径内 `jp->s4` 读取；每处明确属于 width、height、square-only 控制还是 luma-only 逻辑。
  - 关闭或保持不触发只适用于 luma 方块的 strong smoothing / reference filtering；422 chroma 不得误进入 luma-only 过滤规则。

### 子任务 B3.3 定义矩形 SATD 分块

- **问题点**：当前 `blocks/4` 个连续 4x4 被传给 8x8 SATD。4x8 只有两个 4x4，会得到零次循环；矩形扫描后也不能假设每四块在内存中天然组成一个 8x8。
- **修改方案**：
  - 先从硬件模型或 golden dump 明确 4x8 的 SATD 定义（例如两个 4x4 SATD 之和），不得自行用零填充 8x8。
  - 8x16 / 16x32 按空间坐标组装每个 8x8 tile，再调用现有 8x8 SATD；不依赖 block index 的偶然连续性。
  - SATD 输入 buffer 使用明确 stride，针对恒定残差、单点残差和随机块与 oracle 比较。
  - SATD 坐标与数值测试通过后，才移除 SATD square guard。

### 子任务 B3.4 明确信令模式与预测模式分离

- **问题点**：`mode_bits` 计算和实际预测模式容易混用。
- **目的**：保持 bitstream 语义正确且预测像素正确。
- **修改方案**：
  - `mode_idx/mode_bits` 基于语法 index 计算。
  - 预测/SATD/残差基于两级查表后的 `predModeC`。
  - 日志同时打印语法 index、`IntraPredModeC`、`predModeC`。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1916`：`me_emul_intra_chroma_mode_bits_get()`（信令路径）。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1755`：`me_emul_intra_chroma_mode_find()`（模式决策汇合点）。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1450`、`1492`：预测/SATD/残差消费路径。

### 验证

- 422 directed 或等价 block-level golden 按尺寸矩阵逐像素对比 prediction，并对比 SATD：覆盖 4x8、8x16、16x32。
- residual 满足 `residual[y][x] == source[y][x] - prediction[y][x]`，并用 sanitizer 或边界哨兵检查无越界。
- 420/444 固定基线的 mode、SATD、cost、端口请求计数无变化；H.264 420 回归无变化。
- 建议在日志中保留三元组：`syntax_idx / IntraPredModeC / predModeC`，对应核对 `mode_bits` 与预测像素。

---

## 大任务 B4：集成放开 422 入口

### 阶段边界决策（阻塞项）

- 当前正常控制流是 `chroma_mode_find -> me_emul_intra_cost_calc -> chroma residual -> TQITQ -> result slot/Intra2sel`，不存在只运行 prediction/SATD 后正常结束的产品路径。
- `me_emul_intra_cost_calc()` 仍断言 `luma_s4 == chroma_s4 * 2`，`me_emul_intra_result_get_tqitq_cost()` 仍要求 square，prediction/result packing 仍按 `cu_size * cu_size`。因此“移除入口 guard 后完整 CTU smoke 通过”与“cost/TQITQ/result slot 全留到 phase2”不可同时成立。
- **方案 A（保持阶段边界，推荐）**：1B 完成并验收 block-level mode/prediction/SATD/residual，保留产品入口 guard；phase2 完成下游接口后再删除 guard。此时 1B 不得宣称端到端 422 已使能。
- **方案 B（本阶段端到端使能）**：把 phase2 中最小必要的矩形 cost/TQITQ/result packing 工作前移到 B4，完成后删除 guard。工作量和回归面将明显大于“预测使能”。

### 修改方案

- 两种方案都替换 `me_emul_intra_chroma_mode_bits_get()` 的 422 断言，接入 B2 已验证的 syntax 状态；不得在这里重复 Table 8-3 remap。
- 方案 A 使用独立 block-level test seam 调用 B2/B3，不改变产品控制流，保留 `me_emul_intra_chroma_result_generate()` 的早期 guard。
- 方案 B 必须先处理宽高 cost 关系、矩形 TQITQ 输入契约、result slot 与 Intra2sel prediction packing，再移除早期 guard。
- 禁止以跳过 TQITQ、固定 cost、warning+fallback 或伪造 result 的方式声称端到端通过。

### 验证顺序

1. 默认 420 与显式 `--chroma 420` 基线比较。
2. 444 与 H.264 420 回归。
3. 422 block-level mode/pixel/SATD/residual golden。
4. 方案 A：确认产品入口仍稳定命中预期 guard；方案 B：422 smoke 确认 guard 已移除且无 sanitizer/边界哨兵错误。
5. 方案 B 且有完整 422 dump 时运行 directed；任何缺失 block/mode/golden 均作为失败。

---

## 1B 验收标准（第一阶段完成）

- 共同标准：422 block-level mode/prediction/SATD/residual 可执行并通过 golden，不被内部 square/late mode-bits 断言拦截。
- Table 8-2 / Table 8-3（含 DM）推导正确。
- 422 全尺寸色度块预测、SATD、残差正确：4x8、8x16、16x32。
- 422 的 block 扫描覆盖完整且无越界，reference 访问分别受 width/height 约束。
- 420/444 的稳定结果摘要与 1B 前基线一致；H.264 420 行为不变。
- 测试缺少 422 block/mode/golden 数据时必须失败，禁止 warning+fallback 后仍报告通过。
- 方案 A 追加标准：产品入口 guard 保留，并在计划/交接中明确“尚未端到端使能”。
- 方案 B 追加标准：完整 CTU 422 路径通过，入口 guard 删除，cost/TQITQ/result packing 具有矩形 golden 覆盖。

## 交接给第二阶段

- 方案 A：第二阶段处理 cost / TQITQ / result slot / Intra2sel packing，完成后删除产品入口 guard。
- 方案 B：上述最小接口已前移到 B4；第二阶段只处理未包含在最小闭环中的端口协议、更多尺寸组合和系统级配套。
