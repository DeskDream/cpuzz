// fetch-llm.mjs — 从 LMArena 官方数据集同步 Elo 到 AI 模型榜
// 数据源：HuggingFace lmarena-ai/leaderboard-dataset（官方每日更新，parquet）
// 同步范围：文本(overall) / 视觉理解(vision) / 图像生成(text_to_image) / 视频生成(text_to_video)
// 语音与嵌入无竞技场 Elo 口径，保持人工维护
// 用法：node scripts/sync/fetch-llm.mjs            （dry-run）
//       node scripts/sync/fetch-llm.mjs --write    （写回 data.js）
// 依赖：npm i --no-save hyparquet（纯 JS parquet 解析，仅同步脚本使用）
import fs from 'fs';
import vm from 'vm';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { parquetRead } = require('hyparquet');

const WRITE = process.argv.includes('--write');
const BASE = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/resolve/main';
const MODALITY = {
  '文本': 'text',
  '视觉理解': 'vision',
  '图像生成': 'text_to_image',
  '视频生成': 'text_to_video',
};
// 站内名 → 源名（自动匹配失败时人工补充；2026-11-21 对照源全量名单核定）
const ALIAS = {
  // 文本
  'Gemini 3.1 Pro': 'Gemini 3.1 Pro Preview',
  'Qwen3.7 Max': 'Qwen3.7-Max-Preview',
  'Kimi K2': 'Kimi K2 Preview (0905)',
  'Qwen3-235B': 'Qwen3-235B-A22B',
  'Grok 3': 'Grok 3 Preview (02-24)',
  'Llama 4 Maverick': 'Llama 4 Maverick 17B 128E Instruct',
  'DeepSeek V4.1 Flash': 'DeepSeek-V4.1-Flash-20260910',
  // 视觉理解（站内 Vision 后缀名 ↔ 源站真实视觉模型）
  'Gemini 4 Vision': 'Gemini 3 Pro',
  'GPT-5V': 'GPT-5.4',
  'Claude Vision 5': 'Claude Opus 5.5',
  'Qwen3.8-VL-Max': 'Qwen3.8-Max',
  'GLM-5.3V': 'GLM-5.3-Flash',
  'Kimi V3': 'Kimi K2.6',
  'Qwen3-VL-235B': 'Qwen3-VL-235B-A22B-Instruct',
  'Qwen2.5-VL-72B': 'Qwen2.5-VL-72B-Instruct',
  'GPT-4o Vision': 'GPT-4o',
  'Gemini 2.0 Flash Vision': 'Gemini 2.0 Flash',
  // 图像生成
  'Nano Banana Pro': 'Gemini 3 Pro Image (nano-banana-pro, 2K)',
  'Nano Banana': 'Gemini 2.5 Flash Image Preview (nano-banana)',
  'Seedream 5.0': 'Seedream 5.0 Pro',
  'Qwen-Image 2.0': 'Qwen-Image-2.0-Pro (2026-06-22)',
  // 视频生成
  'Seedance 2.0': 'Dreamina Seedance 2.0 (720p)',
  'Hailuo 03': 'MiniMax H3',
  'Hailuo 02': 'Hailuo 02 Pro',
  'Wan 2.5': 'Wan 2.5 Preview',
};

const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const stripSuffix = s => s.replace(/\s*\([^()]*\)\s*$/, '').trim(); // 去掉尾部括号变体（High/Max/日期…）

async function fetchRows(modalityDir) {
  const r = await fetch(`${BASE}/${modalityDir}/latest-00000-of-00001.parquet`);
  if (!r.ok) throw new Error(`${modalityDir} -> HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return new Promise((resolve, reject) => {
    parquetRead({
      file: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      onComplete: rows => resolve(rows.map(r => r.map(v => (typeof v === 'bigint' ? Number(v) : v)))),
      onError: reject,
    });
  });
}

async function main() {
  const file = 'data.js';
  let text = fs.readFileSync(file, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const items = sandbox.window.LADDERS.llm.items;

  let updated = 0, matched = 0;
  const unmatched = [], news = [];
  let latestDate = '';

  for (const [modal, dir] of Object.entries(MODALITY)) {
    const rows = (await fetchRows(dir)).filter(r => r[9] === 'overall');
    const date = [...new Set(rows.map(r => r[10]))].join(',');
    latestDate = date || latestDate;
    console.log(`[${modal}] ${dir} overall ${rows.length} 行 · 数据日期 ${date}`);

    // base 名 → { plain: {score,rank} | null, best: {score,rank,name} }
    const pool = new Map();
    for (const r of rows) {
      const name = r[0], score = r[3], rank = r[8];
      const base = stripSuffix(name);
      const e = pool.get(base) || { plain: null, best: null };
      if (norm(name) === norm(base)) e.plain = { score, rank, name }; // 无括号原名
      if (!e.best || score > e.best.score) e.best = { score, rank, name };
      pool.set(base, e);
    }
    const normPool = new Map();
    for (const [base, e] of pool) if (!normPool.has(norm(base))) normPool.set(norm(base), { base, ...e });

    const used = new Set();
    for (const item of items.filter(x => ((x.m.find(m => m[0] === '模态') || [])[1]) === modal)) {
      const want = norm(stripSuffix(ALIAS[item.name] || item.name));
      const hit = normPool.get(want);
      if (!hit) { unmatched.push({ modal, item }); continue; }
      used.add(hit.base);
      // 优先同名原版（默认配置），否则该模型最佳变体
      const pick = hit.plain || hit.best;
      matched++;
      if (pick.score !== item.score) {
        if (!WRITE) { console.log(`  [dry] ${item.name}: ${item.score} → ${Math.round(pick.score)}（${pick.name}）`); continue; }
        const anchor = `name: '${item.name}'`;
        const i = text.indexOf(anchor);
        if (i === -1) { console.log(`  ! 找不到锚点: ${item.name}`); continue; }
        const j = text.indexOf('score:', i);
        const k = text.indexOf(',', j);
        text = text.slice(0, j) + `score: ${Math.round(pick.score)}` + text.slice(k);
        console.log(`  ${item.name}: ${item.score} → ${Math.round(pick.score)}`);
        updated++;
      }
    }
    // 库外高名次模型
    for (const [base, e] of pool) {
      if (used.has(base)) continue;
      const pick = e.plain || e.best;
      if (pick.rank <= 15) news.push({ modal, name: pick.name, score: Math.round(pick.score), rank: pick.rank });
    }
  }

  console.log(`\n匹配 ${matched} 条 · 更新 ${updated} 条${WRITE ? '' : '（dry-run 未写盘）'} · 数据日期 ${latestDate}`);
  if (unmatched.length) {
    console.log('\n===== 未匹配（保持原值，需人工核对别名）=====');
    unmatched.forEach(({ modal, item }) => console.log(`  ✗ [${modal}] ${item.name}（现值 ${item.score}）`));
  }
  if (news.length) {
    console.log('\n===== 库外高名次模型（前 25，人工审核后收录）=====');
    news.slice(0, 25).forEach(n => console.log(`  [${n.modal}] #${n.rank} ${n.name} — ${n.score}`));
  }

  if (WRITE && updated) {
    const today = new Date().toISOString().slice(0, 10);
    text = text.replace(/window\.LIVE_STAMP = [^;]+;/, `window.LIVE_STAMP = '${today}';`);
    fs.writeFileSync(file, text);
    console.log('\n已写回 data.js，LIVE_STAMP → ' + today);
  }
}

main().catch(e => { console.error('同步失败:', e.message); process.exit(1); });
