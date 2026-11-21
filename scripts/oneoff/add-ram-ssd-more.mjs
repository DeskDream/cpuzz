// add-ram-ssd-more.mjs — 内存 / SSD 榜扩充
// 内存：score = 频率 × 通道数 × 8B / 1000（榜单公开口径），全部为真实存在的形态与档位
// SSD：顺序读取为厂商官方标称值，接口/定位为公开事实
import fs from 'fs';
import vm from 'vm';

const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// ---------- 内存候选 ----------
// [name, brand, year, score, 时序文本, 时序数值, 单条规格, 通道数, 平台, 类型标签]
const RAM = [
  // CUDIMM（2025-2026 桌面旗舰）
  ['DDR5-9600', 'DDR5', 2026, 153.6, 'CL46', 46, '16 GB × 2（CUDIMM）', 2, 'LGA1851（CUDIMM 支持）', null],
  ['DDR5-9200', 'DDR5', 2025, 147.2, 'CL44', 44, '16 GB × 2（CUDIMM）', 2, 'LGA1851（CUDIMM 支持）', null],
  // 服务器 DDR5 RDIMM（EPYC Genoa/Turin 12 通道 · Sapphire Rapids 8 通道）
  ['DDR5-6400 ECC RDIMM（12 通道）', 'ECC RDIMM', 2025, 614.4, 'CL52', 52, '64 GB × 12', 12, 'EPYC Turin（SP5）', '服务器 · 当代带宽旗舰'],
  ['DDR5-6000 ECC RDIMM（12 通道）', 'ECC RDIMM', 2024, 576.0, 'CL48', 48, '64 GB × 12', 12, 'EPYC Turin（SP5）', '服务器 · 多通道顶级'],
  ['DDR5-5600 ECC RDIMM（12 通道）', 'ECC RDIMM', 2023, 537.6, 'CL46', 46, '64 GB × 12', 12, 'EPYC Genoa/Turin（SP5）', '服务器 · 12 通道主力'],
  ['DDR5-4800 ECC RDIMM（8 通道）', 'ECC RDIMM', 2022, 307.2, 'CL40', 40, '64 GB × 8', 8, 'Xeon Scalable（LGA4677）/ EPYC', '服务器 · 8 通道标准档'],
  // 服务器 DDR4 RDIMM（Scalable Ice Lake 6 通道）
  ['DDR4-3200 ECC RDIMM（6 通道）', 'ECC RDIMM', 2021, 153.6, 'CL22', 22, '32 GB × 6', 6, 'Xeon Ice Lake（LGA4189）', '服务器 · 六通道平台'],
  // Haswell-EP 四通道 DDR4（X99 洋垃圾配套）
  ['DDR4-1866 ECC RDIMM', 'ECC RDIMM', 2014, 59.7, 'CL13', 13, '16 GB × 4', 4, 'X99 / C612（四通道）', '洋垃圾 X99 配套'],
  // 笔记本 / 整机内存形态
  ['DDR5-6400 SO-DIMM', 'DDR5', 2024, 102.4, 'CL52', 52, '16 GB × 2（SO-DIMM）', 2, 'AMD FP8 / 移动平台', null],
  ['DDR5-5600 SO-DIMM', 'DDR5', 2023, 89.6, 'CL46', 46, '16 GB × 2（SO-DIMM）', 2, '移动平台通用', null],
  ['LPDDR5X-8533', 'LPDDR5', 2025, 136.5, '封装焊死', null, '板载 LPDDR5X', 2, '轻薄本 / 掌机（不可更换）', null],
  ['LPDDR5X-7500', 'LPDDR5', 2024, 120.0, '封装焊死', null, '板载 LPDDR5X', 2, '轻薄本 / 掌机（不可更换）', null],
  ['LPDDR5X-6400', 'LPDDR5', 2023, 102.4, '封装焊死', null, '板载 LPDDR5X', 2, '轻薄本（不可更换）', null],
  ['LPDDR4X-4266', 'LPDDR4', 2021, 68.3, '封装焊死', null, '板载 LPDDR4X', 2, '轻薄本 / 迷你主机（不可更换）', null],
];

// ---------- SSD 候选 ----------
// [name, brand, year, 顺序读, 顺序写, 接口, 定位]
const SSD = [
  // 三星补齐
  ['三星 960 Pro', 'Samsung', 2016, 3500, 2100, 'PCIe 3.0 x4', '经典 PCIe 3.0 旗舰'],
  ['三星 960 EVO', 'Samsung', 2017, 3200, 1900, 'PCIe 3.0 x4', '经典 PCIe 3.0'],
  ['三星 970 EVO', 'Samsung', 2018, 3400, 2500, 'PCIe 3.0 x4', '经典 PCIe 3.0'],
  ['三星 860 QVO', 'Samsung', 2019, 550, 520, 'SATA 6Gbps', 'QLC 大容量入门'],
  ['三星 PM981', 'Samsung', 2018, 3000, 2100, 'PCIe 3.0 x4', 'OEM 拆机条 · 洋垃圾热门'],
  ['三星 PM9A1', 'Samsung', 2020, 7000, 5000, 'PCIe 4.0 x4', 'OEM 拆机条 · 980 Pro 同芯'],
  // WD 补齐
  ['WD 黑盘 SN750', 'WD', 2019, 3470, 2600, 'PCIe 3.0 x4', '经典 PCIe 3.0 旗舰'],
  // 致态 / 长江存储
  ['致态 Ti600', '致态', 2023, 5000, 3600, 'PCIe 4.0 x4', 'QLC 性价比'],
  ['致态 TiPro7100', '致态', 2023, 7000, 6000, 'PCIe 4.0 x4', '高端 NVMe'],
  // 英睿达
  ['英睿达 P5', 'Crucial', 2021, 6600, 5000, 'PCIe 4.0 x4', '高端 NVMe'],
  ['英睿达 P2', 'Crucial', 2021, 2400, 1800, 'PCIe 3.0 x4', 'QLC 入门 NVMe'],
  ['英睿达 P310', 'Crucial', 2025, 7100, 6000, 'PCIe 4.0 x4', '主流 NVMe（2230/2280）'],
  // 金士顿
  ['金士顿 NV3', 'Kingston', 2024, 6000, 5000, 'PCIe 4.0 x4', '主流 NVMe'],
  ['金士顿 A400', 'Kingston', 2018, 500, 350, 'SATA 6Gbps', 'SATA 入门'],
  ['金士顿 KC600', 'Kingston', 2020, 560, 530, 'SATA 6Gbps', 'SATA 旗舰'],
  // 铠侠（原东芝存储）
  ['铠侠 EXCERIA Pro', 'Kioxia', 2022, 7400, 6400, 'PCIe 4.0 x4', '高端 NVMe'],
  ['铠侠 EXCERIA G2', 'Kioxia', 2021, 3400, 3200, 'PCIe 3.0 x4', '主流 NVMe'],
  ['铠侠 RC20', 'Kioxia', 2020, 2100, 1600, 'PCIe 3.0 x4', '入门 NVMe'],
  // 海盗船
  ['海盗船 MP700 Pro', 'Corsair', 2024, 12400, 11600, 'PCIe 5.0 x4', '旗舰 NVMe'],
  ['海盗船 MP700', 'Corsair', 2023, 12300, 6800, 'PCIe 5.0 x4', '旗舰 NVMe'],
  ['海盗船 MP600 Pro XT', 'Corsair', 2022, 7100, 6100, 'PCIe 4.0 x4', '高端 NVMe'],
  // 希捷
  ['希捷 FireCuda 540', 'Seagate', 2023, 12000, 11000, 'PCIe 5.0 x4', '旗舰 NVMe'],
  ['希捷 FireCuda 530', 'Seagate', 2021, 7300, 6000, 'PCIe 4.0 x4', '高端 NVMe'],
  ['希捷 FireCuda 520', 'Seagate', 2020, 5000, 4300, 'PCIe 4.0 x4', '主流 NVMe'],
  // 雷克沙
  ['雷克沙 NM790', 'Lexar', 2024, 7400, 6500, 'PCIe 4.0 x4', '大容量性价比（HMB）'],
  ['雷克沙 NM760', 'Lexar', 2023, 5200, 4600, 'PCIe 4.0 x4', '入门 NVMe（DRAM-less）'],
  ['雷克沙 NM620', 'Lexar', 2020, 3300, 3000, 'PCIe 3.0 x4', '主流 NVMe'],
  // 威刚
  ['威刚 XPG GAMMIX S70 Blade', 'ADATA', 2022, 7400, 5500, 'PCIe 4.0 x4', '高端 NVMe'],
  ['威刚 XPG SX8200 Pro', 'ADATA', 2019, 3500, 3000, 'PCIe 3.0 x4', '经典 PCIe 3.0 人气款'],
  // 宏碁掠夺者（伯泰克代工 · 性价比热门）
  ['宏碁掠夺者 GM7000', 'Acer', 2022, 7400, 6700, 'PCIe 4.0 x4', '高端性价比 NVMe'],
  ['宏碁掠夺者 GM7', 'Acer', 2023, 7000, 6300, 'PCIe 4.0 x4', '主流性价比 NVMe（HMB）'],
  // Intel 拆机（洋垃圾场景常见）
  ['Intel 660p', 'Intel', 2018, 1800, 1800, 'PCIe 3.0 x4', 'QLC 大容量拆机条'],
  // 技嘉 Gen5
  ['技嘉 AORUS Gen5 14000', 'Gigabyte', 2023, 14000, 12000, 'PCIe 5.0 x4', '旗舰 NVMe'],
];

async function main() {
  const text = fs.readFileSync('data.js', 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const L = sandbox.window.LADDERS;
  const ramExist = new Set(L.ram.items.map(x => x.name));
  const ssdExist = new Set(L.ssd.items.map(x => x.name));

  // 内存条目
  const ramLines = RAM.filter(([n]) => !ramExist.has(n)).map(([name, brand, year, score, clTxt, clNum, module, ch, plat, tag]) => {
    const m = [
      `['时序', ${q(clTxt)}, ${clNum == null ? 'null' : clNum}, 'low']`,
      `['单条规格', ${q(module)}, null, null]`,
      `['通道数', ${q(ch === 2 ? '2 通道（双通道）' : ch + ' 通道')}, ${ch}, 'high']`,
      `['平台', ${q(plat)}, null, null]`,
    ].join(', ');
    const note = tag ? `, ['定位', ${q(tag)}, null, null]` : '';
    return `      { name: ${q(name)}, brand: ${q(brand)}, year: ${year}, score: ${score}, m: [${m}${note}] },`;
  });

  // SSD 条目
  const ssdLines = SSD.filter(([n]) => !ssdExist.has(n)).map(([name, brand, year, read, write, iface, tag]) => {
    const m = [
      `['顺序写入', ${q(write + ' MB/s')}, ${write}, 'high']`,
      `['接口', ${q(iface)}, null, null]`,
      `['定位', ${q(tag)}, null, null]`,
    ].join(', ');
    return `      { name: ${q(name)}, brand: ${q(brand)}, year: ${year}, score: ${read}, m: [${m}] },`;
  });

  // 插入：ram 条目追加到 ram items（锚定 ssd 段），ssd 条目追加到 ssd items（锚定 ai 段）
  let out = text;
  if (ramLines.length) {
    out = insertBefore('  ssd: {', ramLines.join('\n'), out);
  }
  if (ssdLines.length) {
    out = insertBefore('  ai: {', ssdLines.join('\n'), out);
  }
  // SSD 新品牌补颜色
  out = out.replace(
    "colors: { Samsung: '#185FA5', WD: '#5F5E5A', Crucial: '#548235', 致态: '#993C1D', Kingston: '#B02A30' },",
    "colors: { Samsung: '#185FA5', WD: '#5F5E5A', Crucial: '#548235', 致态: '#993C1D', Kingston: '#B02A30', Kioxia: '#A30000', Corsair: '#1F2937', Seagate: '#68B048', Lexar: '#0E9AA7', ADATA: '#E3001B', Acer: '#86BC25', Intel: '#0068B5', Gigabyte: '#F6821F' },"
  );
  out = out.replace(
    "colors: { DDR5: '#185FA5', DDR4: '#5F5E5A', DDR3: '#B8A24B', 'ECC RDIMM': '#0F766E', 'ECC UDIMM': '#7C3AED' },",
    "colors: { DDR5: '#185FA5', DDR4: '#5F5E5A', DDR3: '#B8A24B', 'ECC RDIMM': '#0F766E', 'ECC UDIMM': '#7C3AED', LPDDR5: '#9333EA', LPDDR4: '#C084FC' },"
  );
  fs.writeFileSync('data.js', out);
  console.log(`内存新增 ${ramLines.length} 条 · SSD 新增 ${ssdLines.length} 条`);
}

function insertBefore(anchor, lines, text) {
  const i = text.indexOf(anchor);
  if (i === -1) throw new Error('锚点缺失: ' + anchor);
  const closeIdx = text.lastIndexOf('],', i);
  let before = text.slice(0, closeIdx);
  const trimmed = before.replace(/\s+$/, '');
  if (trimmed.endsWith('}')) before = trimmed + ',\n    ';
  else if (!trimmed.endsWith(',')) throw new Error('结尾异常: ' + trimmed.slice(-30));
  return before + '\n' + lines + '\n' + text.slice(closeIdx);
}
function q(s) { return `'${String(s).replace(/'/g, "\\'")}'`; }

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
