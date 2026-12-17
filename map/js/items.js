/* 我的旅行地圖 — 我的發現（商品／食物／特色／下次記得）＋價格紀錄＋折扣 */
(function (root) {
  const TM = root.TM, TMS = root.TMStore, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const R = () => S.repo, db = () => S.repo.db;
  const P = () => UI.top().params, SP = () => (S.sheet ? S.sheet.params : null);
  const clone = (o) => JSON.parse(JSON.stringify(o == null ? null : o));
  const tog = (arr, v) => ((arr || []).includes(v) ? arr.filter((x) => x !== v) : (arr || []).concat(v));
  const chip = (on, a, x, label, extra) => '<button class="chip sm' + (on ? ' on' : '') + '" data-a="' + a + '" data-x="' + esc(x) + '"' + (extra || '') + '>' + label + '</button>';
  const rerender = () => { const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  const kindOf = (id) => S.cfg.itemKinds.find((k) => k.id === id) || S.cfg.itemKinds[0];
  // 價格格式統一在 money.js（UI.money＝原始金額、UI.price＝原價 ≈ 預設幣別換算）
  const money = (v, cur, dg) => UI.money(v, cur, dg);
  const price = (v, cur, opt) => UI.price(v, cur, opt);
  UI.itemTitle = (it) => [it.brand, it.name, it.variant, it.size ? it.size + (it.unit || '') : ''].filter(Boolean).join(' ');

  /* ── 列表元件 ── */
  UI.itemRow = (it, opt) => {
    opt = opt || {};
    const k = kindOf(it.kind), ps = TM.priceStats(db(), it.id);
    const last = ps.latest;
    const flags = [it.favorite && '❤️', it.wantAgain && '⭐ ' + k.again, it.status === 'notBought' && '📌 上次沒買', it.status === 'neverAgain' && '❌ 不再購買', it.remind && '📌 下次記得'].filter(Boolean);
    const places = (it.placeIds || []).map((id) => db().places[id]).filter(Boolean);
    const ph = (it.photos || [])[0];
    return '<button class="row" data-a="openItem" data-x="' + it.id + '"><span class="ic">' + (ph ? '<img loading="lazy" src="' + esc(TMS.photoUrl(ph)) + '" alt="">' : k.icon) + '</span><span class="body"><span class="nm"><span class="t">' + esc(UI.itemTitle(it)) + '</span></span>' +
      '<span class="meta">' + esc([k.label, !opt.noPlace && places.length ? places.map((p) => p.name).join('、') : ''].filter(Boolean).join(' · ')) + '</span>' +
      (flags.length ? '<span class="tg">' + flags.map((f) => '<i>' + esc(f) + '</i>').join('') + '</span>' : '') +
      (last ? '<span class="meta">上次 ' + price(last.final, last.r.currency, { fx: last.r.fxAtRecord }) + (ps.lowest[last.r.currency] && ps.lowest[last.r.currency] !== last ? ' · 最低 ' + money(ps.lowest[last.r.currency].final, last.r.currency) : '') + '</span>' : '') +
      '</span>' + (it.rating ? UI.grade(it.rating) : '') + '</button>';
  };
  /** 收據：最近一次的原價、折扣類型、折扣後、實付、折扣金額、折扣率 */
  UI.receiptHtml = (it) => {
    const r = TM.pricesOf(db(), it.id).slice(-1)[0]; if (!r) return '';
    const c = TM.computePrice(r); const pl = db().places[r.placeId];
    const rate = c.original && c.final != null && c.original > 0 ? Math.round((1 - c.final / c.original) * 1000) / 10 : null;
    const fx = S.cfg.fx && S.cfg.fx[r.currency];
    const row = (k, v) => '<div class="rc-r"><span>' + k + '</span><b>' + v + '</b></div>';
    return '<section class="rc"><div class="rc-h"><span>RECEIPT</span><small>' + esc([UI.fmtDate(r.date), pl ? pl.name : ''].filter(Boolean).join('　')) + '</small></div>' +
      row('原價', c.original != null ? money(c.original, r.currency) : '未知') +
      c.steps.map((st) => row('折扣：' + esc(st.label) + (st.mode === 'percent' && st.value != null ? '（' + st.value + '%）' : ''), st.cut != null ? '−' + money(st.cut, r.currency) : '未知')).join('') +
      (c.steps.length ? row('折扣後', c.afterDiscount != null ? money(c.afterDiscount, r.currency) : '未知') : '') +
      '<div class="rc-r total"><span>實付</span><b>' + price(c.final, r.currency, { meta: true, fx: r.fxAtRecord }) + '</b></div>' +
      (c.saved ? row('折扣金額', money(c.saved, r.currency)) : '') + (rate ? row('折扣率', rate + '%') : '') +
      '</section>';
  };
  /** 「上次來這裡留下的記憶」摘要（安靜、可收合） */
  UI.memoriesBox = (nodeIdOrPlace, opt) => {
    opt = opt || {};
    // 記憶分類：下次要買／吃／喝／吃甜點、特別發現、下次記得、下次不要、上次沒做到（先只顯示數量，點開才看內容）
    const its = opt.placeId ? Object.values(db().items).filter((it) => (it.placeIds || []).includes(opt.placeId)) : TM.memoriesFor(S.cfg, db(), nodeIdOrPlace).all;
    const mem = TM.memoryGroups(its.filter((it) => !it.deleted && !it.archived));
    const parts = TM.MEMORY_CATS.map(([k, label, ic]) => [k, ic, ' ' + label]).filter(([k]) => mem[k] && mem[k].length);
    if (!parts.length) return '';
    const key = 'mem:' + (opt.placeId || nodeIdOrPlace || 'all');
    const open = S.memOpen && S.memOpen[key];
    const list = [...new Set(parts.flatMap(([k]) => mem[k]))];
    return '<div class="card" style="margin-top:12px;background:var(--accent-soft);border-color:var(--border)"><button class="switch" style="width:100%;background:none;border:0;padding:0;min-height:0" data-a="memToggle" data-x="' + esc(key) + '"><span><b style="font-size:14px">' + UI.icon('star') + ' ' + esc(opt.title || '你上次來這裡留下的記憶') + '</b><br><small class="muted">' + parts.map(([k, i, l]) => i + ' ' + mem[k].length + ' ' + l).join('　') + '</small></span><span class="muted">' + (open ? '▲' : '▼') + '</span></button>' +
      (open ? '<div class="list" style="margin-top:10px">' + list.map((it) => UI.itemRow(it, { noPlace: !!opt.placeId })).join('') + '</div>' : '') + '</div>';
  };
  A.memToggle = (k) => { S.memOpen = S.memOpen || {}; S.memOpen[k] = !S.memOpen[k]; rerender(); };

  /* ── 新增入口 ── */
  A.newItem = (placeId, el) => {
    const kind = (el && el.dataset.y) || 'product';
    S.sheet = null; UI.renderSheet();
    UI.go('itemEdit', { id: null, draft: { kind, brand: '', name: '', variant: '', size: null, unit: '', category: '', limitedType: '無', limitedNote: '', rating: null, reasons: [], reasonNote: '', note: '', wantAgain: kind !== 'reminder' && kind !== 'missed' && kind !== 'feature' ? false : false, remind: kind === 'reminder', wow: kind === 'feature', status: null, statusReasons: [], worthBack: null, worthBackReasons: [], favorite: false, placeIds: placeId ? [placeId] : [], photos: [] }, withPrice: placeId && kindOf(kind).priced ? true : false, q: '' });
  };
  A.addItemFlow = (kind) => A.newItem(null, { dataset: { y: kind } });

  /* ── 商品詳細頁 ── */
  A.openItem = (id) => UI.go('item', { id });
  UI.views.item = (p) => {
    const it = db().items[p.id];
    if (!it) return { html: UI.header('找不到') + UI.empty('這筆資料可能已刪除。') };
    const k = kindOf(it.kind), ps = TM.priceStats(db(), it.id);
    const places = (it.placeIds || []).map((id) => db().places[id]).filter(Boolean);
    const variants = TM.variantsOf(db(), it);
    const cover = (it.photos || [])[0];
    const recs = TM.pricesOf(db(), it.id).slice().reverse();
    const priceRow = (r) => {
      const c = TM.computePrice(r), pl = db().places[r.placeId], t = db().trips[r.tripId];
      return '<button class="row" style="padding:10px 0" data-a="editPrice" data-x="' + r.id + '"><span class="body"><span class="nm">' + esc(pl ? pl.name : '尚未填寫購買地點') + ' <span class="muted" style="font-weight:400">' + UI.fmtDate(r.date) + (t ? ' · ' + esc(t.name) : '') + '</span></span>' +
        '<span class="meta" style="white-space:normal">' + (c.original != null ? '原價 ' + money(c.original, r.currency) : '原價 ⚪ 未知') + c.steps.map((s) => ' → 🏷️ ' + esc(s.label) + (s.cut != null ? ' -' + money(s.cut, r.currency) : '')).join('') + '</span>' +
        '<span class="meta"><b style="color:var(--ink)">實付 ' + price(c.final, r.currency, { fx: r.fxAtRecord }) + '</b>' + (c.saved ? ' · 省 ' + money(c.saved, r.currency) : '') + (r.quantity > 1 ? ' · ' + r.quantity + ' 件' : '') + '' + '</span>' +
        (r.priceNote ? '<span class="meta">' + esc(r.priceNote) + '</span>' : '') + ((r.photos || []).length ? '<span class="meta">' + UI.icon('camera') + ' ' + r.photos.length + ' 張價格／收據照片</span>' : '') + '</span>' +
        (ps.lowest[r.currency] && ps.lowest[r.currency].r.id === r.id && ps.history.length > 1 ? '<span class="pill match" style="align-self:center">' + UI.icon('star') + ' 最低</span>' : '') + '</button>';
    };
    const lows = Object.entries(ps.lowest);
    const reasons = (it.reasons || []);
    return { live: true,
      // 商品頁頁首改用全站頁首（主題會接手成各自的報頭／刊頭）；以前是獨立的一列，任何主題都長一樣
      html: UI.ds.pageHeader({ eyebrow: 'ITEM', title: UI.itemTitle(it), back: true, sub: esc(k.label + (it.category ? ' · ' + it.category : '')), right: '<button class="ds-pill" data-a="editItem" data-x="' + it.id + '">' + UI.icon('edit') + ' 編輯</button>' }) +
        (cover ? '<div class="hero" style="height:200px">' + '<img loading="lazy" decoding="async" src="' + esc(TMS.photoUrl(cover)) + '" alt="">' + '</div>' : '') +
        '<div style="display:flex;gap:10px"><div style="flex:1;min-width:0">' +
        (it.limitedType && it.limitedType !== '無' ? '<span class="pill warn" style="margin-top:4px">' + UI.icon('item') + ' ' + esc(it.limitedType === '自訂' ? it.limitedNote : it.limitedType + (it.limitedNote ? '・' + it.limitedNote : '')) + '</span>' : '') + '</div>' +
        (it.rating ? '<div style="text-align:center">' + UI.grade(it.rating).replace('class="grade', 'style="min-width:44px;height:44px;font-size:20px" class="grade') + '<div class="muted" style="font-size:11px">我的推薦</div></div>' : '') + '</div>' +
        UI.receiptHtml(it) +
        '<div class="chips" style="margin-top:12px">' + chip(it.favorite, 'itTog', it.id + ':favorite', '❤️ 收藏') + (k.id !== 'missed' && k.id !== 'reminder' ? chip(it.wantAgain, 'itTog', it.id + ':wantAgain', '⭐ ' + k.again) : '') + chip(it.remind, 'itTog', it.id + ':remind', '📌 下次記得') +
        (k.priced ? chip(it.status === 'notBought', 'itStatus', it.id + ':notBought', '📌 上次沒買') + chip(it.status === 'neverAgain', 'itStatus', it.id + ':neverAgain', '❌ 不再購買') : '') + '</div>' +
        (it.status === 'neverAgain' ? '<div class="note" style="background:var(--error-soft);color:var(--error)">' + UI.icon('warn') + ' 你以前買過，標記為「不再購買」' + ((it.statusReasons || []).length ? '：' + esc(it.statusReasons.join('、')) : '') + '</div>' : '') +
        (it.status === 'notBought' && (it.statusReasons || []).length ? '<div class="note">上次沒買：' + esc(it.statusReasons.join('、')) + '</div>' : '') +
        (reasons.length || it.reasonNote || it.note ? '<div class="card" style="margin-top:12px">' + (reasons.length ? '<div class="chips">' + reasons.map((r) => '<span class="chip sm">' + esc(r) + '</span>').join('') + '</div>' : '') + (it.reasonNote ? '<p style="margin:8px 0 0">' + UI.icon('star') + ' ' + esc(it.reasonNote) + '</p>' : '') + (it.note ? '<p class="muted" style="margin:6px 0 0">' + esc(it.note) + '</p>' : '') + '</div>' : '') +
        (it.worthBack && S.cfg.worthBack.find((w) => w.id === it.worthBack) ? '<div class="note">帶回台灣：' + esc(((w) => w.icon + ' ' + w.label)(S.cfg.worthBack.find((x) => x.id === it.worthBack))) + ((it.worthBackReasons || []).length ? '（' + esc(it.worthBackReasons.join('、')) + '）' : '') + '</div>' : '') +
        (k.priced ? '<div class="sec"><h2>我買過的價格</h2><button class="more" data-a="newPrice" data-x="' + it.id + '">＋ 記錄價格</button></div>' +
          (recs.length ? '<div class="card" style="padding:4px 14px">' +
            (lows.length ? '<div style="padding:10px 0;border-bottom:1px solid var(--line)">' + lows.map(([c, x]) => UI.icon('star') + ' 我的最低價格 <b>' + price(x.final, c, { fx: x.r.fxAtRecord }) + '</b> <span class="muted">' + esc((db().places[x.r.placeId] || {}).name || '') + ' ' + UI.fmtDate(x.r.date) + '</span>' + (ps.byCurrency[c].length > 1 ? '<br><small class="muted">平均實付 ' + money(ps.avg[c], c) + ' · ' + ps.byCurrency[c].length + ' 筆</small>' : '')).join('<br>') +
              (ps.unit ? '<br><small class="muted">' + UI.icon('data') + ' 最近一次單位價格 ' + money(ps.unit.value, ps.latest.r.currency, 2) + ' / ' + esc(ps.unit.unit) + '</small>' : '') + (ps.hadDiscount ? '<br><span class="pill unknown" style="margin-top:4px">' + UI.icon('item') + ' 曾經有優惠</span>' : '') + (ps.usedCoupon ? ' <span class="pill unknown">' + UI.icon('item') + ' 曾使用 Coupon</span>' : '') + '</div>' : '') +
            recs.map(priceRow).join('') + '</div>' +
            (ps.history.length > 1 ? '<div class="sec"><h2>價格變化</h2></div><div class="chips">' + ps.history.map((x) => '<span class="chip sm">' + UI.fmtDate(x.r.date).slice(0, 7) + ' ' + money(x.final, x.r.currency) + '</span>').join('<span class="muted">→</span>') + '</div>' : '')
            : UI.empty('還沒有價格紀錄。可以只填實付金額。', '<button class="btn soft sm" data-a="newPrice" data-x="' + it.id + '">＋ 記錄價格</button>')) : '') +
        (variants.length ? '<div class="sec"><h2>其他規格（單位價格）</h2></div><div class="list">' + [it, ...variants].map((v) => { const s = TM.priceStats(db(), v.id); const lo = Object.entries(s.lowest)[0]; const up = lo && TM.unitPrice(v, lo[1].final); return '<button class="row" data-a="openItem" data-x="' + v.id + '"><span class="body"><span class="nm">' + esc(v.variant || '') + ' ' + esc(v.size ? v.size + (v.unit || '') : '規格未填') + (v.id === it.id ? ' <span class="muted">（這個）</span>' : '') + '</span><span class="meta">' + (lo ? '最低 ' + money(lo[1].final, lo[0]) + (up ? ' · ' + money(up.value, lo[0], 2) + ' / ' + esc(up.unit) : '') : '沒有價格') + '</span></span></button>'; }).join('') + '</div><p class="muted">單位價格只是參考，不是唯一的推薦依據。</p>' : '') +
        (UI.itemBrandHtml ? UI.itemBrandHtml(it) : '') +
        '<div class="sec"><h2>購買／發現地點</h2><button class="more" data-a="itemLinkPlace" data-x="' + it.id + '">＋ 選擇地點</button></div>' + (places.length ? '<div class="list">' + UI.rowsFor(places).map((r) => UI.placeRow(r)).join('') + '</div>' : UI.empty('還沒有連結地點')) +
        ((it.photos || []).length ? '<div class="sec"><h2>照片</h2></div>' + UI.photosHtml(it.photos) : '') +
        '<button class="btn danger sm" style="margin-top:18px" data-a="itemDelete" data-x="' + it.id + '">刪除這筆</button>' };
  };
  A.itTog = (x) => { const [id, f] = x.split(':'); const it = db().items[id]; UI.async(() => R().updateItem(id, { [f]: !it[f] })); };
  A.itStatus = (x) => { const [id, st] = x.split(':'); const it = db().items[id]; UI.async(() => R().updateItem(id, { status: it.status === st ? null : st, statusReasons: it.status === st ? [] : it.statusReasons || [] })).then(() => { if (it.status !== st) A.editItem(id); }); };
  A.itemDelete = (id) => UI.dialog('刪除這筆？', '<p>「' + esc(UI.itemTitle(db().items[id])) + '」和它的 ' + TM.pricesOf(db(), id).length + ' 筆價格紀錄會被刪除。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '刪除', a: 'itemDeleteDo', x: id, cls: 'danger' }]);
  A.itemDeleteDo = (id) => { UI.closeSheet(); UI.async(() => R().deleteItem(id), '已刪除').then(() => UI.back()); };
  A.itemLinkPlace = (id) => UI.openSheet('linkPlace', { id, q: '' });
  /** 連結購買／發現地點：可以直接打字，結果即時更新（只更新結果區，不重畫整個面板，iOS 鍵盤不會被關掉） */
  UI.sheets.linkPlace = (sp) => ({ title: '購買／發現地點',
    body: '<div class="searchbox">' + UI.icon('search') + '<input data-i="linkQ" type="search" enterkeyhint="search" placeholder="搜尋商家、景點、地點……" value="' + esc(sp.q) + '" autocomplete="off" autofocus></div><div id="linkRes">' + linkResHtml(sp.q) + '</div>',
    after: () => { const i = $('[data-i="linkQ"]'); if (i && !sp.focused) { sp.focused = true; setTimeout(() => i.focus(), 60); } } });
  function linkResHtml(q) {
    q = (q || '').trim();
    const TL = (root.TM_DEFAULTS.POI_TYPE_LABEL || {});
    if (!q) { const recent = UI.places().slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 8); return '<div class="lvl">最近的地點</div><div class="ixl">' + recent.map((p) => '<button class="ix" data-a="linkPick" data-x="' + p.id + '"><span class="ix-n">' + UI.catIcon(p.category) + '</span><span class="ix-tx"><b>' + esc(p.name) + '</b><small>【' + esc(UI.placeType(p)) + '】' + esc(UI.areaText(p) || '') + '</small></span></button>').join('') + '</div>'; }
    if (!TM.longEnough(q)) return '<p class="muted">中文 1 個字、英文 2 個字母就會開始搜尋</p>';
    const r = TM.searchAll(S.cfg, db(), q, { limit: 30 });
    const items = [].concat(...(r.all || r.items).map((x) => (x.kind === 'business' ? ((x.branches || []).length ? x.branches.map((b) => ({ kind: 'place', id: b.id, title: b.name, place: b, path: [x.title].concat(TM.placeGeoNames(S.cfg, b).slice(1)) })) : [x]) : [x]))).filter((x) => ['place', 'poi', 'geo', 'business'].includes(x.kind)).slice(0, 14);
    const row = (x) => {
      if (x.kind === 'place') return '<button class="ix" data-a="linkPick" data-x="' + x.id + '"><span class="ix-n">' + UI.catIcon(x.place.category) + '</span><span class="ix-tx"><b>' + esc(x.title) + (x.place.brand ? '<small style="display:inline"> ・' + esc(x.place.brand) + '</small>' : '') + '</b><small>【' + esc(UI.placeType(x.place)) + '】' + esc(x.path.join('・')) + '</small></span></button>';
      if (x.kind === 'poi') return '<button class="ix" data-a="linkPoi" data-x="' + x.id + '"><span class="ix-n">' + UI.catIcon(x.node.category) + '</span><span class="ix-tx"><b>' + esc(x.title) + '</b><small>【' + esc(TL[x.node.type] || '景點') + '】' + esc(x.path.slice(1).join('・')) + '</small></span></button>';
      if (x.kind === 'business') return '<button class="ix" data-a="linkBiz" data-x="' + x.id + '"><span class="ix-n">' + UI.icon('shop') + '</span><span class="ix-tx"><b>' + esc(x.title) + '</b><small>【商家】還沒有分店，選取後建立一間</small></span></button>';
      return '<button class="ix" data-a="linkGeo" data-x="' + x.id + '"><span class="ix-n">' + UI.icon('pin') + '</span><span class="ix-tx"><b>' + esc(x.title) + '</b><small>【' + esc(x.type) + '】' + esc(x.path.join('・')) + '</small></span></button>';
    };
    return (items.length ? '<div class="ixl">' + items.map(row).join('') + '</div>' : '<p class="muted">找不到「' + esc(q) + '」</p>') +
      '<button class="sg-add" data-a="linkNew" data-x="' + esc(q) + '">＋ 新增商家「' + esc(q) + '」<small>之後可以補地址、分店與地圖位置</small></button>';
  }
  A.i_linkQ = (v) => { SP().q = v; UI.debounce('linkQ', () => { const b = $('#linkRes'); if (b) b.innerHTML = linkResHtml(v); }, 160); };
  A.linkPoi = async (poiId) => { const pl = await UI.async(() => R().placeFromPoi(poiId)); if (pl) { S.cfg = R().config(); A.linkPick(pl.id); } };
  A.linkGeo = async (gid) => { const n = S.cfg.nodes[gid]; if (!n) return; const pl = await UI.async(() => R().createPlace(Object.assign(TM.geoFieldsFromNode(S.cfg, gid), { name: n.label || n.name, category: 'shop', locationPrecision: 'approximate' }))); if (pl) A.linkPick(pl.id); };
  A.linkNew = async (q) => { const pl = await UI.async(() => R().createPlace({ name: q, category: 'shop' })); if (pl) { UI.toast('✓ 已新增商家「' + q + '」，之後可以補地址'); A.linkPick(pl.id); } };
  A.linkBiz = async (bid) => { const pl = await UI.async(() => R().addBranch(bid, {})); if (pl) A.linkPick(pl.id); };
  A.linkPick = (pid) => {
    const sp = SP();
    if (sp.forDraft) { const d = P().draft; if (sp.single) { d.placeId = pid; if (!d.currency || d.currencyAuto) { d.currency = S.cfg.countryCurrency[db().places[pid].countryId] || d.currency; } } else d.placeIds = [...new Set((d.placeIds || []).concat(pid))]; UI.closeSheet(); rerender(); return; }
    UI.async(() => R().linkItemPlace(sp.id, pid), '✓ 已連結').then(() => UI.closeSheet());
  };

  /* ── 編輯「我的發現」 ── */
  A.editItem = (id) => UI.go('itemEdit', { id, draft: clone(db().items[id]) });
  UI.views.itemEdit = (p) => {
    const d = p.draft, k = kindOf(d.kind);
    const q = (p.q || '').trim();
    const matches = !p.id && d.name.trim().length >= 2 ? Object.values(db().items).filter((x) => TM.similarity(d.name, x.name) > 0.5 && (!d.brand || !x.brand || TM.similarity(d.brand, x.brand) > 0.5)).slice(0, 4) : [];
    const places = (d.placeIds || []).map((id) => db().places[id]).filter(Boolean);
    const sec = (t, inner) => '<div class="card" style="margin-top:12px"><div class="flabel" style="color:var(--ink);font-size:14px">' + t + '</div>' + inner + '</div>';
    return { form: true,
      html: UI.header(p.id ? '✏️ 編輯' : '＋ ' + k.icon + ' 新增' + k.label) +
        sec('類型', '<div class="chips">' + S.cfg.itemKinds.map((x) => chip(d.kind === x.id, 'itKind', x.id, x.icon + ' ' + esc(x.label))).join('') + '</div>') +
        sec('基本資料', (k.priced && d.kind === 'product' ? '<div class="field"><label>品牌</label><input class="inp" data-f="brand" value="' + esc(d.brand) + '" placeholder="例：Pigeon"></div>' : '') +
          '<div class="field"><label>' + (d.kind === 'missed' ? '上次沒做到什麼？' : d.kind === 'reminder' ? '下次要記得什麼？' : d.kind === 'feature' ? '特色' : '名稱') + '</label><input class="inp" data-f="name" data-i="itName" value="' + esc(d.name) + '" placeholder="' + (d.kind === 'missed' ? '例：沒有逛完 B2' : '例：嬰兒乳液') + '"></div>' +
          '<div id="itMatches">' + (matches.length ? '<div class="note">已經有類似的：' + matches.map((m) => '<button class="linkbtn" data-a="openItem" data-x="' + m.id + '">' + esc(UI.itemTitle(m)) + '</button>').join('、') + '（同一商品請用同一筆，價格才能比較）</div>' : '') + '</div>' +
          (d.kind === 'product' ? '<div class="timepair"><div style="flex:1"><label class="flabel">規格／口味</label><input class="inp" data-f="variant" value="' + esc(d.variant) + '" placeholder="例：無香料"></div><div style="flex:0 0 96px"><label class="flabel">容量</label><input class="inp" inputmode="decimal" data-f="size" data-num value="' + (d.size ?? '') + '" placeholder="300"></div></div><div class="chips" style="margin-top:8px">' + S.cfg.units.map((u) => chip(d.unit === u, 'itUnit', u, esc(u))).join('') + '</div><p class="muted" style="margin:6px 0 0">不同容量（200ml／300ml）是不同規格，請分開建立。</p>' : '') +
          (k.priced ? '<div class="field"><label>商品分類（選填）</label>' + (UI.productCatPicker ? UI.productCatPicker(d, 'itPCat', 'itPSub') : '<input class="inp" data-f="category" value="' + esc(d.category || '') + '">') + '</div>' : '')) +
        sec('購買／發現地點', (places.length ? places.map((pl) => '<div class="lk"><span class="ix-n">' + UI.catIcon(pl.category) + '</span><div><small>已連結</small><b>' + esc(pl.name) + '</b><span>【' + esc(UI.placeType(pl)) + '】' + esc(UI.areaText(pl) || '') + '</span></div><button class="linkbtn" data-a="itUnlink" data-x="' + pl.id + '">移除</button></div>').join('') : '') + '<button class="btn sm soft" style="margin-top:8px" data-a="itLink">' + (places.length ? '＋ 再連結一個地點' : '＋ 選擇購買／發現地點') + '</button>') +
        (d.kind !== 'missed' && d.kind !== 'reminder' ? sec('我的推薦', '<div class="seg">' + [['', '不評'], ...S.cfg.ratings.map((r) => [r.id, r.id])].map(([v, l]) => '<button class="' + ((d.rating || '') === v ? 'on' : '') + '" data-a="itRating" data-x="' + v + '">' + l + '</button>').join('') + '</div><p class="muted" style="margin:6px 0 0">和店家評價分開：店家 A、商品 S 完全可以。</p>' +
          '<div class="lvl">為什麼推薦</div><div class="chips">' + S.cfg.itemReasons.map((r) => chip((d.reasons || []).includes(r), 'itReason', r, esc(r))).join('') + '</div><input class="inp" style="margin-top:8px" data-f="reasonNote" value="' + esc(d.reasonNote || '') + '" placeholder="自訂原因（一句話）">') : '') +
        sec('下次', (d.kind === 'missed' ? '<div class="lvl" style="margin-top:0">為什麼沒做到</div><div class="chips" style="margin-bottom:8px">' + ['沒時間', '沒開門／公休', '排隊太久', '賣完了', '忘記了', '預算', '天氣', '體力', '孩子狀況', '其他'].map((r) => chip((d.statusReasons || []).includes(r), 'itStR', r, esc(r))).join('') + '</div>' : '') + '<label class="switch"><span>' + UI.icon('star') + ' ' + esc(k.again) + '</span><input type="checkbox" data-f="wantAgain" ' + (d.wantAgain ? 'checked' : '') + '></label><label class="switch"><span>' + UI.icon('wish') + ' 下次記得</span><input type="checkbox" data-f="remind" ' + (d.remind ? 'checked' : '') + '></label><label class="switch"><span>' + UI.icon('spark') + ' 特別發現</span><input type="checkbox" data-f="wow" ' + (d.wow ? 'checked' : '') + '></label><label class="switch"><span>' + UI.icon('heart') + ' 收藏</span><input type="checkbox" data-f="favorite" ' + (d.favorite ? 'checked' : '') + '></label>' +
          (k.priced ? '<div class="lvl">購買狀態</div><div class="chips">' + S.cfg.itemStatuses.map((s) => chip(d.status === s.id, 'itSt', s.id, s.icon + ' ' + esc(s.label))).join('') + '</div>' +
            (d.status === 'notBought' ? '<div class="lvl">為什麼沒買</div><div class="chips">' + S.cfg.notBoughtReasons.map((r) => chip((d.statusReasons || []).includes(r), 'itStR', r, esc(r))).join('') + '</div>' : '') +
            (d.status === 'neverAgain' ? '<div class="lvl">為什麼不再買</div><div class="chips">' + S.cfg.neverAgainReasons.map((r) => chip((d.statusReasons || []).includes(r), 'itStR', r, esc(r))).join('') + '</div>' : '') : '')) +
        (d.kind === 'product' ? sec('🧳 帶回台灣的價值', '<div class="chips">' + S.cfg.worthBack.map((w) => chip(d.worthBack === w.id, 'itWorth', w.id, w.icon + ' ' + esc(w.label))).join('') + '</div><div class="lvl">原因</div><div class="chips">' + S.cfg.worthBackReasons.map((r) => chip((d.worthBackReasons || []).includes(r), 'itWorthR', r, esc(r))).join('') + '</div>') : '') +
        (d.kind === 'product' ? sec('🏷️ 限定', '<div class="chips">' + S.cfg.limitedTypes.map((l) => chip(d.limitedType === l, 'itLimited', l, esc(l))).join('') + '</div>' + (d.limitedType && d.limitedType !== '無' ? '<input class="inp" style="margin-top:8px" data-f="limitedNote" value="' + esc(d.limitedNote || '') + '" placeholder="限定地區／店家，例：沖繩、SAN-A">' : '')) : '') +
        sec('備註與照片', '<textarea class="inp" data-f="note" placeholder="一句話就好">' + esc(d.note || '') + '</textarea><div style="margin-top:8px">' + (S.assets ? '<label class="btn sm" style="cursor:pointer">' + UI.icon('camera') + ' 商品照片<input type="file" accept="image/*" multiple hidden data-i="photoUpload" data-target="itemDraft"></label>' : '<p class="muted">照片需要連上雲端後才能上傳。</p>') + '</div>' + UI.photosHtml(d.photos, 'itPhotoDel') + '<p class="muted" style="margin:6px 0 0">第一張是封面。價格標籤、收據請在「記錄價格」裡上傳。</p>') +
        (!p.id && k.priced && places.length ? '<label class="switch" style="margin-top:12px"><span>儲存後馬上記錄價格</span><input type="checkbox" data-a="itWithPrice" ' + (p.withPrice ? 'checked' : '') + '></label>' : '') +
        '<div style="height:90px"></div><div class="stickyfoot"><div class="inner btnrow"><button class="btn" data-a="back">取消</button><button class="btn pri" style="flex:2" data-a="itSave">儲存</button></div></div>' };
  };
  A.itKind = (x) => { const d = P().draft; d.kind = x; if (x === 'reminder') d.remind = true; if (x === 'feature') d.wow = true; rerender(); };
  A.itUnit = (x) => { const d = P().draft; d.unit = d.unit === x ? '' : x; rerender(); };
  A.itRating = (x) => { P().draft.rating = x || null; rerender(); };
  A.itReason = (x) => { const d = P().draft; d.reasons = tog(d.reasons, x); rerender(); };
  A.itSt = (x) => { const d = P().draft; d.status = d.status === x ? null : x; d.statusReasons = []; rerender(); };
  A.itStR = (x) => { const d = P().draft; d.statusReasons = tog(d.statusReasons, x); rerender(); };
  A.itWorth = (x) => { const d = P().draft; d.worthBack = d.worthBack === x ? null : x; rerender(); };
  A.itWorthR = (x) => { const d = P().draft; d.worthBackReasons = tog(d.worthBackReasons, x); rerender(); };
  A.itLimited = (x) => { const d = P().draft; d.limitedType = x; rerender(); };
  A.itLink = () => UI.openSheet('linkPlace', { q: '', forDraft: true });
  A.itUnlink = (pid) => { const d = P().draft; d.placeIds = d.placeIds.filter((x) => x !== pid); rerender(); };
  A.itPhotoDel = (i) => { P().draft.photos.splice(+i, 1); rerender(); };
  A.itWithPrice = () => { P().withPrice = !P().withPrice; };
  A.i_itName = (v) => { P().draft.name = v; };
  A.itSave = async () => {
    const p = P(); const d = clone(p.draft);
    if (!d.name || !d.name.trim()) return UI.toast('請輸入名稱');
    if (typeof d.size === 'number' && isNaN(d.size)) d.size = null;
    const saved = await UI.async(() => (p.id ? R().updateItem(p.id, d) : R().createItem(d)), '✓ 已儲存');
    if (!saved) return;
    if (!p.id && p.withPrice) { UI.go('price', newPriceParams(saved.id, d.placeIds[0]), { replace: true }); return; }
    if (!p.id) UI.go('item', { id: saved.id }, { replace: true }); else UI.back();
  };
  // 照片上傳的目標擴充
  const _up = A.i_photoUpload;
  A.i_photoUpload = async (val, el) => {
    const t = el.dataset.target;
    if (t !== 'itemDraft' && t !== 'priceDraft') return _up(val, el);
    if (!S.assets) return;
    const files = [...(el.files || [])]; const out = [];
    UI.toast('上傳中…');
    for (const f of files) { try { out.push(await TMS.uploadPhoto(S.assets, f, { role: t === 'priceDraft' ? 'receipt' : 'front' })); } catch (e) { UI.toast('照片上傳失敗：' + (e.message || e.code || e)); } }
    P().draft.photos = (P().draft.photos || []).concat(out); rerender(); if (out.length) UI.toast('✓ 已上傳 ' + out.length + ' 張');
  };

  /* ── 記錄價格（原價／多層折扣／實付／幣別） ── */
  UI.newPriceParams = (a, b, c) => newPriceParams(a, b, c);
  /** 新增購買紀錄：旅行預設「不指定」；只有從旅行頁 DAY 進來（opts.tripId）才帶入旅行與那一天的日期 */
  /** 新購買紀錄的幣別：有店家 → 店家所在國家的幣別；從旅行進來 → 旅行國家的幣別；都沒有（日常購物、不指定店家）→ 預設幣別（預設 TWD），不沿用上一筆的外幣 */
  function newCurrency(pl, opts, last) {
    if (pl && S.cfg.countryCurrency[pl.countryId]) return S.cfg.countryCurrency[pl.countryId];
    const t = opts && opts.tripId && db().trips[opts.tripId];
    if (t && S.cfg.countryCurrency[t.countryId]) return S.cfg.countryCurrency[t.countryId];
    if (pl && last && last.placeId === pl.id && last.currency) return last.currency;
    return TM.defaultCurrency(S.cfg);
  }
  function newPriceParams(itemId, placeId, opts) {
    opts = opts || {};
    const pl = placeId && db().places[placeId];
    const today = UI.today();
    const last = TM.pricesOf(db(), itemId).slice(-1)[0];
    return { itemId, priceId: null, fromTrip: opts.tripId || null, draft: { placeId: placeId || (opts.noLastPlace ? null : last && last.placeId) || null, tripId: opts.tripId || null, date: opts.date || today, currency: newCurrency(pl, opts, last), currencyAuto: true,
      originalPrice: null, discounts: [], finalPrice: null, quantity: 1, priceNote: '', photos: [] } };
  }
  A.newPrice = (itemId) => UI.go('price', newPriceParams(itemId, (db().items[itemId].placeIds || [])[0]));
  A.editPrice = (id) => {
    const r = db().prices[id];
    if (!r) return UI.toast('⚠️ 找不到這筆購買紀錄');
    // 編輯＝同一筆（priceId 不變）；畫面只用一個日期欄位，帶入原本的購買日期
    const draft = clone(r); draft.date = r.purchaseDate || r.date || ''; delete draft.purchaseDate;
    draft.discounts = draft.discounts || []; draft.photos = draft.photos || [];
    UI.go('price', { itemId: r.itemId, priceId: id, draft });
  };
  UI.views.price = (p) => {
    const it = db().items[p.itemId], d = p.draft;
    if (!it) return { html: UI.header('找不到') };
    const pl = d.placeId && db().places[d.placeId];
    return { form: true,
      html: UI.header(p.priceId ? '編輯購買紀錄' : '新增購買紀錄') + (UI.purchaseHeadHtml ? UI.purchaseHeadHtml(it, pl) : '<div class="note">' + esc(UI.itemTitle(it)) + '</div>') + (p.priceId ? '<p class="muted" style="font-size:12px;margin:4px 0 10px">商品不能在這裡更換；要記到別的商品，請刪除這筆後在該商品新增。</p>' : '') +
        '<div class="field"><label>在哪裡買</label><button class="btn block" style="justify-content:flex-start;font-weight:500" data-a="priceWhere">' + (pl ? '📍 ' + esc(pl.name) + ' <span class="muted">' + esc(UI.areaText(pl)) + '</span>' : '選擇地點（選填）') + '</button></div>' +
        '<div class="timepair"><div style="flex:1"><label class="flabel">購買日期</label>' + UI.dateField(d.date || '', 'f:date') + '</div><div style="flex:0 0 90px"><label class="flabel">數量</label><input class="inp" inputmode="numeric" data-f="quantity" data-num value="' + (d.quantity ?? 1) + '"></div></div>' +
        '<div class="field"><label>原始幣別<small class="muted">（買的時候用的幣別；預設 ' + esc(TM.defaultCurrency(S.cfg)) + '）</small></label><div class="chips">' + S.cfg.currencies.map((c) => chip(d.currency === c.id, 'prCur', c.id, esc(c.id))).join('') + '<button class="chip sm" data-a="prCurOther">其他</button></div></div>' +
        '<div class="field"><label>原價（不知道就留空）</label><input class="inp" inputmode="decimal" data-i="prOrig" value="' + (d.originalPrice ?? '') + '" placeholder="例：1280"></div>' +
        '<div class="field"><label>折扣（可以多層，依順序計算）</label><div id="prDisc">' + discountsHtml(d) + '</div></div>' +
        '<div class="field"><label>實際付款（不填就用計算結果）</label><input class="inp" inputmode="decimal" data-i="prFinal" value="' + (d.finalPrice ?? '') + '" placeholder="只記得實付金額也可以只填這裡"></div>' +
        '<div id="prSummary">' + summaryHtml(p) + '</div>' +
        '<div class="field"><label>備註</label><input class="inp" data-f="priceNote" value="' + esc(d.priceNote || '') + '" placeholder="例：週末特賣"></div>' +
        (UI.purchaseTripHtml ? UI.purchaseTripHtml(d) : '') +
        '<div class="field"><label>價格標籤／折扣牌／收據照片</label>' + (S.assets ? '<label class="btn sm" style="cursor:pointer">' + UI.icon('camera') + ' 上傳<input type="file" accept="image/*" multiple hidden data-i="photoUpload" data-target="priceDraft"></label>' : '<p class="muted">照片需要連上雲端後才能上傳。</p>') + UI.photosHtml(d.photos, 'prPhotoDel') + '<p class="muted" style="margin:6px 0 0">照片只是參考；系統不會自動讀取收據內容，價格以你輸入的為準。</p></div>' +
        (p.priceId ? '<button class="btn danger sm" data-a="priceDelete">刪除這筆價格</button>' : '') +
        '<div style="height:90px"></div><div class="stickyfoot"><div class="inner btnrow"><button class="btn" data-a="back">取消</button><button class="btn pri" style="flex:2" data-a="priceSave">儲存</button></div></div>' };
  };
  function discountsHtml(d) {
    const types = S.cfg.discountTypes;
    return (d.discounts || []).map((x, i) => {
      const t = types.find((y) => y.id === x.type) || {};
      return '<div class="card" style="margin-bottom:8px;padding:10px"><div class="timepair"><select class="inp" data-i="prDType" data-idx="' + i + '">' + types.filter((y) => y.id !== 'none').map((y) => '<option value="' + y.id + '"' + (y.id === x.type ? ' selected' : '') + '>' + (y.icon ? y.icon + ' ' : '') + esc(y.label) + '</option>').join('') + '</select><button class="x" style="border:0;background:var(--sunk);border-radius:99px;width:34px;height:34px;flex:none" data-a="prDDel" data-x="' + i + '">✕</button></div>' +
        (t.value == null ? '<div class="timepair" style="margin-top:8px">' + (t.mode === 'either' ? '<div class="seg" style="flex:0 0 120px"><button class="' + (x.mode === 'percent' ? 'on' : '') + '" data-a="prDMode" data-x="' + i + ':percent">%</button><button class="' + (x.mode === 'amount' ? 'on' : '') + '" data-a="prDMode" data-x="' + i + ':amount">金額</button></div>' : '') +
          '<input class="inp" inputmode="decimal" data-i="prDVal" data-idx="' + i + '" value="' + (x.value ?? '') + '" placeholder="' + (x.mode === 'percent' ? '折扣 %，例：20' : '折抵金額，例：300') + '"></div>' : '') +
        '<input class="inp" style="margin-top:8px" data-i="prDLabel" data-idx="' + i + '" value="' + esc(x.label || '') + '" placeholder="折扣名稱，例：會員 8 折、App Coupon"></div>';
    }).join('') + '<select class="inp" data-i="prDAdd"><option value="">＋ 新增折扣…</option>' + S.cfg.discountTypes.filter((y) => y.id !== 'none').map((y) => '<option value="' + y.id + '">' + (y.icon ? y.icon + ' ' : '') + esc(y.label) + '</option>').join('') + '</select>';
  }
  function summaryHtml(p) {
    const d = p.draft, c = TM.computePrice(d);
    if (c.final == null) return '<div class="note">⚪ 實付金額未知（可以只填實付）</div>';
    const cmp = TM.compareToLast(db(), p.itemId, c.final, d.currency, p.priceId);
    const cmpHtml = !cmp ? '' : cmp.state === 'cheaper' ? '<div class="pill match" style="margin-top:6px">🟢 比上次便宜 ' + money(-cmp.diff, d.currency) + (cmp.isLowest ? '・⭐ 我買過的最低價' : '') + '</div>' : cmp.state === 'higher' ? '<div class="pill nomatch" style="margin-top:6px">' + UI.icon('warn') + ' 比上次貴 ' + money(cmp.diff, d.currency) + '</div>' : '<div class="pill warn" style="margin-top:6px">🟡 和上次差不多</div>';
    return '<div class="card" style="background:var(--primary-soft);border-color:var(--primary-light)"><div style="font-size:15px">' + (c.original != null ? money(c.original, d.currency) + ' → ' : '') + '<b style="font-size:19px">' + price(c.final, d.currency, { fx: d.fxAtRecord }) + '</b>' + (c.saved ? ' <span class="muted">省 ' + money(c.saved, d.currency) + '</span>' : '') + '</div>' +
      (c.steps.length ? '<div class="muted" style="margin-top:4px">原價' + c.steps.map((s) => ' → ' + esc(s.label) + (s.cut != null ? '（-' + money(s.cut, d.currency) + '）' : '')).join('') + ' → 實付</div>' : '') +
      (!c.finalIsComputed && c.afterDiscount != null && c.afterDiscount !== c.final ? '<div class="muted">折後計算 ' + money(c.afterDiscount, d.currency) + '，實付以你輸入的 ' + money(c.final, d.currency) + ' 為準</div>' : '') +
      UI.priceOrigHtml(c.final, d.currency, d.fxAtRecord) + cmpHtml + '</div>';
  }
  const refreshPrice = () => { const p = P(); const a = $('#prSummary'); if (a) a.innerHTML = summaryHtml(p); };
  const refreshDisc = () => { const b = $('#prDisc'); if (b) b.innerHTML = discountsHtml(P().draft); refreshPrice(); };
  // 全形數字（１２８０）、全形小數點也要能讀；讀不出來就是 null，不存成 NaN
  const num = (v) => { if (v === '' || v == null) return null; const t = String(v).replace(/[０-９．]/g, (c) => (c === '．' ? '.' : String.fromCharCode(c.charCodeAt(0) - 0xFEE0))).replace(/[,，\s¥$₩€円元]/g, ''); const n = parseFloat(t); return isNaN(n) ? null : n; };
  A.i_prOrig = (v) => { P().draft.originalPrice = num(v); refreshPrice(); };
  A.i_prFinal = (v) => { P().draft.finalPrice = num(v); refreshPrice(); };
  A.i_prDAdd = (v, el) => {
    if (!v) return; const t = S.cfg.discountTypes.find((y) => y.id === v);
    P().draft.discounts.push({ type: v, label: t.value != null ? t.label : t.id === 'custom' ? '' : t.label, mode: t.mode === 'either' ? 'percent' : t.mode, value: t.value ?? null });
    el.value = ''; refreshDisc();
  };
  A.i_prDType = (v, el) => { const x = P().draft.discounts[+el.dataset.idx]; const t = S.cfg.discountTypes.find((y) => y.id === v); Object.assign(x, { type: v, label: t.label, mode: t.mode === 'either' ? x.mode || 'percent' : t.mode, value: t.value ?? x.value }); refreshDisc(); };
  A.i_prDVal = (v, el) => { P().draft.discounts[+el.dataset.idx].value = num(v); refreshPrice(); };
  A.i_prDLabel = (v, el) => { P().draft.discounts[+el.dataset.idx].label = v; refreshPrice(); };
  A.prDMode = (x) => { const [i, m] = x.split(':'); P().draft.discounts[+i].mode = m; refreshDisc(); };
  A.prDDel = (i) => { P().draft.discounts.splice(+i, 1); refreshDisc(); };
  A.prCur = (c) => { const d = P().draft; d.currency = c; d.currencyAuto = false; rerender(); };
  A.prCurOther = () => UI.dialog('其他幣別', '<input class="inp" data-i="prCurInput" placeholder="ISO 代碼，例：THB、SGD" style="text-transform:uppercase">', [{ label: '取消', a: 'closeSheet' }, { label: '使用', a: 'prCurOk', cls: 'pri' }]);
  A.i_prCurInput = (v) => { S._cur = v.trim().toUpperCase(); };
  A.prCurOk = () => { if (S._cur && /^[A-Z]{3}$/.test(S._cur)) { P().draft.currency = S._cur; P().draft.currencyAuto = false; } UI.closeSheet(); rerender(); };
  A.prTrip = (t) => { const d = P().draft; d.tripId = !t || d.tripId === t ? null : t; rerender(); };
  A.prPhotoDel = (i) => { P().draft.photos.splice(+i, 1); rerender(); };
  A.priceWhere = () => UI.openSheet('linkPlace', { q: '', forDraft: true, single: true });
  A.priceSave = async (force) => {
    const p = P(); const d = clone(p.draft); delete d.currencyAuto;
    // 指定了旅行但日期不在旅行期間 → 不默默存成錯誤關聯，讓使用者決定
    const prob = d.tripId && TM.purchaseTripProblem(d, db().trips[d.tripId]);
    if (prob) return UI.dialog('購買日期不在這趟旅行期間', '<p>' + esc(prob) + '。</p>', [{ label: '修改購買日期', a: 'prFixDate' }, { label: '取消旅行關聯', a: 'prDropTrip', cls: 'pri' }]);
    if (d.quantity != null && isNaN(d.quantity)) d.quantity = 1;
    const c = TM.computePrice(d);
    if (c.final == null && d.originalPrice == null) return UI.toast('請至少填原價或實付');
    const ok = await UI.async(() => (p.priceId ? R().updatePrice(p.priceId, d) : R().addPrice(p.itemId, d)), p.priceId ? '✓ 已更新購買紀錄' : '✓ 已記錄價格（舊價格都保留）');
    if (!ok) return;
    const prev = S.stack[S.stack.length - 2];
    const saved = p.priceId ? db().prices[p.priceId] : ok;
    if (prev && (prev.view === 'item' && prev.params.id === p.itemId || prev.view === 'trip' && p.fromTrip)) UI.back(); else UI.go('item', { id: p.itemId }, { replace: true });
    // 沒有指定旅行、但日期落在某趟旅行期間 → 只提示，不自動加入
    const sug = saved && !saved.tripId && TM.suggestTripForPurchase(S.cfg, db(), saved);
    if (sug) { S._sugPurchase = { id: saved.id, tripId: sug.id }; setTimeout(() => UI.dialog('這筆資料可能與「' + sug.name + '」有關', '<p>購買日期 ' + esc(TM.purchaseDate(saved).replace(/-/g, '/')) + ' 在這趟旅行期間（' + esc(sug.startDate.replace(/-/g, '/') + '～' + sug.endDate.replace(/-/g, '/')) + '）。要記在這趟旅行裡嗎？</p>', [{ label: '保持獨立', a: 'closeSheet' }, { label: '加入這趟旅行', a: 'prSugJoin', cls: 'pri' }]), 250); }
  };
  A.prFixDate = () => { UI.closeSheet(); setTimeout(() => { const b = document.querySelector('.df'); if (b) b.click(); }, 60); };
  A.prDropTrip = () => { UI.closeSheet(); P().draft.tripId = null; A.priceSave(); };
  A.prSugJoin = async () => { const x = S._sugPurchase; UI.closeSheet(); if (!x) return; await UI.async(() => R().updatePrice(x.id, { tripId: x.tripId }), '✓ 已加入這趟旅行'); UI.render(); };
  A.priceDelete = () => UI.dialog('刪除這筆價格？', '', [{ label: '取消', a: 'closeSheet' }, { label: '刪除', a: 'priceDeleteDo', cls: 'danger' }]);
  A.priceDeleteDo = () => { const p = P(); UI.closeSheet(); UI.async(() => R().remove('price', p.priceId), '已刪除').then(() => UI.back()); };

  /* ── 旅行結束後：快速留下記憶（10～30 秒） ── */
  A.tripMemories = (tripId) => {
    const vs = Object.values(db().visits).filter((v) => v.tripId === tripId);
    const placeIds = [...new Set(vs.map((v) => v.placeId))].filter((id) => db().places[id]);
    UI.openSheet('tripMem', { tripId, placeIds, kind: 'product', placeId: placeIds[0] || null, name: '', flag: 'wantAgain', made: [] });
  };
  UI.sheets.tripMem = (sp) => {
    const kinds = [['product', 'wantAgain', '🛍️ 下次想再買'], ['food', 'wantAgain', '🍜 下次想再吃'], ['drink', 'wantAgain', '🧋 下次要喝'], ['dessert', 'wantAgain', '🍰 下次要吃甜點'], ['feature', 'wow', '✨ 特別發現'], ['reminder', 'remind', '📌 下次記得'], ['missed', 'missed', '⏳ 這次沒做到'], ['product', 'neverAgain', '❌ 下次不要再買'], ['product', 'favorite', '⭐ 特別喜歡']];
    const cur = kinds.find((k) => k[0] === sp.kind && k[1] === sp.flag) || kinds[0];
    return { title: '⭐ 這次旅行想留下什麼？',
      body: '<div class="chips">' + kinds.map((k) => chip(k === cur, 'tmKind', k[0] + ':' + k[1], k[2])).join('') + '</div>' +
        '<div class="field"><label>內容</label><input class="inp" data-i="tmName" value="' + esc(sp.name) + '" placeholder="例：當地限定餅乾"></div>' +
        (sp.placeIds.length ? '<div class="field"><label>在哪裡</label><div class="chips">' + sp.placeIds.map((id) => chip(sp.placeId === id, 'tmPlace', id, esc(db().places[id].name))).join('') + '</div></div>' : '') +
        (sp.made.length ? '<div class="note">已留下：' + sp.made.map(esc).join('、') + '</div>' : ''),
      foot: '<button class="btn" data-a="closeSheet">完成</button><button class="btn pri" style="flex:2" data-a="tmAdd">留下這一筆</button>' };
  };
  A.tmKind = (x) => { const [k, f] = x.split(':'); SP().kind = k; SP().flag = f; UI.renderSheet(); };
  A.tmPlace = (x) => { SP().placeId = SP().placeId === x ? null : x; UI.renderSheet(); };
  A.i_tmName = (v) => { SP().name = v; };
  A.tmAdd = async () => {
    const sp = SP(); if (!sp.name.trim()) return UI.toast('請輸入內容');
    const it = { kind: sp.kind, name: sp.name.trim(), placeIds: sp.placeId ? [sp.placeId] : [] };
    if (sp.flag === 'wantAgain') it.wantAgain = true; if (sp.flag === 'wow') it.wow = true; if (sp.flag === 'remind') it.remind = true; if (sp.flag === 'favorite') it.favorite = true;
    if (sp.flag === 'neverAgain') it.status = 'neverAgain';
    const r = await UI.async(() => R().createItem(it));
    if (r) { sp.made.push(r.name); sp.name = ''; UI.renderSheet(); setTimeout(() => { const i = $('[data-i="tmName"]'); i && i.focus(); }, 30); }
  };

  /* ── 匯率（只作輔助顯示；不會改歷史價格） ── */
  A.fxSheet = () => UI.openSheet('fx', { draft: clone(S.cfg.fx || {}) });
  UI.sheets.fx = (sp) => ({ title: '💱 匯率（選填）',
    body: '<p class="muted" style="margin-top:0">不用填也能換算：先用線上匯率（ExchangeRate-API，免金鑰）；拿不到時用預設參考匯率（約近 3 年平均，不是當日匯率）。這裡填的數字會優先於預設參考匯率。每筆購買紀錄會固定存下「當時用的匯率」，之後匯率變動不會改到舊紀錄。</p>' +
      S.cfg.currencies.filter((c) => c.id !== 'TWD').map((c) => { const f = sp.draft[c.id] || {}; const fb = TM.FX_FALLBACK[c.id]; return '<div style="display:flex;gap:8px;align-items:center;margin:8px 0"><span style="width:70px">1 ' + c.id + ' =</span><input class="inp" inputmode="decimal" data-i="fxRate" data-cur="' + c.id + '" value="' + (f.rate ?? '') + '" placeholder="' + (fb ? '預設 ' + fb : '沒有預設，可自填') + '"><span>TWD</span></div>'; }).join(''),
    foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="fxSave">儲存</button>' });
  A.i_fxRate = (v, el) => { const d = SP().draft; const n = parseFloat(v); if (isNaN(n) || !v) delete d[el.dataset.cur]; else d[el.dataset.cur] = { to: 'TWD', rate: n, date: UI.today() }; };
  A.fxSave = () => { const d = SP().draft; UI.async(() => R().saveConfigPatch({ fx: d }), '✓ 已儲存匯率').then(() => UI.closeSheet()); };
})(window);
