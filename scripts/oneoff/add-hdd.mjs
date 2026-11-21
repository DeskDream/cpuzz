// HDD 榜数据写入 data.js（幂等，可重跑）
// 分值来源：PassMark harddrivebenchmark.net/hdd-list 全 21 页实抓（_hdd_all.json）
// 防脏数据：每个型号必须命中唯一条目、容量与规格匹配、PassMark Rank >= 6000（机械盘不可能排进 SSD 区）
import fs from 'fs';

const ALL = JSON.parse(fs.readFileSync('_hdd_all.json', 'utf8'));
const S = fs.readFileSync('data.js', 'utf8');
if (S.includes("key: 'hdd'")) { console.log('hdd 已存在，跳过'); process.exit(0); }

// model: PassMark 匹配用型号码（含变体时数组），cap: 标称容量TB（校验用，允许 ±20%），spec: 规格
const MODELS = [
  // ---- 希捷 企业级 ----
  { model: ['ST14000NM001G'], name: '希捷 Exos X16 14TB', brand: '希捷', year: 2019, cap: 14, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['ST16000NM000J'], name: '希捷 Exos X18 16TB', brand: '希捷', year: 2020, cap: 16, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['ST16000NM002H'], name: '希捷 Exos X16 16TB', brand: '希捷', year: 2019, cap: 16, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['ST18000NM002J'], name: '希捷 Exos X18 18TB', brand: '希捷', year: 2020, cap: 18, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['ST12000NM000J'], name: '希捷 Exos X18 12TB', brand: '希捷', year: 2020, cap: 12, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['ST12000NM0127'], name: '希捷 Exos X12 12TB', brand: '希捷', year: 2018, cap: 12, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['ST10000NM0016'], name: '希捷 Exos X10 10TB', brand: '希捷', year: 2017, cap: 10, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['ST8000NM000A'], name: '希捷 Exos 7E8 8TB', brand: '希捷', year: 2021, cap: 8, rpm: 7200, cache: 128, tier: '企业级' },
  { model: ['ST8000NM017B'], name: '希捷 Exos 7E8 8TB（NM017B）', brand: '希捷', year: 2019, cap: 8, rpm: 7200, cache: 128, tier: '企业级' },
  { model: ['ST8000NM0055'], name: '希捷 企业容量 3.5 8TB', brand: '希捷', year: 2016, cap: 8, rpm: 7200, cache: 128, tier: '企业级' },
  // ---- 希捷 NAS / 监控 / 桌面 ----
  { model: ['ST10000DM0004'], name: '希捷 酷鱼 Pro 10TB', brand: '希捷', year: 2017, cap: 10, rpm: 7200, cache: 256, tier: '桌面旗舰' },
  { model: ['ST16000VE000'], name: '希捷 SkyHawk AI 16TB', brand: '希捷', year: 2020, cap: 16, rpm: 7200, cache: 256, tier: '监控' },
  { model: ['ST10000VX0004'], name: '希捷 SkyHawk AI 10TB', brand: '希捷', year: 2018, cap: 10, rpm: 7200, cache: 256, tier: '监控' },
  { model: ['ST8000VX010'], name: '希捷 SkyHawk 8TB', brand: '希捷', year: 2019, cap: 8, rpm: 7200, cache: 256, tier: '监控' },
  { model: ['ST4000VX016'], name: '希捷 SkyHawk 4TB', brand: '希捷', year: 2021, cap: 4, rpm: 5400, cache: 256, tier: '监控' },
  { model: ['ST4000VX000'], name: '希捷 SkyHawk 4TB（VX000）', brand: '希捷', year: 2015, cap: 4, rpm: 5900, cache: 64, tier: '监控' },
  { model: ['ST12000VN0007'], name: '希捷 IronWolf 12TB', brand: '希捷', year: 2019, cap: 12, rpm: 7200, cache: 256, tier: 'NAS' },
  { model: ['ST14000VN0008'], name: '希捷 IronWolf Pro 14TB', brand: '希捷', year: 2019, cap: 14, rpm: 7200, cache: 256, tier: 'NAS' },
  { model: ['ST10000VN0008'], name: '希捷 IronWolf Pro 10TB', brand: '希捷', year: 2019, cap: 10, rpm: 7200, cache: 256, tier: 'NAS' },
  { model: ['ST8000VN007'], name: '希捷 IronWolf 8TB', brand: '希捷', year: 2016, cap: 8, rpm: 7200, cache: 64, tier: 'NAS' },
  { model: ['ST4000DM000'], name: '希捷 NAS 4TB', brand: '希捷', year: 2014, cap: 4, rpm: 5900, cache: 64, tier: 'NAS', capLoose: true },
  // ---- WD ----
  { model: ['WD202KFGX'], name: 'WD 红盘 Plus 20TB', brand: 'WD', year: 2021, cap: 20, rpm: 7200, cache: 512, tier: 'NAS' },
  { model: ['WD181KFGX'], name: 'WD 红盘 Pro 18TB', brand: 'WD', year: 2020, cap: 18, rpm: 7200, cache: 512, tier: 'NAS' },
  { model: ['WD141KFGX'], name: 'WD 红盘 Pro 14TB', brand: 'WD', year: 2019, cap: 14, rpm: 7200, cache: 512, tier: 'NAS' },
  { model: ['WD120EFBX'], name: 'WD 红盘 Plus 12TB', brand: 'WD', year: 2020, cap: 12, rpm: 7200, cache: 256, tier: 'NAS' },
  { model: ['WD80EFBX'], name: 'WD 红盘 Plus 8TB', brand: 'WD', year: 2020, cap: 8, rpm: 7200, cache: 256, tier: 'NAS' },
  { model: ['WD80EFZZ'], name: 'WD 红盘 Plus 8TB（EFZZ）', brand: 'WD', year: 2021, cap: 8, rpm: 7200, cache: 128, tier: 'NAS' },
  { model: ['WD141KRYZ'], name: 'WD 金盘 14TB', brand: 'WD', year: 2019, cap: 14, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['WD121KRYZ'], name: 'WD 金盘 12TB', brand: 'WD', year: 2018, cap: 12, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['WD102KRYZ'], name: 'WD 金盘 10TB', brand: 'WD', year: 2018, cap: 10, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['WD8003FRYZ'], name: 'WD 金盘 8TB', brand: 'WD', year: 2017, cap: 8, rpm: 7200, cache: 128, tier: '企业级' },
  { model: ['WD101PURZ'], name: 'WD 紫盘 10TB', brand: 'WD', year: 2020, cap: 10, rpm: 7200, cache: 256, tier: '监控' },
  { model: ['WD82PURZ'], name: 'WD 紫盘 8TB（82PURZ）', brand: 'WD', year: 2020, cap: 8, rpm: 7200, cache: 128, tier: '监控' },
  { model: ['WD81PURZ'], name: 'WD 紫盘 8TB（81PURZ）', brand: 'WD', year: 2019, cap: 8, rpm: 5400, cache: 128, tier: '监控' },
  { model: ['WD30PURX'], name: 'WD 紫盘 3TB', brand: 'WD', year: 2016, cap: 3, rpm: 5400, cache: 64, tier: '监控' },
  { model: ['WD8002FZBX'], name: 'WD 黑盘 8TB', brand: 'WD', year: 2021, cap: 8, rpm: 7200, cache: 256, tier: '桌面旗舰' },
  { model: ['WD1003FZEX'], name: 'WD 黑盘 1TB', brand: 'WD', year: 2013, cap: 1, rpm: 7200, cache: 64, tier: '桌面旗舰' },
  { model: ['WD10EZEX'], name: 'WD 蓝盘 1TB', brand: 'WD', year: 2013, cap: 1, rpm: 7200, cache: 64, tier: '桌面入门' },
  { model: ['WD60EZRZ'], name: 'WD 蓝盘 6TB', brand: 'WD', year: 2016, cap: 6, rpm: 5400, cache: 64, tier: '桌面入门' },
  { model: ['WD30EZRX'], name: 'WD 绿盘 3TB', brand: 'WD', year: 2011, cap: 3, rpm: 5400, cache: 64, tier: '桌面入门', capLoose: true },
  // ---- 东芝 ----
  { model: ['HDWD240'], name: '东芝 P300 4TB', brand: '东芝', year: 2017, cap: 4, rpm: 7200, cache: 128, tier: '桌面主流' },
  { model: ['HDWD120'], name: '东芝 P300 2TB', brand: '东芝', year: 2016, cap: 2, rpm: 7200, cache: 64, tier: '桌面主流' },
  { model: ['HDWD110'], name: '东芝 P300 1TB', brand: '东芝', year: 2015, cap: 1, rpm: 7200, cache: 64, tier: '桌面入门' },
  { model: ['HDWD105'], name: '东芝 P300 500GB', brand: '东芝', year: 2015, cap: 0.5, rpm: 7200, cache: 32, tier: '桌面入门' },
  { model: ['MD04ACA200'], name: '东芝 企业容量 2TB', brand: '东芝', year: 2015, cap: 2, rpm: 7200, cache: 128, tier: '企业级' },
  // ---- HGST / Ultrastar ----
  { model: ['WUH722020BLE6L4'], name: 'HGST HC560 20TB', brand: 'HGST', year: 2021, cap: 20, rpm: 7200, cache: 512, tier: '企业级' },
  { model: ['WUH721818ALE6L4'], name: 'HGST HC550 18TB', brand: 'HGST', year: 2020, cap: 18, rpm: 7200, cache: 512, tier: '企业级' },
  { model: ['WUH721414ALE6L4'], name: 'HGST HC510 14TB', brand: 'HGST', year: 2019, cap: 14, rpm: 7200, cache: 512, tier: '企业级' },
  { model: ['HUH721010ALE604'], name: 'HGST HC310 10TB', brand: 'HGST', year: 2016, cap: 10, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['HUH721212ALE600'], name: 'HGST HC320 12TB', brand: 'HGST', year: 2018, cap: 12, rpm: 7200, cache: 256, tier: '企业级' },
  { model: ['HUH728080ALE600'], name: 'HGST He8 8TB', brand: 'HGST', year: 2015, cap: 8, rpm: 7200, cache: 128, tier: '企业级' },
];

const capDisp = tb => tb >= 1 ? `${tb} TB` : `${Math.round(tb * 1000)} GB`;
const items = [];
const problems = [];
for (const m of MODELS) {
  const hits = ALL.filter(r => m.model.some(code => r.name.toUpperCase().includes(code)) && !/SSD|NVMe|M\.2/i.test(r.name));
  // 容量 ±20% 校验：容量对不上 = 错报条目
  const good = hits.filter(r => {
    const cap = parseFloat(r.capacity) * (r.capacity.includes('TB') ? 1 : 1 / 1000);
    return (m.capLoose || Math.abs(cap - m.cap) / m.cap <= 0.2) && r.io >= 6000 && r.score >= 400 && r.score <= 3200;
  });
  if (!good.length) { problems.push(`${m.name}: 未命中（候选 ${hits.map(h => `${h.name}[${h.capacity}]=${h.score}`).join('; ') || '无'}）`); continue; }
  const best = good.sort((a, b) => b.io - a.io)[0]; // Rank 越小越好 → 取最小 rank 即 io 最大
  items.push({ ...m, score: best.score, pmName: best.name, pmCap: best.capacity });
}
if (problems.length) { console.error('以下型号未通过校验，请人工核对：\n' + problems.join('\n')); }
console.log(`matched: ${items.length}/${MODELS.length}`);

// 组装 data.js 的 hdd 块（按分数降序）
items.sort((a, b) => b.score - a.score);
const lines = items.map(it =>
  `      { name: '${it.name}', brand: '${it.brand}', year: ${it.year}, score: ${it.score}, m: [['容量', '${capDisp(it.cap)}', ${it.cap}, 'high'], ['转速', '${it.rpm} RPM', ${it.rpm}, 'high'], ['缓存', '${it.cache} MB', ${it.cache}, null], ['接口', 'SATA 6Gb/s', null, null], ['记录方式', 'CMR', null, null], ['定位', '${it.tier}', null, null]] },`
);
const block =
`  hdd: {
    name: '机械硬盘天梯榜', short: 'HDD', badge: 'HDD', accent: '#d97706',
    desc: '机械硬盘综合性能排行（分值为 PassMark Disk Rating 实测均值；容量 / 转速 / 缓存为厂商公开标称，二手流通主流型号）',
    scoreLabel: '磁盘性能分', unit: '',
    colors: { 希捷: '#0E7A3C', WD: '#00549F', 东芝: '#C3000B', HGST: '#5F5E5A' },
    tiers: [['旗舰', 1700], ['高端', 1450], ['主流', 1150]],
    cols: ['容量', '转速', '缓存', '记录方式'],
    items: [
${lines.join('\n')}
    ],
  },

`;
const anchor = '  ai: {';
if (!S.includes(anchor)) { console.error('找不到插入锚点 ai: {'); process.exit(1); }
fs.writeFileSync('data.js', S.replace(anchor, block + anchor));
console.log('data.js 写入完成，共 ' + items.length + ' 条 HDD');
