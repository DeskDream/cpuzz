(function (g) {
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  // Byte mode, ECC level M, versions 1-6 (up to 106 bytes).
  const ECC_M = {
    1: [10, [[1, 16]]],
    2: [16, [[1, 28]]],
    3: [26, [[1, 44]]],
    4: [18, [[2, 32]]],
    5: [24, [[2, 43]]],
    6: [16, [[4, 27]]]
  };
  const REMAINDER = { 1: 0, 2: 7, 3: 7, 4: 7, 5: 7, 6: 7 };

  const MASK = [
    (r, c) => (r + c) % 2 === 0,
    (r, c) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  function utf8(str) {
    const out = [];
    const s = unescape(encodeURIComponent(str));
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function genPoly(n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const next = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= mul(g[j], EXP[i]);
      }
      g = next;
    }
    return g;
  }

  function rsEncode(data, n) {
    const g = genPoly(n);
    const res = data.concat(new Array(n).fill(0));
    for (let i = 0; i < data.length; i++) {
      const f = res[i];
      if (f) for (let j = 0; j < g.length; j++) res[i + j] ^= mul(f, g[j]);
    }
    return res.slice(data.length);
  }

  function formatBits(mask) {
    const data = mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function penalty(mat, size) {
    let p = 0;
    for (let i = 0; i < size; i++) {
      let runR = 1, runC = 1;
      for (let j = 1; j < size; j++) {
        if (mat[i][j] === mat[i][j - 1]) { runR++; if (runR === 5) p += 3; else if (runR > 5) p += 1; } else runR = 1;
        if (mat[j][i] === mat[j - 1][i]) { runC++; if (runC === 5) p += 3; else if (runC > 5) p += 1; } else runC = 1;
      }
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) p += 3;
      }
    }
    const A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c <= size - 11; c++) {
        let a = true, b = true;
        for (let k = 0; k < 11; k++) {
          if (mat[r][c + k] !== A[k]) a = false;
          if (mat[r][c + k] !== B[k]) b = false;
        }
        if (a) p += 40;
        if (b) p += 40;
      }
    }
    for (let c = 0; c < size; c++) {
      for (let r = 0; r <= size - 11; r++) {
        let a = true, b = true;
        for (let k = 0; k < 11; k++) {
          if (mat[r + k][c] !== A[k]) a = false;
          if (mat[r + k][c] !== B[k]) b = false;
        }
        if (a) p += 40;
        if (b) p += 40;
      }
    }
    let dark = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += mat[r][c];
    p += Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5) * 10;
    return p;
  }

  function encode(text) {
    const bytes = utf8(String(text));
    let ver = 0;
    for (let v = 1; v <= 6; v++) {
      const cap = ECC_M[v][1].reduce((s, b) => s + b[0] * b[1], 0);
      if (4 + 8 + bytes.length * 8 <= cap * 8) { ver = v; break; }
    }
    if (!ver) throw new Error('QR data too long');

    const totalData = ECC_M[ver][1].reduce((s, b) => s + b[0] * b[1], 0);
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(4, 4);
    push(bytes.length, 8);
    for (const b of bytes) push(b, 8);
    const capBits = totalData * 8;
    for (let i = 0; i < 4 && bits.length < capBits; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const dataCW = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCW.push(b);
    }
    const pads = [0xec, 0x11];
    for (let i = 0; dataCW.length < totalData; i++) dataCW.push(pads[i % 2]);

    const ecLen = ECC_M[ver][0];
    const blocks = [], ecBlocks = [];
    let off = 0;
    for (const [count, len] of ECC_M[ver][1]) {
      for (let k = 0; k < count; k++) {
        const d = dataCW.slice(off, off + len);
        off += len;
        blocks.push(d);
        ecBlocks.push(rsEncode(d, ecLen));
      }
    }
    const final = [];
    const maxLen = Math.max(...blocks.map(b => b.length));
    for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.length) final.push(b[i]);
    for (let i = 0; i < ecLen; i++) for (const b of ecBlocks) final.push(b[i]);
    const stream = [];
    for (const cw of final) for (let i = 7; i >= 0; i--) stream.push((cw >>> i) & 1);
    for (let i = 0; i < REMAINDER[ver]; i++) stream.push(0);

    const size = 17 + 4 * ver;
    const base = Array.from({ length: size }, () => new Array(size).fill(0));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setFn = (r, c, v) => {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      base[r][c] = v ? 1 : 0;
      fn[r][c] = true;
    };

    const finder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFn(r, c, dark);
        }
      }
    };
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFn(6, i, i % 2 === 0);
      setFn(i, 6, i % 2 === 0);
    }

    if (ver >= 2) {
      const a = size - 7;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFn(a + dr, a + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }

    for (let i = 0; i <= 5; i++) setFn(i, 8, false);
    setFn(7, 8, false);
    setFn(8, 8, false);
    setFn(8, 7, false);
    for (let i = 9; i < 15; i++) setFn(8, 14 - i, false);
    for (let i = 0; i < 8; i++) setFn(8, size - 1 - i, false);
    for (let i = 8; i < 15; i++) setFn(size - 15 + i, 8, false);
    setFn(size - 8, 8, true);

    let bi = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          const upward = ((right + 1) & 2) === 0;
          const r = upward ? size - 1 - vert : vert;
          if (!fn[r][c]) {
            base[r][c] = bi < stream.length ? stream[bi] : 0;
            bi++;
          }
        }
      }
    }

    let best = null, bestPen = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const mat = base.map((row, r) => row.map((v, c) => (fn[r][c] ? v : v ^ (MASK[mask](r, c) ? 1 : 0))));
      const bitsF = formatBits(mask);
      const bit = i => (bitsF >>> i) & 1;
      for (let i = 0; i <= 5; i++) mat[i][8] = bit(i);
      mat[7][8] = bit(6);
      mat[8][8] = bit(7);
      mat[8][7] = bit(8);
      for (let i = 9; i < 15; i++) mat[8][14 - i] = bit(i);
      for (let i = 0; i < 8; i++) mat[8][size - 1 - i] = bit(i);
      for (let i = 8; i < 15; i++) mat[size - 15 + i][8] = bit(i);
      mat[size - 8][8] = 1;
      const pen = penalty(mat, size);
      if (pen < bestPen) { bestPen = pen; best = mat; }
    }
    return { size, modules: best };
  }

  function draw(canvas, text, opts) {
    opts = opts || {};
    const qr = encode(text);
    const quiet = opts.quiet == null ? 4 : opts.quiet;
    const n = qr.size + quiet * 2;
    const scale = opts.scale || 10;
    canvas.width = n * scale;
    canvas.height = n * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = opts.light || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = opts.dark || '#0b0b0b';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
    return qr;
  }

  g.CpQR = { encode, draw };
})(typeof window !== 'undefined' ? window : globalThis);
