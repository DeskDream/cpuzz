// enrich-llm.mjs — AI 模型榜数据增补（一次性）：
//   1. 输出价：把搜索核实的官方 API 定价替换「未确认」（2026-11-23 核实，来源见各行注释）
//   2. 上下文：为能确认的文本模型补「上下文」字段（插在「输出价」之后）
// 仍留「未确认」的都是官方未公开 API 价或无法交叉核实的（Gemini 4 Carbon/Neon/Hydrogen、
// GPT-5.4/5.5、Claude Sonnet 4.6、Gemini 3.1 Pro、Qwen3.7 Max、MiMo-V2.5-Pro、Muse Wonder/Spark 1.2 等）
import fs from 'fs';
import vm from 'vm';

const WRITE = process.argv.includes('--write');

// price = 官方输出价（USD/1M tok）；ctx = 上下文窗口
const DATA = {
  // —— 2026 新模型（官网/官方定价页核实）——
  'GPT-6 Astra':       { price: '$50 / 1M tok',   ctx: '1.05M' }, // openai.com/api：$10/$50，1.05M ctx
  'GPT-6.1 Sol':       { price: '$10 / 1M tok',   ctx: '1.05M' }, // platform.openai.com/docs/pricing
  'GPT-5.6 Sol':       { price: '$20 / 1M tok',   ctx: '1.05M' }, // openai.com/api：$4/$20，1.05M ctx
  'GPT-5.6 Terra':     { price: '$12 / 1M tok',   ctx: '1.05M' }, // openai.com/api：$2/$12，1.05M ctx
  'Gemini 4 Argon':    { price: '$10 / 1M tok' },                // cloud.google.com/model-garden：$2/$10（促销至 11-30，12 月起 $20）
  'Claude Sonnet 5':   { price: '$10 / 1M tok',   ctx: '1M' },    // platform.claude.com：$2/$10，1M ctx
  'DeepSeek V4.1 Flash': { price: '$0.60~1.20 / 1M tok' },       // deepseek 官方：高峰 $0.30/$1.20，闲时半价
  'Kimi K3.1 Pro':     { price: '$10 / 1M tok' },                // moonshot 官方：$2/$10（¥13/¥68）
  'Qwen3.8-Max':       { price: '$6 / 1M tok' },                 // Artificial Analysis 11-13：$2/$6
  'DeepSeek V3.1':     { price: '$1.68 / 1M tok', ctx: '128K' }, // deepseek 官方 2025-08：$0.56/$1.68
  'Kimi K2':           { price: '$2.25 / 1M tok', ctx: '256K' }, // moonshot 官方：输出 ¥16/1M，ctx 256K（K2-0905）
  // —— 上下文窗口补全（官方规格页/发布资料）——
  'GPT-5':            { ctx: '400K' },
  'GPT-4.1':          { ctx: '1M' },
  'GPT-4o':           { ctx: '128K' },
  'GPT-4 Turbo':      { ctx: '128K' },
  'o3':               { ctx: '200K' },
  'Grok 4':           { ctx: '256K' },
  'Grok 3':           { ctx: '131K' },
  'Gemini 2.5 Pro':   { ctx: '1M' },
  'Gemini 2.0 Flash': { ctx: '1M' },
  'Gemini 1.5 Pro':   { ctx: '2M' },
  'Gemini 3.8 Flash': { ctx: '1M' },
  'Gemini 3.7 Flash': { ctx: '1M' },
  'Gemini 3.1 Pro':   { ctx: '1M' },
  'Claude Opus 5':    { ctx: '1M' },
  'Claude Opus 5.5':  { ctx: '1M' },
  'Claude Fable 5':   { ctx: '1M' },
  'Claude Fable 5.1': { ctx: '1M' },
  'Claude Sonnet 5.5':{ ctx: '1M' },
  'Claude Sonnet 4.5':{ ctx: '200K' },
  'Claude Opus 4.1':  { ctx: '200K' },
  'Claude 3.7 Sonnet':{ ctx: '200K' },
  'Claude 3.5 Sonnet':{ ctx: '200K' },
  'Claude 3 Opus':    { ctx: '200K' },
  'GLM-4.6':          { ctx: '200K' },
  'Qwen3-235B':       { ctx: '128K' },
  'Llama 4 Maverick': { ctx: '1M' },
  'Mistral Large 2':  { ctx: '128K' },
  'DeepSeek R1':      { ctx: '128K' },
  'DeepSeek V3':      { ctx: '128K' },
};

async function main() {
  const file = 'data.js';
  let text = fs.readFileSync(file, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const items = sandbox.window.LADDERS.llm.items;

  let pFixed = 0, cAdded = 0;
  for (const item of items) {
    const d = DATA[item.name];
    if (!d) continue;
    const pi = item.m.findIndex(m => m[0] === '输出价');
    if (pi === -1) { console.log(`  ! ${item.name} 无输出价字段`); continue; }
    // 1) 替换未确认输出价
    if (d.price && item.m[pi][1] === '未确认') {
      const anchor = `name: '${item.name}'`;
      const i = text.indexOf(anchor);
      if (i === -1) { console.log(`  ! 找不到锚点: ${item.name}`); continue; }
      const j = text.indexOf(`'输出价', '未确认'`, i);
      if (j === -1 || j > i + 800) { console.log(`  ! 输出价锚点异常: ${item.name}`); continue; }
      text = text.slice(0, j) + `'输出价', '${d.price}'` + text.slice(j + `'输出价', '未确认'`.length);
      pFixed++;
      item.m[pi][1] = d.price; // 同步内存态供下一步判断
    }
    // 2) 插入上下文字段（紧跟输出价之后）
    if (d.ctx && !item.m.some(m => m[0] === '上下文')) {
      const anchor = `name: '${item.name}'`;
      const i = text.indexOf(anchor);
      const j = text.indexOf(`['输出价'`, i);
      if (j === -1) { console.log(`  ! 输出价数组锚点异常: ${item.name}`); continue; }
      const k = text.indexOf(']', j);
      text = text.slice(0, k + 1) + `, ['上下文', '${d.ctx}', null, null]` + text.slice(k + 1);
      cAdded++;
    }
  }
  const remain = items.filter(i => {
    const p = i.m.find(m => m[0] === '输出价');
    return p && p[1] === '未确认';
  }).map(i => i.name);
  console.log(`输出价确认 ${pFixed} 条 · 上下文补全 ${cAdded} 条 · 仍未确认 ${remain.length} 条: ${remain.join(' / ')}`);
  if (WRITE) fs.writeFileSync(file, text);
}

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
