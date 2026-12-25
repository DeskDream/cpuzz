(function () {
  const el = id => document.getElementById(id);
  const t = key => window.t(key);

  const dots = new Map();
  let maxPoints = 0;
  let gapCount = 0;
  let saveTimer = null;
  let supported = false;
  let multiNotified = false;

  const TRAIL_COLORS = ['#ff375f', '#ff9500', '#af52de', '#32ade6', '#34c759', '#0a84ff'];
  const trailLast = new Map();
  let trailCv = null;
  let trailCtx = null;
  let trailRaf = 0;
  let trailFade = 0;

  function renderPills() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function renderHint() {
    const hint = el('touchHint');
    if (!supported) {
      hint.innerHTML = '<div><b>' + t('touch.unsupported') + '</b><br><span style="font-weight:500">' + t('touch.unsupportedHint') + '</span></div>';
    } else if (dots.size === 0 && !maxPoints) {
      hint.textContent = t('touch.sub');
    } else {
      hint.textContent = '';
    }
  }

  function renderCounts() {
    el('tActive').textContent = String(dots.size);
    el('tMax').textContent = String(maxPoints);
    const g = el('tGaps');
    g.textContent = String(gapCount);
    g.classList.toggle('warn', gapCount > 0);
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (maxPoints <= 0) return;
      window.CpStore.set('touch', { max: maxPoints, gaps: gapCount });
      renderPills();
    }, 300);
  }

  function sizeTrail() {
    if (!trailCtx) return;
    const pad = el('touchPad');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    trailCv.width = Math.max(1, Math.round(pad.clientWidth * dpr));
    trailCv.height = Math.max(1, Math.round(pad.clientHeight * dpr));
    trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    trailLast.clear();
  }

  function trailTick() {
    trailRaf = 0;
    if (!trailCtx) return;
    const pad = el('touchPad');
    trailCtx.globalCompositeOperation = 'destination-out';
    trailCtx.globalAlpha = 0.085;
    trailCtx.fillStyle = '#000';
    trailCtx.fillRect(0, 0, pad.clientWidth, pad.clientHeight);
    trailCtx.globalCompositeOperation = 'source-over';
    trailCtx.globalAlpha = 1;
    if (trailLast.size > 0 || performance.now() < trailFade) {
      trailRaf = requestAnimationFrame(trailTick);
    }
  }

  function trailStroke(id, x, y) {
    if (!trailCtx) return;
    const prev = trailLast.get(id);
    const color = TRAIL_COLORS[Math.abs(id) % TRAIL_COLORS.length];
    if (prev) {
      trailCtx.lineCap = 'round';
      trailCtx.lineJoin = 'round';
      trailCtx.strokeStyle = color;
      trailCtx.globalAlpha = 0.22;
      trailCtx.lineWidth = 16;
      trailCtx.beginPath();
      trailCtx.moveTo(prev.x, prev.y);
      trailCtx.lineTo(x, y);
      trailCtx.stroke();
      trailCtx.globalAlpha = 0.95;
      trailCtx.lineWidth = 4;
      trailCtx.beginPath();
      trailCtx.moveTo(prev.x, prev.y);
      trailCtx.lineTo(x, y);
      trailCtx.stroke();
      trailCtx.globalAlpha = 1;
    } else {
      trailCtx.fillStyle = color;
      trailCtx.beginPath();
      trailCtx.arc(x, y, 3.5, 0, Math.PI * 2);
      trailCtx.fill();
    }
    trailLast.set(id, { x: x, y: y });
    trailFade = performance.now() + 900;
    if (!trailRaf) trailRaf = requestAnimationFrame(trailTick);
  }

  function addDot(e) {
    if (e.pointerType === 'mouse') return;
    const pad = el('touchPad');
    const rect = pad.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dot = document.createElement('div');
    dot.className = 'touch-dot';
    dot.textContent = String(dots.size + 1);
    dot.style.left = x + 'px';
    dot.style.top = y + 'px';
    pad.appendChild(dot);
    dots.set(e.pointerId, dot);
    try { pad.setPointerCapture(e.pointerId); } catch (err) {}
    if (dots.size > maxPoints) maxPoints = dots.size;
    if (dots.size >= 2 && !multiNotified) {
      multiNotified = true;
      window.CpUI.toast(t('touch.multiOk'));
    }
    trailStroke(e.pointerId, x, y);
    renderHint();
    renderCounts();
    scheduleSave();
  }

  function moveDot(e) {
    const dot = dots.get(e.pointerId);
    if (!dot) return;
    const rect = el('touchPad').getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    dot.style.left = x + 'px';
    dot.style.top = y + 'px';
    trailStroke(e.pointerId, x, y);
  }

  function removeDot(e, gap) {
    const dot = dots.get(e.pointerId);
    if (!dot) return;
    dot.remove();
    dots.delete(e.pointerId);
    trailLast.delete(e.pointerId);
    if (gap) {
      gapCount++;
      scheduleSave();
    }
    renderHint();
    renderCounts();
  }

  function reset() {
    clearTimeout(saveTimer);
    dots.forEach(d => d.remove());
    dots.clear();
    maxPoints = 0;
    gapCount = 0;
    multiNotified = false;
    trailLast.clear();
    trailFade = 0;
    if (trailRaf) { cancelAnimationFrame(trailRaf); trailRaf = 0; }
    if (trailCtx) {
      const pad = el('touchPad');
      trailCtx.clearRect(0, 0, pad.clientWidth, pad.clientHeight);
    }
    window.CpStore.remove('touch');
    renderHint();
    renderCounts();
    renderPills();
  }

  function init() {
    supported = (navigator.maxTouchPoints || 0) > 0 || ('ontouchstart' in window);
    trailCv = el('touchTrail');
    trailCtx = trailCv ? trailCv.getContext('2d') : null;
    sizeTrail();
    if (window.ResizeObserver) {
      new ResizeObserver(() => sizeTrail()).observe(el('touchPad'));
    } else {
      window.addEventListener('resize', sizeTrail);
    }
    renderHint();
    renderCounts();
    renderPills();

    const pad = el('touchPad');
    pad.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      e.preventDefault();
      addDot(e);
    });
    pad.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') return;
      moveDot(e);
    });
    pad.addEventListener('pointerup', e => removeDot(e, false));
    pad.addEventListener('pointercancel', e => removeDot(e, true));
    pad.addEventListener('lostpointercapture', e => removeDot(e, true));
    pad.addEventListener('contextmenu', e => e.preventDefault());

    el('tReset').addEventListener('click', reset);
    window.addEventListener('cpuzz:lang', () => { renderHint(); renderPills(); });
    window.addEventListener('cpuzz:results', renderPills);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
