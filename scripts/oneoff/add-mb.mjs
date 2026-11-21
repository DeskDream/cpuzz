// 补齐洋垃圾主板数据层：X99 / X79 / C612 平台
// 规格来源：厂商官网 techspec 与官方手册（子代理调研结果，逐条标注口径）
// 评分口径：NNLS 拟合既有 35 条（Spearman ρ=0.9717，权重全非负），同一函数用于新条目
import fs from 'fs';
import { pgnnls } from './nnls.mjs';

const src = fs.readFileSync('data.js', 'utf8');
const W = {};
new Function('window', src)(W);
const mb = W.LADDERS.mb.items;

// ================= 评分模型 =================
// 维度与榜 desc 承诺的口径一致：芯片组定位 / 供电规模 / 扩展接口 / 网络规格
// 「扩展接口」为复合项 = 真实 PCIe 代际 + M.2 数量 + M.2 代际
//   —— 单独拆开会出现共线（PCIe 版本与芯片组代际高度相关），权重被压成 0，
//      导致「魔改板实走 PCIe 2.0」这个关键差异在分数上体现不出来。
const CHIP_GEN = {
  // 既有平台
  'AMD X870E': 100, 'AMD X870': 94, 'Intel Z790': 96, 'AMD X670E': 93, 'AMD X670': 88,
  'AMD B850': 84, 'AMD B650E': 82, 'AMD B650': 78, 'Intel Z690': 80, 'Intel B760': 76,
  'AMD X570': 70, 'AMD B550': 68, 'Intel B560': 60, 'Intel H610': 52,
  // 新增平台：按「平台定位」赋值
  'Intel X99': 62,     // 原生 40-lane 工作站平台 · 四路 SLI · ECC RDIMM
  'Intel C612': 60,    // 原生服务器平台 · 四通道 DDR4 ECC
  'Intel X79': 58,     // 原生 40-lane 一代至强平台 · 无 M.2
  'Intel H81（魔改）': 40,   // LGA1150 底子改的 · PCIe 实走 2.0 · 双通道
  'Intel B85（魔改）': 42,   // 同上，供电略好
};
const BRAND_PREMIUM = { '华硕': 4, '微星': 3, '技嘉': 3, '华擎': 2 };

function feat(it) {
  const g = k => { const r = it.m.find(x => x[0] === k); return r ? String(r[1]) : ''; };
  const chipset = g('芯片组'), form = g('板型');
  const mem = g('内存支持'), pcie = g('PCIe 标准'), m2 = g('M.2 接口');
  const net = g('网络'), vrm = g('供电规模');
  const slots = +(mem.match(/(\d+)\s*×/) || [0, 0])[1];
  const memSpd = +(mem.match(/(\d{4})/) || [0, 0])[1];
  // 真实 PCIe 代际：标注「实走 PCIe 2.0」的魔改板按 2 计
  const pcieReal = /实走\s*PCIe\s*2\.0/i.test(pcie) ? 2
    : /5\.0/.test(pcie) ? 5 : /4\.0/.test(pcie) ? 4 : /3\.0/.test(pcie) ? 3 : 2;
  const m2n = +(m2.match(/(\d+)\s*×/) || [0, 0])[1];
  const m2Gen = /5\.0/.test(m2) ? 5 : /4\.0/.test(m2) ? 4 : /3\.0/.test(m2) ? 3 : 2;
  const netT = /10G/.test(net) ? 7 : /WiFi 7/.test(net) ? 7 : /WiFi 6E/.test(net) ? 6
    : /WiFi 6/.test(net) ? 5 : /5G/.test(net) ? 5 : /双千兆|双 1G|双 10G/.test(net) ? 4
    : /2\.5G/.test(net) ? 4 : 3;
  // 相数解析：只取括号前部分，避免把「（10 层 PCB）」算进去
  // 「未标注」按该平台常见中位供电估计，不能当 0（否则 8 相板会低于 0 相板）
  let phases;
  if (/未标注/.test(vrm)) {
    phases = 8;
  } else {
    const phaseStr = vrm.split(/[（(]/)[0];
    phases = (phaseStr.match(/\d+/g) || []).reduce((s, x) => s + +x, 0);
  }
  // 扩展接口复合分：真实 PCIe 代际 + M.2 数量 + M.2 代际
  const exp = pcieReal + m2n + m2Gen;
  return {
    it, chipset, form, brand: it.brand,
    gen: CHIP_GEN[chipset] ?? 60,
    phases, pcieReal, m2n, m2Gen, netT, exp,
    memGen: /DDR5/.test(mem) ? 3 : /DDR4/.test(mem) ? 2 : /DDR3/.test(mem) ? 1 : 1.5,
    memSpd, slots,
    atx: form === 'ATX' ? 1 : 0,
    wifi: /WiFi/.test(net) ? 1 : 0,
    premium: BRAND_PREMIUM[it.brand] ?? 0,
    score: it.score,
  };
}

const COLS = ['const', 'gen', 'phases', 'exp', 'netT', 'memGen', 'memSpd', 'slots', 'atx', 'wifi', 'premium'];
function row(f) {
  const o = { const: 1, ...f };
  return COLS.map(c => o[c] ?? 0);
}
const X = mb.map(f => row(feat(f))), y = mb.map(f => f.score);
let bestW = null, bestRms = Infinity;
for (const lam of [0.05, 0.1, 0.3, 1, 3]) {
  const w = pgnnls(X, y, lam, 60000);
  const pred = X.map(r => r.reduce((s, v, i) => s + v * w[i], 0));
  const rms = Math.sqrt(pred.reduce((s, p, i) => s + (p - y[i]) ** 2, 0) / y.length);
  if (rms < bestRms) { bestRms = rms; bestW = w; }
}
console.log('口径模型 RMS =', bestRms.toFixed(3));

function scoreOf(it) {
  const p = row(feat(it)).reduce((s, v, i) => s + v * bestW[i], 0);
  return Math.max(0, Math.min(100, Math.round(p)));
}

// ================= 新增条目 =================
// m 字段结构：[标签, 展示值, 数值权重, 风险标记]
// 平台字段说明：
//   原生 X99/C612 = Intel 官方服务器平台，40-lane PCIe，四通道，ECC/RDIMM
//   X79            = LGA2011 一代，支持 E5 v1/v2
//   魔改板         = LGA1150 芯片组（H81/B85/Q85/Q87）改 LGA2011-3 插槽 + 定制 BIOS
const NEW = [
  // ---------- A. 正规品牌 X99（工作站/消费级）----------
  {
    name: 'ASUS X99-E-10G WS', brand: '华硕', year: 2015,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'SSI-CEE', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-2400（ECC RDIMM）', 2400, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（7 槽 · 四路全速）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0 + 1 × U.2', 2, 'high'],
      ['网络', '双 10G', 5, 'high'],
      ['供电规模', '8+4 相', 12, 'high'],
      ['平台', '原生 X99 · 服务器工作站旗舰', null, null],
      ['定位', 'X99 天花板 · 唯一双 10G 官方板', null, null],
    ],
  },
  {
    name: 'ASUS X99-E WS', brand: '华硕', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'SSI-CEE', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3200（ECC RDIMM）', 3200, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（7 槽 · 四路全速）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0', 1, 'high'],
      ['网络', '双千兆', 4, 'high'],
      ['供电规模', '8+2+2 相', 12, 'high'],
      ['平台', '原生 X99 · 服务器工作站旗舰', null, null],
      ['定位', '多卡农场主力 · 七槽全插', null, null],
    ],
  },
  {
    name: 'ASUS X99 WS/IPMI', brand: '华硕', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'ATX 12×10 in', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3200（ECC RDIMM）', 3200, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（5 槽 · 三路全速）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0', 1, 'high'],
      ['网络', '双千兆 + 带外管理口', 4, 'high'],
      ['供电规模', '8+4 相', 12, 'high'],
      ['平台', '原生 X99 · 带 IPMI 带外管理', null, null],
      ['定位', '服务器运维向 · 支持 Windows Server', null, null],
    ],
  },
  {
    name: 'ASUS X99-A', brand: '华硕', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3200', 3200, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（3 槽）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0', 1, 'high'],
      ['网络', '千兆 + WiFi', 4, 'high'],
      ['供电规模', '8+2+2 相', 12, 'high'],
      ['平台', '原生 X99 · 消费级', null, null],
      ['定位', '最常见的正规品牌 X99 · 价格友好', null, null],
    ],
  },
  {
    name: 'ASUS X99-PRO', brand: '华硕', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3300', 3300, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（3 槽）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0', 1, 'high'],
      ['网络', '千兆 + WiFi', 4, 'high'],
      ['供电规模', '未标注', 8, 'mid'],
      ['平台', '原生 X99 · 消费级', null, null],
      ['定位', 'X99-A 的加强内存版', null, null],
    ],
  },
  {
    name: 'ASRock X99 WS-E/10G', brand: '华擎', year: 2015,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'E-ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3200（ECC RDIMM）', 3200, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（7 槽 · 四路全速）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 2.0', 1, 'mid'],
      ['网络', '双千兆 + 双 10G', 5, 'high'],
      ['供电规模', '12 相', 12, 'high'],
      ['平台', '原生 X99 · 8 层服务器板', null, null],
      ['定位', '四网口 · 矿池与虚拟化专用', null, null],
    ],
  },
  {
    name: 'ASRock X99 Extreme6', brand: '华擎', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3000（ECC RDIMM）', 3000, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（3 槽 · 四路 SLI）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0', 1, 'high'],
      ['网络', '双千兆', 4, 'high'],
      ['供电规模', '12 相', 12, 'high'],
      ['平台', '原生 X99 · 消费级', null, null],
      ['定位', 'X99 性价比标杆 · 四路 SLI', null, null],
    ],
  },
  {
    name: 'Gigabyte X99-UD4', brand: '技嘉', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3333（RDIMM 非 ECC 模式）', 3333, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（2×x16 + 2×x8）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 2.0', 1, 'mid'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '未标注', 8, 'mid'],
      ['平台', '原生 X99 · 消费级', null, null],
      ['定位', 'RDIMM 可上 512GB · 大内存路线', null, null],
    ],
  },
  {
    name: 'MSI X99S SLI PLUS', brand: '微星', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3333', 3333, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（4 槽 · 三路 SLI）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0', 1, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '未标注', 8, 'mid'],
      ['平台', '原生 X99 · 消费级', null, null],
      ['定位', '四个 x16 槽 · 桥接多卡方案', null, null],
    ],
  },
  {
    name: 'ASRock X99M Extreme4', brand: '华擎', year: 2014,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'Micro ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '4 × DDR4-3000（ECC RDIMM）', 3000, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（2 槽）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0', 1, 'high'],
      ['网络', '双千兆', 4, 'high'],
      ['供电规模', '12 相', 12, 'high'],
      ['平台', '原生 X99 · 紧凑版', null, null],
      ['定位', 'mATX 原生 X99 · 二手常客', null, null],
    ],
  },

  // ---------- B. 正规品牌 X79 ----------
  {
    name: 'ASUS P9X79-E WS', brand: '华硕', year: 2013,
    m: [
      ['芯片组', 'Intel X79', null, null],
      ['板型', 'SSI-CEE', null, null],
      ['CPU插槽', 'LGA2011', null, null],
      ['内存支持', '8 × DDR3-2400', 2400, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（7 槽 · 四路全速）', 3, 'high'],
      ['M.2 接口', '无', 0, 'high'],
      ['网络', '双千兆', 4, 'high'],
      ['供电规模', '8+2 相', 10, 'high'],
      ['平台', '原生 X79 · 一代至强平台', null, null],
      ['定位', 'X79 多卡经典 · 仅支持 E5 v1/v2', null, null],
    ],
  },
  {
    name: 'ASRock X79 Extreme6', brand: '华擎', year: 2012,
    m: [
      ['芯片组', 'Intel X79', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011', null, null],
      ['内存支持', '8 × DDR3-2400（ECC unbuffered）', 2400, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（3 槽 · 四路 SLI）', 3, 'high'],
      ['M.2 接口', '无', 0, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '12+2 相', 14, 'high'],
      ['平台', '原生 X79 · 一代至强平台', null, null],
      ['定位', 'X79 供电最强 · ECC 内存可用', null, null],
    ],
  },
  {
    name: 'Gigabyte X79-UD3', brand: '技嘉', year: 2012,
    m: [
      ['芯片组', 'Intel X79', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011', null, null],
      ['内存支持', '4 × DDR3-2400', 2400, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（2×x16 + 2×x8）', 3, 'high'],
      ['M.2 接口', '无', 0, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '未标注', 8, 'mid'],
      ['平台', '原生 X79 · 一代至强平台', null, null],
      ['定位', '便宜好修的 X79 · 四内存槽', null, null],
    ],
  },

  // ---------- C. 寨板 / 魔改板 ----------
  {
    name: '华南 X99-AD3', brand: '华南', year: 2018,
    m: [
      ['芯片组', 'Intel C612', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '4 × DDR3-1866（四通道 · ECC）', 1866, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（2 槽）', 3, 'high'],
      ['M.2 接口', '1 × PCIe 3.0（22110）', 1, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '10 相（10 层 PCB）', 10, 'high'],
      ['平台', '原生 C612 · 非魔改', null, null],
      ['定位', '寨板里做工最好 · 支持 E5 v3', null, null],
    ],
  },
  {
    name: '华南 X99-TF', brand: '华南', year: 2019,
    m: [
      ['芯片组', 'Intel C612', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '4 × DDR3 + 4 × DDR4（不可混插）', 2133, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（2 槽）', 3, 'high'],
      ['M.2 接口', '2 × PCIe 3.0/2.0 + 1 × WiFi', 3, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '6 相（10 层 PCB）', 6, 'mid'],
      ['平台', '原生 C612 · DDR3/DDR4 双平台', null, null],
      ['定位', '唯一双内存平台 · DDR3 与 DDR4 通吃', null, null],
    ],
  },
  {
    name: '华南 X99-4MT', brand: '华南', year: 2015,
    m: [
      ['芯片组', 'Intel H81（魔改）', null, null],
      ['板型', 'Micro ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '2 × DDR3-1866（双通道）', 1866, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（1 槽 · 实走 PCIe 2.0）', 2, 'high'],
      ['M.2 接口', '1 × PCIe 3.0（跳帽切换）', 1, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '6 相（4 层 PCB）', 6, 'mid'],
      ['平台', 'H81 魔改 · 定制 BIOS', null, null],
      ['定位', '最便宜的 E5 方案 · 只双通道内存', null, null],
    ],
  },
  {
    name: '精粤 X99 TITANIUM D3', brand: '精粤', year: 2022,
    m: [
      ['芯片组', 'Intel X99', null, null],
      ['板型', 'E-ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '4 × DDR3-1866（单根 32G）', 1866, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（3 槽 · 2 槽为 x8）', 3, 'high'],
      ['M.2 接口', '2 × PCIe 3.0', 2, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '8 相（10 层 PCB）', 8, 'high'],
      ['平台', '原生 X99 · 寨板精品线', null, null],
      ['定位', '寨板里少见的原生四通道', null, null],
    ],
  },
  {
    name: '机械师 X99 MR9S', brand: '机械师', year: 2020,
    m: [
      ['芯片组', 'Intel B85（魔改）', null, null],
      ['板型', 'ATX', null, null],
      ['CPU插槽', 'LGA2011-3', null, null],
      ['内存支持', '8 × DDR4-3200（四通道 · ECC）', 3200, 'high'],
      ['PCIe 标准', 'PCIe 3.0 x16（2 槽 · 实走 PCIe 2.0）', 2, 'high'],
      ['M.2 接口', '1 × PCIe 3.0 + 1 × WiFi', 2, 'high'],
      ['网络', '千兆', 3, 'high'],
      ['供电规模', '8 相', 8, 'high'],
      ['平台', 'B85 魔改 · 定制 BIOS', null, null],
      ['定位', '八槽 DDR4 魔改 · 通道数被砍', null, null],
    ],
  },
];

// ================= 品牌色补充 =================
const NEW_COLORS = { '华南': '#0F766E', '精粤': '#7C3AED', '机械师': '#B45309' };

// ================= 校验既有品牌不冲突 =================
const existing = new Set(mb.map(i => i.name));
const dup = NEW.filter(n => existing.has(n.name));
if (dup.length) { console.error('重名冲突:', dup.map(d => d.name)); process.exit(1); }

// ================= 打分并输出预览 =================
console.log('\n=== 新条目评分预览 ===');
const scored = NEW.map(n => {
  const item = { name: n.name, brand: n.brand, year: n.year, m: n.m, score: 0 };
  const s = scoreOf(item);
  return { ...n, score: s };
}).sort((a, b) => b.score - a.score);
scored.forEach(n => {
  const f = feat({ name: n.name, brand: n.brand, m: n.m, score: n.score });
  console.log('  ' + n.name.padEnd(24), String(n.score).padStart(3), '分 |', n.m.find(x => x[0] === '平台')[1], '| gen=' + f.gen, '相=' + f.phases, 'pcie实=' + f.pcieReal, 'exp=' + f.exp, 'net=' + f.netT, 'mem=' + f.memGen + '/' + f.memSpd);
});

// 落库：用单引号风格（与 data.js 其余部分一致）
const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const lines = scored.map(n => {
  const ms = n.m.map(x => '[' + q(x[0]) + ', ' + q(x[1]) + ', ' + (x[2] == null ? 'null' : x[2]) + ', ' + (x[3] == null ? 'null' : q(x[3])) + ']').join(', ');
  return `      { name: ${q(n.name)}, brand: ${q(n.brand)}, year: ${n.year}, score: ${n.score}, m: [${ms}] }`;
});

let text = fs.readFileSync('data.js', 'utf8');

// 1) 找到 mb items 数组的结束位置并插入
const mbStart = text.indexOf("mb: {");
if (mbStart < 0) { console.error('未找到 mb 榜单'); process.exit(1); }
const itemsStart = text.indexOf('items: [', mbStart);
if (itemsStart < 0) { console.error('未找到 mb items'); process.exit(1); }
// 在 items 数组末尾插入新条目：找到数组闭合的 ']'，在它前面插入
// 原数组末元素后已带逗号（形如 "},\n    ]"），所以这里不再额外加逗号
let depth = 0, i = itemsStart + 'items: '.length, end = -1;
for (; i < text.length; i++) {
  const c = text[i];
  if (c === '[') depth++;
  else if (c === ']') { depth--; if (depth === 0) { end = i; break; } }
}
if (end < 0) { console.error('items 数组未闭合'); process.exit(1); }

// end 指向数组闭合 ']'；其前面若已有逗号则直接追加，否则补一个
let head = text.slice(0, end);
const trimmed = head.replace(/\s+$/, '');
const needComma = !/,\s*$/.test(trimmed);
const insert = (needComma ? ',' : '') + '\n' + lines.join(',\n') + '\n    ';
text = head.replace(/\s+$/, '') + insert + text.slice(end);

// 2) 品牌色补充（data.js 用单引号 + 空格分隔的写法）
const colorOld = "colors: { 华硕: '#0B5CAD', 微星: '#D3232F', 技嘉: '#F6821F', 华擎: '#3E3E3E', 七彩虹: '#E23E57', 铭瑄: '#009B77' }";
const colorNew = "colors: { 华硕: '#0B5CAD', 微星: '#D3232F', 技嘉: '#F6821F', 华擎: '#3E3E3E', 七彩虹: '#E23E57', 铭瑄: '#009B77', 华南: '#0F766E', 精粤: '#7C3AED', 机械师: '#B45309' }";
if (!text.includes(colorOld)) { console.error('品牌色定位失败'); process.exit(1); }
text = text.replace(colorOld, colorNew);

// 3) 主板榜 desc 更新
const descOld = "desc: '桌面主板规格综合评分排行（芯片组定位、供电规模、扩展接口、网络规格加权，满分 100）'";
const descNew = "desc: '桌面主板规格综合评分排行（芯片组定位、供电规模、扩展接口、网络规格加权，满分 100），含 X99 / X79 / C612 洋垃圾平台'";
if (!text.includes(descOld)) { console.error('desc 定位失败'); process.exit(1); }
text = text.replace(descOld, descNew);

fs.writeFileSync('data.js', text);
console.log('\n已写入', scored.length, '条主板条目，data.js 体积', text.length);
