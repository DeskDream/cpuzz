(function () {
  const W = 1080, H = 1440;

  function rr(ctx, x, y, w, h, r) {
    const rad = Array.isArray(r) ? r : [r, r, r, r];
    const [tl, tr, br, bl] = rad;
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.quadraticCurveTo(x, y, x + tl, y);
    ctx.closePath();
  }

  function fitText(ctx, text, x, y, maxWidth, align) {
    let s = String(text || '');
    if (ctx.measureText(s).width <= maxWidth) { ctx.fillText(s, x, y); return; }
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
    ctx.fillText(s + '…', x, y);
  }

  const TESTS = [
    { key: 'screen', nameKey: 'test.screen.name', color: '#af52de' },
    { key: 'keyboard', nameKey: 'test.keyboard.name', color: '#0a84ff' },
    { key: 'mouse', nameKey: 'test.mouse.name', color: '#30b0c7' },
    { key: 'touch', nameKey: 'test.touch.name', color: '#ff375f' },
    { key: 'gamepad', nameKey: 'test.gamepad.name', color: '#32ade6' },
    { key: 'audio', nameKey: 'test.audio.name', color: '#ff9500' },
    { key: 'camera', nameKey: 'test.camera.name', color: '#34c759' },
    { key: 'bench', nameKey: 'test.bench.name', color: '#5856d6' }
  ];

  function cjk() {
    const l = window.CpI18n.lang;
    return l === 'zh' || l === 'zh-TW' || l === 'ja' || l === 'ko';
  }

  function summary(key, r) {
    const t = window.t;
    if (!r) return null;
    const done = t('sum.done');
    const fmt = n => window.CpUI.fmt(n);
    if (key === 'screen') {
      if (r.modes == null) return done;
      let s = t('sum.views', { n: r.modes });
      if (r.issue === true) s += ' · ' + t('screen.result.bad');
      else if (r.issue === false) s += ' · ' + t('screen.result.ok');
      return s;
    }
    if (key === 'keyboard') {
      const parts = [];
      if (r.unique != null) parts.push(t('sum.keys', { n: r.unique }));
      if (r.maxSim) parts.push(t('sum.sim', { n: r.maxSim }));
      if (r.nkro) parts.push('NKRO');
      return parts.join(' · ') || done;
    }
    if (key === 'mouse') {
      const parts = [];
      if (r.left != null) {
        parts.push(
          t('sum.mLeft', { n: r.left }),
          t('sum.mRight', { n: r.right || 0 }),
          t('sum.mMiddle', { n: r.middle || 0 }),
          t('sum.mSide', { n: r.side || 0 })
        );
      } else {
        const clicks = (r.left || 0) + (r.right || 0) + (r.middle || 0) + (r.side || 0);
        parts.push(t('sum.clicks', { n: clicks }));
      }
      if (r.double != null) parts.push(t('sum.dbl', { n: r.double }));
      if (r.scrollV != null || r.scrollH != null) parts.push(t('sum.scroll', { n: (r.scrollV || 0) + (r.scrollH || 0) }));
      if (r.polling) parts.push(r.polling + ' Hz');
      if (r.drag) parts.push(t('sum.dragOk'));
      return parts.join(' · ');
    }
    if (key === 'touch') {
      let s = t('sum.touchMax', { n: r.max || 0 });
      if (r.gaps) s += ' · ' + t(r.gaps === 1 ? 'sum.gap' : 'sum.gaps', { n: r.gaps });
      return s;
    }
    if (key === 'gamepad') {
      const parts = [];
      if (r.unique != null) parts.push(t('sum.keys', { n: r.unique }));
      if (r.maxSim) parts.push(t('sum.sim', { n: r.maxSim }));
      if (r.axes) parts.push(t('sum.axes', { n: r.axes }));
      if (r.drift != null) {
        const d = Number(r.drift).toFixed(2);
        parts.push(t(r.drift > 0.12 ? 'sum.drift' : 'sum.center', { v: d }));
      }
      return parts.join(' · ') || t('sum.connected');
    }
    if (key === 'audio') {
      const parts = [];
      if (r.speaker) parts.push(t('sum.speaker'));
      if (r.mic) parts.push(t('sum.mic'));
      return parts.join(' + ') || done;
    }
    if (key === 'camera') return r.w ? (r.w + '×' + r.h) : done;
    if (key === 'bench') {
      const parts = [];
      if (r.fps) {
        let fps = r.fps + ' FPS';
        if (r.fpsMin != null && r.fpsMax != null) fps += ' (' + r.fpsMin + '–' + r.fpsMax + ')';
        parts.push(fps);
      }
      if (r.cpu) parts.push('CPU ' + fmt(r.cpu));
      if (r.gpu) parts.push('GPU ' + fmt(r.gpu));
      if (!parts.length && r.score) parts.push(t('sum.pts', { n: fmt(r.score) }));
      return parts.join(' · ') || done;
    }
    return done;
  }

  function draw(info, results) {
    const t = window.t;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const FONT = '"Stack Sans Text", "Stack Sans Headline", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    const MONO = '"Sometype Mono", ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
    const setFont = (size, weight) => { ctx.font = weight + ' ' + size + 'px ' + FONT; };
    const setMono = (size, weight) => { ctx.font = weight + ' ' + size + 'px ' + MONO; };

    ctx.fillStyle = '#0b0b0b';
    ctx.fillRect(0, 0, W, H);

    const P = 72;

    // brand mark
    ctx.fillStyle = '#005cff';
    rr(ctx, P, P, 64, 64, 16); ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(P + 32, P + 32, 14, 42 * Math.PI / 180, 318 * Math.PI / 180);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(P + 47, P + 32, 4.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff';
    setMono(32, 600);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('cpuzz.com', P + 82, P + 33);

    // date
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const dateStr = now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate());
    setMono(18, 500);
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.textAlign = 'right';
    ctx.fillText(t('report.cardDate') + '  ' + dateStr, W - P, P + 33);

    // title
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    setFont(cjk() ? 56 : 46, 700);
    fitText(ctx, t('report.cardTitle'), P, 250, W - P * 2);

    // device line
    const bs = results && results.bench;
    const hasScore = !!(bs && bs.score);
    const headW = W - P * 2 - (hasScore ? 310 : 0);
    setFont(38, 650);
    ctx.fillStyle = '#fff';
    fitText(ctx, (info && info.os ? info.os : 'Device') + (info && info.browser ? ' · ' + info.browser : ''), P, 318, headW);
    setFont(21, 500);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    fitText(ctx, (info && info.gpu) || t('sys.unknown'), P, 358, headW);

    if (hasScore) {
      const tier = Math.max(0, Math.min(3, typeof bs.tier === 'number' ? bs.tier : 0));
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      setMono(16, 500);
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.fillText(t('score.total'), W - P, 290);
      ctx.fillStyle = '#fff';
      setMono(46, 600);
      ctx.fillText(bs.score.toLocaleString(window.CpI18n.locale), W - P, 344);
      setFont(18, 600);
      ctx.fillStyle = ['#9aa0b0', '#3b9eff', '#a06bff', '#ff8a4c'][tier];
      ctx.fillText(t('score.tier' + tier), W - P, 376);
      ctx.textAlign = 'left';
    }

    // info tiles
    const s = (info && info.screen) || {};
    const battery = info && info.battery;
    const rf = info && info.refresh;
    const tiles = [
      [t('sys.cores'), info && info.cores ? String(info.cores) : '—', ''],
      [t('sys.memory'), info && info.memoryGB ? '≥ ' + info.memoryGB + ' GB' : '—', ''],
      [t('sys.display'), s.physicalW ? s.physicalW + '×' + s.physicalH : '—', s.physicalW ? '@' + s.dpr + 'x · ' + s.w + '×' + s.h : ''],
      [t('sys.refresh'), rf && rf.hz ? '≈ ' + rf.hz + ' Hz' : '—', rf && rf.raw ? t('sys.measured') + ' ' + rf.raw + ' Hz' : ''],
      [t('sys.touch'), info && info.touchPoints != null ? String(info.touchPoints) : '0', ''],
      [t('sys.battery'), battery ? battery.level + '%' : '—', battery ? (battery.charging ? t('sys.charging') : '') : (info ? t('sys.unknown') : '')],
      [t('sys.audio'), info && info.audioRate ? (info.audioRate / 1000).toFixed(1) + ' kHz' : '—', info && !info.audioRate ? t('sys.unknown') : ''],
      [t('sys.webgl'), info ? (info.webgl2 ? 'WebGL 2' : 'WebGL 1') : '—', info && info.vendor ? info.vendor : '']
    ];
    const cols = 4, gap = 12, th = 108, top = 402;
    const tw = (W - P * 2 - gap * (cols - 1)) / cols;
    tiles.forEach((it, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = P + col * (tw + gap);
      const y = top + row * (th + gap);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      rr(ctx, x, y, tw, th, 12); ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      setMono(14, 500);
      ctx.fillStyle = 'rgba(255,255,255,.42)';
      fitText(ctx, String(it[0]).toUpperCase(), x + 18, y + 34, tw - 36);
      setMono(27, 600);
      ctx.fillStyle = '#fff';
      fitText(ctx, it[1], x + 18, y + 72, tw - 36);
      if (it[2]) {
        setMono(13, 500);
        ctx.fillStyle = 'rgba(255,255,255,.4)';
        fitText(ctx, it[2], x + 18, y + 95, tw - 36);
      }
    });

    // tests section
    const naOf = key => !(results && results[key]) && !!(window.CpCap && window.CpCap.na(key));
    const done = TESTS.filter(x => results && results[x.key]);
    const total = TESTS.filter(x => !naOf(x.key)).length;
    const pending = TESTS.filter(x => !(results && results[x.key]) && !naOf(x.key));
    const startY = top + 2 * th + gap + 52;
    setFont(21, 650);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.textAlign = 'left';
    const heading = t('report.cardTests');
    ctx.fillText(heading, P, startY);
    const doneLabel = done.length + ' / ' + total + '  ' + t('common.done');
    setMono(17, 500);
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.textAlign = 'right';
    ctx.fillText(doneLabel, W - P, startY);

    // progress bar
    const barY = startY + 22, barH = 6, barW = W - P * 2;
    ctx.fillStyle = 'rgba(255,255,255,.09)';
    rr(ctx, P, barY, barW, barH, 3); ctx.fill();
    if (done.length) {
      ctx.fillStyle = '#005cff';
      rr(ctx, P, barY, Math.max(barH, barW * done.length / total), barH, 3); ctx.fill();
    }

    // test rows
    const rowTop = barY + 34, rowH = 62, rowGap = 8;
    TESTS.forEach((item, i) => {
      const y = rowTop + i * (rowH + rowGap);
      const r = results && results[item.key];
      const sm = summary(item.key, r);
      const ok = !!sm;
      const na = !ok && naOf(item.key);
      ctx.fillStyle = ok ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.025)';
      rr(ctx, P, y, W - P * 2, rowH, 10); ctx.fill();

      const cx = P + 36, cy = y + rowH / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      if (ok) {
        ctx.fillStyle = item.color;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,.22)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      setFont(24, 600);
      ctx.fillStyle = ok ? '#fff' : 'rgba(255,255,255,.42)';
      const name = t(item.nameKey);
      ctx.fillText(name, P + 64, cy + 1);
      const nameW = ctx.measureText(name).width;

      ctx.textAlign = 'right';
      const rowText = ok ? sm : t(na ? 'common.na' : 'common.todo');
      const avail = W - P * 2 - 64 - nameW - 36;
      let size = 18;
      setMono(size, 500);
      while (size > 12 && ctx.measureText(rowText).width > avail) { size -= 1; setMono(size, 500); }
      ctx.fillStyle = ok ? 'rgba(255,255,255,.62)' : (na ? 'rgba(255,255,255,.36)' : 'rgba(255,255,255,.28)');
      fitText(ctx, rowText, W - P - 20, cy + 1, avail);
    });

    // pending note
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,.32)';
    setMono(15, 500);
    if (pending.length) {
      ctx.fillText(pending.length + ' ' + t('report.cardPending'), P, H - 78);
    }
    ctx.textAlign = 'right';
    ctx.fillText(t('report.cardFooter'), W - P, H - 78);

    return canvas;
  }

  function text(info, results) {
    const t = window.t;
    const r = results || {};
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const dateStr = now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate());
    const lines = [];
    lines.push('cpuzz.com · ' + t('report.textReport'));
    lines.push(dateStr);
    const dev = [];
    if (info && info.os) dev.push(info.os);
    if (info && info.browser) dev.push(info.browser);
    if (dev.length) lines.push(dev.join(' · '));
    if (info && info.gpu) lines.push(info.gpu);
    lines.push('');
    const bs = r.bench;
    if (bs && bs.score) {
      const tier = Math.max(0, Math.min(3, typeof bs.tier === 'number' ? bs.tier : 0));
      const parts = [t('sum.pts', { n: window.CpUI.fmt(bs.score) }), t('score.tier' + tier)];
      if (bs.cpu && bs.gpu) parts.push('CPU ' + window.CpUI.fmt(bs.cpu) + ' / GPU ' + window.CpUI.fmt(bs.gpu));
      lines.push(t('score.total') + ' · ' + parts.join(' · '));
    }
    const pending = [];
    TESTS.forEach(item => {
      const name = t(item.nameKey);
      const sm = summary(item.key, r[item.key]);
      if (sm) lines.push(name + ' · ' + sm);
      else if (!(window.CpCap && window.CpCap.na(item.key))) pending.push(name);
    });
    if (pending.length) lines.push(t('report.notTested') + pending.join(t('report.sep')));
    lines.push('');
    lines.push('cpuzz.com');
    return lines.join('\n');
  }

  window.CpReport = { draw, summary, text };
})();
