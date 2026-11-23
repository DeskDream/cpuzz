# CPUzz · 硬件天梯榜

纯静态站点（无构建、无后端）：硬件天梯榜 + 验机清单 + 性能工具库 + 天梯图生成器 + 显存部署计算器 + 模拟装机。

## 文件结构

```
index.html          入口（meta/OG/manifest/favicon）
app.js              路由 + 全部页面（榜单/详情/对比/工具/首页 hub/计算器/验机指南/关于/404）
data.js             全部数据：window.LADDERS / TOOLS / CHECKS / PRICE / LIVE_STAMP 等
card.js             天梯图 Canvas 绘制与导出（window.CpuzzCard）
checks.js           验机清单数据（9 大类）
styles.css          全部样式（亮/暗主题，筛选栏/列表/详情/工具库）
assets/             logo.svg + icons/（工具图标，fetch-icons.mjs 生成）
scripts/            维护脚本（长期保留）
  fetch-live.mjs    从 PassMark 拉取 CPU/GPU 实时分值 → 写入 data.js（window.LIVE_STAMP）
  fetch-yz.mjs      补齐至强/矿卡魔改卡数据层
  fetch-icons.mjs   抓取工具库 favicon
  fetch-icons-retry.mjs  favicon 抓取重试
  sync/             数据同步管道（一键入口 all.mjs，见「常规维护」）
  oneoff/           一次性建库脚本（历史存档，勿再运行）
validate.mjs        数据校验：分值范围/年份/段位归属/字段完整性（改完 data.js 必跑）
_archive/           历史归档（旧雷达项目脚本、参考 PDF），git 已忽略
```

## 本地运行

```
python -m http.server 8090
# 访问 http://localhost:8090
```

## 数据口径（改数据前必读）

| 榜单 | 分值口径 | 来源 |
|------|---------|------|
| CPU | PassMark 多核风格分值（2011–2026） | fetch-live.mjs 自动同步 |
| 显卡 | PassMark G3D 分值（2012–2025） | fetch-live.mjs 自动同步 |
| 核显 | PassMark G3D 分值（CPU/SoC 集成显卡，Intel UHD/Iris + AMD Radeon M/S 系与 Vega APU）。核显无独立流通市场，**不做性价比配价** | fetch-igpu.mjs 自动同步（gpu_list.php 按命名模式过滤） |
| 主板 | 五维线性回归公式自动评分（供电/内存/PCIe/M.2/网络，权重由原编辑评分拟合，R²=0.935） | calc-mb.mjs 公式计算 |
| 内存 | 理论带宽 = 频率(MT/s) × 通道数 × 8B ÷ 1000 | calc-ram.mjs 公式计算 |
| 硬盘 | 全部为 PassMark Disk Rating 综合分（SSD 与机械盘量纲差异大，**跨类不可比**） | fetch-disk.mjs 自动同步 |
| 算力 | FP16 Tensor 标称算力近似值 | 厂商标称（人工，无聚合源） |
| AI 模型 | 竞技场 Elo（官方数据集每日更新）；嵌入为 MTEB 0–100。**跨模态不可比，用「模态」筛选**。输出价 = 官方 API 输出价（USD/1M tok，2026-11 核实，查不到公开 API 价的标「未确认」）；上下文 = 官方规格窗口 | fetch-llm.mjs 自动同步（LMArena HF 数据集）+ 人工核实价格/上下文 |

- 跨量纲榜单（disk / llm）靠通用「模态/类型」筛选机制（条目 `m` 里 `[modalField, 值]` 字段 + 榜配置 `modalField/modalLabel`）。
- 性价比排序依赖 `window.PRICE = { cpu, gpu, disk, ram, mb }`（人工整理的参考价，¥）+ `PRICE_STAMP` 日期；≥8 条参考价的榜自动出现"按性价比（分/百元）"选项。
- 内存参考价口径 = 消费级双通道套条（DDR5/DDR4 按 2×16GB、DDR3 按 2×8GB）；服务器 ECC RDIMM / SO-DIMM / 板载 LPDDR 不配价。主板在售款按渠道到手价、停产款按二手行情。注意 2026 内存处暴涨周期（AI 挤压产能），价格有效期短，更新时务必重查行情。
- SSD 参考价口径 = **1TB 全新到手价**（2026-11 NAND 高位行情，覆盖 45 款在售/清库存主流型号）；机械盘 = 二手行情；数据中心盘（PM1763 / 9650 PRO）与停产老款不配价。
- 模拟装机（`#/build`）：装机池 = 各榜有参考价的条目（数据中心/工作站卡与未配价型号自动排除）+ 三大件规格集 `window.GEAR`（电源 13 / 散热 11 / 机箱 8 款——**规格为物理属性不过期，价格为 GEAR_STAMP 行情，京东 goods.query 批复后由 fetch-jd.mjs 实时价接管**），预算 × 用途比例自动生成 + 手动换件实时重校验；校验项 = CPU 插槽 / 内存代数与频率上限 / 内存平台 / PCIe 代差 / 电源瓦数（CPU+GPU TDP ×1.4）/ 散热压制（≥CPU TDP×1.25）/ 机箱板型（板型写法归一化：Micro ATX→M-ATX、Mini ITX→ITX）/ CPU-显卡段位瓶颈 / BIOS 年代差 / M.2 数量 / 内存槽数。价格与配置状态存 localStorage（`cpuzz_build_v1`，旧档自动补三大件）。

## 常规维护

1. **一键同步全部数据**：
   ```
   node scripts/sync/all.mjs          # dry-run：先看各榜匹配/偏差报告，不写盘
   node scripts/sync/all.mjs --write  # 确认无误后写盘
   ```
   覆盖：CPU/显卡（PassMark）→ 硬盘（PassMark 全量 21 页）→ AI 模型（LMArena HF 数据集，四模态）→ 内存/主板（公式校验）。跑完 `node validate.mjs` 再提交。
   - 同步报告会列出「未匹配/库外新品」：新条目人工核对后收录进 data.js
   - 依赖：fetch-llm.mjs 需要 `npm i --no-save hyparquet`（纯 JS parquet 解析，仅同步脚本用，站点零依赖）
2. **改/加数据**：直接编辑 data.js 对应榜单 `items`，跑 `node validate.mjs`，`git commit`
3. **加新榜单**：data.js 加 `LADDERS.xxx`（含 name/short/accent/scoreLabel/cols/tiers/items）→ app.js 的 CATS 数组加 key → 跨量纲的话配 modalField
4. **加工具**：data.js 的 TOOLS 数组加条目（cat 对应 6 类），新工具可在 app.js TOOL_ICON 登记 slug，跑 `node fetch-icons.mjs` 抓图标
5. **参考价**：`window.PRICE` 目前人工维护（免费渠道无二手价 API，已核实闲鱼/京东均无公开接口），覆盖 cpu/gpu/disk/ram/mb 五榜；字段口径见数据口径表
6. **京东实时价**：`scripts/sync/fetch-jd.mjs`——密钥已配置于 `scripts/sync/jd.env`（gitignore，不入库），脚本自动加载。**当前 403 无访问权限**：需在京东联盟后台申请接口权限（https://union.jd.com/openplatform/groupApply 选推广模式，或应用详情 → 接口权限申请 `jd.union.open.goods.query`），审批通过后 `node scripts/sync/fetch-jd.mjs --write` 即可。京东价 = 全新国行口径，写入 `window.PRICE_JD`，与 `window.PRICE`（二手/到手价口径）并列展示，互不覆盖
7. **主板/内存新品收录**（公式化榜单，无需人工打分）：
   - **内存**：data.js 的 ram `items` 加条目，命名带频率（如 `DDR5-9600`）+ `m` 里含「通道数」字段即可，然后 `node scripts/sync/calc-ram.mjs --write` 自动算分写回（理论带宽 = 频率×通道×8B÷1000，免维护）
   - **主板**：data.js 的 mb `items` 加条目，`m` 里填 5 个规格字段——内存支持(MT/s)、PCIe 标准(代数)、M.2 接口(数量)、网络(5=WiFi5代际值/2.5=2.5G/7=WiFi7，缺省按 0.35 计)、供电规模(相数，需人工查主板拆解资料)——然后 `node scripts/sync/calc-mb.mjs --write` 自动算分写回
   - **权重再校准**：公式权重（calc-mb.mjs 顶部 `W`）基于现有 170 条拟合（R²=0.935）。当出现明显代际跃迁（如 PCIe Gen5 全面普及、CUDIMM 高频内存成主流）时，攒 20+ 条新样本重新最小二乘拟合并更新 `W`；若内存频率超 10400 或供电超 22 相导致归一化超界，同步上调脚本里的归一化上限
7. **发布年月**：新条目在 `window.ITEM_YM` 登记 `YYYY-MM`（详情页展示用），5 条内手工核对列表见该表注释

## 已知约定

- 文案中的榜单数量一律用 `${CATS.length}` 动态生成，不要硬编码数字
- 旧链接别名：`#/ssd`、`#/hdd` → `#/disk`（CAT_ALIAS）
- localStorage key `cpuzz_cmp_` 与全局 API 名 `window.CpuzzCard` 不可改名（会丢用户数据/破坏引用）
- 图片内水印的 `cpuzz.com/#/` 深链是 URL 占位，域名确定后回填
- 暗色模式跟随系统（prefers-color-scheme），新增样式尽量用 `:root` 变量而不是硬编码颜色
