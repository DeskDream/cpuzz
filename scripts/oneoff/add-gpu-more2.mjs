// add-gpu-more2.mjs — 显卡榜第二批扩充（Titan 系 / Quadro 专业卡 / 入门常青款）
import fs from 'fs';
import vm from 'vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const CANDIDATES = [
  ['TITAN RTX', 2018, '24 GB GDDR6', 24, 280, 'PCIe 3.0'],
  ['NVIDIA TITAN X', 2017, '12 GB GDDR5X', 12, 250, 'PCIe 3.0'],
  ['GeForce GTX TITAN X', 2015, '12 GB GDDR5X', 12, 250, 'PCIe 3.0'],
  ['GeForce GTX TITAN Black', 2014, '6 GB GDDR5', 6, 250, 'PCIe 3.0'],
  ['GeForce GTX Titan', 2013, '6 GB GDDR5', 6, 268, 'PCIe 3.0'],
  ['GeForce GTX TITAN Z', 2014, '12 GB GDDR5', 12, 375, 'PCIe 3.0'],
  ['RTX 6000 Ada Generation', 2022, '48 GB GDDR6', 48, 300, 'PCIe 4.0'],
  ['Quadro RTX 6000', 2018, '24 GB GDDR6', 24, 260, 'PCIe 3.0'],
  ['Quadro RTX 8000', 2018, '48 GB GDDR6', 48, 260, 'PCIe 3.0'],
  ['L40S', 2023, '48 GB GDDR6', 48, 350, 'PCIe 4.0'],
  ['L40', 2023, '48 GB GDDR6', 48, 300, 'PCIe 4.0'],
  ['RTX A1000', 2021, '8 GB GDDR6', 8, 50, 'PCIe 4.0'],
  ['Quadro P1000', 2017, '4 GB GDDR5', 4, 47, 'PCIe 3.0'],
  ['Quadro P2000', 2017, '5 GB GDDR5', 5, 75, 'PCIe 3.0'],
  ['Quadro P2200', 2019, '5 GB GDDR5X', 5, 75, 'PCIe 3.0'],
  ['Quadro M4000', 2015, '8 GB GDDR5', 8, 120, 'PCIe 3.0'],
  ['Quadro M5000', 2015, '8 GB GDDR5', 8, 150, 'PCIe 3.0'],
  ['GeForce GT 1030', 2017, '2 GB GDDR5', 2, 30, 'PCIe 3.0'],
  ['GeForce GTX 1050 3GB', 2018, '3 GB GDDR5', 3, 75, 'PCIe 3.0'],
  ['GeForce GTX 1630', 2022, '4 GB GDDR6', 4, 75, 'PCIe 3.0'],
  ['GeForce GTX 950', 2015, '2 GB GDDR5', 2, 90, 'PCIe 3.0'],
  ['GeForce GTX 750 Ti', 2014, '2 GB GDDR5', 2, 60, 'PCIe 3.0'],
  ['GeForce GTX 750', 2014, '2 GB GDDR5', 2, 55, 'PCIe 3.0'],
  ['GeForce GTX 660', 2012, '2 GB GDDR5', 2, 140, 'PCIe 3.0'],
  ['GeForce GTX 660 Ti', 2012, '2 GB GDDR5', 2, 150, 'PCIe 3.0'],
  ['GeForce RTX 3060 12GB', 2021, '12 GB GDDR6', 12, 170, 'PCIe 4.0'],
  ['Arc A310', 2022, '4 GB GDDR6', 4, 75, 'PCIe 4.0'],
  ['Radeon Pro W6800', 2021, '32 GB GDDR6', 32, 250, 'PCIe 4.0'],
  ['Radeon Pro W7900', 2023, '48 GB GDDR6', 48, 355, 'PCIe 4.0'],
  ['Radeon R9 380', 2015, '4 GB GDDR5', 4, 190, 'PCIe 3.0'],
  ['Radeon R9 270X', 2013, '2 GB GDDR5', 2, 180, 'PCIe 3.0'],
  ['Radeon RX 550', 2017, '4 GB GDDR5', 4, 50, 'PCIe 3.0'],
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
  const normLive = new Map();
  for (const [n, s] of live) if (!normLive.has(norm(n))) normLive.set(norm(n), { name: n, score: s });
  console.log(`PassMark 全量 ${live.size} 条`);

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
    const note = /Titan|TITAN|Quadro|RTX A|L40|Pro W|Tesla|A100/.test(it.name) ? `, ['定位', '专业/计算卡 · 二手洋垃圾热门', null, null]` : '';
    return `      { name: ${q(it.name)}, brand: ${q(it.brand)}, year: ${it.year}, score: ${it.score}, m: [${m}${note}] },`;
  }).join('\n');

  const anchor = '  ram: {';
  const i = text.indexOf(anchor);
  const closeIdx = text.lastIndexOf('],', i);
  let before = text.slice(0, closeIdx);
  const trimmed = before.replace(/\s+$/, '');
  if (!trimmed.endsWith('}') && !trimmed.endsWith(',')) throw new Error('结尾异常: ' + trimmed.slice(-40));
  if (trimmed.endsWith('}')) before = trimmed + ',\n    ';
  const out = before + '\n' + lines + '\n' + text.slice(closeIdx);
  fs.writeFileSync('data.js', out);
  console.log(`已写入 ${items.length} 条`);
}
function q(s) { return `'${String(s).replace(/'/g, "\\'")}'`; }

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
