// 抓取性能工具网站的 favicon 到 assets/icons/（构建辅助脚本，跑一次即可）
import fs from 'node:fs/promises';

const TOOLS = [
  ['cpu-z', 'https://www.cpuid.com/'],
  ['cinebench', 'https://www.maxon.net/'],
  ['geekbench', 'https://www.geekbench.com/'],
  ['prime95', 'https://www.mersenne.org/'],
  ['occt', 'https://www.ocbase.com/'],
  ['hwinfo', 'https://www.hwinfo.com/'],
  ['coretemp', 'https://www.alcpu.com/'],
  ['processlasso', 'https://bitsum.com/'],
  ['throttlestop', 'https://www.techpowerup.com/'],
  ['intel-xtu', 'https://www.intel.com/'],
  ['ryzen-master', 'https://www.amd.com/'],
  ['gpu-z', 'https://www.techpowerup.com/'],
  ['3dmark', 'https://www.3dmark.com/'],
  ['furmark', 'https://geeks3d.com/'],
  ['superposition', 'https://benchmark.unigine.com/'],
  ['afterburner', 'https://www.msi.com/'],
  ['capframex', 'https://www.capframex.com/'],
  ['nvidia-app', 'https://www.nvidia.com/'],
  ['memtest86', 'https://www.memtest86.com/'],
  ['testmem5', 'https://www.overclock.net/'],
  ['aida64', 'https://www.aida64.com/'],
  ['cdmark', 'https://crystalmark.info/'],
  ['cdinfo', 'https://crystalmark.info/'],
  ['diskgenius', 'https://www.diskgenius.cn/'],
  ['ollama', 'https://ollama.com/'],
  ['lmstudio', 'https://lmstudio.ai/'],
  ['llamacpp', 'https://github.com/ggml-org/llama.cpp'],
  ['openwebui', 'https://github.com/open-webui/open-webui'],
  ['vllm', 'https://github.com/vllm-project/vllm'],
  ['comfyui', 'https://github.com/comfyanonymous/ComfyUI'],
  // 二轮补抓：此前缺失的 10 个
  ['victoria', 'https://hddguru.com/'],
  ['rweverything', 'http://rweverything.com/'],
  ['siv', 'https://rh-software.com/'],
  ['ohm', 'https://openhardwaremonitor.org/'],
  ['huggingface', 'https://huggingface.co/'],
  ['modelscope', 'https://modelscope.cn/'],
  ['openrouter', 'https://openrouter.ai/'],
  ['siliconflow', 'https://siliconflow.cn/'],
  ['lmarena', 'https://lmarena.ai/'],
  ['civitai', 'https://civitai.com/'],
  // 模型官网 / 开发者站点
  ['chatgpt', 'https://chatgpt.com/'],
  ['claude', 'https://claude.ai/'],
  ['gemini', 'https://aistudio.google.com/'],
  ['grok', 'https://grok.com/'],
  ['deepseek', 'https://chat.deepseek.com/'],
  ['kimi', 'https://www.kimi.com/'],
  ['qwen', 'https://www.tongyi.com/'],
  ['doubao', 'https://www.doubao.com/'],
  ['chatglm', 'https://chatglm.cn/'],
  ['yuanbao', 'https://yuanbao.tencent.com/'],
  ['yiyan', 'https://yiyan.baidu.com/'],
  ['minimax', 'https://www.minimaxi.com/'],
  ['llama', 'https://www.llama.com/'],
  ['mistral', 'https://mistral.ai/'],
];

await fs.mkdir('assets/icons', { recursive: true });
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120' };

async function tryFetch(url) {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    // 太小的多半是错误页占位图
    if (buf.length < 120) return null;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50;
    const isIco = buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01;
    if (!isPng && !isIco) return null;
    return { buf, ext: isPng ? 'png' : 'ico' };
  } catch { return null; }
}

const results = [];
for (const [slug, site] of TOOLS) {
  const host = new URL(site).host;
  const sources = [
    `https://${host}/favicon.ico`,
    `https://icons.duckduckgo.com/ip3/${host}.ico`,
    `https://www.google.com/s2/favicons?domain=${host}&sz=64`,
  ];
  let got = null;
  for (const u of sources) {
    got = await tryFetch(u);
    if (got) { got.src = u.includes('duckduckgo') ? 'ddg' : u.includes('google') ? 'google' : 'direct'; break; }
  }
  if (got) {
    await fs.writeFile(`assets/icons/${slug}.${got.ext}`, got.buf);
    results.push(`OK   ${slug.padEnd(14)} ← ${got.src}`);
  } else {
    results.push(`FAIL ${slug.padEnd(14)} (${host})`);
  }
}
console.log(results.join('\n'));
