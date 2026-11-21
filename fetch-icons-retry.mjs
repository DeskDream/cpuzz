// 重试下载失败的 favicon：更多备用源
import fs from 'node:fs/promises';

const RETRY = {
  'cpu-z': ['https://www.cpuid.com/favicon.ico', 'https://www.cpuid.com/medias/favicon.ico', 'https://api.iowen.cn/favicon/www.cpuid.com.png', 'https://icons.duckduckgo.com/ip3/www.cpuid.com.ico'],
  'geekbench': ['https://www.geekbench.com/favicon.ico', 'https://www.geekbench.com/favicon.png', 'https://api.iowen.cn/favicon/www.geekbench.com.png'],
  'hwinfo': ['https://www.hwinfo.com/favicon.ico', 'https://www.hwinfo.com/favicon.png', 'https://api.iowen.cn/favicon/www.hwinfo.com.png'],
  'ryzen-master': ['https://www.amd.com/favicon.ico', 'https://www.amd.com/etc.clientlibs/settings/wcm/designs/amd/clientlibs/base/favicon.ico', 'https://api.iowen.cn/favicon/www.amd.com.png'],
  '3dmark': ['https://benchmarks.ul.com/favicon.ico', 'https://www.3dmark.com/favicon.ico', 'https://api.iowen.cn/favicon/benchmarks.ul.com.png'],
  'furmark': ['https://www.geeks3d.com/favicon.ico', 'http://www.geeks3d.com/favicon.ico', 'https://api.iowen.cn/favicon/geeks3d.com.png'],
  'superposition': ['https://unigine.com/favicon.ico', 'https://benchmark.unigine.com/favicon.ico', 'https://api.iowen.cn/favicon/unigine.com.png'],
  'testmem5': ['https://www.overclock.net/favicon.ico', 'https://api.iowen.cn/favicon/www.overclock.net.png', 'https://icons.duckduckgo.com/ip3/www.overclock.net.ico'],
  'ollama': ['https://ollama.com/favicon.ico', 'https://ollama.com/public/icon-32x32.png', 'https://api.iowen.cn/favicon/ollama.com.png'],
};

await fs.mkdir('assets/icons', { recursive: true });
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36', 'Referer': 'https://www.google.com/' };

async function tryFetch(url) {
  try {
    const r = await fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 120) return null;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50;
    const isIco = buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01;
    const isSvg = buf.slice(0, 100).toString().includes('<svg');
    if (!isPng && !isIco && !isSvg) return null;
    return { buf, ext: isPng ? 'png' : isSvg ? 'svg' : 'ico' };
  } catch { return null; }
}

for (const [slug, urls] of Object.entries(RETRY)) {
  let done = false;
  for (const u of urls) {
    const got = await tryFetch(u);
    if (got) {
      await fs.writeFile(`assets/icons/${slug}.${got.ext}`, got.buf);
      console.log(`OK   ${slug.padEnd(14)} ← ${u}`);
      done = true;
      break;
    }
  }
  if (!done) console.log(`FAIL ${slug.padEnd(14)} 全部备用源失败`);
}
