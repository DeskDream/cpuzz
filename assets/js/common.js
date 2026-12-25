(function () {
  const t = key => window.t(key);

  const NAV = [
    ['home', 'index.html', 'nav.home'],
    ['screen', 'screen.html', 'nav.screen'],
    ['keyboard', 'keyboard.html', 'nav.keyboard'],
    ['mouse', 'mouse.html', 'nav.mouse'],
    ['touch', 'touch.html', 'nav.touch'],
    ['gamepad', 'gamepad.html', 'nav.gamepad'],
    ['audio', 'audio.html', 'nav.audio'],
    ['camera', 'camera.html', 'nav.camera'],
    ['bench', 'bench.html', 'nav.bench']
  ];

  const STEPS = [
    ['screen', 'screen.html', 'nav.screen', '175, 82, 222'],
    ['keyboard', 'keyboard.html', 'nav.keyboard', '10, 132, 255'],
    ['mouse', 'mouse.html', 'nav.mouse', '48, 176, 199'],
    ['touch', 'touch.html', 'nav.touch', '255, 55, 95'],
    ['gamepad', 'gamepad.html', 'nav.gamepad', '50, 173, 230'],
    ['audio', 'audio.html', 'nav.audio', '255, 149, 0'],
    ['camera', 'camera.html', 'nav.camera', '52, 199, 89'],
    ['bench', 'bench.html', 'nav.bench', '88, 86, 214']
  ];

  const CpCap = (() => {
    let touchPrimary = false;
    try {
      touchPrimary = window.matchMedia('(pointer: coarse)').matches &&
        window.matchMedia('(hover: none)').matches &&
        !window.matchMedia('(any-pointer: fine)').matches;
    } catch (e) {}
    if (touchPrimary) document.documentElement.classList.add('touch-primary');
    return {
      touchPrimary,
      na(key) {
        if (key === 'keyboard' || key === 'mouse') return touchPrimary;
        return false;
      }
    };
  })();
  window.CpCap = CpCap;

  const escA = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7Z"/></svg>';
  const GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.7 2.7 15.3 0 18M12 3c-2.7 2.7-2.7 15.3 0 18"/></svg>';

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0e1014' : '#ffffff');
    const btn = document.getElementById('themeBtn');
    if (btn) { btn.innerHTML = theme === 'dark' ? SUN : MOON; btn.setAttribute('aria-label', t('common.theme')); }
  }

  function initTheme() {
    let stored = null;
    try { stored = localStorage.getItem('cpuzz-theme'); } catch (e) {}
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(stored === 'dark' || stored === 'light' ? stored : (prefersDark ? 'dark' : 'light'));
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
        let s = null; try { s = localStorage.getItem('cpuzz-theme'); } catch (err) {}
        if (!s) applyTheme(e.matches ? 'dark' : 'light');
      });
    }
  }

  function buildChrome() {
    const page = document.body.getAttribute('data-page') || 'home';
    const announce = document.createElement('div');
    announce.className = 'announce';
    announce.innerHTML = '<span data-i18n="announce.text"></span>';
    const shell = document.createElement('div');
    shell.className = 'site-shell';
    const main = document.querySelector('main.page');
    document.body.insertBefore(announce, document.body.firstChild);
    document.body.insertBefore(shell, announce.nextSibling);

    const header = document.createElement('header');
    header.className = 'site-header';
    header.innerHTML =
      '<div class="header-inner">' +
        '<a class="brand" href="index.html">' +
          '<img class="brand-mark" src="assets/favicon.svg" width="26" height="26" alt="">' +
          '<span class="brand-name">cpuzz.com</span>' +
        '</a>' +
        '<nav class="main-nav" aria-label="Tests">' +
          NAV.map(([id, href, key]) => '<a href="' + href + '"' + (id === page ? ' class="active" aria-current="page"' : '') + ' data-i18n="' + key + '"></a>').join('') +
        '</nav>' +
        '<div class="header-actions">' +
          '<button class="icon-btn lang-btn" id="langBtn" type="button" aria-label="Language"></button>' +
          '<button class="icon-btn" id="themeBtn" type="button"></button>' +
        '</div>' +
      '</div>';
    shell.appendChild(header);
    if (main) shell.appendChild(main);

    const nav = header.querySelector('.main-nav');
    const syncNav = () => {
      const max = nav.scrollWidth - nav.clientWidth;
      nav.classList.toggle('fade-l', nav.scrollLeft > 2);
      nav.classList.toggle('fade-r', max > 2 && nav.scrollLeft < max - 2);
    };
    const revealActive = () => {
      const active = nav.querySelector('a.active');
      if (!active || nav.scrollWidth <= nav.clientWidth) return;
      const ar = active.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      nav.scrollLeft += (ar.left + ar.width / 2) - (nr.left + nr.width / 2);
    };
    nav.addEventListener('scroll', syncNav, { passive: true });
    window.addEventListener('resize', syncNav);
    requestAnimationFrame(() => { revealActive(); syncNav(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { revealActive(); syncNav(); });

    const footer = document.createElement('footer');
    footer.className = 'site-footer';
    footer.innerHTML =
      '<div class="footer-inner">' +
        '<div class="footer-brand"><img src="assets/favicon.svg" width="20" height="20" alt=""><span>cpuzz.com</span></div>' +
        '<p class="footer-note"><span data-i18n="footer.privacy"></span> <span data-i18n="footer.oss"></span></p>' +
      '</div>';
    shell.appendChild(footer);

    const langBtn = document.getElementById('langBtn');
    langBtn.innerHTML = GLOBE;
    const langWrap = document.createElement('div');
    langWrap.className = 'lang-wrap';
    langBtn.parentNode.insertBefore(langWrap, langBtn);
    langWrap.appendChild(langBtn);
    const langMenu = document.createElement('div');
    langMenu.className = 'lang-menu';
    langMenu.id = 'langMenu';
    langMenu.setAttribute('role', 'menu');
    langMenu.hidden = true;
    langWrap.appendChild(langMenu);
    langBtn.setAttribute('aria-haspopup', 'menu');
    langBtn.setAttribute('aria-expanded', 'false');
    langBtn.setAttribute('aria-controls', 'langMenu');
    const CHECK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    langMenu.innerHTML = (window.CpI18n.langs || []).map(l =>
      '<button class="lang-item" type="button" role="menuitemradio" data-lang="' + l.code + '" lang="' + l.code + '" aria-checked="false">' +
        '<span>' + l.name + '</span><span class="lang-check" aria-hidden="true">' + CHECK + '</span>' +
      '</button>'
    ).join('');
    const syncLangMenu = () => {
      langMenu.querySelectorAll('.lang-item').forEach(item => {
        const on = item.getAttribute('data-lang') === window.CpI18n.lang;
        item.setAttribute('aria-checked', on ? 'true' : 'false');
        item.classList.toggle('active', on);
      });
    };
    const setLangOpen = open => {
      langMenu.hidden = !open;
      langBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      langWrap.classList.toggle('open', open);
      if (open) syncLangMenu();
    };
    const focusLangItem = () => {
      const items = [...langMenu.querySelectorAll('.lang-item')];
      const cur = items.find(it => it.getAttribute('aria-checked') === 'true') || items[0];
      if (cur) cur.focus();
    };
    const syncLangBtn = () => {
      const label = t('common.lang');
      langBtn.setAttribute('aria-label', label);
      langBtn.title = label;
      const themeBtn = document.getElementById('themeBtn');
      if (themeBtn) themeBtn.setAttribute('aria-label', t('common.theme'));
      syncLangMenu();
    };
    syncLangBtn();
    langBtn.addEventListener('click', e => {
      e.stopPropagation();
      setLangOpen(langMenu.hidden);
    });
    langBtn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setLangOpen(true);
        focusLangItem();
      }
    });
    langMenu.addEventListener('click', e => {
      const item = e.target.closest ? e.target.closest('.lang-item') : null;
      if (!item) return;
      const code = item.getAttribute('data-lang');
      setLangOpen(false);
      if (code !== window.CpI18n.lang) window.CpI18n.setLang(code);
      syncLangBtn();
      langBtn.focus();
    });
    langMenu.addEventListener('keydown', e => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const items = [...langMenu.querySelectorAll('.lang-item')];
      const i = items.indexOf(document.activeElement);
      let n = i;
      if (e.key === 'ArrowDown') n = (i + 1) % items.length;
      else if (e.key === 'ArrowUp') n = (i - 1 + items.length) % items.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = items.length - 1;
      items[n].focus();
    });
    document.addEventListener('click', e => {
      if (!langMenu.hidden && !langWrap.contains(e.target)) setLangOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !langMenu.hidden) { setLangOpen(false); langBtn.focus(); }
    });
    window.addEventListener('cpuzz:lang', () => { syncLangBtn(); requestAnimationFrame(() => { revealActive(); syncNav(); }); });

    document.getElementById('themeBtn').addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('cpuzz-theme', next); } catch (e) {}
      applyTheme(next);
    });

    initTheme();
    window.CpI18n.applyI18n();
  }

  function initGuide() {
    let on = false;
    try { on = new URLSearchParams(location.search).get('guide') === '1'; } catch (e) {}
    if (!on) return;
    const page = document.body.getAttribute('data-page');
    const steps = STEPS.filter(s => !CpCap.na(s[0]));
    const idx = steps.findIndex(s => s[0] === page);
    if (idx < 0) return;
    document.body.classList.add('guide-on');
    const bar = document.createElement('div');
    bar.className = 'guide-bar';
    bar.setAttribute('role', 'navigation');
    document.body.appendChild(bar);

    function render() {
      const cur = steps[idx];
      const done = !!CpStore.get(cur[0]);
      const last = idx === steps.length - 1;
      const dots = steps.map((s, i) =>
        '<a class="g-dot' + (i === idx ? ' active' : '') + (CpStore.get(s[0]) ? ' done' : '') + '" href="' + s[1] + '?guide=1" style="--rgb:' + s[3] + '" title="' + escA(t(s[2])) + '" aria-label="' + escA(t(s[2])) + '"></a>'
      ).join('');
      bar.classList.toggle('is-done', done);
      bar.innerHTML =
        (idx > 0 ? '<a class="icon-btn g-prev" href="' + steps[idx - 1][1] + '?guide=1" aria-label="' + escA(t('guide.prev')) + '" title="' + escA(t('guide.prev')) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg></a>' : '') +
        '<span class="g-info">' + t('guide.step') + ' <b>' + (idx + 1) + ' / ' + steps.length + '</b>' + (done ? '<em>' + t('common.done') + '</em>' : '') + '</span>' +
        '<span class="g-dots">' + dots + '</span>' +
        '<a class="btn btn-primary g-next" href="' + (last ? 'index.html?report=1' : steps[idx + 1][1] + '?guide=1') + '">' + (last ? t('guide.finish') : t('guide.next')) + '</a>';
    }

    render();
    window.addEventListener('cpuzz:lang', render);
    window.addEventListener('cpuzz:results', render);
  }

  let toastTimer = null;
  function toast(msg, onClick) {
    let el = document.getElementById('cpToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cpToast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    el.style.cursor = onClick ? 'pointer' : '';
    el.onclick = onClick ? () => { el.classList.remove('show'); clearTimeout(toastTimer); onClick(); } : null;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), onClick ? 7000 : 2200);
  }

  const STORE_KEY = 'cpuzz.results.v1';
  const CpStore = {
    all() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; } },
    get(key) { return this.all()[key]; },
    set(key, val) {
      const o = this.all();
      o[key] = Object.assign({ ts: Date.now() }, val);
      try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) {}
      window.dispatchEvent(new CustomEvent('cpuzz:results', { detail: o }));
    },
    remove(key) {
      const o = this.all();
      delete o[key];
      try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) {}
      window.dispatchEvent(new CustomEvent('cpuzz:results', { detail: o }));
    },
    clear() {
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      window.dispatchEvent(new CustomEvent('cpuzz:results', { detail: {} }));
    }
  };

  function fullscreen(el) {
    if (el.requestFullscreen) return el.requestFullscreen();
    if (el.webkitRequestFullscreen) return el.webkitRequestFullscreen();
    return Promise.resolve();
  }
  function exitFullscreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    }
    return Promise.resolve();
  }

  window.CpStore = CpStore;

  function emitResults() {
    window.dispatchEvent(new CustomEvent('cpuzz:results', { detail: CpStore.all() }));
  }
  window.addEventListener('storage', e => { if (e.key === STORE_KEY || e.key === null) emitResults(); });
  window.addEventListener('pageshow', e => { if (e.persisted) emitResults(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') emitResults(); });

  window.CpUI = {
    toast, fullscreen, exitFullscreen,
    fmt: (n, d) => Number(n).toLocaleString(window.CpI18n.locale, { maximumFractionDigits: d == null ? 0 : d })
  };

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    let hadController = !!navigator.serviceWorker.controller;
    let prompted = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) { hadController = true; return; }
      if (prompted) return;
      prompted = true;
      toast(t('common.updated'), () => location.reload());
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(reg => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      }).catch(() => {});
    });
  }
  initServiceWorker();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { buildChrome(); initGuide(); });
  } else {
    buildChrome();
    initGuide();
  }
})();
