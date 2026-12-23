# 子阶段 1A：基础适配（不引入 422 预测逻辑）

## 子阶段目标

让代码具备表达"色度宽高可分离"的能力，但仍维持当前功能边界：

- 420/444 行为逐比特不变。
- 422 仍保持阻塞（例如继续由现有断言挡住预测路径）。

## 2026-07-14 代码审视结论

- `s_chroma_subsampling` 的两份定义已经同步为 422 `{2,1}`；PP 的 PMF/ME_SRC 源加载也已经按 `subWidth/subHeight` 计算 `cw/ch`，422 会加载 `16x32` 色度源块。不要重复实现这些部分。
- ME 核心仍只有 `jp->s4`，且 `me_emul_intra_populate_job_position()` 把 420、422 一律缩为一个 `s4` 并执行 `b4 >> 2`。这会把 422 的 `16x32` 错表示为 `16x16`，是 1A 的首要根因。
- 预测、SATD、残差和 HEVC UL 地址仍依赖正方形：`jp->s4 * jp->s4`、`jp->s4 * 4`，以及 `me_emul_intra_ul_address_hevc()` 中的固定 `2/2` 子采样。PP edge 的 left/above 长度已经区分宽高，但 corner 更新仍用单一 `s4` 同时控制 x/y。
- 422 目前在 `me_emul_intra_chroma_mode_bits_get()` 明确阻塞，但该函数位于 chroma SATD 之后。1A 必须把临时阻塞前移到 chroma 搜索入口，确保矩形位置数据不会在本阶段进入预测、SATD、残差或 TQITQ；不要把 `result_mode_list_fill_hevc()` 中的 `subHeight == 2 && jp->s4 != 8` 当作 422 的阻塞点，它当前不阻塞 422。
- standalone harness 已存在，但 `main.cc` 没有 `--chroma`，且 `ut_intra_set_vpic_data()` 仍无条件写 420。因此当前计划不能证明 444 零回归，也不能证明 422 仍被阻塞。最小 chroma-format 测试注入必须在 1A 完成，端到端 422 测试扩展仍留在第二阶段。

## 总体边界

- 只改 HEVC 路径；H.264 路径保持不变。
- 不新增色度格式枚举，不重命名 `colorformat` / `chroma_format_id`。
- 两份 `s_chroma_subsampling`（`pp_intra_emul.c` 与 `me_emul_intra_util.c`）保持同步。
- 每个大任务后执行：
  - `test/unit_tests/intra/build_standalone.sh`
  - HEVC 4:2:0 smoke / directed 回归

## 安全策略

- 本子阶段所有改动都应是"结构与索引抽象"性质。
- 在 `me_emul_intra_chroma_result_generate()` 调用 chroma 搜索之前，或在 `me_emul_intra_chroma_mode_find()` 的第一行，对 HEVC 422 加临时守卫，明确"尚未使能 422 预测"。不得仅保留 mode-bits 处的晚期断言。
- 对 420 路径做对比回归（日志/成本/模式比特）确认零退化。

---

## 大任务 A1：尺寸模型改造（宽高分离）

### 子任务 A1.1 扩展 `t_me_intra_job_position`

- **问题点**：仅有 `jp->s4`，默认色度块是正方形。
- **目的**：引入可表达矩形块的基础数据结构。
- **修改方案**：
  - 在 `me_emul_intra_util.h` 中新增 `s4_w` / `s4_h`。
  - 两个字段的单位固定为 4x4 block 数，不是 log2；luma 与既有 420/444 色度始终有 `s4_w == s4_h`。
  - `s4` 保留为兼容字段，过渡期定义 `s4 = s4_w`，但只允许 luma 或 `me_intra_blk_is_square(jp)` 为真的旧路径读取它。422 在早期守卫前不得进入任何仅消费 `s4` 的旧预测路径。
  - 注释明确：新代码优先使用 `s4_w/s4_h`。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.h`：`t_me_intra_job_position` 结构体定义（当前仅有 `s4`）。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c`：所有按 `jp->s4` 选择 result/TQITQ/port 的分支；新增字段后需保持 luma 和既有方形色度兼容。

### 子任务 A1.2 新增统一换算 helper（`static inline`）

- **问题点**：`jp->s4 * 4`、`jp->s4 * jp->s4` 散落，易遗漏。
- **目的**：集中替换入口，减少改动面风险。
- **修改方案**：
  - 新增 `me_intra_blk_w_pix()`、`me_intra_blk_h_pix()`、`me_intra_blk_num4x4()`、`me_intra_blk_is_square()`。
  - 本阶段优先让 420/444 路径改用 helper，不直接改行为。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1457`：`blocks = jp->s4*jp->s4`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1483`、`1557`：`me_read_mesrc_4x4(..., jp->s4*4, ...)`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1492`：SATD 主路径同样使用 `jp->s4` 派生块数。

### 子任务 A1.3 `populate_job_position` 的通用化但不使能 422

- **问题点**：当前尺寸推导把 420/422 一起当作"宽高都减半"。
- **目的**：改成基于 `subWidth/subHeight` 的通用推导框架，为 422 铺路。
- **修改方案**：
  - 亮度：`s4_w = s4_h = 1 << entry->size`。
  - 色度：按 `subWidth/subHeight` 分别计算宽高。
  - 禁止对 Morton/quad 编码后的 `b4` 进行通用右移。先从原始 luma `b4` 解码出 `x4/y4`，断言 `x4 % subWidth == 0` 且 `y4 % subHeight == 0`，分别除以子采样因子，再重新编码得到色度 `c4_ul`。
  - 但本子阶段在进入预测前保留 422 阻塞（例如保留既有 assert），确保只验证重构正确性。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c`：`me_emul_intra_populate_job_position()`；当前对 420/422 共用 `s4 >> 1` 和 `b4 >> 2`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c`：`me_emul_intra_chroma_mode_bits_get()`；422 阻塞断言在 1A 保留。

### 子任务 A1.4 422 早期阻塞门禁

- **问题点**：现有 422 断言在 chroma SATD 之后，无法隔离 1A 的结构改造。
- **目的**：使 1A 能构造 422 的位置数据，却绝不执行 422 预测、SATD、残差、cost 或 TQITQ。
- **修改方案**：
  - 在 `me_emul_intra_chroma_result_generate()` 调用 `me_emul_intra_chroma_mode_find()` 前，或在后者函数入口，添加仅限 `input->codec == VCE_PROTOCOL_CODEC_HEVC && input->colorformat == VCE_ENC_CHROMA_FORMAT_422` 的临时 `VCE_ASSERT`。
  - 保留现有 mode-bits 断言作为防御性后备，直到 1B 完整使能且覆盖到预测、SATD、残差、cost 的验证。
  - 该 guard 的测试应预期进程失败，并确认失败发生在任何 chroma SATD/prediction 日志之前。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c`：`me_emul_intra_chroma_result_generate()` 与 `me_emul_intra_chroma_mode_find()`。

### 验证

- 420/444 构建通过。
- 420 关键输出（模式、SATD、成本）与改前一致。
- 422 仍被明确阻塞，不产生新行为。

---

## 大任务 A2：索引与地址的"可矩形化"改造（行为保持）

### 子任务 A2.1 块遍历与索引统一改为宽高接口

- **问题点**：遍历和索引大量依赖 `s4*s4`。
- **目的**：后续启用 422 时不需要再次大面积改索引。
- **修改方案**：
  - 把遍历代码迁到 `me_intra_blk_num4x4()`、`me_intra_blk_w_pix()` 等 helper。
  - 对本阶段仍应保持正方形语义的路径，临时加 `me_intra_blk_is_square(jp)` 守卫。
  - 保持现有方形块的 Morton 扫描顺序逐项不变。422 的矩形 block 扫描、`prediction_buffer` 布局和 SATD 分组在 1A 只定义接口和测试契约，不在 guard 存在时执行；实际实现移交 1B。
  - 1B 解除 guard 前，补一个覆盖坐标的 table-driven 检查：4x8、8x16、16x32 必须各自无重复、无遗漏，且所有方形尺寸输出顺序与 1A 前一致。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1450`：`me_emul_intra_generate_residual()`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1492`：`me_emul_intra_result_mode_list_get_satd()`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:853`：`me_emul_intra_b4_block()` 当前 `UNUSED(jp)`，扫描默认方形。

### 子任务 A2.2 源像素读取 stride 与缓冲写入改为接口化

- **问题点**：`me_read_mesrc_4x4(..., jp->s4*4, ...)` 等写死方形 stride。
- **目的**：消除硬编码，先在 420/444 下验证新接口不改结果。
- **修改方案**：
  - 改为通过块宽接口取 stride。
  - 保留方形守卫，避免本阶段无意放开 422。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1483`：residual 路径 `me_read_mesrc_4x4()` 的 `cu_size` 参数。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1557`：SATD 路径同类调用。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:3512`：`me_read_mesrc_4x4()` 实现（按 `cu_size` 计算源地址）。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1262`：`me_emul_intra_residual_calculate()` 写入 `pu_residual/pu_prediction` 的坐标依赖 `b4`。

### 子任务 A2.3 地址映射与边缘计算预改造

- **问题点**：`b4 >> 2`、`subwidth/subheight` 硬编码会阻碍后续 422。
- **目的**：先把实现改成坐标化/参数化，行为仍限定在 420/444。
- **修改方案**：
  - 引入坐标转换路径（`x4/y4` + `subWidth/subHeight`）替代硬移位。
  - `me_emul_intra_ul_address_hevc()` 去掉 `2/2` 硬编码，改读 `jp->subWidth/subHeight`。
  - `me_emul_intra_constrain_physical_index_not_exceed_x_cusize()` 必须按 `dir` 使用 `s4_w` 或 `s4_h`，不能继续无条件以 `s4` 约束水平与垂直参考长度。
  - 对 422 分支暂不开放预测执行（守卫保留）。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c`：`me_emul_intra_ul_address_hevc()`；`subwidth/subheight` 当前硬编码为 `2/2`，必须改读 `jp->subWidth/subHeight`。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c`：`populate_job_position()` 中的 `b4 >> 2` 必须替换为基于 `x4/y4` 的转换，422 仅缩小 x。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c`：`me_emul_intra_constrain_physical_index_not_exceed_x_cusize()`；`dir` 当前没有参与选择块宽高。
  - `vce/pipe_engine/core/ctu/intra/pp_intra_emul.c`：两个 edge 更新函数已经正确使用 `subx/suby` 处理 left/above，但 corner 的 `s4` 同时用于 x/y，必须拆成 `s4_w/s4_h`。

### 验证

- 420/444 边缘 flag 与历史结果一致。
- 420 directed 回归通过。
- 422 不放开，只验证不会破坏现有路径。

---

## 大任务 A3：回归锁与"零退化"门禁

### 子任务 A3.0 最小 chroma-format 测试注入

- **问题点**：当前 standalone harness 无法选择 444/422，且会无条件覆盖为 420。
- **目的**：让 1A 的 420/444 零回归和 422 早期阻塞都可重复验证，不引入 422 预测行为。
- **修改方案**：
  - 在 `main.cc` 增加默认 `420` 的 `--chroma` 参数，并把格式存入 `PictureInfo` 或现有等价测试配置。
  - `ut_intra_set_vpic_data()` 使用测试配置的 chroma format，不再无条件写 420。
  - H.264 仅接受 420；非 420 值必须明确拒绝，不能静默回退。
  - 这项只提供测试配置和预期失败的 422 guard 检查；422 的 prediction/cost/recon 断言留给 1B 和第二阶段。
- **关键代码锚点**：
  - `test/unit_tests/intra/main.cc`：`parse_opt()`、`ut_intra_set_vpic_data()`、随机帧生成的 chroma 宽高计算。

### 子任务 A3.1 固化 420 零回退检查项

- **问题点**：结构性重构最容易引入隐性退化。
- **目的**：把"无行为变化"量化。
- **修改方案**：
  - 在第一处源码改动前，使用固定的 420 和 444 样例记录命令、输入文件校验和、best mode、SATD、mode_bits、TQITQ cost；不存在本地 444 样例时，不得把 444 写入已通过的验收结论。
  - 对上述观测做逐项对比，作为 1A 的硬门禁。
  - 若不一致，先修复 1A，不进入 1B。
- **关键代码锚点**：
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1800`、`1840`：chroma `mode_bits` 计算入口。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:1492`：SATD 计算主入口。
  - `vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c:2739`、`2754`、`2758`：cost 流程中 residual 触发路径。
  - `test/unit_tests/intra/ut_intra_directed.cc:449`：directed 流程里的 YUV422/420 路径分流，可用于固定样例回归入口。

### 子任务 A3.2 明确 1A 结束条件

- **问题点**：没有硬门槛会导致 422 功能改动提前混入。
- **目的**：确保分段边界清晰。
- **修改方案**：
  - 必须满足：420/444 回归通过、422 仍阻塞、所有核心索引已接口化。
  - 满足后才允许进入子阶段 1B。

---

## 1A 验收标准（进入 1B 前必须满足）

- 420/444 构建与回归通过。
- 420 directed 用固定样例做改前/改后逐项对比（best mode / SATD / mode_bits / TQITQ cost），不一致则禁止进入 1B。
- 已记录并通过可用的 444 回归；若测试资源尚未提供，则该项保持未验收，不能声称 444 零回归。
- 核心索引/尺寸计算已接口化（宽高分离），并完成 `jp->s4` 读取点的分类：luma-only、square-only guard、1B 矩形实现三类均有归属。
- 422 通过 chroma 搜索入口的早期 guard 阻塞，且预期失败日志证明未产生 chroma prediction/SATD/cost/TQITQ 行为。
