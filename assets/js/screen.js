(function () {
  const $ = sel => document.querySelector(sel);
  const t = (key, vars) => window.t(key, vars);

  const CONTRAST_BG = 'linear-gradient(90deg,' +
    '#000 0 8.33%,#050505 8.33% 16.66%,#0a0a0a 16.66% 25%,#111 25% 33.3%,#1a1a1a 33.3% 41.6%,' +
    '#808080 41.6% 58.3%,' +
    '#e6e6e6 58.3% 66.6%,#f0f0f0 66.6% 75%,#f6f6f6 75% 83.3%,#fafafa 83.3% 91.6%,#fff 91.6% 100%)';

  const MODES = [
    { key: 'red', bg: '#ff0000' },
    { key: 'green', bg: '#00ff00' },
    { key: 'blue', bg: '#0000ff' },
    { key: 'white', bg: '#ffffff' },
    { key: 'black', bg: '#000000' },
    { key: 'uniform', bg: '#808080' },
    { key: 'gradient', bg: 'linear-gradient(90deg, #000 0%, #fff 100%)' },
    { key: 'contrast', bg: CONTRAST_BG },
    { key: 'motion', motion: true }
  ];

  let idx = 0;
  let visited = new Set();
  let saved = false;
  let open = false;
  let showingResult = false;
  let issue = null;
  let swipeStart = null;
  let lastSwipe = 0;

  function el(id) { return document.getElementById(id); }

  function syncStageBar() {
    const nextBtn = el('stNext');
    if (!nextBtn) return;
    const finish = idx === MODES.length - 1 && visited.size === MODES.length;
    nextBtn.textContent = finish ? t('screen.finish') : '›';
    nextBtn.setAttribute('aria-label', t(finish ? 'screen.finish' : 'screen.next'));
    nextBtn.title = t(finish ? 'screen.finish' : 'screen.next');
    nextBtn.classList.toggle('finish', finish);
  }

  function apply() {
    const m = MODES[idx];
    const fill = el('stageFill');
    if (m.motion) {
      fill.style.background = '#07070b';
      fill.innerHTML = '<div class="motion-scene"><span class="mo mo-a"></span><span class="mo mo-b"></span><span class="mo mo-c"></span></div>';
    } else {
      fill.innerHTML = '';
      fill.style.background = m.bg;
    }
    el('stLabel').innerHTML = '<b>' + (idx + 1) + ' / ' + MODES.length + '</b>' + t('screen.m.' + m.key);
    syncStageBar();
  }

  function record() {
    visited.add(idx);
    if (visited.size === MODES.length && !saved) {
      saved = true;
      window.CpStore.set('screen', { modes: MODES.length, issue: issue });
      renderStatus();
    }
    syncStageBar();
  }

  function renderResult() {
    const title = el('srTitle');
    if (title) title.textContent = t('screen.result.title', { n: MODES.length });
    const ok = el('srOk'), bad = el('srBad'), note = el('srNote');
    if (!ok || !bad || !note) return;
    ok.setAttribute('aria-pressed', issue === false ? 'true' : 'false');
    bad.setAttribute('aria-pressed', issue === true ? 'true' : 'false');
    note.className = 'sr-note' + (issue === false ? ' ok' : issue === true ? ' bad' : '');
    note.textContent = issue === false ? t('screen.result.savedOk') : issue === true ? t('screen.result.savedBad') : t('screen.result.pick');
  }

  function showResult() {
    if (showingResult) return;
    showingResult = true;
    const prev = window.CpStore.get('screen');
    if (issue === null && prev && typeof prev.issue === 'boolean') issue = prev.issue;
    window.CpStore.set('screen', { modes: MODES.length, issue: issue });
    el('stage').classList.add('show-result');
    renderResult();
    renderStatus();
    const ok = el('srOk');
    if (ok) { try { ok.focus({ preventScroll: true }); } catch (e) { ok.focus(); } }
  }

  function chooseIssue(val) {
    issue = val;
    window.CpStore.set('screen', { modes: MODES.length, issue: val });
    renderResult();
    renderStatus();
  }

  function next() {
    if (showingResult) return;
    if (idx === MODES.length - 1 && visited.size === MODES.length) { showResult(); return; }
    idx = (idx + 1) % MODES.length;
    apply();
    record();
  }
  function prev() {
    if (showingResult) return;
    idx = (idx - 1 + MODES.length) % MODES.length;
    apply();
    record();
  }

  function restart() {
    showingResult = false;
    el('stage').classList.remove('show-result');
    idx = 0;
    visited = new Set();
    saved = false;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    apply();
    record();
  }

  function start() {
    if (open) return;
    open = true;
    showingResult = false;
    idx = 0;
    visited = new Set();
    saved = false;
    const prev = window.CpStore.get('screen');
    issue = prev && typeof prev.issue === 'boolean' ? prev.issue : null;
    const stage = el('stage');
    stage.classList.remove('show-result');
    stage.classList.add('on');
    stage.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    apply();
    record();
    try {
      const p = window.CpUI.fullscreen(stage);
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }

  function exit() {
    if (!open) return;
    open = false;
    showingResult = false;
    swipeStart = null;
    const stage = el('stage');
    stage.classList.remove('on', 'show-result');
    stage.setAttribute('aria-hidden', 'true');
    el('stageFill').style.background = '';
    el('stageFill').innerHTML = '';
    document.body.style.overflow = '';
    try {
      const p = window.CpUI.exitFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }

  function renderStatus() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function init() {
    renderStatus();

    const frame = el('screenFrame');
    frame.setAttribute('aria-label', t('screen.launch'));
    frame.addEventListener('click', start);
    frame.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
    });

    const fill = el('stageFill');
    fill.addEventListener('click', () => {
      if (performance.now() - lastSwipe < 400) return;
      next();
    });
    fill.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      swipeStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    fill.addEventListener('pointerup', e => {
      if (!swipeStart || swipeStart.id !== e.pointerId) return;
      const dx = e.clientX - swipeStart.x;
      const dy = e.clientY - swipeStart.y;
      swipeStart = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        lastSwipe = performance.now();
        if (dx < 0) next(); else prev();
      }
    });
    fill.addEventListener('pointercancel', () => { swipeStart = null; });
    el('stPrev').addEventListener('click', e => { e.stopPropagation(); prev(); });
    el('stNext').addEventListener('click', e => { e.stopPropagation(); next(); });
    el('stExit').addEventListener('click', e => { e.stopPropagation(); exit(); });

    el('srClose').addEventListener('click', exit);
    el('srOk').addEventListener('click', () => chooseIssue(false));
    el('srBad').addEventListener('click', () => chooseIssue(true));
    el('srAgain').addEventListener('click', restart);

    document.addEventListener('keydown', e => {
      if (!open) return;
      if (showingResult) {
        if (e.key === 'Escape') exit();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === 'Escape') { exit(); }
    });

    document.addEventListener('fullscreenchange', () => {
      if (open && !document.fullscreenElement) exit();
    });
    document.addEventListener('webkitfullscreenchange', () => {
      if (open && !document.webkitFullscreenElement) exit();
    });

    window.addEventListener('cpuzz:lang', () => {
      frame.setAttribute('aria-label', t('screen.launch'));
      if (open) {
        apply();
        if (showingResult) renderResult();
      }
      renderStatus();
    });
    window.addEventListener('cpuzz:results', renderStatus);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
