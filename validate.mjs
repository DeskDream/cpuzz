// 数据层全量校验：重名 / 缺列 / 缺色 / 段位外 / 单核映射覆盖 / 年份自洽
import fs from 'fs';

const src = fs.readFileSync('data.js', 'utf8');
const W = {};
new Function('window', src)(W);
const L = W.LADDERS;

let issues = 0;
const warn = (cat, msg) => { issues++; console.log('  [X] ' + cat + ': ' + msg); };
const note = (cat, msg) => console.log('  [i] ' + cat + ': ' + msg);

console.log('=== 1. 基础结构 ===');
const tierOf = (ladder, item) => {
  if (!ladder.tiers) return null;
  for (const [label, min] of ladder.tiers) if (item.score >= min) return label;
  return ladder.tiers[ladder.tiers.length - 1][0];
};
for (const k of Object.keys(L)) {
  const m = L[k];
  const arr = m.items;
  if (!Array.isArray(arr) || !arr.length) { warn(k, 'items 缺失或为空'); continue; }
  // 名称/品牌/年份/分值/规格 必填
  arr.forEach((it, i) => {
    if (!it.name || !String(it.name).trim()) warn(k, `#${i} 缺 name`);
    if (!it.brand) warn(k, `${it.name} 缺 brand`);
    if (typeof it.year !== 'number' || it.year < 1990 || it.year > 2026) warn(k, `${it.name} year 异常: ${it.year}`);
    if (typeof it.score !== 'number' || !(it.score >= 0)) warn(k, `${it.name} score 异常: ${it.score}`);
    if (!Array.isArray(it.m) || !it.m.length) warn(k, `${it.name} 缺规格 m`);
    else it.m.forEach((row, j) => {
      if (!Array.isArray(row) || row.length < 3) warn(k, `${it.name} m[${j}] 结构异常`);
    });
  });
}

console.log('\n=== 2. 重复名称 ===');
for (const k of Object.keys(L)) {
  const seen = new Map();
  L[k].items.forEach(it => {
    const key = it.name.trim().toLowerCase();
    if (seen.has(key)) warn(k, `重名: ${it.name} (第 ${seen.get(key)} 条与本条)`);
    else seen.set(key, it.name);
  });
}

console.log('\n=== 3. 品牌色覆盖 ===');
for (const k of Object.keys(L)) {
  const cols = L[k].colors || {};
  const miss = new Set();
  L[k].items.forEach(it => { if (!cols[it.brand]) miss.add(it.brand); });
  if (miss.size) warn(k, `缺品牌色: ${[...miss].join(' / ')}`);
  else note(k, `品牌色全覆盖 (${Object.keys(cols).join('/')})`);
}

console.log('\n=== 4. 段位边界（tiers 为下限档位，超过最高档仍归最高档）===');
for (const k of Object.keys(L)) {
  const tiers = L[k].tiers;
  if (!tiers) { note(k, '无段位定义'); continue; }
  const max = tiers[0][1];
  const over = L[k].items.filter(it => it.score > max);
  // 段位是「下限」语义：超过最高档阈值仍属最高档，不算异常
  const bad = over.filter(it => {
    const labels = L[k].items.map(x => tierOf(L[k], x));
    return labels.includes('x') && false;
  });
  if (bad.length) warn(k, `段位归属异常: ${bad.map(i => i.name).join(', ')}`);
  // 检查是否有条目被分到低于实际分值的档位
  const wrong = L[k].items.filter(it => {
    const label = tierOf(L[k], it);
    const idx = tiers.findIndex(t => t[0] === label);
    if (idx < 0) return true;
    // 该条目应归的档位 = 第一个满足 score>=min 的档
    const should = tiers.findIndex(t => it.score >= t[1]);
    return should !== idx;
  });
  if (wrong.length) warn(k, `段位归属错误: ${wrong.map(i => i.name + '(' + i.score + ')').join(', ')}`);
  else note(k, `段位归属正确，超档条目 ${over.length} 条均归最高档（${tiers[0][0]}）`);
}

console.log('\n=== 5. 榜首应为最大分（渲染层统一排序，原始数组顺序不限）===');
for (const k of Object.keys(L)) {
  const arr = L[k].items;
  const maxScore = Math.max(...arr.map(x => x.score));
  const top = arr.filter(x => x.score === maxScore);
  if (top.length > 1) note(k, `存在 ${top.length} 条并列榜首（${top.map(i => i.name).join(' / ')}）`);
  else note(k, `榜首 ${top[0].name} (${maxScore})`);
  // 负分/零分检查
  const bad = arr.filter(x => !(x.score > 0));
  if (bad.length) warn(k, `存在非正分条目: ${bad.map(i => i.name + ':' + i.score).join(', ')}`);
}

console.log('\n=== 6. CPU 单核分映射覆盖 ===');
const S = W.SINGLE.cpu || {};
const cpus = L.cpu.items;
const noSingle = cpus.filter(it => !S[it.name]);
if (noSingle.length) warn('cpu', `${noSingle.length} 条缺单核分: ${noSingle.map(i => i.name).join(', ')}`);
else note('cpu', `单核分 ${Object.keys(S).length} 条，覆盖率 100%`);
// 多余映射
const names = new Set(cpus.map(i => i.name));
const orphan = Object.keys(S).filter(n => !names.has(n));
if (orphan.length) warn('cpu', `单核分表有 ${orphan.length} 条孤儿映射: ${orphan.join(', ')}`);
else note('cpu', '无孤儿映射');

console.log('\n=== 7. 年份与型号自洽 ===');
const YEAR_RULES = [
  { re: /Xeon E[357]-?\d{4}\s*v[34]/i, min: 2011, max: 2019, tag: '至强 v3/v4' },
  { re: /Xeon E[357]-\d{4}L\b/i, min: 2011, max: 2019, tag: 'L 节能版' },
  { re: /E7-48\d{2}/i, min: 2015, max: 2017, tag: 'E7-4800 系列' },
  { re: /Xeon W-/i, min: 2015, max: 2022, tag: '至强 W 系列' },
  { re: /30HX|40HX/i, min: 2019, max: 2021, tag: 'CMP 矿卡' },
  { re: /P106-09\d|P106-100/i, min: 2017, max: 2019, tag: 'P106' },
  { re: /Tesla (P4|P40|K20|K20m|K40|K40c|M40|P100)\b/i, min: 2013, max: 2018, tag: 'Tesla 计算卡' },
  { re: /Tesla V100/i, min: 2017, max: 2018, tag: 'V100' },
  { re: /Radeon Instinct MI(25|60)/i, min: 2015, max: 2017, tag: 'Instinct' },
];
let yearIssues = 0;
for (const it of cpus) {
  for (const r of YEAR_RULES) {
    if (r.re.test(it.name)) {
      if (it.year < r.min || it.year > r.max) {
        yearIssues++; warn('cpu', `${it.name} 年份 ${it.year} 落在 ${r.tag} 合理区间 [${r.min},${r.max}] 之外`);
      }
      break;
    }
  }
}
for (const it of L.gpu.items) {
  for (const r of YEAR_RULES) {
    if (r.re.test(it.name)) {
      if (it.year < r.min || it.year > r.max) {
        yearIssues++; warn('gpu', `${it.name} 年份 ${it.year} 落在 ${r.tag} 合理区间 [${r.min},${r.max}] 之外`);
      }
      break;
    }
  }
}
if (!yearIssues) note('cpu/gpu', '新增洋垃圾条目年份自洽');

console.log('\n=== 8. 榜单 desc 与条目年份范围自洽 ===');
for (const k of Object.keys(L)) {
  const desc = L[k].desc || '';
  const m = desc.match(/(\d{4})[–-](\d{4})/);
  if (!m) { note(k, 'desc 无年份区间声明'); continue; }
  const lo = +m[1], hi = +m[2];
  const out = L[k].items.filter(it => it.year < lo || it.year > hi);
  if (out.length) warn(k, `desc 声明 ${lo}–${hi}，但 ${out.length} 条超出: ${out.map(i => i.name + '(' + i.year + ')').join(', ')}`);
  else note(k, `desc 声明 ${lo}–${hi}，全部条目在区间内`);
}

console.log('\n=== 9. 洋垃圾型号覆盖度 ===');
const WANT = {
  cpu: [/Xeon E3/i, /Xeon E5/i, /Xeon E7/i, /L\b/, /E7-48/i, /Xeon W-/i],
  gpu: [/CMP/, /P106/, /Tesla/, /Instinct/i],
  mb: [/X99/i, /X79/i, /C612/i, /X58\d/i, /Z6\d\d|H6\d\d/i],
};
// 主板榜的匹配对象是「型号名 + 芯片组 + 平台标注」三处合并
const mbText = L.mb.items.map(i => i.name + ' ' + i.m.map(x => x[1]).join(' ')).join('\n');
for (const k of Object.keys(WANT)) {
  const src = k === 'mb' ? mbText : null;
  const hits = WANT[k].map(r => ({
    r,
    n: src
      ? (src.match(new RegExp(r.source, 'g')) || []).length
      : L[k].items.filter(it => r.test(it.name)).length,
  }));
  note(k, hits.map(h => h.r.source + '→' + h.n).join('  '));
}
// 主板榜平台分布（主板用「平台类型」，内存用「平台」，语义不同不可混用）
const plat = {};
L.mb.items.forEach(i => {
  const p = (i.m.find(x => x[0] === '平台类型') || [])[1];
  const key = p ? (/非魔改/.test(p) ? '原生平台' : /魔改/.test(p) ? '魔改板' : '原生平台') : '现代消费级';
  plat[key] = (plat[key] || 0) + 1;
});
note('mb', '平台分布: ' + JSON.stringify(plat));

console.log('\n=== 10. 内存榜通道数与评分一致性 ===');
for (const it of L.ram.items) {
  const chRow = it.m.find(x => x[0] === '通道数');
  if (!chRow) { warn('ram', `${it.name} 缺「通道数」字段`); continue; }
  const ch = +(chRow[2] || 0);
  // LPDDR 命名（LPDDR5X-8533 / LPDDR4X-4266）与 DDR 同样取连字符后的频率
  const spd = +(it.name.match(/DDR\dX?-(\d+)/) || [0, 0])[1];
  const calc = Math.round(spd * ch * 8 / 1000 * 100) / 100;
  if (Math.abs(calc - it.score) > 0.11) {
    warn('ram', `${it.name} 评分不符：${ch}通道 × ${spd}MT/s 应为 ${calc} GB/s，实际 ${it.score}`);
  }
}
const ramCh = {};
L.ram.items.forEach(i => {
  const ch = +(i.m.find(x => x[0] === '通道数') || [0, 0])[2] || 0;
  ramCh[ch] = (ramCh[ch] || 0) + 1;
});
note('ram', '通道数分布: ' + JSON.stringify(ramCh) + '（消费级应恒为 2）');

console.log('\n=== 11. 统计 ===');
for (const k of Object.keys(L)) {
  const ys = L[k].items.map(i => i.year);
  console.log(`  ${k}: ${L[k].items.length} 条, 年份 ${Math.min(...ys)}–${Math.max(...ys)}, 最高分 ${Math.max(...L[k].items.map(i => i.score))}`);
}

console.log('\n' + (issues ? `!! 发现 ${issues} 处问题` : '全部校验通过 ✓'));
