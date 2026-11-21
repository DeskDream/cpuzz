// calc-ram.mjs — 内存榜评分公式化：理论带宽 = 频率(MT/s) × 通道数 × 8B / 1000
// 与榜内全部条目的历史评分口径一致（DDR3/4/5、ECC RDIMM/UDIMM、SO-DIMM、LPDDR5X 通吃）
// 用法：node scripts/sync/calc-ram.mjs            （校验：打印偏差报告）
//       node scripts/sync/calc-ram.mjs --write    （按公式重算并写回）
import fs from 'fs';
import vm from 'vm';

const WRITE = process.argv.includes('--write');

async function main() {
  const file = 'data.js';
  let text = fs.readFileSync(file, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const items = sandbox.window.LADDERS.ram.items;

  let fixed = 0, checked = 0;
  for (const item of items) {
    const freq = (item.name.match(/-(\d{3,4})/) || [])[1];
    const ch = (item.m.find(m => m[0] === '通道数') || [])[2];
    if (!freq || !ch) { console.log(`  ! 跳过（无法解析频率/通道）: ${item.name}`); continue; }
    const score = Math.round((parseInt(freq, 10) * ch * 8) / 1000 * 10) / 10;
    checked++;
    if (Math.abs(score - item.score) > 0.05) {
      console.log(`  ${item.name}: ${item.score} → ${score}`);
      if (!WRITE) continue;
      const anchor = `name: '${item.name}'`;
      const i = text.indexOf(anchor);
      if (i === -1) { console.log(`    ! 找不到锚点`); continue; }
      const j = text.indexOf('score:', i);
      const k = text.indexOf(',', j);
      text = text.slice(0, j) + `score: ${score}` + text.slice(k);
      fixed++;
    }
  }
  console.log(`\n校验 ${checked} 条 · ${fixed ? `偏差修正 ${fixed} 条${WRITE ? '（已写盘）' : '（dry-run 未写盘）'}` : '全部符合公式，0 偏差'}`);
  if (WRITE && fixed) fs.writeFileSync(file, text);
}

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
