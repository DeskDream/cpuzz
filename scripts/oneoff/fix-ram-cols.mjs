// 内存榜：显式定义 cols，并把「通道数」补到所有条目
// 原因：服务器内存的核心差异是通道数（双/四/六/八通道），
//       自动取前 3 个标签会把它挤掉，导致列表无法区分消费级双通道与服务器多通道。
import fs from 'fs';

let text = fs.readFileSync('data.js', 'utf8');
const W = {};
new Function('window', text)(W);
const ram = W.LADDERS.ram;

// ---- 1) 给缺少「通道数」的条目补上（消费级均为双通道）----
let patched = 0;
const newItems = ram.items.map(it => {
  if (it.m.some(m => m[0] === '通道数')) return it;
  patched++;
  // 插到「平台」之后，保持字段顺序：时序 / 单条规格 / 通道数 / 平台
  const idx = it.m.findIndex(m => m[0] === '平台');
  const row = ['通道数', '2 通道（双通道）', 2, 'high'];
  const m2 = [...it.m];
  m2.splice(idx < 0 ? m2.length : idx, 0, row);
  return { ...it, m: m2 };
});

// ---- 2) 回写到 data.js ----
const ramStart = text.indexOf('ram: {');
if (ramStart < 0) { console.error('未找到 ram 榜单'); process.exit(1); }
const itemsStart = text.indexOf('items: [', ramStart);
let depth = 0, i = itemsStart + 'items: '.length, end = -1;
for (; i < text.length; i++) {
  const c = text[i];
  if (c === '[') depth++;
  else if (c === ']') { depth--; if (depth === 0) { end = i; break; } }
}
if (end < 0) { console.error('ram items 未闭合'); process.exit(1); }

const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const lines = newItems.map(it => {
  const ms = it.m.map(x => '[' + q(x[0]) + ', ' + q(x[1]) + ', ' + (x[2] == null ? 'null' : x[2]) + ', ' + (x[3] == null ? 'null' : q(x[3])) + ']').join(', ');
  return `      { name: ${q(it.name)}, brand: ${q(it.brand)}, year: ${it.year}, score: ${it.score}, m: [${ms}] }`;
});
// 整段替换数组内容（不可追加：lines 已是全部条目，追加会翻倍）
const arrStart = itemsStart + 'items: '.length;   // 指向 items: 后紧跟的 '['
text = text.slice(0, arrStart) + '[\n' + lines.join(',\n') + '\n    ' + text.slice(end);

// ---- 3) 显式 cols：时序 / 通道数 / 单条规格 / 平台 ----
const colsOld = "short: '内存', badge: 'RAM', accent: '#64748b',";
const colsNew = "short: '内存', badge: 'RAM', accent: '#64748b',\n    cols: ['时序', '通道数', '单条规格', '平台'],";
if (!text.includes(colsOld)) { console.error('ram cols 定位失败'); process.exit(1); }
text = text.replace(colsOld, colsNew);

fs.writeFileSync('data.js', text);
console.log('已为', patched, '条消费级内存补上「通道数」字段，并显式定义 cols');
