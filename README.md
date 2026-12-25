<p align="center">
  <a href="https://cpuzz.com"><img src="assets/og.png" alt="cpuzz — free online device checkup" width="860"></a>
</p>

<h1 align="center">cpuzz</h1>

<p align="center">
  <strong>Free, open-source device checkup that runs entirely in your browser.</strong><br>
  Test your screen, keyboard, mouse, touch, gamepad, speakers, microphone, camera and graphics — no installs, no sign-up, nothing uploaded.
</p>

<p align="center">
  <a href="https://cpuzz.com"><b>cpuzz.com</b></a> ·
  <a href="#what-it-checks">Tests</a> ·
  <a href="#installable--offline">Offline</a> ·
  <a href="#deploy-to-vercel">Deploy</a> ·
  <a href="LICENSE">MIT License</a> ·
  <b>English</b> | <a href="README.zh-CN.md">简体中文</a>
</p>

---

## Why cpuzz

- **Zero dependencies, no build step** — plain HTML, CSS and vanilla JavaScript. Any static file server works.
- **Local-only by design** — no backend, no analytics, no third-party scripts, no cookies. Every test runs on your device and results stay in `localStorage`.
- **Works offline** — installable PWA with a service worker that precaches every page, stylesheet, script and font.
- **Ten languages** — English, 简体中文, 繁體中文, 日本語, 한국어, Español, Français, Deutsch, Português and Русский.
- **Shareable report card** — a 1080×1440 PNG generated from your real detected metrics, with a copyable text summary, a comparison against your last checkup and image sharing.
- **Guided run** — one click walks through every applicable test in order and lands on the report card.
- **Device-aware** — on phones and tablets the hardware-only keyboard and mouse tests are skipped by the guided run and marked as not applicable; connect a Bluetooth keyboard or mouse on those pages and they activate automatically.

## Screenshots

| Home | Report card |
| --- | --- |
| <img src="docs/screenshots/home.png" alt="cpuzz home page" width="520"> | <img src="docs/screenshots/report.png" alt="cpuzz report card" width="270"> |

## What it checks

| Test | What it does | File |
|------|--------------|------|
| Screen | Solid colors, mid gray, gradient, contrast steps and a motion scene for dead pixels, backlight bleed, banding, uniformity and ghosting | `screen.html` |
| Keyboard | Lights up every key as you press it; detects multi-key rollover (NKRO) | `keyboard.html` |
| Mouse | All buttons, suspicious double-clicks, scrolling, drag and polling-rate estimate | `mouse.html` |
| Touch | Multi-touch visualizer with per-finger trails and dropped-touch (gap) detection for phones and tablets | `touch.html` |
| Gamepad | Every button, analog triggers, both sticks, drift check and rumble | `gamepad.html` |
| Speaker & Mic | 20 Hz–20 kHz frequency sweep, left/right/both channel routing, and a live microphone level meter with 3-second recording | `audio.html` |
| Camera | Local camera preview to spot blur, dust and color problems | `camera.html` |
| Performance | WebGL stress FPS test, refresh-rate estimate, GPU renderer details and a CPU + GPU performance score with tiers | `bench.html` |
| Checkup report | Generates a shareable 1080×1440 report card (PNG) with the real detected metrics, a copyable text summary, a comparison against your last checkup, image sharing (system share sheet, copy, save) and a global re-check | `index.html` |

The home page also auto-detects your system, CPU threads, memory (approximate), GPU, display, refresh rate, touch points and battery, and saves test results to `localStorage` on your own device.

**Start the checkup** on the home page opens a guided run (`?guide=1`): a floating step bar walks through every applicable test in order and jumps straight to the generated report card at the end.

## Installable & offline

The site ships a web app manifest and a service worker (`sw.js`) that precaches all nine pages, the stylesheets, scripts, fonts and icons on first visit. After that the whole checkup works without a network connection, including clean URLs like `/screen` and guided links like `/keyboard?guide=1`.

When a new version is deployed, the page shows a tap-to-refresh toast instead of reloading in the middle of a running test. To release a new version, bump the `?v=` query on assets in the HTML files and keep `VERSION` in `sw.js` in sync.

## Privacy

- No server, no analytics, no third-party scripts, no cookies.
- Microphone and camera streams are processed in the page only; recordings stay in memory as blob URLs and are never sent anywhere.
- Results live in `localStorage` (`cpuzz.results.v1`) on your device and can be reset on each test page or globally with **Re-check** in the report section.

## Quick start

No build step, no dependencies. Any static file server works:

```bash
# option 1 (Node 18+)
npx serve .

# option 2 (Python 3)
python -m http.server 8080
```

Then open <http://localhost:8080>.

> Microphone and camera tests require `localhost` or HTTPS — browsers block `getUserMedia` on insecure origins.

## Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, **Import Project** → pick the repo → Framework Preset: **Other** → no build command, output directory `.`
3. Deploy. `vercel.json` enables clean URLs (`/screen` instead of `/screen.html`), sets cache headers for assets and no-cache for `sw.js`.

Or from the CLI: `npx vercel --prod`.

## Browser limitations

A browser sandbox cannot replace a full diagnostic tool:

- **Disk / SSD speed** — not measurable; optional local write tests are not reliable.
- **Exact RAM**, channels and frequency — `navigator.deviceMemory` is rounded and capped.
- **Battery health / cycle count / temperatures** — unavailable on the web.
- **Refresh rate** is estimated from `requestAnimationFrame`; background tabs and power saving can skew it.
- **Keyboard** — OS shortcuts (Alt+F4, Ctrl+W, the Windows key…) cannot be captured by the page.
- **GPU names** come from the browser's WebGL renderer string and vary between browsers.

## Project structure

```
index.html            checkup hub: device detection, tests, report card
screen.html           screen test
keyboard.html         keyboard tester
mouse.html            mouse tester
touch.html            multi-touch tester
gamepad.html          gamepad buttons, sticks, triggers, drift, rumble
audio.html            speaker sweep + microphone meter
camera.html           local camera preview
bench.html            FPS stress test + refresh rate + GPU details
assets/
  css/base.css        design tokens, layout, header/footer, buttons, cards
  css/pages.css       page-specific styles
  js/i18n.js          10-language dictionary + language switching
  js/common.js        shared chrome, theme, store, toast, service worker registration
  js/device.js        hardware/OS detection (WebGL, screen, refresh rate, battery)
  js/report.js        canvas report card renderer
  js/qr.js            QR code encoder for the WeChat share view
  js/home.js          hub logic + report/share/re-check actions
  js/<test>.js        one script per test page
  fonts/              self-hosted Stack Sans + Sometype Mono
  favicon.svg         logo mark
  icon-*.png          PWA icons (192, 512, maskable 512) + apple-touch-icon
  og.png              home social preview (1200×630)
  og-<page>.png       per-page social previews for the eight tests
docs/screenshots/     screenshots used in this README
manifest.webmanifest  installable app metadata
sw.js                 service worker: precache, offline fallback, version updates
robots.txt            crawler rules
sitemap.xml           sitemap for all nine pages
LICENSE               MIT
vercel.json           clean URLs, cache headers (no-cache for sw.js)
```

## Contributing

Issues and pull requests are welcome. Each test is a standalone HTML page plus one script — adding a new check means adding a page, a script, a few `data-i18n` entries in `assets/js/i18n.js`, and updating `sw.js`, `sitemap.xml` and the OG metadata. Keep it zero-dependency and local-only.

## License

[MIT](LICENSE)
