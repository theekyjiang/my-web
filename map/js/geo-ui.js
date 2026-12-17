/* 我的旅行地圖 — 商圈、地址連動、自動完成（介面）
 * 任何行政區都走同一套：UI.bdSectionHtml(nodeId, ctx) → 查看商圈、搜尋商圈、新增商圈、新增其他地點。
 * 不寫死任何行政區；有資料就顯示，沒有資料也一定看得到「＋ 新增商圈」。
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const D = root.TM_DEFAULTS;
  const R = () => S.repo, db = () => S.repo.db;
  const P = () => UI.top().params;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const redraw = () => { if (S.sheet) { UI.renderSheet(); return; } const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  const nm = (n) => (n ? n.label || n.name : '');
  const pathText = (id) => TM.geoPath(S.cfg, id).join('・');

  /* ── 常用次數（排序用：我用過的地區優先一點） ── */
  UI.geoUsed = () => {
    const u = {};
    for (const p of Object.values(db().places)) if (!p.deleted) for (const k of ['countryId', 'regionId', 'cityId', 'adminId', 'tourismId']) if (p[k]) u[p[k]] = (u[p[k]] || 0) + 1;
    for (const t of Object.values(db().trips)) for (const id of t.destinations || []) u[id] = (u[id] || 0) + 2;
    return u;
  };

  /* ── 自動完成結果（分組、完整層級、搜尋更多） ── */
  UI.acHtml = (q, opt) => {
    opt = opt || {};
    const r = TM.autocomplete(S.cfg, q, { scope: opt.scope, used: UI.geoUsed(), limit: opt.more ? 80 : opt.limit || 12, levels: opt.levels, onlyScope: opt.onlyScope, country: opt.scopeCountry });
    if (!TM.longEnough(q)) return '<p class="muted ac-hint">中文輸入 1 個字、英文輸入 2 個字母就會開始建議</p>';
    let html = '';
    if (opt.address) html += opt.address;
    if (!r.items.length) return opt.address ? html + (opt.footer || '') : html + '<div class="mini-empty ac-none">找不到「' + esc(q) + '」' + (opt.emptyExtra || '') + '</div>';
    html += r.groups.map((g) => '<div class="ac-g"><div class="lvl">' + esc(g.label) + '</div>' + g.items.map((it) => {
      const n = it.node, path = it.path.slice(0, -1).join('・');
      const isC = n.level === 'country';
      return '<button class="ac-row" data-a="' + (isC && opt.countryAction ? opt.countryAction : opt.action) + '" data-x="' + esc(it.id) + '"' + (opt.extra || '') + '><span class="ic">' + (isC ? (n.flag || '') : UI.icon(n.level === 'tourism' ? 'shop' : n.level === 'admin' ? 'layers' : 'pin')) + '</span><span class="body"><b>' + esc(nm(n)) + (opt.sel && opt.sel.includes(it.id) ? ' <span class="pill match">已選</span>' : '') + (n.isPreset ? '' : n.custom ? ' <span class="pill">我建立的</span>' : '') + '</b><small>' + esc(path || (isC ? '國家' : '')) + (it.matched ? '　' + esc(it.matched) : '') + '</small></span></button>';
    }).join('') + '</div>').join('');
    if (r.total > r.items.length && !opt.more) html += '<button class="linkbtn ac-more" data-a="' + (opt.moreAction || 'acMore') + '">搜尋更多「' + esc(q) + '」（共 ' + r.total + ' 筆）</button>';
    return html + (opt.footer || '');
  };
  /** 輸入去抖動：180ms 後才計算（本機資料，計算本身 < 30ms） */
  const timers = {};
  UI.debounce = (key, fn, ms) => { clearTimeout(timers[key]); timers[key] = setTimeout(fn, ms == null ? 180 : ms); };

  /* ── 搜尋頁：可能的地方（三層：我的資料＋內建資料 → 外部搜尋 → 手動新增） ── */
  UI.suggestHtml = (q) => {
    q = (q || '').trim(); if (!q) return '';
    if (!TM.longEnough(q)) return '<p class="muted ac-hint">中文 1 個字、英文 2 個字母就會開始建議</p>';
    const more = S.sugMore === q;
    const r = TM.searchAll(S.cfg, db(), q, { limit: more ? 40 : 7, used: UI.geoUsed() });
    const row = (it) => {
      const a = it.kind === 'place' ? 'openPlace' : it.kind === 'trip' ? 'openTrip' : it.kind === 'poi' ? 'openPoi' : it.kind === 'gn' ? 'gnAdd' : it.kind === 'item' ? 'openItem' : 'openNode';
      const ph = it.kind === 'place' && UI.photoOfPlace ? UI.photoOfPlace(it.place) : null;
      const ic = it.kind === 'item' ? UI.icon('item') : it.kind === 'poi' ? UI.catIcon(it.node.category) : it.kind === 'gn' ? UI.icon('globe') : ph ? '<img loading="lazy" decoding="async" src="' + esc(root.TMStore.thumbUrl(ph)) + '" alt="">' : it.kind === 'place' ? UI.catIcon(it.place.category) : it.kind === 'trip' ? UI.icon('route') : it.node && it.node.level === 'country' ? (it.node.flag || UI.icon('flag')) : UI.icon(it.node && it.node.level === 'tourism' ? 'shop' : 'pin');
      const badge = it.kind === 'place' ? (it.fav ? '<i class="fv">' + UI.icon('heart') + '</i>' : '') + (it.visited ? '<i class="vs">去過</i>' : it.wish ? '<i class="ws">想去</i>' : '<i class="mine">我的</i>') : '';
      return '<button class="sg-row" data-a="' + a + '" data-x="' + esc(it.id) + '"><span class="sg-ic">' + ic + '</span><span class="sg-tx"><b>' + esc(it.title) + '</b><small>' + esc(it.path.join('・') || '') + '</small></span><span class="sg-ty">' + esc(it.type) + badge + '</span></button>';
    };
    const ext = S.extRes && S.extRes.q === q ? S.extRes : null;
    let h = '<section class="sg"><div class="sg-k">可能的地方' + (r.total ? '<span>' + r.total + '</span>' : '') + '</div>';
    if (r.items.length) {
      const G = [['place', '我的地點・商家', (x) => x.kind === 'place'], ['item', '商品', (x) => x.kind === 'item'], ['sight', '景點', (x) => x.kind === 'poi' && ['sight', 'exp'].includes(x.node.category)], ['food', '餐廳・市場', (x) => x.kind === 'poi' && x.node.category === 'food'], ['shop', '購物', (x) => x.kind === 'poi' && x.node.category === 'shop'], ['move', '交通・住宿', (x) => x.kind === 'poi' && ['move', 'stay'].includes(x.node.category)],
        ['geo', '目的地・地區・商圈', (x) => x.kind === 'geo' || x.kind === 'gn'], ['trip', '旅行', (x) => x.kind === 'trip']];
      // 第一筆永遠是最相關的；其餘依類型分組
      h += row(r.items[0]);
      const rest = r.items.slice(1);
      for (const [, label, f] of G) { const l = rest.filter(f); if (l.length) h += '<div class="sg-g">' + label + '</div>' + l.map(row).join(''); }
    }
    else h += '<p class="sg-none">我的資料和內建資料裡沒有「' + esc(q) + '」。</p>';
    if (r.total > r.items.length) h += '<button class="sg-more" data-a="sugMore" data-x="' + esc(q) + '">查看更多結果（' + r.total + '）→</button>';
    // 第三層：外部搜尋（找不到或使用者主動要求才用）
    if (ext) {
      h += '<div class="sg-k ext">外部搜尋</div>' + (ext.loading ? '<p class="sg-none">搜尋中……</p>' : ext.items.length ? ext.items.map((x, i) => '<div class="sg-row ext"><span class="sg-ic">' + UI.icon('globe') + '</span><span class="sg-tx"><b>' + esc(x.name) + '</b><small>' + esc(x.address || '') + '</small><small class="src">' + esc(x.adapterLabel) + '</small></span><button class="btn sm pri" data-a="extAdd" data-x="' + i + '">＋ 加入我的地圖</button></div>').join('') :
        '<p class="sg-none">' + (ext.tried.length ? ext.tried.map((t) => esc(t.label) + '：' + esc(t.ok ? '沒有結果' : t.reason || '無法使用')).join('<br>') : '尚未設定外部地點搜尋') + (ext.errors.length ? '<br>' + ext.errors.map((e) => esc(e.label) + '：' + esc(e.reason)).join('<br>') : '') + '</p>');
    } else h += '<button class="sg-more" data-a="extSearch" data-x="' + esc(q) + '">' + UI.icon('globe') + ' ' + (r.total ? '用外部服務再找找' : '到外部搜尋「' + esc(q) + '」') + '</button>';
    h += '<button class="sg-add" data-a="addFlow" data-x="place" data-y="' + esc(q) + '">＋ 手動新增「' + esc(q) + '」<small>選國家 → 城市 → 行政區 → 商圈 → 地址 → 地圖選點</small></button>';
    return h + '</section>';
  };
  /* ── GeoNames 本地城市：用到時才載入（約 650KB），之後都在本機搜尋 ── */
  let gnP = null;
  UI.ensureGeoNames = () => gnP || (gnP = fetch('data/gn-cities.json').then((r) => r.json()).then((d) => { TM.setGeoNames(d); }).catch(() => null));
  A.gnAdd = async (x) => {
    const [, name, cc, lat] = x.split(':');
    const row = (TM.searchAll(S.cfg, db(), name, { limit: 400 }).all || []).find((it) => it.id === x);
    const r = row && row.gn; if (!r) return;
    const n = await UI.async(() => R().createDestination({ name: r[0], countryId: r[3], lat: r[1], lng: r[2], type: 'city' }));
    if (!n) return;
    await R().save('geo', Object.assign({}, R().db.geo[n.id], { en: r[0], source: 'GeoNames', sourceUrl: 'https://www.geonames.org/', confidence: 'high', approx: false }));
    S.cfg = R().config(); UI.toast('✓ 已建立目的地「' + r[0] + '」（GeoNames）'); UI.go('node', { nodeId: n.id });
  };
  A.sugMore = (q) => { S.sugMore = q; const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  A.extSearch = async (q) => {
    S.extRes = { q, loading: true, items: [], tried: [], errors: [] }; UI.render();
    const r = await TM.searchExternal(q, { cfg: S.cfg });
    S.extRes = Object.assign({ q }, r); const y = window.scrollY; UI.render(); window.scrollTo(0, y);
  };
  A.extAdd = async (i) => {
    const x = S.extRes && S.extRes.items[+i]; if (!x) return;
    const d = TM.placeFromExternal(S.cfg, x);
    const p = await UI.async(() => R().createPlace ? R().createPlace(d) : R().save('place', Object.assign({ id: 'p' + Date.now().toString(36), createdAt: new Date().toISOString() }, d)), '✓ 已加入我的地圖');
    if (p) UI.go('place', { id: p.id, justCreated: true });
  };

  /* ═════════════ 精選地點頁（景點／市場／餐廳／車站…）═════════════ */
  const PREC = { exact: '精確座標', representative: '代表位置（範圍較大的地點）', area: '區域代表位置', approximate: '概略位置' };
  const CONF = { high: '高', medium: '中（待逐筆查證）', low: '低' };
  UI.views.poi = ({ id }) => {
    const p = S.cfg.pois[id]; if (!p) return { html: UI.header('找不到地點') };
    const chain = TM.ancestors(S.cfg, p.parent);
    const area = chain.filter((n) => n.level === 'tourism');
    const admin = chain.find((n) => n.level === 'admin');
    const mine = Object.values(db().places).find((x) => x.curatedId === id && !x.deleted);
    const type = (D.POI_TYPE_LABEL || {})[p.type] || '景點';
    const near = Object.values(S.cfg.pois).filter((x) => x.id !== id).map((x) => ({ x, d: UI.km(p.lat, p.lng, x.lat, x.lng) })).filter((o) => o.d < 2.5).sort((a, b) => a.d - b.d).slice(0, 6);
    const rel = [...area, ...(admin ? TM.getBusinessDistricts(S.cfg, { areaId: admin.id }).filter((b) => !area.includes(b)).slice(0, 4) : [])];
    const sum = mine ? UI.summary(mine) : null;
    return { live: true, html: '<div class="tbar"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><span></span><button class="ds-pill" data-a="poiMap" data-x="' + id + '">' + UI.icon('globe') + ' 地圖</button></div>' +
      '<header class="pi"><nav class="pi-path">' + chain.filter((n) => n.level !== 'tourism').map((n) => '<button data-a="openNode" data-x="' + n.id + '">' + esc(nm(n)) + '</button>').join('<i>→</i>') + '</nav>' +
      (area.length ? '<button class="pi-bd" data-a="openNode" data-x="' + area[area.length - 1].id + '"><small>AREA</small>' + esc(nm(area[area.length - 1])) + '</button>' : '') +
      '<div class="pi-t"><h1>' + esc(p.name) + '</h1></div>' + (p.local || p.en ? '<p class="pi-sub">' + esc([p.local !== p.name ? p.local : '', p.en].filter(Boolean).join('　')) + '</p>' : '') +
      '<p class="pi-stat"><span>' + UI.catIcon(p.category) + ' ' + esc(type) + '</span>' + (p.recommended ? '<span>推薦</span>' : '') + (sum && sum.visits.length ? '<span>去過 ' + sum.visits.length + ' 次</span>' : '') + (mine && mine.favorite ? '<span>' + UI.icon('heart') + ' 已收藏</span>' : '') + '</p>' +
      (p.desc ? '<p class="poi-desc">' + esc(p.desc) + '</p>' : '') + '</header>' +
      '<div class="poi-acts"><button class="btn' + (mine && mine.favorite ? ' pri' : '') + '" data-a="poiDo" data-x="fav" data-y="' + id + '">' + UI.icon('heart') + (mine && mine.favorite ? ' 已收藏' : ' 收藏') + '</button><button class="btn" data-a="poiDo" data-x="trip" data-y="' + id + '">＋ 加入旅行</button><button class="btn" data-a="poiDo" data-x="visit" data-y="' + id + '">＋ 足跡／照片</button><button class="btn" data-a="poiDo" data-x="spend" data-y="' + id + '">＋ 記錄花費</button></div>' +
      UI.ds.section('地點資料', { en: 'DATA' }) + '<dl class="poi-kv"><dt>類型</dt><dd>' + esc(type) + '</dd><dt>行政區</dt><dd>' + esc(TM.geoPath(S.cfg, admin ? admin.id : p.parent).join('・')) + '</dd>' +
        '<dt>地址</dt><dd>' + (p.address ? esc(p.address) + (p.addressLang === 'ja' ? ' <small>（日文地址）</small>' : '') : '<span class="unknown-txt">未收錄（不確定的地址不寫）</span>') + '</dd>' +
        '<dt>座標</dt><dd>' + p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) + '<small>' + UI.accuracyHtml(p) + '</small></dd>' +
        '<dt>可信度</dt><dd>' + esc(TM.CONFIDENCE_LABEL[p.confidence] || p.confidence) + (p.verifySource ? '<small>查證：' + esc(p.verifySource) + '・' + esc(p.verifiedAt || '') + '</small>' : p.confidence === 'low' ? '<small>目前資料精度有限，不代表資料錯誤</small>' : '') + '</dd><dt>資料來源</dt><dd>' + esc(p.source) + '<small>建立 ' + esc(p.createdAt || '') + '・更新 ' + esc(p.updatedAt || '') + '</small></dd>' +
        ((p.aliases || []).length ? '<dt>別名</dt><dd>' + esc(p.aliases.join('、')) + '</dd>' : '') + '</dl>' +
      (rel.length ? UI.ds.section('相關商圈', { en: 'AREAS' }) + '<div class="chips">' + rel.map((b) => '<button class="chip sm" data-a="openNode" data-x="' + b.id + '">' + esc(nm(b)) + '</button>').join('') + '</div>' : '') +
      (near.length ? UI.ds.section('附近地點', { en: 'NEARBY' }) + '<div class="ixl">' + near.map((o, k) => '<button class="ix" data-a="openPoi" data-x="' + o.x.id + '"><span class="ix-n">' + UI.catIcon(o.x.category) + '</span><span class="ix-tx"><b>' + esc(o.x.name) + '</b><small>' + esc((D.POI_TYPE_LABEL || {})[o.x.type] || '') + '　' + (o.d < 1 ? Math.round(o.d * 1000) + ' m' : o.d.toFixed(1) + ' km') + '</small></span></button>').join('') + '</div>' : '') +
      (mine ? '<div class="ds-links"><button data-a="openPlace" data-x="' + mine.id + '">我的紀錄（' + (sum.visits.length) + ' 次造訪）→</button></div>' : '') };
  };
  UI.km = (a, b, c, d) => { const r = Math.PI / 180; const x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; };
  A.openPoi = (id) => UI.go('poi', { id });
  A.poiMap = (id) => { const p = S.cfg.pois[id]; UI.openSheet('poiMap', { id, lat: p.lat, lng: p.lng }); };
  UI.sheets.poiMap = (sp) => ({ title: S.cfg.pois[sp.id].name, body: '<div id="poimap" style="height:56vh;border-radius:8px;overflow:hidden"></div><p class="muted" style="margin-top:8px">' + esc(PREC[S.cfg.pois[sp.id].precision] || '') + '</p>', after: () => { const el = $('#poimap'); if (!el || el.dataset.on) return; el.dataset.on = '1'; const pk = root.TMMap.createPicker(el, { lat: sp.lat, lng: sp.lng, exact: true, zoom: 15 }, S.cfg, () => {}); if (pk && pk.map) pk.map.off('click'); } });
  /** 景點 → 我的地點（只建一次），再收藏／加入旅行／新增足跡／記錄花費 */
  A.poiDo = async (act, el) => {
    const id = el.dataset.y;
    const pl = await UI.async(() => R().placeFromPoi(id)); if (!pl) return;
    S.cfg = R().config();
    if (act === 'fav') { const cur = db().places[pl.id]; await UI.async(() => R().save('place', Object.assign({}, cur, { favorite: !cur.favorite, favoritedAt: new Date().toISOString() }))); UI.toast(cur.favorite ? '已取消收藏' : '✓ 已收藏'); const y = window.scrollY; UI.render(); window.scrollTo(0, y); return; }
    if (act === 'trip') return UI.openSheet('poiTrip', { placeId: pl.id });
    if (act === 'visit') return A.newVisit ? A.newVisit(pl.id) : UI.go('place', { id: pl.id });
    if (act === 'spend') return A.newItem ? A.newItem(pl.id, { dataset: { y: 'product' } }) : UI.go('place', { id: pl.id });
  };
  UI.sheets.poiTrip = (sp) => {
    const trips = Object.values(db().trips).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    return { title: '加入哪一趟旅行？', body: trips.length ? '<div class="ixl">' + trips.map((t) => { const has = (t.placeIds || []).includes(sp.placeId); return '<button class="ix" data-a="poiTripPick" data-x="' + t.id + '"><span class="ix-n">' + UI.icon('route') + '</span><span class="ix-tx"><b>' + esc(t.name) + '</b><small>' + esc([t.startDate, t.endDate].filter(Boolean).join(' — ')) + '</small></span>' + (has ? '<span class="ix-f"><i class="vs">已加入</i></span>' : '') + '</button>'; }).join('') + '</div>' : UI.ds.empty('還沒有旅行', '', '<button class="ds-cta" data-a="newTrip">＋ 新增旅行</button>') };
  };
  A.poiTripPick = async (tid) => {
    const sp = SP(); const t = db().trips[tid]; if ((t.placeIds || []).includes(sp.placeId)) { UI.closeSheet(); return UI.toast('已經在這趟旅行裡'); }
    await UI.async(() => R().save('trip', Object.assign({}, t, { placeIds: (t.placeIds || []).concat(sp.placeId) })));
    UI.closeSheet(); UI.toast('✓ 已加入「' + t.name + '」');
  };
  /** 地區頁的景點與地點 */
  UI.poiSectionHtml = (nodeId) => {
    const under = new Set([nodeId, ...TM.descendants(S.cfg, nodeId)]);
    const mineIds = new Set(UI.places().filter((x) => x.curatedId).map((x) => x.curatedId));
    const list = Object.values(S.cfg.pois).filter((p) => under.has(p.parent)).sort((a, b) => (mineIds.has(b.id) ? 2 : 0) + (b.recommended ? 1 : 0) - (mineIds.has(a.id) ? 2 : 0) - (a.recommended ? 1 : 0));
    if (!list.length) return '';
    if (!S.poiOpen || S.poiOpen !== nodeId) { const top = list.slice(0, 5); return UI.ds.section('景點與地點（系統初始資料）', { en: 'PLACES', count: list.length }) + '<div class="ixl">' + top.map((p) => '<button class="ix" data-a="openPoi" data-x="' + p.id + '"><span class="ix-n">' + UI.catIcon(p.category) + '</span><span class="ix-tx"><b>' + esc(p.name) + (mineIds.has(p.id) ? ' <i class="vs">我的</i>' : '') + '</b><small>' + esc(TM.entityLabel(TM.entityOfNode(Object.assign({ level: 'poi' }, p)))) + '・' + esc(TM.geoPath(S.cfg, p.parent).slice(-1).join('')) + '</small></span></button>').join('') + '</div>' + (list.length > top.length ? '<button class="linkbtn" data-a="poiOpen" data-x="' + esc(nodeId) + '">看全部 ' + list.length + ' 個</button>' : ''); }
    return UI.ds.section('景點與地點', { en: 'PLACES', count: list.length }) + '<div class="ixl">' + list.slice(0, 12).map((p) => '<button class="ix" data-a="openPoi" data-x="' + p.id + '"><span class="ix-n">' + UI.catIcon(p.category) + '</span><span class="ix-tx"><b>' + esc(p.name) + '</b><small>' + esc([(D.POI_TYPE_LABEL || {})[p.type], nm(S.cfg.nodes[p.parent])].filter(Boolean).join('・')) + '</small></span>' + (p.recommended ? '<span class="ix-f"><i class="ws">推薦</i></span>' : '') + '</button>').join('') + '</div>';
  };

  A.poiOpen = (id) => { S.poiOpen = id; UI.render(); };
  /** 有我的資料（地點、造訪、回憶）的節點：這些地區優先顯示 */
  UI.personalNodeIds = () => {
    const ids = new Set();
    for (const p of UI.places()) for (const k of ['tourismId', 'adminId', 'cityId', 'regionId', 'countryId']) if (p[k]) ids.add(p[k]);
    for (const n of Object.values(S.repo.db.geo || {})) if (n.favorite || n.note) ids.add(n.id);
    for (const v of Object.values(S.repo.db.visits || {})) { const p = S.repo.db.places[v.placeId]; if (p && p.tourismId) ids.add(p.tourismId); }
    return ids;
  };
  /** 座標精度：精確點位／代表點／概略（代表點不是實際中心） */
  UI.accuracyHtml = (x) => { const a = TM.accuracyOf(x); return a ? '座標：' + esc(TM.ACCURACY_LABEL[a]) + (TM.ACCURACY_NOTE[a] ? '（' + esc(TM.ACCURACY_NOTE[a]) + '）' : '') : ''; };
  /* ── 商圈區塊 ── */
  const form = () => S.bdForm;
  UI.bdSectionHtml = (nodeId, ctx) => {
    const n = S.cfg.nodes[nodeId]; if (!n || n.level === 'tourism') return '';
    const hasAdmins = (S.cfg.children[nodeId] || []).some((id) => S.cfg.nodes[id] && S.cfg.nodes[id].level === 'admin');
    const own = TM.getBusinessDistricts(S.cfg, { areaId: nodeId });
    const deep = hasAdmins ? TM.getBusinessDistricts(S.cfg, { areaId: nodeId, deep: true }).filter((b) => !own.includes(b)) : [];
    const act = ctx === 'picker' ? 'geoPick' : 'openNode';
    const sel = ctx === 'picker' ? (geoDraft() || {}).tourismId : null;
    const row = (b, showArea) => {
      const cats = (b.categories || []).slice(0, 3).map(TM.bdCatLabel).join('・');
      const area = showArea ? nm(S.cfg.nodes[b.parent]) : '';
      return '<button class="bd-row' + (sel === b.id ? ' on' : '') + '" data-a="' + act + '" data-x="' + b.id + '"><b>' + esc(nm(b)) + ' <span class="tbadge sm">' + ({ area: '地區', night_market: '夜市' }[b.type] || '商圈') + '</span>' + (b.favorite ? ' <i class="fv">' + UI.icon('heart') + '</i>' : '') + '</b><small>' + esc([area, cats, b.isPreset ? '' : '我建立的'].filter(Boolean).join('・')) + '</small></button>';
    };
    const f = form() && form().parent === nodeId ? form() : null;
    let html = '<section class="bd" data-bd="' + esc(nodeId) + '"><div class="bd-h"><h3>商圈・夜市・地區</h3><small>' + esc(pathText(nodeId)) + '</small></div>';
    html += '<div class="searchbox bd-q">' + UI.icon('search') + '<input data-i="bdQ" data-x="' + esc(nodeId) + '" data-y="' + (ctx || '') + '" type="text" placeholder="在' + esc(nm(n)) + '搜尋商圈" autocomplete="off"></div><div class="bd-res" id="bdRes-' + esc(nodeId) + '"></div>';
    if (ctx === 'node') {
      // 我的資料優先：有地點／造訪／回憶的商圈才直接列出；其他系統商圈收合，可搜尋、可展開
      const mine = UI.personalNodeIds();
      const all = own.concat(deep);
      const withMe = all.filter((b) => mine.has(b.id) || b.favorite);
      const rest = all.filter((b) => !withMe.includes(b));
      html += withMe.length ? '<div class="bd-sub">有我的紀錄</div><div class="bd-list">' + withMe.map((b) => row(b, deep.includes(b))).join('') + '</div>' : '<p class="bd-empty">這裡的商圈還沒有我的紀錄</p>';
      if (rest.length) { const open = S.bdDeepOpen === nodeId; html += open ? '<div class="bd-sub">其他商圈・夜市・地區（系統資料）</div><div class="bd-list">' + rest.map((b) => row(b, deep.includes(b))).join('') + '</div><button class="linkbtn" data-a="bdDeep" data-x="">收合</button>' : '<button class="linkbtn" data-a="bdDeep" data-x="' + esc(nodeId) + '">其他 ' + rest.length + ' 個商圈・夜市・地區（系統資料）</button>'; }
      if (f) html += formHtml(f, n);
      return html + '</section>';
    }
    if (own.length) html += '<div class="bd-sub">目前常用</div><div class="bd-list">' + own.map((b) => row(b)).join('') + '</div>';
    else if (!deep.length) html += '<p class="bd-empty">目前尚未建立常用商圈</p>';
    if (deep.length) {
      const open = S.bdDeepOpen === nodeId;
      const list = open ? deep : deep.slice(0, 8);
      html += '<div class="bd-sub">各行政區的商圈</div><div class="bd-list">' + list.map((b) => row(b, true)).join('') + '</div>' + (deep.length > list.length ? '<button class="linkbtn" data-a="bdDeep" data-x="' + esc(nodeId) + '">看全部 ' + deep.length + ' 個</button>' : '');
    }
    if (f) html += formHtml(f, n);
    else html += '<div class="bd-acts"><button class="btn sm soft" data-a="bdNew" data-x="' + esc(nodeId) + '" data-y="' + (ctx || '') + '">＋ 新增商圈</button>' + (ctx === 'picker' ? '' : '<button class="btn sm soft" data-a="nodeAddMenu" data-x="' + esc(nodeId) + '">＋ 新增其他地點</button>') + '</div>';
    return html + '</section>';
  };
  function formHtml(f, parent) {
    return '<div class="bd-form"><div class="flabel">新增商圈／商店街</div><p class="muted" style="margin:0 0 8px">會加在：<b>' + esc(pathText(parent.id)) + '</b>（國家、城市、行政區自動帶入）</p>' +
      '<input class="inp" data-i="bdName" value="' + esc(f.name) + '" placeholder="商圈名稱，例：中興大學生活圈">' +
      '<div class="flabel" style="margin-top:10px">類型（可複選，選填）</div><div class="chips">' + D.BUSINESS_CATS.map(([id, l]) => '<button class="chip sm' + (f.cats.includes(id) ? ' on' : '') + '" data-a="bdCat" data-x="' + id + '">' + esc(l) + '</button>').join('') + '</div>' +
      '<div class="btnrow" style="margin-top:10px"><button class="btn sm" data-a="bdCancel">取消</button><button class="btn sm pri" style="flex:2" data-a="bdSave">新增' + (f.ctx === 'picker' ? '並選擇' : '') + '</button></div></div>';
  }
  const geoDraft = () => { const c = S.sheet && S.sheet.name === 'geoSheet' ? SP() : P(); return c && c.draft; };
  A.bdDeep = (id) => { S.bdDeepOpen = id; redraw(); };
  A.bdNew = (parent, el) => { S.bdForm = { parent, name: '', cats: [], ctx: (el && el.dataset.y) || '' }; redraw(); setTimeout(() => { const i = $('[data-i="bdName"]'); i && i.focus(); }, 30); };
  A.i_bdName = (v) => { if (S.bdForm) S.bdForm.name = v; };
  A.bdCat = (id) => { const f = S.bdForm; f.cats = f.cats.includes(id) ? f.cats.filter((x) => x !== id) : f.cats.concat(id); redraw(); };
  A.bdCancel = () => { S.bdForm = null; redraw(); };
  A.bdSave = async () => {
    const f = S.bdForm; if (!f || !f.name.trim()) return UI.toast('請輸入商圈名稱');
    const n = await UI.async(() => R().createBusinessDistrict(f.parent, { name: f.name, categories: f.cats }));
    if (!n) return;
    S.cfg = R().config(); S.bdForm = null;
    UI.toast(n.existed ? '「' + nm(n) + '」已經在這裡了，直接使用' : '✓ 已新增商圈「' + n.name + '」');
    if (f.ctx === 'picker' && A.geoPick) return A.geoPick(n.id);
    redraw();
  };
  A.i_bdQ = (v, el) => {
    const id = el.dataset.x, ctx = el.dataset.y;
    UI.debounce('bdQ', () => {
      const box = document.getElementById('bdRes-' + id); if (!box) return;
      if (!v.trim()) { box.innerHTML = ''; return; }
      box.innerHTML = UI.acHtml(v, { scope: id, onlyScope: true, levels: ['tourism', 'admin'], action: ctx === 'picker' ? 'geoPick' : 'openNode', limit: 10,
        emptyExtra: '　<button class="btn sm soft" data-a="bdNewNamed" data-x="' + esc(id) + '" data-y="' + esc(v.trim()) + '" data-z="' + (ctx || '') + '">＋ 新增「' + esc(v.trim()) + '」</button>' });
    });
  };
  A.bdNewNamed = (parent, el) => { S.bdForm = { parent, name: el.dataset.y || '', cats: [], ctx: el.dataset.z || '' }; redraw(); };

  /* ── 「＋ 新增」選單：商圈、景點、餐廳、購物、住宿、咖啡、交通、其他地點（上層自動帶入） ── */
  const ADD_KINDS = [['bd', '商圈／商店街', 'shop'], ['sight', '景點', 'sight'], ['food', '餐廳', 'food'], ['shop', '購物', 'shop'], ['stay', '住宿', 'stay'], ['cafe', '咖啡', 'food'], ['move', '交通', 'move'], ['other', '其他地點', 'pin']];
  A.nodeAddMenu = (nodeId) => UI.openSheet('nodeAdd', { nodeId });
  UI.sheets.nodeAdd = (sp) => {
    const n = S.cfg.nodes[sp.nodeId];
    const canBd = n && n.level !== 'tourism';
    return { title: '在' + nm(n) + '新增', body: '<p class="muted" style="margin:0 0 10px">位置會自動帶入：' + esc(pathText(sp.nodeId)) + '</p><div class="list">' +
      ADD_KINDS.filter(([k]) => canBd || k !== 'bd').map(([k, l, ic]) => '<button class="row" data-a="nodeAddPick" data-x="' + k + '" data-z="' + esc(sp.nodeId) + '"><span class="ic">' + UI.catIcon(ic === 'pin' ? 'other' : ic) + '</span><span class="body"><span class="nm">' + esc(l) + '</span></span></button>').join('') + '</div>' };
  };
  A.nodeAddPick = (k, el) => {
    const id = el.dataset.z;
    if (k === 'bd') { S.sheet = null; UI.renderSheet(); return A.bdNew(id, { dataset: { y: '' } }); }
    return A.addFlow(k, { dataset: { z: id } });
  };

  /* ── 商圈頁：收藏、備註、加入旅行（內建資料不改，另存覆蓋紀錄） ── */
  UI.bdToolsHtml = (nodeId) => {
    const n = S.cfg.nodes[nodeId]; if (!n || n.level !== 'tourism') return '';
    const cats = (n.categories || []).map(TM.bdCatLabel);
    return '<div class="bd-tools">' + (cats.length ? '<div class="chips">' + cats.map((c) => '<span class="chip sm static">' + esc(c) + '</span>').join('') + '</div>' : '') +
      '<div class="btnrow"><button class="btn sm' + (n.favorite ? ' pri' : '') + '" data-a="bdFav" data-x="' + esc(nodeId) + '">' + UI.icon('heart') + (n.favorite ? ' 已收藏' : ' 收藏') + '</button><button class="btn sm" data-a="bdNote" data-x="' + esc(nodeId) + '">' + UI.icon('edit') + ' 備註</button><button class="btn sm" data-a="bdTrip" data-x="' + esc(nodeId) + '">＋ 加入旅行</button><button class="btn sm" data-a="nodeAddMenu" data-x="' + esc(nodeId) + '">＋ 新增店家</button></div>' +
      (n.note ? '<p class="bd-note">' + esc(n.note) + '</p>' : '') +
      '<p class="muted bd-src">' + (n.isPreset ? '系統預設資料（座標為概略位置）。你的收藏與備註另外保存，不會改到預設資料。' : '你建立的商圈。') + '</p></div>';
  };
  A.bdFav = async (id) => { const n = S.cfg.nodes[id]; await UI.async(() => R().setGeoMeta(id, { favorite: !n.favorite })); S.cfg = R().config(); redraw(); };
  A.bdNote = (id) => UI.openSheet('bdNote', { id, text: S.cfg.nodes[id].note || '' });
  UI.sheets.bdNote = (sp) => ({ title: '備註：' + nm(S.cfg.nodes[sp.id]), body: '<textarea class="inp" rows="5" data-i="bdNoteT" placeholder="例：週末人很多、停車在後面的公有停車場">' + esc(sp.text) + '</textarea>', foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="bdNoteSave">儲存</button>' });
  A.i_bdNoteT = (v) => { SP().text = v; };
  A.bdNoteSave = async () => { const sp = SP(); await UI.async(() => R().setGeoMeta(sp.id, { note: sp.text.trim() })); S.cfg = R().config(); UI.closeSheet(); redraw(); UI.toast('✓ 已儲存備註'); };
  A.bdTrip = (id) => UI.openSheet('bdTrip', { id });
  UI.sheets.bdTrip = (sp) => {
    const trips = Object.values(db().trips).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    return { title: '加入旅行', body: trips.length ? '<div class="list">' + trips.map((t) => { const has = (t.destinations || []).map((x) => TM.resolveNode(S.cfg, x)).includes(sp.id); return '<button class="row" data-a="bdTripPick" data-x="' + t.id + '"><span class="body"><span class="nm">' + esc(UI.tripInfo ? UI.tripInfo(t).title : t.name) + (has ? ' <span class="pill match">已加入</span>' : '') + '</span><span class="meta">' + esc([t.startDate, t.endDate].filter(Boolean).join(' – ')) + '</span></span></button>'; }).join('') + '</div>'
      : UI.ds.empty('還沒有旅行', '先建立一趟旅行，再把這個商圈加進去。', '<button class="ds-cta" data-a="newTrip">＋ 新增旅行</button>') };
  };
  A.bdTripPick = async (tid) => {
    const sp = SP(); const t = db().trips[tid]; const ids = (t.destinations || []).map((x) => TM.resolveNode(S.cfg, x));
    if (ids.includes(sp.id)) { UI.closeSheet(); return UI.toast('這趟旅行已經有這個商圈'); }
    await UI.async(() => R().save('trip', Object.assign({}, t, { destinations: ids.concat(sp.id) })));
    UI.closeSheet(); UI.toast('✓ 已加入旅行');
  };

  /* ── 地址前綴：選好國家／城市／行政區，地址前面自動帶入（中日韓港澳：由大到小；其他國家：由小到大） ── */
  const CJK = ['TW', 'JP', 'CN', 'KR', 'HK', 'MO'];
  const ADMIN_LIKE = /(縣|県|府|都|道|省|州|市|區|区|郡|鎮|鄉|町|村|特別市|廣域市)$/;
  UI.addrParts = (d) => {
    const deepest = d.adminId || d.cityId || d.regionId || (d.tourismId && S.cfg.nodes[d.tourismId] && S.cfg.nodes[d.tourismId].parent) || d.countryId;
    if (!deepest || !S.cfg.nodes[deepest]) return null;
    const chain = TM.ancestors(S.cfg, deepest).filter((n) => n.level !== 'tourism');
    const cc = chain[0] && chain[0].id;
    const cjk = CJK.includes(cc);
    const parts = chain.filter((n, i) => i === 0 || n.level === 'city' || n.level === 'admin' || (n.level === 'region' && ADMIN_LIKE.test(n.name)));
    const names = parts.map((n, i) => (i === 0 ? (cjk ? (UI.country(n.id) || {}).name || n.name : ((TM.META_BY_ID[n.id] || {}).en || n.name)) : cjk ? n.name : n.en || n.name));
    const bd = d.tourismId && S.cfg.nodes[d.tourismId];
    return { cjk, cc, names, text: cjk ? names.join('') : names.slice().reverse().join(', '), bd: bd ? nm(bd) : '' };
  };
  const squash = (x) => TM.geoNorm(x || '');
  /** 詳細地址：如果原本的地址已經包含前綴，就只顯示後面那段 */
  UI.addrDetail = (d, ap) => {
    if (d.addressDetail != null && (!d.address || d.address === UI.addrCompose(ap, d.addressDetail))) return d.addressDetail;
    const a = d.address || ''; if (!a || !ap) return a;
    if (ap.cjk) { for (const pre of [ap.text, ap.names.slice(1).join('')]) { const k = squash(pre); let i = 0, j = 0; const A2 = squash(a); if (k && A2.startsWith(k)) { // 依正規化後的長度切掉前綴
        while (i < a.length && j < k.length) { if (squash(a[i])) j++; i++; } return a.slice(i).trim(); } } }
    else if (a.endsWith(ap.text)) return a.slice(0, -ap.text.length).replace(/[,\s]+$/, '');
    return a;
  };
  UI.addrCompose = (ap, detail) => {
    detail = (detail || '').trim();
    if (!ap) return detail;
    if (!detail) return '';
    // 使用者自己打了完整地址（含城市）→ 原樣保留
    const r = TM.resolveAddress(S.cfg, detail); if (r && r.cityId && squash(detail).length > 6 && (r.confidence === 'high' || squash(detail).startsWith(squash(ap.names[1] || '')))) return detail;
    return ap.cjk ? ap.text + detail : detail + ', ' + ap.text;
  };
  UI.addrFieldHtml = (d, holder) => {
    const ap = UI.addrParts(d);
    const sug = UI.addrHintHtml(d, holder.geoSuggest);
    if (!ap) return '<div class="field"><label>地址</label><input class="inp" data-i="addr" value="' + esc(d.address) + '" placeholder="正式地址（不知道就留空）"><div id="addrHint">' + sug + '</div></div>';
    const det = UI.addrDetail(d, ap);
    return '<div class="field"><label>地址</label><div class="addr-geo">' + ap.names.map((x) => '<span>' + esc(x) + '</span>').join('<i>›</i>') + (ap.bd ? '<i>›</i><span class="abd">' + esc(ap.bd) + '</span>' : '') +
      '<button type="button" class="linkbtn" data-a="geoSheetOpen">' + (ap.bd ? '更改' : '＋ 選擇商圈') + '</button></div>' +
      '<div class="addr-in' + (ap.cjk ? '' : ' rev') + '"><span class="addr-pre">' + esc(ap.text) + '</span><input class="inp" data-i="addrDetail" value="' + esc(det) + '" placeholder="' + (ap.cjk ? '詳細地址，例：公益路 68 號' : 'Street, number') + '" autocomplete="street-address"></div>' +
      '<div class="addr-full" id="addrFull">' + (d.address ? '完整地址：' + esc(d.address) : '只要填詳細地址，前面會自動帶入') + '</div><div id="addrHint">' + sug + '</div></div>';
  };
  A.i_addrDetail = (v) => {
    const h = geoHolder(); const d = h.draft; const ap = UI.addrParts(d);
    d.addressDetail = v; d.address = UI.addrCompose(ap, v);
    const f = $('#addrFull'); if (f) f.textContent = d.address ? '完整地址：' + d.address : '只要填詳細地址，前面會自動帶入';
    UI.debounce('addr', () => UI.addrAuto(h, d), 260);
  };
  /** 「＋ 選擇商圈」：在面板裡選地區／商圈，選好後地址前綴跟著更新 */
  A.geoSheetOpen = () => { const h = geoHolder(); UI.openSheet('geoSheet', { draft: h.draft, geoCursor: TM.placeDeepestNode(h.draft) }); };
  UI.sheets.geoSheet = (sp) => ({ title: '選擇地區與商圈', body: UI.geoPickerHtml(sp.draft, sp.geoCursor, 'sheet'), foot: '<button class="btn pri block" data-a="geoSheetDone">完成</button>' });
  A.geoSheetDone = () => {
    const d = SP().draft; S.bdForm = null; UI.closeSheet();
    if (d.addressDetail != null) d.address = UI.addrCompose(UI.addrParts(d), d.addressDetail);
    const y = window.scrollY; UI.render(); window.scrollTo(0, y);
  };

  /* ── 地點編輯：地址 → 行政區、地圖選點 → 行政區 ── */
  const geoHolder = () => (S.sheet && S.sheet.name === 'extCheck' ? SP() : P());
  /** 比對地址推出的行政區和目前資料：一致就不提示；不一致或還沒選，就提示「地址已位於…要更新？」 */
  UI.addrHintHtml = (d, sug) => {
    if (!sug) return '';
    if (sug.from === 'map' && (sug.none || sug.needsDistrict)) {
      const near = (sug.nearby || []).filter((x) => x.level !== 'tourism');
      return '<div class="addr-hint">' + UI.icon('pin') + '<div><span>' + (sug.none ? '這個位置不在任何已知國家的邊界內，請手動選擇地區。' : '位置在<b>' + esc(sug.path.join('・')) + '</b>。這個國家目前沒有行政區邊界資料，請確認行政區（不自動猜測）。') + '</span>' +
        (near.length ? '<div class="btnrow">' + near.slice(0, 4).map((x) => '<button class="btn sm soft" data-a="addrApply" data-x="' + esc(x.id) + '">' + esc(nm(S.cfg.nodes[x.id])) + ' <small>' + x.d + 'km</small></button>').join('') + '</div>' : '') +
        '<div class="btnrow"><button class="btn sm" data-a="geoSheetOpen">選擇行政區</button><button class="btn sm" data-a="addrDismiss">不用</button></div></div></div>';
    }
    if (sug.from === 'map' && sug.applied) {
      const bdN = sug.nearBusinessDistrict && S.cfg.nodes[sug.nearBusinessDistrict];
      return '<div class="addr-hint">' + UI.icon('check') + '<div><span>已依行政區邊界帶入<b>' + esc(sug.path.join('・')) + '</b>。</span>' + (bdN && d.tourismId !== bdN.id ? '<div class="btnrow"><button class="btn sm soft" data-a="addrApply" data-x="' + esc(bdN.id) + '">附近商圈：' + esc(nm(bdN)) + '</button><button class="btn sm" data-a="addrDismiss">不用</button></div>' : '') + '</div></div>';
    }
    const deepest = TM.placeDeepestNode(d);
    const same = deepest && (deepest === sug.nodeId || TM.ancestors(S.cfg, deepest).some((a) => a.id === sug.nodeId));
    const bd = sug.tourismId || sug.nearBusinessDistrict;
    const bdN = bd && S.cfg.nodes[bd];
    if (same && (!bdN || d.tourismId === bd || d.tourismId)) return '';
    const src = sug.from === 'map' ? '位置判定（概略）：' : '地址已位於';
    return '<div class="addr-hint">' + UI.icon('pin') + '<div><span>' + src + '<b>' + esc(sug.path.join('・')) + '</b>' + (sug.approx && sug.from !== 'map' ? '（概略）' : '') + (sug.from === 'address' && !sug.adminId ? '，請確認行政區' : '') + (same ? '' : deepest ? '，要更新地區？' : '，要套用？') + '</span>' +
      '<div class="btnrow">' + (same ? '' : '<button class="btn sm pri" data-a="addrApply" data-x="' + esc(sug.nodeId) + '">' + (deepest ? '更新' : '套用') + '</button>') +
      (bdN ? '<button class="btn sm soft" data-a="addrApply" data-x="' + esc(bdN.id) + '">商圈設為「' + esc(nm(bdN)) + '」</button>' : '') + '<button class="btn sm" data-a="addrDismiss">不用</button></div></div></div>';
  };
  A.i_addr = (v, el) => {
    const h = geoHolder(); const d = h.draft; d.address = v;
    UI.debounce('addr', () => UI.addrAuto(h, d), 260);
  };
  /** 輸入完整地址 → 反推行政區：確定且不衝突就自動帶入；不確定就提示「請確認行政區」 */
  UI.addrAuto = (h, d) => {
    const txt = (d.address || '').trim();
    const r = txt.length >= 3 ? TM.resolveAddress(S.cfg, txt, { scope: d.adminId || d.cityId || d.regionId }) : null;
    const box = () => $('#addrHint');
    if (!r || !r.cityId) { h.geoSuggest = null; if (box()) box().innerHTML = ''; return; }
    const deepest = TM.placeDeepestNode(d);
    const consistent = !deepest || deepest === r.nodeId || TM.ancestors(S.cfg, r.nodeId).some((a) => a.id === deepest);
    if (r.confidence === 'high' && r.adminId && consistent && deepest !== r.nodeId) {
      Object.assign(d, TM.geoFieldsFromNode(S.cfg, r.nodeId));
      if (d.addressDetail != null) { const ap = UI.addrParts(d); const keep = d.address; d.addressDetail = null; const det = UI.addrDetail({ address: keep }, ap); d.addressDetail = det; d.address = UI.addrCompose(ap, det) || keep; }
      h.geoSuggest = null; if (h.geoCursor !== undefined) h.geoCursor = r.nodeId;
      UI.toast('已依地址帶入：' + r.path.join('・'));
      const act = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.i : null;
      const y = window.scrollY; if (S.sheet) UI.renderSheet(); else UI.render(); window.scrollTo(0, y);
      if (act) { const el = document.querySelector('[data-i="' + act + '"]'); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }
      return;
    }
    h.geoSuggest = Object.assign(r, { from: 'address' });
    if (box()) box().innerHTML = UI.addrHintHtml(d, h.geoSuggest) || (!r.adminId ? '<div class="addr-hint">' + UI.icon('warn') + '<div><span>地址只判斷到「' + esc(r.path.join('・')) + '」，請確認行政區。</span></div></div>' : '');
  };
  A.addrApply = (id) => {
    const h = geoHolder(); const d = h.draft;
    const keepTourism = S.cfg.nodes[id] && S.cfg.nodes[id].level !== 'tourism' && d.tourismId && TM.ancestors(S.cfg, d.tourismId).some((a) => a.id === id);
    if (!keepTourism) Object.assign(d, TM.geoFieldsFromNode(S.cfg, id));
    if (d.address && d.addressDetail == null) { const ap = UI.addrParts(d); const det = UI.addrDetail(d, ap); if (det !== d.address) d.addressDetail = det; }
    if (h.geoCursor !== undefined) h.geoCursor = id;
    const n = S.cfg.nodes[id];
    if (!(n && n.level === 'tourism') && !(h.geoSuggest && (h.geoSuggest.tourismId || h.geoSuggest.nearBusinessDistrict))) h.geoSuggest = null;
    UI.toast('✓ 地區已更新為 ' + pathText(id));
    redraw();
  };
  A.addrDismiss = () => { geoHolder().geoSuggest = null; const b = $('#addrHint'); if (b) b.innerHTML = ''; };
  /** 邊界資料：用到時才載入（台灣鄉鎮市區 500KB、國界沿用地球的資料），之後都在本機判斷 */
  let bPromise = null;
  UI.ensureBoundaries = () => {
    if (bPromise) return bPromise;
    bPromise = Promise.all([
      fetch('data/tw-towns.json').then((r) => r.json()).then((topo) => TM.setTwBoundaries(root.topojson.feature(topo, topo.objects.towns).features)).catch(() => null),
      (root.TMMap && root.TMMap.loadWorld ? root.TMMap.loadWorld() : Promise.resolve(null)).then((w) => { if (w && w.world) TM.setCountryShapes(w.world.features.concat(w.worldHi ? w.worldHi.features : [])); }).catch(() => null),
    ]);
    return bPromise;
  };
  /** 地圖選點後：台灣用鄉鎮市區邊界判斷並自動帶入；其他國家判斷到國家，行政區讓使用者確認（不猜） */
  UI.afterMapPick = async (h, lat, lng) => {
    await UI.ensureBoundaries();
    const r = TM.reverseLocate(S.cfg, lat, lng);
    const d = h.draft;
    if (r && r.method === 'boundary') {
      Object.assign(d, TM.geoFieldsFromNode(S.cfg, r.nodeId));
      if (d.addressDetail != null) d.address = UI.addrCompose(UI.addrParts(d), d.addressDetail);
      d.geoPrecision = 'boundary'; d.locationPrecision = 'exact';
      h.geoSuggest = r.nearBusinessDistrict ? Object.assign(r, { from: 'map', applied: true }) : null;
      UI.toast('依行政區邊界判斷：' + r.path.join('・'));
    } else {
      h.geoSuggest = r ? Object.assign(r, { from: 'map' }) : { from: 'map', none: true, path: [] };
      d.locationPrecision = 'exact';
      // 換了國家：先把國家換過來（行政區留給使用者確認）
      if (r && r.countryId && d.countryId !== r.countryId) {
        if (!S.cfg.countries.some((c) => c.id === r.countryId)) { await R().ensureCountries([r.countryId]); S.cfg = R().config(); }
        if (S.cfg.nodes[r.countryId]) { Object.assign(d, TM.geoFieldsFromNode(S.cfg, r.countryId)); if (d.addressDetail != null) d.address = UI.addrCompose(UI.addrParts(d), d.addressDetail); }
      }
    }
    const y = window.scrollY; UI.render(); window.scrollTo(0, y);
    return r;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
