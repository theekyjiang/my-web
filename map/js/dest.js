/* 我的旅行地圖 — 選擇目的地＋旅行的多個目的地
 * 目的地 = 地理節點（系統內建熱門目的地＋使用者自訂）。新增地點、新增旅行、搜尋、地球儀、收藏都用同一筆資料。
 * 資料結構：國家 → 區域 → 目的地 → 旅行（一趟旅行可以有很多目的地、可以跨國、可以排序）。
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const D = root.TM_DEFAULTS;
  const R = () => S.repo, db = () => S.repo.db;
  const P = () => UI.top().params;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const TYPE_ICON = { island: 'island', region: 'layers', town: 'pin', scenic: 'sight', city: 'pin', custom: 'flag' };
  const typeLabel = (t) => ((D.DEST_TYPES || []).find((x) => x.id === t) || {}).label || '';

  const node = (id) => S.cfg.nodes[TM.resolveNode(S.cfg, id)];
  const nameOf = (id) => TM.destName(S.cfg, id);
  const flagOf = (cc) => { const c = UI.country(cc) || TM.META_BY_ID[cc]; return c ? c.flag : ''; };
  const countryName = (cc) => { const c = UI.country(cc); if (c) return c.name; const m = TM.META_BY_ID[cc]; return m ? m.zh : cc; };
  /** 目的地的完整位置：日本 › 關西 › 京都 */
  UI.destPath = (id) => {
    const n = node(id); if (!n) return '';
    const cc = TM.nodeCountry(S.cfg, n.id);
    if (n.level === 'admin' || n.level === 'tourism') return TM.ancestors(S.cfg, n.id).map((x, i, a) => (i === 0 ? countryName(cc) : x.level === 'city' && i < a.length - 1 ? x.name : x.label || x.name)).join(' › ');
    const anc = TM.ancestors(S.cfg, n.id).slice(1, -1).filter((x) => x.level === 'region' && x.id !== n.id).map((x) => x.label || x.name);
    return [countryName(cc), n.area || anc[0], nameOf(n.id)].filter(Boolean).join(' › ');
  };
  UI.destIcon = (id) => { const n = node(id); return UI.icon(n && n.level === 'country' ? 'flag' : TYPE_ICON[(n && n.type) || 'city'] || 'pin'); };

  /* ── 狀態：在頁面（新增地點）或面板（旅行）裡 ── */
  const ST = () => { const sp = SP(); if (sp && sp.dest) return sp.dest; const p = P(); return p && p.dest; };
  const redraw = () => {
    if (S.sheet) { UI.renderSheet(); return; }
    const y = window.scrollY; UI.render(); window.scrollTo(0, y);
  };
  UI.newDestState = (ctx, extra) => Object.assign({ ctx, q: '', cc: null, custom: null }, extra || {});

  function chip(on, a, x, label, extra) { return '<button class="chip dchip' + (on ? ' on' : '') + '" data-a="' + a + '" data-x="' + esc(x) + '"' + (extra || '') + '>' + label + '</button>'; }
  const selected = (st) => (st.ctx === 'trip' ? ((SP() || P()).draft || {}).destinations || [] : []).map((id) => TM.resolveNode(S.cfg, id));

  /** 選擇目的地：熱門目的地直接點選；找不到再自訂 */
  UI.destPickerHtml = (st) => {
    if (st.custom) return customHtml(st);
    const sel = selected(st);
    let html = '<div class="searchbox dsearch">' + UI.icon('search') + '<input data-i="dQ" type="text" enterkeyhint="search" placeholder="搜尋城市、島嶼、國家……" value="' + esc(st.q) + '" autocomplete="off"></div><div id="dRes">' + resultsHtml(st) + '</div>';
    if (st.q) return html;
    if (!st.cc) {
      const shown = new Set();
      html += D.destinationCatalog.map((g) => '<div class="lvl">' + esc(g.label) + '</div><div class="dgrid">' + g.countries.map((c) => { shown.add(c.cc); return '<button class="dcountry" data-a="dCC" data-x="' + c.cc + '"><span class="f">' + flagOf(c.cc) + '</span>' + esc(countryName(c.cc)) + '</button>'; }).join('') + '</div>').join('');
      const mine = S.cfg.countries.filter((c) => !c.hidden && !shown.has(c.id));
      if (mine.length) html += '<div class="lvl">我的其他國家</div><div class="dgrid">' + mine.map((c) => '<button class="dcountry" data-a="dCC" data-x="' + c.id + '"><span class="f">' + c.flag + '</span>' + esc(c.name) + '</button>').join('') + '</div>';
      html += '<p class="muted" style="margin:10px 0 0">其他國家：在上方搜尋國家名稱。</p>';
      return html + '<button class="btn soft block" style="margin-top:12px" data-a="dCustom">' + UI.icon('plus') + ' 自訂地點</button>';
    }
    const cc = st.cc;
    const cat = D.destinationCatalog.flatMap((g) => g.countries).find((c) => c.cc === cc);
    html += '<div class="crumbs" style="margin-top:12px"><button data-a="dCC" data-x="">全部</button><span class="sep">›</span><b>' + flagOf(cc) + ' ' + esc(countryName(cc)) + '</b></div>';
    const inCat = new Set();
    if (cat) {
      html += cat.areas.map((a) => {
        const ids = a.ids.map((id) => TM.resolveNode(S.cfg, id)).filter((id) => S.cfg.nodes[id]);
        ids.forEach((id) => inCat.add(id)); if (a.whole) inCat.add(TM.resolveNode(S.cfg, a.whole));
        return (a.label ? '<div class="lvl">' + esc(a.label) + '</div>' : '') + '<div class="chips">' +
          ids.map((id) => chip(sel.includes(id), 'dPick', id, UI.destIcon(id) + esc(nameOf(id)))).join('') +
          (a.whole ? chip(sel.includes(a.whole), 'dPick', a.whole, UI.icon('layers') + '整個' + esc(a.label)) : '') +
          (ids.length > 1 || a.label ? chip(false, 'dCustom', a.label || '', '其他', a.whole ? ' data-y="' + a.whole + '"' : '') : '') + '</div>';
      }).join('');
    }
    // 我自己建立過的目的地（自訂、或舊資料裡的城市／區域）
    const mine = Object.values(S.cfg.nodes).filter((n) => !n.hidden && n.level !== 'country' && !inCat.has(n.id) && (n.custom || ['region', 'city'].includes(n.level)) && TM.nodeCountry(S.cfg, n.id) === cc && !(cat && n.level === 'region' && !n.popular && (S.cfg.children[n.id] || []).length));
    if (mine.length) html += '<div class="lvl">' + (cat ? '我的目的地' : '目的地') + '</div><div class="chips">' + mine.sort((a, b) => (a.label || a.name).localeCompare(b.label || b.name, 'zh-Hant')).map((n) => chip(sel.includes(n.id), 'dPick', n.id, UI.destIcon(n.id) + esc(n.label || n.name))).join('') + '</div>';
    html += '<div class="lvl">整個國家</div><div class="chips">' + chip(sel.includes(cc), 'dPick', cc, UI.icon('flag') + esc(countryName(cc)) + '（還沒決定城市）') + '</div>';
    return html + '<button class="btn soft block" style="margin-top:14px" data-a="dCustom">' + UI.icon('plus') + ' 自訂地點（小城市、小島、景區……）</button>';
  };
  function resultsHtml(st) {
    const q = (st.q || '').trim(); if (!q) return '';
    const sel = selected(st);
    // 看起來像地址：先反查出所在地區
    let addr = '';
    if (q.length >= 4 && /[路街段號号巷弄丁目番町通]|\d/.test(q)) {
      const r = TM.resolveAddress(S.cfg, q);
      if (r && r.cityId) addr = '<div class="ac-g"><div class="lvl">地址所在地區</div><button class="ac-row" data-a="dPick" data-x="' + esc(r.nodeId) + '"><span class="ic">' + UI.icon('pin') + '</span><span class="body"><b>' + esc(r.path[r.path.length - 1]) + '</b><small>' + esc(r.path.join('・')) + (r.tourismId ? '　附近商圈：' + esc(TM.destName(S.cfg, r.tourismId)) : '') + '</small></span></button></div>';
    }
    const custom = '<button class="linkbtn" style="margin-top:8px" data-a="dCustom" data-y="" data-z="' + esc(q) + '">找不到？＋ 自訂「' + esc(q) + '」</button>';
    return '<div class="ac" style="margin-top:8px">' + UI.acHtml(q, { levels: ['country', 'region', 'city', 'admin', 'tourism'], action: 'dPick', countryAction: 'dCC', sel, more: st.more, moreAction: 'dMore', address: addr, limit: 14, footer: custom,
      emptyExtra: '　<button class="btn sm soft" data-a="dCustom" data-y="" data-z="' + esc(q) + '">＋ 自訂這個地點</button>' }) + '</div>';
  }
  A.i_dQ = (v) => {
    const st = ST(); st.q = v; st.more = false;
    if (!v.trim()) { redraw(); setTimeout(() => { const i = $('[data-i="dQ"]'); i && i.focus(); }, 0); return; }
    UI.debounce('dQ', () => { const box = $('#dRes'); if (box) box.innerHTML = resultsHtml(st); else redraw(); });
  };
  A.dMore = () => { const st = ST(); st.more = true; const box = $('#dRes'); if (box) box.innerHTML = resultsHtml(st); };
  A.dCC = (cc) => { const st = ST(); st.cc = cc || null; st.q = ''; redraw(); };

  /* ── 自訂地點 ── */
  A.dCustom = (area, el) => {
    const st = ST(); const parent = el && el.dataset.y || null;
    st.custom = { name: (el && el.dataset.z) || '', countryId: st.cc || null, parent, area: area || null, type: 'city', lat: null, lng: null, cq: '', map: false };
    redraw();
    setTimeout(() => { const i = $('[data-i="dcName"]'); i && i.focus(); }, 30);
  };
  function customHtml(st) {
    const c = st.custom;
    const cc = c.countryId;
    const regions = cc ? Object.values(S.cfg.nodes).filter((n) => !n.hidden && n.level === 'region' && TM.nodeCountry(S.cfg, n.id) === cc).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')) : [];
    return '<div class="card dcustom"><div class="flabel" style="font-size:15px;color:var(--text)">' + UI.icon('flag') + ' 自訂地點</div>' +
      '<div class="field"><label>名稱</label><input class="inp" data-i="dcName" value="' + esc(c.name) + '" placeholder="例：波照間島、白川鄉"></div>' +
      '<div class="field"><label>國家</label>' + (cc ? '<div class="chips">' + chip(true, 'dcCountry', '', flagOf(cc) + ' ' + esc(countryName(cc)) + ' ✕') + '</div>'
        : '<input class="inp" data-i="dcCQ" value="' + esc(c.cq) + '" placeholder="搜尋國家"><div class="chips" id="dcCRes" style="margin-top:6px">' + cRes(c.cq) + '</div>') + '</div>' +
      (regions.length ? '<div class="field"><label>區域（選填）</label><div class="chips">' + regions.map((n) => chip(c.parent === n.id, 'dcRegion', n.id, esc(n.label || n.name))).join('') + '</div></div>' : '') +
      '<div class="field"><label>類型</label><div class="chips">' + D.DEST_TYPES.map((t) => chip(c.type === t.id, 'dcType', t.id, UI.icon(TYPE_ICON[t.id] || 'pin') + esc(t.label))).join('') + '</div></div>' +
      '<div class="field"><label>地圖位置</label>' + (c.lat != null ? '<p class="muted" style="margin:0 0 6px">' + UI.icon('pin') + ' ' + c.lat + ', ' + c.lng + '</p>' : '<p class="muted" style="margin:0 0 6px">沒有選位置時，先用所屬區域／國家的中心（之後可以再補）。</p>') +
        (c.map ? '<div id="dpick" style="height:240px;border-radius:12px;overflow:hidden"></div>' : '<button class="btn sm" data-a="dcMap">' + UI.icon('map') + ' 在地圖上選位置</button>') + '</div>' +
      '<div class="btnrow"><button class="btn" data-a="dcCancel">取消</button><button class="btn pri" style="flex:2" data-a="dcSave">建立並選擇</button></div></div>';
  }
  const cRes = (q) => (q ? TM.searchCountries(q).slice(0, 6).map((m) => chip(false, 'dcCountry', m.id, m.flag + ' ' + esc(m.zh))).join('') : '');
  A.i_dcName = (v) => { ST().custom.name = v; };
  A.i_dcCQ = (v) => { ST().custom.cq = v; const b = $('#dcCRes'); if (b) b.innerHTML = cRes(v); };
  A.dcCountry = (id) => { const c = ST().custom; c.countryId = id || null; c.parent = null; c.cq = ''; redraw(); };
  A.dcRegion = (id) => { const c = ST().custom; c.parent = c.parent === id ? null : id; redraw(); };
  A.dcType = (id) => { ST().custom.type = id; redraw(); };
  A.dcMap = () => { ST().custom.map = true; redraw(); };
  A.dcCancel = () => { ST().custom = null; redraw(); };
  /** 自訂地點的地圖（選位置） */
  UI.destAfter = () => {
    const el = $('#dpick'); if (!el || el.dataset.on) return; el.dataset.on = '1';
    const st = ST(); const c = st && st.custom; if (!c) return;
    const base = (c.parent && S.cfg.nodes[c.parent]) || (c.countryId && (S.cfg.nodes[c.countryId] || TM.META_BY_ID[c.countryId]));
    const init = c.lat != null ? { lat: c.lat, lng: c.lng, exact: true, zoom: 11 } : base && base.lat != null ? { lat: base.lat, lng: base.lng, zoom: c.parent ? 8 : 5 } : null;
    root.TMMap.createPicker(el, init, S.cfg, (lat, lng) => { c.lat = lat; c.lng = lng; const p = el.previousElementSibling; if (p) p.innerHTML = UI.icon('pin') + ' ' + lat + ', ' + lng; });
  };
  A.dcSave = async () => {
    const st = ST(); const c = st.custom;
    if (!c.name.trim()) return UI.toast('請輸入名稱');
    if (!c.countryId) return UI.toast('請選擇國家');
    const n = await UI.async(() => R().createDestination({ name: c.name, countryId: c.countryId, parent: c.parent, type: c.type, area: c.area, lat: c.lat, lng: c.lng }));
    if (!n) return;
    S.cfg = R().config();
    st.custom = null; st.cc = c.countryId;
    UI.toast('✓ 已建立「' + n.name + '」，下次可以直接搜尋使用');
    A.dPick(n.id);
  };

  /* ── 選定目的地 ── */
  A.dPick = async (id) => {
    const st = ST(); id = TM.resolveNode(S.cfg, id);
    const cc = TM.nodeCountry(S.cfg, id);
    if (cc && !S.cfg.countries.some((c) => c.id === cc)) { await UI.async(() => R().ensureCountries([cc])); S.cfg = R().config(); }
    if (st.ctx === 'trip') {
      const holder = SP() || P(); const d = holder.draft;
      d.destinations = (d.destinations || []).map((x) => TM.resolveNode(S.cfg, x));
      d.destinations = d.destinations.includes(id) ? d.destinations.filter((x) => x !== id) : d.destinations.concat(id);
      if (holder.autoSave) await saveTripDests(holder.id, d.destinations);
      redraw(); return;
    }
    // 新增／編輯地點：目的地帶入國家、區域、城市；再往下可以選更細的區域
    const p = (SP() && SP().draft && SP().dest === st) ? SP() : P();
    Object.assign(p.draft, TM.geoFieldsFromNode(S.cfg, id));
    p.geoCursor = id; p.dest = UI.newDestState(st.ctx, { done: true, cc });
    redraw();
  };
  A.dChange = () => { const p = P(); p.dest = UI.newDestState(p.dest ? p.dest.ctx : 'add', { cc: p.draft.countryId || null }); redraw(); };

  /** 新增地點的「在哪裡？」：先選目的地，再（選填）選更細的區域 */
  UI.placeDestHtml = (p, ctx) => {
    const d = p.draft;
    if (!p.dest) p.dest = UI.newDestState(ctx, { done: !!d.countryId, cc: d.countryId || null });
    const st = p.dest;
    if (!st.done || !d.countryId) return UI.destPickerHtml(st);
    const deepest = TM.placeDeepestNode(d);
    return '<div class="dsel">' + UI.destIcon(deepest) + '<div><b>' + esc(UI.destPath(p.geoCursor && S.cfg.nodes[p.geoCursor] && TM.ancestors(S.cfg, deepest).some((a) => a.id === p.geoCursor) ? p.geoCursor : deepest)) + '</b>' +
      (deepest !== p.geoCursor && S.cfg.nodes[deepest] ? '<small>' + esc(TM.ancestors(S.cfg, deepest).slice(1).map((n) => n.label || n.name).join(' › ')) + '</small>' : '') + '</div><button class="linkbtn" data-a="dChange">更換</button></div>' +
      '<div class="lvl" style="margin-top:14px">更細的位置（選填）</div>' + UI.geoPickerHtml(d, p.geoCursor, ctx, { noCountries: true });
  };

  /* ── 旅行的目的地清單（排序、刪除、新增） ── */
  UI.destListHtml = (ids, list, opt) => {
    opt = opt || {};
    if (!ids.length) return '<div class="mini-empty">還沒有目的地' + (opt.add ? '　<button class="btn soft sm" data-a="' + opt.add + '">＋ 新增目的地</button>' : '') + '</div>';
    return '<ol class="dlist" data-list="' + list + '">' + ids.map((id, i) => {
      const cc = TM.nodeCountry(S.cfg, id);
      return '<li class="drow" data-i="' + i + '"><span class="num">' + (i + 1) + '</span><button class="dname" data-a="openNode" data-x="' + id + '"><b>' + esc(nameOf(id)) + '</b><small>' + flagOf(cc) + ' ' + esc(UI.destPath(id).split(' › ').slice(0, -1).join(' › ')) + '</small></button>' +
        '<span class="dtools"><button data-a="dMove" data-x="' + i + '" data-y="-1" data-l="' + list + '" aria-label="往前"' + (i ? '' : ' disabled') + '>' + UI.icon('up') + '</button><button data-a="dMove" data-x="' + i + '" data-y="1" data-l="' + list + '" aria-label="往後"' + (i < ids.length - 1 ? '' : ' disabled') + '>' + UI.icon('down') + '</button>' +
        '<button data-a="dDel" data-x="' + i + '" data-l="' + list + '" aria-label="刪除">' + UI.icon('close') + '</button><span class="handle" data-drag aria-label="拖曳排序">' + UI.icon('drag') + '</span></span></li>';
    }).join('') + '</ol>';
  };
  async function saveTripDests(tripId, ids) {
    const t = db().trips[tripId]; if (!t) return;
    const cfg = S.cfg; const first = ids.map((id) => TM.nodeCountry(cfg, id)).find(Boolean);
    await UI.async(() => R().save('trip', Object.assign({}, t, { destinations: ids, countryId: first || t.countryId || null })));
  }
  // 清單來源：旅行頁（直接儲存）或旅行編輯面板（草稿）
  const listGet = (l) => (l === 'tripView' ? TM.tripDestinations(S.cfg, db(), db().trips[P().id]) : (SP().draft.destinations || []).map((x) => TM.resolveNode(S.cfg, x)));
  async function listSet(l, ids) {
    if (l === 'tripView') { await saveTripDests(P().id, ids); UI.render(); }
    else { SP().draft.destinations = ids; UI.renderSheet(); }
  }
  A.dMove = (i, el) => { const l = el.dataset.l; const ids = listGet(l).slice(); i = +i; const j = i + +el.dataset.y; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; listSet(l, ids); };
  A.dDel = (i, el) => { const l = el.dataset.l; const ids = listGet(l).slice(); ids.splice(+i, 1); listSet(l, ids); };
  // 拖曳排序（手指按住右側把手上下拖）
  document.addEventListener('pointerdown', (e) => {
    const h = e.target.closest && e.target.closest('[data-drag]'); if (!h) return;
    const row = h.closest('.drow'), list = row.closest('.dlist'); if (!row || !list) return;
    e.preventDefault();
    const rows = [...list.querySelectorAll('.drow')]; const from = rows.indexOf(row);
    const y0 = e.clientY; const hgt = row.getBoundingClientRect().height + 6;
    let to = from;
    row.classList.add('dragging');
    try { h.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const move = (ev) => {
      const dy = ev.clientY - y0; row.style.transform = 'translateY(' + dy + 'px)';
      to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / hgt)));
      rows.forEach((r, k) => { if (r === row) return; let s = 0; if (from < to && k > from && k <= to) s = -hgt; if (from > to && k < from && k >= to) s = hgt; r.style.transform = s ? 'translateY(' + s + 'px)' : ''; });
    };
    const up = () => {
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
      rows.forEach((r) => { r.style.transform = ''; }); row.classList.remove('dragging');
      if (to !== from) { const l = list.dataset.list; const ids = listGet(l).slice(); const [x] = ids.splice(from, 1); ids.splice(to, 0, x); listSet(l, ids); }
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  A.tripDestAdd = () => { const sp = SP(); sp.dest = UI.newDestState('trip'); UI.renderSheet(); };
  A.tripDestDone = () => { const sp = SP(); sp.dest = null; UI.renderSheet(); };
  /** 旅行頁「＋ 新增目的地」：開面板選，選了就存 */
  A.tripViewDestAdd = () => { const t = db().trips[P().id]; UI.openSheet('tripDests', { id: t.id, autoSave: true, draft: { destinations: TM.tripDestinations(S.cfg, db(), t) }, dest: UI.newDestState('trip') }); };
  UI.sheets.tripDests = (sp) => ({ title: '新增目的地', body: '<p class="muted" style="margin:0 0 8px">可以選很多個，再點一次取消。</p>' + UI.destPickerHtml(sp.dest), foot: '<button class="btn pri block" data-a="tripDestsClose">完成</button>', after: UI.destAfter });
  A.tripDestsClose = () => { UI.closeSheet(); UI.render(); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
