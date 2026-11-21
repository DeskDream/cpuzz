// calc-mb.mjs — 主板榜评分公式化：五维线性回归（权重由现有编辑评分最小二乘拟合）
// score = 30.1 + 19.3·mem + 11.1·pcie + 9.1·m2 + 3.2·net + 30.3·vrm  （子项均归一化到 0-1）
//   mem  = (内存频率 - 1866) / (10400 - 1866)      供电/内存规格权重最高
//   pcie = (PCIe 代数 - 2) / 3
//   m2   = M.2 数量 / 6
//   net  = 网络 (WiFi7=7/5G=5/2.5G=2.5/千兆=1)，缺失按 0.35 计
//   vrm  = (供电相数 - 6) / (22 - 6)
// 拟合质量：R² = 0.935，RMSE = 3.6 分（对 170 条现有编辑评分）
// 用法：node scripts/sync/calc-mb.mjs            （校验报告）
//       node scripts/sync/calc-mb.mjs --write    （按公式重算全部条目并写回）
import fs from 'fs';
import vm from 'vm';

const WRITE = process.argv.includes('--write');
const W = { b0: 30.1, mem: 19.3, pcie: 11.1, m2: 9.1, net: 3.2, vrm: 30.3 };

function calcScore(item) {
  const m = Object.fromEntries(item.m.map(a => [a[0], a[2]]));
  const mem = (m['内存支持'] - 1866) / (10400 - 1866);
  const pcie = (m['PCIe 标准'] - 2) / 3;
  const m2 = m['M.2 接口'] / 6;
  const net = m['网络'] == null ? 0.35 : (m['网络'] - 1) / 6;
  const vrm = (m['供电规模'] - 6) / (22 - 6);
  return Math.min(100, Math.max(0, Math.round(W.b0 + W.mem * mem + W.pcie * pcie + W.m2 * m2 + W.net * net + W.vrm * vrm)));
}

async function main() {
  const file = 'data.js';
  let text = fs.readFileSync(file, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const items = sandbox.window.LADDERS.mb.items;

  let fixed = 0;
  const scores = [];
  for (const item of items) {
    const s = calcScore(item);
    scores.push({ name: item.name, old: item.score, s });
    if (s !== item.score) {
      if (!WRITE) console.log(`  [dry] ${item.name}: ${item.score} → ${s}`);
      else {
        const anchor = `name: '${item.name}'`;
        const i = text.indexOf(anchor);
        if (i === -1) { console.log(`  ! 找不到锚点: ${item.name}`); continue; }
        const j = text.indexOf('score:', i);
        const k = text.indexOf(',', j);
        text = text.slice(0, j) + `score: ${s}` + text.slice(k);
      }
      fixed++;
    }
  }
  const my = scores.reduce((a, x) => a + x.old, 0) / scores.length;
  const se = scores.reduce((a, x) => a + (x.s - x.old) ** 2, 0);
  const sy = scores.reduce((a, x) => a + (x.old - my) ** 2, 0);
  console.log(`公式 vs 原编辑评分：R² ${(1 - se / sy).toFixed(3)} · RMSE ${Math.sqrt(se / scores.length).toFixed(2)} 分`);
  console.log(`${fixed ? (WRITE ? `已按公式重算 ${fixed} 条并写盘` : `${fixed} 条将变化（dry-run 未写盘）`) : '全部条目符合公式，0 变化'}`);
  if (WRITE && fixed) fs.writeFileSync(file, text);
  const top = [...scores].sort((a, b) => b.s - a.s).slice(0, 5);
  console.log('新榜首 5 条:', top.map(x => `${x.name}=${x.s}`).join(' | '));
}

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
