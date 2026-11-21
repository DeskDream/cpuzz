// add-gpu-more.mjs — 显卡榜扩充：PassMark G3D 真实分值 + 知识库公开规格
// 规则与 add-cpu-more.mjs 一致：匹配不到真实分值的候选一律跳过，不编造分值。
import fs from 'fs';
import vm from 'vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// [name, year, 显存文本, 显存GB, TDP W, 接口]
const CANDIDATES = [
  // ---- NVIDIA 消费级：Kepler ~ Blackwell（2012-2025 主线 + 变体）----
  ['GeForce GTX 680', 2012, '2 GB GDDR5', 2, 195, 'PCIe 3.0'],
  ['GeForce GTX 760', 2013, '2 GB GDDR5', 2, 170, 'PCIe 3.0'],
  ['GeForce GTX 770', 2013, '2 GB GDDR5', 2, 230, 'PCIe 3.0'],
  ['GeForce GTX 780 Ti', 2013, '3 GB GDDR5', 3, 250, 'PCIe 3.0'],
  ['GeForce GTX 960', 2015, '2 GB GDDR5', 2, 120, 'PCIe 3.0'],
  ['GeForce GTX 970', 2014, '4 GB GDDR5', 4, 145, 'PCIe 3.0'],
  ['GeForce GTX 980', 2014, '4 GB GDDR5', 4, 165, 'PCIe 3.0'],
  ['GeForce GTX 980 Ti', 2015, '6 GB GDDR5', 6, 250, 'PCIe 3.0'],
  ['GeForce GTX 1050', 2016, '2 GB GDDR5', 2, 75, 'PCIe 3.0'],
  ['GeForce GTX 1060 3GB', 2016, '3 GB GDDR5', 3, 120, 'PCIe 3.0'],
  ['NVIDIA TITAN V', 2017, '12 GB HBM2', 12, 250, 'PCIe 3.0'],
  ['NVIDIA TITAN RTX', 2018, '24 GB GDDR6', 24, 280, 'PCIe 3.0'],
  ['NVIDIA TITAN Xp', 2017, '12 GB GDDR5X', 12, 250, 'PCIe 3.0'],
  ['GeForce RTX 2060 12GB', 2021, '12 GB GDDR6', 12, 184, 'PCIe 3.0'],
  ['GeForce RTX 3060 8GB', 2022, '8 GB GDDR6', 8, 170, 'PCIe 4.0'],
  ['GeForce RTX 3060 Ti GDDR6X', 2022, '8 GB GDDR6X', 8, 200, 'PCIe 4.0'],
  ['GeForce RTX 3080 12GB', 2022, '12 GB GDDR6X', 12, 350, 'PCIe 4.0'],
  ['GeForce RTX 4060 Ti 16GB', 2023, '16 GB GDDR6', 16, 160, 'PCIe 4.0'],
  ['GeForce RTX 5060 Ti 8GB', 2025, '8 GB GDDR7', 8, 180, 'PCIe 5.0'],
  ['GeForce RTX 5050', 2025, '8 GB GDDR6', 8, 130, 'PCIe 5.0'],

  // ---- NVIDIA 专业/计算卡（捡垃圾 AI 热门）----
  ['Tesla T4', 2018, '16 GB GDDR6', 16, 70, 'PCIe 3.0'],
  ['NVIDIA A10', 2021, '24 GB GDDR6', 24, 150, 'PCIe 4.0'],
  ['NVIDIA A40', 2020, '48 GB GDDR6', 48, 300, 'PCIe 4.0'],
  ['NVIDIA A100 80GB PCIe', 2021, '80 GB HBM2e', 80, 300, 'PCIe 4.0'],
  ['NVIDIA A100-SXM4-40GB', 2020, '40 GB HBM2', 40, 400, 'SXM4'],
  ['RTX A2000', 2021, '6 GB GDDR6', 6, 70, 'PCIe 4.0'],
  ['RTX A4000', 2021, '16 GB GDDR6', 16, 117, 'PCIe 4.0'],
  ['RTX A5000', 2021, '24 GB GDDR6', 24, 230, 'PCIe 4.0'],
  ['RTX A6000', 2020, '48 GB GDDR6', 48, 300, 'PCIe 4.0'],
  ['NVIDIA RTX 6000 Ada Generation', 2022, '48 GB GDDR6', 48, 300, 'PCIe 4.0'],
  ['Quadro P4000', 2017, '8 GB GDDR5', 8, 105, 'PCIe 3.0'],
  ['Quadro P5000', 2016, '16 GB GDDR5X', 16, 180, 'PCIe 3.0'],
  ['Quadro P6000', 2016, '24 GB GDDR5X', 24, 250, 'PCIe 3.0'],

  // ---- AMD：R9/Fury（GCN 1.0-3.0 洋垃圾）----
  ['Radeon R9 280X', 2013, '3 GB GDDR5', 3, 250, 'PCIe 3.0'],
  ['Radeon R9 290', 2013, '4 GB GDDR5', 4, 250, 'PCIe 3.0'],
  ['Radeon R9 290X', 2013, '4 GB GDDR5', 4, 290, 'PCIe 3.0'],
  ['Radeon R9 380X', 2015, '4 GB GDDR5', 4, 190, 'PCIe 3.0'],
  ['Radeon R9 390X', 2015, '8 GB GDDR5', 8, 275, 'PCIe 3.0'],
  ['Radeon R9 FURY X', 2015, '4 GB HBM', 4, 275, 'PCIe 3.0'],
  ['Radeon VII', 2019, '16 GB HBM2', 16, 300, 'PCIe 3.0'],

  // ---- AMD Polaris / 5000 / 6000 / 7000 / 9000 补充 ----
  ['Radeon RX 470', 2016, '4 GB GDDR5', 4, 120, 'PCIe 3.0'],
  ['Radeon RX 480', 2016, '8 GB GDDR5', 8, 150, 'PCIe 3.0'],
  ['Radeon RX 580 2048SP', 2018, '8 GB GDDR5', 8, 185, 'PCIe 3.0'],
  ['Radeon RX 5600 XT', 2020, '6 GB GDDR6', 6, 150, 'PCIe 4.0'],
  ['Radeon RX 6900 XT', 2020, '16 GB GDDR6', 16, 300, 'PCIe 4.0'],
  ['Radeon RX 6950 XT', 2022, '16 GB GDDR6', 16, 330, 'PCIe 4.0'],
  ['Radeon RX 6700', 2021, '10 GB GDDR6', 10, 175, 'PCIe 4.0'],
  ['Radeon RX 7900', 2024, '20 GB GDDR6', 20, 300, 'PCIe 4.0'],
  ['Radeon RX 9060 XT 8GB', 2025, '8 GB GDDR6', 8, 150, 'PCIe 4.0'],

  // ---- AMD 计算卡补充 ----
  ['Radeon Instinct MI50', 2018, '16 GB HBM2', 16, 300, 'PCIe 3.0'],
];

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}
function parseGpuTable(html) {
  const map = new Map();
  const re = /id="gpu[0-9]+"><TD><A HREF="[^"]*gpu=[^"]+&amp;id=[0-9]+">([^<]+)<\/A><\/TD><TD>([0-9,]+)<\/TD>/g;
  let m;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&amp;/g, '&').trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score > 0) map.set(name, score);
  }
  return map;
}

async function main() {
  const live = new Map();
  for (const u of ['https://www.videocardbenchmark.net/high_end_gpus.html', 'https://www.videocardbenchmark.net/gpu_list.php']) {
    for (const [n, s] of parseGpuTable(await get(u))) if (!live.has(n)) live.set(n, s);
  }
  console.log(`PassMark 显卡全量解析 ${live.size} 条`);
  const normLive = new Map();
  for (const [n, s] of live) if (!normLive.has(norm(n))) normLive.set(norm(n), { name: n, score: s });

  const text = fs.readFileSync('data.js', 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const existing = new Set(sandbox.window.LADDERS.gpu.items.map(x => x.name));

  const items = [], skipped = [];
  for (const c of CANDIDATES) {
    const [name, year, vramTxt, vram, tdp, pcie] = c;
    if (existing.has(name)) { skipped.push([name, '已在库']); continue; }
    const hit = normLive.get(norm(name));
    if (!hit) { skipped.push([name, 'PassMark 未匹配']); continue; }
    const brand = name.includes('Radeon') || name.includes('Instinct') ? 'AMD' : name.includes('Arc') ? 'Intel' : 'NVIDIA';
    items.push({ name: hit.name, brand, year, score: hit.score, vramTxt, vram, tdp, pcie });
  }
  console.log(`匹配成功 ${items.length} 条 · 跳过 ${skipped.length} 条`);
  skipped.forEach(([n, r]) => console.log(`  skip: ${n} (${r})`));
  if (!items.length) { console.log('无可入库条目'); return; }

  const lines = items.sort((a, b) => b.score - a.score).map(it => {
    const m = [
      `['显存', ${q(it.vramTxt)}, ${it.vram}, 'high']`,
      `['TDP', '${it.tdp} W', ${it.tdp}, 'low']`,
      `['接口', '${it.pcie}', null, null]`,
    ].join(', ');
    const note = /Tesla|TITAN|A100|A40|Quadro|RTX A|Instinct/.test(it.name) ? `, ['定位', '专业/计算卡 · 二手洋垃圾热门', null, null]` : '';
    return `      { name: ${q(it.name)}, brand: ${q(it.brand)}, year: ${it.year}, score: ${it.score}, m: [${m}${note}] },`;
  }).join('\n');

  // gpu 段之后紧跟 ram 段
  const anchor = '  ram: {';
  const i = text.indexOf(anchor);
  const closeIdx = text.lastIndexOf('],', i);
  let before = text.slice(0, closeIdx);
  const trimmed = before.replace(/\s+$/, '');
  if (!trimmed.endsWith('}') && !trimmed.endsWith(',')) throw new Error('结尾异常: ' + trimmed.slice(-40));
  if (trimmed.endsWith('}')) before = trimmed + ',\n    ';
  const out = before + '\n' + lines + '\n' + text.slice(closeIdx);
  fs.writeFileSync('data.js', out);
  console.log(`已写入 ${items.length} 条，分值全部来自 PassMark G3D 实时榜单`);
}
function q(s) { return `'${String(s).replace(/'/g, "\\'")}'`; }

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
