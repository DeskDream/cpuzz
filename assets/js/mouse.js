(function () {
  const el = id => document.getElementById(id);
  const t = key => window.t(key);

  const state = {
    left: 0, right: 0, middle: 0, side: 0,
    double: 0, lastLeft: 0, interval: null,
    scrollV: 0, scrollH: 0,
    dragDone: false,
    polling: null
  };
  let moveTimes = [];
  let lastMove = 0;
  let lastPush = 0;
  let rawEvents = false;
  let pollTimer = null;
  let saveTimer = null;
  let lastSide = { b: -1, t: 0 };

  function renderDragHint() {
    const hint = el('mDragHint');
    if (!hint) return;
    hint.textContent = t(state.dragDone ? 'mouse.dragOk' : 'mouse.dragHint');
    hint.className = 'muted small' + (state.dragDone ? ' drag-ok' : '');
  }

  function render() {
    renderDragHint();
    el('mLeft').textContent = String(state.left);
    el('mRight').textContent = String(state.right);
    el('mMiddle').textContent = String(state.middle);
    el('mSide').textContent = String(state.side);
    el('mDouble').textContent = String(state.double);
    el('mDouble').className = 'stat-v' + (state.double > 0 ? ' warn' : '');
    el('mInterval').textContent = state.interval != null ? state.interval + ' ms' : '—';
    el('mScrollV').textContent = String(state.scrollV);
    el('mScrollH').textContent = String(state.scrollH);
    el('mPoll').textContent = state.polling ? state.polling + ' Hz' : '—';
  }

  function renderStatusPills() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function hasActivity() {
    return state.left + state.right + state.middle + state.side + state.scrollV + state.scrollH > 0 || state.dragDone || state.polling != null;
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!hasActivity()) return;
      window.CpStore.set('mouse', {
        left: state.left, right: state.right, middle: state.middle, side: state.side,
        double: state.double, scrollV: state.scrollV, scrollH: state.scrollH,
        drag: state.dragDone, polling: state.polling
      });
      renderStatusPills();
    }, 300);
  }

  function ripple(pad, x, y, color) {
    const r = document.createElement('div');
    r.className = 'pad-ripple';
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    if (color) r.style.background = color;
    pad.appendChild(r);
    setTimeout(() => r.remove(), 460);
  }

  function onPadDown(e) {
    if (e.target && e.target.closest && e.target.closest('#puck')) return;
    const pad = el('pad');
    const rect = pad.getBoundingClientRect();
    pad.classList.add('used');
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const now = performance.now();

    if (e.button === 0) {
      state.left++;
      if (state.lastLeft && now - state.lastLeft < 60) state.double++;
      if (state.lastLeft) state.interval = Math.round(now - state.lastLeft);
      state.lastLeft = now;
      ripple(pad, x, y, 'rgba(10,132,255,.25)');
    } else if (e.button === 1) {
      state.middle++;
      e.preventDefault();
      ripple(pad, x, y, 'rgba(255,149,0,.28)');
    } else if (e.button === 2) {
      state.right++;
      ripple(pad, x, y, 'rgba(52,199,89,.28)');
    } else if (e.button === 3 || e.button === 4) {
      countSide(e.button, x, y);
      return;
    }
    render();
    scheduleSave();
  }

  function countSide(btn, x, y) {
    const now = performance.now();
    if (lastSide.b === btn && now - lastSide.t < 200) return;
    lastSide.b = btn;
    lastSide.t = now;
    state.side++;
    if (x != null) ripple(el('pad'), x, y, 'rgba(175,82,222,.28)');
    render();
    scheduleSave();
  }

  function onWheel(e) {
    e.preventDefault();
    if (e.deltaY) state.scrollV++;
    if (e.deltaX) state.scrollH++;
    el('pad').classList.add('used');
    render();
    scheduleSave();
  }

  function snapRate(hz) {
    const common = [125, 250, 500, 1000, 2000, 4000, 8000];
    for (const c of common) {
      if (Math.abs(hz - c) / c < 0.18) return c;
    }
    return Math.round(hz / 10) * 10;
  }

  function recordTime(ts) {
    if (!ts || ts <= 0) ts = performance.now();
    if (ts <= lastPush) return;
    lastPush = ts;
    moveTimes.push(ts);
    if (moveTimes.length > 400) moveTimes = moveTimes.slice(-200);
    lastMove = performance.now();
  }

  function onRaw(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (e.target && e.target.closest && e.target.closest('#puck')) return;
    recordTime(e.timeStamp);
  }

  function onMove(e) {
    if (rawEvents) return;
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (e.target && e.target.closest && e.target.closest('#puck')) return;
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    if (list && list.length) {
      for (let i = 0; i < list.length; i++) recordTime(list[i].timeStamp);
    } else {
      recordTime(e.timeStamp);
    }
  }

  function pollTick() {
    const now = performance.now();
    if (!moveTimes.length || now - lastMove > 350) return;
    const ref = moveTimes[moveTimes.length - 1];
    const recent = [];
    for (let i = moveTimes.length - 1; i >= 0 && ref - moveTimes[i] <= 400; i--) recent.push(moveTimes[i]);
    recent.reverse();
    if (recent.length < 10) return;
    const deltas = [];
    let sum = 0;
    for (let i = 1; i < recent.length; i++) {
      const d = recent[i] - recent[i - 1];
      if (d > 0.02 && d < 50) { deltas.push(d); sum += d; }
    }
    if (deltas.length < 8 || sum < 50) return;
    const hz = snapRate(1000 * deltas.length / sum);
    if (!hz || hz === state.polling) return;
    state.polling = hz;
    el('mPoll').textContent = hz + ' Hz';
    scheduleSave();
  }

  function initPad() {
    const pad = el('pad');
    rawEvents = ('onpointerrawupdate' in pad) || ('onpointerrawupdate' in window);
    pad.addEventListener('pointerdown', onPadDown);
    pad.addEventListener('wheel', onWheel, { passive: false });
    if (rawEvents) pad.addEventListener('pointerrawupdate', onRaw);
    pad.addEventListener('pointermove', onMove);
    pad.addEventListener('contextmenu', e => e.preventDefault());
    pad.addEventListener('auxclick', e => {
      e.preventDefault();
      if (e.button === 3 || e.button === 4) {
        const rect = pad.getBoundingClientRect();
        pad.classList.add('used');
        countSide(e.button, e.clientX - rect.left, e.clientY - rect.top);
      }
    });
  }

  function initPuck() {
    const puck = el('puck');
    const pad = el('pad');
    let dragging = false;
    let downX = 0, downY = 0, maxDist = 0, grabX = 0, grabY = 0;
    const DRAG_MIN = 20;

    puck.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      maxDist = 0;
      downX = e.clientX;
      downY = e.clientY;
      puck.classList.add('dragging');
      if (puck.setPointerCapture) { try { puck.setPointerCapture(e.pointerId); } catch (err) {} }
      const rect = pad.getBoundingClientRect();
      const pr = puck.getBoundingClientRect();
      grabX = e.clientX - (pr.left + pr.width / 2);
      grabY = e.clientY - (pr.top + pr.height / 2);
      puck.style.left = (pr.left - rect.left + pr.width / 2) + 'px';
      puck.style.top = (pr.top - rect.top + pr.height / 2) + 'px';
      puck.style.margin = '0';
      puck.style.transform = 'translate(-50%, -50%)';
    });

    puck.addEventListener('pointermove', e => {
      if (!dragging) return;
      const rect = pad.getBoundingClientRect();
      const pr = puck.getBoundingClientRect();
      const half = pr.width / 2;
      const x = Math.min(Math.max(e.clientX - rect.left - grabX, half), rect.width - half);
      const y = Math.min(Math.max(e.clientY - rect.top - grabY, half), rect.height - half);
      puck.style.left = x + 'px';
      puck.style.top = y + 'px';
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved > maxDist) maxDist = moved;
    });

    const end = e => {
      if (!dragging) return;
      dragging = false;
      puck.classList.remove('dragging');
      if (e && e.type === 'pointerup' && maxDist >= DRAG_MIN) {
        state.dragDone = true;
        puck.classList.add('done');
        el('pad').classList.add('used');
        render();
        scheduleSave();
      }
    };
    puck.addEventListener('pointerup', end);
    puck.addEventListener('pointercancel', end);
  }

  function reset() {
    clearTimeout(saveTimer);
    Object.assign(state, { left: 0, right: 0, middle: 0, side: 0, double: 0, lastLeft: 0, interval: null, scrollV: 0, scrollH: 0, dragDone: false, polling: null });
    moveTimes = []; lastMove = 0; lastPush = 0;
    lastSide = { b: -1, t: 0 };
    window.CpStore.remove('mouse');
    const puck = el('puck');
    puck.style.left = '50%'; puck.style.top = '50%'; puck.style.margin = '-31px 0 0 -31px'; puck.style.transform = '';
    puck.classList.remove('done', 'dragging');
    el('pad').classList.remove('used');
    render();
    renderStatusPills();
  }

  function init() {
    initPad();
    initPuck();
    render();
    renderStatusPills();
    pollTimer = setInterval(pollTick, 300);
    el('mReset').addEventListener('click', reset);
    window.addEventListener('cpuzz:lang', () => { renderStatusPills(); renderDragHint(); });
    window.addEventListener('cpuzz:results', renderStatusPills);
    window.addEventListener('pagehide', () => clearInterval(pollTimer));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
