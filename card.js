// cpuzz · 天梯图渲染引擎（Canvas → PNG）
// 只保留「天梯图」一种分享图：把某个分类的排行榜画成一张可分享的竖图
// 设计约束：纯 Canvas 矢量绘制，不 drawImage 任何外部图片 —— file:// 下会把画布标记为跨源污染，
// toBlob 导出直接失败。水印也用 Canvas 图形重绘（与 assets/logo.svg 同构）。
(function (global) {
  'use strict';

  const W = 540, SCALE = 2;
  const SANS = '"PingFang SC","Microsoft YaHei","Hiragino Sans GB","Segoe UI",-apple-system,BlinkMacSystemFont,sans-serif';

  const THEMES = {
    light: {
      bg: '#f6f6f4', card: '#ffffff', line: '#e7e7e3', text: '#17181a',
      text2: '#5f6368', text3: '#9aa0a6', bar: '#ececea', chip: '#f2f2f0',
    },
    dark: {
      bg: '#15171a', card: '#1e2126', line: '#2e3238', text: '#f2f3f5',
      text2: '#a8adb5', text3: '#767c85', bar: '#2a2e34', chip: '#262a30',
    },
  };

  // ---------- 基础绘制 ----------
  function mkCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w * SCALE; c.height = h * SCALE;
    const x = c.getContext('2d');
    x.scale(SCALE, SCALE);
    return { c, x };
  }

  function rrPath(x, px, py, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    x.beginPath();
    x.moveTo(px + rad, py);
    x.arcTo(px + w, py, px + w, py + h, rad);
    x.arcTo(px + w, py + h, px, py + h, rad);
    x.arcTo(px, py + h, px, py, rad);
    x.arcTo(px, py, px + w, py, rad);
    x.closePath();
  }

  function fillRR(x, px, py, w, h, r, color) {
    rrPath(x, px, py, w, h, r); x.fillStyle = color; x.fill();
  }

  function setFont(x, size, weight) {
    x.font = `${weight || 400} ${size}px ${SANS}`;
  }

  // 文本（可选截断 / 居中 / 基线）
  function txt(x, str, px, py, o) {
    o = o || {};
    if (o.size) setFont(x, o.size, o.weight);
    x.fillStyle = o.color || '#17181a';
    x.textAlign = o.align || 'left';
    x.textBaseline = o.baseline || 'alphabetic';
    let s = String(str == null ? '' : str);
    if (o.maxW) s = fitText(x, s, o.maxW);
    x.fillText(s, px, py);
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    return s;
  }

  function fitText(x, str, maxW) {
    if (x.measureText(str).width <= maxW) return str;
    let s = str;
    while (s.length > 1 && x.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  // 水印 logo：与 assets/logo.svg 同构（芯片 + 缺口 + c 字标），纯矢量重绘
  function drawLogo(x, px, py, size) {
    const s = size / 64;
    const pin = 'rgba(154,160,166,.85)';
    x.strokeStyle = pin; x.lineWidth = 3 * s; x.lineCap = 'round';
    const p = [[3, 18, 13, 18], [3, 32, 13, 32], [3, 46, 13, 46], [51, 18, 61, 18], [51, 32, 61, 32], [51, 46, 61, 46],
      [18, 3, 18, 13], [32, 3, 32, 13], [46, 3, 46, 13], [18, 51, 18, 61], [32, 51, 32, 61], [46, 51, 46, 61]];
    for (const [a, b, cc, d] of p) { x.beginPath(); x.moveTo(px + a * s, py + b * s); x.lineTo(px + cc * s, py + d * s); x.stroke(); }
    const g = x.createLinearGradient(px + 13 * s, py + 13 * s, px + 51 * s, py + 51 * s);
    g.addColorStop(0, '#3b82f6'); g.addColorStop(1, '#1d4ed8');
    rrPath(x, px + 13 * s, py + 13 * s, 38 * s, 38 * s, 10 * s); x.fillStyle = g; x.fill();
    x.save();
    x.globalAlpha = .18; x.fillStyle = '#ffffff';
    x.beginPath(); x.moveTo(px + 21 * s, py + 21 * s); x.lineTo(px + 35 * s, py + 21 * s);
    x.arcTo(px + 41 * s, py + 21 * s, px + 41 * s, py + 27 * s, 3 * s);
    x.lineTo(px + 43 * s, py + 27 * s); x.lineTo(px + 43 * s, py + 43 * s); x.lineTo(px + 21 * s, py + 43 * s);
    x.closePath(); x.fill(); x.restore();
    x.save(); setFont(x, 20 * s, 800); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ffffff'; x.fillText('c', px + 32 * s, py + 33 * s); x.restore();
  }

  function brandDot(x, px, py, r, color) {
    x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fillStyle = color; x.fill();
  }

  function fmt(n) {
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
  }

  // ---------- 页头 / 页脚 ----------
  // 颜色加深/变浅（hex）
  function shift(hex, amt) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
    if (!m) return hex;
    const c = [1, 2, 3].map(i => {
      const v = parseInt(m[i], 16) + amt;
      return Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
    });
    return '#' + c.join('');
  }

  // ---------- 卡片四：天梯图 ----------
  // 把「整个排行榜」画成一张可分享的图：排名 + 型号 + 强度条 + 分值
  // items: [{ rank, name, brand, color, score, unit, tier, tierIdx }]
  // opt: { theme, accent, title, subtitle, date, footerNote, footerLine, mode: 'abs'|'rel', tierBreak: bool }
  //   mode 'abs' = 条长按 score/topScore（绝对比例，诚实但榜尾会被压扁）
  //   mode 'rel' = 条长按榜内归一（max..min 之间铺满，可读性好）
  function ladderCard(items, opt) {
    opt = opt || {};
    const T = Object.assign({}, THEMES[opt.theme || 'light'], {
      accent: opt.accent || '#2563eb', date: opt.date, footerNote: opt.footerNote,
    });
    const list = items.filter(Boolean);
    const maxScore = Math.max(1, ...list.map(p => p.score || 0));
    const minScore = list.length ? Math.min(...list.map(p => p.score || 0)) : 0;
    const span = maxScore - minScore;

    // 天梯图需要按行数算画布高度 —— 10 行和 40 行不该是同一个尺寸
    const ROW_H = 32, HEAD_H = 138, FOOT_H = 74;
    const breaks = opt.tierBreak ? list.filter((p, i) => !p.out && i > 0 && p.tierIdx != null && p.tierIdx !== list[i - 1].tierIdx).length : 0;
    const H = HEAD_H + list.length * ROW_H + breaks * 18 + FOOT_H;
    const { c, x } = mkCanvas(W, H);
    x.fillStyle = T.bg; x.fillRect(0, 0, W, H);

    // 顶部品牌条
    const g = x.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, T.accent); g.addColorStop(1, shift(T.accent, -28));
    x.fillStyle = g; x.fillRect(0, 0, W, 5);

    drawLogo(x, 26, 22, 28);
    txt(x, 'CPUzz', 62, 35, { size: 15, weight: 800, color: T.text });
    if (T.date) txt(x, T.date, W - 26, 35, { size: 11, color: T.text3, align: 'right' });

    // 大标题
    txt(x, opt.title || '天梯榜', 26, 76, { size: 25, weight: 800, color: T.text, maxW: W - 52 });
    if (opt.subtitle) txt(x, opt.subtitle, 26, 97, { size: 11.5, color: T.text2, maxW: W - 52 });

    // 图例：说明条长口径，避免误读
    const legend = opt.mode === 'rel' ? '条长按榜内相对差距绘制' : '条长按相对榜首比例绘制';
    txt(x, legend, W - 26, 97, { size: 10, color: T.text3, align: 'right', maxW: 210 });

    // 列宽自适应：分值单位长短不一（"分" / "GB/s" / "TFLOPS"），列头文字（"相对榜首" / "规格综合"）
    // 也比单元格文字宽 —— 固定列距会让百分比与分值挤成一团，必须按最宽的表头反推列位
    setFont(x, 12.5, 700);
    let scoreW = 0;
    for (const p of list) scoreW = Math.max(scoreW, x.measureText(fmt(p.score) + (p.unit || '')).width);
    setFont(x, 11.5, 400);
    let pctW = 0;
    for (const p of list) pctW = Math.max(pctW, x.measureText(Math.round((p.score || 0) / maxScore * 100) + '%').width);
    setFont(x, 10, 600);
    const scoreLabelW = x.measureText(opt.scoreLabel || '分值').width;

    const NAME_X = 58, SCORE_X = W - 26, GAP = 12;
    // 分值列宽取「数值」与「列头」的较大者，保证列头与数值右对齐后不互相压字
    const scoreColW = Math.max(scoreW, scoreLabelW);
    // 百分比列右边界：给右侧分值列让出 GAP
    const PCT_X = SCORE_X - scoreColW - GAP;
    const pctLeft = PCT_X - pctW;
    // 横条：从右侧反推起点 —— 左边给型号名留足空间，右边不越过百分比列
    const BAR_MIN_X = NAME_X + 96;   // 型号列最小宽度
    let BAR_X = pctLeft - 14 - 104;
    let BAR_W = 104;
    if (BAR_X < BAR_MIN_X) { BAR_X = BAR_MIN_X; BAR_W = Math.max(36, pctLeft - 14 - BAR_X); }

    // 表头
    txt(x, '型号', NAME_X, 122, { size: 10, weight: 600, color: T.text3 });
    txt(x, '相对榜首', PCT_X, 122, { size: 10, weight: 600, color: T.text3, align: 'right' });
    txt(x, opt.scoreLabel || '分值', SCORE_X, 122, { size: 10, weight: 600, color: T.text3, align: 'right' });
    x.strokeStyle = T.line; x.lineWidth = 1;
    x.beginPath(); x.moveTo(26, 130); x.lineTo(W - 26, 130); x.stroke();

    let y = HEAD_H - 8;
    let lastTier = null;

    list.forEach((p, i) => {
      // 段位分隔线 —— 榜外追加的关注型号不参与段位分组（它不属于这个名次区间）
      const isOut = !!p.out;
      if (opt.tierBreak && !isOut && p.tierIdx != null && p.tierIdx !== lastTier && i > 0) {
        lastTier = p.tierIdx;
        x.strokeStyle = T.line; x.lineWidth = 1;
        x.beginPath(); x.moveTo(26, y + 8); x.lineTo(W - 26, y + 8); x.stroke();
        if (p.tier) txt(x, p.tier, 26, y + 2, { size: 10, weight: 700, color: T.text3 });
        y += 18;
      }
      if (!isOut) lastTier = p.tierIdx != null ? p.tierIdx : lastTier;

      const cy = y + ROW_H / 2;
      const color = p.color || T.accent;
      const isMark = !!p.marked;

      // 关注型号：整行加浅色底 + 左侧高亮条，一眼能挑出来
      if (isMark) {
        // 榜外追加的型号用虚线分隔，明确它不属于上面的名次区间
        if (p.out) {
          x.save();
          x.setLineDash([3, 3]);
          x.strokeStyle = T.line; x.lineWidth = 1;
          x.beginPath(); x.moveTo(26, cy - 15); x.lineTo(W - 26, cy - 15); x.stroke();
          x.restore();
          txt(x, '榜外', 26, cy - 19, { size: 9.5, weight: 700, color: T.text3 });
        }
        fillRR(x, 20, cy - 14, W - 40, 28, 7, T.chip);
        fillRR(x, 20, cy - 14, 3, 28, 1.5, T.accent);
      }

      // 排名（前三名金银铜）
      const medal = i === 0 ? '#d4a017' : i === 1 ? '#9aa0a6' : i === 2 ? '#b07d4a' : T.text3;
      txt(x, String(p.rank != null ? p.rank : i + 1), 46, cy + 4, {
        size: 12.5, weight: 700, color: isMark ? T.accent : medal, align: 'right',
      });

      // 型号 + 品牌色点
      // 型号名自适应字号：13px → 11.5px → 10.5px，尽量不截断（"ROG CROSSHAIR X870E HERO" 要 197px，"MAG B850 TOMAHAWK MAX WIFI" 更长）
      brandDot(x, NAME_X + 3, cy - 3, 3.5, color);
      // 关注徽章占用型号列尾部的空间 —— 先量出徽章宽度，型号名才知道该让出多少，
      // 否则长型号名会把徽章顶到横条上
      const markLabel = p.out ? `第 ${p.rank} 名 · 榜外` : '关注';
      let markW = 0;
      if (isMark) {
        setFont(x, 9.5, 700);
        markW = x.measureText(markLabel).width + 12;
      }
      const nameMaxW = BAR_X - NAME_X - 20 - (isMark ? markW + 10 : 0);
      let nameSize = 13;
      setFont(x, 13, 600);
      if (x.measureText(p.name).width > nameMaxW) {
        nameSize = 11.5;
        setFont(x, 11.5, 600);
        if (x.measureText(p.name).width > nameMaxW) {
          nameSize = 10.5;
          setFont(x, 10.5, 600);
        }
      }
      const nm = txt(x, p.name, NAME_X + 12, cy + 4, { size: nameSize, weight: 600, color: T.text, maxW: nameMaxW });

      // 关注标记
      if (isMark) {
        const bx = NAME_X + 12 + x.measureText(nm).width + 8;
        fillRR(x, bx, cy - 8, markW, 16, 8, T.accent);
        txt(x, markLabel, bx + 6, cy + 3, { size: 9.5, weight: 700, color: '#fff' });
      }

      // 强度条
      const ratio = opt.mode === 'rel'
        ? (span > 0 ? (p.score - minScore) / span : 1)
        : (p.score || 0) / maxScore;
      fillRR(x, BAR_X, cy - 4, BAR_W, 8, 4, T.bar);
      const w = Math.max(6, BAR_W * Math.max(0, Math.min(1, ratio)));
      fillRR(x, BAR_X, cy - 4, w, 8, 4, color);

      // 相对榜首百分比 —— 无论条长用哪种口径，这一列始终是同一套诚实数值
      const pct = Math.round((p.score || 0) / maxScore * 100);
      txt(x, pct + '%', PCT_X, cy + 4, { size: 11.5, color: T.text3, align: 'right' });

      // 分值
      txt(x, fmt(p.score) + (p.unit || ''), SCORE_X, cy + 4, {
        size: 12.5, weight: 700, color: T.text, align: 'right',
      });

      y += ROW_H;
    });

    // 页脚
    const fy = H - FOOT_H + 8;
    x.strokeStyle = T.line; x.lineWidth = 1;
    x.beginPath(); x.moveTo(26, fy); x.lineTo(W - 26, fy); x.stroke();
    drawLogo(x, 26, fy + 16, 20);
    txt(x, 'CPUzz', 54, fy + 31, { size: 12, weight: 700, color: T.text });
    const lw = x.measureText('CPUzz').width;
    txt(x, T.footerNote || '', 54 + lw + 8, fy + 31, { size: 10.5, color: T.text3, maxW: 230 });
    if (opt.footerLine) txt(x, opt.footerLine, W - 26, fy + 31, { size: 10.5, color: T.text3, align: 'right', maxW: 190 });

    return c;
  }

  // ---------- 导出 ----------
  function toBlob(canvas) {
    return new Promise((res, rej) => {
      canvas.toBlob(b => (b ? res(b) : rej(new Error('导出失败'))), 'image/png');
    });
  }

  function download(canvas, filename) {
    canvas.toBlob(b => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const a = document.createElement('a');
      a.href = url; a.download = filename || 'CPUzz.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  }

  async function copyToClipboard(canvas) {
    const blob = await toBlob(canvas);
    if (!navigator.clipboard || !window.ClipboardItem) throw new Error('当前浏览器不支持复制图片');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }

  async function share(canvas, title, filename) {
    const blob = await toBlob(canvas);
    const file = new File([blob], filename || 'CPUzz.png', { type: 'image/png' });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) throw new Error('当前浏览器不支持系统分享');
    await navigator.share({ files: [file], title: title || 'CPUzz 硬件数据' });
  }

  global.CpuzzCard = {
    ladderCard,
    toBlob, download, copyToClipboard, share,
    THEMES,
    SIZE: { W, WIDTH: W },
  };
})(window);
