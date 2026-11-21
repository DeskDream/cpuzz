// add-cpu-more.mjs — CPU 榜扩充：PassMark 真实分值 + 知识库公开规格
// 规则：候选型号必须能在 PassMark multithread 全量榜单里匹配到真实分值才入库；
//       匹配不到的（命名差异/榜单未收录）一律跳过并在报告中列出，绝不编造分值。
// 规格（核心线程/加速频率/TDP/接口）为厂商公开参数。
import fs from 'fs';
import vm from 'vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(intel|amd)/, '');

// [name, year, 核心线程文本, 线程数, 加速频率 GHz, TDP W, 接口]
// 洋垃圾区（E5 v1/v2）排在最前 —— 捡垃圾场景的核心型号
const CANDIDATES = [
  // ---- Intel Xeon E5 v1/v2（洋垃圾顶流，LGA2011/2011-3 之前世代）----
  ['Xeon E5-2670', 2012, '8 核 / 16 线程', 16, 3.3, 115, 'LGA2011'],
  ['Xeon E5-2650 v2', 2013, '8 核 / 16 线程', 16, 3.4, 80, 'LGA2011'],
  ['Xeon E5-2680 v2', 2013, '10 核 / 20 线程', 20, 3.6, 115, 'LGA2011'],
  ['Xeon E5-2690 v2', 2013, '10 核 / 20 线程', 20, 3.9, 130, 'LGA2011'],
  ['Xeon E5-2640 v2', 2013, '8 核 / 16 线程', 16, 2.5, 95, 'LGA2011'],
  ['Xeon E5-2630 v2', 2013, '6 核 / 12 线程', 12, 3.1, 80, 'LGA2011'],
  ['Xeon E3-1231 v3', 2014, '4 核 / 8 线程', 8, 3.8, 80, 'LGA1150'],

  // ---- Intel Xeon Scalable（LGA3647/4189，二手服务器热门）----
  ['Xeon Silver 4110', 2017, '8 核 / 16 线程', 16, 3.0, 85, 'LGA3647'],
  ['Xeon Silver 4114', 2017, '10 核 / 20 线程', 20, 2.2, 85, 'LGA3647'],
  ['Xeon Gold 5118', 2017, '12 核 / 24 线程', 24, 2.3, 105, 'LGA3647'],
  ['Xeon Gold 6132', 2017, '14 核 / 28 线程', 28, 2.6, 140, 'LGA3647'],
  ['Xeon Gold 6148', 2017, '20 核 / 40 线程', 40, 2.4, 150, 'LGA3647'],
  ['Xeon Gold 6154', 2017, '18 核 / 36 线程', 36, 3.0, 150, 'LGA3647'],
  ['Xeon Platinum 8160', 2017, '24 核 / 48 线程', 48, 2.4, 150, 'LGA3647'],
  ['Xeon Silver 4210', 2019, '10 核 / 20 线程', 20, 2.2, 85, 'LGA3647'],
  ['Xeon Silver 4214', 2019, '12 核 / 24 线程', 24, 2.2, 85, 'LGA3647'],
  ['Xeon Gold 5218', 2019, '16 核 / 32 线程', 32, 2.3, 125, 'LGA3647'],
  ['Xeon Gold 6226R', 2019, '16 核 / 32 线程', 32, 2.9, 150, 'LGA3647'],
  ['Xeon Gold 6242R', 2019, '20 核 / 40 线程', 40, 3.1, 150, 'LGA3647'],
  ['Xeon Gold 6248R', 2019, '24 核 / 48 线程', 48, 3.0, 165, 'LGA3647'],
  ['Xeon Gold 6230R', 2019, '26 核 / 52 线程', 52, 2.1, 150, 'LGA3647'],
  ['Xeon Platinum 8260', 2019, '24 核 / 48 线程', 48, 2.4, 165, 'LGA3647'],
  ['Xeon Platinum 8280', 2019, '28 核 / 56 线程', 56, 2.7, 205, 'LGA3647'],
  ['Xeon Silver 4310', 2021, '12 核 / 24 线程', 24, 2.1, 120, 'LGA4189'],
  ['Xeon Gold 5318Y', 2021, '24 核 / 48 线程', 48, 2.0, 150, 'LGA4189'],
  ['Xeon Gold 6330', 2021, '28 核 / 56 线程', 56, 2.0, 185, 'LGA4189'],
  ['Xeon Gold 6348', 2021, '28 核 / 56 线程', 56, 2.6, 235, 'LGA4189'],
  ['Xeon Platinum 8380', 2021, '40 核 / 80 线程', 80, 2.3, 270, 'LGA4189'],

  // ---- AMD EPYC（SP3，Naples/Milan，二手服务器）----
  ['EPYC 7302', 2019, '16 核 / 32 线程', 32, 3.0, 155, 'SP3'],
  ['EPYC 7452', 2019, '32 核 / 64 线程', 64, 2.35, 155, 'SP3'],
  ['EPYC 7502', 2019, '32 核 / 64 线程', 64, 2.5, 180, 'SP3'],
  ['EPYC 7642', 2019, '48 核 / 96 线程', 96, 2.3, 225, 'SP3'],
  ['EPYC 7702P', 2019, '64 核 / 128 线程', 128, 2.0, 200, 'SP3'],
  ['EPYC 7742', 2019, '64 核 / 128 线程', 128, 2.25, 225, 'SP3'],
  ['EPYC 7313P', 2021, '16 核 / 32 线程', 32, 3.0, 170, 'SP3'],
  ['EPYC 7443P', 2021, '24 核 / 48 线程', 48, 2.85, 225, 'SP3'],
  ['EPYC 7543P', 2021, '32 核 / 64 线程', 64, 2.8, 225, 'SP3'],
  ['EPYC 7763', 2021, '64 核 / 128 线程', 128, 2.45, 280, 'SP3'],

  // ---- Intel HEDT（LGA2066/2011-3）----
  ['Core i9-10980XE', 2019, '18 核 / 36 线程', 36, 4.8, 165, 'LGA2066'],
  ['Core i9-10940X', 2019, '14 核 / 28 线程', 28, 4.3, 165, 'LGA2066'],
  ['Core i9-10920X', 2019, '12 核 / 24 线程', 24, 4.5, 165, 'LGA2066'],
  ['Core i9-10900X', 2019, '10 核 / 20 线程', 20, 4.6, 165, 'LGA2066'],
  ['Core i9-9980XE', 2018, '18 核 / 36 线程', 36, 4.4, 165, 'LGA2066'],
  ['Core i9-9940X', 2018, '14 核 / 28 线程', 28, 4.4, 165, 'LGA2066'],
  ['Core i9-9920X', 2018, '12 核 / 24 线程', 24, 4.5, 165, 'LGA2066'],
  ['Core i9-9900X', 2018, '10 核 / 20 线程', 20, 4.5, 140, 'LGA2066'],
  ['Core i9-7900X', 2017, '10 核 / 20 线程', 20, 4.5, 140, 'LGA2066'],
  ['Core i9-7820X', 2017, '8 核 / 16 线程', 16, 4.3, 140, 'LGA2066'],
  ['Core i7-7800X', 2017, '6 核 / 12 线程', 12, 4.0, 140, 'LGA2066'],
  ['Xeon W-2295', 2020, '18 核 / 36 线程', 36, 4.6, 165, 'LGA2066'],

  // ---- Intel 桌面 9~14 代 + Core Ultra（LGA1151/1200/1700/1851）----
  ['Core i9-9900KS', 2019, '8 核 / 16 线程', 16, 5.0, 127, 'LGA1151'],
  ['Core i9-9900F', 2019, '8 核 / 16 线程', 16, 5.0, 65, 'LGA1151'],
  ['Core i9-9900', 2019, '8 核 / 16 线程', 16, 5.0, 65, 'LGA1151'],
  ['Core i7-9700F', 2019, '8 核 / 8 线程', 8, 4.7, 65, 'LGA1151'],
  ['Core i5-9600KF', 2019, '6 核 / 6 线程', 6, 4.6, 95, 'LGA1151'],
  ['Core i5-9500', 2019, '6 核 / 6 线程', 6, 4.5, 65, 'LGA1151'],
  ['Core i3-9100', 2019, '4 核 / 4 线程', 4, 4.2, 65, 'LGA1151'],
  ['Core i3-9350K', 2019, '4 核 / 4 线程', 4, 4.6, 95, 'LGA1151'],
  ['Core i5-8600', 2018, '6 核 / 6 线程', 6, 4.3, 65, 'LGA1151'],
  ['Core i3-8350K', 2017, '4 核 / 4 线程', 4, 4.0, 91, 'LGA1151'],
  ['Core i7-8086K', 2018, '6 核 / 12 线程', 12, 5.0, 95, 'LGA1151'],
  ['Core i9-11900F', 2021, '8 核 / 16 线程', 16, 5.1, 65, 'LGA1200'],
  ['Core i7-11700F', 2021, '8 核 / 16 线程', 16, 4.9, 65, 'LGA1200'],
  ['Core i5-11600KF', 2021, '6 核 / 12 线程', 12, 4.9, 125, 'LGA1200'],
  ['Core i5-11500', 2021, '6 核 / 12 线程', 12, 4.6, 65, 'LGA1200'],
  ['Core i9-10900F', 2020, '10 核 / 20 线程', 20, 4.8, 65, 'LGA1200'],
  ['Core i7-10700F', 2020, '8 核 / 16 线程', 16, 4.8, 65, 'LGA1200'],
  ['Core i7-10700KF', 2020, '8 核 / 16 线程', 16, 5.1, 125, 'LGA1200'],
  ['Core i5-10600KF', 2020, '6 核 / 12 线程', 12, 4.8, 125, 'LGA1200'],
  ['Core i5-10500', 2020, '6 核 / 12 线程', 12, 4.5, 65, 'LGA1200'],
  ['Core i3-10300', 2020, '4 核 / 8 线程', 8, 4.4, 65, 'LGA1200'],
  ['Core i3-10320', 2020, '4 核 / 8 线程', 8, 4.6, 65, 'LGA1200'],
  ['Core i7-12700KF', 2021, '12 核 / 20 线程', 20, 5.0, 125, 'LGA1700'],
  ['Core i5-12600KF', 2021, '10 核 / 16 线程', 16, 4.9, 125, 'LGA1700'],
  ['Core i5-12500', 2022, '6 核 / 12 线程', 12, 4.6, 65, 'LGA1700'],
  ['Core i3-12300', 2022, '4 核 / 8 线程', 8, 4.4, 60, 'LGA1700'],
  ['Core i9-13900KF', 2022, '24 核 / 32 线程', 32, 5.8, 125, 'LGA1700'],
  ['Core i9-13900F', 2023, '24 核 / 32 线程', 32, 5.6, 65, 'LGA1700'],
  ['Core i7-13700KF', 2022, '16 核 / 24 线程', 24, 5.4, 125, 'LGA1700'],
  ['Core i5-13600KF', 2022, '14 核 / 20 线程', 20, 5.1, 125, 'LGA1700'],
  ['Core i9-14900KF', 2023, '24 核 / 32 线程', 32, 6.0, 125, 'LGA1700'],
  ['Core i9-14900F', 2024, '24 核 / 32 线程', 32, 5.8, 65, 'LGA1700'],
  ['Core i7-14700KF', 2023, '20 核 / 28 线程', 28, 5.6, 125, 'LGA1700'],
  ['Core i5-14600KF', 2023, '14 核 / 20 线程', 20, 5.3, 125, 'LGA1700'],
  ['Core i3-14100', 2024, '4 核 / 8 线程', 8, 4.7, 60, 'LGA1700'],
  ['Core i5-14500', 2024, '14 核 / 20 线程', 20, 5.0, 65, 'LGA1700'],
  ['Core Ultra 9 285KF', 2024, '24 核 / 24 线程', 24, 5.7, 125, 'LGA1851'],
  ['Core Ultra 7 265KF', 2024, '20 核 / 20 线程', 20, 5.5, 125, 'LGA1851'],
  ['Core Ultra 5 245KF', 2024, '14 核 / 14 线程', 14, 5.2, 125, 'LGA1851'],
  ['Core Ultra 7 265', 2025, '20 核 / 20 线程', 20, 5.3, 65, 'LGA1851'],
  ['Core Ultra 5 225', 2025, '10 核 / 10 线程', 10, 4.9, 65, 'LGA1851'],
  ['Core Ultra 5 235', 2025, '14 核 / 14 线程', 14, 5.0, 65, 'LGA1851'],

  // ---- AMD 桌面 + Threadripper（AM4/AM5/WRX90/sTR4）----
  ['Ryzen 7 1700X', 2017, '8 核 / 16 线程', 16, 3.8, 95, 'AM4'],
  ['Ryzen 5 1300X', 2017, '4 核 / 4 线程', 4, 3.7, 65, 'AM4'],
  ['Ryzen 5 3500X', 2019, '6 核 / 6 线程', 6, 4.1, 65, 'AM4'],
  ['Ryzen 5 3600XT', 2020, '6 核 / 12 线程', 12, 4.5, 105, 'AM4'],
  ['Ryzen 7 3800XT', 2020, '8 核 / 16 线程', 16, 4.7, 105, 'AM4'],
  ['Ryzen 9 3900XT', 2020, '12 核 / 24 线程', 24, 4.7, 105, 'AM4'],
  ['Ryzen 5 5600X3D', 2023, '6 核 / 12 线程', 12, 4.4, 105, 'AM4'],
  ['Ryzen 9 5900XT', 2024, '16 核 / 32 线程', 32, 4.8, 105, 'AM4'],
  ['Ryzen 5 8500G', 2024, '6 核 / 12 线程', 12, 5.0, 65, 'AM5'],
  ['Ryzen 9 7900X3D', 2023, '12 核 / 24 线程', 24, 5.6, 120, 'AM5'],
  ['Ryzen 5 9600', 2025, '6 核 / 12 线程', 12, 5.2, 65, 'AM5'],
  ['Ryzen 7 9700', 2025, '8 核 / 16 线程', 16, 5.5, 65, 'AM5'],
  ['Ryzen 9 9900', 2025, '12 核 / 24 线程', 24, 5.6, 65, 'AM5'],
  ['Ryzen Threadripper 2950X', 2018, '16 核 / 32 线程', 32, 4.4, 180, 'sTR4'],
  ['Ryzen Threadripper 2990WX', 2018, '32 核 / 64 线程', 64, 4.2, 250, 'sTR4'],
  ['Ryzen Threadripper 3960X', 2019, '24 核 / 48 线程', 48, 4.5, 280, 'sTRX4'],
  ['Ryzen Threadripper 3970X', 2019, '32 核 / 64 线程', 64, 4.5, 280, 'sTRX4'],
  ['Ryzen Threadripper 3990X', 2020, '64 核 / 128 线程', 128, 4.3, 280, 'sTRX4'],
  ['Ryzen Threadripper 7980WX', 2023, '64 核 / 128 线程', 128, 5.1, 350, 'sTR5'],
];

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

function parseList(html) {
  const map = new Map();
  const re = /<span class="prdname"\s*>([^<]+)<\/span>(?:(?!<\/li>)[\s\S])*?<span class="count">([\d,]+)</g;
  let m;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&amp;/g, '&').split(' @ ')[0].trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score > 0) map.set(name, score);
  }
  return map;
}

async function main() {
  // 1. 抓 PassMark 全量真实分值
  const live = new Map();
  for (let p = 1; p <= 8; p++) {
    const html = await get(`https://www.cpubenchmark.net/multithread/page${p}`);
    for (const [n, s] of parseList(html)) if (!live.has(n)) live.set(n, s);
  }
  console.log(`PassMark 全量解析 ${live.size} 条`);
  const normLive = new Map();
  for (const [n, s] of live) if (!normLive.has(norm(n))) normLive.set(norm(n), { name: n, score: s });

  // 2. 现有条目（去重）
  const text = fs.readFileSync('data.js', 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const existing = new Set(window_keys(sandbox.window.LADDERS.cpu.items));

  // 3. 候选匹配 —— 有真实分值才入库
  const items = [], skipped = [];
  for (const c of CANDIDATES) {
    const [name, year, coreTxt, threads, boost, tdp, socket] = c;
    if (existing.has(norm(name)) || [...existing].some(e => norm(e) === norm(name))) { skipped.push([name, '已在库']); continue; }
    const hit = normLive.get(norm(name));
    if (!hit) { skipped.push([name, 'PassMark 未匹配']); continue; }
    items.push({ name: hit.name, year, score: hit.score, coreTxt, threads, boost, tdp, socket, brand: name.startsWith('Xeon') || name.startsWith('Core') ? 'Intel' : 'AMD' });
  }

  console.log(`匹配成功 ${items.length} 条 · 跳过 ${skipped.length} 条`);
  skipped.forEach(([n, r]) => console.log(`  skip: ${n} (${r})`));
  if (!items.length) { console.log('无可入库条目'); return; }

  // 4. 生成条目并插入 cpu items 数组末尾（锚点：cpu 段落后紧跟 gpu 段落）
  const lines = items
    .sort((a, b) => b.score - a.score)
    .map(it => {
      const m = [
        `['核心/线程', '${it.coreTxt}', ${it.threads}, 'high']`,
        `['加速频率', '${it.boost} GHz', ${it.boost}, 'high']`,
        `['TDP', '${it.tdp} W', ${it.tdp}, 'low']`,
        `['接口', '${it.socket}', null, null]`,
      ].join(', ');
      const note = /E5-2|E3-1|Xeon (Silver|Gold|Platinum)|EPYC/.test(it.name) ? ", ['定位', '服务器平台 · 二手服务器/洋垃圾热门', null, null]" : '';
      return `      { name: ${q(it.name)}, brand: ${q(it.brand)}, year: ${it.year}, score: ${it.score}, m: [${m}${note}] },`;
    }).join('\n');

  const anchor = '  gpu: {';
  const i = text.indexOf(anchor);
  if (i === -1) throw new Error('找不到插入锚点');
  // cpu items 数组的闭合 ], 在 gpu 段之前 —— 新条目必须插到它【之前】，并保证前一条目带尾逗号
  const closeIdx = text.lastIndexOf('],', i);
  let before = text.slice(0, closeIdx);
  const trimmed = before.replace(/\s+$/, '');
  if (!trimmed.endsWith('}') && !trimmed.endsWith(',')) throw new Error('最后一条条目结尾异常: ' + trimmed.slice(-40));
  if (trimmed.endsWith('}')) before = trimmed + ',\n    ';
  const out = before + '\n' + lines + '\n' + text.slice(closeIdx);
  fs.writeFileSync('data.js', out);
  console.log(`已写入 ${items.length} 条，分值全部来自 PassMark 实时榜单`);
}

function q(s) { return `'${String(s).replace(/'/g, "\\'")}'`; }
function window_keys(items) { return items.map(x => x.name); }

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
