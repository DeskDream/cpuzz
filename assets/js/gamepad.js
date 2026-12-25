(function () {
  const el = id => document.getElementById(id);
  const t = key => window.t(key);

  const STD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right', 'Guide'];
  const DRIFT_WIN_MS = 500;
  const DRIFT_MIN_MS = 400;
  const DRIFT_CENTER = 0.25;
  const DRIFT_RANGE = 0.06;
  const DRIFT_WARN = 0.12;

  let unique = new Set();
  let maxSim = 0;
  let axesCount = 0;
  let drift = null;
  const stickBuf = { l: [], r: [] };
  let padKey = null;
  let builtFor = null;
  let saveTimer = null;
  let lastSig = '';
  let hadPad = false;

  function renderPills() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function resetCounters() {
    unique = new Set();
    maxSim = 0;
    axesCount = 0;
    drift = null;
    stickBuf.l = [];
    stickBuf.r = [];
    lastSig = '';
    builtFor = null;
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!unique.size) return;
      window.CpStore.set('gamepad', {
        unique: unique.size,
        maxSim: maxSim,
        axes: axesCount,
        drift: drift == null ? null : Math.round(drift * 100) / 100
      });
      renderPills();
    }, 350);
  }

  function pushStick(buf, ts, m) {
    buf.push({ t: ts, m: m });
    while (buf.length && ts - buf[0].t > DRIFT_WIN_MS) buf.shift();
    if (buf.length < 8 || ts - buf[0].t < DRIFT_MIN_MS) return;
    let min = Infinity, max = -Infinity, sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i].m;
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
    }
    if (max >= DRIFT_CENTER || max - min > DRIFT_RANGE) return;
    const mean = sum / buf.length;
    if (drift == null || mean > drift) drift = mean;
  }

  function buildButtons(count, standard) {
    const row = el('gpButtonsRow');
    let html = '';
    for (let i = 0; i < count; i++) {
      html += '<div class="gp-btn" data-i="' + i + '">' + (standard && STD[i] ? STD[i] : 'B' + i) + '</div>';
    }
    row.innerHTML = html;
    builtFor = count + ':' + standard;
  }

  function clamp(v) { return Math.max(-1, Math.min(1, v || 0)); }

  function tick(ts) {
    if (!ts) ts = performance.now();
    let pads = [];
    try {
      const g = navigator.getGamepads ? navigator.getGamepads() : [];
      for (let i = 0; i < g.length; i++) if (g[i]) pads.push(g[i]);
    } catch (e) {}
    const pad = pads[0];
    if (!pad) {
      el('gpEmpty').classList.remove('hidden');
      el('gpLive').classList.add('hidden');
      el('gpName').textContent = '—';
      el('gpRumble').disabled = true;
      if (hadPad) {
        hadPad = false;
        padKey = null;
        resetCounters();
        clearStats();
      }
      requestAnimationFrame(tick);
      return;
    }

    hadPad = true;
    if (padKey !== pad.id) { padKey = pad.id; resetCounters(); }
    const buttons = pad.buttons || [];
    const standard = pad.mapping === 'standard';
    const key = buttons.length + ':' + standard;
    if (builtFor !== key) buildButtons(buttons.length, standard);

    el('gpEmpty').classList.add('hidden');
    el('gpLive').classList.remove('hidden');
    el('gpName').textContent = pad.id;

    const row = el('gpButtonsRow').children;
    let sim = 0;
    for (let i = 0; i < buttons.length; i++) {
      const b = buttons[i];
      const on = !!(b && (b.pressed || b.value > 0.5));
      if (row[i]) row[i].classList.toggle('on', on);
      if (on) {
        sim++;
        if (!unique.has(i)) unique.add(i);
      }
    }
    if (sim > maxSim) maxSim = sim;

    const axes = pad.axes || [];
    axesCount = axes.length;
    const lx = clamp(axes[0]), ly = clamp(axes[1]);
    const rx = axes.length >= 4 ? clamp(axes[2]) : 0;
    const ry = axes.length >= 4 ? clamp(axes[3]) : 0;
    const R = 34;
    const dotL = el('gpDotL'), dotR = el('gpDotR');
    dotL.style.transform = 'translate(' + (lx * R).toFixed(1) + 'px,' + (ly * R).toFixed(1) + 'px)';
    dotR.style.transform = 'translate(' + (rx * R).toFixed(1) + 'px,' + (ry * R).toFixed(1) + 'px)';

    if (axes.length >= 2) {
      pushStick(stickBuf.l, ts, Math.hypot(lx, ly));
      if (axes.length >= 4) pushStick(stickBuf.r, ts, Math.hypot(rx, ry));
      else stickBuf.r = [];
    } else {
      stickBuf.l = [];
      stickBuf.r = [];
    }

    // triggers (standard mapping buttons 6 / 7 carry analog values)
    const trigs = el('gpTrigs');
    if (standard && buttons.length > 7) {
      trigs.classList.remove('hidden');
      const lt = clamp(buttons[6].value), rt = clamp(buttons[7].value);
      el('gpLtBar').style.width = Math.round(lt * 100) + '%';
      el('gpRtBar').style.width = Math.round(rt * 100) + '%';
      el('gpLtV').textContent = Math.round(lt * 100) + '%';
      el('gpRtV').textContent = Math.round(rt * 100) + '%';
    } else {
      trigs.classList.add('hidden');
    }

    el('gpButtons').textContent = String(unique.size);
    el('gpSim').textContent = String(maxSim);
    el('gpAxes').textContent = axes.length ? String(axes.length) : '—';
    const center = el('gpCenter');
    if (axes.length < 2 || drift == null) {
      center.textContent = '—';
      center.className = 'stat-v small';
    } else if (drift > DRIFT_WARN) {
      center.textContent = t('gamepad.driftWarn');
      center.className = 'stat-v small warn';
    } else {
      center.textContent = t('gamepad.centerOk');
      center.className = 'stat-v small';
    }

    const act = pad.vibrationActuator;
    el('gpRumble').disabled = !(act && typeof act.playEffect === 'function');

    if (unique.size) {
      const sig = unique.size + ':' + maxSim + ':' + (drift == null ? 'n' : Math.round(drift * 100));
      if (sig !== lastSig) { lastSig = sig; scheduleSave(); }
    }
    requestAnimationFrame(tick);
  }

  function clearStats() {
    el('gpButtons').textContent = '—';
    el('gpSim').textContent = '—';
    el('gpAxes').textContent = '—';
    const center = el('gpCenter');
    center.textContent = '—';
    center.className = 'stat-v small';
  }

  function init() {
    renderPills();
    el('gpReset').addEventListener('click', () => {
      resetCounters();
      window.CpStore.remove('gamepad');
      renderPills();
      clearTimeout(saveTimer);
    });
    el('gpRumble').addEventListener('click', async () => {
      let pad = null;
      try {
        const g = navigator.getGamepads ? navigator.getGamepads() : [];
        for (let i = 0; i < g.length; i++) if (g[i]) { pad = g[i]; break; }
      } catch (e) {}
      const act = pad && pad.vibrationActuator;
      if (!act || typeof act.playEffect !== 'function') return;
      try {
        await act.playEffect('dual-rumble', { startDelay: 0, duration: 600, strongMagnitude: 0.85, weakMagnitude: 0.6 });
        window.CpUI.toast(t('gamepad.rumbleDone'));
      } catch (e) {}
    });
    window.addEventListener('cpuzz:lang', renderPills);
    window.addEventListener('cpuzz:results', renderPills);
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
