// cpuzz.com 软件更新雷达 - 数据抓取脚本（零依赖，Node 18+）
// 用法: node update.mjs
import { writeFileSync } from 'node:fs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';

// ---- RSS 源配置 ----
const FEEDS = [
  { key: 'ghxi',     name: '果核剥壳',     url: 'https://www.ghxi.com/feed',      site: 'https://www.ghxi.com' },
  { key: 'appinn',   name: '小众软件',     url: 'https://www.appinn.com/feed/',   site: 'https://www.appinn.com' },
  { key: 'sspai',    name: '少数派',       url: 'https://sspai.com/feed',         site: 'https://sspai.com' },
  { key: 'iplaysoft',name: '异次元软件',   url: 'https://www.iplaysoft.com/feed', site: 'https://www.iplaysoft.com' },
];

// ---- GitHub 精选仓库（可达时抓最新 Release，失败自动跳过）----
const GH_REPOS = [
  'microsoft/PowerToys', 'localsend/localsend', 'pot-app/pot-desktop',
  'Euclid-Yuki/...', // 占位：按需增删
].filter(r => !r.includes('...'));

// ---- 分类关键词映射 ----
const CAT_RULES = [
  ['AI',       /\bAI\b|人工智能|GPT|大模型|Claude|Gemini|Copilot|机器学习/i],
  ['开发',     /开发|编程|代码|GitHub|终端|VS ?Code|JetBrains|API|调试|Git|程序员/i],
  ['视频',     /视频|剪辑|播放器|Plex|Emby|影视|字幕|Premiere|PR\b/i],
  ['音频',     /音乐|音频|播放|foobar|Spotify|播客/i],
  ['图像',     /图片|图像|设计|截图|PS\b|Photoshop|修图|壁纸|绘画/i],
  ['系统',     /Windows|系统|镜像|驱动|ISO|Win1[01]|微软|macOS/i],
  ['办公',     /Office|PDF|文档|笔记|办公|Excel|Word|WPS/i],
  ['下载',     /下载|网盘|IDM|aria2|Motrix/i],
  ['安全',     /安全|杀毒|防火墙|密码|加密|VPN/i],
];

function detectCategory(text, rssCats = []) {
  for (const c of rssCats) {
    for (const [label, re] of CAT_RULES) if (re.test(c)) return label;
  }
  for (const [label, re] of CAT_RULES) if (re.test(text)) return label;
  return '工具';
}

// ---- 工具函数 ----
const decode = s => s
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

const stripHtml = s => decode(String(s || ''))
  .replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const pick = (block, tag) => {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? m[1].trim() : '';
};

async function fetchFeed(feed, limit = 12) {
  const res = await fetch(feed.url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml, */*' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const blocks = xml.match(/<(item|entry)[\s\S]*?<\/(item|entry)>/gi) || [];
  const items = [];
  for (const b of blocks.slice(0, limit)) {
    const title = stripHtml(pick(b, 'title'));
    let link = pick(b, 'link');
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ''; }
    const dateStr = pick(b, 'pubDate') || pick(b, 'updated') || pick(b, 'published');
    const desc = stripHtml(pick(b, 'description') || pick(b, 'content'));
    const cats = [...b.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map(m => stripHtml(m[1]));
    if (!title || !link) continue;
    items.push({
      title, url: link.trim(),
      summary: desc.slice(0, 140) + (desc.length > 140 ? '…' : ''),
      date: dateStr ? new Date(dateStr).toISOString() : new Date().toISOString(),
      source: feed.name, category: detectCategory(title + ' ' + desc, cats),
    });
  }
  return items;
}

async function fetchGitHub(repo) {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { 'User-Agent': 'cpuzz-radar', Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const body = stripHtml(j.body || '');
  return {
    title: `${repo.split('/')[1]} ${j.tag_name || ''} 发布新版本`,
    url: j.html_url,
    summary: body.slice(0, 140) + (body.length > 140 ? '…' : ''),
    date: j.published_at || new Date().toISOString(),
    source: 'GitHub', category: '开发',
  };
}

// ---- 主流程 ----
const all = [];
const errors = [];
await Promise.all(FEEDS.map(async f => {
  try { const items = await fetchFeed(f); console.log(`✓ ${f.name}: ${items.length} 条`); all.push(...items); }
  catch (e) { errors.push(`${f.name}: ${e.message}`); console.error(`✗ ${f.name}: ${e.message}`); }
}));
await Promise.all(GH_REPOS.map(async r => {
  try { all.push(await fetchGitHub(r)); console.log(`✓ GitHub/${r}`); }
  catch (e) { console.error(`✗ GitHub/${r}: ${e.message}`); }
}));

all.sort((a, b) => new Date(b.date) - new Date(a.date));
const data = {
  generatedAt: new Date().toISOString(),
  sources: FEEDS.map(f => ({ key: f.key, name: f.name, site: f.site })),
  items: all.slice(0, 200),
};
writeFileSync(new URL('./data.js', import.meta.url), 'window.CPUZZ_DATA = ' + JSON.stringify(data) + ';');
console.log(`\n完成：共 ${data.items.length} 条，已写入 data.js${errors.length ? '\n失败源：\n' + errors.join('\n') : ''}`);
