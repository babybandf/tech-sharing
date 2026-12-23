# 第二阶段：4:2:2 接入后配套接口的实现更新

## 阶段目标

在第一阶段完成 4:2:2 色度**预测算法**之后，本阶段更新预测结果周边的**配套接口**：cost / RDO / TQITQ 管线、result slot 存储、Intra2SEL 格式推导、PP 重建边缘复核、以及测试 harness 的 422 覆盖与回归防护，使 16x32 色度块能端到端走通并可被验证。

本阶段的前提是第一阶段已经能正确计算 422 色度预测、SATD 与残差。

若第一阶段采用 `plan_phase1B_422_prediction.md` 的方案 A，则产品 422 入口 guard 仍然保留；本阶段拥有 cost/TQITQ/result packing 的矩形处理和最终删除该 guard 的责任。Phase 2 不得要求 Phase 1B 预先提供 future phase2 stub，也不修改现有 Intra2SEL 下游 ABI。

## 阶段范围与约束

- 只改 HEVC 路径；H.264 保持不变。
- 4:0:0 / 4:2:0 / 4:4:4 行为保持不变，422 作为新增分支。
- 不改动第一阶段已定稿的预测算法，除非发现接口需求反推出算法缺陷（此时回记第一阶段）。
- NBI rowbuf 只保存 stripe 之间的水平预测像素；422 与 420 的水平子采样相同。本阶段不修改 NBI 数据结构、payload 或打包逻辑，只确认 422 沿用既有水平 rowbuf 语义。
- 本仓只是父项目的代码子集，不把本地 build/standalone/directed 作为实施 Gate，也不为让本仓独立运行而补伪接口。每个大任务完成后做严格静态审阅、范围检查和可用的局部编译检查；最终由用户集成回父项目执行 420 回归和 422 验证。

## 2026-07-15 代码审视更新

- 1A 与 1B 方案 A 已实施：`t_me_intra_job_position` 已有 `s4_w/s4_h`，矩形 prediction/SATD/residual 与 422 模式映射已有独立 kernel 测试；Phase 2 完成接口适配后已移除 `me_emul_intra_chroma_result_generate()` 的产品入口 guard。
- PP 的 PMF/ME_SRC 源加载和两条 edge 更新路径已经使用水平/垂直子采样或 `s4_w/s4_h`。本阶段不得重复重写这些路径，只补协议断言和端到端定向验证。
- `--chroma`、`PictureInfo::chroma_format`、`ut_intra_set_vpic_data()` 的格式传递和 H.264 非 420 拒绝已经在 1A 完成。本阶段只修 directed oracle 与回归入口。
- 当前真正的功能阻塞是 TQITQ、Intra2SEL 和测试 oracle 仍按方形块解释色度。422 的 4x8/8x16/16x32 色度预测块在 HEVC 变换侧必须分别形成两个垂直排列的 4x4/8x8/16x16 方形 TU，而不是把一个矩形 TU 直接交给现有 TQITQ 端口。
- 不能把两个 TU 的既有 `me_emul_intra_result_get_tqitq_cost()` 返回 cost 直接相加：该函数每次都会加入 `result->mode_bits`，会把色度模式比特计算两次。必须先聚合两个 TU 的 distortion/coeff bits，再对每个 Cb/Cr prediction block 只加一次 mode bits。
- Intra2SEL 的预测数据容量 `3 x 64 x 16` 足以容纳 16x32，接口继续保留单一 `pu_size`，不新增宽高字段。producer 和 consumer 都由 `ve_chroma_format`、component 与关联 luma PU size 自适应推导 `chroma_w/chroma_h`；422 下分别得到 4x8、8x16、16x32。
- HEVC directed oracle 目前多处只识别 `chromaFormat == 1`，block/TQ 匹配假设色度宽高相等，缺失匹配又会 warning 后 fallback。它可以作为后续 harness 补强项，但本阶段暂不以 `inf_pu_size` 的 directed TQ 查找结果阻塞产品接口实施。
- 本仓缺少父项目的完整端口枚举、SEL 模块和部分控制字段，本地全量构建失败属于已知环境边界。不得为了本仓单独构建而修改产品协议或添加与父项目不一致的 stub；代码质量通过局部可证的分支隔离、边界断言、完整调用点审阅和父项目最终集成验证保证。
- 现有工作树没有可用提交历史，且包含大量与 H.264 同时进行的未提交改动。420 零副作用首先依靠严格保留既有 square 路径；父项目回归时再以固定配置和稳定端口摘要逐值确认。

## 420 零副作用实施原则

- 保留 `me_intra_blk_is_square(jp)` 下的现有函数体作为 400/420/444/H.264 路径；矩形拆 TU、矩形 formatter 和聚合逻辑只在 `codec == HEVC && colorformat == 422 && component != Y` 时进入。
- 不改现有 square helper 的迭代顺序、端口事件数、bin、`last`、QP/scan 计算或 cost 舍入。需要复用代码时，先抽取不改变既有调用结果的单 TU helper，再增加 422 wrapper。Intra2SEL 数据结构保持不变，宽高只在接口两侧按格式推导。
- 每个子任务都先审阅 420/444/H.264 是否仍进入原有 square 分支，禁止顺手重排其请求、bin、copy 次序或 cost 计算。父项目集成后再比较固定 420 的 mode、cost、bits、CBF、TQITQ 请求序列与 Intra2SEL 事件摘要。
- 产品 422 入口 guard 是最后删除项。删除前必须让 422 TQITQ、Intra2SEL、SEL recon edge 与严格 oracle 全部就绪；删除后立即跑完整 420 基线，再跑 422。

## 关键事实（进入本阶段前需知）

- cost 入口在 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2712](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2712)。其中 [L2733-L2737](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2733-L2737) 的 `VCE_ASSERT(jp->s4 == jpu->s4 * 2, "lumasize = chromasize*2 for 420.")` 只适合 420，对 422 不成立。
- TQITQ 请求形成在 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L990](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L990)。当前 [L995-L1016](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L995-L1016) 用 `const int cu_size = jp->s4 * 4` 生成 `valid_mask` 和残差数据，隐含宽高相等；[L1041-L1055](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L1041-L1055) 仅按 `jp->s4` 选择 `port_intra2tqitq_res32/16/8/4`。
- result slot 声明在 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra_state.h#L119-L122](vce/pipe_engine/core/ctu/intra/base/me_emul_intra_state.h#L119-L122)，写入点集中在 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2776-L2843](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2776-L2843)。当前 32x32 亮度的色度结果固定写 `result_pu16.cb/cr`，没有记录 422 的 16x32 高度。
- Intra2SEL 端口数据从 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2860](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2860) 之后按 `jp->s4` 分支组织。接口 ABI 保持不变；需要把 formatter/copy 的本地宽高改为由 `input->colorformat`、component 和 luma `pu_size` 推导，而不是把单一 `pu_size` 同时解释为色度宽高。
- PP 源加载入口在 [vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L490](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L490) 和 [L581](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L581)。[L506-L515](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L506-L515)、[L598-L607](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L598-L607) 已用 `subWidthC/subHeightC` 算 `cw/ch`，422 应得到 `pred_size/2 x pred_size`。
- 测试 harness 的非 directed 参数在 [test/unit_tests/intra/main.cc#L781](test/unit_tests/intra/main.cc#L781) 解析；`--chroma`、`PictureInfo::chroma_format` 与 `ut_intra_set_vpic_data()` 的格式传递已经完成。随机帧辅助在 [test/unit_tests/intra/main.cc#L134-L141](test/unit_tests/intra/main.cc#L134-L141) 对 422 使用宽移 1、高移 0。

---

## 大任务 1：更新 cost / RDO / TQITQ 边界

让下游代价与变换量化管线理解 16x32 色度属于 32x32 亮度 PU。

### 子任务 1.1 替换 420 专用的尺寸关系断言

- **代码锚点**：[vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2712](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2712) 的 `me_emul_intra_cost_calc()`，重点是 [L2719-L2721](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2719-L2721) 的 `cu_size/cu_size_chroma` 与 [L2733-L2734](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2733-L2734) 的尺寸断言。
- **问题点**：`jp->s4 == jpu->s4 * 2` 假设 420 的宽高同时减半；`int cu_size_chroma = jpu->s4*4` 只能表达正方形色度尺寸，不能表达 422 的 16x32。
- **目的**：让断言对 420/422/444 都成立，且能捕获真正的错配。
- **修改方案**：
  - 在 `t_me_intra_job_position` 已经由第一阶段扩展出宽高字段的前提下，在函数开头引入局部量：`luma_w/luma_h/chroma_w/chroma_h`，不要再用单个 `cu_size_chroma` 表达色度块。
  - 将 [L2733](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2733) 替换为宽高断言：`luma_w == chroma_w * jpu->subWidth` 且 `luma_h == chroma_h * jpu->subHeight`。422 下应为 `32 == 16 * 2`、`32 == 32 * 1`。
  - 将 [L2734](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2734) 的 Cb/Cr 检查改为宽高都相等：`chroma_w == chroma_v_w && chroma_h == chroma_v_h`，避免只比较 `s4`。
  - 该替换只放在 `hevc && job->state.job_entry->size != ME_INTRA_PS_4X4` 分支内，保持 H.264 的 [L2465](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2465) 独立路径不变。

### 子任务 1.2 审阅 result slot 的存储归属

- **代码锚点**：slot 定义在 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra_state.h#L119-L122](vce/pipe_engine/core/ctu/intra/base/me_emul_intra_state.h#L119-L122)；写入分支在 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2776-L2843](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2776-L2843)；Intra2SEL 读取和打包从 [L2860](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2860) 往后。
- **问题点**：`jp->s4 == 8` 时色度成本、模式、预测像素写到 `result_pu16.cb/cr`（[L2838-L2843](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L2838-L2843)）。这对 420 是 16x16，对 422 实际是 16x32；如果后续 `pu_size`、prediction copy 或 port log 仍按 16x16 解释，会丢掉下半块或错误计数。
- **目的**：为 16x32 色度结果找到正确存储路径，避免与方形块混淆。
- **修改方案**：
  - 逐个确认 `jp->s4 == 2/4/8` 三个 HEVC 分支的色度 slot 映射：8x8 亮度写 `result_pu4.cb/cr`，16x16 亮度写 `result_pu8.cb/cr`，32x32 亮度写 `result_pu16.cb/cr`。422 不新增 slot 名称，但必须把 slot 解释为“由亮度 PU 推导出的色度块”，而不是方形尺寸名。
  - 在所有读取 `result_pu4/8/16.cb/cr.prediction` 的后续路径中，使用 `jpu`/`jpv` 的宽高来决定 format 与 copy 面积。问题不只存在于 16x32：4x8、8x16 也会被当前 `cu_size_chroma * cu_size_chroma` 截断下半块。
  - `memcpy(..., sizeof(result_u->pu_prediction))` 当前会保存完整 backing array，不是截断点；真正的截断点是方形 `me_emul_intra_format_data_64x16_uint16(cu_size, ...)` 和随后按 `cu_size * cu_size` 的 copy。新增 width/height formatter 时必须保持现有 square formatter 的输出逐字节不变。
  - 不给 `t_me_intra_pu_result`、`t_me_intra_component_result`、`Intra2sel_pred_t` 或 `t_intra2sel` 增加尺寸字段。ME 内部使用 `jpu/jpv` 的宽高；跨 Intra2SEL 接口后由 `ve_chroma_format + component + luma pu_size` 重新推导同一宽高。
  - 增加一个共享的本地推导规则或两侧等价 helper：luma 为 `N x N` 时，`chroma_w = N / subWidth`、`chroma_h = N / subHeight`。420 保持 `N/2 x N/2`，422 为 `N/2 x N`，444 为 `N x N`；400 不读取色度 payload。
  - 验收点：32x32 亮度 + 422 时，`cost_u/cost_v` 来自完整 16x32 残差，`result_pu16.cb/cr.best_mode` 与 `Intra2sel_cost_data.ipred_mode[4]` 仍按现有语义传递。

### 子任务 1.3 审阅 TQITQ 请求与残差端口选择

- **代码锚点**：[vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L990-L1016](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L990-L1016) 形成 TQITQ 输入；[L1041-L1055](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L1041-L1055) 选择 residual log port；端口声明在 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra_state.h#L49-L52](vce/pipe_engine/core/ctu/intra/base/me_emul_intra_state.h#L49-L52)。
- **问题点**：`const int cu_size = jp->s4 * 4` 同时驱动 `me_emul_get_tqtiq_valid_mask(cu_size)`、`me_emul_intra_format_data_64x16(cu_size, ...)`、`cu_size*cu_size/16` 日志组数与 residual port 选择。422 色度 16x32 需要两个维度参与，否则 TQITQ 输入行数、valid mask 或日志组数会错误。
- **目的**：把 422 的 4x8/8x16/16x32 色度 prediction block 分解为两个垂直方形 TU，按现有硬件协议送入 TQITQ，并无重复地聚合 cost/cbf/bits。
- **修改方案**：
  - 保留 `me_emul_intra_result_get_tqitq_cost()` 的 square 路径不变。新增 422-only wrapper，令 `tu_size = me_intra_blk_w_pix(jp)`，并断言 `height == 2 * tu_size`；依次处理局部行区间 `[0, tu_size)` 与 `[tu_size, 2 * tu_size)`。
  - 两个请求复用现有 valid mask 和 residual port：4x4→`valid=1/res4`，8x8→`valid=2/res8`，16x16→`valid=4/res16`。第二个请求的 `inf_blk_y` 增加 `tu_size / 4`，`inf_blk_x`、component、prediction mode 保持一致；top TU 与 bottom TU 的 `tqitq_inf.last` 都固定为 `1`。
  - formatter 从 `result->pu_residual[y_offset][x]` 提取一个方形 TU，不得把矩形 backing array 以前 `width * height` 个元素误当成连续 square source。单 TU helper仍使用既有 64x16 wire layout。
  - 两个 TU 的 TQITQ bits 相互独立，在两个返回到齐后累加；两个 TU 共享一个 chroma mode bits。聚合公式固定为：`distortion = dist_top + dist_bottom`，`coeff_bits = bits_top + bits_bottom`，`cost = distortion + lambda * (result->mode_bits + coeff_bits)`，其中 `result->mode_bits` 每个 Cb/Cr prediction block 只计一次。
  - `cbfu/cbfv` 各使用两个 bit 保存上下 TU 的 CBF：bit 0 为 top TU，bit 1 为 bottom TU，即 `cbf = (top.cbf & 1) | ((bottom.cbf & 1) << 1)`。
  - 对每个子 TU 以其实际 `inf_blk_x/inf_blk_y` 计算 `qp_idx` 并断言 `< 4`。scan order 使用方形 `tu_size`，不能继续把原矩形的 `jp->s4_h` 传给 square scan helper。
  - HEVC 的 `inf_pu_size` 继续保持现有值 `0`，TU 尺寸由 `tqitq_in_valid` 和所选 residual port 表达；本阶段暂不因 directed oracle 使用 `inf_pu_size` 查找尺寸而改产品协议。
  - 上下 TU 的 output metadata（`bits_blk_y`、`tqitq_bit_valid`、component）都要保持各自返回值，不能只检查聚合后的 cost。
  - residual port 的 `res_bin` 只是 emulation port log 的分组键，不属于 TQITQ 请求或硬件协议。422 明确保留现有编码：res8/res16 的上下 TU 共用 component bin，由各日志事件携带的不同 `blk_y` 区分；res4 继续使用已包含 `blk_x/blk_y/component` 的现有 bin。不得为 422 新增 bin 位布局或改变 420 日志编码。
  - 4:0:0 不进入色度分支；不要在 TQITQ helper 内为 400 引入特殊残差路径。

### 验证

- 本仓实施时静态确认 420/444/H.264 仍只调用原 square helper，422 每个 Cb/Cr 恰好调用两次 square helper，且 mode bits 的加法只位于 wrapper 聚合处。
- 父项目集成验证覆盖 8x8、16x16、32x32 亮度路径，分别确认每个 Cb/Cr 产生两次 4x4、8x8、16x16 TQITQ 请求；top/bottom 均 `last=1`，坐标、QP、独立 bits/distortion、两位 CBF 与聚合 cost 符合协议。

---

## 大任务 2：复核 PP 源数据与重建边缘

预测接入后，端到端复核 PP 层对 422 的数据供给与回写。

### 子任务 2.1 复核源像素与 PMF 坐标供给

- **代码锚点**：[vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L490-L515](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L490-L515) 从 PMF 取源；[L581-L607](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L581-L607) 从 ME_SRC 取源；[L619-L624](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L619-L624) 按 `pred_size < 32` 选择来源。
- **问题点**：PP 侧已经用 `cw = pred_size / subWidthC`、`ch = pred_size / subHeightC`，422 下 `pred_size=32` 会读取 16x32 Cb/Cr；ME 侧必须用同样宽高消费 `s->src[U/V]`，否则源数据本身正确但预测/TQITQ 读错。
- **目的**：确保 422 色度源像素以正确宽高、正确 stride 进入 ME 输入缓冲。
- **修改方案**：
  - 保留 [L506-L515](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L506-L515)、[L598-L607](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L598-L607) 的宽高公式；只在发现 ME 侧读取仍按方形 `s4*s4` 时改 ME 消费侧。
  - 在 `pred_size == 32 && chroma_format_id == VCE_ENC_CHROMA_FORMAT_422` 的 smoke 验证中，日志应显示 U/V 源块为 `16 x 32`；PMF 和 ME_SRC 两条路径都要覆盖，因为 32x32 走 [L624](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L624) 的 ME_SRC。
  - 核对 `t_me_intra_input_data::src[3][32*32]`（[vce/pipe_engine/core/ctu/intra/base/me_emul_intra.h#L39-L42](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.h#L39-L42)）容量足够容纳 16x32；如果新增 memcpy 长度断言，用 `cw * ch <= 32 * 32`。

### 子任务 2.2 复核重建像素回写与边缘缓冲

- **代码锚点**：边缘缓冲结构在 [vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L93-L105](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L93-L105)；从 intra/SEL 更新边缘分别在 [L667-L730](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L667-L730)、[L735-L770](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L735-L770)。
- **问题点**：两个更新函数都在 `comp > 0` 时执行 `size_idx -= 1`，然后用 `subx/suby` 计算 `left_len = size / suby`、`above_len = size / subx`。422 下 `left_len` 不减半、`above_len` 减半；但 `s4 = size / subx / 4` 只由宽度推导，可能让 corner 更新漏掉高度维度。
- **目的**：确保 422 下游块能取到正确的上/左参考重建像素。
- **修改方案**：
  - 两个 PP edge 更新函数已经使用 `s4_w/s4_h`、`subx/suby`；本阶段只审计索引和增加测试，不重复改写。422 下 left 应写完整高度、above 应写半宽，4x8/8x16/16x32 均覆盖。
  - `t_sel2intra::recon_data[3][8]` 容量足够保存 32 个 left + 16 个 above sample，但 producer 必须按 `[left(height), above(width)]` 连续布局。HEVC directed 的 `directed_sel_response()` 当前用单一 `edgeSize` 布局两个边，必须改成独立 `edge_w/edge_h`，否则 422 会把 above 起点放错。
  - `pp_intra_get_sel_info()` 当前按单一 `size x size` 读取/打印 `Intra2sel_intra_data`。保持接口结构不变，但对 chroma 由 VCPI `chroma_format_id` 和关联 luma `size_valid` 推导 `chroma_w/chroma_h`，422 日志与任何本地消费必须覆盖完整矩形 payload。
  - `pp_intra_wait_sel2intra()` 当前给 U/V 的 recon 日志固定传 `luma_size / 2`。422 分支不能沿用该值；应让 `pp_intra_log_sel2intra_rec()` 接收关联 luma size 与 component，并在函数内按 `subx/suby` 分别推导 `left_len = luma_size / suby`、`above_len = luma_size / subx`。为避免 420 side effect，可保留既有格式的调用/日志路径，仅为 422 增加显式分支。
  - ME 侧 `intra_pred_data_port_log()` 的 group 数也必须按矩形面积调整：4x8/8x16/16x32 分别为 2/8/32 个 16-pixel group，不能继续使用方形宽度对应的 1/4/16。port 类型仍按色度宽度选择 pred4/pred8/pred16。
  - 缓冲容量检查：`left[3][64]` 可容纳 422 的 64 高度；`above[3][128]` 可容纳 64 luma 宽度对应的 32 chroma 宽度；`corner[3][16][16]` 需要按 `ctusize4_y = ctu_height/suby/4` 验证 422 高度索引不超过 15。

### 验证

- 422 端到端跑通后，比对下游块参考像素是否为期望的重建值。

---

## 大任务 3：强化测试 harness 的 4:2:2 覆盖

让 422 在本仓可复现、可回归。

### 子任务 3.1 扩展色度格式 CLI 覆盖

- **代码锚点**：[test/unit_tests/intra/main.cc#L781-L797](test/unit_tests/intra/main.cc#L781-L797) 的 `parse_opt()`；[L828-L846](test/unit_tests/intra/main.cc#L828-L846) 读取参数并设置 `codec`。
- **问题点**：1A 的 CLI 与格式传递已经完成，但尚未覆盖端到端 422 运行与严格 directed case。
- **目的**：让 random/smoke 和 directed 模式都能可靠复用 1A 的格式配置验证 422。
- **修改方案**：
  - 验收 1A 交付的 `--chroma` 解析、420 默认值、非法格式拒绝与 H.264 非 420 拒绝逻辑；本阶段不重复实现这些基础配置。
  - 将 random/smoke 命令纳入端到端回归，并使 directed 初始化在存在色度格式元数据时优先使用该格式。

### 子任务 3.2 适配 directed 422 oracle 与 SEL producer

- **代码锚点**：[test/unit_tests/intra/main.cc#L234-L250](test/unit_tests/intra/main.cc#L234-L250) 的 `ut_intra_set_vpic_data()`；非 directed 调用点在 [L1068](test/unit_tests/intra/main.cc#L1068)，directed HEVC 调用点在 [L984](test/unit_tests/intra/main.cc#L984)。
- **现状**：[L249](test/unit_tests/intra/main.cc#L249) 已使用 `pic.chroma_format`，本子任务改为回归确认，不再实施重复修改。
- **目的**：让 directed 路径按 422 独立宽高匹配 block，并按 `[left(chroma_h), above(chroma_w)]` 生成 SEL recon 数据。
- **修改方案**：
  - 修复 `directed_find_block()`、`directed_sel_response()`、`directed_ut_response()` 及 above-recon 辅助中的 `chromaFormat == 1` 方形假设：422 为宽除 2、高不变。`directed_find_block_tq()` 依赖 `inf_pu_size` 推断 HEVC TU 尺寸，暂不据此修改产品协议或强行匹配。
  - 为 422 的非 TQ block/recon 查找启用 strict oracle，缺失时立即失败。TQ oracle 在尺寸来源修正前继续允许现有 fallback；420 现有 fallback 行为保持不变。
  - directed SEL recon 使用 `edge_h = blkSize / subHeight`、`edge_w = blkSize / subWidth`，输出布局固定为 left 后接 above；断言总 sample 数不超过 `8 * 16`。
  - 验收 `PictureInfo` 或等价测试配置已携带 chroma format，且 `ut_intra_set_vpic_data()` 使用该值；默认值仍为 420。
  - 复核 directed 初始化的格式元数据不会被 CLI 默认值覆盖，并在 `ut_intra_generate_random_frame()` 前完成图片配置。

### 子任务 3.3 复用并核对已有 422 感知辅助

- **代码锚点**：随机帧生成在 [test/unit_tests/intra/main.cc#L126-L181](test/unit_tests/intra/main.cc#L126-L181)；PMF 回调色度坐标在 [L312-L317](test/unit_tests/intra/main.cc#L312-L317)；ESRC RAM 填充在 [L526-L533](test/unit_tests/intra/main.cc#L526-L533)；directed harness 的同类逻辑在 [test/unit_tests/intra/ut_intra_directed.cc#L891-L894](test/unit_tests/intra/ut_intra_directed.cc#L891-L894)。
- **现状**：这些辅助已经把 422 处理成宽移 1、高移 0，CLI 与 `ut_intra_set_vpic_data()` 的格式传递也已完成；本阶段只复核其数据长度、stride 和坐标与产品侧一致。
- **目的**：确保测试侧的 422 源数据与 ME/PP 侧的宽高约定一致。
- **修改方案**：
  - 保留 `chroma_w_shift = (420 || 422) ? 1 : 0`、`chroma_h_shift = (420) ? 1 : 0` 这组公式；新增 `--chroma 422` 后，用 64x64 smoke 确认 `stride_c=32`、`height_c=64`。
  - 对 `port_cb_intra2pmf()` 的 `pic_x/pic_y` 计算，422 下应为 `pic_x = ctu_x * 32 + req_x`、`pic_y = ctu_y * 64 + req_y`。
  - 对 `ut_intra_fill_ctu_esrc_ram()`，422 下 `ctu_size_c_w=32`、`ctu_size_c_h=64`，需要保证 U/V 写满 CTU 色度高度。

### 子任务 3.4 directed 用例与运行脚本

- **代码锚点**：directed 初始化在 [test/unit_tests/intra/ut_intra_directed.cc#L145](test/unit_tests/intra/ut_intra_directed.cc#L145)，HEVC directed 主流程调用在 [test/unit_tests/intra/main.cc#L963-L984](test/unit_tests/intra/main.cc#L963-L984)；脚本入口是 [test/unit_tests/intra/run_intra.sh](test/unit_tests/intra/run_intra.sh)。
- **问题点**：`run_intra.sh` 目前的 directed case 均为 420；422 无内置入口。若本地没有 422 dump，不能硬编码不存在的路径。
- **目的**：提供可运行的 422 验证方式。
- **修改方案**：
  - 先用 `git grep -n -E "422|chroma" -- test/unit_tests/intra/run_intra.sh test/unit_tests/intra` 查找是否已有 422 dump 或 YUV。存在时新增一个明确命名的 case，例如 `hevc_directed_422_64x64`。
  - 不存在 dump 时，不改脚本默认 directed 列表；在脚本注释或本计划中保留手动 random smoke 命令，避免 CI/本地脚本失败在缺文件上。
  - directed 路径必须验证 `directed_init()` 返回的 `PictureInfo` 能携带 chroma format；否则它会被 `ut_intra_set_vpic_data()` 的默认 420 覆盖。

### 父项目集成验证参考

```sh
cd test/unit_tests/intra
./build_standalone.sh
./build-standalone/intra_test_standalone --codec hevc --width 64 --height 64 --chroma 420
./build-standalone/intra_test_standalone --codec hevc --width 64 --height 64 --chroma 422
```

如有 422 directed 数据：

```sh
./build-standalone/intra_test_standalone --codec hevc --directed /path/to/intra_dump_postorder.bin --yuv /path/to/source_422.yuv
```

---

## 大任务 4：全局回归防护与收尾

清理过渡态，锁定 422 与既有格式共存。

### 子任务 4.1 清理第一阶段的临时守卫

- **问题点**：第一阶段可能在 square-only 路径插入了临时 `me_intra_blk_is_square(jp)` 断言。
- **目的**：随下游矩形化完成后移除临时守卫，避免误伤 422。
- **修改方案**：
  - 用 `git grep -n -E "me_intra_blk_is_square|square|s4_w|s4_h|blk_w|blk_h" -- vce/pipe_engine/core/ctu/intra/base vce/pipe_engine/core/ctu/intra/pp_intra_emul.c` 列出第一阶段新增的守卫。
  - `me_emul_intra_result_get_tqitq_cost()` 是单 TU square helper，其 square-only 断言必须保留；422 wrapper 负责先拆分，再调用该 helper。不要把删除断言误当作矩形化。
  - PP edge 更新已矩形化，不存在需要删除的 square guard；仅清理由 1B 方案 A 保留的产品入口 guard，并在删除前运行本阶段 gate。

### 子任务 4.2 全量复核残留的方形假设

- **问题点**：`jp->s4 * jp->s4`、`jp->s4 * 4`、`jpu->s4 < 4` 等散落用法可能仍隐含方形。
- **目的**：确保没有遗漏的方形假设在 422 下产生错误结果或越界。
- **修改方案**：
  - 必查命令：`git grep -n -E "s4[[:space:]]*\*[[:space:]]*s4|s4[[:space:]]*\*[[:space:]]*4|cu_size[[:space:]]*\*[[:space:]]*cu_size|jpu->s4|jpv->s4|size[[:space:]]*/[[:space:]]*subx|size[[:space:]]*/[[:space:]]*suby" -- vce/pipe_engine/core/ctu/intra`。
  - 对 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L995](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L995)、[L1016](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L1016)、[L1030](vce/pipe_engine/core/ctu/intra/base/me_emul_intra.c#L1030) 这类 TQITQ 面积计算，若能跑色度则必须改为 `blk_w/blk_h/blk_area`。
  - [vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L706-L730](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L706-L730) 的 corner 更新已经拆为 `s4_w/s4_h`；只复核所有同类读取均已完成，不重复改写。
  - 对只处理 luma 的搜索、SATD、MPM 路径，可以保留 `jp->s4`，但需要在审阅记录中标明“luma-only”。

### 子任务 4.3 同步双份子采样表与文档

- **代码锚点**：[vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L332](vce/pipe_engine/core/ctu/intra/pp_intra_emul.c#L332) 与 [vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c#L847](vce/pipe_engine/core/ctu/intra/base/me_emul_intra_util.c#L847)。
- **问题点**：`s_chroma_subsampling` 在 PP 层与 ME util 层各有一份，422 必须同为 `{2, 1}`。
- **目的**：避免两份表漂移导致宽高不一致。
- **修改方案**：
  - 确认两份表的索引顺序都是 400/420/422/444，422 项为 `{2, 1}`，444 项为 `{1, 1}`。
  - 在两处表定义上方加同一句短注释，例如 `Keep in sync with ...`，避免后续只改一份。
  - 若后续新增公共 helper，需要先确认 PP 层与 base 层的 include 边界，不能为了去重引入环形依赖。

### 验证

- 本仓完成静态审阅和可用的局部编译检查；父项目集成构建无新增警告。
- 父项目中的 4:2:0 / 4:4:4 directed 回归逐值一致。
- 422 在父项目中端到端（预测→SATD→残差→cost→TQITQ→result→回写）走通；有 golden 时匹配，无 golden 时只记录流程覆盖，不宣称数值正确。

---

## 第二阶段完成标准

- 本仓改动经过完整调用点审阅、边界断言检查和可用的局部编译检查，不引入为独立构建而伪造的父项目接口。
- 集成回父项目后，现有 HEVC 4:2:0 / 4:4:4 directed 测试逐值无回归。
- 422 的 4x8/8x16/16x32 色度 prediction block 都按两个垂直方形 TU 端到端走通；每个 Cb/Cr 的 mode bits 只计一次，两个 TU 的 distortion/bits/CBF/坐标按已确认协议聚合。
- 测试 harness 支持通过 `--chroma 422` 触发 422，且 `ut_intra_set_vpic_data()` 不再强制覆盖。
- 422 directed oracle 不允许非 TQ block/recon 缺失后 fallback；TQ lookup 在 `inf_pu_size` 依赖修正前仍是已知例外。若没有 422 golden，只能声明 random smoke 覆盖流程，不能据此宣称数值正确。
- 420 固定基线的 mode/cost/bits/CBF、TQITQ 请求序列与 Intra2SEL 事件摘要逐值一致；默认 420 与显式 420 一致。
- 两份 `s_chroma_subsampling` 表同步，临时守卫断言清理完毕。
