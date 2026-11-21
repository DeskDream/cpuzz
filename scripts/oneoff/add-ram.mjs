// 补齐服务器 ECC 内存数据层：ECC RDIMM / ECC UDIMM
// 规格来源：Intel ARK 官方 Memory Types + Intel 平台验证文档（子代理调研）
// 评分口径：与内存榜一致 —— 频率 × 通道数 × 8B / 1000（GB/s）
//   现有条目均为双通道（消费级平台）；服务器条目按各自平台的实际通道数计
//   （X99/C612 四通道、Xeon Scalable 六/八通道），这样评分才反映真实可用带宽
import fs from 'fs';

const src = fs.readFileSync('data.js', 'utf8');
const W = {};
new Function('window', src)(W);
const ram = W.LADDERS.ram;

const NEW = [
  // ---------- DDR3 ECC RDIMM（X99 / X79 时代，配 Xeon E5 v1/v2）----------
  {
    name: 'DDR3-1333 ECC RDIMM', brand: 'ECC RDIMM', year: 2011, ch: 4, spd: 1333, cl: 9, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 RDIMM · E5 v1/v2 官方支持档',
    note: 'JEDEC 标准频率 PC3-10600R；E5-2600 v1 官方上限 1600、v2 上限 1866',
  },
  {
    name: 'DDR3-1600 ECC RDIMM', brand: 'ECC RDIMM', year: 2012, ch: 4, spd: 1600, cl: 11, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 RDIMM · 洋垃圾最稳的 DDR3 档位',
    note: 'JEDEC 标准频率 PC3-12800R；E5-2600 v1 官方内存上限即此档',
  },
  {
    name: 'DDR3-1866 ECC RDIMM', brand: 'ECC RDIMM', year: 2013, ch: 4, spd: 1866, cl: 13, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 RDIMM · 仅 E5 v2 官方支持',
    note: 'JEDEC 标准频率 PC3-14900R；需 1.35V DDR3L，E5-2600 v1 与 E7-4800 官方不超 1600',
  },
  {
    name: 'DDR3-2133 ECC RDIMM', brand: 'ECC RDIMM', year: 2014, ch: 4, spd: 2133, cl: 13, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 RDIMM · 超频档，需 BIOS 放开',
    note: 'PC3-17000R 模组标准存在，但无任何一代 Xeon 官方支持此频率，属超频档',
  },

  // ---------- DDR3 ECC UDIMM（与普通 UDIMM 同频，ECC 不降频）----------
  {
    name: 'DDR3-1600 ECC UDIMM', brand: 'ECC UDIMM', year: 2012, ch: 4, spd: 1600, cl: 11, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 ECC UDIMM · 带纠错但不降频',
    note: 'PC3-12800E；ECC 与非 ECC UDIMM 共用同一频率档，降频只因 DPC 数与电压档',
  },
  {
    name: 'DDR3-1866 ECC UDIMM', brand: 'ECC UDIMM', year: 2013, ch: 4, spd: 1866, cl: 13, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 ECC UDIMM · 需 DDR3L 电压',
    note: 'PC3-14900E；1.35V DDR3L + 2DPC 档才到 1866，普通 1.5V 电压最高 1600',
  },

  // ---------- DDR4 ECC RDIMM（Xeon E5 v3/v4 与 Scalable）----------
  {
    name: 'DDR4-2133 ECC RDIMM', brand: 'ECC RDIMM', year: 2014, ch: 4, spd: 2133, cl: 15, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 RDIMM · E5 v3 官方上限',
    note: 'PC4-21300R；Haswell-EP 取消 UDIMM 支持，只能用 RDIMM/LRDIMM',
  },
  {
    name: 'DDR4-2400 ECC RDIMM', brand: 'ECC RDIMM', year: 2016, ch: 4, spd: 2400, cl: 17, cap: '16 GB × 4',
    plat: 'LGA2011-3 · X99 / C612 · 四通道',
    pos: '服务器 RDIMM · E5 v4 官方上限（1DPC）',
    note: 'PC4-24000R；Intel 官方验证：1DPC 2400 / 2DPC 2133 / 3DPC 1600',
  },
  {
    name: 'DDR4-2666 ECC RDIMM', brand: 'ECC RDIMM', year: 2017, ch: 6, spd: 2666, cl: 19, cap: '32 GB × 6',
    plat: 'LGA3647 · Xeon Scalable 一代 · 六通道',
    pos: '服务器 RDIMM · Scalable 官方上限',
    note: 'PC4-26600R；单条最大 64 GB，整机可上 768 GB',
  },
  {
    name: 'DDR4-2933 ECC RDIMM', brand: 'ECC RDIMM', year: 2019, ch: 6, spd: 2933, cl: 21, cap: '32 GB × 6',
    plat: 'LGA3647 · Xeon Scalable 二代 · 六通道',
    pos: '服务器 RDIMM · 128 GB 单条需 LRDIMM',
    note: 'PC4-29300R；普通 RDIMM 单条上限 64 GB，128 GB 单条自 Cascade Lake 起为 3DS LRDIMM',
  },
  {
    name: 'DDR4-3200 ECC RDIMM', brand: 'ECC RDIMM', year: 2021, ch: 8, spd: 3200, cl: 22, cap: '32 GB × 8',
    plat: 'LGA3647 · Xeon Scalable 三代 · 八通道',
    pos: '服务器 RDIMM · 带宽天花板',
    note: 'PC4-32000R；Ice Lake-SP 八通道，整机可上 6 TB',
  },

  // ---------- DDR4 ECC UDIMM（工作站与桌面服务器）----------
  {
    name: 'DDR4-2666 ECC UDIMM', brand: 'ECC UDIMM', year: 2018, ch: 2, spd: 2666, cl: 19, cap: '32 GB × 2',
    plat: 'LGA1200 · Xeon E-2300 系列 · 双通道',
    pos: '工作站 ECC UDIMM · JEDEC 标准档',
    note: 'PC4-26600E；ECC UDIMM 无 XMP 档，3600+ 属消费级超频，不适用于服务器条',
  },
  {
    name: 'DDR4-3200 ECC UDIMM', brand: 'ECC UDIMM', year: 2021, ch: 2, spd: 3200, cl: 22, cap: '32 GB × 2',
    plat: 'LGA1200 · Xeon E-2300 / E-2400 系列 · 双通道',
    pos: '工作站 ECC UDIMM · JEDEC 服务器条标称上限',
    note: 'PC4-32000E；JEDEC 服务器模组最高标称即 3200，非 ECC 消费级能到 3600+ 是靠 XMP/EXPO',
  },
];

// ---------- 打分：频率 × 通道数 × 8B / 1000 ----------
for (const n of NEW) {
  n.score = Math.round(n.spd * n.ch * 8 / 1000 * 100) / 100;
  n.m = [
    ['时序', 'CL' + n.cl, n.cl, 'low'],
    ['单条规格', n.cap, null, null],
    ['通道数', n.ch + ' 通道', n.ch, 'high'],
    ['平台', n.plat, null, null],
    ['定位', n.pos, null, null],
    ['说明', n.note, null, null],
  ];
}

// ---------- 重名检查 ----------
const exist = new Set(ram.items.map(i => i.name));
const dup = NEW.filter(n => exist.has(n.name));
if (dup.length) { console.error('重名:', dup.map(d => d.name)); process.exit(1); }

// ---------- 落库 ----------
const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const lines = NEW.map(n => {
  const ms = n.m.map(x => '[' + q(x[0]) + ', ' + q(x[1]) + ', ' + (x[2] == null ? 'null' : x[2]) + ', ' + (x[3] == null ? 'null' : q(x[3])) + ']').join(', ');
  return `      { name: ${q(n.name)}, brand: ${q(n.brand)}, year: ${n.year}, score: ${n.score}, m: [${ms}] }`;
});

let text = fs.readFileSync('data.js', 'utf8');
const ramStart = text.indexOf('ram: {');
if (ramStart < 0) { console.error('未找到 ram 榜单'); process.exit(1); }
const itemsStart = text.indexOf('items: [', ramStart);
let depth = 0, i = itemsStart + 'items: '.length, end = -1;
for (; i < text.length; i++) {
  const c = text[i];
  if (c === '[') depth++;
  else if (c === ']') { depth--; if (depth === 0) { end = i; break; } }
}
if (end < 0) { console.error('ram items 数组未闭合'); process.exit(1); }
let head = text.slice(0, end);
const trimmed = head.replace(/\s+$/, '');
const needComma = !/,\s*$/.test(trimmed);
text = trimmed + (needComma ? ',' : '') + '\n' + lines.join(',\n') + '\n    ' + text.slice(end);

// 品牌色：服务器内存独立色系，便于一眼区分消费级 vs 服务器条
const colorOld = "colors: { DDR5: '#185FA5', DDR4: '#5F5E5A', DDR3: '#B8A24B' }";
const colorNew = "colors: { DDR5: '#185FA5', DDR4: '#5F5E5A', DDR3: '#B8A24B', 'ECC RDIMM': '#0F766E', 'ECC UDIMM': '#7C3AED' }";
if (!text.includes(colorOld)) { console.error('内存品牌色定位失败'); process.exit(1); }
text = text.replace(colorOld, colorNew);

// 榜单描述：说明服务器条按实际通道数计分
const descOld = "desc: '双通道理论带宽排行（频率 × 通道宽度的标称值）'";
const descNew = "desc: '理论带宽排行（频率 × 通道数 × 8B 字节宽）。消费级条目按双通道计，服务器 ECC 条目按平台实际通道数计，含 RDIMM 与 UDIMM 两种形态'";
if (!text.includes(descOld)) { console.error('内存 desc 定位失败'); process.exit(1); }
text = text.replace(descOld, descNew);

fs.writeFileSync('data.js', text);

console.log('=== 新增服务器内存条目 ===');
NEW.slice().sort((a, b) => b.score - a.score).forEach(n => {
  console.log('  ' + n.name.padEnd(24), String(n.score).padStart(7), 'GB/s |', n.ch + ' 通道 |', n.plat);
});
console.log('\n已写入', NEW.length, '条');
