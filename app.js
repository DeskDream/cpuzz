// cpuzz 硬件天梯榜系列 - 通用引擎（hash 路由 SPA）
// 路由: #/ 首页 · #/<cat> 榜单 · #/<cat>/<slug> 详情 · #/compare/<cat> 对比 · #/tools 工具
(function () {
  const LADDERS = window.LADDERS || {};
  const TOOLS = window.TOOLS || [];
  // 导航/首页顺序：AI 模型 → CPU → 主板 → 显卡 → 内存 → 硬盘 → 散热 → 电源 → 机箱 → 键盘 → 鼠标 → 算力
  const CATS = ['llm', 'cpu', 'mb', 'gpu', 'igpu', 'ram', 'disk', 'cooler', 'psu', 'case', 'kb', 'mouse', 'ai'].filter(k => LADDERS[k]);
  // 旧深链兼容：合并前的 SSD / HDD 独立榜
  const CAT_ALIAS = { ssd: 'disk', hdd: 'disk' };
  const app = document.getElementById('app');
  const nav = document.getElementById('mainNav');
  const tray = document.getElementById('cmpTray');
  const fmt = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const enc = s => encodeURIComponent(s);
  const dec = s => decodeURIComponent(s);
  const CMP_KEY = cat => 'cpuzz_cmp_' + cat;
  const getCmp = cat => { try { return JSON.parse(localStorage.getItem(CMP_KEY(cat))) || []; } catch { return []; } };
  const setCmp = (cat, arr) => localStorage.setItem(CMP_KEY(cat), JSON.stringify(arr.slice(0, 3)));

  const TOOL_INTROS = {
    cpu: '思路：先跑分定位（Cinebench / Geekbench）→ 压测验稳定（Prime95 / OCCT）→ 日常用 Core Temp 监控。超频降压看官方工具。',
    gpu: '思路：3DMark 定位性能段位 → FurMark / Superposition 验散热稳定 → Afterburner 调风扇与频率 → CapFrameX 量化游戏帧。',
    ram: '思路：MemTest86 验基本稳定 → 超频后 TestMem5 深度压测 → AIDA64 量化带宽与延迟收益。',
    disk: '思路：CrystalDiskMark 测速对标称 → DiskInfo 盯健康度 → 机械盘用 Victoria 扫坏道 → DiskGenius 处理分区与数据。',
    mb: '思路：CPU-Z 查型号与 BIOS 版本 → HWiNFO 盯传感器 → RWEverything 读底层信息。',
    llm: '思路：ChatGPT / Claude / DeepSeek 等官网直接用 → Hugging Face / 魔搭下开源模型 → Ollama / LM Studio 本地跑 → OpenRouter / 硅基流动统一调 API → LMArena 看口碑排行。绘图视频工作流用 ComfyUI。',
  };

  function catOf(hash) {
    let seg = hash.replace(/^#\//, '').split('/')[0];
    seg = CAT_ALIAS[seg] || seg;
    return LADDERS[seg] ? seg : null;
  }

  function buildNav(current) {
    nav.innerHTML = '';
    const mk = (href, label, key) => {
      const a = document.createElement('a');
      a.href = href; a.textContent = label;
      if (key === current) { a.classList.add('active'); a.setAttribute('aria-current', 'page'); }
      nav.appendChild(a);
    };
    mk('#/', '首页', '/');
    CATS.forEach(c => mk('#/' + c, LADDERS[c].short, c));
    // 性能工具 / 验机 / 计算器不放顶栏（页脚有入口），顶栏只留 7 榜
  }

  // ---- 通用榜单 ----
  const state = { brand: 'all', tier: 'all', sort: 'score', q: '', plat: 'all', modal: 'all' };

  function tierOf(ladder, item) {
    if (!ladder.tiers) return null;
    for (const [label, min] of ladder.tiers) if (item.score >= min) return label;
    return ladder.tiers[ladder.tiers.length - 1][0];
  }

  const specText = item => item.m.filter(x => x[0] !== '定位').map(x => x[1]).join(' · ');
  const colorOf = (ladder, item) => ladder.colors[item.brand] || '#7c7c7c';

  function rowHTML(item, ladder, maxRef, rankLabel) {
    const max = maxRef || Math.max(...ladder.items.map(x => x.score));
    const color = colorOf(ladder, item);
    return `<span class="rank-num">${rankLabel}</span>
      <div class="rank-main">
        <div class="rank-name"><span class="brand-dot" style="background:${color}"></span><span class="nm"></span></div>
        <div class="rank-specs">${specText(item)}</div>
      </div>
      <div class="rank-score-wrap">
        <div class="rank-score">${fmt(item.score)}${ladder.unit}</div>
        <div class="bar-bg"><div class="bar-fill" style="width:${Math.round(item.score / max * 100)}%;background:${color}"></div></div>
      </div>`;
  }

  function wireRow(a, cat, item, withCmpBtn, rerender) {
    a.href = '#/' + cat + '/' + enc(item.name);
    a.querySelector('.nm').textContent = item.name;
    if (withCmpBtn) {
      const sel = getCmp(cat);
      const btn = document.createElement('button');
      btn.className = 'rank-cmp-btn' + (sel.includes(item.name) ? ' on' : '');
      btn.textContent = sel.includes(item.name) ? '已加入' : '+ 对比';
      btn.onclick = e => {
        e.preventDefault(); e.stopPropagation();
        const s = getCmp(cat);
        if (s.includes(item.name)) setCmp(cat, s.filter(n => n !== item.name));
        else { if (s.length >= 3) s.shift(); s.push(item.name); setCmp(cat, s); }
        updateTray(cat); rerender();
      };
      a.appendChild(btn);
    }
    return a;
  }

  // 平台分类：条目 m 里「平台」字段的归类
  // 注意「非魔改」也含「魔改」二字，必须先判非魔改 —— 原生 C612 板常标「非魔改」
  const platKind = v => {
    const s = String(v || '');
    if (/非魔改/.test(s)) return 'orig';
    if (/魔改/.test(s)) return 'mod';
    if (/原生/.test(s)) return 'orig';
    return 'other';
  };
  const platLabel = { mod: '魔改板', orig: '原生平台', other: '其他' };

  function viewLadder(cat, q) {
    const ladder = LADDERS[cat];
    state.brand = 'all'; state.tier = 'all'; state.sort = 'score'; state.q = ''; state.plat = 'all'; state.year = 'all'; state.modal = 'all';
    // 年份筛选按单年：从该榜数据动态取年份集合（cpu 覆盖 2011–2026，ssd/ai 更窄），
    // 没有数据的年份不出现，不会出现「点了没反应」的死选项
    const years = [...new Set(ladder.items.map(x => x.year))].sort((a, b) => b - a);
    // 性价比排序：有足量二手参考价的榜才出现该选项（PRICE 数据人工维护，见 data.js 末尾）
    const priceMap = (window.PRICE || {})[cat] || {};
    const hasPrice = Object.keys(priceMap).length >= 8;
    // 支持深链筛选：#/mb?q=X99&brand=华南&plat=魔改板&year=2016
    if (q) {
      if (q.q) state.q = String(q.q).trim().toLowerCase();
      if (q.brand && ladder.items.some(x => x.brand === q.brand)) state.brand = q.brand;
      if (q.tier && ladder.tiers && ladder.tiers.some(t => t[0] === q.tier)) state.tier = q.tier;
      if (q.sort && ['score', 'new', 'old'].concat(hasPrice ? ['value'] : []).includes(q.sort)) state.sort = q.sort;
      if (q.plat) state.plat = String(q.plat);
      if (q.modal) state.modal = String(q.modal);
      if (q.year && years.includes(parseInt(q.year, 10))) state.year = String(parseInt(q.year, 10));
    }
    const brands = [...new Set(ladder.items.map(x => x.brand))];
    // 平台维度：条目 m 里带「平台」字段的榜单（主板榜的 X99/X79/C612 洋垃圾平台）
    const platOf = item => {
      const p = (item.m || []).find(x => x[0] === '平台类型');
      return p ? platKind(p[1]) : null;
    };
    const plats = [...new Set(ladder.items.map(platOf).filter(Boolean))].map(k => platLabel[k]);
    // 模态/类型维度：条目 m 里带模态字段的榜单（AI 模型榜的「模态」、硬盘榜的「类型」）
    const modalField = ladder.modalField || '模态';
    const modalOf = item => {
      const p = (item.m || []).find(x => x[0] === modalField);
      return p ? String(p[1]) : null;
    };
    const modals = [...new Set(ladder.items.map(modalOf).filter(Boolean))];
    const modalLabel = ladder.modalLabel || '模态';
    app.innerHTML =
      `<section class="hero hero--page" style="--accent:${ladder.accent || '#2563eb'}">
         <span class="hero-chip">${ladder.badge || ladder.short}</span>
         <div class="hero-title-row">
           <h1>${ladder.name}</h1>
           <button class="rank-cmp-btn" id="ladderToggle" title="把排行榜生成可分享的天梯图">生成天梯图</button>
         </div>
         <p class="hero-desc">${ladder.desc}</p>
         <div class="hero-meta">
           <span><b>${ladder.items.length}</b> 项在榜</span>
           <span>覆盖 ${Math.min(...ladder.items.map(x => x.year))}–${Math.max(...ladder.items.map(x => x.year))} 年</span>
           <span>支持 2–3 个型号对比</span>
           ${(window.LIVE_STAMP && (cat === 'cpu' || cat === 'gpu')) ? `<span>分值同步于 <b>${window.LIVE_STAMP}</b> · PassMark 实时</span>` : ''}
         </div>
         <div class="search-wrap"><input id="q" class="input-base" type="search" placeholder="搜索型号…" autocomplete="off" aria-label="搜索型号"></div>
       </section>
       <div class="filter-bar" style="--fl:${ladder.accent || 'var(--accent)'}">
         <div class="filter-row"><span class="filter-label">品牌</span><span id="brandChips" style="display:contents"></span>
           <select class="sort" id="sort" aria-label="排序方式">
             <option value="score">按${ladder.scoreLabel}</option>
             <option value="new">从新到旧</option><option value="old">从旧到新</option>
             ${hasPrice ? '<option value="value">按性价比（分/百元）</option>' : ''}
           </select></div>
         <div class="filter-row"><span class="filter-label">年份</span><span id="yearChips" class="year-scroll"></span></div>
         ${ladder.tiers ? `<div class="filter-row"><span class="filter-label">段位</span><span id="tierChips" style="display:contents"></span></div>` : ''}
         ${plats.length ? `<div class="filter-row"><span class="filter-label">平台</span><span id="platChips" style="display:contents"></span></div>` : ''}
         ${modals.length ? `<div class="filter-row"><span class="filter-label">${modalLabel}</span><span id="modalChips" style="display:contents"></span></div>` : ''}
       </div>
       <section class="ladder-panel" id="ladderPanel" hidden></section>
       <div id="status" class="status" role="status"></div>
       <div id="body"></div>`;
    const render = () => renderList(cat);
    buildChips(document.getElementById('brandChips'), brands, 'brand', '全部', render);
    buildChips(document.getElementById('yearChips'), years.map(y => [String(y), String(y)]), 'year', '全部', render);
    if (ladder.tiers) buildChips(document.getElementById('tierChips'), ladder.tiers.map(t => t[0]), 'tier', '全部', render);
    if (plats.length) buildChips(document.getElementById('platChips'), plats, 'plat', '全部', render);
    if (modals.length) buildChips(document.getElementById('modalChips'), modals, 'modal', '全部', render);
    const sortEl = document.getElementById('sort');
    sortEl.value = state.sort;
    sortEl.onchange = () => { state.sort = sortEl.value; render(); };
    const qEl = document.getElementById('q');
    if (state.q) qEl.value = state.q;
    let t;
    qEl.oninput = () => { clearTimeout(t); t = setTimeout(() => { state.q = qEl.value.trim().toLowerCase(); render(); }, 150); };
    render();

    // 天梯生图：入口就在这一页里，深链可直接带参数打开
    // #/cpu?gen=1&gn=20&gmode=rel&gbrand=NVIDIA&gmark=RTX4090
    let openGen = false;
    if (q) {
      if (q.gn != null) {
        const n = parseInt(q.gn, 10);
        if (!isNaN(n) && n >= 0) ladderUI.n = (n === 0 && ladder.items.length > 60) ? 50 : n;
      }
      if (q.gmode === 'abs' || q.gmode === 'rel') ladderUI.mode = q.gmode;
      if (q.gbrand && ladder.items.some(x => x.brand === q.gbrand)) ladderUI.brand = q.gbrand;
      if (q.gmark && ladder.items.some(x => x.name === q.gmark)) ladderUI.mark = q.gmark;
      if (q.gen === '1') openGen = true;
    }
    // 切榜时关注型号/品牌属于原榜，必须清掉
    ladderUI.brand = (q && q.gbrand) ? ladderUI.brand : 'all';
    ladderUI.mark = (q && q.gmark) ? ladderUI.mark : '';
    // 条数不能超过该榜规模
    if (ladderUI.n > 0 && ladderUI.n > ladder.items.length) ladderUI.n = ladder.items.length;

    document.getElementById('ladderToggle').onclick = () => {
      const panel = document.getElementById('ladderPanel');
      toggleLadderPanel(cat, panel.hidden);
    };
    if (openGen) toggleLadderPanel(cat, true);
  }

  function filteredItems(cat) {
    const ladder = LADDERS[cat];
    const platOf = item => {
      const p = (item.m || []).find(x => x[0] === '平台类型');
      return p ? platLabel[platKind(p[1])] : null;
    };
    const yearSel = state.year !== 'all' ? parseInt(state.year, 10) : null;
    const modalSel = item => {
      const p = (item.m || []).find(x => x[0] === (ladder.modalField || '模态'));
      return p ? String(p[1]) : null;
    };
    const priceOf = cat2 => x => ((window.PRICE || {})[cat2] || {})[x.name];
    const pOf = priceOf(cat);
    const per100 = x => x.score / pOf(x) * 100;
    let list = ladder.items.filter(x =>
      (state.brand === 'all' || x.brand === state.brand) &&
      (state.tier === 'all' || tierOf(ladder, x) === state.tier) &&
      (state.plat === 'all' || platOf(x) === state.plat) &&
      (state.modal === 'all' || modalSel(x) === state.modal) &&
      (!yearSel || x.year === yearSel) &&
      (!state.q || x.name.toLowerCase().includes(state.q))
    );
    if (state.sort === 'value') list = list.filter(x => pOf(x) != null); // 无参考价的型号在性价比视图无意义
    const sorters = {
      score: (a, b) => b.score - a.score,
      new: (a, b) => b.year - a.year || b.score - a.score,
      old: (a, b) => a.year - b.year || b.score - a.score,
      value: (a, b) => per100(b) - per100(a),
    };
    return list.sort(sorters[state.sort]);
  }

  function buildChips(el, values, key, allLabel, render) {
    el.innerHTML = '';
    const mk = (label, val) => {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'chip' + (state[key] === val ? ' chip-active' : '');
      c.textContent = label;
      c.setAttribute('aria-pressed', state[key] === val ? 'true' : 'false');
      c.onclick = () => { state[key] = val; render(); buildChips(el, values, key, allLabel, render); };
      el.appendChild(c);
    };
    mk(allLabel, 'all');
    // values 支持两种形式：字符串（显示=值）或 [label, val]（显示与值分开，如年份档位）
    values.forEach(v => Array.isArray(v) ? mk(v[0], v[1]) : mk(v, v));
  }

  // ---- 列表视图（单行多列数据表）----
  function renderList(cat) {
    const ladder = LADDERS[cat];
    const body = document.getElementById('body');
    const list = filteredItems(cat);
    const max = Math.max(...list.map(x => x.score), 1);
    document.getElementById('status').textContent = list.length
      ? (state.sort === 'value'
        ? `共 ${list.length} 项有参考价 · 按性价比（${ladder.scoreLabel}/百元）排序 · ${window.PRICE_STAMP || ''} 行情 · 无参考价型号已隐藏${cat === 'disk' ? ' · 机械盘价值对比请先用「类型」筛选' : cat === 'ram' ? ' · 内存按 2×16GB 套条口径（DDR3 为 2×8GB），服务器/笔记本内存无参考价' : ''}`
        : `共 ${list.length} 项 · 点击任意行查看完整规格`)
      : '没有匹配的型号';
    const singles = (window.SINGLE || {})[cat] || {};
    // 规格列：优先 data 里的 cols 定义，否则取前 3 个非「定位」标签
    const labels = ladder.cols || (() => {
      const out = [];
      for (const x of ladder.items) for (const s of x.m) {
        if (s[0] === '定位' || out.includes(s[0])) continue;
        out.push(s[0]);
        if (out.length >= 3) return out;
      }
      return out;
    })();
    const getCol = (item, label) => {
      const e = item.m.find(s => s[0] === label);
      return e ? e[1] : '—';
    };
    const grid = ['40px', 'minmax(210px,2.8fr)']
      // 首个规格列给更宽的空间：芯片组常带「（魔改）」等后缀，截断会丢掉关键差异
      .concat(labels.map((_, i) => i === 0 ? 'minmax(118px,1.35fr)' : 'minmax(80px,1fr)'))
      .concat(['156px', '64px']).join(' ');
    const wrap = document.createElement('div');
    wrap.className = 'rank-table';
    wrap.innerHTML =
      `<div class="rank-table-head" style="grid-template-columns:${grid}">
        <span>#</span><span>型号</span>
        ${labels.map(l => `<span class="rt-col">${l}</span>`).join('')}
        <span>${ladder.scoreLabel}</span><span class="rt-cmp-col"></span>
      </div>`;
    list.forEach((item, i) => {
      const color = colorOf(ladder, item);
      const tier = tierOf(ladder, item);
      const single = singles[item.name];
      const price = ((window.PRICE || {})[cat] || {})[item.name];
      // 平台标记：魔改板一眼可辨（洋垃圾用户最关心的差异）
      const platRow = (item.m || []).find(x => x[0] === '平台类型');
      const platBadge = platRow
        ? (() => {
            const v = String(platRow[1]);
            const kind = platKind(v);
            const label = kind === 'mod' ? '魔改' : kind === 'orig' ? '原生' : '平台';
            return `<span class="plat-badge plat-badge--${kind}" title="平台：${v}">${label}</span>`;
          })()
        : '';
      const a = document.createElement('a');
      a.className = 'rank-row' + (i < 3 ? ' rank-top-' + (i + 1) : '');
      a.style.gridTemplateColumns = grid;
      a.href = '#/' + cat + '/' + enc(item.name);
      a.innerHTML =
        `<span class="rank-num">${i + 1}</span>
         <div class="rank-main">
           <div class="rank-name"><span class="brand-dot" style="background:${color}"></span><span class="nm"></span>${platBadge}<span class="nm-year">${item.year}</span></div>
           <div class="rt-m-specs">${item.m.filter(x => x[0] !== '定位').map(x => `${x[0]} ${x[1]}`).join(' · ')}</div>
         </div>
         ${labels.map(l => `<span class="rt-col" title="${l}：${getCol(item, l)}">${getCol(item, l)}</span>`).join('')}
         <div class="rank-score-wrap">
           <div class="rank-score">${state.sort === 'value' && price != null ? `<b>${fmt(Math.round(item.score / price * 100))}</b><em class="rank-sub">${fmt(item.score)}${ladder.unit} / ¥${fmt(price)}</em>` : fmt(item.score)}${ladder.unit}${single != null ? `<em class="rank-sub">单核 ${fmt(single)}</em>` : ''}${price != null && state.sort !== 'value' ? `<em class="rank-sub">¥${fmt(price)}</em>` : ''}</div>
           <div class="bar-bg"><div class="bar-fill" style="width:${Math.round(item.score / max * 100)}%;background:${color}"></div></div>
         </div>`;
      wireRow(a, cat, item, true, () => renderList(cat));
      wrap.appendChild(a);
    });
    body.innerHTML = '';
    body.appendChild(wrap);
  }

  // ---- 详情页 ----
  function viewDetail(cat, name) {
    const ladder = LADDERS[cat];
    const item = ladder.items.find(x => x.name === name);
    if (!item) { app.innerHTML = `<p class="status">未找到该型号 <a class="back-link" href="#/${cat}">← 返回${ladder.short}天梯</a></p>`; return; }
    const sorted = [...ladder.items].sort((a, b) => b.score - a.score);
    const rank = sorted.findIndex(x => x.name === item.name) + 1;
    const maxScore = sorted[0].score;
    const total = ladder.items.length;
    const singles = (window.SINGLE || {})[cat] || {};
    const single = singles[item.name];
    const singleRanked = single != null
      ? sorted.filter(x => singles[x.name] != null).sort((a, b) => singles[b.name] - singles[a.name])
      : null;
    const singleRank = singleRanked ? singleRanked.findIndex(x => x.name === item.name) + 1 : null;
    const singleMax = singleRanked ? Math.max(...singleRanked.map(x => singles[x.name])) : null;
    const tier = tierOf(ladder, item);
    const pct = Math.round((total - rank) / Math.max(total - 1, 1) * 100);
    const prev = rank > 1 ? sorted[rank - 2] : null;
    const next = rank < total ? sorted[rank] : null;
    const similar = ladder.items.filter(x => x.name !== item.name && Math.abs(x.score - item.score) / item.score <= 0.08)
      .sort((a, b) => b.score - a.score).slice(0, 5);
    const color = colorOf(ladder, item);
    // 验机清单：通用判据 + 该型号命中的特殊提醒
    const checks = (window.CHECKS || {})[cat] || [];
    const alerts = (window.CHECK_SPECIAL || []).filter(s => s.cat === cat && s.re.test(item.name));
    const summaryBits = item.m.filter(s => s[1] && !['定位', '平台', '接口'].includes(s[0])).slice(0, 2).map(s => s[1]);
    // 段位内排名：同段位型号按分值排，看自己在该段位的位置
    let tierRank = null, tierTotal = 0;
    if (tier && ladder.tiers) {
      const members = sorted.filter(x => tierOf(ladder, x) === tier);
      tierTotal = members.length;
      tierRank = members.findIndex(x => x.name === item.name) + 1;
    }
    // 二手参考价 + 性价比名次（硬盘榜在同「类型」内比，SSD 与机械盘量纲不同不可混排）
    const priceMap = (window.PRICE || {})[cat] || {};
    const price = priceMap[item.name];
    const modalField = ladder.modalField || '模态';
    let myModal = null, valueRank = null, valueTotal = 0;
    if (price != null) {
      myModal = ((item.m.find(x => x[0] === modalField) || [])[1]) || null;
      const peer = myModal ? sorted.filter(x => ((x.m.find(s => s[0] === modalField) || [])[1]) === myModal) : sorted;
      const priced = peer.filter(x => priceMap[x.name] != null);
      valueTotal = priced.length;
      valueRank = priced.slice().sort((a, b) => (b.score / priceMap[b.name]) - (a.score / priceMap[a.name]))
        .findIndex(x => x.name === item.name) + 1;
    }
    // 发布时间：精确到月（ITEM_YM 集中映射），无月份数据的回落到年份
    const ymRaw = item.ym || (window.ITEM_YM || {})[item.name];
    const ymStr = ymRaw ? `${ymRaw.slice(0, 4)} 年 ${+ymRaw.slice(5, 7)} 月` : `${item.year} 年`;
    app.innerHTML =
      `<a class="back-link" href="#/${cat}">← 返回${ladder.short}天梯</a>
       <div class="detail-title"></div>
       <p class="h2-sub">本榜第 ${rank} / ${total} 名 · ${ladder.scoreLabel} ${fmt(item.score)}${ladder.unit} · ${ymStr}${tier ? ' · ' + tier + '段位' : ''}</p>
       <div class="detail-actions"><button class="rank-cmp-btn" id="detailCmp"></button><a class="rank-cmp-btn detail-cmp-link" href="#/compare/${cat}">去对比页</a><a class="rank-cmp-btn detail-cmp-link" href="#/${cat}?gen=1&gmark=${enc(item.name)}">在天梯图上标出此型号</a></div>
       <p class="detail-summary">${summaryBits.join('，')}，${ymStr}发布。综合 ${ladder.scoreLabel} ${fmt(item.score)}${ladder.unit}，在全榜 ${total} 款中排第 ${rank} 位（超过 ${pct}% 的型号）${tier && tierRank ? `；${tier}段位内第 ${tierRank} / ${tierTotal} 名` : ''}${single != null ? `；单核 ${fmt(single)}，单核排名第 ${singleRank} 位` : ''}。</p>
       <div class="spec-chips">${item.m.filter(s => s[1]).slice(0, 4).map(s => `<span class="spec-chip"><em>${s[0]}</em>${s[1]}</span>`).join('')}</div>
       <div class="score-section">
         <h3>性能相对榜首</h3>
         <div class="score-bar-row">
           <div class="score-bar-label"><span>综合 · ${item.name}</span><b>${fmt(item.score)}${ladder.unit}</b></div>
           <div class="bar-bg"><div class="bar-fill" style="width:${Math.round(item.score / maxScore * 100)}%;background:${color}"></div></div>
         </div>
         ${single != null ? `
         <div class="score-bar-row">
           <div class="score-bar-label"><span>单核 · ${item.name}</span><b>${fmt(single)}</b></div>
           <div class="bar-bg"><div class="bar-fill" style="width:${Math.round(single / singleMax * 100)}%;background:${color};opacity:.6"></div></div>
         </div>` : ''}
         <div class="score-bar-row">
           <div class="score-bar-label"><span>榜首 · ${sorted[0].name}</span><b>${fmt(maxScore)}${ladder.unit}</b></div>
           <div class="bar-bg"><div class="bar-fill" style="width:100%;background:#d4d4d2"></div></div>
         </div>
       </div>
       ${price != null ? `
       <div class="score-section">
         <h3>二手参考价</h3>
         <div class="price-box" style="--fl:${color}">
           <div class="price-main">
             <span class="price-num">¥${fmt(price)}</span>
             <span class="price-meta">${window.PRICE_STAMP || '近期'}行情整理 · 不构成交易依据${cat === 'ram' ? ' · 2×16GB 套条口径（DDR3 为 2×8GB）' : ''}</span>
           </div>
           <div class="price-stats">
             <span>性价比 <b>${fmt(Math.round(item.score / price * 100))}</b> ${ladder.scoreLabel}/百元</span>
             <span>${myModal ? modalField + ' ' + myModal : '全榜'}有参考价 ${valueTotal} 款中性价比第 <b>${valueRank}</b> 位</span>
           </div>
         </div>
         <p class="status">参考价为二手市场行情整理，成色 / 在保状态差异大，交易前请以实机验货为准</p>
       </div>` : ''}
       <div class="score-section">
         <h3>完整规格</h3>
         <table class="detail-table">
           ${item.m.map(s => `<tr><th>${s[0]}</th><td>${s[1]}</td></tr>`).join('')}
           <tr><th>发布时间</th><td>${ymStr}</td></tr>
         </table>
       </div>
       <div class="score-section">
         <h3>验机清单</h3>
         <p class="check-intro">买二手或洋垃圾时，按这张表逐项过一遍。下面是${ladder.short}的通用判据；命中特定型号的坑会单独标出。</p>
         ${alerts.length ? `<div class="check-alerts">${alerts.map(a => `<div class="check-alert check-alert--${a.level}">
            <span class="check-alert-tag">${a.level === 'high' ? '重点' : a.level === 'mid' ? '注意' : '提示'}</span>
            <p>${a.tip}</p></div>`).join('')}</div>` : ''}
         ${checks.length ? `<div class="check-list">
           <div class="check-row check-row--head"><span>检查项</span><span>怎么看</span><span>正常 / 异常信号</span></div>
           ${checks.map(c => `<div class="check-row">
             <span class="check-title"><i class="risk-dot risk-${c.risk}"></i>${c.title}</span>
             <span class="check-tool">${c.tool}</span>
             <span class="check-detail"><em>正常</em>${c.ok}<em class="bad">异常</em>${c.bad}</span>
           </div>`).join('')}
         </div>` : ''}
         <p class="status">以上为公开可查的规格事实与常见故障模式归纳，不替代现场实测；拿不准就不要买</p>
       </div>
       <div class="score-section">
         <h3>相邻排名</h3>
         <div class="neighbor-line">${prev ? `上一名 <a href="#/${cat}/${enc(prev.name)}">${prev.name}</a> 强约 <b>${Math.round((prev.score - item.score) / item.score * 100)}%</b>（${fmt(prev.score)} vs ${fmt(item.score)}）` : '已是本榜榜首'}</div>
         <div class="neighbor-line">${next ? `下一名 <a href="#/${cat}/${enc(next.name)}">${next.name}</a> 弱约 <b>${Math.round((item.score - next.score) / next.score * 100)}%</b>（${fmt(item.score)} vs ${fmt(next.score)}）` : '已是本榜榜末'}</div>
       </div>
       <div class="score-section">
         <h3>性能相近的型号（±8%）</h3>
         <div class="similar-list"></div>
       </div>
       <p class="status">分值为公开榜单整理的近似参考值，仅供相对比较</p>`;
    app.querySelector('.detail-title').textContent = item.name;
    const tag = document.createElement('span');
    tag.style.cssText = `font-size:12px;color:#fff;padding:2px 10px;border-radius:999px;margin-left:10px;vertical-align:4px;background:${color}`;
    tag.textContent = item.brand;
    app.querySelector('.detail-title').appendChild(tag);
    const cmpBtn = app.querySelector('#detailCmp');
    const syncCmpBtn = () => {
      const sel = getCmp(cat);
      const on = sel.includes(item.name);
      cmpBtn.classList.toggle('on', on);
      cmpBtn.textContent = on ? '已加入对比' : '+ 加入对比';
    };
    syncCmpBtn();
    cmpBtn.onclick = () => {
      const s = getCmp(cat);
      if (s.includes(item.name)) setCmp(cat, s.filter(n => n !== item.name));
      else { if (s.length >= 3) s.shift(); s.push(item.name); setCmp(cat, s); }
      syncCmpBtn(); updateTray(cat);
    };
    const simEl = app.querySelector('.similar-list');
    if (!similar.length) { simEl.innerHTML = '<p class="status">没有非常接近的型号</p>'; return; }
    similar.forEach(s => {
      const a = document.createElement('a');
      a.className = 'rank-row';
      a.style.gridTemplateColumns = '32px 1fr 170px';
      a.innerHTML = rowHTML(s, ladder, maxScore, '≈');
      wireRow(a, cat, s, false, null);
      simEl.appendChild(a);
    });
  }

  // ---- 对比页（支持 2–3 个型号）----
  function viewCompare(cat) {
    const ladder = LADDERS[cat];
    const accent = ladder.accent || '#2563eb';
    let sel = getCmp(cat).filter(n => ladder.items.some(x => x.name === n)).slice(0, 3);
    const sorted = [...ladder.items].sort((a, b) => b.score - a.score);
    const rankOf = name => sorted.findIndex(x => x.name === name) + 1;

    app.innerHTML =
      `<a class="back-link" href="#/${cat}">← 返回${ladder.short}天梯</a>
       <div class="hero hero--page" style="--accent:${accent};padding-bottom:0">
         <span class="hero-chip">对比</span>
         <h1>${ladder.short}对比</h1>
         <p class="hero-desc">最多同时对比 3 个型号，逐项分出胜负。可先在${ladder.short}榜里点「+ 对比」加入，也可以在下面直接添加。</p>
         <div class="hero-actions">
           <a class="rank-cmp-btn detail-cmp-link" href="#/${cat}?gen=1">生成天梯图</a>
         </div>
       </div>
       <div class="cmp-cards" id="cmpCards"></div>
       <div id="cmpResult" style="margin-top:8px"></div>`;

    const cardsEl = document.getElementById('cmpCards');
    const resultEl = document.getElementById('cmpResult');

    function render() {
      renderCards();
      renderResult();
    }

    function renderCards() {
      cardsEl.innerHTML = '';
      if (sel.length > 0) {
        const clearAll = document.createElement('button');
        clearAll.className = 'cmp-clear-all';
        clearAll.textContent = '清空全部';
        clearAll.onclick = () => { sel = []; setCmp(cat, sel); updateTray(cat); render(); };
        cardsEl.appendChild(clearAll);
      }
      sel.forEach(name => {
        const it = ladder.items.find(x => x.name === name);
        if (!it) return;
        const c = colorOf(ladder, it);
        const card = document.createElement('div');
        card.className = 'cmp-card';
        card.style.setProperty('--c', c);
        card.innerHTML =
          `<button class="cmp-card-x" title="移除">×</button>
           <div class="cmp-card-name"></div>
           <div class="cmp-card-score"><b>${fmt(it.score)}${ladder.unit}</b> · ${ladder.scoreLabel}</div>
           <span class="cmp-card-rank">全榜第 ${rankOf(name)} 名 · ${it.year} 年</span>`;
        card.querySelector('.cmp-card-name').textContent = it.name;
        card.querySelector('.cmp-card-x').onclick = () => {
          sel = sel.filter(n => n !== name);
          setCmp(cat, sel); updateTray(cat); render();
        };
        cardsEl.appendChild(card);
      });
      if (sel.length < 3) {
        const rest = sorted.filter(x => !sel.includes(x.name));
        const add = document.createElement('div');
        add.className = 'cmp-add-card';
        add.innerHTML = `<span>＋</span><select class="input-base" id="cmpAddSel">
            <option value="">添加型号（还可选 ${3 - sel.length} 个）…</option>
            ${rest.map(x => `<option value="${enc(x.name)}">${x.name} · ${fmt(x.score)}${ladder.unit}</option>`).join('')}
          </select>`;
        const s = add.querySelector('select');
        s.onchange = () => {
          if (!s.value) return;
          sel = [...sel, dec(s.value)];
          setCmp(cat, sel); updateTray(cat); render();
        };
        cardsEl.appendChild(add);
      }
    }

    function renderResult() {
      if (sel.length < 2) {
        resultEl.innerHTML = '<p class="status">选择两个及以上型号后，这里会出现逐项对比表</p>';
        return;
      }
      const items = sel.map(n => ladder.items.find(x => x.name === n));
      const labels = [];
      items.forEach(it => it.m.forEach(s => { if (!labels.includes(s[0])) labels.push(s[0]); }));
      const get = (it, label) => it.m.find(s => s[0] === label);
      const localMax = Math.max(...items.map(x => x.score));

      const headCells = items.map(it => {
        const c = colorOf(ladder, it);
        return `<th style="--c:${c}"><span class="cmp-th-name"></span>
          <span class="cmp-th-score" style="color:${c}">${fmt(it.score)}${ladder.unit} · 第 ${rankOf(it.name)} 名</span></th>`;
      }).join('');

      const scoreRow = `<tr><th>${ladder.scoreLabel}</th>${items.map(it => {
        const c = colorOf(ladder, it);
        const w = Math.round(it.score / localMax * 100);
        return `<td><b>${fmt(it.score)}${ladder.unit}</b>
          <div class="bar-bg" style="margin-top:6px"><div class="bar-fill" style="width:${w}%;background:${c}"></div></div></td>`;
      }).join('')}</tr>`;

      const specRows = labels.map(label => {
        const entries = items.map(it => get(it, label));
        const nums = entries.map(e => (e && e[2] != null) ? e[2] : null);
        const dir = (entries.find(e => e && e[3]) || [])[3];
        let winIdx = -1;
        const valid = nums.filter(n => n != null);
        if (valid.length >= 2 && dir) {
          const best = dir === 'high' ? Math.max(...valid) : Math.min(...valid);
          if (valid.filter(n => n === best).length === 1) winIdx = nums.indexOf(best);
        }
        return `<tr><th>${label}</th>${entries.map((e, i) => {
          if (!e) return `<td>—</td>`;
          const c = colorOf(ladder, items[i]);
          return `<td class="${i === winIdx ? 'win' : ''}" ${i === winIdx ? `style="color:${c};--wc:${c}"` : ''}>${e[1]}</td>`;
        }).join('')}</tr>`;
      }).join('');

      const ranked = [...items].sort((a, b) => b.score - a.score);
      const verdict = ranked.map((it, i) => {
        const c = colorOf(ladder, it);
        const gap = i > 0 ? Math.round((ranked[i - 1].score - it.score) / it.score * 100) : null;
        return `<div class="verdict-line">
            <span class="verdict-medal">${['🥇', '🥈', '🥉'][i] || ''}</span>
            <b style="color:${c}">${it.name}</b>
            <span>${fmt(it.score)}${ladder.unit}</span>
            <span class="verdict-gap">${gap == null ? '本组最强' : `落后上一名约 ${gap}%`}</span>
          </div>`;
      }).join('');

      resultEl.innerHTML =
        `<table class="cmp-table">
           <tr class="cmp-head-row"><th></th>${headCells}</tr>
           ${scoreRow}
           ${specRows}
         </table>
         <div class="score-section">
           <h3>结论</h3>
           <div class="verdict-list">${verdict}</div>
         </div>
         <p class="status">分数为参考值，实际表现受平台配置与具体负载影响</p>`;
      resultEl.querySelectorAll('.cmp-th-name').forEach((el, i) => { el.textContent = items[i].name; });
    }

    render();
  }

  // ---- 天梯生图（嵌在各分类页内，不单独开一个分类）----
  // 每个分类页顶部都有「生成天梯图」入口：把这一页的排行榜画成一张竖图，
  // 带 CPUzz 水印与型号页链接 —— 发到 bbs1 或社交平台，点进来的人会自动回到对应页面。
  const LADDER_COUNTS = [10, 15, 20, 30, 50];
  const ladderUI = { n: 20, mode: 'abs', brand: 'all', mark: '', theme: 'light' };

  function ladderSorted(cat) { return [...LADDERS[cat].items].sort((a, b) => b.score - a.score); }
  function cardRank(cat, name) { return ladderSorted(cat).findIndex(x => x.name === name) + 1; }

  // 天梯图数据：取榜单前 N 名，附排名 / 品牌色 / 段位序号
  // mark = 关注型号：即使它在 N 名之外也要画进图里并高亮 —— 分享时标出「我的卡排第几」是核心场景
  function ladderData(cat, n, mode, brand, mark) {
    const l = LADDERS[cat];
    const all = ladderSorted(cat);
    // 品牌筛选先于截断：只看某品牌时，「前 N 名」是该品牌内部的前 N 名
    const list = brand && brand !== 'all' ? all.filter(x => x.brand === brand) : all;
    const tierNames = l.tiers ? l.tiers.map(t => t[0]) : [];
    // n = 0 表示全榜（slice(0,0) 会返回空数组，必须单独处理）
    const shown = n > 0 ? list.slice(0, n) : list;
    const items = shown.map((it, i) => ({
      rank: i + 1,
      name: it.name,
      color: colorOf(l, it),
      score: it.score,
      unit: l.unit,
      tier: tierOf(l, it),
      tierIdx: tierNames.indexOf(tierOf(l, it)),
    }));
    // 关注型号若在 N 名之外，追加到末尾并标注真实名次
    let marked = null;
    if (mark) {
      const mi = list.findIndex(x => x.name === mark);
      if (mi >= 0) {
        marked = {
          rank: mi + 1,
          name: list[mi].name,
          color: colorOf(l, list[mi]),
          score: list[mi].score,
          unit: l.unit,
          tier: tierOf(l, list[mi]),
          tierIdx: tierNames.indexOf(tierOf(l, list[mi])),
          out: mi + 1 > shown.length,
        };
        if (!items.some(x => x.name === mark)) items.push(marked);
      } else {
        // 关注型号被当前品牌筛选排除了 —— 仍按全榜真实名次追加，避免用户「标了却没画」
        const ai = all.findIndex(x => x.name === mark);
        if (ai >= 0) {
          marked = {
            rank: ai + 1,
            name: all[ai].name,
            color: colorOf(l, all[ai]),
            score: all[ai].score,
            unit: l.unit,
            tier: tierOf(l, all[ai]),
            tierIdx: tierNames.indexOf(tierOf(l, all[ai])),
            out: true,
          };
          items.push(marked);
        }
      }
    }
    return {
      items,
      marked,
      ladder: l,
      mode,
      total: list.length,
      fullTotal: l.items.length,
    };
  }

  // 把天梯图画进页面里的预览画布
  function drawLadder(cat) {
    const cv = document.getElementById('ladderCanvas');
    if (!cv || !window.CpuzzCard) return;
    const d = ladderData(cat, ladderUI.n, ladderUI.mode, ladderUI.brand, ladderUI.mark);
    const l = d.ladder;
    const items = d.items.map(it => Object.assign({}, it, { marked: d.marked && it.name === d.marked.name }));
    const src = CpuzzCard.ladderCard(items, {
      theme: ladderUI.theme,
      date: new Date().toISOString().slice(0, 10),
      title: l.name,
      subtitle: `${l.scoreLabel}${l.unit ? '（' + l.unit.trim() + '）' : ''} · 全榜 ${d.fullTotal} 项`,
      scoreLabel: l.scoreLabel,
      accent: l.accent,
      mode: ladderUI.mode,   // 条长口径必须传进去，否则图例文字与横条长度口径不一致
      tierBreak: !!l.tiers,
      footerNote: '数据同步 PassMark · 数据站 CPUzz',
      footerLine: 'cpuzz.com/#/' + cat,
    });
    cv.width = src.width; cv.height = src.height;
    // 长图（行数多时）按更窄的宽度预览，避免超出视口
    cv.classList.toggle('tall', src.height > src.width * 1.4);
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(src, 0, 0);
    return d;
  }

  // 生图面板：选项 + 预览 + 导出。挂在各分类页内，随页面一起渲染
  function mountLadderPanel(cat) {
    const panel = document.getElementById('ladderPanel');
    const l = LADDERS[cat];
    // 面板内（侧栏标签强调色 / 提示底色）跟随每榜主题色
    panel.style.setProperty('--accent', l.accent || '#2563eb');
    const total = l.items.length;
    // 「前 N 名」选项不超过榜单规模；小榜额外给「全部」
    const counts = LADDER_COUNTS.filter(n => n <= Math.max(20, total));
    const canAll = total <= 60;
    // 深链 / 旧链接带来的条数可能超出本榜规模 —— 收敛到实际可用的档位，
    // 保证 chip 选中态与画布内容始终一致
    if (ladderUI.n === 0 && !canAll) {
      ladderUI.n = counts[counts.length - 1];          // 没有「全部」选项的榜，退到最大档位
    } else if (ladderUI.n !== 0 && !counts.includes(ladderUI.n)) {
      if (ladderUI.n >= total) {
        ladderUI.n = canAll ? 0 : counts[counts.length - 1];  // 请求的条数 ≥ 全榜 → 给全榜
      } else {
        const fit = counts.filter(n => n < ladderUI.n).pop();
        ladderUI.n = fit != null ? fit : counts[0];
      }
    }
    const brands = [...new Set(l.items.map(x => x.brand))];

    panel.innerHTML =
      `<div class="lp-head">
         <div>
           <h2 class="lp-title">生成天梯图</h2>
           <p class="lp-sub">把这一页的排行榜画成一张竖图，带 CPUzz 水印与型号页链接 —— 发到社区或社交平台，点进来的人会自动回到对应型号页。</p>
         </div>
         <button class="lp-close" id="ladderClose" title="收起">收起</button>
       </div>
       <div class="card-layout">
         <div class="card-side" id="ladderSide"></div>
         <div class="card-preview">
           <div class="preview-wrap"><canvas id="ladderCanvas" width="1080" height="1440"></canvas></div>
          <div class="preview-actions">
            <button class="btn-primary" id="ladderDl">下载 PNG</button>
            <button class="btn-secondary" id="ladderCp">复制图片</button>
            <button class="btn-secondary" id="ladderLink">复制链接</button>
          </div>
           <p class="status" id="ladderMsg"></p>
         </div>
       </div>`;

    const side = document.getElementById('ladderSide');
    const msg = document.getElementById('ladderMsg');

    function drawSide() {
      const nRow = document.createElement('div');
      nRow.className = 'pick-row';
      nRow.innerHTML = `<label class="pick-label">显示</label>
        <div class="pick-chips" id="ladNChips">${counts.map(n =>
          `<button class="chip-mini${n === ladderUI.n ? ' on' : ''}" data-n="${n}">前 ${n} 名</button>`).join('')}
          ${canAll ? `<button class="chip-mini${ladderUI.n === 0 ? ' on' : ''}" data-n="0">全部 ${total} 项</button>` : ''}</div>`;
      side.innerHTML = '';
      side.appendChild(nRow);

      const mRow = document.createElement('div');
      mRow.className = 'pick-row';
      mRow.innerHTML = `<label class="pick-label">条长口径</label>
        <div class="pick-chips" id="ladModeChips">
          <button class="chip-mini${ladderUI.mode === 'abs' ? ' on' : ''}" data-mode="abs">相对榜首</button>
          <button class="chip-mini${ladderUI.mode === 'rel' ? ' on' : ''}" data-mode="rel">榜内相对</button>
        </div>`;
      side.appendChild(mRow);

      // 品牌筛选：只画某一个品牌的子榜（如只看 NVIDIA）
      if (brands.length > 1) {
        const bRow = document.createElement('div');
        bRow.className = 'pick-row';
        bRow.innerHTML = `<label class="pick-label">品牌</label>
          <div class="pick-chips" id="ladBrandChips">
            <button class="chip-mini${ladderUI.brand === 'all' ? ' on' : ''}" data-brand="all">全部</button>
            ${brands.map(b => `<button class="chip-mini${ladderUI.brand === b ? ' on' : ''}" data-brand="${esc(b)}">${esc(b)}</button>`).join('')}
          </div>`;
        side.appendChild(bRow);
      }

      // 关注型号：在图里高亮标出 —— 分享时最常问的是「我的卡排第几」
      const markRow = document.createElement('div');
      markRow.className = 'pick-row';
      markRow.innerHTML = `<label class="pick-label">关注型号</label>
        ${ladderUI.mark
          ? `<button class="chip-mini on" id="ladMarkClear">取消关注：${esc(ladderUI.mark)} ✕</button>`
          : `<input class="input-base" list="dl_ladmark" placeholder="搜索型号，标出它在榜中的位置…" value="">
             <datalist id="dl_ladmark">${ladderSorted(cat).map(x =>
               `<option value="${esc(x.name)}">第 ${cardRank(cat, x.name)} 名 · ${fmt(x.score)}${l.unit}</option>`).join('')}</datalist>`}`;
      side.appendChild(markRow);

      const tRow = document.createElement('div');
      tRow.className = 'pick-row';
      tRow.innerHTML = `<label class="pick-label">主题</label>
        <div class="pick-chips" id="ladThemeChips">
          <button class="chip-mini${ladderUI.theme === 'light' ? ' on' : ''}" data-theme="light">浅色</button>
          <button class="chip-mini${ladderUI.theme === 'dark' ? ' on' : ''}" data-theme="dark">深色</button>
        </div>`;
      side.appendChild(tRow);

      const tip = document.createElement('p');
      tip.className = 'pick-tip';
      tip.id = 'ladTip';
      side.appendChild(tip);

      // 事件
      nRow.querySelectorAll('#ladNChips .chip-mini').forEach(b => {
        b.onclick = () => { ladderUI.n = +b.dataset.n; drawSide(); drawLadder(cat); };
      });
      mRow.querySelectorAll('#ladModeChips .chip-mini').forEach(b => {
        b.onclick = () => { ladderUI.mode = b.dataset.mode; drawSide(); drawLadder(cat); };
      });
      const bRow = side.querySelector('#ladBrandChips');
      if (bRow) bRow.querySelectorAll('.chip-mini').forEach(b => {
        b.onclick = () => { ladderUI.brand = b.dataset.brand; drawSide(); drawLadder(cat); };
      });
      tRow.querySelectorAll('#ladThemeChips .chip-mini').forEach(b => {
        b.onclick = () => { ladderUI.theme = b.dataset.theme; drawSide(); drawLadder(cat); };
      });
      const clearBtn = markRow.querySelector('#ladMarkClear');
      if (clearBtn) clearBtn.onclick = () => { ladderUI.mark = ''; drawSide(); drawLadder(cat); };
      else {
        const mi = markRow.querySelector('input');
        mi.oninput = () => {
          const v = mi.value.trim();
          ladderUI.mark = l.items.some(x => x.name === v) ? v : '';
          if (ladderUI.mark) {
            // 命中即切到「取消关注」按钮态：输入框若残留选中值，datalist 会被过滤到只剩这一个候选，导致「再选选不上」
            drawSide();
            drawLadder(cat);
          } else {
            drawLadder(cat); // 输入中/清空中：保持输入框与焦点
          }
        };
      }
    }

    drawSide();
    drawLadder(cat);

    // 说明文案：把口径讲清楚，避免读者误读横条长度
    const d = ladderData(cat, ladderUI.n, ladderUI.mode, ladderUI.brand, ladderUI.mark);
    const tipEl = document.getElementById('ladTip');
    if (tipEl) {
      let s = `图中显示 ${d.items.length} 项` + (d.items.length < d.fullTotal ? `（到第 ${d.items[d.items.length - 1].rank} 名）` : '')
        + `。「相对榜首」列始终是该型号 ÷ 榜首的真实百分比；条长口径只影响横条长度：「相对榜首」= 按真实比例（末位条会短但不失真），「榜内相对」= 在图内这批型号里重新铺满（差距看得清，但会放大末位与榜首的落差）。`;
      if (d.marked && d.marked.out) s += ` 已关注「${d.marked.name}」——它排第 ${d.marked.rank} 名，不在前 ${ladderUI.n} 名内，已追加到图末尾并标注。`;
      tipEl.textContent = s;
    }

    panel.querySelector('#ladderClose').onclick = () => toggleLadderPanel(cat, false);
    // 点击预览图全屏放大查看：滚轮缩放（以鼠标位置为中心）、拖动平移、双击复位、Esc/点击空白关闭
    const previewWrap = panel.querySelector('.preview-wrap');
    if (previewWrap) {
      previewWrap.classList.add('preview-zoomable');
      previewWrap.title = '点击放大查看';
      previewWrap.onclick = () => {
        const cvEl = document.getElementById('ladderCanvas');
        if (!cvEl) return;
        const lb = document.createElement('div');
        lb.className = 'img-lightbox';
        lb.setAttribute('role', 'dialog');
        lb.setAttribute('aria-label', '天梯图放大查看：滚轮缩放，拖动平移，双击复位，Esc 关闭');
        const img = document.createElement('img');
        img.alt = '天梯图大图';
        img.draggable = false;
        img.src = cvEl.toDataURL('image/png');
        lb.appendChild(img);
        const hint = document.createElement('div');
        hint.className = 'lb-hint';
        hint.textContent = '滚轮缩放 · 拖动平移 · 双击复位 · Esc 或点击空白处关闭';
        lb.appendChild(hint);
        let scale = 1, ox = 0, oy = 0, dragging = false, moved = false, sx = 0, sy = 0, sox = 0, soy = 0;
        const apply = () => {
          img.style.transform = `translate(${ox}px,${oy}px) scale(${scale})`;
          img.style.cursor = dragging ? 'grabbing' : scale > 1 ? 'grab' : 'default';
          lb.style.cursor = scale > 1 ? 'default' : 'zoom-out';
        };
        const close = () => { window.removeEventListener('keydown', onKey); lb.remove(); };
        const onKey = e => { if (e.key === 'Escape') close(); };
        window.addEventListener('keydown', onKey);
        lb.addEventListener('wheel', e => {
          e.preventDefault();
          const ns = Math.min(8, Math.max(1, scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
          if (ns === scale) return;
          // transform-origin 0 0：rect.left = 布局位置 + ox，反推布局点后让鼠标指的点保持不动
          const bx = img.getBoundingClientRect().left - ox;
          const by = img.getBoundingClientRect().top - oy;
          ox = e.clientX - bx - ((e.clientX - bx - ox) * ns) / scale;
          oy = e.clientY - by - ((e.clientY - by - oy) * ns) / scale;
          scale = ns;
          if (scale === 1) { ox = 0; oy = 0; }
          apply();
        }, { passive: false });
        lb.addEventListener('pointerdown', e => {
          dragging = true; moved = false; sx = e.clientX; sy = e.clientY; sox = ox; soy = oy;
          lb.setPointerCapture(e.pointerId); apply();
        });
        lb.addEventListener('pointermove', e => {
          if (!dragging) return;
          if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 6) moved = true;
          if (scale === 1) return;
          ox = sox + (e.clientX - sx); oy = soy + (e.clientY - sy); apply();
        });
        lb.addEventListener('pointerup', () => { dragging = false; apply(); });
        lb.addEventListener('dblclick', () => { scale = 1; ox = 0; oy = 0; apply(); });
        lb.onclick = e => { if (!moved && scale === 1) close(); };
        document.body.appendChild(lb);
        apply();
      };
    }
    document.getElementById('ladderDl').onclick = () => {
      CpuzzCard.download(document.getElementById('ladderCanvas'), `CPUzz-${cat}-ladder.png`);
    };
    document.getElementById('ladderCp').onclick = async () => {
      try { await CpuzzCard.copyToClipboard(document.getElementById('ladderCanvas')); msg.textContent = '已复制到剪贴板'; }
      catch (e) { msg.textContent = '复制失败：' + e.message + '（可用「下载 PNG」代替）'; }
    };
    document.getElementById('ladderLink').onclick = async () => {
      const p = new URLSearchParams();
      p.set('gen', '1');
      p.set('gn', ladderUI.n);
      p.set('gmode', ladderUI.mode);
      if (ladderUI.brand && ladderUI.brand !== 'all') p.set('gbrand', ladderUI.brand);
      if (ladderUI.mark) p.set('gmark', ladderUI.mark);
      const base = location.protocol === 'file:' ? location.href.split('#')[0] : location.origin + location.pathname;
      const url = base + '#/' + cat + '?' + p.toString();
      try { await navigator.clipboard.writeText(url); msg.textContent = '链接已复制，打开即是这张图'; }
      catch (e) { msg.textContent = '链接：' + url; }
    };
  }

  // 面板展开/收起：不重绘整页，只切换显隐并更新预览
  function toggleLadderPanel(cat, open) {
    const panel = document.getElementById('ladderPanel');
    if (!panel) return;
    const btn = document.getElementById('ladderToggle');
    if (open) {
      if (!panel.dataset.mounted) {
        mountLadderPanel(cat);
        panel.dataset.mounted = '1';
      } else {
        drawLadder(cat);
      }
      panel.hidden = false;
      if (btn) btn.textContent = '收起天梯图';
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      panel.hidden = true;
      if (btn) btn.textContent = '生成天梯图';
    }
  }


  // ---- 工具页 ----
  // 工具名 → 本地图标文件名（assets/icons/，由 fetch-icons.mjs 生成）
  const TOOL_ICON = {
    'CPU-Z': 'cpu-z', 'Cinebench 2024': 'cinebench', 'Geekbench 6': 'geekbench', 'Prime95': 'prime95',
    'OCCT': 'occt', 'HWiNFO': 'hwinfo', 'Core Temp': 'coretemp', 'Process Lasso': 'processlasso',
    'ThrottleStop': 'throttlestop', 'Intel XTU': 'intel-xtu', 'AMD Ryzen Master': 'ryzen-master',
    'GPU-Z': 'gpu-z', '3DMark': '3dmark', 'FurMark': 'furmark', 'Unigine Superposition': 'superposition',
    'MSI Afterburner': 'afterburner', 'CapFrameX': 'capframex', 'NVIDIA App': 'nvidia-app',
    'MemTest86': 'memtest86', 'TestMem5': 'testmem5', 'AIDA64': 'aida64',
    'CrystalDiskMark': 'cdmark', 'CrystalDiskInfo': 'cdinfo', 'DiskGenius': 'diskgenius', 'Victoria': 'victoria',
    'RWEverything': 'rweverything', 'SIV': 'siv', 'Open Hardware Monitor': 'ohm',
    'Victoria': 'victoria',
    'Ollama': 'ollama', 'LM Studio': 'lmstudio', 'llama.cpp': 'llamacpp', 'Open WebUI': 'openwebui',
    'vLLM': 'vllm', 'ComfyUI': 'comfyui',
    'Hugging Face': 'huggingface', '魔搭 ModelScope': 'modelscope', 'OpenRouter': 'openrouter',
    '硅基流动': 'siliconflow', 'LMArena': 'lmarena', 'Civitai': 'civitai',
    'ChatGPT': 'chatgpt', 'Claude': 'claude', 'Google AI Studio': 'gemini', 'Grok': 'grok',
    'DeepSeek': 'deepseek', 'Kimi': 'kimi', '通义千问 Qwen': 'qwen', '豆包': 'doubao',
    '智谱清言': 'chatglm', '腾讯元宝': 'yuanbao', '文心一言': 'yiyan', 'MiniMax': 'minimax',
    'Llama': 'llama', 'Mistral AI': 'mistral',
  };
  function viewTools() {
    // 分类顺序与站点导航（CATS）对齐：AI 模型 → CPU → 主板 → 显卡 → 内存 → 硬盘（算力软件已并入 AI 模型工具）
    const tOrder = { llm: 0, cpu: 1, mb: 2, gpu: 3, ram: 4, ssd: 5 };
    const cats = [...new Set(TOOLS.map(t => t.cat))].sort((a, b) => (tOrder[a] ?? 99) - (tOrder[b] ?? 99));
    const catNames = { cpu: 'CPU 工具', mb: '主板工具', gpu: '显卡工具', ram: '内存工具', ssd: '硬盘工具', llm: 'AI 模型工具' };
    const catAccents = { cpu: '#2563eb', mb: '#0891b2', gpu: '#16a34a', ram: '#64748b', ssd: '#ea580c', llm: '#db2777' };
    app.innerHTML =
      `<div class="h2">性能工具库</div>
       <p class="h2-sub">按硬件分类的完整工具链：跑分定位 → 压测验稳 → 日常监控 → 场景优化。共 ${TOOLS.length} 款，均为官方渠道。</p>
       <div class="tool-nav">${cats.map(c => {
        const n = TOOLS.filter(t => t.cat === c).length;
        return `<button class="chip-mini tool-nav-btn" data-target="sec-${c}" style="--fl:${catAccents[c] || '#64748b'}"><i class="cat-dot" style="background:${catAccents[c] || '#64748b'}"></i>${catNames[c] || c} <b>${n}</b></button>`;
      }).join('')}</div>
       ${cats.map(c => {
        const items = TOOLS.filter(t => t.cat === c);
        return `<div class="score-section" id="sec-${c}" style="--fl:${catAccents[c] || '#64748b'}">
          <h3><i class="cat-dot" style="background:${catAccents[c] || '#64748b'}"></i>${catNames[c] || c} <span class="tool-count">${items.length} 款</span></h3>
          <div class="tool-intro">${TOOL_INTROS[c] || ''}</div>
          <div class="tools-grid">${items.map(t => {
            const slug = TOOL_ICON[t.name];
            const initial = (t.name[0] || '?').toUpperCase();
            return `<a class="tool-card" href="${t.site}" target="_blank" rel="noopener" data-t="${TOOLS.indexOf(t)}">
               <div class="tool-head">
                 <span class="tool-ico">
                   ${slug ? `<img src="assets/icons/${slug}.png" loading="lazy" alt="" data-ico="${slug}"
                        onerror="if(!this.dataset.s){this.dataset.s=1;this.src='assets/icons/${slug}.ico'}else if(this.dataset.s==='1'){this.dataset.s=2;this.src='assets/icons/${slug}.svg'}else{this.style.display='none'}">` : ''}
                   <span class="tool-ico-fb">${initial}</span>
                 </span>
                 <div class="tool-head-main">
                   <div class="tool-name"></div>
                   <span class="tool-tags">${(t.tags || []).map(g => `<i class="tool-tag">${g}</i>`).join('')}</span>
                 </div>
               </div>
               <div class="tool-desc"></div>
               <div class="tool-use"></div>
             </a>`;
          }).join('')}</div>
        </div>`;
      }).join('')}`;
    app.querySelectorAll('.tool-card').forEach(el => {
      const t = TOOLS[+el.dataset.t];
      el.querySelector('.tool-name').textContent = t.name;
      el.querySelector('.tool-desc').textContent = t.desc;
      el.querySelector('.tool-use').textContent = '▸ ' + t.use;
    });
    // 顶部分类检索：点击平滑滚动到对应分类区
    app.querySelectorAll('.tool-nav-btn').forEach(b => {
      b.onclick = () => {
        const sec = document.getElementById(b.dataset.target);
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
  }

  // ---- 首页 hub（决策台）----
  const ICON = {
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l4.5-4.5 3 3L15 12l5 5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
    compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16"/><path d="M4 8h5M4 8l3 8M20 8h-5M20 8l-3 8"/></svg>',
    tool: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6.5a4 4 0 0 0 5 5l-8.6 8.6a2.1 2.1 0 0 1-3-3z"/><path d="M6 6l3 3"/></svg>',
    build: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="7" height="5" rx="1"/><rect x="14" y="7" width="7" height="10" rx="1"/><rect x="3" y="14" width="7" height="3" rx="1"/><path d="M6.5 4v3M17.5 4v3"/></svg>',
  };

  // 七榜分类图标：跟 hub-card 的 --accent 主题色联动着色
  const LADDER_ICONS = {
    llm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l1.8 4.7 4.7 1.8-4.7 1.8L12 17l-1.8-4.7L5.5 10.5l4.7-1.8z"/><path d="M18 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/></svg>',
    cpu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="10" y="10" width="4" height="4"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
    mb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M11 9h4a2 2 0 0 0 2-2V3"/><circle cx="9" cy="9" r="2"/><path d="M7 21v-4a2 2 0 0 1 2-2h4"/><circle cx="15" cy="15" r="2"/></svg>',
    gpu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="17" height="10" rx="2"/><circle cx="8.5" cy="11" r="2.5"/><path d="M14 9h3.5M14 11h3.5M14 13h3.5"/><path d="M6 16v2"/></svg>',
    igpu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4"/><path d="M19.5 9h3M19.5 15h3M1.5 9h3M1.5 15h3"/></svg>',
    cooler: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 9.5V4.6M14.3 13.2l4.2 2.5M9.7 13.2l-4.2 2.5"/></svg>',
    psu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="14" rx="2"/><path d="M12.5 7l-3 4.5h5L11.5 16"/><path d="M8 18v3M16 18v3"/></svg>',
    case: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="18" rx="1.5"/><circle cx="10" cy="8" r="1.8"/><circle cx="14.5" cy="8" r="1.8"/><path d="M9.5 13.5h5M9.5 16.5h5"/></svg>',
    kb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="11" rx="1.5"/><path d="M6.5 10.5h.01M10 10.5h.01M13.5 10.5h.01M17 10.5h.01M6.5 13.5h.01M10 13.5h.01M13.5 13.5h.01M17 13.5h.01M8 16h8"/></svg>',
    mouse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="3" width="8" height="18" rx="4"/><path d="M12 3v6M8.6 9h6.8"/></svg>',
    ram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="9" rx="1.5"/><path d="M6 15v3M10 15v3M14 15v3M18 15v3"/><path d="M6.5 9.5h3M11 9.5h2.5M15.5 9.5h2"/></svg>',
    disk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01M10 16h.01"/></svg>',
    ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>',
  };

  function viewHub(q) {
    q = q || {};
    const total = CATS.reduce((s, c) => s + LADDERS[c].items.length, 0);
    const acts = [
      { k: 'search', t: '查型号参数', d: `全站${CATS.length}榜即时搜索，含完整规格`, href: '#/cpu', c: '#2563eb', focus: true },
      { k: 'compare', t: '型号对比', d: '最多 3 个型号逐项分胜负', href: '#/compare/cpu', c: '#0f766e' },
      { k: 'build', t: '模拟装机', d: '按预算自动出配置单，逐项校验兼容', href: '#/build', c: '#dc2626' },
      { k: 'card', t: '生成天梯图', d: '把任一榜单画成竖图，带水印可分享', href: '#/cpu?gen=1', c: '#d85a30' },
      { k: 'tool', t: '性能工具', d: `${TOOLS.length} 款官方渠道直达`, href: '#/tools', c: '#7c3aed' },
    ];
    app.innerHTML =
      `<section class="hero">
         <h1>选硬件，先看数据。</h1>
         <p class="hero-desc">硬件天梯榜 · 型号验机清单 · 一键生成分享图。数据驱动的选购与验机参考 —— 型号页里还有该型号的逐项核验判据，买二手先照着过一遍。</p>
       </section>
       <div class="act-grid">${acts.map(a => `
         <a class="act-card" href="${a.href}" style="--ac:${a.c}"${a.focus ? ' data-focus' : ''}>
           <span class="act-ico">${ICON[a.k]}</span>
           <span class="act-t">${a.t}</span>
           <span class="act-d">${a.d}</span>
         </a>`).join('')}</div>
       <section class="qs-section">
         <div class="qs-box">
           <span class="qs-ico">${ICON.search}</span>
           <input id="qs" class="input-base qs-input" type="search" placeholder="输入型号，全站${CATS.length}榜即时搜索（试试 9950X3D / RTX 5090 / DDR5-6000）" autocomplete="off">
           <div id="qsRes" class="qs-res"></div>
         </div>
       </section>
       <div class="h2 hub-h2">天梯榜</div>
       <div class="hub-grid">${CATS.map(c => {
        const l = LADDERS[c];
        const top = [...l.items].sort((a, b) => b.score - a.score)[0];
        const years = l.items.map(x => x.year);
        return `<a class="hub-card" href="#/${c}" style="--accent:${l.accent || '#2563eb'}">
            <div class="hub-badge">${l.badge || l.short}</div>
            <div class="hub-body">
              <div class="hub-card-name"><span class="hub-ico" aria-hidden="true">${LADDER_ICONS[c] || ''}</span><span class="hub-card-title">${l.name}</span><span class="hub-card-count">${l.items.length} 项</span></div>
              <div class="hub-card-desc">${l.desc}</div>
              <div class="hub-card-years">${Math.min(...years)}–${Math.max(...years)} 年</div>
            </div>
            <div class="hub-card-top"><span>榜首 <b>${top.name}</b></span><span class="hub-top-score">${fmt(top.score)}${l.unit}</span></div>
          </a>`;
      }).join('')}
       </div>
       <div class="hub-strip">
         <span class="hub-total">全站收录 <b>${total}</b> 项硬件数据${(window.LIVE_STAMP && window.LIVE_STAMP) ? ` · 分值同步于 ${window.LIVE_STAMP}` : ''}</span>
       </div>`;

    const qs = document.getElementById('qs');
    const res = document.getElementById('qsRes');
    let t;
    // 归一化：小写 + 去空格/连字符，让 "rtx5090" 命中 "GeForce RTX 5090"
    const norm = s => String(s || '').toLowerCase().replace(/[\s-]+/g, '');
    const runSearch = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const kw = norm(qs.value);
        if (!kw) { res.innerHTML = ''; res.classList.remove('on'); return; }
        const hits = [];
        CATS.forEach(c => {
          LADDERS[c].items.forEach(it => {
            const nName = norm(it.name), nBrand = norm(it.brand);
            // 型号名命中优先于品牌词命中
            const head = nName.startsWith(kw) ? 0 : nName.includes(kw) ? 1 : nBrand.includes(kw) ? 2 : -1;
            if (head >= 0) hits.push({ cat: c, it, head });
          });
        });
        hits.sort((a, b) => a.head - b.head || b.it.score - a.it.score);
        const top = hits.slice(0, 10);
        res.innerHTML = top.length ? top.map(h => {
          const l = LADDERS[h.cat];
          return `<a class="qs-item" href="#/${h.cat}/${enc(h.it.name)}">
            <span class="qs-badge" style="background:${l.accent || '#2563eb'}">${l.short}</span>
            <span class="qs-name">${esc(h.it.name)}</span>
            <span class="qs-score">${fmt(h.it.score)}${l.unit}</span>
          </a>`;
        }).join('') + (hits.length > 10 ? `<p class="qs-more">还有 ${hits.length - 10} 个匹配，继续输入可缩小范围</p>` : '')
          : '<p class="qs-empty">没有匹配的型号，换个关键词试试</p>';
        res.classList.add('on');
      }, 120);
    };
    qs.oninput = runSearch;
    if (q.q) { qs.value = q.q; runSearch(); }
    qs.onkeydown = e => {
      if (e.key === 'Enter') {
        const first = res.querySelector('.qs-item');
        if (first) location.hash = first.getAttribute('href');
      }
    };
    qsResEl = res;
    // 「查型号参数」入口卡：点击聚焦搜索框而不是跳转
    const searchAct = document.querySelector('.act-card[data-focus]');
    if (searchAct) searchAct.addEventListener('click', e => {
      e.preventDefault();
      qs.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => qs.focus(), 350);
    });
  }
  // 点击页面空白处收起搜索结果（只注册一次，避免重复监听）
  let qsResEl = null;
  document.addEventListener('click', e => {
    if (qsResEl && !e.target.closest('.qs-box')) qsResEl.classList.remove('on');
  });

  // ---- 悬浮对比条 ----
  function updateTray(cat) {
    if (!cat || !LADDERS[cat]) { tray.hidden = true; return; }
    const sel = getCmp(cat);
    if (sel.length === 0 || location.hash.startsWith('#/compare')) { tray.hidden = true; return; }
    tray.hidden = false;
    tray.innerHTML = '';
    sel.forEach(name => {
      const x = document.createElement('span');
      x.className = 'chip-x';
      x.textContent = name + ' ×';
      x.onclick = () => { setCmp(cat, getCmp(cat).filter(n => n !== name)); updateTray(cat); route(); };
      tray.appendChild(x);
    });
    const clear = document.createElement('button');
    clear.className = 'clear'; clear.textContent = '清空';
    clear.onclick = () => { setCmp(cat, []); updateTray(cat); route(); };
    tray.appendChild(clear);
    const go = document.createElement('button');
    go.className = 'go'; go.textContent = '开始对比';
    go.disabled = sel.length < 2;
    go.onclick = () => { location.hash = '#/compare/' + cat; };
    tray.appendChild(go);
  }

  // ---- 验机指南聚合页 ----
  function viewChecks() {
    const riskText = { high: '必查', mid: '建议', low: '进阶' };
    const checkCats = CATS.filter(c => (CHECKS[c] || []).length);
    const allChecks = checkCats.flatMap(c => CHECKS[c]);
    const rc = { high: 0, mid: 0, low: 0 };
    allChecks.forEach(x => { rc[x.risk] = (rc[x.risk] || 0) + 1; });
    const FLOW = [
      { t: '收货时 · 验外观', d: '当面签收，全程录像开箱。查外包装封条是否二次粘贴、机身外观有无磕碰划痕、螺丝孔与接口是否有使用痕迹。有异常当场拒收，别签"已验货"。' },
      { t: '首次开机 · 核配置', d: '开机进 BIOS 或用 CPU-Z / GPU-Z 核对配置是否与描述一致；CrystalDiskInfo 查硬盘通电次数与写入量，判断是否为翻新或高使用量二手机。' },
      { t: '压力测试 · 验稳定', d: '烤机 30 分钟以上（Prime95 / FurMark）看温度曲线与是否会降频、蓝屏、花屏；内存跑 MemTest86 四轮，过不了任何一轮都别收。' },
      { t: '深度核验 · 留凭证', d: '序列号去官网查保修状态与激活日期；跑分（Cinebench / 3DMark）对比天梯榜是否达到应有水准；聊天记录截图保留交易凭证，出问题好维权。' },
    ];
    app.innerHTML =
      `<div class="h2">二手验机指南</div>
       <p class="h2-sub">${checkCats.length} 类部件 · ${allChecks.length} 条核验判据。买二手先照着过一遍；每个型号详情页还会自动提示与该型号匹配的专项检查。</p>
       <div class="chk-legend">
         <span><i class="risk-dot risk-high"></i>必查 ${rc.high} 条 — 踩坑重灾区，逐条过</span>
         <span><i class="risk-dot risk-mid"></i>建议 ${rc.mid} 条 — 影响体验，值得花十分钟</span>
         <span><i class="risk-dot risk-low"></i>进阶 ${rc.low} 条 — 有设备 / 经验再做</span>
         <span class="chk-legend-count">共 ${allChecks.length} 条 · 红点越多越优先</span>
       </div>
       <div class="score-section chk-flow-sec">
         <h3><i class="cat-dot" style="background:#d85a30"></i>通用验机流程 <span class="tool-count">四步走</span></h3>
         <div class="chk-flow">${FLOW.map((s, i) => `
           <div class="chk-step">
             <span class="chk-step-n">${i + 1}</span>
             <div class="chk-step-body"><b>${s.t}</b><p>${s.d}</p></div>
           </div>`).join('')}</div>
         <p class="chk-flow-tip">流程里用到的工具在 <a href="#/tools">性能工具库</a> 均可直达官方下载；各部件的专项判据见下方分类清单。</p>
       </div>
       ${checkCats.map(c => {
        const l = LADDERS[c], cs = CHECKS[c] || [];
        if (!cs.length) return '';
        return `<div class="score-section" style="--fl:${l.accent}">
          <h3><i class="cat-dot" style="background:${l.accent}"></i>${l.name}验机 <span class="tool-count">${cs.length} 条</span>
            <a class="chk-go" href="#/${c}">进入${l.short}榜 →</a></h3>
          <div class="check-card">
            ${cs.map(x => `<div class="check-row">
              <span><i class="risk-dot risk-${x.risk}"></i>${x.title} <em class="chk-tag">${riskText[x.risk] || '建议'}</em></span>
              <span class="check-tool">${x.tool}</span>
              <span class="chk-signal"><b class="ok">正常</b> ${x.ok}<br><b class="bad">异常</b> ${x.bad}</span>
            </div>`).join('')}
          </div>
        </div>`;
      }).join('')}`;
  }

  // ---- 显存部署计算器 ----
  function viewCalc() {
    const QUANT = [
      { k: 'fp16', label: 'FP16 / BF16', bpw: 16 },
      { k: 'q8', label: 'Q8 / INT8', bpw: 8.5 },
      { k: 'q6', label: 'Q6_K', bpw: 6.6 },
      { k: 'q5', label: 'Q5_K_M', bpw: 5.7 },
      { k: 'q4', label: 'Q4_K_M', bpw: 4.8 },
      { k: 'q3', label: 'Q3_K_M', bpw: 3.9 },
      { k: 'q2', label: 'Q2_K', bpw: 2.6 },
    ];
    const CTX = [2048, 8192, 32768, 131072];
    const KVP = [
      { k: 'gqa', label: 'GQA（Llama / Qwen 近代模型）', mb: 0.25 },
      { k: 'mha', label: 'MHA（旧架构稠密模型）', mb: 1.0 },
      { k: 'mla', label: 'MLA（DeepSeek V3 / R1）', mb: 0.07 },
      { k: 'skip', label: '忽略 KV（仅估权重）', mb: 0 },
    ];
    const PRESETS = [
      { label: 'Qwen3-8B', p: 8, kv: 'gqa' },
      { label: 'Qwen3-32B', p: 32, kv: 'gqa' },
      { label: 'gpt-oss-120B', p: 120, kv: 'gqa' },
      { label: 'Llama-3-70B', p: 70, kv: 'gqa' },
      { label: 'Qwen3-235B（MoE）', p: 235, kv: 'gqa' },
      { label: 'DeepSeek-R1（满血）', p: 671, kv: 'mla' },
      { label: 'GLM-4.7', p: 355, kv: 'gqa' },
    ];
    const cards = LADDERS.ai.items
      .map(x => ({ name: x.name, vram: ((x.m || []).find(s => s[0] === '显存') || [])[2] || 0, score: x.score }))
      .filter(x => x.vram > 0).sort((a, b) => b.score - a.score);
    app.innerHTML =
      `<div class="h2">显存部署计算器</div>
       <p class="h2-sub">本地跑大模型要多少显存？参数量 × 量化位宽 + KV 缓存粗算，并从「算力天梯」里列出放得下的卡。结果为静态估算，实际以框架实测为准。</p>
       <div class="calc-layout">
         <div class="calc-side">
           <div class="pick-row"><label class="pick-label">模型参数量（B）</label>
             <input id="calcP" class="input-base" type="number" min="0.1" step="0.5" value="7">
             <div class="pick-chips" id="calcPresets">${PRESETS.map(p => `<button class="chip-mini" data-p="${p.p}" data-kv="${p.kv}">${p.label}</button>`).join('')}</div>
           </div>
           <div class="pick-row"><label class="pick-label">量化位宽</label>
             <div class="pick-chips" id="calcQ">${QUANT.map((q, i) => `<button class="chip-mini${i === 4 ? ' on' : ''}" data-bpw="${q.bpw}">${q.label}</button>`).join('')}</div>
           </div>
           <div class="pick-row"><label class="pick-label">上下文长度</label>
             <div class="pick-chips" id="calcCtx">${CTX.map((v, i) => `<button class="chip-mini${v === 8192 ? ' on' : ''}" data-ctx="${v}">${v >= 1024 ? v / 1024 + 'K' : v}</button>`).join('')}</div>
           </div>
           <div class="pick-row"><label class="pick-label">KV 架构</label>
             <div class="pick-chips" id="calcKv">${KVP.map((k, i) => `<button class="chip-mini${k.k === 'gqa' ? ' on' : ''}" data-mb="${k.mb}">${k.label}</button>`).join('')}</div>
           </div>
           <div class="pick-tip">估算公式：权重 ≈ 参数量 × 位宽÷8；KV ≈ 每 token 0.25 MB（GQA 经验值）× 上下文；另留 ~1.5 GB 运行开销。多卡部署时显存不可简单相加（有通信开销）。</div>
         </div>
         <div class="calc-out" id="calcOut" aria-live="polite"></div>
       </div>
       <div class="score-section calc-scene-sec">
         <h3><i class="cat-dot" style="background:#7c3aed"></i>典型场景速查 <span class="tool-count">按需求对号入座</span></h3>
         <div class="tbl-scroll"><table class="about-table calc-scene">
           <tr><th>场景</th><th>模型规模</th><th>量化</th><th>上下文</th><th>显存需求</th><th>参考显卡</th></tr>
           <tr><td>本地日常聊天</td><td>7–8B</td><td>Q4</td><td>8K</td><td>≈ 8.5 GB</td><td>12G 单卡（RTX 3060 12G / 4060 Ti 16G）</td></tr>
           <tr><td>写作与中等代码</td><td>32B</td><td>Q4</td><td>8K</td><td>≈ 23 GB</td><td>24G 单卡（RTX 4090 / 3090）</td></tr>
           <tr><td>本地生产力推理</td><td>70B</td><td>Q4</td><td>8K</td><td>≈ 46 GB</td><td>双卡 2×24G 或 48G 专业卡</td></tr>
           <tr><td>视觉多模态理解</td><td>7–32B VL</td><td>Q4</td><td>8K</td><td>8–24 GB</td><td>12–24G 单卡</td></tr>
           <tr><td>满血 DeepSeek-R1</td><td>671B（MLA）</td><td>Q4</td><td>32K</td><td>≈ 410 GB</td><td>云端 API / 多卡服务器</td></tr>
         </table></div>
         <p class="chk-flow-tip">显存需求与上方计算器同一口径（权重 + KV + 开销）；追求长上下文时 KV 缓存会显著膨胀，先在计算器里把上下文拉高试一遍再决定买卡。</p>
       </div>`;
    const st = { bpw: 4.8, ctx: 8192, kvmb: 0.25 };
    const out = document.getElementById('calcOut');
    function render() {
      const p = parseFloat(document.getElementById('calcP').value) || 0;
      const wGB = p * st.bpw / 8;
      const kvGB = st.kvmb ? st.ctx * st.kvmb / 1024 : 0;
      const total = wGB + kvGB + (p > 0 ? 1.5 : 0);
      const fitAll = cards.filter(c => c.vram >= total * 1.02).sort((a, b) => a.vram - b.vram || b.score - a.score);
      const fit = fitAll.slice(0, 6);
      const single = fitAll.length;
      const two = cards.filter(c => c.vram * 2 >= total * 1.12 && c.vram < total * 1.02).slice(0, 3);
      const verdict = p <= 0 ? '' : single > 0
        ? '<span class="calc-verdict calc-verdict--ok">✓ 单卡可跑 · 已按「显存最小够用」排序</span>'
        : two.length > 0
          ? '<span class="calc-verdict calc-verdict--dual">△ 单卡放不下 · 双卡可行</span>'
          : '<span class="calc-verdict calc-verdict--none">✕ 现有算力卡放不下 · 降位宽或缩短上下文</span>';
      const bar = (gb, cap) => `<i class="calc-fitbar"><u style="width:${Math.min(100, Math.round(gb / cap * 100))}%;background:${gb / cap < 1.15 ? '#f59e0b' : '#16a34a'}"></u></i>`;
      out.innerHTML =
        `<div class="calc-total"><span class="calc-num">${total.toFixed(1)}</span> GB <span class="calc-cap">建议显存</span>
           <div class="calc-tiles">
             <span class="calc-tile">权重 <b>${wGB.toFixed(1)}</b> GB</span>
             <span class="calc-tile">KV 缓存 <b>${kvGB.toFixed(1)}</b> GB</span>
             <span class="calc-tile">运行开销 <b>1.5</b> GB</span>
           </div></div>
         ${verdict}
         ${p <= 0 ? '<p class="status">请输入参数量</p>' : `
         <div class="calc-sec"><h4>单卡放得下（${single} 款）</h4>
           ${fit.length ? fit.map(c => `<a class="calc-card" href="#/ai/${enc(c.name)}"><span class="calc-card-line"><b>${c.name}</b><span>${c.vram} GB · ${fmt(c.score)} 分</span></span>${bar(c.vram, total)}</a>`).join('') : '<p class="calc-none">单卡没有 —— 看双卡方案或换更低位宽量化</p>'}
         </div>
         ${two.length ? `<div class="calc-sec"><h4>双卡可行（显存 × 2）</h4>${two.map(c => `<a class="calc-card calc-card--2" href="#/ai/${enc(c.name)}"><span class="calc-card-line"><b>${c.name} × 2</b><span>${c.vram} GB × 2 · ${fmt(c.score)} 分</span></span>${bar(c.vram * 2, total)}</a>`).join('')}</div>` : ''}`}
         <p class="calc-note">推荐按「显存最小够用」排序（买对不买贵）；同容量下吞吐分越高 token 速度越快，选卡再看「显存带宽」列。</p>`;
    }
    document.getElementById('calcP').oninput = render;
    const bind = (id, key, attr) => {
      document.getElementById(id).addEventListener('click', e => {
        const b = e.target.closest('.chip-mini');
        if (!b) return;
        document.querySelectorAll(`#${id} .chip-mini`).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        st[key] = parseFloat(b.dataset[attr]);
        render();
      });
    };
    bind('calcQ', 'bpw', 'bpw');
    bind('calcCtx', 'ctx', 'ctx');
    bind('calcKv', 'kvmb', 'mb');
    document.getElementById('calcPresets').addEventListener('click', e => {
      const b = e.target.closest('.chip-mini');
      if (!b) return;
      document.getElementById('calcP').value = b.dataset.p;
      document.querySelectorAll('#calcKv .chip-mini').forEach(x => x.classList.remove('on'));
      const kvBtn = document.querySelector(`#calcKv .chip-mini[data-mb="${KVP.find(k => k.k === b.dataset.kv)?.mb}"]`);
      if (kvBtn) { kvBtn.classList.add('on'); st.kvmb = parseFloat(kvBtn.dataset.mb); }
      render();
    });
    render();
  }

  // ---- 模拟装机（配置单 + 兼容性校验）----
  // 装机池 = 各榜有参考价的条目（没有流通价撑不起预算方案）；电源/机箱/散热无数据，只给瓦数与预留提示
  function viewBuild(q) {
    const PRICE = window.PRICE || {};
    const BUILD_KEY = 'cpuzz_build_v1';
    const st = { budget: 6000, use: 'bal', picks: {} };
    try { Object.assign(st, JSON.parse(localStorage.getItem(BUILD_KEY)) || {}); } catch { /* 忽略坏档 */ }

    const pool = {};
    for (const cat of ['cpu', 'mb', 'ram', 'gpu', 'disk']) {
      pool[cat] = LADDERS[cat].items
        .filter(i => PRICE[cat] && PRICE[cat][i.name] != null)
        // 数据中心 / 工作站卡（NVIDIA A10/A100/RTX A6000 级）不进消费级装机池
        .filter(i => cat !== 'gpu' || (/GeForce|Radeon|Arc/i.test(i.name) || /^RTX \d{3,4}/i.test(i.name)))
        .map(i => ({ name: i.name, brand: i.brand, score: i.score, price: PRICE[cat][i.name], m: i.m }));
    }
    // 装机三大件（电源/散热/机箱）——规格为物理属性不过期，价格见 GEAR_STAMP 行情
    const GEAR_STAMP = window.GEAR_STAMP || '';
    for (const cat of ['psu', 'cooler', 'case']) {
      pool[cat] = (window.GEAR && window.GEAR[cat] || []).map(x => ({
        name: x.name, brand: x.name.split(' ')[0], price: x.price,
        score: x.watt || x.tdp || null, note: x.note, fit: x.fit, m: [],
      }));
    }
    const GEAR_CATS = ['psu', 'cooler', 'case'];
    // 主板板型归一化（数据里有 ATX / Micro ATX / Mini ITX / E-ATX / SSI-CEE 等写法）
    const formOf = s => {
      const v = String(s || '').trim();
      if (/micro/i.test(v)) return 'M-ATX';
      if (/mini/i.test(v)) return 'ITX';
      if (/E-?ATX/i.test(v)) return 'E-ATX';
      return v.replace(/\s*12×10 in/, '');
    };
    const poolName = new Map(); for (const c in pool) pool[c].forEach(i => poolName.set(c + '|' + i.name, i));
    const itemOf = (cat, name) => poolName.get(cat + '|' + name);
    // 三大件就近选型（quota=目标价，filter=规格硬条件），computePlan 与 fillGear 共用
    const pickGear = (cat, filter, quota) => {
      const list = pool[cat].filter(filter);
      if (!list.length) return null;
      return list.slice().sort((a, b) => Math.abs(a.price - quota) - Math.abs(b.price - quota) || a.price - b.price)[0];
    };
    const spec = (i, k) => (i && (i.m.find(m => m[0] === k) || [])[1]) || '';
    const specN = (i, k) => (i && (i.m.find(m => m[0] === k) || [])[2]);
    const socketOf = s => { const m = String(s || '').match(/AM[45]|LGA\s?\d{3,4}/); return m ? m[0].replace(/\s/g, '') : null; };
    const ddrOf = s => { const m = String(s || '').match(/DDR[345]/); return m ? m[0] : null; };
    const freqOf = s => { const m = String(s || '').match(/(\d{4,5})/); return m ? +m[1] : null; };
    const pcieGen = s => { const m = String(s || '').match(/PCIe\s?(\d)/); return m ? +m[1] : null; };
    const pctOf = (cat, score) => {
      const arr = LADDERS[cat].items.map(i => i.score).sort((a, b) => a - b);
      const lo = arr.findIndex(v => v >= score);
      return lo < 0 ? 1 : lo / (arr.length - 1);
    };
    const RAM_PLATFORMS = new Set(['通用', '全平台']);
    const ramFitsCpu = (ram, cpuSock) => {
      const p = String(spec(ram, '平台'));
      if (RAM_PLATFORMS.has(p) || /通用/.test(p)) return true;
      return cpuSock && p.includes(cpuSock);
    };

    // 用途 → 五大件在「可分配预算（总预算 × 0.85，余下留给电源/机箱/散热/外设）」里的占比
    const RATIOS = {
      bal: { label: '均衡', cpu: .28, gpu: .42, mb: .12, ram: .10, disk: .08 },
      game: { label: '游戏向', cpu: .22, gpu: .48, mb: .11, ram: .09, disk: .10 },
      prod: { label: '生产力向', cpu: .35, gpu: .30, mb: .13, ram: .14, disk: .08 },
    };

    // 自动生成：cpu 固定 → gpu → mb(插槽匹配) → ram(代数+平台匹配) → disk。
    // computePlan 纯函数（不动 st），autoPick 与三方案对比共用
    function computePlan(use, budget) {
      const b = Math.max(0, budget) * 0.85;
      const r = RATIOS[use] || RATIOS.bal;
      const q = k => b * r[k];
      // 内存/硬盘同价位性能差异大：配额 ±40% 内直接挑性能最高；其余品类按价格邻近
      const near = (cat, quota, filter) => {
        const list = pool[cat].filter(filter || (() => true));
        if (!list.length) return null;
        const inRange = list.filter(x => x.price >= quota * 0.6 && x.price <= quota * 1.4);
        const cmp = (cat === 'ram' || cat === 'disk') && inRange.length
          ? (a, b) => b.score - a.score
          : (a, b) => Math.abs(a.price - quota) - Math.abs(b.price - quota) || b.score - a.score;
        return ((cat === 'ram' || cat === 'disk') && inRange.length ? inRange : list).slice().sort(cmp)[0];
      };
      const cpu = near('cpu', q('cpu'));
      if (!cpu) return null;
      const gpu = near('gpu', q('gpu'));
      const sock = socketOf(spec(cpu, '接口'));
      const mb = near('mb', q('mb'), x => socketOf(spec(x, 'CPU插槽')) === sock) || near('mb', q('mb'));
      const ddr = ddrOf(spec(mb, '内存支持')) || 'DDR5';
      const ram = near('ram', q('ram'), x => ddrOf(x.name) === ddr && ramFitsCpu(x, sock))
        || near('ram', q('ram'), x => ddrOf(x.name) === ddr)
        || near('ram', q('ram'));
      // 装机默认 SSD（NVMe 优先），预算实在低才回落机械盘
      const disk = near('disk', q('disk'), x => /SSD/i.test(spec(x, '类型'))) || near('disk', q('disk'));
      // 三大件从剩余 15% 里扣（电源 50% / 散热 28% / 机箱 22%，另留 ~6% 给外设）
      const ct = specN(cpu, 'TDP') || 0, gt = specN(gpu, 'TDP') || 0;
      const needWatt = Math.ceil((ct + gt + 180) * 1.4 / 50) * 50;
      const gq = Math.max(0, budget) * 0.15;
      const psu = pickGear('psu', x => x.score >= needWatt, gq * 0.5) || pickGear('psu', () => true, gq * 0.5);
      const cooler = pickGear('cooler', x => x.score >= ct, gq * 0.28) || pickGear('cooler', () => true, gq * 0.28);
      const form = formOf(spec(mb, '板型'));
      const kase = pickGear('case', x => x.fit.includes(form), gq * 0.22) || pickGear('case', () => true, gq * 0.22);
      return { cpu: cpu.name, gpu: gpu && gpu.name, mb: mb.name, ram: ram && ram.name, disk: disk && disk.name,
        psu: psu && psu.name, cooler: cooler && cooler.name, case: kase && kase.name };
    }
    function autoPick() {
      st.picks = computePlan(st.use, st.budget);
      st.manual = false; // 自动单可被预算/用途芯片直接重算覆盖
      save();
    }
    // 老档位补三大件：只填缺失项，不动用户已手选部件
    function fillGear(picks) {
      if (!picks || !picks.cpu) return;
      const cpu = itemOf('cpu', picks.cpu), gpu = itemOf('gpu', picks.gpu), mb = itemOf('mb', picks.mb);
      const ct = specN(cpu, 'TDP') || 0, gt = specN(gpu, 'TDP') || 0;
      const needWatt = Math.ceil((ct + gt + 180) * 1.4 / 50) * 50;
      const gq = Math.max(0, st.budget) * 0.15;
      if (!picks.psu) { const x = pickGear('psu', v => v.score >= needWatt, gq * 0.5) || pickGear('psu', () => true, gq * 0.5); if (x) picks.psu = x.name; }
      if (!picks.cooler && cpu) { const x = pickGear('cooler', v => v.score >= ct, gq * 0.28) || pickGear('cooler', () => true, gq * 0.28); if (x) picks.cooler = x.name; }
      if (!picks.case && mb) { const form = formOf(spec(mb, '板型')); const x = pickGear('case', v => v.fit.includes(form), gq * 0.22) || pickGear('case', () => true, gq * 0.22); if (x) picks.case = x.name; }
    }
    fillGear(st.picks);
    const save = () => localStorage.setItem(BUILD_KEY, JSON.stringify(st));

    // 兼容性校验 + 功耗 + 总价（picks 可传入对比方案的临时配置）
    function analyze(picksArg) {
      const p = picksArg || st.picks;
      const cpu = itemOf('cpu', p.cpu), mb = itemOf('mb', p.mb), ram = itemOf('ram', p.ram),
        gpu = itemOf('gpu', p.gpu), disk = itemOf('disk', p.disk),
        psu = itemOf('psu', p.psu), cooler = itemOf('cooler', p.cooler), kase = itemOf('case', p.case);
      const checks = [];
      const ok = (label, note) => checks.push({ level: 'ok', label, note });
      const warn = (label, note) => checks.push({ level: 'warn', label, note });
      const bad = (label, note) => checks.push({ level: 'bad', label, note });
      const sockC = socketOf(cpu && spec(cpu, '接口')), sockM = socketOf(mb && spec(mb, 'CPU插槽'));
      if (cpu && mb) {
        if (sockC && sockM && sockC === sockM) ok(`插槽匹配 ${sockC}`, 'CPU 可直装此主板');
        else bad(`插槽不匹配（CPU ${sockC || '?'} vs 主板 ${sockM || '?'}）`, '换主板或换 CPU，否则装不上');
      }
      if (mb && ram) {
        const ddrM = ddrOf(spec(mb, '内存支持')), ddrR = ddrOf(ram.name);
        if (ddrM && ddrR && ddrM === ddrR) ok(`内存代数 ${ddrR}`, `主板内存支持：${spec(mb, '内存支持')}`);
        else bad(`内存代数不匹配（内存 ${ddrR || '?'} vs 主板 ${ddrM || '?'}）`, '内存与主板插槽物理不兼容');
        const freq = freqOf(ram.name), cap = specN(mb, '内存支持');
        if (freq && cap && freq > cap) warn(`内存 ${freq} MT/s 超主板标称上限 ${cap}`, '需 BIOS 更新开 XMP/EXPO，实际频率可能回落');
        else if (freq && cap) ok(`内存频率 ${freq} ≤ 主板上限 ${cap}`, '频率余量正常');
        // 内存槽数（「内存支持」字段形如 "4 × DDR5-6400"，首数字为槽数）；套条口径固定 2 条
        const slots = (String(spec(mb, '内存支持') || '').match(/(\d+)\s*[×x]/) || [])[1];
        if (slots) {
          const n = +slots;
          if (n >= 2) ok(`内存插槽 × ${n}`, '双条套条可组双通道' + (n > 2 ? `，还剩 ${n - 2} 槽可扩展` : '，插满无扩展空间'));
          else warn('主板仅 1 条内存槽', '套条无法安装，双通道性能损失一半');
        }
        const fits = ramFitsCpu(ram, sockC);
        if (!fits && !/EPYC|Xeon|FP8|移动|轻薄本|SP5|LGA4677|LGA3647|LGA4189/.test(spec(ram, '平台')))
          warn('内存平台未标明支持该插槽', '建议核对主板厂商 QVL 内存兼容列表');
        else if (!fits) bad('内存平台与 CPU 平台不匹配', '服务器/移动平台内存不能用于该桌面平台');
      }
      if (gpu && mb) {
        const gG = pcieGen(spec(gpu, '接口')), mG = pcieGen(spec(mb, 'PCIe 标准'));
        if (gG && mG && gG > mG) warn(`显卡 PCIe ${gG}.0 高于主板 PCIe ${mG}.0`, `显卡会降级跑在 PCIe ${mG}.0 x16，性能损失通常 <3%`);
        else if (gG && mG) ok(`PCIe ${gG}.0 显卡插 PCIe ${mG}.0 板`, '向下兼容，带宽无损');
      }
      let watt = null;
      if (cpu || gpu) {
        const ct = specN(cpu, 'TDP') || 0, gt = specN(gpu, 'TDP') || 0;
        watt = Math.ceil((ct + gt + 180) * 1.4 / 50) * 50;
        if (psu) {
          if (psu.score >= watt) ok(`电源 ${psu.score} W ≥ 建议 ${watt} W`, `余量 ${(psu.score / watt * 100).toFixed(0)}%（已含 ×1.4）· ${psu.note}`);
          else bad(`电源 ${psu.score} W 低于建议 ${watt} W`, '高负载可能触发过载保护或关机，换更大瓦数');
        } else if (p.psu !== undefined && p.psu !== '') {
          warn('所选电源型号不在本站数据集', '建议自行核对额定瓦数 ≥ 建议值');
        } else {
          warn(`未选电源（建议 ≥ ${watt} W）`, `CPU ${ct} W + 显卡 ${gt} W + 平台 ≈180 W，×1.4 余量后取整`);
        }
        // 散热压制能力
        if (cooler && cpu && ct) {
          if (cooler.score >= ct * 1.25) ok(`散热压制 ${cooler.score} W ≥ CPU ${ct} W`, `${cooler.note}，余量充足`);
          else if (cooler.score >= ct) warn(`散热压制 ${cooler.score} W 略紧（CPU ${ct} W）`, '高负载可能撞温度墙降频，建议上 360 水冷或旗舰双塔');
          else bad(`散热压制 ${cooler.score} W 不够 CPU ${ct} W`, '会持续撞温度墙，必须换更强散热');
        } else if (cpu && ct >= 120) {
          warn(`未选散热器（CPU ${ct} W 需 ≥ ${ct * 1.25 | 0} W 压制）`, '按 CPU TDP 的 1.25 倍以上选型');
        }
        // 机箱板型兼容
        if (kase && mb) {
          const form = formOf(spec(mb, '板型'));
          if (kase.fit.includes(form)) ok(`机箱兼容 ${form} 主板`, kase.note);
          else bad(`机箱不兼容 ${form} 主板（支持 ${kase.fit.join(' / ')}）`, '换大板型机箱或换小主板');
        } else if (mb && !kase) {
          warn(`未选机箱（主板 ${formOf(spec(mb, '板型'))}）`, '按主板板型选择机箱');
        }
      }
      if (cpu && gpu) {
        const pc = pctOf('cpu', cpu.score), pg = pctOf('gpu', gpu.score);
        if (pc - pg > 0.4) warn('CPU 明显强于显卡', '游戏场景显卡会是瓶颈，游戏向建议把预算向显卡倾斜');
        else if (pg - pc > 0.4) warn('显卡明显强于 CPU', '高刷游戏 CPU 可能拖帧；生产力向则无碍');
        else ok('CPU / 显卡段位均衡', '相对排名接近，无明显瓶颈');
      }
      if (cpu && mb && sockC && sockM && sockC === sockM && cpu.year && mb.year && cpu.year - mb.year >= 3)
        warn(`主板（${mb.year} 年）早于 CPU（${cpu.year} 年）`, '老主板带新 CPU 首次点亮可能需刷新 BIOS；支持 BIOS Flashback 的板可无 CPU 刷写');
      // NVMe 盘才需要 M.2；SATA 盘走 SATA 口无需检查（字段名是「M.2 接口」，值是数量，别拿值匹配字面量）
      if (disk && /SSD/i.test(spec(disk, '类型') || '')) {
        const m2n = mb ? specN(mb, 'M.2 接口') : null;
        if (/PCIe/i.test(spec(disk, '接口') || '')) {
          if (m2n >= 1) ok(`主板 M.2 接口 × ${m2n}`, 'NVMe SSD 直插' + (m2n > 1 ? '，还有余量加盘' : ''));
          else if (m2n === 0) bad('主板无 M.2 接口', 'NVMe SSD 需 PCIe 转接卡，建议换带 M.2 的主板');
          else if (mb) warn('主板未标出 M.2 接口数量', 'NVMe SSD 可能需要转接卡，建议核对规格页');
        } else if (mb) ok('SATA 盘走 SATA 接口', '不受 M.2 数量限制');
      }
      const rows = [['cpu', cpu], ['gpu', gpu], ['mb', mb], ['ram', ram], ['disk', disk], ['psu', psu], ['cooler', cooler], ['case', kase]];
      const total = rows.reduce((s, [c, it]) => s + (it ? it.price : 0), 0);
      return { cpu, mb, ram, gpu, disk, psu, cooler, case: kase, checks, watt, total, rows };
    }

    const LABEL = { cpu: 'CPU', gpu: '显卡', mb: '主板', ram: '内存', disk: '硬盘', psu: '电源', cooler: '散热', case: '机箱' };
    const UNIT = { cpu: '分', gpu: '分', mb: '分', ram: '分', disk: '分' };
    const SCORE_LABEL = { cpu: 'PassMark', gpu: 'PassMark', mb: '综合分', ram: '带宽 GB/s', disk: 'PassMark', psu: 'W 额定', cooler: 'W 压制' };

    app.innerHTML =
      `<div class="h2">模拟装机</div>
       <p class="h2-sub">按预算自动生成配置单并逐项校验兼容性（插槽 / 内存代数与频率 / PCIe 代差 / 电源瓦数 / CPU-显卡瓶颈）。价格为参考行情，型号可手动更换，换完校验会实时重算。</p>
       <div class="calc-layout">
         <div class="calc-side">
           <div class="pick-row"><label class="pick-label">整机预算（¥）</label>
             <input id="buildB" class="input-base" type="number" min="1000" step="500" value="${st.budget}">
             <div class="pick-chips" id="buildPre">
               ${[4000, 6000, 8000, 12000].map(v => `<button class="chip-mini${v === st.budget ? ' on' : ''}" data-v="${v}">¥${v / 1000}k</button>`).join('')}
             </div>
           </div>
           <div class="pick-row"><label class="pick-label">用途倾向</label>
             <div class="pick-chips" id="buildUse">
               ${Object.entries(RATIOS).map(([k, r]) => `<button class="chip-mini${k === st.use ? ' on' : ''}" data-k="${k}">${r.label}</button>`).join('')}
             </div>
             <div class="pick-tip">游戏向把更多预算给显卡；生产力向（渲染 / 编译 / 多开）给 CPU 和内存；均衡按经典装机比例。剩余 15% 预算自动配电源（50%）/ 散热（28%）/ 机箱（22%），另留约 6% 给外设。</div>
           </div>
           <button id="buildGo" class="chip-mini build-go">⚡ 按预算生成配置单</button>
           <div class="pick-tip">装机池：CPU ${pool.cpu.length} / 显卡 ${pool.gpu.length} / 主板 ${pool.mb.length} / 内存 ${pool.ram.length} / 硬盘 ${pool.disk.length}，三大件规格集：电源 ${pool.psu.length} / 散热 ${pool.cooler.length} / 机箱 ${pool.case.length} 款。电源按建议瓦数就近配，散热按 CPU TDP 选压制能力，机箱按主板板型匹配。</div>
         </div>
         <div class="calc-out build-out" id="buildOut" aria-live="polite"></div>
       </div>`;

    const out = document.getElementById('buildOut');
    function render() {
      const wire = () => out.querySelectorAll('.build-select').forEach(sel => {
        sel.onchange = () => {
          const cat = sel.dataset.cat;
          if (sel.value) st.picks[cat] = sel.value; else delete st.picks[cat];
          st.manual = true; // 手动换过件后，预算/用途芯片只更新高亮，不覆盖手选
          save(); render();
        };
      });
      if (!st.picks.cpu) { out.innerHTML = '<p class="status">← 设定预算后点「生成配置单」，或直接在下面挑型号</p>' + blankTable(); wire(); return; }
      const a = analyze();
      const levelCls = { ok: 'b-ok', warn: 'b-warn', bad: 'b-bad' };
      const levelMark = { ok: '✓', warn: '△', bad: '✕' };
      out.innerHTML =
        `<div class="calc-total"><span class="calc-num">¥${fmt(a.total)}</span><span class="calc-cap">整机参考价合计（含电源散热机箱，不含显示器外设 · 三大件行情 ${GEAR_STAMP}）</span>
           ${a.total > Math.max(0, st.budget) * 0.94 ? `<span class="build-over">已超预算：整机目标 ¥${fmt(st.budget)}（约 6% 留给外设），可在下方换低一档部件</span>` : ''}
         </div>
         <table class="build-tbl">
           ${a.rows.map(([cat, it]) => {
             const opts = pool[cat].slice().sort((x, y) => Math.abs(x.price - (it ? it.price : 0)) - Math.abs(y.price - (it ? it.price : 0)) || (y.score || 0) - (x.score || 0));
             return `<tr>
               <th>${LABEL[cat]}</th>
               <td><select class="build-select" data-cat="${cat}">
                 <option value="" ${it ? '' : 'selected'}>— 未选 —</option>
                 ${opts.map(o => `<option value="${esc(o.name)}" ${o.name === (it && it.name) ? 'selected' : ''}>${esc(o.name)} · ¥${fmt(o.price)}</option>`).join('')}
               </select></td>
               <td class="build-price">${it ? '¥' + fmt(it.price) : '<i>无</i>'}</td>
               <td class="build-score">${it ? (it.score != null ? fmt(it.score) + ' ' + (SCORE_LABEL[cat] || '') : (it.note || '')) : ''}</td>
               <td>${GEAR_CATS.includes(cat) ? `<i style="font-size:11px;color:var(--text-3)">规格集</i>` : `<a class="build-link" href="#/${cat}/${enc(it ? it.name : '')}">详情</a>`}</td>
             </tr>`;
           }).join('')}
         </table>
         <div class="build-checks">
           <h4>兼容性校验</h4>
           ${a.checks.map(c => `<div class="b-row ${levelCls[c.level]}"><span class="b-mark">${levelMark[c.level]}</span><span class="b-label">${esc(c.label)}</span><span class="b-note">${esc(c.note || '')}</span></div>`).join('')}
         </div>
         <div class="build-actions">
           <button id="buildCopy" class="chip-mini">📋 复制配置单</button>
           <button id="buildImg" class="chip-mini">🖼️ 生成分享图</button>
           <button id="buildCmp3" class="chip-mini">⚖️ 三方案对比</button>
           <span class="build-total-hint">三大件为静态规格集（规格不过期、价格 ${GEAR_STAMP} 行情），京东实时价批复后自动接管；总价为参考价，不构成交易依据</span>
         </div>
         <div id="buildCmp3Out"></div>`;
      document.getElementById('buildCopy').onclick = () => {
        const txt = ['【CPUzz 模拟装机单】', `预算 ¥${fmt(st.budget)} · ${RATIOS[st.use].label}`, '',
          ...a.rows.map(([c, it]) => `${LABEL[c]}：${it ? it.name + '（¥' + fmt(it.price) + (it.score != null ? '，' + fmt(it.score) + ' ' + (SCORE_LABEL[c] || '') : '') + '）' : '未选'}`),
          a.watt && !a.psu ? `电源：建议 ≥${a.watt}W` : '', `整机合计：¥${fmt(a.total)}（不含显示器外设）`]
          .filter(Boolean).join('\n');
        navigator.clipboard.writeText(txt).then(() => {
          const b = document.getElementById('buildCopy'); b.textContent = '✓ 已复制'; setTimeout(() => b.textContent = '📋 复制配置单', 1500);
        });
      };
      document.getElementById('buildImg').onclick = () => openShareCard(a);
      document.getElementById('buildCmp3').onclick = () => {
        const box = document.getElementById('buildCmp3Out');
        if (box.dataset.on) { box.innerHTML = ''; box.dataset.on = ''; return; }
        box.dataset.on = '1';
        box.innerHTML = renderCompare3();
        box.querySelectorAll('.plan-use').forEach(b => {
          b.onclick = () => {
            const k = b.dataset.k;
            st.use = k;
            st.picks = computePlan(k, st.budget) || st.picks;
            st.manual = false;
            save(); render();
            document.querySelectorAll('#buildUse .chip-mini').forEach(x => x.classList.toggle('on', x.dataset.k === st.use));
          };
        });
        box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };
      wire();
    }

    // 三方案对比：同一预算下 均衡/游戏向/生产力向 三套自动单并排
    function renderCompare3() {
      const plans = ['bal', 'game', 'prod'].map(k => {
        const picks = computePlan(k, st.budget);
        return picks && { k, label: RATIOS[k].label, a: analyze(picks) };
      }).filter(Boolean);
      const cnt = a => {
        const c = { ok: 0, warn: 0, bad: 0 };
        a.checks.forEach(x => c[x.level]++);
        return c;
      };
      return `<div class="cmp3-grid">${plans.map(p => {
        const c = cnt(p.a);
        return `<div class="plan-card">
          <div class="plan-head"><b>${p.label}</b><span>¥${fmt(p.a.total)}</span></div>
          ${p.a.rows.map(([cat, it]) => `<div class="plan-row"><i class="brand-dot" style="background:${colorOf(LADDERS[cat] || { colors: {} }, { brand: it && it.brand })}"></i><span class="plan-cat">${LABEL[cat]}</span><span class="plan-name">${esc(it ? it.name : '未选')}</span><span class="plan-price">${it ? '¥' + fmt(it.price) : ''}</span></div>`).join('')}
          <div class="plan-foot">
            <span class="plan-verdict ${c.bad ? 'plan-verdict--bad' : c.warn ? 'plan-verdict--warn' : 'plan-verdict--ok'}">${c.bad ? '✕ ' + c.bad + ' 项冲突' : c.warn ? '△ ' + c.warn + ' 项提醒' : '✓ 兼容全过'}</span>
            ${p.a.watt ? `<span class="plan-watt">${p.a.watt}W</span>` : ''}
            <button class="chip-mini plan-use" data-k="${p.k}">用这套</button>
          </div>
        </div>`;
      }).join('')}</div>
      <p class="build-total-hint" style="margin-top:8px">同一预算按三种配比生成；「用这套」会把方案套到上方主单，可继续手动换件微调。</p>`;
    }

    // 装机单分享图：1080×1440 竖版 canvas，样式沿用天梯图生成器（浅色卡片风）
    function openShareCard(a) {
      const cv = document.createElement('canvas');
      cv.width = 1080;
      // 5 大件基准高 1440，三大件每多一行 +148
      cv.height = 1440 + (a.rows.length - 5) * 148;
      drawShareCard(cv.getContext('2d'), a);
      const url = cv.toDataURL('image/png');
      const lb = document.createElement('div');
      lb.className = 'img-lightbox build-share';
      lb.innerHTML = `<img alt="装机单分享图" src="${url}">
        <div class="lb-actions">
          <button class="chip-mini" id="lbDl">下载 PNG</button>
          <button class="chip-mini" id="lbCp">复制图片</button>
          <button class="chip-mini" id="lbX">关闭</button>
        </div>`;
      lb.onclick = e => { if (e.target === lb) lb.remove(); };
      document.body.appendChild(lb);
      lb.querySelector('#lbX').onclick = () => lb.remove();
      lb.querySelector('#lbDl').onclick = () => {
        const aEl = document.createElement('a');
        aEl.href = url; aEl.download = 'CPUzz装机单.png'; aEl.click();
      };
      lb.querySelector('#lbCp').onclick = () => {
        cv.toBlob(blob => {
          if (!blob) return;
          navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            .then(() => { const b = lb.querySelector('#lbCp'); b.textContent = '✓ 已复制'; setTimeout(() => b.textContent = '复制图片', 1500); })
            .catch(() => { const b = lb.querySelector('#lbCp'); b.textContent = '浏览器不支持，请用下载'; setTimeout(() => b.textContent = '复制图片', 2000); });
        });
      };
    }
    function drawShareCard(g, a) {
      const F = (size, weight) => `${weight || 400} ${size}px "PingFang SC","Microsoft YaHei",sans-serif`;
      const H = g.canvas.height;
      g.textBaseline = 'alphabetic';
      g.fillStyle = '#f2f4f8'; g.fillRect(0, 0, 1080, H);
      // 头部
      g.fillStyle = '#2563eb'; g.fillRect(0, 0, 1080, 10);
      g.fillStyle = '#1b1d22'; g.font = F(52, 700);
      g.fillText('CPUzz · 模拟装机单', 70, 118);
      g.fillStyle = '#6b7280'; g.font = F(26);
      g.fillText(`预算 ¥${fmt(st.budget)} · ${RATIOS[st.use].label} · ${new Date().toISOString().slice(0, 10)} 行情`, 70, 162);
      // 八大件行
      let y = 210;
      const CAT_BG = { cpu: '#2563eb', gpu: '#16a34a', mb: '#d97706', ram: '#7c3aed', disk: '#0891b2', psu: '#dc2626', cooler: '#0d9488', case: '#64748b' };
      a.rows.forEach(([cat, it]) => {
        g.fillStyle = '#ffffff';
        g.beginPath(); g.roundRect(70, y, 940, 128, 18); g.fill();
        g.fillStyle = CAT_BG[cat] || '#555';
        g.beginPath(); g.roundRect(94, y + 22, 108, 40, 10); g.fill();
        g.fillStyle = '#fff'; g.font = F(24, 600);
        g.fillText(LABEL[cat], 100, y + 50);
        g.fillStyle = '#1b1d22'; g.font = F(30, 600);
        g.fillText(it ? it.name : '— 未选 —', 224, y + 52);
        g.fillStyle = '#8a9099'; g.font = F(21);
        const sub = it ? (it.score != null ? `${fmt(it.score)} ${SCORE_LABEL[cat] || ''}` : (it.note || '')) : '';
        g.fillText(sub, 224, y + 92);
        if (it) {
          g.fillStyle = '#2563eb'; g.font = F(34, 700); g.textAlign = 'right';
          g.fillText('¥' + fmt(it.price), 980, y + 60);
          g.textAlign = 'left';
        }
        y += 148;
      });
      // 电源未选才给建议行
      if (a.watt && !a.psu) {
        g.fillStyle = '#eef2ff';
        g.beginPath(); g.roundRect(70, y, 940, 78, 16); g.fill();
        g.fillStyle = '#3730a3'; g.font = F(24, 600);
        g.fillText(`电源建议 ≥ ${a.watt} W`, 94, y + 48);
        g.font = F(21); g.fillStyle = '#6b7280'; g.textAlign = 'right';
        g.fillText('×1.4 余量 · 机箱/散热/外设按总预算 15% 预留', 986, y + 48);
        g.textAlign = 'left';
        y += 96;
      }
      // 总价
      g.fillStyle = '#6b7280'; g.font = F(26);
      g.fillText('整机参考价合计（不含显示器外设）', 70, y + 46);
      g.fillStyle = '#2563eb'; g.font = F(76, 800);
      g.fillText('¥' + fmt(a.total), 70, y + 128);
      // 校验摘要
      const nOk = a.checks.filter(c => c.level === 'ok').length;
      const nWarn = a.checks.filter(c => c.level === 'warn').length;
      const nBad = a.checks.filter(c => c.level === 'bad').length;
      g.fillStyle = '#1b1d22'; g.font = F(28, 700);
      g.fillText('兼容性校验', 70, y + 208);
      g.font = F(26, 600);
      if (nOk) { g.fillStyle = '#16a34a'; g.fillText(`✓ ${nOk}`, 260, y + 208); }
      if (nWarn) { g.fillStyle = '#d97706'; g.fillText(`△ ${nWarn}`, 350, y + 208); }
      if (nBad) { g.fillStyle = '#dc2626'; g.fillText(`✕ ${nBad}`, 440, y + 208); }
      g.font = F(22); g.fillStyle = '#4b5563';
      const notes = a.checks.filter(c => c.level !== 'ok').slice(0, 2).map(c => `${c.level === 'bad' ? '✕' : '△'} ${c.label}`);
      notes.forEach((s, i) => g.fillText(s, 70, y + 252 + i * 36));
      // 底部（高度随行数动态变化，锚定画布底边）
      g.fillStyle = '#d1d5db'; g.fillRect(70, H - 88, 940, 2);
      g.fillStyle = '#9ca3af'; g.font = F(22);
      g.fillText('CPUzz 硬件天梯榜 · 价格为参考行情，不构成交易依据', 70, H - 46);
      g.textAlign = 'right'; g.fillText('#/build 生成', 1010, H - 46); g.textAlign = 'left';
    }
    function blankTable() {
      return `<table class="build-tbl">${['cpu', 'gpu', 'mb', 'ram', 'disk', 'psu', 'cooler', 'case'].map(cat => {
        const opts = pool[cat].slice().sort((x, y) => (y.score || 0) - (x.score || 0));
        const cur = st.picks[cat];
        return `<tr><th>${LABEL[cat]}</th><td><select class="build-select" data-cat="${cat}">
          <option value="" ${cur ? '' : 'selected'}>— 未选 —</option>
          ${opts.map(o => `<option value="${esc(o.name)}" ${o.name === cur ? 'selected' : ''}>${esc(o.name)} · ¥${fmt(o.price)}</option>`).join('')}
        </select></td><td class="build-score" colspan="3"></td></tr>`;
      }).join('')}</table>`;
    }
    let bTimer = null;
    document.getElementById('buildB').oninput = () => {
      st.budget = Math.max(0, parseInt(document.getElementById('buildB').value, 10) || 0); save();
      document.querySelectorAll('#buildPre .chip-mini').forEach(x => x.classList.toggle('on', +x.dataset.v === st.budget));
      // 手动输入防抖 600ms 后自动重算（未手动改件时），与预算芯片行为一致；改过件则只存档不动配置
      clearTimeout(bTimer);
      bTimer = setTimeout(() => { if (!st.manual) { autoPick(); render(); } }, 600);
    };
    document.getElementById('buildPre').addEventListener('click', e => {
      const b = e.target.closest('.chip-mini'); if (!b) return;
      st.budget = +b.dataset.v; document.getElementById('buildB').value = st.budget; save();
      if (!st.manual) autoPick(); // 未手动改件时跟随预算自动重算
      document.querySelectorAll('#buildPre .chip-mini').forEach(x => x.classList.toggle('on', +x.dataset.v === st.budget));
      render();
    });
    document.getElementById('buildUse').addEventListener('click', e => {
      const b = e.target.closest('.chip-mini'); if (!b) return;
      st.use = b.dataset.k; save();
      if (!st.manual) autoPick(); // 未手动改件时跟随用途自动重算
      document.querySelectorAll('#buildUse .chip-mini').forEach(x => x.classList.toggle('on', x.dataset.k === st.use));
      render();
    });
    document.getElementById('buildGo').onclick = () => {
      autoPick(); document.querySelectorAll('#buildUse .chip-mini').forEach(x => x.classList.toggle('on', x.dataset.k === st.use));
      render();
    };
    // 首次进入：无配置时先给一份默认单，让页面直接有内容
    if (!st.picks.cpu) autoPick();
    render();
    // URL 参数直开：#/build?cmp=1 展开三方案对比，?img=1 弹分享图（便于分享/测试）
    if (q && q.cmp) document.getElementById('buildCmp3').click();
    if (q && q.img) openShareCard(analyze());
  }

  // ---- 关于 / 免责 ----
  function viewAbout() {
    const rows = CATS.map(c => {
      const l = LADDERS[c];
      const src = { cpu: 'PassMark 实时同步（fetch-live.mjs）', gpu: 'PassMark 实时同步（fetch-live.mjs）', mb: '规格数据 · 回归公式自动评分（calc-mb.mjs，权重公开）', ram: '公式计算：频率 × 通道 × 8B（calc-ram.mjs）', disk: 'PassMark 实时同步（fetch-disk.mjs）', ai: '厂商标称 FP16 算力', llm: 'LMArena 官方数据集自动同步（fetch-llm.mjs）', cooler: '厂商标称解热值 · 参考价人工整理', psu: '认证/用料/质保换算规格分（站内口径）', case: '价格天梯 · 兼容规格人工整理', kb: '价格天梯 · 规格人工整理', mouse: '价格天梯 · 规格人工整理' }[c];
      return `<tr><td><i class="cat-dot" style="background:${l.accent}"></i>${l.name}</td><td>${l.items.length} 条</td><td>${src}</td></tr>`;
    }).join('');
    const totalItems = CATS.reduce((s, c) => s + LADDERS[c].items.length, 0);
    const checksTotal = CATS.reduce((s, c) => s + (CHECKS[c] || []).length, 0);
    app.innerHTML =
      `<div class="h2">关于 CPUzz</div>
       <p class="h2-sub">数据驱动的硬件选购与验机参考 —— 天梯榜、对比、验机清单、部署计算器，全部纯静态、无追踪、免费开放。</p>
       <div class="about-stats">
         <span class="about-stat"><b>${CATS.length}</b> 大榜单</span>
         <span class="about-stat"><b>${totalItems}</b>条硬件数据</span>
         <span class="about-stat"><b>${TOOLS.length}</b>款性能工具</span>
         <span class="about-stat"><b>${checksTotal}</b>条验机判据</span>
       </div>
       <div class="score-section"><h3>数据口径</h3>
         <div class="about-card">
           <table class="about-table"><tr><th>榜单</th><th>条目</th><th>来源 / 口径</th></tr>${rows}</table>
           <p class="about-note">分值同步日期见各榜单页顶部（CPU / 显卡为 PassMark 实时快照）；二手参考价更新日期见性价比排序的状态栏。</p>
         </div>
       </div>
       <div class="about-grid">
         <div class="score-section"><h3>免责声明</h3>
           <div class="about-card">
             <p class="about-p" style="margin-top:0">本站数据为<b>相对比较参考</b>：分值来自公开基准的整理与换算，不构成官方跑分；二手参考价为市场行情整理，<b>不构成交易依据</b>；验机清单为经验性核验建议，不能替代专业检测。购买决策请以实物实测与官方数据为准。</p>
             <p class="about-p">各榜内部分值口径一致、可横向比较；<b>跨榜、跨类型（如 SSD vs 机械盘、文本 vs 视频模型）量纲不同，不可直接比较</b>，请使用页面提供的筛选维度。</p>
           </div>
         </div>
         <div class="score-section"><h3>路线图</h3>
           <div class="about-card">
             <p class="about-p" style="margin-top:0">已完成：核显天梯榜、模拟装机（跨榜配置单 + 兼容性校验）、全站搜索增强、价格波动监控、每周数据自动同步。</p>
            <p class="about-p">评估中：笔记本硬件分榜；筹备中：社区联动（型号页跳转讨论区）、二手价众包提交、京东全新实时价（接口权限审批中）。</p>
             <p class="about-p">技术栈：纯静态站（原生 JS，无框架无构建），数据全部在一个 <b>data.js</b> 里，欢迎对照 README 自查数据口径。</p>
           </div>
         </div>
       </div>`;
  }

  // ---- 404 ----
  function view404(path) {
    app.innerHTML =
      `<div class="nf404">
         <div class="nf-code">404</div>
         <p class="nf-msg">页面不存在或链接已过期${path ? `<br><code>${enc(path)}</code>` : ''}</p>
         <div class="nf-links">${CATS.map(c => `<a class="chip" href="#/${c}">${LADDERS[c].short}</a>`).join('')}
           <a class="chip" href="#/tools">性能工具</a><a class="chip" href="#/checks">验机指南</a><a class="chip" href="#/calc">计算器</a></div>
         <p class="nf-home"><a href="#/">← 回首页</a></p>
       </div>`;
  }

  // ---- 路由 ----
  function route() {
    const h = location.hash || '#/';
    const [rawPath, qs] = h.split('?');
    const q = {};
    (qs || '').split('&').filter(Boolean).forEach(kv => {
      const i = kv.indexOf('=');
      const k = i < 0 ? kv : kv.slice(0, i);
      const v = i < 0 ? '' : kv.slice(i + 1);
      const key = decodeURIComponent(k), val = decodeURIComponent(v);
      if (key in q) q[key] = [].concat(q[key], val); else q[key] = val;
    });
    const parts = rawPath.replace(/^#\//, '').split('/').filter(Boolean);
    // 旧深链兼容：#/ssd、#/hdd、#/compare/ssd 等统一归到合并后的 disk 榜
    parts.forEach((p, i) => { if (CAT_ALIAS[p]) parts[i] = CAT_ALIAS[p]; });
    let current = catOf(rawPath);
    const navKey = ['tools', 'checks', 'calc', 'build', 'about'].includes(parts[0]) ? parts[0]
      : parts[0] === 'compare' && LADDERS[parts[1]] ? parts[1]  // 对比页高亮对应榜单，而非「首页」
      : parts.length === 0 ? '/' : current || '/';
    buildNav(navKey);
    if (parts[0] === 'card') {
      // 旧版独立生图页已并入各分类页 —— 保留重定向，老链接不至于失效
      const cat = LADDERS[q.cat] ? q.cat : 'cpu';
      const p = new URLSearchParams();
      p.set('gen', '1');
      if (q.n != null) p.set('gn', q.n);
      if (q.mode) p.set('gmode', q.mode);
      if (q.brand) p.set('gbrand', q.brand);
      if (q.mark) p.set('gmark', q.mark);
      location.replace('#/' + cat + '?' + p.toString());
      return;
    }
    if (parts.length === 0) viewHub(q);
    else if (LADDERS[parts[0]]) {
      current = parts[0];
      if (parts[1] === undefined) viewLadder(parts[0], q);
      else viewDetail(parts[0], dec(parts[1]));
    }
    else if (parts[0] === 'compare' && LADDERS[parts[1]]) { current = parts[1]; viewCompare(parts[1]); }
    else if (parts[0] === 'tools') viewTools();
    else if (parts[0] === 'checks') { current = 'checks'; viewChecks(); }
    else if (parts[0] === 'calc') { current = 'calc'; viewCalc(); }
    else if (parts[0] === 'build') { current = 'build'; viewBuild(q); }
    else if (parts[0] === 'about') { current = 'about'; viewAbout(); }
    else if (parts.length > 0) view404(parts.join('/'));
    else viewHub();
    updateTray(current);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();
