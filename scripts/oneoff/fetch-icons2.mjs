// 二次补抓：对 fetch-icons.mjs 失败的站点，改用 SVG 支持 + 解析 HTML <link rel="icon">
// 仅处理没有图标文件的 slug；已有 .svg/.png/.ico 的跳过。
import fs from 'node:fs/promises';

const TARGETS = [
  ['rweverything', 'http://rweverything.com/'],
  ['siv', 'https://rh-software.com/'],
  ['lmarena', 'https://lmarena.ai/'],
  ['civitai', 'https://civitai.com/'],
  ['chatgpt', 'https://chatgpt.com/'],
  ['claude', 'https://claude.ai/'],
  ['gemini', 'https://aistudio.google.com/'],
  ['grok', 'https://grok.com/'],
  ['deepseek', 'https://chat.deepseek.com/'],
  ['qwen', 'https://www.tongyi.com/'],
  ['doubao', 'https://www.doubao.com/'],
  ['yiyan', 'https://yiyan.baidu.com/'],
  ['llama', 'https://www.llama.com/'],
  ['mistral', 'https://mistral.ai/'],
];

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36' };

async function dl(url) {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12000), redirect: 'follow' });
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

async function iconHrefFromHtml(site) {
  try {
    const r = await fetch(site, { headers: UA, signal: AbortSignal.timeout(12000), redirect: 'follow' });
    if (!r.ok) return null;
    const html = (await r.text()).slice(0, 200000);
    const m = html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/i);
    if (!m) return null;
    const h = m[0].match(/href=["']([^"']+)["']/i);
    if (!h) return null;
    return new URL(h[1].replace('&amp;', '&'), site).href;
  } catch { return null; }
}

await fs.mkdir('assets/icons', { recursive: true });
for (const [slug, site] of TARGETS) {
  const has = await fs.readdir('assets/icons');
  if (has.some(f => f.startsWith(slug + '.'))) { console.log('SKIP', slug, '(已有)'); continue; }
  const host = new URL(site).host;
  let got = await dl(`https://${host}/favicon.ico`) || await dl(`https://${host}/favicon.svg`);
  let how = got ? 'direct' : '';
  if (!got) {
    const href = await iconHrefFromHtml(site);
    if (href) { got = await dl(href); how = 'html-link'; }
  }
  if (got) {
    await fs.writeFile(`assets/icons/${slug}.${got.ext}`, got.buf);
    console.log(`OK   ${slug.padEnd(14)} ← ${how} (${got.ext}, ${got.buf.length}B)`);
  } else {
    console.log(`FAIL ${slug.padEnd(14)} (${host})`);
  }
}
