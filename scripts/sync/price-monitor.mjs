// price-monitor.mjs — 价格涨跌幅监控：本次 PRICE 与上次快照对比，|涨跌幅| ≥ 阈值即报告
// 用法：node scripts/sync/price-monitor.mjs            （对比报告，不更新快照）
//       node scripts/sync/price-monitor.mjs --snapshot （对比后把当前价存为新快照）
// 机制：all.mjs 同步后先跑对比报告，人工确认行情无误再加 --snapshot 固化。
//       快照带时间戳，方便追溯“上次定价是什么时候”。
import fs from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const SNAP = join(here, 'price-snapshot.json');
const THRESHOLD = 0.10; // 10% 波动报警

const sb = { window: {} };
vm.runInNewContext(fs.readFileSync(join(root, 'data.js'), 'utf8'), sb);
const PRICE = sb.window.PRICE || {};
const cur = {};
for (const cat in PRICE) for (const [name, p] of Object.entries(PRICE[cat])) cur[`${cat}||${name}`] = p;

let old = null;
if (fs.existsSync(SNAP)) {
  old = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
}

if (!old) {
  console.log(`[价格监控] 首次运行，无快照。当前 ${Object.keys(cur).length} 条价格将作为基线。`);
  if (process.argv.includes('--snapshot')) {
    fs.writeFileSync(SNAP, JSON.stringify({ stamp: new Date().toISOString().slice(0, 10), prices: cur }, null, 0));
    console.log('[价格监控] 基线快照已写入。');
  }
  process.exit(0);
}

// 对比
const ups = [], downs = [], added = [], removed = [];
for (const [key, p] of Object.entries(cur)) {
  const o = old.prices[key];
  if (o == null) { added.push(key); continue; }
  const pct = (p - o) / o;
  if (pct >= THRESHOLD) ups.push({ key, o, p, pct });
  else if (pct <= -THRESHOLD) downs.push({ key, o, p, pct });
}
for (const key of Object.keys(old.prices)) if (cur[key] == null) removed.push(key);

const fmt = ({ key, o, p, pct }) => `${key.replace('||', ' · ')} ¥${o} → ¥${p}（${pct > 0 ? '+' : ''}${(pct * 100).toFixed(0)}%）`;
const sortDesc = (a, b) => Math.abs(b.pct) - Math.abs(a.pct);

console.log(`[价格监控] 快照日期 ${old.stamp} · 当前 ${Object.keys(cur).length} 条`);
ups.sort(sortDesc).forEach(x => console.log('  ↑ ' + fmt(x)));
downs.sort(sortDesc).forEach(x => console.log('  ↓ ' + fmt(x)));
if (added.length) console.log('  + 新增定价 ' + added.length + ' 条');
if (removed.length) console.log('  - 移除定价 ' + removed.length + ' 条: ' + removed.slice(0, 6).join(' / ') + (removed.length > 6 ? ' …' : ''));
if (!ups.length && !downs.length) console.log('  ✓ 无超过 10% 的波动');

if (process.argv.includes('--snapshot')) {
  fs.writeFileSync(SNAP, JSON.stringify({ stamp: new Date().toISOString().slice(0, 10), prices: cur }, null, 0));
  console.log('[价格监控] 快照已更新为当前价格。');
}
