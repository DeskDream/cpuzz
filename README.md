# CPUzz · 硬件天梯榜

纯静态站点（无构建、无后端）：7 大硬件天梯榜 + 验机清单 + 性能工具库 + 天梯图生成器 + 显存部署计算器。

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
| CPU | PassMark 多核风格分值（2011–2026） | fetch-live.mjs 实时同步 |
| 显卡 | PassMark G3D 分值（2012–2025） | fetch-live.mjs 实时同步 |
| 主板 | 编辑加权综合评分（满分 100） | 公开资料整理 |
| 内存 | 理论带宽 = 频率 × 通道数 | 厂商标称 |
| 硬盘 | SSD=标称顺序读 MB/s；机械盘=PassMark Disk Rating。**两类口径不同、跨类不可比** | 混合 |
| 算力 | FP16 Tensor 标称算力近似值 | 厂商标称 |
| AI 模型 | 竞技场 Elo（2026-11 快照）；嵌入为 MTEB 0–100。**跨模态不可比，用「模态」筛选** | LMArena 等 |

- 跨量纲榜单（disk / llm）靠通用「模态/类型」筛选机制（条目 `m` 里 `[modalField, 值]` 字段 + 榜配置 `modalField/modalLabel`）。
- 性价比排序依赖 `window.PRICE = { cpu, gpu, disk }`（人工整理的二手参考价，¥）+ `PRICE_STAMP` 日期；≥8 条参考价的榜自动出现"按性价比（分/百元）"选项。

## 常规维护

1. **更新实时分值**：`node fetch-live.mjs`（改写 data.js 后跑 `node validate.mjs`）
2. **改/加数据**：直接编辑 data.js 对应榜单 `items`，跑 `node validate.mjs`，`git commit`
3. **加新榜单**：data.js 加 `LADDERS.xxx`（含 name/short/accent/scoreLabel/cols/tiers/items）→ app.js 的 CATS 数组加 key → 跨量纲的话配 modalField
4. **加工具**：data.js 的 TOOLS 数组加条目（cat 对应 7 类），新工具可在 app.js TOOL_ICON 登记 slug，跑 `node fetch-icons.mjs` 抓图标

## 已知约定

- 文案中的榜单数量一律用 `${CATS.length}` 动态生成，不要硬编码数字
- 旧链接别名：`#/ssd`、`#/hdd` → `#/disk`（CAT_ALIAS）
- localStorage key `cpuzz_cmp_` 与全局 API 名 `window.CpuzzCard` 不可改名（会丢用户数据/破坏引用）
- 图片内水印的 `cpuzz.com/#/` 深链是 URL 占位，域名确定后回填
- 暗色模式跟随系统（prefers-color-scheme），新增样式尽量用 `:root` 变量而不是硬编码颜色
