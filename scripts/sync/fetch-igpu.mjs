// fetch-igpu.mjs — 核显榜自动同步（数据源 = PassMark gpu_list.php 全量列表，按核显命名模式过滤）
// 用法：node scripts/sync/fetch-igpu.mjs           (dry-run)
//       node scripts/sync/fetch-igpu.mjs --write   (写盘)
// 口径：核显是 CPU/SoC 集成显卡，无独立流通市场，不做性价比配价。
//       分值 = PassMark G3D（同一 iGPU 不同整机配置的分数有差异，取该型号名下的实测值）。
import fs from 'fs';
import vm from 'vm';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

// 命名模式：Intel UHD/HD/Iris/Arc Graphics + AMD 裸名 Radeon（780M/8060S/Vega 等）
// 排除：Iris Xe MAX（Intel 独显 DG1）、R7 M 系（笔记本独显）、RX/Pro/Instinct、双卡、 Edition/魔改垃圾条目
const JUNK = /MAX|Edition|manual|Belle|KY_Bullet|Azure|Virtual|Indirect|Basic Render|Dual/i;
const isIntel = n => /^Intel (UHD|HD|Iris|Arc Graphics|Graphics)/.test(n) && !JUNK.test(n);
const isAMD = n =>
  (/^Radeon( \(TMR?\))? ?[0-9]{3,4}[MS]( |$)|^Radeon( \(TMR?\))? Graphics|^Radeon (Vega [0-9]|R[3457] Graphics)/.test(n) ||
   /^RadeonT /.test(n)) &&
  !/RX|Pro|PRO|Instinct|Mobility|Sky_|KY_|R[3457] [0-9]/.test(n) && !JUNK.test(n);

const html = await (async () => {
  const r = await fetch('https://www.videocardbenchmark.net/gpu_list.php', {
    headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
  });
  if (!r.ok) throw new Error('gpu_list.php -> HTTP ' + r.status);
  return r.text();
})();

const re = /id="gpu[0-9]+"><TD><A HREF="[^"]*gpu=[^"]+&amp;id=[0-9]+">([^<]+)<\/A><\/TD><TD>([0-9,]+)<\/TD>/g;
let m;
const live = new Map();
while ((m = re.exec(html))) live.set(m[1].replace(/&amp;/g, '&').trim(), parseInt(m[2].replace(/,/g, ''), 10));
console.log(`[igpu] gpu_list.php 解析到 ${live.size} 条`);

// PassMark 泛化名 → 站内显示名（更新与候选过滤都要过这层映射，防重复入库）
const ALIAS = { 'Intel Graphics': 'Intel Graphics (Meteor Lake)' };
const storeName = n => ALIAS[n] || n;
const liveByStore = new Map([...live.entries()].map(([n, s]) => [storeName(n), s]));

// 写盘模式
const WRITE = process.argv.includes('--write');
const sb = { window: {} };
vm.runInNewContext(fs.readFileSync(join(root, 'data.js'), 'utf8'), sb);
const items = sb.window.LADDERS.igpu && sb.window.LADDERS.igpu.items;
if (!items) { console.log('!! data.js 中没有 igpu 榜'); process.exit(1); }

let upd = 0, miss = [];
const changes = []; // [name, newScore] 先收集再改（避免改完 v === it.score 跳过）
for (const it of items) {
  const v = liveByStore.get(it.name);
  if (v == null) { miss.push(it.name); continue; }
  if (v !== it.score) {
    console.log(`  [${WRITE ? 'set' : 'dry'}] ${it.name}: ${it.score} → ${v}`);
    changes.push([it.name, v]);
    upd++;
  }
  if (WRITE) it.score = v;
}
console.log(`匹配 ${items.length - miss.length}/${items.length} · 更新 ${upd} 条${WRITE ? '' : '（dry-run 未写盘）'}`);
if (miss.length) console.log('未命中实时源（保持原值）: ' + miss.join(' | '));

// 库外核显候选报告（按过滤模式命中但库里没有的，人工审核后收录）
const known = new Set(items.map(i => i.name));
const cand = [...live.entries()].filter(([n, s]) => (isIntel(n) || isAMD(n)) && !known.has(storeName(n)) && s >= 400)
  .sort((a, b) => b[1] - a[1]).slice(0, 20);
if (cand.length) {
  console.log('\n===== 库外核显候选（前 20，人工审核后收录）=====');
  cand.forEach(([n, s]) => console.log(`  [igpu] ${n} — ${s.toLocaleString()}`));
}

if (WRITE) {
  // 重建 igpu items 源码行（保持 schema 格式）——只改 score 字段：按行正则替换
  const src = fs.readFileSync(join(root, 'data.js'), 'utf8');
  let out = src, cnt = 0;
  for (const [nm, v] of changes) {
    const escName = nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rowRe = new RegExp(`(\\{ name: '${escName}', brand: '[^']+', year: \\d{4}, score: )\\d+(, )`);
    if (rowRe.test(out)) { out = out.replace(rowRe, `$1${v}$2`); cnt++; }
    else console.log('  !! 行未匹配到源码: ' + nm);
  }
  fs.writeFileSync(join(root, 'data.js'), out);
  console.log(`写盘完成：${cnt} 条分值已更新`);
}
