// fetch-disk.mjs — 从 PassMark 硬盘榜单自动同步全部 116 条分值（SSD 与机械盘统一为 PassMark 综合分）
// 用法：node scripts/sync/fetch-disk.mjs            （dry-run，只打印匹配报告）
//       node scripts/sync/fetch-disk.mjs --write    （写回 data.js）
// 数据源：harddrivebenchmark.net（hdd_list.php 全量 + high_end_drives.html 兜底）
import fs from 'fs';
import vm from 'vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WRITE = process.argv.includes('--write');

// 中文名 → PassMark 命名翻译规则（按顺序替换）
const RULES = [
  ['WD 黑盘', 'WD BLACK'], ['WD 红盘 Plus', 'WD Red Plus'], ['WD 红盘 Pro', 'WD Red Pro'],
  ['WD 蓝盘', 'WD Blue'], ['WD 绿盘', 'WD Green'], ['WD 紫盘', 'WD Purple'], ['WD 金盘', 'WD Gold'],
  ['宏碁掠夺者', 'Acer Predator'], ['希捷 企业容量', 'Seagate Enterprise Capacity'],
  ['东芝 企业容量', 'Toshiba Enterprise Capacity'], ['希捷 酷鱼', 'Seagate Barracuda'],
  ['希捷 NAS', 'Seagate NAS HDD'],
  ['三星', 'Samsung'], ['美光', 'Micron'], ['英睿达', 'Crucial'], ['致态', 'ZhiTai'],
  ['金士顿', 'Kingston'], ['铠侠', 'KIOXIA'], ['海盗船', 'Corsair'], ['希捷', 'Seagate'],
  ['雷克沙', 'Lexar'], ['威刚', 'ADATA'], ['技嘉', 'Gigabyte'], ['东芝', 'Toshiba'],
];
// 人工核对过的精确别名（PassMark 用 OEM 型号命名机械盘；key=站内名，value=PassMark 名）
const ALIAS = {
  // 机械盘 → 型号编号（分值与 2026-11-21 核对一致）
  '希捷 Exos X16 14TB': 'Seagate ST14000NM001G',
  'WD 红盘 Plus 20TB': 'WDC WD202KFGX',
  '希捷 IronWolf 12TB': 'Seagate ST12000VN0007',
  '希捷 Exos X18 16TB': 'Seagate ST16000NM000J',
  'WD 金盘 12TB': 'WDC WD121KRYZ',
  'HGST HC560 20TB': 'WDC WUH722020BLE6L4',
  'HGST HC550 18TB': 'WDC WUH721818ALE6L4',
  'WD 金盘 14TB': 'WDC WD141KRYZ',
  '希捷 SkyHawk AI 16TB': 'Seagate ST16000VE000',
  'HGST HC510 14TB': 'WDC WUH721414ALE6L4',
  '希捷 Exos 7E8 8TB（NM017B）': 'Seagate ST8000NM017B',
  'WD 黑盘 8TB': 'WDC WD8004FRYZ',
  'HGST HC310 10TB': 'HGST HUH721010ALE604',
  'WD 红盘 Pro 18TB': 'WDC WD181KFGX',
  'WD 红盘 Plus 8TB': 'WDC WD80EFBX',
  '希捷 Exos X10 10TB': 'Seagate ST10000NM0016',
  '希捷 企业容量 3.5 8TB': 'Seagate ST8000NM0055',
  '希捷 Exos 7E8 8TB': 'Seagate ST8000NM000A',
  'WD 红盘 Pro 14TB': 'WDC WD141KFGX',
  '希捷 IronWolf Pro 10TB': 'Seagate ST10000NE0004',
  '希捷 SkyHawk AI 10TB': 'Seagate ST10000VX0004',
  '希捷 Exos X16 16TB': 'Seagate ST16000NM002H',
  'WD 金盘 10TB': 'WDC WD102KRYZ',
  '希捷 酷鱼 Pro 10TB': 'Seagate ST10000DM0004',
  'WD 金盘 8TB': 'WDC WD8003FRYZ',
  '希捷 Exos X12 12TB': 'Seagate ST12000NM0127',
  'HGST HC320 12TB': 'HGST HUH721212ALE600',
  'HGST He8 8TB': 'HGST HUH728080ALE600',
  '希捷 Exos X18 12TB': 'Seagate ST12000NM000J',
  '东芝 P300 2TB': 'TOSHIBA HDWD120',
  'WD 红盘 Plus 8TB（EFZZ）': 'WDC WD80EFZZ',
  'WD 紫盘 8TB（82PURZ）': 'WDC WD82PURZ',
  'WD 红盘 Plus 12TB': 'WDC WD120EFBX',
  '希捷 Exos X18 18TB': 'Seagate ST18000NM002J',
  'WD 紫盘 10TB': 'WDC WD101PURZ',
  '希捷 IronWolf 8TB': 'Seagate ST8000VN007',
  '希捷 SkyHawk 4TB': 'Seagate ST4000VX016',
  '希捷 IronWolf Pro 14TB': 'Seagate ST14000VN0008',
  '东芝 企业容量 2TB': 'TOSHIBA MD04ACA200',
  '东芝 P300 4TB': 'TOSHIBA HDWD240',
  '东芝 P300 1TB': 'TOSHIBA HDWD110',
  '希捷 SkyHawk 8TB': 'Seagate ST8000VX010',
  'WD 黑盘 1TB': 'WD WD1003FZEX-00MK2',
  '东芝 P300 500GB': 'TOSHIBA HDWD105',
  'WD 蓝盘 6TB': 'WDC WD60EZRZ',
  'WD 紫盘 3TB': 'WDC WD30PURX',
  '希捷 SkyHawk 4TB（VX000）': 'Seagate ST4000VX000',
  'WD 蓝盘 1TB': 'WD WD10EZEX-08M2NA0',
  'WD 绿盘 3TB': 'WDC WD30EZRX',
  'WD 紫盘 8TB（81PURZ）': 'WDC WD81PURZ',
  // SSD（PassMark 用型号串/非市场名）
  '宏碁掠夺者 GM7': 'Predator SSD GM7 M.2 4TB',
  '英睿达 P310': 'CT4000P310SSD8',
  '金士顿 KC600': 'KINGSTON SKC6002048G',
  '威刚 XPG SX8200 Pro': 'SX8200PNP-1TT',
  '铠侠 EXCERIA Pro': 'KIOXIA-EXCERIA PRO SSD',
};
// 机械盘分值可信上限（源站存在用户提交的污染数据，如 HC560 出现 82k 之类的 SSD 级分值）
const HDD_MAX = 5000;

const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const tokens = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);

// 条目名 → 候选 PassMark 名（先精确别名，再规则翻译）
function translate(itemName) {
  if (ALIAS[itemName]) return ALIAS[itemName];
  let s = itemName.replace(/（[^）]*）/g, '').trim(); // 去全角括号变体后缀
  for (const [cn, en] of RULES) s = s.split(cn).join(en);
  return s;
}

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

// hdd_list.php 全量行：<a href="/hdd_lookup.php?hdd=NAME&id=ID">NAME</a></td><td>SIZE</td><td>SCORE</td>
function parseFull(html) {
  const map = new Map();
  const re = /hdd_lookup\.php\?hdd=[^"]*&amp;id=\d+">([^<]+)<\/a><\/td><td>[^<]*<\/td><td>([\d,]+)<\/td>/gi;
  let m;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&amp;/g, '&').trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score > 0) if (!map.has(name)) map.set(name, score);
  }
  return map;
}

// high_end_drives.html 与 CPU/显卡榜同款 prdname 结构（兜底）
function parseHigh(html) {
  const map = new Map();
  const re = /<span class="prdname"\s*>([^<]+)<\/span>(?:(?!<\/li>)[\s\S])*?<span class="count">([\d,]+)</g;
  let m;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&amp;/g, '&').trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score > 0) if (!map.has(name)) map.set(name, score);
  }
  return map;
}

async function main() {
  const live = new Map();
  const jobs = [
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(n => [`https://www.harddrivebenchmark.net/hdd-list/page${n}`, parseFull]),
    ['https://www.harddrivebenchmark.net/high_end_drives.html', parseHigh],
    ['https://www.harddrivebenchmark.net/common_drives.html', parseHigh],
    ['https://www.harddrivebenchmark.net/ssd.html', parseHigh],
    ['https://www.harddrivebenchmark.net/large_drives.html', parseHigh],
  ];
  for (const [u, parser] of jobs) {
    const part = parser(await get(u));
    for (const [n, s] of part) if (!live.has(n)) live.set(n, s);
  }
  console.log(`[disk] PassMark 硬盘榜合计 ${live.size} 条\n`);

  const file = 'data.js';
  let text = fs.readFileSync(file, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const items = sandbox.window.LADDERS.disk.items;

  // token 子集匹配：条目翻译名 tokens 全部出现在源名里即候选（容量后缀等额外 token 允许）
  const liveArr = [...live].map(([name, score]) => ({ name, score, tk: new Set(tokens(name)) }));
  let updated = 0, matched = 0;
  const unmatched = [], news = [];
  const usedSrc = new Set();

  for (const item of items) {
    const isHDD = ((item.m.find(m => m[0] === '类型') || [])[1]) === '机械硬盘';
    let hit = null;
    if (ALIAS[item.name]) {
      // 精确别名：直接按 PassMark 名查（忽略大小写/符号差异）
      const want = norm(ALIAS[item.name]);
      hit = liveArr.find(({ name }) => norm(name) === want) || null;
      if (!hit) unmatched.push(item);
    } else {
      const want = tokens(translate(item.name));
      const wantSet = new Set(want);
      const cands = liveArr.filter(({ tk, name }) => !usedSrc.has(name) && want.every(t => tk.has(t)));
      if (cands.length === 1) hit = cands[0];
      else if (cands.length > 1) {
        // 多候选：优先 tokens 最接近（多余 token 最少），再取分高者（榜单惯例）
        cands.sort((a, b) => (a.tk.size - b.tk.size) || (b.score - a.score));
        hit = cands[0];
      }
      if (!hit) unmatched.push(item);
    }
    if (!hit) continue;
    // 机械盘可信度防护：源站有污染数据
    if (isHDD && hit.score > HDD_MAX) {
      console.log(`  ⚠ ${item.name}: 源值 ${hit.score} 超过机械盘可信上限 ${HDD_MAX}（疑似污染数据），保持原值 ${item.score}`);
      usedSrc.add(hit.name);
      matched++;
      continue;
    }
    usedSrc.add(hit.name);
    matched++;
    if (hit.score !== item.score) {
      if (!WRITE) { console.log(`  [dry] ${item.name}: ${item.score} → ${hit.score}`); continue; }
      const anchor = `name: '${item.name}'`;
      const i = text.indexOf(anchor);
      if (i === -1) { console.log(`  ! 找不到锚点: ${item.name}`); continue; }
      const j = text.indexOf('score:', i);
      const k = text.indexOf(',', j);
      text = text.slice(0, j) + `score: ${hit.score}` + text.slice(k);
      console.log(`  ${item.name}: ${item.score} → ${hit.score}`);
      updated++;
    }
  }

  // 库外新品 = 源里高分但未消耗的条目
  for (const { name, score } of liveArr) if (!usedSrc.has(name) && score > 30000) news.push({ name, score });

  console.log(`\n匹配 ${matched}/${items.length} · 更新 ${updated} 条${WRITE ? '' : '（dry-run 未写盘）'}`);
  if (unmatched.length) {
    console.log('\n===== 未匹配（保持原值，需人工核对别名）=====');
    for (const it of unmatched) {
      console.log(`  ✗ ${it.name}  →  翻译名: ${translate(it.name)}`);
      // 给出模糊建议：token 交集最多前2
      const want = new Set(tokens(translate(it.name)));
      const sug = liveArr.filter(({ tk }) => [...want].filter(t => tk.has(t)).length >= Math.max(2, want.size - 1))
        .sort((a, b) => b.score - a.score).slice(0, 3)
        .map(x => `${x.name}(${x.score})`).join(' | ');
      if (sug) console.log(`      建议: ${sug}`);
    }
  }
  if (news.length) {
    console.log('\n===== 库外高分新品（前 20，人工审核后收录）=====');
    news.sort((a, b) => b.score - a.score);
    news.slice(0, 20).forEach(n => console.log(`  ${n.name} — ${n.score.toLocaleString()}`));
  }

  if (WRITE && updated) {
    const today = new Date().toISOString().slice(0, 10);
    text = text.replace(/window\.LIVE_STAMP = [^;]+;/, `window.LIVE_STAMP = '${today}';`);
    // 口径说明同步更新
    text = text.replace(
      /desc: 'SSD 为标称顺序读取（MB\/s），机械盘为 PassMark 实测分 —— 口径不同，请用「类型」筛选'/,
      "desc: '全部为 PassMark 实测综合分 —— 请用「类型」筛选对比（SSD 与机械盘量纲差异大）'"
    );
    fs.writeFileSync(file, text);
    console.log('\n已写回 data.js，LIVE_STAMP → ' + today);
  }
}

main().catch(e => { console.error('同步失败:', e.message); process.exit(1); });
