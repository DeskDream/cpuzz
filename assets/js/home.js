(function () {
  const $ = sel => document.querySelector(sel);
  const t = (key, vars) => window.t(key, vars);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let info = null;
  let loading = false;
  let reportCanvas = null;
  let generated = false;
  let lastDelta = null;
  let lightboxOpen = false;
  let lightboxLastFocus = null;
  let shareOpen = false;
  let shareLastFocus = null;

  const SHARE_URL = 'https://cpuzz.com/';
  const EXPAND_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5"/></svg>';

  const HIST_KEY = 'cpuzz.history.v1';
  const TEST_KEYS = ['screen', 'keyboard', 'mouse', 'touch', 'gamepad', 'audio', 'camera', 'bench'];
  const TEST_HREF = {
    screen: 'screen.html', keyboard: 'keyboard.html', mouse: 'mouse.html', touch: 'touch.html',
    gamepad: 'gamepad.html', audio: 'audio.html', camera: 'camera.html', bench: 'bench.html'
  };

  function paintContinue() {
    const btn = $('#continueCheck');
    const cta = $('#heroCta');
    const results = window.CpStore.all();
    const doneCount = TEST_KEYS.filter(k => !!results[k]).length;
    const next = TEST_KEYS.find(k => !results[k] && !(window.CpCap && window.CpCap.na(k)));
    const nextName = next ? t('nav.' + next) : '';
    if (cta) {
      if (!doneCount) {
        cta.setAttribute('href', 'screen.html?guide=1');
        cta.textContent = t('hero.cta');
      } else if (next) {
        cta.setAttribute('href', TEST_HREF[next] + '?guide=1');
        cta.textContent = t('tests.continue', { name: nextName });
      } else {
        cta.setAttribute('href', '#report');
        cta.textContent = t('hero.report');
      }
    }
    if (!btn) return;
    if (!doneCount || !next) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    btn.textContent = t('tests.continue', { name: nextName });
    btn.onclick = () => { location.href = TEST_HREF[next] + '?guide=1'; };
  }

  function loadHistory() {
    try {
      const a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function saveHistory(a) {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(a)); } catch (e) {}
  }
  function sigOf(results) {
    return Object.keys(results).sort().map(k => {
      const v = Object.assign({}, results[k]);
      delete v.ts;
      return k + ':' + JSON.stringify(v);
    }).join('|');
  }
  function recordSnapshot(results) {
    const hist = loadHistory();
    const sig = sigOf(results);
    const cur = {
      done: TEST_KEYS.filter(k => !!results[k]).length,
      score: results.bench && results.bench.score ? results.bench.score : null
    };
    const last = hist[hist.length - 1] || null;
    if (last && last.sig === sig) {
      lastDelta = { same: true };
    } else if (last) {
      lastDelta = { same: false, prevTs: last.ts, prevScore: last.score, prevDone: last.done, score: cur.score, done: cur.done };
      hist.push({ ts: Date.now(), sig: sig, done: cur.done, score: cur.score });
      saveHistory(hist.slice(-10));
    } else {
      lastDelta = null;
      saveHistory([{ ts: Date.now(), sig: sig, done: cur.done, score: cur.score }]);
    }
    paintDelta();
  }
  function deltaText(d) {
    if (!d) return '';
    if (d.same) return t('delta.same');
    const day = new Date(d.prevTs).toLocaleDateString(window.CpI18n.locale, { month: 'short', day: 'numeric' });
    const fmt = n => window.CpUI.fmt(n);
    const signed = n => (n > 0 ? '+' : '') + fmt(n);
    if (d.prevScore != null && d.score != null) {
      return t('delta.score', { day: day, prev: fmt(d.prevScore), cur: fmt(d.score), diff: signed(d.score - d.prevScore) });
    }
    return t('delta.done', { day: day, prev: d.prevDone, cur: d.done, diff: signed(d.done - d.prevDone) });
  }
  function paintDelta() {
    const el = $('#reportDelta');
    if (!el) return;
    const txt = deltaText(lastDelta);
    el.textContent = txt;
    el.classList.toggle('hidden', !txt);
  }

  function skeleton(count, hasWide) {
    const colors = ['c-blue', 'c-violet', 'c-teal', 'c-indigo', 'c-cyan', 'c-orange', 'c-pink', 'c-green', 'c-blue'];
    let html = '';
    for (let i = 0; i < count; i++) {
      html += '<div class="sys-tile ' + colors[i % colors.length] + (hasWide && i === 3 ? ' wide' : '') + '">' +
        '<div class="tile-k"><span class="sk" style="width:' + (46 + (i * 13) % 34) + 'px"></span></div>' +
        '<div class="tile-v"><span class="sk" style="width:' + (54 + (i * 17) % 40) + 'px;height:1.1em"></span></div>' +
        '<div class="tile-s"><span class="sk" style="width:80%;height:.8em"></span></div>' +
        '</div>';
    }
    return html;
  }

  function buildTiles(d) {
    const gpuName = d.gpu || t('sys.unknown');
    const vendor = d.vendor && !(d.gpu || '').toLowerCase().includes(d.vendor.toLowerCase()) ? d.vendor : '';
    const gpuSub = [vendor, d.webgl2 ? 'WebGL 2' : 'WebGL 1'].filter(Boolean).join(' · ');
    const s = d.screen;
    const devSub = [d.browser, d.arch, d.model].filter(Boolean).join(' · ');
    const tiles = [
      { k: 'sys.device', v: d.os, small: true, s: devSub, c: 'c-blue' },
      { k: 'sys.cores', v: d.cores != null ? String(d.cores) : '—', s: '', c: 'c-violet' },
      { k: 'sys.memory', v: d.memoryGB ? '≥ ' + d.memoryGB + ' GB' : '—', small: true, s: d.memoryGB ? t('sys.memNote') : '', c: 'c-teal' },
      { k: 'sys.gpu', v: gpuName, small: true, s: gpuSub, wide: true, c: 'c-indigo' },
      { k: 'sys.display', v: s.physicalW + '×' + s.physicalH, small: true, s: '@' + s.dpr + 'x · ' + s.w + '×' + s.h, c: 'c-cyan' },
      { k: 'sys.refresh', v: d.refresh && d.refresh.hz ? '≈ ' + d.refresh.hz + ' Hz' : '—', s: d.refresh && d.refresh.raw ? t('sys.measured') + ' ' + d.refresh.raw + ' Hz' : '', c: 'c-orange' },
      { k: 'sys.touch', v: String(d.touchPoints || 0), s: '', c: 'c-pink' },
      { k: 'sys.battery', v: d.battery ? d.battery.level + '%' : '—', small: !d.battery, s: d.battery ? (d.battery.charging ? t('sys.charging') : '') : t('sys.unknown'), c: 'c-green' },
      { k: 'sys.audio', v: d.audioRate ? (d.audioRate / 1000).toFixed(1) + ' kHz' : '—', small: true, s: d.audioRate ? '' : t('sys.unknown'), c: 'c-blue' }
    ];
    return tiles.map(x =>
      '<div class="sys-tile ' + x.c + (x.wide ? ' wide' : '') + '">' +
        '<div class="tile-k">' + esc(t(x.k)) + '</div>' +
        '<div class="tile-v' + (x.small ? ' small' : '') + '">' + esc(x.v) + '</div>' +
        '<div class="tile-s">' + esc(x.s || '') + '</div>' +
      '</div>'
    ).join('');
  }

  function renderSys() {
    const grid = $('#sysGrid');
    if (!grid) return;
    if (!info) {
      grid.innerHTML = loading ? skeleton(9, true) : '<div class="sys-tile wide"><div class="tile-k">' + esc(t('sys.title')) + '</div><div class="tile-v small">' + esc(t('sys.unknown')) + '</div><div class="tile-s"></div></div>';
      return;
    }
    grid.innerHTML = buildTiles(info);
  }

  async function refreshInfo() {
    info = null;
    loading = true;
    renderSys();
    try {
      const next = await window.CpDevice.detect();
      if (next) info = next;
    } catch (e) {}
    loading = false;
    renderSys();
    if (generated) drawReport(true);
  }

  function renderStatus() {
    document.querySelectorAll('[data-status]').forEach(el => {
      const key = el.getAttribute('data-status');
      const r = window.CpStore.get(key);
      const done = !!r;
      const na = !done && window.CpCap && window.CpCap.na(key);
      el.className = 'pill' + (done ? ' done' : (na ? ' na' : ''));
      el.textContent = t(done ? 'common.done' : (na ? 'common.na' : 'common.todo'));
      const slot = el.closest('.test-card') && el.closest('.test-card').querySelector('.test-result');
      if (slot) {
        const s = done && window.CpReport ? window.CpReport.summary(key, r) : (na ? t(key === 'keyboard' ? 'test.needKbd' : 'test.needMouse') : '');
        slot.textContent = s || '';
        slot.classList.toggle('on', !!s);
      }
    });
  }

  function mountPreview(canvas) {
    const preview = $('#reportPreview');
    if (!preview) return;
    preview.innerHTML = '';
    preview.classList.add('has-report');
    preview.setAttribute('role', 'button');
    preview.setAttribute('tabindex', '0');
    preview.setAttribute('aria-label', t('report.view'));
    preview.title = t('report.view');
    const zoom = document.createElement('span');
    zoom.className = 'report-zoom';
    zoom.setAttribute('aria-hidden', 'true');
    zoom.innerHTML = EXPAND_SVG;
    preview.appendChild(canvas);
    preview.appendChild(zoom);
  }

  function lockScroll() {
    document.body.style.overflow = (lightboxOpen || shareOpen) ? 'hidden' : '';
  }

  function syncLightbox() {
    if (!lightboxOpen || !reportCanvas) return;
    const img = $('#reportLightImg');
    if (!img) return;
    img.src = reportCanvas.toDataURL('image/png');
    img.alt = t('report.title');
  }

  function openLightbox() {
    if (!reportCanvas || lightboxOpen) return;
    const lb = $('#reportLightbox');
    if (!lb) return;
    lightboxOpen = true;
    lightboxLastFocus = document.activeElement;
    syncLightbox();
    lb.hidden = false;
    lockScroll();
    const close = $('#reportLightClose');
    if (close) { try { close.focus({ preventScroll: true }); } catch (e) { close.focus(); } }
  }

  function closeLightbox() {
    if (!lightboxOpen) return;
    lightboxOpen = false;
    const lb = $('#reportLightbox');
    if (lb) lb.hidden = true;
    lockScroll();
    if (lightboxLastFocus && lightboxLastFocus.focus) {
      try { lightboxLastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  function refreshReportCard() {
    if (!generated) return;
    const results = window.CpStore.all();
    reportCanvas = window.CpReport.draw(info, results);
    mountPreview(reportCanvas);
    syncLightbox();
    const hist = loadHistory();
    const last = hist[hist.length - 1];
    if (last && last.sig === sigOf(results)) {
      lastDelta = { same: true };
      paintDelta();
    } else if (last) {
      const cur = {
        done: TEST_KEYS.filter(k => !!results[k]).length,
        score: results.bench && results.bench.score ? results.bench.score : null
      };
      lastDelta = { same: false, prevTs: last.ts, prevScore: last.score, prevDone: last.done, score: cur.score, done: cur.done };
      paintDelta();
    }
  }

  function onResults() {
    renderStatus();
    paintContinue();
    if (generated) refreshReportCard();
  }

  function drawReport(silent) {
    const results = window.CpStore.all();
    reportCanvas = window.CpReport.draw(info, results);
    mountPreview(reportCanvas);
    syncLightbox();
    $('#reportActions').classList.remove('hidden');
    const rbox = $('#recheckBox');
    if (rbox) rbox.classList.add('hidden');
    const note = $('#reportNote');
    if (note) note.textContent = t('report.ready');
    if (!silent) recordSnapshot(results);
    paintDelta();
    const gen = $('#genReport');
    if (gen) gen.textContent = t('report.again');
    generated = true;
    if (!silent) $('#report') && $('#report').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('export failed')), 'image/png');
    });
  }

  function fileName() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return 'cpuzz-report-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.png';
  }

  async function copyImage(silent) {
    if (!navigator.clipboard || !window.ClipboardItem || !reportCanvas) return false;
    try {
      const blob = await toPngBlob(reportCanvas);
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      if (!silent) window.CpUI.toast(t('report.copied'));
      return true;
    } catch (e) {
      if (!silent) window.CpUI.toast(t('report.copyFail'));
      return false;
    }
  }

  async function saveImage(silent) {
    if (!reportCanvas) return false;
    try {
      const blob = await toPngBlob(reportCanvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (!silent) window.CpUI.toast(t('share.imageSaved'));
      return true;
    } catch (e) { return false; }
  }

  async function reportFile() {
    if (!reportCanvas) return null;
    try {
      const blob = await toPngBlob(reportCanvas);
      return new File([blob], fileName(), { type: 'image/png' });
    } catch (e) { return null; }
  }

  function shareMetaText() {
    const results = window.CpStore.all();
    const bs = results.bench;
    const parts = [];
    if (bs && bs.score) {
      const tier = Math.max(0, Math.min(3, typeof bs.tier === 'number' ? bs.tier : 0));
      parts.push(t('sum.pts', { n: window.CpUI.fmt(bs.score) }), t('score.tier' + tier));
    } else if (info) {
      parts.push([info.os, info.browser].filter(Boolean).join(' · '));
    }
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    parts.push(d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()));
    return parts.filter(Boolean).join(' · ');
  }

  let canShareFiles = false;
  function detectShareCaps() {
    canShareFiles = false;
    if (navigator.share && navigator.canShare) {
      try {
        const f = new File([new Blob(['x'], { type: 'image/png' })], 'cpuzz.png', { type: 'image/png' });
        canShareFiles = !!navigator.canShare({ files: [f] });
      } catch (e) { canShareFiles = false; }
    }
    const canCopy = !!(navigator.clipboard && window.ClipboardItem);
    document.querySelectorAll('[data-share-image]').forEach(el => { el.hidden = !canShareFiles; });
    document.querySelectorAll('[data-share-copy-image]').forEach(el => { el.hidden = !canCopy; });
  }

  function syncSharePreview() {
    const thumb = $('#shareThumb');
    if (thumb && reportCanvas) thumb.src = reportCanvas.toDataURL('image/png');
    const sub = $('#shareMetaSub');
    if (sub) sub.textContent = shareMetaText();
  }

  async function shareImageNative() {
    const file = await reportFile();
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: t('report.title'), text: shareText() + ' ' + SHARE_URL });
      closeShareModal();
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      const ok = await copyImage(true);
      if (ok) { window.CpUI.toast(t('report.copied')); closeShareModal(); }
      else await saveImage(false);
    }
  }

  function shareText() {
    const results = window.CpStore.all();
    const bs = results.bench;
    if (bs && bs.score) return t('share.textScore', { score: window.CpUI.fmt(bs.score) });
    return t('share.text');
  }

  const SHARE_NETWORKS = {
    x: (u, s) => 'https://x.com/intent/post?text=' + encodeURIComponent(s) + '&url=' + encodeURIComponent(u),
    facebook: (u, s) => 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(u) + '&quote=' + encodeURIComponent(s),
    telegram: (u, s) => 'https://t.me/share/url?url=' + encodeURIComponent(u) + '&text=' + encodeURIComponent(s),
    whatsapp: (u, s) => 'https://wa.me/?text=' + encodeURIComponent(s + ' ' + u),
    reddit: (u, s) => 'https://www.reddit.com/submit?url=' + encodeURIComponent(u) + '&title=' + encodeURIComponent(s),
    linkedin: u => 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(u),
    weibo: (u, s) => 'https://service.weibo.com/share/share.php?url=' + encodeURIComponent(u) + '&title=' + encodeURIComponent(s),
    qq: (u, s) => 'https://connect.qq.com/widget/shareqq/index.html?url=' + encodeURIComponent(u) + '&title=' + encodeURIComponent(s) + '&summary=' + encodeURIComponent(s),
    threads: (u, s) => 'https://www.threads.net/intent/post?text=' + encodeURIComponent(s + ' ' + u)
  };

  function openShareWindow(url) {
    const w = 640, h = 560;
    const left = Math.max(0, Math.round((screen.width - w) / 2));
    const top = Math.max(0, Math.round((screen.height - h) / 2));
    const win = window.open(url, '_blank', 'noopener,noreferrer,width=' + w + ',height=' + h + ',left=' + left + ',top=' + top);
    if (win) { try { win.opener = null; } catch (e) {} }
  }

  async function copyToClipboard(txt) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  function showShareView(view) {
    const apps = $('#shareApps'), wx = $('#shareWechat');
    const sheet = document.querySelector('.share-sheet');
    if (!apps || !wx) return;
    apps.hidden = view !== 'apps';
    wx.hidden = view !== 'wechat';
    if (sheet) sheet.setAttribute('aria-labelledby', view === 'wechat' ? 'shareWechatTitle' : 'shareTitle');
    if (view === 'wechat') {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (sheet) sheet.classList.toggle('is-touch', !!coarse);
      if (!coarse) {
        const canvas = $('#shareQr');
        if (canvas && window.CpQR) {
          try { window.CpQR.draw(canvas, SHARE_URL, { scale: 10 }); } catch (e) {}
        }
      }
      const back = $('#shareWechatBack');
      if (back) { try { back.focus({ preventScroll: true }); } catch (e) {} }
    }
  }

  function openShareModal() {
    if (shareOpen || !reportCanvas) return;
    const modal = $('#shareModal');
    if (!modal) return;
    shareOpen = true;
    shareLastFocus = document.activeElement;
    syncSharePreview();
    detectShareCaps();
    showShareView('apps');
    modal.hidden = false;
    lockScroll();
    const first = modal.querySelector('.sh-item');
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
  }

  function closeShareModal() {
    if (!shareOpen) return;
    shareOpen = false;
    const modal = $('#shareModal');
    if (modal) modal.hidden = true;
    lockScroll();
    if (shareLastFocus && shareLastFocus.focus) {
      try { shareLastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  function hideRecheck(refocus) {
    const box = $('#recheckBox');
    if (!box || box.classList.contains('hidden')) return;
    box.classList.add('hidden');
    const actions = $('#reportActions');
    if (actions) actions.classList.remove('hidden');
    if (refocus) {
      const btn = $('#recheckReport');
      if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) {} }
    }
  }

  function startRecheck() {
    const box = $('#recheckBox');
    if (!box) return;
    const actions = $('#reportActions');
    if (actions) actions.classList.add('hidden');
    box.classList.remove('hidden');
    const cancel = $('#recheckCancel');
    if (cancel) { try { cancel.focus({ preventScroll: true }); } catch (e) {} }
  }

  function confirmRecheck() {
    window.CpStore.clear();
    try { localStorage.removeItem(HIST_KEY); } catch (e) {}
    location.href = 'screen.html?guide=1';
  }

  async function copyShareLink() {
    const ok = await copyToClipboard(SHARE_URL);
    if (!ok) return false;
    window.CpUI.toast(t('share.linkCopied'));
    closeShareModal();
    return true;
  }

  function trapFocus(container, e) {
    if (!container || e.key !== 'Tab') return;
    const f = [...container.querySelectorAll('button, a[href], [tabindex="0"]')].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function init() {
    renderSys();
    renderStatus();
    paintContinue();
    let wantReport = false;
    try { wantReport = new URLSearchParams(location.search).get('report') === '1'; } catch (e) {}
    refreshInfo().then(() => { if (wantReport) drawReport(false); });
    window.addEventListener('cpuzz:results', onResults);
    window.addEventListener('cpuzz:lang', () => {
      renderSys();
      renderStatus();
      paintContinue();
      if (generated) drawReport(true);
    });

    const redetect = $('#redetect');
    if (redetect) redetect.addEventListener('click', refreshInfo);

    const gen = $('#genReport');
    if (gen) gen.addEventListener('click', async () => {
      if (!info) {
        try { info = await window.CpDevice.detect(); renderSys(); } catch (e) {}
      }
      drawReport(false);
    });

    const dl = $('#dlReport');
    if (dl) dl.addEventListener('click', () => saveImage(true));

    const copy = $('#copyReport');
    if (copy) {
      if (!navigator.clipboard || !window.ClipboardItem) copy.classList.add('hidden');
      else copy.addEventListener('click', () => copyImage(false));
    }

    const copyText = $('#copyText');
    if (copyText) copyText.addEventListener('click', async () => {
      const txt = window.CpReport.text(info, window.CpStore.all());
      const ok = await copyToClipboard(txt);
      window.CpUI.toast(t(ok ? 'report.textCopied' : 'report.copyFail'));
    });

    const share = $('#shareReport');
    if (share) share.addEventListener('click', openShareModal);

    const shareModal = $('#shareModal');
    if (shareModal) {
      shareModal.addEventListener('click', async e => {
        if (e.target.closest('[data-share-close]')) { closeShareModal(); return; }
        if (e.target.closest('[data-share-image]')) { shareImageNative(); return; }
        if (e.target.closest('[data-share-copy-image]')) {
          const ok = await copyImage(false);
          if (ok) closeShareModal();
          return;
        }
        if (e.target.closest('[data-share-save-image]')) {
          const ok = await saveImage(false);
          if (ok) closeShareModal();
          return;
        }
        const item = e.target.closest('[data-share]');
        if (!item) return;
        const key = item.getAttribute('data-share');
        if (key === 'wechat') {
          showShareView('wechat');
          return;
        }
        const fn = SHARE_NETWORKS[key];
        if (fn) {
          openShareWindow(fn(SHARE_URL, shareText()));
          closeShareModal();
        }
      });
    }
    const shareCopy = $('#shareCopyLink');
    if (shareCopy) shareCopy.addEventListener('click', copyShareLink);
    const wxCopy = $('#shareWechatCopy');
    if (wxCopy) wxCopy.addEventListener('click', copyShareLink);
    const wxBack = $('#shareWechatBack');
    if (wxBack) wxBack.addEventListener('click', () => {
      showShareView('apps');
      const item = shareModal && shareModal.querySelector('[data-share="wechat"]');
      if (item) item.focus();
    });
    const shareNative = $('#shareNative');
    if (shareNative) {
      if (!navigator.share) shareNative.classList.add('hidden');
      else shareNative.addEventListener('click', async () => {
        try {
          await navigator.share({ title: t('report.title'), text: shareText(), url: SHARE_URL });
          closeShareModal();
        } catch (e) {
          if (e && e.name === 'AbortError') return;
          const ok = await copyToClipboard(SHARE_URL);
          if (ok) { window.CpUI.toast(t('share.linkCopied')); closeShareModal(); }
        }
      });
    }

    const recheck = $('#recheckReport');
    if (recheck) recheck.addEventListener('click', startRecheck);
    const recheckCancel = $('#recheckCancel');
    if (recheckCancel) recheckCancel.addEventListener('click', () => hideRecheck(true));
    const recheckGo = $('#recheckGo');
    if (recheckGo) recheckGo.addEventListener('click', confirmRecheck);

    const preview = $('#reportPreview');
    if (preview) {
      preview.addEventListener('click', () => { if (reportCanvas) openLightbox(); });
      preview.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(); }
      });
    }
    const lb = $('#reportLightbox');
    if (lb) lb.addEventListener('click', e => {
      if (e.target === lb || (e.target.closest && e.target.closest('[data-rl-close], #reportLightClose'))) closeLightbox();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (shareOpen) { e.preventDefault(); closeShareModal(); return; }
        if (lightboxOpen) { e.preventDefault(); closeLightbox(); return; }
        const box = $('#recheckBox');
        if (box && !box.classList.contains('hidden')) { e.preventDefault(); hideRecheck(true); return; }
      }
      if (shareOpen) trapFocus(shareModal, e);
      else if (lightboxOpen) trapFocus(lb, e);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
