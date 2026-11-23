// fetch-jd.mjs — 京东联盟 API 实时价同步（骨架，等待密钥）
//
// ── 接入前提（用户侧一次性操作）───────────────────────────────
// 1. 注册京东联盟 https://union.jd.com （京东账号即可）并完成实名认证（个人可）
// 2. 联盟后台「推广管理 → 媒体管理」创建媒体应用，拿 AppKey + SecretKey
//    ⚠ Secret 只在创建时完整显示一次，忘了只能重置（旧密钥立即失效）
//    ⚠ 应用名/简介按真实用途填（如"硬件价格参考工具"），信息不符会被限流/封钥
// 3. 运行（密钥已配置在本目录 jd.env，脚本自动加载，且该文件已 gitignore 防止泄露）：
//      node scripts/sync/fetch-jd.mjs           (dry-run)
//      node scripts/sync/fetch-jd.mjs --write   (写盘)
//    ⚠ 调用报 403「无访问权限」时：去京东联盟后台申请接口权限——
//      推广模式申请 https://union.jd.com/openplatform/groupApply（选工具商类/导购类），
//      或应用详情 → 接口权限 → 申请 jd.union.open.goods.query / goods.detail.query
//
// ── 技术要点 ─────────────────────────────────────────────────
// - 接口：jd.union.open.goods.query（关键词查询商品，返回京东价/券后价/佣金）
//         jd.union.open.promotion.common.get（转链，暂不需要）
// - 签名：参数按 key 升序拼 k=v&...，前后包 Secret 后整体 MD5 取大写（与官方 SDK 一致；
//         若报签名错误，对照官方 Python SDK 核对一遍算法）
// - QPS：个人开发者约 5，脚本串行 + 800ms 间隔，勿并发
// - 端点：https://api.jd.com/routerjson（联盟接口走京东开放平台网关）
// - 注意：返回的是「联盟可推广商品池」，部分型号（尤其二手/洋垃圾件）无收录；
//         京东价=全新国行售价，与 PRICE 的二手口径不同，写回用独立 PRICE_JD，
//         详情页可并列展示「全新京东价 / 二手参考价」两个口径。
//
// ── 写回格式（--write 时追加到 data.js 末尾）──────────────────
// window.PRICE_JD = { cpu: { "型号名": { jd: 2599, sku: "100012345678", t: "2026-11-23" } }, ... }
// 站点侧（app.js）尚未接入展示——拿到真实数据后按需在 detailOf 里加一块「京东全新价」卡片。
import crypto from 'crypto';
import fs from 'fs';
import vm from 'vm';

// 自动加载本地 jd.env（gitignore，不入库；环境变量优先）
const ENV_FILE = new URL('./jd.env', import.meta.url);
if (fs.existsSync(ENV_FILE)) {
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2];
  }
}

const APPKEY = process.env.JD_APPKEY;
const SECRET = process.env.JD_SECRET;
const WRITE = process.argv.includes('--write');
const HOST = 'https://api.jd.com/routerjson';

// 榜单 → 京东搜索关键词模板。{name} 会替换成条目名；京东搜不到的型号要人工补映射。
const KEYWORD = {
  cpu: n => n,
  gpu: n => n.replace('GeForce ', '英伟达 '),
  disk: n => n,
  ram: n => n.replace(/-(\d+)/, ' $1'),
  mb: n => n,
};

// 只同步有二手参考价的型号（说明是流通品，京东大概率有售）；可按需放宽
const CATS = ['cpu', 'gpu', 'disk', 'ram', 'mb'];

function sign(params) {
  const sorted = Object.keys(params).sort().map(k => `${k}${params[k]}`).join('');
  return crypto.createHash('md5').update(SECRET + sorted + SECRET, 'utf8').digest('hex').toUpperCase();
}

async function call(method, biz) {
  // 京东网关校验北京时间（yyyy-MM-dd HH:mm:ss），用本地时间而非 UTC
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  const ts = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const params = {
    method,
    app_key: APPKEY,
    timestamp: ts,
    format: 'json',
    v: '1.0',
    sign_method: 'md5',
    '360buy_param_json': JSON.stringify(biz),
  };
  params.sign = sign(params);
  const resp = await fetch(HOST, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const json = await resp.json();
  const key = Object.keys(json).find(k => k.includes('response'));
  if (!key) throw new Error('网关响应异常: ' + JSON.stringify(json).slice(0, 300));
  return json[key];
}

async function main() {
  if (!APPKEY || !SECRET) {
    console.log('未配置 JD_APPKEY / JD_SECRET，无法调用。\n按文件头注释完成京东联盟实名认证 + 创建应用后：\n  JD_APPKEY=xxx JD_SECRET=xxx node scripts/sync/fetch-jd.mjs [--write]');
    process.exit(0);
  }
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync('data.js', 'utf8'), sandbox);
  const L = sandbox.window.LADDERS, P = sandbox.window.PRICE || {};

  const out = {};
  let hit = 0, miss = 0;
  for (const cat of CATS) {
    out[cat] = {};
    const items = L[cat].items.filter(i => (P[cat] || {})[i.name] != null);
    console.log(`\n== ${cat}: 尝试 ${items.length} 个有参考价的型号 ==`);
    for (const item of items) {
      const kw = KEYWORD[cat](item.name);
      try {
        const r = await call('jd.union.open.goods.query', { keyword: kw, pageIndex: 1, pageSize: 10 });
        const data = r.queryResult || r.result || [];
        // 简单匹配：标题包含型号关键词的第一个在售商品（拿到真实数据后按品牌/型号加严）
        const g = Array.isArray(data) ? data.find(x => (x.skuName || '').toUpperCase().includes(item.name.split(' ')[0].toUpperCase())) : null;
        if (g && g.priceInfo && g.priceInfo.jdPrice != null) {
          out[cat][item.name] = { jd: g.priceInfo.jdPrice, sku: g.skuId, t: new Date().toISOString().slice(0, 10) };
          hit++;
          console.log(`  ✓ ${item.name} → ¥${g.priceInfo.jdPrice} (sku ${g.skuId})`);
        } else { miss++; console.log(`  ✗ ${item.name}：无匹配在售商品`); }
      } catch (e) { console.log(`  ! ${item.name}: ${e.message}`); }
      await new Promise(r => setTimeout(r, 800)); // QPS 保护
    }
  }
  console.log(`\n命中 ${hit} · 未收录 ${miss}`);
  if (WRITE && hit) {
    let text = fs.readFileSync('data.js', 'utf8');
    text += `\n// 京东全新价快照（京东联盟 API 自动同步 · 全新国行口径，与 PRICE 二手口径并列展示）\nwindow.PRICE_JD = ${JSON.stringify(out)};\n`;
    fs.writeFileSync('data.js', text);
    console.log('已写回 data.js（window.PRICE_JD）');
  }
}

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
