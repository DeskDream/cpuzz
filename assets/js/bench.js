(function () {
  const el = id => document.getElementById(id);
  const t = key => window.t(key);

  let info = null;
  let gl = null;
  let glTried = false;
  let glRaf = 0;
  let glProg = null, glBuf = null, glLoc = null;
  let running = false;
  let fpsAbort = false;
  let scoring = false;
  let scoreState = null;
  const TIER_COLORS = ['#8e8e93', '#32ade6', '#a06bff', '#ffb340'];
  const tierOf = score => score < 2000 ? 0 : score < 4500 ? 1 : score < 7000 ? 2 : 3;
  const HIST_KEY = 'cpuzz.score.history.v1';

  function loadScoreHistory() {
    try {
      const a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      return Array.isArray(a) ? a.filter(x => x && typeof x.score === 'number') : [];
    } catch (e) { return []; }
  }

  function pushScoreHistory(s) {
    const hist = loadScoreHistory();
    hist.push({ ts: Date.now(), score: s.score, cpu: s.cpu, gpu: s.gpu, tier: s.tier });
    try { localStorage.setItem(HIST_KEY, JSON.stringify(hist.slice(-8))); } catch (e) {}
    renderScoreHistory();
  }

  function renderScoreHistory() {
    const box = el('scoreHistory');
    if (!box) return;
    const hist = loadScoreHistory();
    if (!hist.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    const loc = window.CpI18n.locale;
    const pad = n => String(n).padStart(2, '0');
    const rows = hist.slice().reverse().map((s, ri) => {
      const i = hist.length - 1 - ri;
      const d = new Date(s.ts);
      const date = d.toLocaleDateString(loc, { month: 'short', day: 'numeric' }) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      const tier = Math.max(0, Math.min(3, typeof s.tier === 'number' ? s.tier : tierOf(s.score)));
      let delta = '—', dcls = '';
      if (i > 0) {
        const diff = s.score - hist[i - 1].score;
        delta = (diff > 0 ? '+' : '') + window.CpUI.fmt(diff);
        dcls = diff > 0 ? ' ok' : diff < 0 ? ' warn' : '';
      }
      return '<div class="score-hist-row">' +
        '<span class="sh-date">' + date + '</span>' +
        '<span class="sh-score">' + window.CpUI.fmt(s.score) + '</span>' +
        '<span class="sh-tier">' + t('score.tier' + tier) + '</span>' +
        '<span class="sh-delta' + dcls + '">' + delta + '</span>' +
        '</div>';
    }).join('');
    box.classList.remove('hidden');
    box.innerHTML = '<div class="score-hist-head"><span>' + t('score.history') + '</span><b>' + hist.length + '</b></div>' +
      '<div class="score-hist-list">' + rows + '</div>';
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function renderPills() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function renderGPU() {
    const box = el('gpuList');
    if (!box) return;
    const d = info;
    const rows = [
      [t('bench.renderer'), d && d.gpu ? d.gpu : t('sys.unknown')],
      [t('bench.vendor'), d && d.vendor ? d.vendor : t('sys.unknown')],
      [t('bench.webgl2'), d ? (d.webgl2 ? t('bench.yes') : t('bench.no')) : '—'],
      [t('bench.maxTex'), d && d.maxTex ? d.maxTex + ' px' : '—']
    ];
    box.innerHTML = rows.map(r => '<div class="gpu-row"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>').join('');
  }

  function renderRefresh(r) {
    if (!r || !r.hz) { el('refVal').textContent = '—'; el('refSub').textContent = ''; return; }
    el('refVal').textContent = '≈ ' + r.hz + ' Hz';
    el('refSub').textContent = t('sys.approx') + ' ' + r.raw + ' Hz';
  }

  /* -------- WebGL stress -------- */
  const VS_SRC = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const FS_SRC =
    '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' +
    'uniform vec2 res; uniform float time;' +
    'void main(){ vec2 uv = (gl_FragCoord.xy * 2.0 - res) / min(res.x, res.y);' +
    'float a = 0.0; vec2 p = uv;' +
    'for (int i = 0; i < 20; i++) { p = abs(p) / dot(p, p) - 0.86; a += sin(length(p) * 3.0 - time * 1.4); p *= 1.27; }' +
    'vec3 col = 0.5 + 0.5 * cos(time * 0.35 + vec3(0.0, 2.1, 4.2) + a * 0.22);' +
    'gl_FragColor = vec4(col, 1.0); }';

  function compile(c, type, src) {
    const s = c.createShader(type);
    c.shaderSource(s, src);
    c.compileShader(s);
    if (!c.getShaderParameter(s, c.COMPILE_STATUS)) { c.deleteShader(s); return null; }
    return s;
  }

  const GPU_FS_SRC = FS_SRC.replace('i < 20', 'i < 64');

  function makeProgram(c, fsSrc) {
    const vs = compile(c, c.VERTEX_SHADER, VS_SRC);
    const fs = compile(c, c.FRAGMENT_SHADER, fsSrc || FS_SRC);
    if (!vs || !fs) return null;
    const prog = c.createProgram();
    c.attachShader(prog, vs);
    c.attachShader(prog, fs);
    c.linkProgram(prog);
    if (!c.getProgramParameter(prog, c.LINK_STATUS)) return null;
    return { prog: prog, resLoc: c.getUniformLocation(prog, 'res'), timeLoc: c.getUniformLocation(prog, 'time') };
  }

  function initGL() {
    if (glTried) return gl;
    glTried = true;
    const cv = el('fpsCanvas');
    try {
      gl = cv.getContext('webgl', { antialias: false, powerPreference: 'high-performance' }) || cv.getContext('experimental-webgl');
      if (!gl) return null;
      const built = makeProgram(gl);
      if (!built) { gl = null; return null; }
      glProg = built.prog;
      gl.useProgram(glProg);
      glBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, glBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(glProg, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      glLoc = { res: built.resLoc, time: built.timeLoc };
    } catch (e) { gl = null; }
    return gl;
  }

  function drawGL(tSec) {
    const cv = el('fpsCanvas');
    if (gl) {
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(glLoc.res, cv.width, cv.height);
      gl.uniform1f(glLoc.time, tSec);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      glRaf++;
      const c = cv.getContext('2d');
      if (c) {
        c.fillStyle = '#07080f';
        c.fillRect(0, 0, cv.width, cv.height);
        for (let i = 0; i < 60; i++) {
          const px = cv.width / 2 + Math.cos(glRaf * 0.02 + i) * (120 + i * 5);
          const py = cv.height / 2 + Math.sin(glRaf * 0.03 + i * 1.7) * (80 + i * 3);
          const g = c.createRadialGradient(px, py, 0, px, py, 90);
          g.addColorStop(0, 'hsla(' + ((glRaf * 2 + i * 12) % 360) + ',90%,60%,.8)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g;
          c.fillRect(px - 90, py - 90, 180, 180);
        }
      }
    }
  }

  function drawSpark(deltas) {
    const cv = el('fpsSpark');
    cv.classList.remove('hidden');
    const c = cv.getContext('2d');
    if (!c) return;
    const W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    if (deltas.length < 2) return;
    const fps = deltas.map(d => 1000 / Math.max(d, 0.5));
    const max = Math.max.apply(null, fps) * 1.08;
    const min = Math.min.apply(null, fps) * .9;
    const span = Math.max(max - min, 1);
    const xs = i => (i / (fps.length - 1)) * (W - 24) + 12;
    const ys = v => H - 10 - ((v - min) / span) * (H - 20);
    const grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(10,132,255,.35)');
    grad.addColorStop(1, 'rgba(10,132,255,0)');
    c.beginPath();
    fps.forEach((v, i) => { if (i === 0) c.moveTo(xs(i), ys(v)); else c.lineTo(xs(i), ys(v)); });
    c.lineTo(xs(fps.length - 1), H);
    c.lineTo(xs(0), H);
    c.closePath();
    c.fillStyle = grad;
    c.fill();
    c.beginPath();
    fps.forEach((v, i) => { if (i === 0) c.moveTo(xs(i), ys(v)); else c.lineTo(xs(i), ys(v)); });
    c.strokeStyle = '#0a84ff';
    c.lineWidth = 2.5;
    c.lineJoin = 'round';
    c.stroke();
  }

  function runFPS() {
    if (running) return;
    running = true;
    fpsAbort = false;
    const btn = el('fpsRun');
    btn.disabled = true;
    btn.textContent = t('bench.running');
    el('benchScreen').classList.add('running');
    el('fpsLive').textContent = '…';
    el('fpsSpark').classList.add('hidden');
    el('fpsAvg').textContent = '—';
    el('fpsMin').textContent = '—';
    el('fpsMax').textContent = '—';

    const WARMUP = 600;
    const DUR = 8000;
    const start = performance.now();
    let measureStart = 0;
    let firstTs = 0, lastTs = 0, prevTs = 0;
    const deltas = [];
    let frames = 0;
    let liveLast = 0;

    const loop = ts => {
      if (fpsAbort) {
        running = false;
        el('benchScreen').classList.remove('running');
        el('fpsLive').textContent = '—';
        btn.disabled = false;
        btn.textContent = t('bench.run');
        return;
      }
      const now = performance.now();
      drawGL((now - start) / 1000);
      if (!measureStart) {
        if (now - start >= WARMUP) measureStart = now;
      } else {
        if (!firstTs) firstTs = ts;
        if (prevTs) {
          const d = ts - prevTs;
          if (d > 0.3) deltas.push(d);
        }
        prevTs = ts;
        lastTs = ts;
        frames++;
        if (ts - liveLast > 350) {
          liveLast = ts;
          const elapsed = (lastTs - firstTs) / 1000;
          if (elapsed > 0.2) el('fpsLive').textContent = Math.round((frames - 1) / elapsed) + ' FPS';
        }
      }
      if (!measureStart || now - measureStart < DUR) {
        requestAnimationFrame(loop);
      } else {
        running = false;
        el('benchScreen').classList.remove('running');
        btn.disabled = false;
        btn.textContent = t('bench.run');
        finish(deltas, frames, firstTs, lastTs);
      }
    };
    requestAnimationFrame(loop);
  }

  function finish(deltas, frames, firstTs, lastTs) {
    if (!deltas.length || frames < 2) return;
    const span = (lastTs - firstTs) / 1000;
    const avg = (frames - 1) / span;
    const sorted = deltas.slice().sort((a, b) => a - b);
    const lowN = Math.max(1, Math.ceil(sorted.length * 0.01));
    const bestN = Math.max(1, Math.ceil(sorted.length * 0.05));
    let lowSum = 0, bestSum = 0;
    for (let i = 0; i < lowN; i++) lowSum += sorted[sorted.length - 1 - i];
    for (let i = 0; i < bestN; i++) bestSum += sorted[i];
    const minFps = 1000 * lowN / lowSum;
    const maxFps = 1000 * bestN / bestSum;
    el('fpsAvg').textContent = Math.round(avg) + '';
    el('fpsMin').textContent = Math.round(minFps) + '';
    el('fpsMax').textContent = Math.round(maxFps) + '';
    drawSpark(deltas);
    window.CpStore.set('bench', Object.assign({}, window.CpStore.get('bench') || {}, { fps: Math.round(avg), fpsMin: Math.round(minFps), fpsMax: Math.round(maxFps) }));
    renderPills();
    window.CpUI.toast(t('bench.done'));
  }

  /* -------- performance score -------- */
  function renderScore() {
    const s = scoreState;
    const tier = s ? Math.max(0, Math.min(3, typeof s.tier === 'number' ? s.tier : tierOf(s.score))) : 1;
    el('scoreTotal').textContent = s ? window.CpUI.fmt(s.score) : '—';
    el('scoreGrade').textContent = s ? t('score.tier' + tier) : '';
    el('scoreHero').style.setProperty('--tier', TIER_COLORS[tier]);
    const ticks = el('scoreTicks').children;
    for (let i = 0; i < ticks.length; i++) ticks[i].classList.toggle('on', !!s && i === tier);
    el('scoreCpu').textContent = s ? window.CpUI.fmt(s.cpu) : '—';
    el('scoreGpu').textContent = s && s.gpu ? window.CpUI.fmt(s.gpu) : '—';
    el('scoreCpuBar').style.width = s ? Math.min(100, s.cpu / 100) + '%' : '0%';
    el('scoreGpuBar').style.width = s ? Math.min(100, s.gpu / 100) + '%' : '0%';
  }

  function runCpuBench() {
    const step = n => {
      let x = 123456789, acc = 0;
      for (let i = 0; i < n; i++) {
        x = (Math.imul(x, 1664525) + 1013904223) | 0;
        acc = (acc + (x ^ (x >>> 15))) | 0;
      }
      return acc;
    };
    const w0 = performance.now();
    while (performance.now() - w0 < 500) step(50000);
    const measure = () => {
      let it = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 350) { step(50000); it += 50000; }
      return it / (performance.now() - t0) * 1000;
    };
    const samples = [measure(), measure(), measure()].sort((a, b) => a - b);
    return samples[1];
  }

  function runGpuBench() {
    return new Promise(resolve => {
      const cv = document.createElement('canvas');
      cv.width = 1920; cv.height = 1080;
      let c = null;
      try { c = cv.getContext('webgl', { antialias: false, powerPreference: 'high-performance' }) || cv.getContext('experimental-webgl'); } catch (e) {}
      if (!c) return resolve(0);
      let built = null;
      try { built = makeProgram(c, GPU_FS_SRC); } catch (e) {}
      if (!built) return resolve(0);
      c.useProgram(built.prog);
      const buf = c.createBuffer();
      c.bindBuffer(c.ARRAY_BUFFER, buf);
      c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), c.STATIC_DRAW);
      const loc = c.getAttribLocation(built.prog, 'p');
      c.enableVertexAttribArray(loc);
      c.vertexAttribPointer(loc, 2, c.FLOAT, false, 0, 0);
      c.viewport(0, 0, cv.width, cv.height);
      c.uniform2f(built.resLoc, cv.width, cv.height);
      const px = new Uint8Array(4);
      let tm = 0;
      const draw = () => {
        c.uniform1f(built.timeLoc, tm);
        tm += 0.016;
        c.drawArrays(c.TRIANGLES, 0, 3);
        c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px);
      };
      const w0 = performance.now();
      while (performance.now() - w0 < 220) draw();
      let frames = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 1300) { draw(); frames++; }
      const fps = frames * 1000 / (performance.now() - t0);
      try { const ext = c.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) {}
      resolve(fps);
    });
  }

  async function runScore() {
    if (scoring) return;
    scoring = true;
    const btn = el('scoreRun');
    btn.disabled = true;
    btn.textContent = t('score.running');
    await new Promise(r => setTimeout(r, 40));
    let cpu = 0, gpu = 0;
    try { cpu = Math.max(1, Math.min(10000, Math.round(runCpuBench() / 200000))); } catch (e) {}
    try { const fps = await runGpuBench(); gpu = fps > 0 ? Math.max(0, Math.min(10000, Math.round(10000 * fps / (fps + 480)))) : 0; } catch (e) {}
    const score = gpu ? Math.round((cpu + gpu) / 2) : cpu;
    const tier = tierOf(score);
    scoreState = { cpu: cpu, gpu: gpu, score: score, tier: tier };
    const prev = window.CpStore.get('bench') || {};
    window.CpStore.set('bench', Object.assign({}, prev, scoreState));
    pushScoreHistory(scoreState);
    scoring = false;
    btn.disabled = false;
    btn.textContent = t('score.run');
    renderScore();
    renderPills();
    window.CpUI.toast(t('score.done'));
  }

  async function measureRefresh() {
    const btn = el('refBtn');
    btn.disabled = true;
    el('refVal').textContent = '…';
    const r = await window.CpDevice.measureRefresh();
    renderRefresh(r);
    btn.disabled = false;
  }

  async function init() {
    renderPills();
    const saved = window.CpStore.get('bench');
    if (saved && saved.score) scoreState = { cpu: saved.cpu, gpu: saved.gpu, score: saved.score, tier: typeof saved.tier === 'number' ? saved.tier : tierOf(saved.score) };
    renderScore();
    renderScoreHistory();
    el('fpsRun').addEventListener('click', runFPS);
    el('refBtn').addEventListener('click', measureRefresh);
    el('scoreRun').addEventListener('click', runScore);
    window.addEventListener('pagehide', () => { if (running) fpsAbort = true; });
    document.addEventListener('visibilitychange', () => { if (running && document.hidden) fpsAbort = true; });
    window.addEventListener('cpuzz:lang', () => {
      renderGPU();
      renderRefresh(info && info.refresh);
      renderPills();
      renderScore();
      renderScoreHistory();
      if (!running) el('fpsRun').textContent = t('bench.run');
      if (!scoring) el('scoreRun').textContent = t('score.run');
    });
    window.addEventListener('cpuzz:results', renderPills);
    try {
      info = await window.CpDevice.detect();
      renderGPU();
      renderRefresh(info.refresh);
    } catch (e) { renderGPU(); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
