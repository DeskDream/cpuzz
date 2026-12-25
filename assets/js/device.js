(function () {
  function parseOS(ua) {
    if (/CrOS/.test(ua)) return 'ChromeOS';
    if (/Android/i.test(ua)) {
      const m = ua.match(/Android\s([\d.]+)/i);
      return m ? 'Android ' + m[1].split('.')[0] : 'Android';
    }
    if (/iPhone|iPad|iPod/.test(ua)) {
      const m = ua.match(/OS (\d+)[_.]/);
      return m ? 'iOS ' + m[1] : 'iOS';
    }
    if (/Mac OS X|Macintosh/.test(ua)) return 'macOS';
    if (/Windows NT 10\.0/.test(ua)) return 'Windows 10/11';
    if (/Windows/.test(ua)) return 'Windows';
    if (/Linux/.test(ua)) return 'Linux';
    return 'Unknown';
  }

  function parseBrowser(ua) {
    let m;
    if ((m = ua.match(/Edg\/([\d.]+)/))) return 'Edge ' + m[1].split('.')[0];
    if ((m = ua.match(/OPR\/([\d.]+)/))) return 'Opera ' + m[1].split('.')[0];
    if ((m = ua.match(/Firefox\/([\d.]+)/))) return 'Firefox ' + m[1].split('.')[0];
    if ((m = ua.match(/Chrome\/([\d.]+)/)) && !/Edg\/|OPR\//.test(ua)) return 'Chrome ' + m[1].split('.')[0];
    if ((m = ua.match(/Version\/([\d.]+).*Safari/))) return 'Safari ' + m[1].split('.')[0];
    return 'Browser';
  }

  function cleanRenderer(raw) {
    if (!raw) return '';
    if (/SwiftShader/i.test(raw)) return 'SwiftShader (software)';
    if (/llvmpipe/i.test(raw)) return 'llvmpipe (software)';
    let s = raw;
    const angle = raw.match(/ANGLE \((.*)\)/);
    if (angle) {
      const parts = angle[1].split(',').map(x => x.trim());
      const named = parts.find(p => p.length > 10 && /nvidia|amd|radeon|intel|apple|mali|adreno|powervr|basic render/i.test(p));
      const brand = parts.find(p => /nvidia|amd|radeon|intel|apple|mali|adreno|powervr|microsoft/i.test(p) && p.length > 6);
      s = named || brand || parts[0] || raw;
    }
    s = s
      .replace(/ANGLE Metal Renderer:\s*/i, '')
      .replace(/\(0x[0-9a-f]+\)?/ig, '')
      .replace(/Direct3D\d+.*$/i, '')
      .replace(/vs_\d+_\d+\s+ps_\d+_\d+/ig, '')
      .replace(/\s*\((R|TM|C)\)/ig, '')
      .replace(/Mesa\s+/i, '')
      .replace(/\s+/g, ' ')
      .replace(/^[,\s]+|[,\s]+$/g, '')
      .trim();
    if (/^D3D\d+$|^SwiftShader|^Unspecified/i.test(s)) return raw.replace(/\s+/g, ' ');
    return s || raw;
  }

  function cleanVendor(raw) {
    if (!raw) return '';
    const m = raw.match(/\(([^)]+)\)\s*$/);
    let s = m ? m[1] : raw;
    s = s.replace(/Google Inc\.\s*|PCI ID:\s*/ig, '').replace(/[()]/g, '').trim();
    if (/^0x[0-9a-f]+$/i.test(s)) return '';
    return s;
  }

  function readGPU() {
    const out = { renderer: '', rawRenderer: '', vendor: '', webgl2: false, maxTex: 0, webglVersion: '' };
    try {
      const cv = document.createElement('canvas');
      const gl = cv.getContext('webgl') || cv.getContext('experimental-webgl');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const rawR = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        const rawV = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
        out.rawRenderer = String(rawR || '');
        out.renderer = cleanRenderer(out.rawRenderer);
        out.vendor = cleanVendor(String(rawV || ''));
        out.webglVersion = gl.getParameter(gl.VERSION) || '';
        out.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      }
      let gl2 = null;
      try { gl2 = document.createElement('canvas').getContext('webgl2'); } catch (e) {}
      out.webgl2 = !!gl2;
      if (gl2 && !out.maxTex) out.maxTex = gl2.getParameter(gl2.MAX_TEXTURE_SIZE) || 0;
    } catch (e) {}
    return out;
  }

  function readAudioRate() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ac = new AC();
      const rate = ac.sampleRate;
      if (ac.close) ac.close().catch(() => {});
      return rate;
    } catch (e) { return null; }
  }

  function readBattery() {
    return new Promise(resolve => {
      if (!navigator.getBattery) return resolve(null);
      let settled = false;
      const done = v => { if (!settled) { settled = true; resolve(v); } };
      setTimeout(() => done(null), 800);
      navigator.getBattery().then(b => done({ level: Math.round(b.level * 100), charging: !!b.charging })).catch(() => done(null));
    });
  }

  function measureRefresh() {
    return new Promise(resolve => {
      const deltas = [];
      let last = 0, n = 0, settled = false, timer = 0;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (deltas.length < 3) return resolve({ hz: null, raw: null });
        deltas.sort((a, b) => a - b);
        const med = deltas[Math.floor(deltas.length / 2)] || 16.67;
        const raw = 1000 / med;
        const common = [60, 75, 90, 120, 144, 165, 180, 240];
        let hz = Math.round(raw);
        for (const c of common) {
          if (Math.abs(raw - c) / c < 0.06) { hz = c; break; }
        }
        resolve({ hz, raw: Math.round(raw * 10) / 10 });
      };
      const step = ts => {
        if (settled) return;
        if (last) {
          const d = ts - last;
          if (d > 0.5 && d < 250) deltas.push(d);
        }
        last = ts; n++;
        if (n < 50) requestAnimationFrame(step); else finish();
      };
      timer = setTimeout(finish, 2500);
      requestAnimationFrame(step);
    });
  }

  function readUAD() {
    return new Promise(resolve => {
      try {
        const u = navigator.userAgentData;
        if (!u || !u.getHighEntropyValues) return resolve(null);
        let settled = false;
        const done = v => { if (!settled) { settled = true; resolve(v); } };
        setTimeout(() => done(null), 700);
        u.getHighEntropyValues(['platform', 'platformVersion', 'architecture', 'bitness', 'model']).then(done).catch(() => done(null));
      } catch (e) { resolve(null); }
    });
  }

  function refineOS(hi, fallback) {
    if (!hi) return fallback;
    const pv = String(hi.platformVersion || '');
    const major = parseInt(pv, 10);
    if (hi.platform === 'Windows') {
      if (major >= 13) return 'Windows 11';
      if (major >= 10) return 'Windows 10';
      return fallback;
    }
    if (hi.platform === 'macOS') {
      const v = pv.split('.').slice(0, 2).join('.');
      return v && v !== '0.0' ? 'macOS ' + v : fallback;
    }
    if (hi.platform === 'Android') {
      return major > 0 ? 'Android ' + major : fallback;
    }
    if (hi.platform === 'Chrome OS') return 'ChromeOS';
    if (hi.platform === 'Linux') return 'Linux';
    return fallback;
  }

  function readArch(hi, ua) {
    if (hi) {
      if (hi.architecture === 'x86') return hi.bitness === '64' ? 'x64' : 'x86';
      if (hi.architecture === 'arm') return hi.bitness === '64' ? 'ARM64' : 'ARM';
    }
    if (/arm64|aarch64/i.test(ua)) return 'ARM64';
    if (/x86_64|x64|Win64|WOW64/i.test(ua)) return 'x64';
    return '';
  }

  function snapEven(n) { return Math.round(n / 2) * 2; }

  async function detect() {
    const ua = navigator.userAgent || '';
    const gpu = readGPU();
    const dpr = window.devicePixelRatio || 1;
    const sw = screen.width || window.innerWidth;
    const sh = screen.height || window.innerHeight;
    const n = navigator;
    const info = {
      ua,
      os: parseOS(ua),
      browser: parseBrowser(ua),
      arch: '',
      model: '',
      cores: n.hardwareConcurrency || null,
      memoryGB: n.deviceMemory || null,
      gpu: gpu.renderer || null,
      gpuRaw: gpu.rawRenderer || null,
      vendor: gpu.vendor || null,
      webgl2: gpu.webgl2,
      webglVersion: gpu.webglVersion || null,
      maxTex: gpu.maxTex || null,
      screen: {
        w: sw, h: sh, dpr,
        physicalW: snapEven(sw * dpr), physicalH: snapEven(sh * dpr),
        colorDepth: screen.colorDepth || null,
        orientation: (screen.orientation && screen.orientation.type) || (sw > sh ? 'landscape' : 'portrait')
      },
      touchPoints: n.maxTouchPoints || 0,
      audioRate: readAudioRate(),
      network: n.connection ? { type: n.connection.effectiveType || null, down: n.connection.downlink || null } : null,
      battery: null,
      refresh: null
    };
    const [battery, refresh, hi] = await Promise.all([readBattery(), measureRefresh(), readUAD()]);
    info.battery = battery;
    info.refresh = refresh;
    info.os = refineOS(hi, info.os);
    info.arch = readArch(hi, ua);
    info.model = hi && hi.model ? String(hi.model) : '';
    return info;
  }

  window.CpDevice = { detect, measureRefresh, cleanRenderer };
})();
