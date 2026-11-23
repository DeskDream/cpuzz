// all.mjs — 数据同步统一入口：一键刷新全部可自动化榜单
// 用法：node scripts/sync/all.mjs            （全 dry-run，只看报告不写盘）
//       node scripts/sync/all.mjs --write    （写盘）
// 各榜数据源：
//   cpu / gpu   ← PassMark 官方榜（fetch-live.mjs，仓库根目录）
//   disk        ← PassMark 硬盘榜（fetch-disk.mjs，全量 21 页 + 4 专题页）
//   llm         ← LMArena 官方数据集（fetch-llm.mjs，HF parquet 四模态）
//   ram / mb    ← 公式重算（calc-ram.mjs / calc-mb.mjs，无网络依赖）
//   ai 算力     ← 厂商标称口径，无聚合源，保持人工维护
import { spawnSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const WRITE = process.argv.includes('--write');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');

const STEPS = [
  ['CPU/显卡 ← PassMark', join(root, 'fetch-live.mjs'), true],
  ['硬盘 ← PassMark', join(here, 'fetch-disk.mjs'), true],
  ['核显 ← PassMark', join(here, 'fetch-igpu.mjs'), true],
  ['AI 模型 ← LMArena', join(here, 'fetch-llm.mjs'), true],
  ['内存 ← 带宽公式', join(here, 'calc-ram.mjs'), false],
  ['主板 ← 回归公式', join(here, 'calc-mb.mjs'), false],
];

let fail = 0;
for (const [label, script, needsWrite] of STEPS) {
  console.log('\n========== ' + label + ' ==========');
  const args = [script];
  if (needsWrite && WRITE) args.push('--write');
  const r = spawnSync('node', args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) { console.log(`!!! ${label} 失败（exit ${r.status}）`); fail++; }
}
// 写盘模式下顺带跑价格波动监控（--snapshot 由调用方决定是否固化）
if (WRITE) {
  console.log('\n========== 价格波动监控 ==========');
  const m = spawnSync('node', [join(here, 'price-monitor.mjs')], { cwd: root, stdio: 'inherit' });
  if (m.status !== 0) console.log('!!! 价格监控失败（不阻塞同步）');
}
console.log(fail ? `\n完成，${fail} 步失败` : '\n全部步骤完成 ✓' + (WRITE ? '（已写盘）' : '（dry-run）'));
process.exit(fail ? 1 : 0);
