(function () {
  const el = id => document.getElementById(id);
  const t = key => window.t(key);

  const META_LABEL = /Mac|iPhone|iPad/.test(navigator.platform || '') ? 'Cmd' : 'Win';

  const ROWS = [
    [
      { c: 'Escape', l: 'Esc', fn: true }, { g: 1 },
      { c: 'F1', l: 'F1', fn: true }, { c: 'F2', l: 'F2', fn: true }, { c: 'F3', l: 'F3', fn: true }, { c: 'F4', l: 'F4', fn: true }, { g: 0.5 },
      { c: 'F5', l: 'F5', fn: true }, { c: 'F6', l: 'F6', fn: true }, { c: 'F7', l: 'F7', fn: true }, { c: 'F8', l: 'F8', fn: true }, { g: 0.5 },
      { c: 'F9', l: 'F9', fn: true }, { c: 'F10', l: 'F10', fn: true }, { c: 'F11', l: 'F11', fn: true }, { c: 'F12', l: 'F12', fn: true }
    ],
    [
      { c: 'Backquote', l: '`' }, { c: 'Digit1', l: '1' }, { c: 'Digit2', l: '2' }, { c: 'Digit3', l: '3' }, { c: 'Digit4', l: '4' },
      { c: 'Digit5', l: '5' }, { c: 'Digit6', l: '6' }, { c: 'Digit7', l: '7' }, { c: 'Digit8', l: '8' }, { c: 'Digit9', l: '9' },
      { c: 'Digit0', l: '0' }, { c: 'Minus', l: '-' }, { c: 'Equal', l: '=' }, { c: 'Backspace', l: 'Backspace', u: 2 }
    ],
    [
      { c: 'Tab', l: 'Tab', u: 1.5 },
      { c: 'KeyQ', l: 'Q' }, { c: 'KeyW', l: 'W' }, { c: 'KeyE', l: 'E' }, { c: 'KeyR', l: 'R' }, { c: 'KeyT', l: 'T' },
      { c: 'KeyY', l: 'Y' }, { c: 'KeyU', l: 'U' }, { c: 'KeyI', l: 'I' }, { c: 'KeyO', l: 'O' }, { c: 'KeyP', l: 'P' },
      { c: 'BracketLeft', l: '[' }, { c: 'BracketRight', l: ']' }, { c: 'Backslash', l: '\\', u: 1.5 }
    ],
    [
      { c: 'CapsLock', l: 'Caps', u: 1.75 },
      { c: 'KeyA', l: 'A' }, { c: 'KeyS', l: 'S' }, { c: 'KeyD', l: 'D' }, { c: 'KeyF', l: 'F' }, { c: 'KeyG', l: 'G' },
      { c: 'KeyH', l: 'H' }, { c: 'KeyJ', l: 'J' }, { c: 'KeyK', l: 'K' }, { c: 'KeyL', l: 'L' },
      { c: 'Semicolon', l: ';' }, { c: 'Quote', l: "'" }, { c: 'Enter', l: 'Enter', u: 2.25 }
    ],
    [
      { c: 'ShiftLeft', l: 'Shift', u: 2.25 },
      { c: 'KeyZ', l: 'Z' }, { c: 'KeyX', l: 'X' }, { c: 'KeyC', l: 'C' }, { c: 'KeyV', l: 'V' }, { c: 'KeyB', l: 'B' },
      { c: 'KeyN', l: 'N' }, { c: 'KeyM', l: 'M' }, { c: 'Comma', l: ',' }, { c: 'Period', l: '.' }, { c: 'Slash', l: '/' },
      { c: 'ShiftRight', l: 'Shift', u: 2.75 }
    ],
    [
      { c: 'ControlLeft', l: 'Ctrl', u: 1.25 }, { c: 'MetaLeft', l: META_LABEL, u: 1.25 }, { c: 'AltLeft', l: 'Alt', u: 1.25 },
      { c: 'Space', l: '', u: 6.25 },
      { c: 'AltRight', l: 'Alt', u: 1.25 }, { c: 'MetaRight', l: META_LABEL, u: 1.25 }, { c: 'ContextMenu', l: 'Menu', u: 1.25 }, { c: 'ControlRight', l: 'Ctrl', u: 1.25 }
    ]
  ];

  const MOD_CODES = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight']);
  const NKRO_MIN = 7;

  const keyEls = new Map();
  const pressed = new Map();
  const unique = new Set();
  const other = new Set();
  let presses = 0;
  let maxSim = 0;
  let maxSimKeys = 0;
  let lastKey = null;
  let saveTimer = null;
  let fit = false;

  const NAV_KEYS = [
    { c: 'PrintScreen', l: 'PrtSc' }, { c: 'ScrollLock', l: 'ScrLk' }, { c: 'Pause', l: 'Pause' },
    { c: 'Insert', l: 'Ins' }, { c: 'Home', l: 'Home' }, { c: 'PageUp', l: 'PgUp' },
    { c: 'Delete', l: 'Del' }, { c: 'End', l: 'End' }, { c: 'PageDown', l: 'PgDn' }
  ];
  const ARROW_KEYS = [
    { c: '', l: '' }, { c: 'ArrowUp', l: '↑' }, { c: '', l: '' },
    { c: 'ArrowLeft', l: '←' }, { c: 'ArrowDown', l: '↓' }, { c: 'ArrowRight', l: '→' }
  ];
  const NUMPAD_KEYS = [
    { c: 'NumLock', l: 'Num' }, { c: 'NumpadDivide', l: '/' }, { c: 'NumpadMultiply', l: '*' }, { c: 'NumpadSubtract', l: '−' },
    { c: 'Numpad7', l: '7' }, { c: 'Numpad8', l: '8' }, { c: 'Numpad9', l: '9' }, { c: 'NumpadAdd', l: '+', cls: ' kb-num-plus' },
    { c: 'Numpad4', l: '4' }, { c: 'Numpad5', l: '5' }, { c: 'Numpad6', l: '6' },
    { c: 'Numpad1', l: '1' }, { c: 'Numpad2', l: '2' }, { c: 'Numpad3', l: '3' }, { c: 'NumpadEnter', l: 'Enter', cls: ' kb-num-enter' },
    { c: 'Numpad0', l: '0', cls: ' kb-num-zero' }, { c: 'NumpadDecimal', l: '.', cls: ' kb-num-dot' }
  ];

  function keyNode(k) {
    if (!k.c) {
      const sp = document.createElement('div');
      sp.className = 'kb-cell';
      return sp;
    }
    const b = document.createElement('div');
    b.className = 'kb-key' + (k.fn ? ' fn' : '') + (k.cls || '');
    if (!k.cls) b.style.setProperty('--u', k.u || 1);
    b.textContent = k.l;
    b.setAttribute('data-code', k.c);
    keyEls.set(k.c, b);
    return b;
  }

  function buildLayout() {
    const kbd = el('kbd');
    const frag = document.createDocumentFragment();
    ROWS.forEach(row => {
      const r = document.createElement('div');
      r.className = 'kb-row';
      row.forEach(k => {
        if (k.g) {
          const g = document.createElement('div');
          g.className = 'kb-gap' + (k.g < 1 ? ' half' : '');
          r.appendChild(g);
          return;
        }
        r.appendChild(keyNode(k));
      });
      frag.appendChild(r);
    });
    kbd.appendChild(frag);

    const aux = el('kbdAux');
    const nav = document.createElement('div');
    nav.className = 'kb-nav';
    const navGrid = document.createElement('div');
    navGrid.className = 'kb-grid3';
    NAV_KEYS.forEach(k => navGrid.appendChild(keyNode(k)));
    const arrows = document.createElement('div');
    arrows.className = 'kb-grid3 kb-arrows';
    ARROW_KEYS.forEach(k => arrows.appendChild(keyNode(k)));
    nav.appendChild(navGrid);
    nav.appendChild(arrows);
    const num = document.createElement('div');
    num.className = 'kb-numpad';
    NUMPAD_KEYS.forEach(k => num.appendChild(keyNode(k)));
    aux.appendChild(nav);
    aux.appendChild(num);
  }

  function renderStatusPills() {
    document.querySelectorAll('[data-status]').forEach(p => {
      const done = !!window.CpStore.get(p.getAttribute('data-status'));
      p.className = 'pill' + (done ? ' done' : '');
      p.textContent = t(done ? 'common.done' : 'common.todo');
    });
  }

  function renderStats() {
    el('kbPresses').textContent = String(presses);
    el('kbUnique').textContent = String(unique.size);
    el('kbMax').textContent = String(maxSim);
    const nk = el('kbNkro');
    const ok = maxSimKeys >= NKRO_MIN;
    nk.textContent = t(ok ? 'keyboard.nkroYes' : 'keyboard.nkroNo');
    nk.className = 'stat-v small' + (ok ? ' ok' : '');
    const last = el('kbLast');
    if (lastKey) last.textContent = lastKey.display + ' · ' + lastKey.code;
    else last.textContent = t('keyboard.none');

    const box = el('kbOther');
    if (other.size) {
      box.classList.remove('hidden');
      box.innerHTML = '<span class="muted small" style="margin-right:4px">' + t('keyboard.other') + '</span>' +
        Array.from(other).map(c => '<span class="chip">' + c.replace(/[<>&]/g, '') + '</span>').join('');
    } else {
      box.classList.add('hidden');
      box.innerHTML = '';
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (unique.size === 0) return;
      window.CpStore.set('keyboard', { unique: unique.size, maxSim, nkro: maxSimKeys >= NKRO_MIN });
      renderStatusPills();
    }, 350);
  }

  function displayKey(e) {
    if (e.key === ' ') return 'Space';
    if (e.key && e.key.length === 1) return e.key.toUpperCase();
    return e.key || e.code;
  }

  function onDown(e) {
    const target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (document.body && !document.body.classList.contains('kb-live')) {
      document.body.classList.add('kb-live');
      updateFit();
    }
    const modOnly = e.ctrlKey || e.metaKey || e.altKey;
    const specialAllow = /^F(5|11|12)$/.test(e.key);
    if (!modOnly && !specialAllow) e.preventDefault();
    if (e.repeat) return;

    presses++;
    unique.add(e.code);
    lastKey = { display: displayKey(e), code: e.code };
    if (keyEls.has(e.code)) {
      const node = keyEls.get(e.code);
      node.classList.add('on');
      pressed.set(e.code, node);
    } else {
      other.add(e.code);
      pressed.set(e.code, null);
    }
    if (pressed.size > maxSim) maxSim = pressed.size;
    let keysDown = 0;
    pressed.forEach((_, code) => { if (!MOD_CODES.has(code)) keysDown++; });
    if (keysDown > maxSimKeys) maxSimKeys = keysDown;
    renderStats();
    scheduleSave();
  }

  function onUp(e) {
    if (!pressed.has(e.code)) return;
    const node = pressed.get(e.code);
    if (node) node.classList.remove('on');
    pressed.delete(e.code);
    renderStats();
  }

  function clearPressed() {
    pressed.forEach(node => { if (node) node.classList.remove('on'); });
    pressed.clear();
    renderStats();
  }

  function reset() {
    clearTimeout(saveTimer);
    clearPressed();
    unique.clear();
    other.clear();
    presses = 0;
    maxSim = 0;
    maxSimKeys = 0;
    lastKey = null;
    window.CpStore.remove('keyboard');
    renderStats();
    renderStatusPills();
  }

  function updateFit() {
    const wrap = document.querySelector('.kbd-wrap');
    const stage = document.querySelector('.kbd-stage');
    const btn = el('kbFit');
    if (!wrap || !stage || !btn) return;
    if (!wrap.clientWidth || !stage.offsetWidth) return;
    const cs = getComputedStyle(wrap);
    const avail = wrap.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    const baseW = stage.offsetWidth;
    const baseH = stage.offsetHeight;
    const need = baseW > avail + 1;
    if (!need) fit = false;
    btn.classList.toggle('hidden', !need);
    if (need && fit) {
      const k = avail / baseW;
      stage.style.transformOrigin = 'top left';
      stage.style.transform = 'scale(' + k.toFixed(4) + ')';
      stage.style.marginBottom = (-(baseH - baseH * k)).toFixed(1) + 'px';
      wrap.classList.add('fit-on');
    } else {
      stage.style.transform = '';
      stage.style.transformOrigin = '';
      stage.style.marginBottom = '';
      wrap.classList.remove('fit-on');
    }
    btn.textContent = t(fit ? 'keyboard.actual' : 'keyboard.fit');
  }

  function init() {
    buildLayout();
    renderStats();
    renderStatusPills();
    if (window.CpStore.get('keyboard')) document.body.classList.add('kb-live');
    updateFit();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', clearPressed);
    el('kbReset').addEventListener('click', reset);
    el('kbFit').addEventListener('click', () => { fit = !fit; updateFit(); });
    window.addEventListener('resize', updateFit);
    if (window.ResizeObserver) new ResizeObserver(updateFit).observe(document.querySelector('.kbd-wrap'));
    window.addEventListener('cpuzz:lang', () => { renderStats(); renderStatusPills(); updateFit(); });
    window.addEventListener('cpuzz:results', renderStatusPills);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
