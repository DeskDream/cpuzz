// fill-single.mjs — 用 PassMark 单核榜真实分值，补齐 SINGLE.cpu 缺失条目
import fs from 'fs';
import vm from 'vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(intel|amd)/, '');

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}
function parseList(html) {
  const map = new Map();
  const re = /<span class="prdname"\s*>([^<]+)<\/span>(?:(?!<\/li>)[\s\S])*?<span class="count">([\d,]+)</g;
  let m;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&amp;/g, '&').split(' @ ')[0].trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score > 0) map.set(name, score);
  }
  return map;
}

async function main() {
  const live = new Map();
  for (let p = 1; p <= 8; p++) {
    const html = await get(`https://www.cpubenchmark.net/single-thread/page${p}`);
    for (const [n, s] of parseList(html)) if (!live.has(n)) live.set(n, s);
  }
  console.log(`PassMark 单核榜解析 ${live.size} 条`);
  const normLive = new Map();
  for (const [n, s] of live) if (!normLive.has(norm(n))) normLive.set(norm(n), s);

  const text = fs.readFileSync('data.js', 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const items = sandbox.window.LADDERS.cpu.items;
  const SINGLE = sandbox.window.SINGLE.cpu;

  const missing = items.filter(x => SINGLE[x.name] == null);
  console.log(`缺单核分 ${missing.length} 条`);
  if (!missing.length) return;

  let filled = 0, notFound = [];
  const entries = [];
  for (const it of missing) {
    const s = normLive.get(norm(it.name));
    if (s == null) { notFound.push(it.name); continue; }
    entries.push([it.name, s]);
    filled++;
  }
  console.log(`匹配到 ${filled} 条 · 未匹配 ${notFound.length} 条`);
  notFound.forEach(n => console.log('  skip:', n));
  if (!entries.length) return;

  // 插入 SINGLE.cpu 对象末尾：锚定其闭合
  const start = text.indexOf('window.SINGLE = {');
  const cpuStart = text.indexOf('cpu: {', start);
  // 找 cpu 对象结束（下一个 '  },' 前的最后一个条目）
  const end = text.indexOf('  },', cpuStart);
  const insertAt = end;
  const lines = entries.map(([n, s]) => `    ${q(n)}: ${s},`).join('\n');
  const out = text.slice(0, insertAt) + '\n' + lines + text.slice(insertAt);
  fs.writeFileSync('data.js', out);
  console.log(`已写入 ${filled} 条单核分`);
}
function q(s) { return `'${String(s).replace(/'/g, "\\'")}'`; }

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
