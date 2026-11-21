// 三次补抓：境外不可达站点改走国内可达的 favicon 聚合服务
import fs from 'node:fs/promises';

const TARGETS = [
  ['rweverything', 'rweverything.com'],
  ['siv', 'rh-software.com'],
  ['lmarena', 'lmarena.ai'],
  ['civitai', 'civitai.com'],
  ['chatgpt', 'chatgpt.com'],
  ['claude', 'claude.ai'],
  ['gemini', 'aistudio.google.com'],
  ['grok', 'grok.com'],
  ['llama', 'llama.com'],
  ['mistral', 'mistral.ai'],
];

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120' };

async function dl(url) {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 100) return null;
    const head = buf.subarray(0, 300).toString('latin1');
    if (buf[0] === 0x89 && buf[1] === 0x50) return { buf, ext: 'png' };
    if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01) return { buf, ext: 'ico' };
    if (head.includes('<svg') || head.includes('<?xml')) return { buf, ext: 'svg' };
    return null;
  } catch { return null; }
}

await fs.mkdir('assets/icons', { recursive: true });
for (const [slug, host] of TARGETS) {
  const has = await fs.readdir('assets/icons');
  if (has.some(f => f.startsWith(slug + '.'))) { console.log('SKIP', slug); continue; }
  const sources = [
    `https://api.iowen.cn/favicon/${host}.png`,
    `https://favicon.cccyun.cc/${host}`,
    `https://favicon.im/${host}?larger=true`,
  ];
  let got = null, how = '';
  for (const u of sources) {
    got = await dl(u);
    if (got) { how = new URL(u).host; break; }
  }
  if (got) {
    await fs.writeFile(`assets/icons/${slug}.${got.ext}`, got.buf);
    console.log(`OK   ${slug.padEnd(14)} ← ${how} (${got.ext}, ${got.buf.length}B)`);
  } else {
    console.log(`FAIL ${slug.padEnd(14)}`);
  }
}
