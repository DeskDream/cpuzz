// fetch-yz.mjs — 补齐「服务器至强 / 矿卡魔改卡」数据层
// 数据源：PassMark 官方榜单
//   CPU 全量表  https://www.cpubenchmark.net/cpu_list.php   → 条目 id / 多核分 / 单核分 / 型号全名
//   CPU 详情页  https://www.cpubenchmark.net/cpu.php?id=NNNN  → Socket / 基础频率 / 加速频率 / 核心 / 线程 / TDP / 首次上榜季度
//   显卡全量表  https://www.videocardbenchmark.net/gpu_list.php → 型号 / G3D 分
//
// 收录范围
//   CPU  —— Xeon E3/E5/E7 的 v3（Haswell-EP / Ivy Bridge-EP，2013–2014）与 v4（Broadwell-EP，2016），
//           含 L 节能版、E7-4800 系列与 W 系列工作站至强
//   显卡 —— CMP 30HX / 40HX、P106-090 / 100、Tesla 计算卡系列、Radeon Instinct MI 系列（矿卡与魔改卡）
//
// 幂等：库中已有的型号自动跳过，只追加不改写，可反复运行。
//   显卡的显存 / TDP / 接口为已停产硬件的固定规格事实（与库内既有条目口径一致），
//   分值一律取自 PassMark 实测榜。

import fs from 'fs';
import vm from 'vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// 想收录的至强型号（白名单，避免把 900+ 个 Xeon 全拉进来）
const WANT_CPU = new Set([
  'E5-2620 v3', 'E5-2630 v3', 'E5-2640 v3', 'E5-2650 v3', 'E5-2660 v3', 'E5-2678 v3', 'E5-2680 v3',
  'E5-2690 v3', 'E5-2696 v3', 'E5-2697 v3', 'E5-2698 v3', 'E5-2699 v3',
  'E5-2620L v3', 'E5-2630L v3', 'E5-2650L v3', 'E5-1650 v3',
  'E5-1680 v4', 'E5-2620 v4', 'E5-2630 v4', 'E5-2650 v4', 'E5-2660 v4', 'E5-2670 v4', 'E5-2678 v4',
  'E5-2680 v4', 'E5-2690 v4', 'E5-2696 v4', 'E5-2697 v4', 'E5-2698 v4', 'E5-2699 v4',
  'E3-1220 v3', 'E3-1230 v3', 'E3-1270 v3', 'E3-1280 v3',
  'E3-1220 v4', 'E3-1230 v4', 'E3-1270 v4', 'E3-1280 v4',
  'E7-2760 v3', 'E7-2770 v3', 'E7-2790 v3', 'E7-4800 v3', 'E7-4820 v3', 'E7-4850 v3',
  'E7-4820 v4', 'E7-4850 v4',
  'W-2145', 'W-2145 v4', 'W-3235', 'W-3245',
]);

// 想收录的矿卡 / 魔改卡 / 计算卡
const WANT_GPU = new Set([
  'CMP 30HX', 'CMP 40HX', 'P106-090', 'P106-100',
  'Tesla P4', 'Tesla P40', 'Tesla K20', 'Tesla K20m', 'Tesla K40', 'Tesla K40c', 'Tesla M40',
  'Tesla P100-PCIE-16GB', 'Tesla V100-PCIE-16GB', 'Tesla V100-SXM2-16GB',
  'Radeon Instinct MI25 MxGPU', 'Radeon Instinct MI60',
]);

// 已停产硬件的固定规格事实：显存容量(GB) / 显存类型 / TDP(W) / 接口 / 品牌 / 上市年份 / 定位
const GPU_SPEC = {
  'CMP 30HX': ['6 GB GDDR5', 6, 130, 'PCIe 3.0', 'NVIDIA', 2020, '矿卡 · 魔改后为 GTX 1060 6G 等效'],
  'CMP 40HX': ['8 GB GDDR6', 8, 165, 'PCIe 3.0', 'NVIDIA', 2020, '矿卡 · 魔改后为 GTX 1070 等效'],
  'P106-090': ['3 GB GDDR5', 3, 172, 'PCIe 3.0', 'NVIDIA', 2017, '魔改计算卡 · 需刷驱动无输出'],
  'P106-100': ['6 GB GDDR5', 6, 180, 'PCIe 3.0', 'NVIDIA', 2017, '魔改计算卡 · 需刷驱动无输出'],
  'Tesla P4': ['8 GB GDDR5', 8, 75, 'PCIe 3.0', 'NVIDIA', 2016, '低功耗计算卡 · 无输出需亮机卡'],
  'Tesla P40': ['24 GB GDDR5', 24, 250, 'PCIe 3.0', 'NVIDIA', 2016, '矿卡 · 大显存推理常客'],
  'Tesla K20': ['6 GB GDDR5', 6, 225, 'PCIe 3.0', 'NVIDIA', 2012, '老矿卡 · 深度学习入门'],
  'Tesla K20m': ['5 GB GDDR5', 5, 225, 'PCIe 3.0', 'NVIDIA', 2014, '老矿卡 · 无输出需亮机卡'],
  'Tesla K40': ['12 GB GDDR5', 12, 250, 'PCIe 3.0', 'NVIDIA', 2013, '老矿卡 · 无输出需亮机卡'],
  'Tesla K40c': ['12 GB GDDR5', 12, 250, 'PCIe 3.0', 'NVIDIA', 2014, '老矿卡 · 无输出需亮机卡'],
  'Tesla M40': ['24 GB GDDR5', 24, 250, 'PCIe 3.0', 'NVIDIA', 2015, '矿卡 · 24G 大显存'],
  'Tesla P100-PCIE-16GB': ['16 GB HBM2', 16, 250, 'PCIe 3.0', 'NVIDIA', 2016, '数据中心卡 · Pascal 推理主力'],
  'Tesla V100-PCIE-16GB': ['16 GB HBM2', 16, 250, 'PCIe 3.0', 'NVIDIA', 2017, '数据中心卡 · 洋垃圾 AI 算力首选'],
  'Tesla V100-SXM2-16GB': ['16 GB HBM2', 16, 300, 'SXM2', 'NVIDIA', 2017, '数据中心卡 · 仅限 SXM 模组'],
  'Radeon Instinct MI25 MxGPU': ['16 GB HBM2', 16, 350, 'PCIe 3.0', 'AMD', 2015, '专业挖矿卡 · 无输出需外加涡轮'],
  'Radeon Instinct MI60': ['32 GB HBM2', 32, 300, 'PCIe 3.0', 'AMD', 2016, '专业矿卡 · 无输出需外加涡轮'],
};

async function get(url, ref) {
  const headers = { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' };
  if (ref) headers['Referer'] = ref;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers });
      if (r.ok) return await r.text();
      console.log(`  ! ${url} HTTP ${r.status}`);
    } catch (e) { console.log(`  ! ${url} ${e.message}`); }
    await new Promise(r => setTimeout(r, 1200 * (i + 1)));
  }
  return null;
}

async function mapLimit(arr, limit, fn) {
  const out = new Array(arr.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, arr.length) }, async () => {
    while (i < arr.length) { const k = i++; out[k] = await fn(arr[k], k); }
  }));
  return out;
}

// ---- CPU 全量表解析 ----
function parseCpuList(html) {
  const map = new Map();
  const re = /id="cpu(\d+)"[^>]*>[\s\S]{0,240}?<a href="[^"]*"[^>]*>([^<]+)<\/a><\/td><td>([\d,]+)<\/td><td>([\d,]+)<\/td>/g;
  let m;
  while ((m = re.exec(html))) {
    const full = m[2].replace(/&amp;/g, '&').trim();
    const multi = parseInt(m[3].replace(/,/g, ''), 10);
    const single = parseInt(m[4].replace(/,/g, ''), 10);
    if (!full || !multi) continue;
    map.set(full, { id: m[1], full, multi, single });
  }
  return map;
}

// ---- CPU 详情页规格 ----
function parseCpuDetail(html) {
  const g = re => { const m = html.match(re); return m ? m[1] : null; };
  const q = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
  const socket = g(/Socket:\s*([A-Z0-9\-]+)/i);
  const base = q.match(/Clockspeed:\s*([\d.]+)\s*GHz/i);
  const turbo = q.match(/Turbo Speed:\s*([\d.]+)\s*GHz/i);
  const cores = q.match(/Cores:\s*(\d+)/i);
  const threads = q.match(/Threads:\s*(\d+)/i);
  const tdp = q.match(/Typical TDP:\s*(\d+)\s*W/i);
  const seen = html.match(/First Seen on Charts:<\/strong>\s*(Q[1-4]\s+\d{4})/i);
  return {
    socket: socket || null,
    base: base ? parseFloat(base[1]) : null,
    turbo: turbo ? parseFloat(turbo[1]) : null,
    cores: cores ? parseInt(cores[1], 10) : null,
    threads: threads ? parseInt(threads[1], 10) : null,
    tdp: tdp ? parseInt(tdp[1], 10) : null,
    seen: seen ? seen[1] : null,
  };
}

// ---- 显卡全量表解析 ----
function parseGpuList(html) {
  const map = new Map();
  const re = /id="gpu\d+"><TD><A HREF="[^"]*">([^<]+)<\/A><\/TD><TD>([\d,]+)<\/TD>/g;
  let m;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&amp;/g, '&').trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score) map.set(name, score);
  }
  return map;
}

// ---- data.js 定点插入 ----
function insertItems(text, ladderKey, lines) {
  const start = text.indexOf(`  ${ladderKey}: {`);
  if (start < 0) throw new Error('找不到榜 ' + ladderKey);
  const itemsAt = text.indexOf('items: [', start);
  const closeAt = text.indexOf('\n    ],', itemsAt);
  if (itemsAt < 0 || closeAt < 0) throw new Error('找不到榜 ' + ladderKey + ' 的 items 结尾');
  return text.slice(0, closeAt + 1) + lines.join('\n') + '\n' + text.slice(closeAt + 1);
}

function insertSingle(text, lines) {
  const start = text.indexOf('window.SINGLE = {');
  const closeAt = text.indexOf('\n  },\n};', start);
  if (start < 0 || closeAt < 0) throw new Error('找不到 SINGLE 块');
  return text.slice(0, closeAt + 1) + lines.join('\n') + '\n' + text.slice(closeAt + 1);
}

function esc(s) { return String(s).replace(/'/g, "\\'"); }

async function main() {
  let text = fs.readFileSync('data.js', 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const ladders = sandbox.window.LADDERS;
  const have = new Set(ladders.cpu.items.map(x => x.name));
  const haveGpu = new Set(ladders.gpu.items.map(x => x.name));

  // ---------- CPU ----------
  console.log('抓取 PassMark CPU 全量表…');
  const cpuHtml = await get('https://www.cpubenchmark.net/cpu_list.php', 'https://www.cpubenchmark.net/');
  if (!cpuHtml) throw new Error('CPU 全量表抓取失败');
  const cpuList = parseCpuList(cpuHtml);
  console.log(`  解析到 ${cpuList.size} 条`);

  const targets = [];
  for (const [, v] of cpuList) {
    const bare = v.full.split(' @ ')[0].trim();
    const m = /^Intel Xeon (.+)$/.exec(bare);
    if (!m) continue;
    const code = m[1];
    if (!WANT_CPU.has(code)) continue;
    const display = 'Xeon ' + code;
    if (have.has(display)) continue;
    targets.push({ code, display, ...v });
  }
  console.log(`  待收录至强 ${targets.length} 款，开始抓详情页规格`);

  const details = await mapLimit(targets, 5, async t => {
    const html = await get(`https://www.cpubenchmark.net/cpu.php?id=${t.id}`, 'https://www.cpubenchmark.net/cpu_list.php');
    if (!html) return null;
    return { ...t, spec: parseCpuDetail(html) };
  });

  const cpuLines = [], singleLines = [];
  const skipped = [];
  for (const t of details) {
    if (!t) { skipped.push('详情页失败'); continue; }
    const s = t.spec;
    if (!s.cores || !s.threads || !s.tdp) { skipped.push(`${t.display} 规格字段缺失`); continue; }
    const year = s.seen ? parseInt(s.seen.match(/\d{4}/)[0], 10) : (t.code.endsWith('v4') ? 2016 : 2013);
    const turbo = s.turbo;
    const m = [
      ['核心/线程', `${s.cores} 核 / ${s.threads} 线程`, s.threads, 'high'],
      ['加速频率', turbo ? `${turbo} GHz` : '不支持睿频', turbo, 'high'],
      ['TDP', `${s.tdp} W`, s.tdp, 'low'],
      ['接口', s.socket || 'LGA2011-3', null, null],
      ['定位', t.code.startsWith('W-') ? '工作站至强' : (s.tdp <= 85 ? '服务器至强 · 低功耗常客' : '服务器至强 · 洋垃圾主力'), null, null],
    ];
    cpuLines.push(`      { name: '${esc(t.display)}', brand: 'Intel', year: ${year}, score: ${t.multi}, m: [${m.map(x => `['${x[0]}', '${esc(x[1])}', ${x[2]}, ${x[3] ? `'${x[3]}'` : 'null'}]`).join(', ')}] },`);
    singleLines.push(`    '${esc(t.display)}': ${t.single},`);
  }

  // ---------- 显卡 ----------
  console.log('抓取 PassMark 显卡全量表…');
  const gpuHtml = await get('https://www.videocardbenchmark.net/gpu_list.php', 'https://www.videocardbenchmark.net/');
  if (!gpuHtml) throw new Error('显卡全量表抓取失败');
  const gpuList = parseGpuList(gpuHtml);
  console.log(`  解析到 ${gpuList.size} 条`);

  const gpuLines = [];
  for (const [name, score] of gpuList) {
    if (!WANT_GPU.has(name)) continue;
    if (haveGpu.has(name)) continue;
    const sp = GPU_SPEC[name];
    if (!sp) { skipped.push(`${name} 缺规格表`); continue; }
    const [mem, memNum, tdp, iface, brand, year, pos] = sp;
    const m = [
      ['显存', mem, memNum, 'high'],
      ['TDP', `${tdp} W`, tdp, 'low'],
      ['接口', iface, null, null],
      ['定位', pos, null, null],
    ];
    gpuLines.push(`      { name: '${esc(name)}', brand: '${brand}', year: ${year}, score: ${score}, m: [${m.map(x => `['${x[0]}', '${esc(x[1])}', ${x[2]}, ${x[3] ? `'${x[3]}'` : 'null'}]`).join(', ')}] },`);
  }

  if (!cpuLines.length && !gpuLines.length) {
    console.log('没有新增条目，无需写入');
    return;
  }

  if (cpuLines.length) { text = insertItems(text, 'cpu', cpuLines); text = insertSingle(text, singleLines); }
  if (gpuLines.length) text = insertItems(text, 'gpu', gpuLines);

  // 榜单描述同步更新
  text = text.replace(
    "desc: '桌面端处理器综合多核性能排行（PassMark 风格分值），覆盖 2013–2025 主流型号'",
    "desc: '处理器综合多核性能排行（PassMark 风格分值），覆盖 2013–2026 主流型号，含 Xeon E3/E5/E7 至强 v3/v4 服务器型号'"
  );
  text = text.replace(
    "desc: '消费级显卡 3D 性能排行（PassMark G3D 风格分值），覆盖 2016–2025 主流型号'",
    "desc: '显卡 3D 性能排行（PassMark G3D 风格分值），覆盖 2012–2025 主流型号，含 CMP 矿卡、P106 与 Tesla 计算卡'"
  );

  fs.writeFileSync('data.js', text);
  console.log(`\n写入 CPU ${cpuLines.length} 条 · 显卡 ${gpuLines.length} 条`);
  if (skipped.length) { console.log('跳过：'); skipped.forEach(s => console.log('  - ' + s)); }
}

main().catch(e => { console.error('同步失败:', e.message); process.exit(1); });
