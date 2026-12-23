/* 演示中的数据（全部来自 research/资料核查.md，2026-12-18 页面信息） */
window.DATA = {
  // 第 16 页：单任务估算费用（按官方价格计算的算术示例）× 编码评测（Artificial Analysis FrontierCode-AA 2.0）
  models: [
    { name: 'DeepSeek V4.1 Flash', cost: 1.26, score: 28.4, speed: 235, price: '¥2 / ¥8' },
    { name: 'MiniMax-M4', cost: 3.48, score: 32.9, speed: 82, price: '¥5 / ¥20' },
    { name: 'DeepSeek V4 Pro', cost: 5.43, score: 17.1, speed: 90, price: '¥9 / ¥27' },
    { name: 'GLM-5.4', cost: 7.80, score: 28.2, speed: 94, price: '¥8 / ¥28', flip: true },
    { name: 'GLM-5.3', cost: 7.80, score: 21.6, speed: 93, price: '¥8 / ¥28', dy: 6 },
    { name: 'Kimi K3.1 Pro', cost: 10.68, score: 25.5, speed: 36, price: '¥13 / ¥68' },
  ],
  modelNote: '横轴：假设一次 Agent 任务累计 200 万输入 token（80% 命中缓存）+ 5 万输出 token，按各家官方价格计算（DeepSeek 为高峰价）。纵轴：Artificial Analysis FrontierCode-AA 2.0（132 个真实开源仓库任务）。圆的大小：输出速度。数据截至 2026-12-18，随时变化。',
  // 第 20 页：GPT-4 水平能力的最低价格（美元 / 百万 token，3:1 混合价）
  cost: [
    { t: '2023.03', v: 37.5, who: 'GPT-4', src: 'Epoch AI' },
    { t: '2025.02', v: 0.175, who: 'Gemini 2.0 Flash', src: 'Epoch AI' },
    { t: '2026.12', v: 0.0575, who: 'gpt-oss-20b', src: 'Gravity（Arena 口径）', other: true },
  ],
  // 第 23 页旁证：Google 第一方模型 API 每分钟处理的 token（十亿），出自 CEO 财报致辞
  usage: [
    { t: '2025.10', v: 7, lab: '70 亿' },
    { t: '2026.02', v: 10, lab: '100 亿+' },
    { t: '2026.04', v: 16, lab: '160 亿+' },
    { t: '2026.07', v: 22, lab: '约 220 亿' },
    { t: '2026.10', v: 32, lab: '近 320 亿' },
  ],
  costNote: '前两点：Epoch AI，以 MMLU 达到 GPT-4 水平为门槛；第三点：Gravity，以 Arena 评级达到原 GPT-4 门槛，口径不同，单独标出，不与前两点连线。Epoch 估计固定能力的价格每年下降约 9～900 倍，因任务而异。',
};
