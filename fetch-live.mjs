// fetch-live.mjs — 从 PassMark 官方榜单自动同步 CPU / 显卡实时分值到 data.js
// 用法：node fetch-live.mjs
// 行为：
//   1. 抓取 cpubenchmark.net / videocardbenchmark.net 的 High End 榜单页
//   2. 现有条目：分值更新为实时值（名字规范化匹配）
//   3. 库里没有的新品：打印报告（人工审核后收录）
//   4. 更新 window.LIVE_STAMP 同步日期
import fs from 'fs';
import vm from 'vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
// CPU 用 multithread 分页榜单（page1..8 全量覆盖 Intel+AMD 共 ~6000 条）；显卡用 High End 页 + 全量列表兜底
const SOURCES = [
  { key: 'cpu', urls: [1, 2, 3, 4, 5, 6, 7, 8].map(n => `https://www.cpubenchmark.net/multithread/page${n}`) },
  { key: 'gpu', urls: ['https://www.videocardbenchmark.net/high_end_gpus.html', 'https://www.videocardbenchmark.net/gpu_list.php'] },
];

// 显卡全量列表页（gpu_list.php）是另一种表格格式，单独解析
function parseGpuTable(html) {
  const map = new Map();
  const re = /id="gpu[0-9]+"><TD><A HREF="[^"]*gpu=[^"]+&amp;id=[0-9]+">([^<]+)<\/A><\/TD><TD>([0-9,]+)<\/TD>/g;
  let m;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&amp;/g, '&').trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score > 0) map.set(name, score);
  }
  return map;
}

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

// 解析榜单行：<span class="prdname">名称</span> ... <span class="count">42,368</span>
function parseList(html) {
  const map = new Map();
  const re = /<span class="prdname"\s*>([^<]+)<\/span>(?:(?!<\/li>)[\s\S])*?<span class="count">([\d,]+)</g;
  let m;
  while ((m = re.exec(html))) {
    // CPU 名可能带 " @ 3.60GHz" 后缀，去掉再入库
    const name = m[1].replace(/&amp;/g, '&').split(' @ ')[0].trim();
    const score = parseInt(m[2].replace(/,/g, ''), 10);
    if (name && score > 0) map.set(name, score);
  }
  return map;
}

// 规范化：小写、去符号、去掉 Intel/AMD 厂商前缀（两边写法不统一）
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(intel|amd)/, '');

async function main() {
  const file = 'data.js';
  let text = fs.readFileSync(file, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const ladders = sandbox.window.LADDERS;

  let updated = 0, missing = 0;
  const news = [];

  for (const src of SOURCES) {
    const live = new Map();
    for (const u of src.urls) {
      const html = await get(u);
      const part = src.key === 'gpu' && u.includes('gpu_list.php') ? parseGpuTable(html) : parseList(html);
      for (const [n, s] of part) if (!live.has(n)) live.set(n, s);
    }
    console.log(`[${src.key}] PassMark 实时榜单解析到 ${live.size} 条`);
    const normLive = new Map();
    for (const [n, s] of live) if (!normLive.has(norm(n))) normLive.set(norm(n), { name: n, score: s });

    const items = ladders[src.key].items;
    for (const item of items) {
      const hit = normLive.get(norm(item.name));
      if (!hit) { missing++; continue; }
      if (hit.score !== item.score) {
        // 精确替换该条目的 score（锚定 name 字段，避开 SINGLE 等其他引用）
        const anchor = `name: '${item.name}'`;
        const i = text.indexOf(anchor);
        if (i === -1) { console.log(`  ! 找不到锚点: ${item.name}`); continue; }
        const j = text.indexOf('score:', i);
        const k = text.indexOf(',', j);
        const before = text.slice(j, k);
        text = text.slice(0, j) + `score: ${hit.score}` + text.slice(k);
        console.log(`  ${item.name}: ${item.score} → ${hit.score}`);
        updated++;
      }
      // 命中后从 live 集合移除，剩下的即"库外新品"
      normLive.delete(norm(item.name));
    }
    for (const { name, score } of normLive.values()) news.push({ ladder: src.key, name, score });
  }

  // 写同步日期
  const today = new Date().toISOString().slice(0, 10);
  if (text.includes('window.LIVE_STAMP')) {
    text = text.replace(/window\.LIVE_STAMP = [^;]+;/, `window.LIVE_STAMP = '${today}';`);
  } else {
    text = `window.LIVE_STAMP = '${today}';\n` + text;
  }

  fs.writeFileSync(file, text);
  console.log(`\n分值更新 ${updated} 条 · 未命中实时源 ${missing} 条（保持原值）`);
  if (news.length) {
    news.sort((a, b) => b.score - a.score);
    console.log(`\n===== 库外新品（前 30，人工审核后收录）=====`);
    news.slice(0, 30).forEach(n => console.log(`  [${n.ladder}] ${n.name} — ${n.score.toLocaleString()}`));
    console.log(`共 ${news.length} 条新品待审核`);
  }
}

main().catch(e => { console.error('同步失败:', e.message); process.exit(1); });
