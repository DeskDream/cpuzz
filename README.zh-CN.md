<p align="center">
  <a href="https://cpuzz.com"><img src="assets/og.png" alt="cpuzz — 免费的在线设备体检" width="860"></a>
</p>

<h1 align="center">cpuzz</h1>

<p align="center">
  <strong>完全在浏览器里运行的开源免费设备体检。</strong><br>
  检测屏幕、键盘、鼠标、触控、手柄、扬声器、麦克风、摄像头和性能 —— 无需安装、无需注册、不上传任何数据。
</p>

<p align="center">
  <a href="https://cpuzz.com"><b>cpuzz.com</b></a> ·
  <a href="#检测项目">检测项目</a> ·
  <a href="#离线可用">离线</a> ·
  <a href="#部署到-vercel">部署</a> ·
  <a href="LICENSE">MIT 协议</a> ·
  <a href="README.md">English</a> | <b>简体中文</b>
</p>

---

## 为什么选择 cpuzz

- **零依赖、无构建步骤** —— 纯 HTML、CSS 和原生 JavaScript，任何静态文件服务器都能直接跑。
- **本地运行** —— 没有后端、没有统计、没有第三方脚本、没有 Cookie。所有测试都在你的设备上完成，结果只保存在 `localStorage`。
- **离线可用** —— 可安装的 PWA，Service Worker 会预缓存所有页面、样式、脚本和字体。
- **十种语言** —— 简体中文、繁體中文、English、日本語、한국어、Español、Français、Deutsch、Português、Русский。
- **可分享的体检报告** —— 根据真实检测数据生成 1080×1440 的 PNG 报告卡，支持复制文字摘要、与上次体检对比、分享图片。
- **引导式体检** —— 一键按顺序走完当前设备适用的测试，最后直接生成报告卡。
- **按设备适配** —— 在手机和平板上，需要实体硬件的键盘和鼠标测试会在引导流程中自动跳过并标记为不适用；在这些页面连接蓝牙键盘或鼠标后会自动启用。

## 截图

| 首页 | 体检报告卡 |
| --- | --- |
| <img src="docs/screenshots/home.png" alt="cpuzz 首页" width="520"> | <img src="docs/screenshots/report.png" alt="cpuzz 体检报告卡" width="270"> |

## 检测项目

| 测试 | 检测内容 | 文件 |
|------|----------|------|
| 屏幕 | 纯色、中灰、渐变、对比度阶梯和动态画面，检查坏点、漏光、色带、均匀度和拖影 | `screen.html` |
| 键盘 | 按下即高亮对应按键，检测多键无冲（NKRO） | `keyboard.html` |
| 鼠标 | 所有按键、异常双击、滚轮、拖拽和回报率估算 | `mouse.html` |
| 触控 | 多点触控可视化，每根手指独立轨迹，检测丢点（断触） | `touch.html` |
| 手柄 | 所有按键、模拟扳机、双摇杆、漂移检测和振动 | `gamepad.html` |
| 扬声器与麦克风 | 20 Hz–20 kHz 扫频、左/右/双声道切换、实时麦克风电平表和 3 秒录音 | `audio.html` |
| 摄像头 | 本地预览，检查模糊、灰尘和偏色 | `camera.html` |
| 性能 | WebGL 压力帧率测试、刷新率估算、GPU 信息以及 CPU + GPU 综合评分与档位 | `bench.html` |
| 体检报告 | 生成可分享的 1080×1440 报告卡（PNG），包含真实检测指标、可复制文字摘要、与上次体检对比、图片分享（系统分享面板、复制、保存）和全局重新检测 | `index.html` |

首页还会自动检测系统、CPU 线程数、内存（近似值）、GPU、显示器、刷新率、触控点数和电池，并把测试结果保存在你自己的设备上的 `localStorage` 中。

首页点击 **开始体检** 会进入引导流程（`?guide=1`）：底部悬浮步骤条按顺序走完当前设备适用的测试，最后直接跳到生成的报告卡。

## 离线可用

站点提供 web app manifest 和 Service Worker（`sw.js`），首次访问时会预缓存全部 9 个页面、样式表、脚本、字体和图标。之后整个体检站都可以离线使用，包括 `/screen` 这类 clean URL 和 `/keyboard?guide=1` 这类引导链接。

部署新版本后，页面会弹出「点击刷新」提示，而不会在测试进行中强行刷新。发布新版本时，需要同步提升 HTML 中资源的 `?v=` 版本号，并更新 `sw.js` 里的 `VERSION`。

## 隐私

- 没有服务器、没有统计、没有第三方脚本、没有 Cookie。
- 麦克风和摄像头数据只在页面内处理；录音以 blob URL 形式留在内存中，不会发送到任何地方。
- 结果保存在你设备上的 `localStorage`（`cpuzz.results.v1`），可以在各测试页重置，也可以在报告区用 **重新检测** 全局清空。

## 快速开始

无需构建、无依赖，任何静态文件服务器都可以：

```bash
# 方式一（Node 18+）
npx serve .

# 方式二（Python 3）
python -m http.server 8080
```

然后打开 <http://localhost:8080>。

> 麦克风和摄像头测试需要 `localhost` 或 HTTPS —— 浏览器会在非安全来源下阻止 `getUserMedia`。

## 部署到 Vercel

1. 把这个仓库推送到 GitHub。
2. 在 Vercel 中选择 **Import Project** → 选中仓库 → Framework Preset 选 **Other** → 不填构建命令，输出目录保持 `.`
3. 部署。`vercel.json` 已启用 clean URLs（用 `/screen` 代替 `/screen.html`），配置了静态资源缓存和 `sw.js` 的 no-cache 响应头。

或者使用命令行：`npx vercel --prod`。

## 浏览器限制

浏览器沙箱无法替代完整的诊断工具：

- **磁盘 / SSD 速度** —— 无法测量，可选的本地写入测试并不可靠。
- **精确内存容量**、通道和频率 —— `navigator.deviceMemory` 经过取整和上限截断。
- **电池健康度 / 循环次数 / 温度** —— Web 无法获取。
- **刷新率** 通过 `requestAnimationFrame` 估算，后台标签页和省电模式会影响结果。
- **键盘** —— 操作系统快捷键（Alt+F4、Ctrl+W、Windows 键等）无法被页面捕获。
- **GPU 名称** 来自浏览器 WebGL 渲染器字符串，不同浏览器可能不同。

## 项目结构

```
index.html            体检首页：设备检测、测试入口、报告卡
screen.html           屏幕测试
keyboard.html         键盘测试
mouse.html            鼠标测试
touch.html            多点触控测试
gamepad.html          手柄按键、摇杆、扳机、漂移、振动
audio.html            扬声器扫频 + 麦克风电平表
camera.html           本地摄像头预览
bench.html            帧率压力测试 + 刷新率 + GPU 信息
assets/
  css/base.css        设计 token、布局、页头页脚、按钮、卡片
  css/pages.css       各页面专属样式
  js/i18n.js          10 语言词典 + 语言切换
  js/common.js        公共界面、主题、存储、toast、Service Worker 注册
  js/device.js        硬件/系统检测（WebGL、屏幕、刷新率、电池）
  js/report.js        体检报告卡 Canvas 渲染
  js/qr.js            微信分享页用的二维码编码器
  js/home.js          首页逻辑 + 报告/分享/重新检测
  js/<test>.js        每个测试页对应一个脚本
  fonts/              自托管 Stack Sans + Sometype Mono
  favicon.svg         站点标志
  icon-*.png          PWA 图标（192、512、maskable 512）+ apple-touch-icon
  og.png              首页社交预览图（1200×630）
  og-<page>.png       8 个测试页各自的社交预览图
docs/screenshots/     本 README 使用的截图
manifest.webmanifest  可安装应用元数据
sw.js                 Service Worker：预缓存、离线回退、版本更新
robots.txt            爬虫规则
sitemap.xml           全部 9 个页面的站点地图
LICENSE               MIT 协议
vercel.json           clean URLs 与缓存响应头（sw.js 不缓存）
```

## 参与贡献

欢迎提 Issue 和 Pull Request。每个测试都是独立的 HTML 页面加一个脚本 —— 新增一项检测需要添加页面、脚本、在 `assets/js/i18n.js` 中补充文案键，并同步更新 `sw.js`、`sitemap.xml` 和 OG 元信息。请保持零依赖、纯本地运行。

## 协议

[MIT](LICENSE)
