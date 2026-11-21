// add-ai-more.mjs — AI 算力榜补充：公开标称 FP16 密集算力
// 未官方公开的规格一律写「未公开」，绝不编造数值
import fs from 'fs';
import vm from 'vm';

const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// [name, brand, year, FP16 TFLOPS, 显存, 显存带宽, 功耗, 定位]
const AI = [
  ['NVIDIA Tesla V100', 'NVIDIA', 2017, 125, '16 GB HBM2', '900 GB/s', '250 W', '上一代数据中心卡 · 洋垃圾主力'],
  ['NVIDIA Tesla P100', 'NVIDIA', 2016, 21.2, '16 GB HBM2', '732 GB/s', '250 W', '上一代计算卡 · 洋垃圾'],
  ['NVIDIA Tesla P40', 'NVIDIA', 2016, 47, '24 GB GDDR5', '347 GB/s', '250 W', '上一代推理卡 · 洋垃圾主力'],
  ['NVIDIA Tesla P4', 'NVIDIA', 2016, 22, '8 GB GDDR5', '192 GB/s', '75 W', '低功耗推理 · 洋垃圾'],
  ['NVIDIA H100 PCIe', 'NVIDIA', 2022, 756, '80 GB HBM2e', '2 TB/s', '350 W', '数据中心训练/推理（PCIe 版）'],
  ['NVIDIA A40', 'NVIDIA', 2020, 149.7, '48 GB GDDR6', '696 GB/s', '300 W', '数据中心推理/渲染'],
  ['NVIDIA RTX 6000 Ada', 'NVIDIA', 2022, 90.9, '48 GB GDDR6', '960 GB/s', '300 W', '工作站级训练/推理'],
  ['Intel Gaudi 3', 'Intel', 2024, 1835, '128 GB HBM3', '3.7 TB/s', '900 W', '数据中心训练/推理'],
  ['Intel Gaudi 2', 'Intel', 2022, 432, '96 GB HBM2e', '2.45 TB/s', '600 W', '数据中心训练/推理'],
  ['Google TPU v6e（Trillium）', 'Google', 2024, 918, '32 GB HBM', '未公开', '未公开', 'Google 云端推理（第 6 代）'],
  ['Google TPU v5p', 'Google', 2023, 459, '95 GB HBM2e', '2.76 TB/s', '未公开', 'Google 云端训练（第 5 代）'],
  ['Google TPU v4', 'Google', 2022, 275, '32 GB HBM2', '1.2 TB/s', '未公开', 'Google 云端训练/推理'],
  ['AMD Instinct MI300A', 'AMD', 2023, 1226, '128 GB LPDDR5', '5.3 TB/s', '760 W', 'CPU+GPU 混合封装 · 数据中心'],
  ['华为昇腾 910', '华为', 2019, 256, '32 GB HBM2', '1.2 TB/s', '310 W', '初代昇腾 · 上一代数据中心'],
  ['华为昇腾 310P', '华为', 2021, 70, '24 GB LPDDR4X', '约 205 GB/s', '150 W', '推理卡（Atlas 300I 系）'],
  ['摩尔线程 MTT S4000', '摩尔线程', 2024, 98, '48 GB GDDR6', '768 GB/s', '未公开', '国产全功能 GPU · 推理'],
];

async function main() {
  const text = fs.readFileSync('data.js', 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const ai = sandbox.window.LADDERS.ai;
  const existing = new Set(ai.items.map(x => x.name));
  const normLive = new Map(ai.items.map(x => [norm(x.name), true]));

  const items = [], skipped = [];
  for (const c of AI) {
    const [name, brand, year, score, vram, bw, tdp, tag] = c;
    if (existing.has(name) || normLive.has(norm(name))) { skipped.push([name, '已在库']); continue; }
    items.push({ name, brand, year, score, vram, bw, tdp, tag });
  }
  console.log(`新增 ${items.length} 条 · 跳过 ${skipped.length} 条`);
  skipped.forEach(([n, r]) => console.log(`  skip: ${n} (${r})`));
  if (!items.length) return;

  const lines = items.sort((a, b) => b.score - a.score).map(it => {
    const m = [
      `['显存', ${q(it.vram)}, null, 'high']`,
      `['显存带宽', ${q(it.bw)}, null, 'high']`,
      `['功耗', ${q(it.tdp)}, null, 'low']`,
      `['定位', ${q(it.tag)}, null, null]`,
    ].join(', ');
    return `      { name: ${q(it.name)}, brand: ${q(it.brand)}, year: ${it.year}, score: ${it.score}, m: [${m}] },`;
  }).join('\n');

  // ai 段后紧跟 mb 段
  const anchor = '  mb: {';
  const i = text.indexOf(anchor);
  const closeIdx = text.lastIndexOf('],', i);
  let before = text.slice(0, closeIdx);
  const trimmed = before.replace(/\s+$/, '');
  if (trimmed.endsWith('}')) before = trimmed + ',\n    ';
  else if (!trimmed.endsWith(',')) throw new Error('结尾异常: ' + trimmed.slice(-30));
  fs.writeFileSync('data.js', before + '\n' + lines + '\n' + text.slice(closeIdx));
  console.log(`已写入 ${items.length} 条 AI 算力条目`);
}
function q(s) { return `'${String(s).replace(/'/g, "\\'")}'`; }

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
