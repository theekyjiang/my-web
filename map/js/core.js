/* 我的旅行地圖 — 核心邏輯（純函式，無 DOM）
 * 資料模型、地理層級、營業時間、三狀態篩選（MATCH / UNKNOWN / NO_MATCH）、搜尋解析、資料存取層。
 * 原則：Unknown ≠ No。沒有資料就是「未知」，永遠不當成「不符合」。
 */
(function (root) {
  const D = root.TM_DEFAULTS || (typeof require !== 'undefined' ? require('./defaults.js') : null);
  if (D && !D.BUSINESS_CATS && typeof require !== 'undefined') require('./geodata.js');
  if (D && !D.POIS && typeof require !== 'undefined') require('./curated.js');
  const META = root.TM_COUNTRY_META || (typeof require !== 'undefined' ? require('./countries.js') : []);
  const META_BY_ID = Object.fromEntries(META.map((m) => [m.id, m]));
  const META_BY_NUM = Object.fromEntries(META.filter((m) => m.num).map((m) => [m.num, m]));
  const MATCH = 'match', UNKNOWN = 'unknown', NO = 'nomatch';
  const STATE_ORDER = { match: 0, unknown: 1, nomatch: 2 };
  const LEVEL_RANK = { country: 0, region: 1, city: 2, admin: 3, tourism: 4 };
  const LEVEL_FIELD = { country: 'countryId', region: 'regionId', city: 'cityId', admin: 'adminId', tourism: 'tourismId' };
  const LEVEL_LABEL = { country: '國家', region: '第一級區域', city: '城市', admin: '行政區', tourism: '旅遊區／商圈' };

  const uid = (p) => (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const nowISO = () => new Date().toISOString();
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

  /* ───────────── 設定（分類、標籤、國家、地理節點） ───────────── */
  /** 地名比對用：去掉「市／町／村／縣／府／都／區／島」等字尾 */
  function placeNameKey(name) {
    let s = String(name || '').trim().replace(/\s+/g, ''), prev;
    do { prev = s; if (s.length > 2) s = s.replace(/(特別市|廣域市|自治區|市|町|村|縣|府|都|區|島)$/, ''); } while (s !== prev);
    return s.toLowerCase();
  }
  function buildConfig(userCfg, userGeo) {
    userCfg = userCfg || {};
    const cfg = {
      countries: buildCountries(userCfg.countries),
      categories: mergeById(D.categories, userCfg.categories),
      tags: mergeById(D.tags, userCfg.tags),
      ratings: D.ratings, revisits: D.revisits, specialTypes: D.specialTypes,
      tagGroups: mergeById(D.tagGroups.map((g) => ({ id: g.id, label: g.label })), userCfg.tagGroups),
      categoryTagProfile: Object.assign({}, D.categoryTagProfile, userCfg.categoryTagProfile || {}),
      companions: mergeById(D.companions, userCfg.companions),
      itemKinds: D.itemKinds, discountTypes: D.discountTypes, currencies: mergeById(D.currencies, userCfg.currencies), countryCurrency: Object.assign({}, D.countryCurrency, userCfg.countryCurrency || {}),
      limitedTypes: D.limitedTypes, itemCategories: userCfg.itemCategories || D.itemCategories, productCategories: userCfg.productCategories || D.productCategories || [], storeCategories: userCfg.storeCategories || D.storeCategories || [], businessForms: D.businessForms || [], itemReasons: userCfg.itemReasons || D.itemReasons, units: D.units, fx: userCfg.fx || {}, defaultCurrency: userCfg.defaultCurrency || 'TWD',
      itemStatuses: D.itemStatuses, notBoughtReasons: D.notBoughtReasons, neverAgainReasons: D.neverAgainReasons, worthBack: D.worthBack, worthBackReasons: D.worthBackReasons,
      serverEndpoint: userCfg.serverEndpoint || '',
      quickFilters: userCfg.quickFilters || D.quickFilters,
    };
    const nodes = {};
    for (const c of cfg.countries) nodes[c.id] = { id: c.id, level: 'country', name: c.name, parent: null, lat: c.center && c.center[0], lng: c.center && c.center[1], flag: c.flag, hidden: c.hidden };
    for (const g of D.geo) nodes[g.id] = Object.assign({}, g);
    for (const g of (userGeo || [])) { if (g.poiOverlay || g.userPoi) continue; nodes[g.id] = Object.assign({}, nodes[g.id] || {}, g); }
    // 內建目的地所屬、但還不在「我的國家」裡的國家（例如泰國）：補一個國家節點，讓層級完整；選用後才加入我的國家
    for (const n of Object.values(nodes)) {
      let top = n, guard = 0; while (top.parent && nodes[top.parent] && guard++ < 10) top = nodes[top.parent];
      if (top.parent && !nodes[top.parent] && META_BY_ID[top.parent]) { const m = META_BY_ID[top.parent]; nodes[m.id] = { id: m.id, level: 'country', name: m.zh, parent: null, lat: m.lat, lng: m.lng, flag: m.flag, notMine: true }; }
    }
    // 既有資料對應：使用者自己建立過的同名地點（例如「北谷町」「石垣島」）就是內建目的地，不重複建立；舊資料完全不動
    cfg.alias = {};
    const topOf = (id) => { let n = nodes[id], g = 0; while (n && n.parent && nodes[n.parent] && g++ < 10) n = nodes[n.parent]; return n ? n.id : null; };
    // 效能：內建地理資料是固定的，原本每次都用 D.geo.some 逐筆找（筆數平方），改成只建一次的集合
    if (!buildConfig._static) buildConfig._static = { ids: new Set(D.geo.map((b) => b.id)), hasSub: new Set(D.geo.filter((x) => x.level !== 'tourism').map((x) => x.parent)) };
    const SG = buildConfig._static;
    const users = (userGeo || []).filter((u) => !u.poiOverlay && !u.userPoi && !SG.ids.has(u.id) && !u.hidden && !u.removed);
    for (const b of D.geo) {
      if (!b.popular || !nodes[b.id] || SG.hasSub.has(b.id)) continue;
      const keys = [b.name, b.label].filter(Boolean).map(placeNameKey);
      const u = users.find((x) => keys.includes(placeNameKey(x.name)) && topOf(x.id) === topOf(b.id));
      if (!u) continue;
      cfg.alias[b.id] = u.id;
      const un = nodes[u.id];
      for (const k of ['type', 'area', 'popular', 'label']) if (un[k] == null && b[k] != null) un[k] = b[k];
      if (typeof un.lat !== 'number' || isNaN(un.lat)) { un.lat = b.lat; un.lng = b.lng; }
      for (const k of Object.values(nodes)) if (k.parent === b.id) k.parent = u.id; // 內建商圈改掛到使用者那一筆
      delete nodes[b.id];
    }
    cfg.nodes = nodes;
    cfg.children = {};
    for (const n of Object.values(nodes)) {
      if (n.hidden || !n.parent) continue;
      (cfg.children[n.parent] = cfg.children[n.parent] || []).push(n.id);
    }
    // 精選地點（景點、市場、餐廳、車站……）：獨立 entity，掛在地區底下；使用者的收藏／停用另存覆蓋紀錄
    cfg.pois = {}; cfg.poiKids = {};
    const poiOver = Object.fromEntries((userGeo || []).filter((g) => g.poiOverlay).map((g) => [g.id, g]));
    for (const p0 of D.POIS || []) {
      const p = poiOver[p0.id] ? Object.assign({}, p0, poiOver[p0.id], { poiOverlay: undefined }) : p0;
      if (p.hidden || !nodes[p.parent]) continue;
      cfg.pois[p.id] = p; (cfg.poiKids[p.parent] = cfg.poiKids[p.parent] || []).push(p.id);
    }
    for (const g of userGeo || []) if (g.userPoi && !g.removed && nodes[g.parent]) { cfg.pois[g.id] = g; (cfg.poiKids[g.parent] = cfg.poiKids[g.parent] || []).push(g.id); }
    cfg.cat = Object.fromEntries(cfg.categories.map((c) => [c.id, c]));
    cfg.tag = Object.fromEntries(cfg.tags.map((t) => [t.id, t]));
    cfg.rank = Object.fromEntries(D.ratings.map((r) => [r.id, r.rank]));
    return cfg;
  }
  /* 國家 = 系統固定資料（Country Metadata，唯讀）＋ 我的旅行國家紀錄（備註、補登旅行次數、第一次旅行） */
  const USER_COUNTRY_FIELDS = ['id', 'hidden', 'removed', 'notes', 'myName', 'intro', 'tags', 'extraTrips', 'firstVisitDate', 'addedAt'];
  function buildCountries(userList) {
    const recs = new Map(D.myCountries.map((id) => [id, { id }]));
    for (const r of userList || []) recs.set(r.id, Object.assign({}, recs.get(r.id) || {}, r));
    const out = [];
    for (const r of recs.values()) {
      if (r.removed) continue;
      const m = META_BY_ID[r.id];
      const mine = Object.fromEntries(USER_COUNTRY_FIELDS.filter((k) => k in r).map((k) => [k, r[k]]));
      if (m) out.push(Object.assign({ name: m.zh, nameEn: m.en, flag: m.flag, iso: m.num, a2: m.a2, a3: m.a3, center: [m.lat, m.lng], zoom: m.zoom, labels: m.labels, meta: true }, mine));
      else out.push(Object.assign({ flag: '🏳️', center: [20, 100], zoom: 5, labels: { region: '第一級區域', city: '城市', admin: '行政區', tourism: '旅遊區／商圈' } }, r, { meta: false })); // 舊版自訂國家
    }
    return out;
  }
  /** 這個國家有沒有使用某個地理層級；不使用的層級直接隱藏 */
  function levelLabel(country, lv) {
    if (lv === 'country') return '國家';
    const l = country && country.labels ? country.labels[lv] : undefined;
    if (l === null || l === '（不使用）') return null;
    return l || LEVEL_LABEL[lv];
  }
  /** 搜尋國家：中文、英文、別名、ISO alpha-2／alpha-3／numeric */
  function searchCountries(q) {
    q = (q || '').trim().toLowerCase(); if (!q) return [];
    const scored = [];
    for (const m of META) {
      const keys = [m.zh, m.en, ...(m.aliases || [])].map((x) => String(x).toLowerCase());
      const codes = [m.a2, m.a3, m.num].map((x) => String(x || '').toLowerCase());
      let sc = 0;
      if (codes.includes(q) || keys.includes(q)) sc = 3;
      else if (keys.some((k) => k.startsWith(q))) sc = 2;
      else if (q.length >= 2 && keys.some((k) => k.includes(q))) sc = 1;
      if (sc) scored.push([sc, m]);
    }
    return scored.sort((a, b) => b[0] - a[0] || a[1].en.localeCompare(b[1].en)).map((x) => x[1]).slice(0, 12);
  }
  /** 舊版分類（吃／喝／甜點／藥妝／超市／親子／娛樂）自動轉成新的 6 大分類＋次分類 */
  function normalizeCategory(p) {
    const L = D.legacyCategories[p.category];
    if (!L) return p;
    const out = Object.assign({}, p, { category: L.to });
    if (L.sub && !p.subcategory) out.subcategory = L.sub;
    if (L.tag && !(p.tags || []).includes(L.tag)) out.tags = (p.tags || []).concat(L.tag);
    return out;
  }
  function mergeById(base, over) {
    if (!over) return base.map((x) => Object.assign({}, x));
    const m = new Map(base.map((x) => [x.id, Object.assign({}, x)]));
    for (const o of over) m.set(o.id, Object.assign({}, m.get(o.id) || {}, o));
    return [...m.values()];
  }
  function ancestors(cfg, nodeId) {
    const out = [];
    let n = cfg.nodes[nodeId], guard = 0;
    while (n && guard++ < 10) { out.unshift(n); n = n.parent ? cfg.nodes[n.parent] : null; }
    return out; // country → … → node
  }
  function nodeCountry(cfg, nodeId) { const a = ancestors(cfg, resolveNode(cfg, nodeId)); return a.length ? a[0].id : null; }
  /** 內建目的地若已對應到使用者既有的地點，改用使用者那一筆（同一個目的地只有一筆資料） */
  function resolveNode(cfg, id) { return (cfg.alias && cfg.alias[id]) || id; }
  /** 目的地顯示名稱：熱門目的地用簡短名稱（京都），其他用節點名稱 */
  function destName(cfg, id) { const n = cfg.nodes[resolveNode(cfg, id)]; return n ? n.label || n.name : ''; }
  /** 一趟旅行的目的地（有順序）。沒有設定時，依造訪紀錄的城市順序推算（舊資料也能顯示） */
  function tripDestinations(cfg, db, t) {
    if (t.destinations && t.destinations.length) return [...new Set(t.destinations.map((id) => resolveNode(cfg, id)))].filter((id) => cfg.nodes[id]);
    const vs = visitsOfTrip(db, t.id).filter((v) => db.places[v.placeId] && !db.places[v.placeId].deleted)
      .sort((a, b) => (a.visitDate || '').localeCompare(b.visitDate || '') || (a.createdAt || '').localeCompare(b.createdAt || ''));
    const out = [];
    for (const v of vs) { const p = db.places[v.placeId]; const id = p.cityId || p.regionId; if (id && cfg.nodes[id] && !out.includes(id)) out.push(id); }
    if (!out.length && t.regionId && cfg.nodes[t.regionId]) out.push(t.regionId);
    return out;
  }
  /** 一趟旅行經過的國家（可以跨國） */
  function tripCountries(cfg, db, t) {
    const set = new Set();
    for (const id of tripDestinations(cfg, db, t)) { const c = nodeCountry(cfg, id); if (c) set.add(c); }
    for (const v of visitsOfTrip(db, t.id)) { const p = db.places[v.placeId]; if (p && !p.deleted && p.countryId) set.add(p.countryId); }
    if (t.countryId) set.add(t.countryId);
    return [...set];
  }
  /** 目的地足跡：每個目的地去過幾趟旅行、有沒有即將出發的旅行 */
  /**
   * 這次造訪屬於哪趟旅程？同時比對：造訪日期 ∈ [旅程開始, 結束] ＋ 地點是否在旅程目的地範圍（城市／行政區／國家）。
   * 回傳 [{ trip, geo: 'match'|'country'|'unknown'|'no' }]
   */
  function matchTrips(cfg, db, place, date) {
    if (!date || !place) return [];
    const deep = placeDeepestNode(place);
    const anc = new Set(deep ? ancestors(cfg, deep).map((n) => n.id) : []);
    const out = [];
    for (const t of Object.values(db.trips || {})) {
      if (!t.startDate || t.deleted) continue;
      const end = t.endDate && t.endDate >= t.startDate ? t.endDate : t.startDate;
      if (date < t.startDate || date > end) continue;
      const dests = tripDestinations(cfg, db, t);
      let geo = 'unknown';
      if (deep) {
        // 地點在目的地底下（台中 ⊃ 西區 ⊃ 永德堂），或目的地在地點的城市底下（目的地是西區、地點只記到台中）
        const cityOf = (id) => { const a = ancestors(cfg, id); const c = a.filter((n) => n.level === 'city' || n.level === 'region'); return c.length ? c[c.length - 1].id : null; };
        const pc = cityOf(deep);
        if (dests.some((d) => anc.has(d) || (pc && cityOf(d) === pc))) geo = 'match';
        else if (tripCountries(cfg, db, t).includes(place.countryId) && !dests.some((d) => cfg.nodes[d] && cfg.nodes[d].level !== 'country')) geo = 'country';
        else geo = dests.length ? 'no' : 'unknown';
      }
      out.push({ trip: t, geo });
    }
    return out;
  }
  /** 自動歸入旅程：只有「日期＋地點都符合」而且唯一一趟時才自動；其餘交給使用者選 */
  function autoTripFor(cfg, db, place, date) {
    const m = matchTrips(cfg, db, place, date);
    const strong = m.filter((x) => x.geo === 'match' || x.geo === 'country');
    if (strong.length === 1) return { tripId: strong[0].trip.id, auto: true, candidates: m };
    return { tripId: null, auto: false, candidates: (strong.length ? strong : m.filter((x) => x.geo === 'unknown')) };
  }
  /**
   * 想去的狀態（不會因為日期過去就消失）：
   *   visited 已造訪／revisit 已造訪＋再訪想去／scheduled 已安排（加入了還沒結束的旅程）／want 想去／paused 暫時擱置／dropped 不再想去
   */
  function wantStatus(cfg, db, p, today) {
    const visits = Object.values(db.visits || {}).filter((v) => v.placeId === p.id);
    if (p.wantState === 'dropped') return 'dropped';
    if (visits.length) return p.revisitWish ? 'revisit' : 'visited';
    if (p.wantState === 'paused') return 'paused';
    const sched = Object.values(db.trips || {}).some((t) => (t.placeIds || []).includes(p.id) && (!t.endDate || t.endDate >= (today || '')));
    if (sched) return 'scheduled';
    return p.wishlist ? 'want' : null;
  }
  function destinationTravel(cfg, db, today) {
    const out = {};
    const get = (id) => (out[id] = out[id] || { id, trips: 0, tripIds: [], upcoming: false, visits: 0 });
    for (const t of Object.values(db.trips)) {
      const future = today && t.startDate && t.startDate > today;
      const ids = new Set(tripDestinations(cfg, db, t));
      for (const v of Object.values(db.visits)) if (v.tripId === t.id) { const p = db.places[v.placeId]; if (p && !p.deleted) for (const k of ['regionId', 'cityId', 'adminId', 'tourismId']) if (p[k] && cfg.nodes[p[k]]) ids.add(p[k]); }
      for (const id of ids) { const d = get(id); if (future) d.upcoming = true; else { d.trips++; d.tripIds.push(t.id); } }
    }
    for (const v of Object.values(db.visits)) { const p = db.places[v.placeId]; if (!p || p.deleted) continue; for (const k of ['regionId', 'cityId', 'adminId', 'tourismId']) if (p[k] && cfg.nodes[p[k]]) get(p[k]).visits++; }
    return out;
  }
  function descendants(cfg, nodeId) {
    const out = [], st = [nodeId];
    while (st.length) { const id = st.pop(); for (const c of (cfg.children[id] || [])) { out.push(c); st.push(c); } }
    return out;
  }
  /** 依選擇的節點，自動補齊上層欄位（例如選「池袋」→ 豐島區、東京都、日本）。 */
  function geoFieldsFromNode(cfg, nodeId) {
    const f = { countryId: null, regionId: null, cityId: null, adminId: null, tourismId: null };
    for (const n of ancestors(cfg, nodeId)) f[LEVEL_FIELD[n.level]] = n.id;
    return f;
  }
  function placeDeepestNode(p) { return p.tourismId || p.adminId || p.cityId || p.regionId || p.countryId || null; }
  function placeCityNode(cfg, p) { return p.cityId || p.regionId || null; }
  function placeGeoNames(cfg, p) {
    return ['countryId', 'regionId', 'cityId', 'adminId', 'tourismId'].map((k) => p[k] && cfg.nodes[p[k]] && cfg.nodes[p[k]].name).filter(Boolean);
  }
  /** 地點的「區域分組」名稱：旅遊區 → 行政區 → 未細分 */
  function placeGroupKey(cfg, p, baseNodeId) {
    const base = baseNodeId ? cfg.nodes[baseNodeId] : null;
    const baseRank = base ? LEVEL_RANK[base.level] : -1;
    for (const k of ['tourismId', 'adminId', 'cityId', 'regionId']) {
      const id = p[k]; if (!id) continue;
      const n = cfg.nodes[id]; if (!n) continue;
      if (LEVEL_RANK[n.level] > baseRank) return { id: n.id, name: n.name, known: true };
    }
    return { id: '_unknown', name: '地區未細分', known: false };
  }

  /* ───────────── 造訪紀錄彙整 ───────────── */
  /** 造訪索引（依地點、依旅程）：資料沒有變（db._rev 相同）就重複使用，不再每個地點／每趟旅行都掃一次全部造訪（之前是 地點數 × 造訪數）。
   *  db._rev 由 repo 的 save／remove／applyRemote 遞增；沒有經過 repo 的資料（測試用的初始資料）以造訪數量變化當備援。 */
  const VIDX = new WeakMap();
  function visitIndex(db) {
    const vis = db.visits || {}; const rev = db._rev || 0; const n = Object.keys(vis).length;
    let c = VIDX.get(vis); if (c && c.rev === rev && c.n === n) return c;
    const byPlace = new Map(), byTrip = new Map();
    for (const v of Object.values(vis)) {
      if (!byPlace.has(v.placeId)) byPlace.set(v.placeId, []); byPlace.get(v.placeId).push(v);
      if (v.tripId) { if (!byTrip.has(v.tripId)) byTrip.set(v.tripId, []); byTrip.get(v.tripId).push(v); }
    }
    c = { rev, n, byPlace, byTrip }; VIDX.set(vis, c); return c;
  }
  const visitsOfTrip = (db, tripId) => visitIndex(db).byTrip.get(tripId) || [];
  function visitsOf(db, placeId) {
    return (visitIndex(db).byPlace.get(placeId) || []).filter((v) => !v.deleted)
      .sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
  function summarize(db, p) {
    const vs = visitsOf(db, p.id);
    const rated = vs.find((v) => v.rating);
    const rev = vs.find((v) => v.revisit);
    const tagState = {}; // id → 1 / -1 ；最近一次造訪優先
    for (const t of (p.tags || [])) tagState[t] = 1;
    for (const v of vs.slice().reverse()) {
      for (const t of (v.feelingTags || [])) tagState[t] = 1;
      for (const t of (v.negTags || [])) tagState[t] = -1;
    }
    return { visits: vs, rating: rated ? rated.rating : null, revisit: rev ? rev.revisit : null, tagState,
      lastVisit: vs.length ? vs[0].visitDate || null : null };
  }

  /** 想再去：明確標記，或最近一次再訪意願是「很想再去」 */
  function wantsAgain(p, sum) { return !!p.revisitWish || (sum && sum.revisit === 'love'); }

  /* ───────────── 營業時間 ───────────── */
  const toMin = (s) => { if (!s || !/^\d{1,2}:\d{2}$/.test(s)) return null; const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const fmtMin = (m) => pad(Math.floor((m % 1440) / 60)) + ':' + pad(m % 60);
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  function dateToWeekday(ds) { const [y, mo, d] = ds.split('-').map(Number); return new Date(y, mo - 1, d).getDay(); }
  function addDays(ds, n) { const [y, mo, d] = ds.split('-').map(Number); return ymd(new Date(y, mo - 1, d + n)); }

  /** 某天的營業時段：undefined = 未知；[] = 公休；[{open,close}] */
  function periodsFor(p, day) {
    const oh = p.openingHours;
    if (day.date && Array.isArray(p.specialOpeningHours)) {
      const sp = p.specialOpeningHours.find((s) => s.date === day.date);
      if (sp) return sp.type === 'closed' ? [] : (sp.periods || []);
    }
    if (!oh || !oh.weekly) return undefined;
    const wd = day.date ? dateToWeekday(day.date) : day.weekday;
    const v = oh.weekly[wd];
    if (v === undefined || v === null) return undefined;
    return v;
  }
  function hasOpeningHours(p) {
    const w = p.openingHours && p.openingHours.weekly;
    return !!w && [0, 1, 2, 3, 4, 5, 6].some((i) => Array.isArray(w[i]));
  }
  function hoursComplete(p) {
    const w = p.openingHours && p.openingHours.weekly;
    return !!w && [0, 1, 2, 3, 4, 5, 6].every((i) => Array.isArray(w[i]));
  }
  function dayIntervals(periods, offset, spillOnly) {
    const out = [];
    for (const pr of periods || []) {
      const o = toMin(pr.open), c0 = toMin(pr.close);
      if (o == null || c0 == null) continue;
      const c = c0 <= o ? c0 + 1440 : c0;
      if (spillOnly) { if (c > 1440) out.push([0 + offset, c - 1440 + offset]); }
      else out.push([o + offset, c + offset]);
    }
    return out;
  }
  function shiftDay(day, n) { return day.date ? { date: addDays(day.date, n) } : { weekday: (day.weekday + n + 7) % 7 }; }

  /** 判斷單一天。回傳 match / unknown / nomatch */
  function evalHoursOnDay(p, day, s, e, mode) {
    const today = periodsFor(p, day);
    if (today === undefined) return UNKNOWN;
    const crosses = e > 1440;
    const prev = periodsFor(p, shiftDay(day, -1));
    const next = crosses ? periodsFor(p, shiftDay(day, 1)) : [];
    let iv = dayIntervals(today, 0).concat(dayIntervals(prev || [], -1440, false).filter((x) => x[1] > 0));
    if (crosses && next) iv = iv.concat(dayIntervals(next, 1440));
    iv.sort((a, b) => a[0] - b[0]);
    let ok;
    if (mode === 'cover') {
      // 合併後是否有一段完整涵蓋 [s,e]
      const merged = [];
      for (const x of iv) { const l = merged[merged.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else merged.push(x.slice()); }
      ok = merged.some(([o, c]) => o <= s && c >= e);
    } else {
      ok = iv.some(([o, c]) => Math.max(o, s) < Math.min(c, e));
    }
    if (ok) return MATCH;
    // 不符合，但如果相鄰需要的日子資料未知，就無法確定
    if (crosses && next === undefined) return UNKNOWN;
    if (prev === undefined && s < 360) return UNKNOWN;
    return NO;
  }
  /**
   * q = { start:'18:00', end:'21:30', mode:'overlap'|'cover', day:{type:'any'|'date'|'weekday', date, weekday} }
   */
  function evalHours(p, q) {
    if (!p.openingHours && !(p.specialOpeningHours && p.specialOpeningHours.length)) return UNKNOWN;
    const s = toMin(q.start), e0 = toMin(q.end);
    if (s == null || e0 == null) return MATCH;
    const e = e0 <= s ? e0 + 1440 : e0;
    const mode = q.mode || 'overlap';
    const day = q.day || { type: 'any' };
    if (day.type === 'date' && day.date) return evalHoursOnDay(p, { date: day.date }, s, e, mode);
    if (day.type === 'weekday') return evalHoursOnDay(p, { weekday: Number(day.weekday) }, s, e, mode);
    // 一般週期：任何一天符合即符合
    let anyUnknown = false;
    for (let w = 0; w < 7; w++) {
      const r = evalHoursOnDay(p, { weekday: w }, s, e, mode);
      if (r === MATCH) return MATCH;
      if (r === UNKNOWN) anyUnknown = true;
    }
    return anyUnknown ? UNKNOWN : NO;
  }
  function hoursText(periods) {
    if (periods === undefined) return '未知';
    if (!periods.length) return '公休';
    return periods.map((x) => x.open + '–' + x.close).join('、');
  }
  function openNowState(p, date) {
    date = date || new Date();
    const m = date.getHours() * 60 + date.getMinutes();
    return evalHoursOnDay(p, { date: ymd(date) }, m, m + 1, 'overlap');
  }

  /* ───────────── 地址／資料完整度 ───────────── */
  const hasCoords = (p) => typeof p.latitude === 'number' && typeof p.longitude === 'number' && !isNaN(p.latitude) && !isNaN(p.longitude);
  function addressStatus(p) {
    if (p.address && hasCoords(p)) return 'known';
    if (p.address || hasCoords(p) || p.adminId || p.tourismId || p.cityId || p.regionId) return 'partial';
    return 'unknown';
  }
  function hoursStatus(p, now) {
    if (!hasOpeningHours(p)) return 'unknown';
    const lv = p.openingHoursLastVerified;
    if (!lv) return 'stale';
    const days = ((now || new Date()) - new Date(lv)) / 864e5;
    return days > 365 ? 'stale' : 'confirmed';
  }
  function completeness(cfg, p) {
    const items = [
      ['國家', !!p.countryId], ['城市／區域', !!(p.cityId || p.regionId)], ['行政區', !!p.adminId],
      ['旅遊區', !!p.tourismId], ['地址', !!p.address], ['座標', hasCoords(p)], ['分類', !!p.category],
      ['營業時間', hasOpeningHours(p)], ['電話', !!p.phone], ['官方網站', !!p.website],
    ];
    const done = items.filter((x) => x[1]).length;
    return { pct: Math.round((done / items.length) * 100), items };
  }
  /** 「只顯示資料完整的地點」的定義 */
  function isComplete(p) {
    return !!(p.countryId && (p.cityId || p.regionId) && p.adminId && p.address && hasCoords(p) && p.category && hasOpeningHours(p));
  }

  /* ───────────── Google Maps 連結解析（只取座標，不猜地址） ───────────── */
  function parseGoogleMapsUrl(url) {
    if (!url) return null;
    let u = url; try { u = decodeURIComponent(url); } catch (e) {}
    let m = u.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    if (!m) m = u.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (!m) m = u.match(/[?&](?:q|query|ll|center|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
    const out = {};
    if (m) { const lat = parseFloat(m[1]), lng = parseFloat(m[2]); if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) { out.latitude = lat; out.longitude = lng; } }
    const n = u.match(/\/place\/([^/@]+)/);
    if (n) out.nameHint = n[1].replace(/\+/g, ' ');
    out.isShortLink = /goo\.gl|maps\.app/.test(u);
    return out;
  }

  /* ───────────── 三狀態篩選 ───────────── */
  function emptyFilter() {
    return { text: '', geo: [], categories: [], subcategories: [], minRating: null, revisit: [], tags: [], tagMode: 'all',
      hours: null, favoritesOnly: false, visited: 'any', visitFrom: '', visitTo: '',
      data: { address: 'any', hours: 'any', geo: 'any', phone: 'any', website: 'any' },
      completeOnly: false, showUnknown: true, showNoMatch: false, showArchived: false, archivedOnly: false, wish: 'any', status: [], revisitWish: false, companions: [] };
  }
  function activeFilterCount(f) {
    let n = 0;
    if (f.geo.length) n++; if (f.categories.length) n++; if (f.subcategories.length) n++; if (f.minRating) n++;
    if (f.revisit.length) n++; if (f.tags.length) n++; if (f.hours) n++; if (f.favoritesOnly) n++;
    if (f.visited !== 'any') n++; if (f.wish !== 'any') n++; if (f.status.length) n++; if (f.revisitWish) n++; if (f.companions && f.companions.length) n++; if (f.visitFrom || f.visitTo) n++; if (f.completeOnly) n++;
    for (const k in f.data) if (f.data[k] !== 'any') n++;
    return n;
  }
  const comb = (states, how) => {
    // how='and': 任一 NO → NO；否則任一 UNKNOWN → UNKNOWN；否則 MATCH
    // how='or' : 任一 MATCH → MATCH；否則任一 UNKNOWN → UNKNOWN；否則 NO
    if (how === 'or') return states.includes(MATCH) ? MATCH : states.includes(UNKNOWN) ? UNKNOWN : NO;
    return states.includes(NO) ? NO : states.includes(UNKNOWN) ? UNKNOWN : MATCH;
  };

  /** 單一地理節點的判斷 */
  function evalGeoNode(cfg, p, nodeId) {
    const node = cfg.nodes[nodeId]; if (!node) return MATCH;
    const field = LEVEL_FIELD[node.level];
    const val = p[field];
    if (val) {
      if (val === nodeId) return MATCH;
      return NO; // 同層級有資料且不同 → 明確不符合
    }
    // 節點在更深層級是否為選擇節點的子孫（例如選「東京都」，地點只填了「池袋」）
    for (const k of ['tourismId', 'adminId', 'cityId', 'regionId']) {
      if (p[k] && ancestors(cfg, p[k]).some((a) => a.id === nodeId)) return MATCH;
    }
    // 上層是否已經明確衝突（地點在新宿區，搜尋池袋 → 池袋屬於豐島區 → 不符合）
    for (const a of ancestors(cfg, nodeId)) {
      if (a.id === nodeId) continue;
      const pv = p[LEVEL_FIELD[a.level]];
      if (pv && pv !== a.id) return NO;
    }
    // 同層或更深層有資料、但不在這個節點底下 → 不符合
    for (const k of ['tourismId', 'adminId', 'cityId', 'regionId']) {
      const id = p[k]; if (!id || LEVEL_RANK[cfg.nodes[id] ? cfg.nodes[id].level : 'country'] < LEVEL_RANK[node.level]) continue;
      if (!ancestors(cfg, id).some((x) => x.id === nodeId)) return NO;
    }
    // 地址文字包含區域名稱 → 符合
    if (p.address && node.name && p.address.includes(node.name.replace(/[都府縣市區]$/, ''))) return MATCH;
    return UNKNOWN;
  }

  /**
   * 判斷單一地點。回傳 { state, checks:[{key,label,state,note}] }
   * ctx = { cfg, db, now }
   */
  function evaluatePlace(ctx, p, f) {
    const { cfg, db } = ctx;
    const sum = ctx.summaries ? ctx.summaries[p.id] : summarize(db, p);
    const checks = [];
    const add = (key, label, state, note) => checks.push({ key, label, state, note });

    if (f.geo.length) {
      const st = comb(f.geo.map((id) => evalGeoNode(cfg, p, id)), 'or');
      add('geo', '地區', st, st === UNKNOWN ? '地區未知' : st === NO ? '不在所選地區' : '');
    }
    if (f.categories.length) {
      const cats = f.categories.map((c) => (D.legacyCategories[c] ? D.legacyCategories[c].to : c));
      const st = !p.category ? UNKNOWN : cats.includes(normalizeCategory(p).category) ? MATCH : NO;
      add('category', '分類', st, st === UNKNOWN ? '分類未知' : '');
    }
    if (f.subcategories.length) {
      const st = !p.subcategory ? UNKNOWN : f.subcategories.includes(p.subcategory) ? MATCH : NO;
      add('sub', '子分類', st, st === UNKNOWN ? '子分類未知' : '');
    }
    if (f.minRating) {
      const need = cfg.rank[f.minRating];
      const st = !sum.rating ? UNKNOWN : cfg.rank[sum.rating] >= need ? MATCH : NO;
      add('rating', '評價', st, st === UNKNOWN ? '尚未評分' : st === NO ? '評價 ' + sum.rating : '');
    }
    if (f.revisit.length) {
      const st = !sum.revisit ? UNKNOWN : f.revisit.includes(sum.revisit) ? MATCH : NO;
      add('revisit', '再訪', st, st === UNKNOWN ? '再訪意願未填' : '');
    }
    if (f.tags.length) {
      const per = f.tags.map((t) => (sum.tagState[t] === 1 ? MATCH : sum.tagState[t] === -1 ? NO : UNKNOWN));
      const st = comb(per, f.tagMode === 'any' ? 'or' : 'and');
      const missing = f.tags.filter((t, i) => per[i] === UNKNOWN).map((t) => (cfg.tag[t] ? cfg.tag[t].label : t));
      add('tags', '感想', st, st === UNKNOWN ? '未標記「' + missing.join('、') + '」' : st === NO ? '感想不符' : '');
    }
    if (f.hours) {
      const st = evalHours(p, f.hours);
      add('hours', '營業時間', st, st === UNKNOWN ? '營業時間未知' : st === NO ? '該時段沒有營業' : '');
    }
    if (f.favoritesOnly) add('fav', '收藏', p.favorite ? MATCH : NO, '');
    if (f.wish !== 'any') add('wish', '想去', (f.wish === 'yes') === !!p.wishlist ? MATCH : NO, '');
    if (f.revisitWish) add('again', '想再去', wantsAgain(p, sum) ? MATCH : sum.visits.length ? NO : UNKNOWN, '');
    if (f.companions && f.companions.length) {
      const withData = sum.visits.filter((v) => v.companions && v.companions.length);
      const st = withData.some((v) => f.companions.every((c) => v.companions.includes(c))) ? MATCH : withData.length || !sum.visits.length ? NO : UNKNOWN;
      add('companions', '同行者', st, st === UNKNOWN ? '同行者未記錄' : '');
    }
    if (f.status.length) {
      const st = !p.status || p.status === 'unknown' ? UNKNOWN : f.status.includes(p.status) ? MATCH : NO;
      add('status', '店家狀態', st, st === UNKNOWN ? '店家狀態未知' : '');
    }
    if (f.visited !== 'any') {
      const v = sum.visits.length > 0;
      add('visited', '去過', (f.visited === 'yes') === v ? MATCH : NO, '');
    }
    if (f.visitFrom || f.visitTo) {
      const ds = sum.visits.map((v) => v.visitDate).filter(Boolean);
      const st = !ds.length ? UNKNOWN : ds.some((d) => (!f.visitFrom || d >= f.visitFrom) && (!f.visitTo || d <= f.visitTo)) ? MATCH : NO;
      add('vdate', '造訪日期', st, st === UNKNOWN ? '造訪日期未知' : '');
    }
    // 「資料狀態」篩選：使用者明確要找「有資料／未知」的地點，這是二元條件
    const dataCheck = (key, label, has) => {
      const want = f.data[key]; if (!want || want === 'any') return;
      add('data-' + key, label, (want === 'known') === has ? MATCH : NO, '');
    };
    dataCheck('address', '地址', !!p.address);
    dataCheck('hours', '營業時間資料', hasOpeningHours(p));
    dataCheck('geo', '行政區資料', !!(p.adminId || p.tourismId));
    dataCheck('phone', '電話', !!p.phone);
    dataCheck('website', '網站', !!p.website);
    if (f.completeOnly) add('complete', '資料完整', isComplete(p) ? MATCH : NO, '');

    return { state: comb(checks.map((c) => c.state), 'and'), checks };
  }

  /** 文字搜尋（名稱、地址、地區、分類、子分類、標籤）— 這是二元條件 */
  function textMatches(ctx, p, text) {
    if (!text) return true;
    const { cfg } = ctx;
    const sum = ctx.summaries ? ctx.summaries[p.id] : summarize(ctx.db, p);
    const hay = [p.name, p.brand, p.memoryLine, ...(p.previousNames || []), p.address, ...((p.locationHistory || []).map((h) => h.address)), p.phone, p.subcategory, p.category && cfg.cat[p.category] && cfg.cat[p.category].label,
      ...placeGeoNames(cfg, p), ...Object.keys(sum.tagState).filter((t) => sum.tagState[t] === 1).map((t) => cfg.tag[t] && cfg.tag[t].label),
      ...sum.visits.map((v) => v.personalNote), ...sum.visits.flatMap((v) => (v.companions || []).map((c) => { const x = (cfg.companions || []).find((y) => y.id === c); return x && x.label; }))].filter(Boolean).join(' ').toLowerCase();
    return text.toLowerCase().split(/[\s＋+]+/).filter(Boolean).every((tok) => hay.includes(tok));
  }

  function runSearch(ctx, f) {
    const { db, cfg } = ctx;
    const places = Object.values(db.places).filter((p) => !p.deleted && (f.showArchived ? true : !p.archived) && (!f.archivedOnly || p.archived));
    const summaries = {};
    for (const p of places) summaries[p.id] = summarize(db, p);
    const c2 = Object.assign({}, ctx, { summaries });
    const rows = [];
    for (const p of places) {
      if (!textMatches(c2, p, f.text)) continue;
      const r = evaluatePlace(c2, p, f);
      rows.push({ place: p, sum: summaries[p.id], state: r.state, checks: r.checks, comp: completeness(cfg, p).pct });
    }
    const rk = (r) => (r.sum.rating ? cfg.rank[r.sum.rating] : 0);
    rows.sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || (b.place.favorite ? 1 : 0) - (a.place.favorite ? 1 : 0) || rk(b) - rk(a)
      || (b.sum.lastVisit || '').localeCompare(a.sum.lastVisit || '') || b.comp - a.comp || a.place.name.localeCompare(b.place.name, 'zh-Hant'));
    const buckets = { match: [], unknown: [], nomatch: [] };
    for (const r of rows) buckets[r.state].push(r);
    const visible = rows.filter((r) => r.state === MATCH || (r.state === UNKNOWN && f.showUnknown) || (r.state === NO && f.showNoMatch));
    return { rows, buckets, visible, summaries };
  }

  /* ───────────── 搜尋列解析：「池袋＋吃＋A以上＋親子＋18:00–21:30」 ───────────── */
  function parseQuery(cfg, q) {
    const f = emptyFilter();
    const recognized = [];
    let rest = [];
    const norm = (q || '').replace(/[～~—–−]/g, '-').replace(/：/g, ':');
    // 時間區間
    const tm = norm.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
    let s = norm;
    if (tm) { f.hours = { start: tm[1].padStart(5, '0'), end: tm[2].padStart(5, '0'), mode: 'overlap', day: { type: 'today' } }; recognized.push({ type: 'hours', label: '🕐 ' + f.hours.start + '–' + f.hours.end }); s = s.replace(tm[0], ' '); }
    const tokens = s.split(/[\s＋+、,，]+/).filter(Boolean);
    const geoNodes = Object.values(cfg.nodes).filter((n) => !n.hidden);
    for (const tok of tokens) {
      const qf = (cfg.quickFilters || []).find((x) => x.label === tok);
      if (qf) { applyQuick(f, qf); recognized.push({ type: 'quick', label: tok }); continue; }
      const rm = tok.match(/^([SABCD])\s*(以上)?$/i);
      if (rm) { f.minRating = rm[1].toUpperCase(); recognized.push({ type: 'rating', label: '⭐ ' + f.minRating + (rm[2] || rm[1].toUpperCase() === 'S' ? '以上' : '以上') }); continue; }
      if (tok === '地址未知') { f.data.address = 'unknown'; recognized.push({ type: 'data', label: '地址未知' }); continue; }
      if (tok === '營業時間未知') { f.data.hours = 'unknown'; recognized.push({ type: 'data', label: '營業時間未知' }); continue; }
      if (tok === '地區未知') { f.data.geo = 'unknown'; recognized.push({ type: 'data', label: '行政區未知' }); continue; }
      if (tok === '想去') { f.wish = 'yes'; recognized.push({ type: 'wish', label: '📌 想去' }); continue; }
      if (tok === '想再去') { f.revisitWish = true; recognized.push({ type: 'again', label: '🔁 想再去' }); continue; }
      if (tok === '去過') { f.visited = 'yes'; recognized.push({ type: 'visited', label: '📍 去過' }); continue; }
      if (tok === '收藏' || tok === '最愛') { f.favoritesOnly = true; recognized.push({ type: 'fav', label: '❤️ 收藏' }); continue; }
      const bare = tok.replace(/^(和|跟|與)/, ''); const comp = (cfg.companions || []).find((c) => !c.hidden && (c.label === bare || c.nickname === bare)) || (bare !== tok ? (cfg.companions || []).find((c) => !c.hidden && c.relation === bare) : null);
      if (comp) { f.companions.push(comp.id); recognized.push({ type: 'companion', label: '👥 和' + (comp.label) }); continue; }
      const cat = cfg.categories.find((c) => !c.hidden && (c.label === tok || c.icon === tok || (c.aliases || []).includes(tok)));
      if (cat) { f.categories.push(cat.id); recognized.push({ type: 'category', label: cat.icon + ' ' + cat.label }); continue; }
      const tag = cfg.tags.find((t) => t.label === tok && !t.mergedInto) || cfg.tags.find((t) => !t.disabled && (t.label === tok + '適合' || t.label === tok + '多'));
      if (tag) { f.tags.push(tag.id); recognized.push({ type: 'tag', label: (tag.icon || '🏷️') + ' ' + tag.label }); continue; }
      const sub = cfg.categories.find((c) => (c.subs || []).includes(tok));
      if (sub) { f.subcategories.push(tok); if (!f.categories.includes(sub.id)) f.categories.push(sub.id); recognized.push({ type: 'sub', label: sub.icon + ' ' + tok }); continue; }
      // 同名時優先用「目的地」那一筆（例如「京都」= 目的地京都，而不是京都府），讓搜尋、地球、旅行都指向同一筆資料
      const exact = geoNodes.find((n) => n.label === tok && n.popular) || geoNodes.find((n) => n.name === tok);
      const loose = exact || geoNodes.find((n) => n.popular && (n.label === tok || placeNameKey(n.name) === placeNameKey(tok))) || geoNodes.find((n) => n.name.replace(/[都府縣市區道]$|特別市$|廣域市$/, '') === tok);
      if (loose) { f.geo.push(loose.id); recognized.push({ type: 'geo', label: loose.label || loose.name }); continue; }
      rest.push(tok);
    }
    f.text = rest.join(' ');
    return { filter: f, recognized };
  }
  function applyQuick(f, qf) {
    if (qf.hours) f.hours = { start: qf.hours.start, end: qf.hours.end, mode: 'overlap', day: { type: 'today' } };
    if (qf.minRating) f.minRating = qf.minRating;
    if (qf.tag && !f.tags.includes(qf.tag)) f.tags.push(qf.tag);
    if (qf.category && !f.categories.includes(qf.category)) f.categories.push(qf.category);
    if (qf.sub && !f.subcategories.includes(qf.sub)) f.subcategories.push(qf.sub);
  }
  /** 'today' → 今天日期 */
  function resolveHoursDay(h, now) {
    if (!h) return h;
    const day = h.day || { type: 'any' };
    if (day.type === 'today') return Object.assign({}, h, { day: { type: 'date', date: ymd(now || new Date()) } });
    return h;
  }


  /* ───────────── 相似度／距離 ───────────── */
  const normName = (x) => (x || '').toLowerCase().replace(/[\s・·\-_'’.,，。()（）「」]/g, '');
  function bigrams(x) { const a = []; for (let i = 0; i < x.length - 1; i++) a.push(x.slice(i, i + 2)); return a.length ? a : [x]; }
  function similarity(a, b, alts) {
    const A = normName(a); if (!A) return 0;
    let best = 0;
    for (const cand of [b, ...(alts || [])]) {
      const B = normName(cand); if (!B) continue;
      if (A === B) return 1;
      if (A.length >= 2 && B.length >= 2 && (A.includes(B) || B.includes(A))) best = Math.max(best, 0.8);
      const x = bigrams(A), y = bigrams(B); let hit = 0; const pool = y.slice();
      for (const g of x) { const i = pool.indexOf(g); if (i >= 0) { hit++; pool.splice(i, 1); } }
      best = Math.max(best, (2 * hit) / (x.length + y.length));
    }
    return best;
  }
  function distanceKm(a, b) {
    const R = 6371, t = Math.PI / 180, dLa = (b.latitude - a.latitude) * t, dLo = (b.longitude - a.longitude) * t;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.latitude * t) * Math.cos(b.latitude * t) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* ───────────── 統計 ───────────── */
  function stats(cfg, db, scopeNodeId) {
    let places = Object.values(db.places).filter((p) => !p.deleted && !p.archived);
    if (scopeNodeId) places = places.filter((p) => evalGeoNode(cfg, p, scopeNodeId) === MATCH);
    const ids = new Set(places.map((p) => p.id));
    const visits = Object.values(db.visits).filter((v) => ids.has(v.placeId));
    const visitedPlaces = new Set(visits.map((v) => v.placeId));
    const tripIds = new Set(visits.map((v) => v.tripId).filter(Boolean));
    if (!scopeNodeId) for (const t of Object.values(db.trips)) tripIds.add(t.id);
    else for (const t of Object.values(db.trips)) if (t.countryId === scopeNodeId || t.regionId === scopeNodeId) tripIds.add(t.id);
    const countries = new Set(places.filter((p) => visitedPlaces.has(p.id)).map((p) => p.countryId).filter(Boolean));
    const cities = new Set(places.filter((p) => visitedPlaces.has(p.id)).map((p) => p.cityId || p.regionId).filter(Boolean));
    const sums = {}; for (const p of places) sums[p.id] = summarize(db, p);
    return {
      places: places.length, visited: visitedPlaces.size, visits: visits.length, trips: tripIds.size,
      countries: countries.size, cities: cities.size, countryIds: [...countries], cityIds: [...cities],
      favorites: places.filter((p) => p.favorite).length, wishlist: places.filter((p) => p.wishlist && !visitedPlaces.has(p.id)).length,
      again: places.filter((p) => wantsAgain(p, sums[p.id])).length,
      topCities: topN([...visits].map((v) => { const p = db.places[v.placeId]; return p && (p.cityId || p.regionId); }).filter(Boolean)).map(([id, n]) => ({ id, n })),
    };
  }

  function topN(arr, n) { const m = {}; for (const x of arr) m[x] = (m[x] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n || 5); }
  /** 標籤使用次數與最近使用日期（常用標籤排序用） */
  function tagUsage(db) {
    const u = {};
    const hit = (t, d) => { const x = u[t] = u[t] || { n: 0, last: '' }; x.n++; if (d && d > x.last) x.last = d; };
    for (const v of Object.values(db.visits)) for (const t of (v.feelingTags || [])) hit(t, v.visitDate || (v.createdAt || '').slice(0, 10));
    for (const p of Object.values(db.places)) for (const t of (p.tags || [])) hit(t, (p.updatedAt || '').slice(0, 10));
    return u;
  }
  /** 依分類給標籤：常用（最近→最常）、推薦、其他群組 */
  function tagsForCategory(cfg, db, catId, limit) {
    if (catId && D.legacyCategories[catId]) catId = D.legacyCategories[catId].to;
    const prof = cfg.categoryTagProfile[catId] || cfg.categoryTagProfile.other || { groups: [], suggested: [] };
    const usable = cfg.tags.filter((t) => !t.disabled && !t.mergedInto);
    const rel = (t) => !catId || (t.custom ? !(t.cats || []).length || t.cats.includes(catId) : !t.groups || !t.groups.length || t.groups.some((g) => prof.groups.includes(g)));
    const usage = tagUsage(db);
    const used = usable.filter((t) => usage[t.id] && rel(t)).sort((a, b) => (usage[b.id].last || '').localeCompare(usage[a.id].last || '') || usage[b.id].n - usage[a.id].n);
    const pinned = usable.filter((t) => t.pinned);
    const suggested = (prof.suggested || []).map((l) => usable.find((t) => t.label === l)).filter(Boolean);
    const common = [...new Set([...pinned, ...used, ...suggested])].slice(0, limit || 10);
    const groups = cfg.tagGroups.map((g) => ({ g, tags: usable.filter((t) => (t.groups || []).includes(g.id)), related: !catId || prof.groups.includes(g.id) }));
    const custom = usable.filter((t) => t.custom && !(t.groups || []).length && rel(t));
    return { common, groups: groups.sort((a, b) => (b.related ? 1 : 0) - (a.related ? 1 : 0) || prof.groups.indexOf(a.g.id) - prof.groups.indexOf(b.g.id)), custom, usage };
  }

  /* ───────────── 匯出／匯入 ───────────── */
  function exportJSON(db) {
    return JSON.stringify({ app: 'my-travel-map', format: 1, exportedAt: nowISO(), config: db.config,
      geo: Object.values(db.geo), places: Object.values(db.places), visits: Object.values(db.visits), trips: Object.values(db.trips), items: Object.values(db.items || {}), prices: Object.values(db.prices || {}), businesses: Object.values(db.businesses || {}), avatars: Object.values(db.avatars || {}) }, null, 2);
  }
  const csvCell = (v) => { if (v === null || v === undefined) return ''; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const PLACE_CSV = ['id', 'name', 'previousNames', 'status', 'category', 'subcategory', 'country', 'region', 'city', 'administrativeArea', 'tourismArea',
    'address', 'latitude', 'longitude', 'phone', 'website', 'googleMapsUrl', 'tags', 'favorite', 'wishlist', 'revisitWish', 'archived',
    'openingHours', 'specialOpeningHours', 'openingHoursLastVerified', 'addressLastVerified', 'latestRating', 'visitCount', 'createdAt', 'updatedAt'];
  function exportPlacesCSV(cfg, db) {
    const nm = (id) => (id && cfg.nodes[id] ? cfg.nodes[id].name : '');
    const rows = [PLACE_CSV.join(',')];
    for (const p of Object.values(db.places)) {
      if (p.deleted) continue;
      const s = summarize(db, p);
      const rec = { id: p.id, name: p.name, previousNames: (p.previousNames || []).join(' | '), status: p.status || '', category: p.category && cfg.cat[p.category] ? cfg.cat[p.category].label : '',
        subcategory: p.subcategory, country: nm(p.countryId), region: nm(p.regionId), city: nm(p.cityId), administrativeArea: nm(p.adminId), tourismArea: nm(p.tourismId),
        address: p.address, latitude: p.latitude, longitude: p.longitude, phone: p.phone, website: p.website, googleMapsUrl: p.googleMapsUrl,
        tags: (p.tags || []).map((t) => (cfg.tag[t] ? cfg.tag[t].label : t)).join(' | '), favorite: p.favorite ? 1 : 0, wishlist: p.wishlist ? 1 : 0,
        revisitWish: p.revisitWish ? 1 : 0, archived: p.archived ? 1 : 0, openingHours: p.openingHours, specialOpeningHours: p.specialOpeningHours && p.specialOpeningHours.length ? p.specialOpeningHours : '',
        openingHoursLastVerified: p.openingHoursLastVerified, addressLastVerified: p.addressLastVerified, latestRating: s.rating, visitCount: s.visits.length, createdAt: p.createdAt, updatedAt: p.updatedAt };
      rows.push(PLACE_CSV.map((k) => csvCell(rec[k])).join(','));
    }
    return '﻿' + rows.join('\r\n');
  }
  function exportVisitsCSV(cfg, db) {
    const cols = ['id', 'placeId', 'placeName', 'tripId', 'tripName', 'visitDate', 'rating', 'revisit', 'feelingTags', 'negativeTags', 'personalNote'];
    const rows = [cols.join(',')];
    for (const v of Object.values(db.visits)) {
      const p = db.places[v.placeId] || {}; const t = db.trips[v.tripId] || {};
      const lab = (a) => (a || []).map((x) => (cfg.tag[x] ? cfg.tag[x].label : x)).join(' | ');
      rows.push([v.id, v.placeId, p.name, v.tripId, t.name, v.visitDate, v.rating, v.revisit, lab(v.feelingTags), lab(v.negTags), v.personalNote].map(csvCell).join(','));
    }
    return '﻿' + rows.join('\r\n');
  }
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const head = rows.shift() || [];
    return rows.filter((r) => r.some((x) => x !== '')).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] === undefined ? '' : r[i]])));
  }
  /** CSV 匯入地點：用名稱對應分類／地區；找不到的地區不猜，只保留文字到地址備註 */
  function placesFromCSV(cfg, text) {
    const recs = parseCSV(text), out = [], warnings = [], errors = [];
    const catBy = (x) => { if (D.legacyCategories[x]) x = D.legacyCategories[x].to; return cfg.categories.find((c) => c.id === x || c.label === x || c.icon === x || (c.aliases || []).includes(x)); };
    const subBy = (x) => cfg.categories.find((c) => (c.subs || []).includes(x));
    const tagBy = (x) => cfg.tags.find((t) => t.id === x || t.label === x);
    const nodeBy = (name, level, parent) => Object.values(cfg.nodes).find((n) => n.name === name && n.level === level && (!parent || ancestors(cfg, n.id).some((a) => a.id === parent)));
    recs.forEach((r, i) => { r.__row = i + 2; });
    for (const r of recs) {
      if (!r.name || !r.name.trim()) { errors.push('第 ' + r.__row + ' 列缺少名稱，已略過'); continue; }
      const p = { id: r.id || undefined, name: r.name };
      if (r.previousNames) p.previousNames = r.previousNames.split('|').map((x) => x.trim()).filter(Boolean);
      const c = catBy(r.category), sc = !c && subBy(r.category);
      if (c) p.category = c.id; else if (sc) { p.category = sc.id; p.subcategory = r.category; } else if (r.category) warnings.push(r.name + '：找不到分類「' + r.category + '」');
      if (r.subcategory) p.subcategory = r.subcategory;
      const ctry = cfg.countries.find((x) => x.name === r.country || x.id === r.country || x.nameEn === r.country) || (searchCountries(r.country)[0] && cfg.countries.find((x) => x.id === searchCountries(r.country)[0].id));
      let deepest = ctry ? ctry.id : null;
      for (const [col, lv] of [['region', 'region'], ['city', 'city'], ['administrativeArea', 'admin'], ['tourismArea', 'tourism']]) {
        if (!r[col]) continue;
        const n = nodeBy(r[col], lv, deepest);
        if (n) deepest = n.id; else warnings.push(r.name + '：找不到' + LEVEL_LABEL[lv] + '「' + r[col] + '」（可先在設定新增）');
      }
      if (deepest) Object.assign(p, geoFieldsFromNode(cfg, deepest));
      for (const k of ['address', 'phone', 'website', 'googleMapsUrl', 'status', 'openingHoursLastVerified', 'addressLastVerified']) if (r[k]) p[k] = r[k];
      if (r.latitude || r.longitude) {
        const la = +r.latitude, lo = +r.longitude;
        if (r.latitude && r.longitude && !isNaN(la) && !isNaN(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) { p.latitude = la; p.longitude = lo; }
        else warnings.push(r.name + '：緯度／經度格式錯誤，將略過座標');
      }
      if (r.tags) p.tags = r.tags.split('|').map((x) => tagBy(x.trim())).filter(Boolean).map((t) => t.id);
      for (const k of ['favorite', 'wishlist', 'revisitWish', 'archived']) if (r[k]) p[k] = r[k] === '1' || r[k].toLowerCase() === 'true';
      for (const k of ['openingHours', 'specialOpeningHours']) if (r[k]) { try { p[k] = JSON.parse(r[k]); } catch (e) { warnings.push(r.name + '：營業時間格式無法讀取，已略過'); } }
      out.push(p);
    }
    return { places: out, warnings, errors };
  }

  /** 匯入前預覽：新增、同 id 更新、可能重複、錯誤 */
  function analyzeImport(cfg, db, data) {
    const out = { newPlaces: [], updatePlaces: [], duplicates: [], errors: (data.errors || []).slice(), warnings: (data.warnings || []).slice(), visits: (data.visits || []).length, trips: (data.trips || []).length, items: (data.items || []).length, prices: (data.prices || []).length, geo: (data.geo || []).length, hasConfig: !!data.config };
    const fake = createRepo(memoryBackend(), { places: Object.assign({}, db.places), visits: {}, trips: {}, geo: {}, config: db.config });
    for (const p of data.places || []) {
      if (!p || typeof p !== 'object') { out.errors.push('有一筆地點格式錯誤'); continue; }
      if (!p.name || !String(p.name).trim()) { out.errors.push('有一筆地點缺少名稱，已略過'); continue; }
      if (p.latitude != null && (isNaN(+p.latitude) || Math.abs(+p.latitude) > 90)) out.warnings.push(p.name + '：緯度格式錯誤，將略過座標');
      if (p.id && db.places[p.id]) { out.updatePlaces.push(p); continue; }
      const d = fake.findDuplicates(p);
      if (d.length && d[0].score >= 1.2) out.duplicates.push({ place: p, match: d[0].place, reasons: d[0].reasons });
      else out.newPlaces.push(p);
    }
    return out;
  }
  function parseImportFile(cfg, text, filename) {
    if (/\.csv$/i.test(filename || '') || /^\ufeff?[^{\[]/.test(text.trim())) {
      const r = placesFromCSV(cfg, text); return { places: r.places, warnings: r.warnings, errors: r.errors, kind: 'csv' };
    }
    const j = JSON.parse(text);
    if (Array.isArray(j)) return { places: j, kind: 'json' };
    return { places: j.places || [], visits: j.visits || [], trips: j.trips || [], geo: j.geo || [], items: j.items || [], prices: j.prices || [], config: j.config || null, kind: 'json', exportedAt: j.exportedAt };
  }

  /* ───────────── 外部資料層（真實資料比對） ─────────────
   * Provider 介面：{ id, label, sourceType, priority, available(ctx) → {ok, reason}, fetch(place) → Promise<ExternalRecord> }
   * ExternalRecord：{ source:{type,label,url,fetchedAt}, address?, phone?, website?, openingHours?, status?, latitude?, longitude? }
   * 外部資料只產生「建議」，永遠需要使用者逐欄決定採用／保留／手動編輯。
   */
  const SOURCE_TYPES = [
    { id: 'official', label: '官方網站', icon: '🌐', priority: 1 },
    { id: 'officialPage', label: '官方店家頁', icon: '🏷️', priority: 2 },
    { id: 'mapApi', label: '地圖資料', icon: '🗺️', priority: 3 },
    { id: 'other', label: '其他可靠來源', icon: '📄', priority: 4 },
  ];
  const providers = [];
  function registerProvider(p) { const i = providers.findIndex((x) => x.id === p.id); if (i >= 0) providers[i] = p; else providers.push(p); providers.sort((a, b) => a.priority - b.priority); }
  function normPhone(x) { return (x || '').replace(/[^\d+]/g, '').replace(/^\+?81/, '0').replace(/^\+?886/, '0'); }
  function normAddr(x) { return (x || '').replace(/[\s,，、\-－ー‐丁目番地号號]/g, '').replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).toLowerCase(); }
  function normUrl(x) { return (x || '').trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').toLowerCase(); }
  function weeklySig(oh) { if (!oh || !oh.weekly) return null; return [0, 1, 2, 3, 4, 5, 6].map((d) => { const v = oh.weekly[d]; return v === undefined || v === null ? '?' : v.length ? v.map((x) => x.open + '-' + x.close).join('/') : 'closed'; }).join(';'); }
  /** 逐欄比對：same 🟢 一致 / maybe 🟡 可能不同 / unknown ⚪ 無法確認 / diff 🔴 明確不同 */
  function compareExternal(p, ext) {
    const fields = [];
    const push = (key, label, mine, theirs, cmp) => {
      let state;
      if (theirs === undefined || theirs === null || theirs === '') state = 'unknown';
      else if (mine === undefined || mine === null || mine === '') state = 'maybe'; // 我沒有資料、外部有 → 可補充
      else state = cmp(mine, theirs);
      fields.push({ key, label, mine, theirs, state });
    };
    push('address', '地址', p.address, ext.address, (a, b) => { const x = normAddr(a), y = normAddr(b); return x === y ? 'same' : (x.includes(y) || y.includes(x) || similarity(x, y) > 0.75) ? 'maybe' : 'diff'; });
    push('phone', '電話', p.phone, ext.phone, (a, b) => (normPhone(a) === normPhone(b) ? 'same' : 'diff'));
    push('website', '網站', p.website, ext.website, (a, b) => (normUrl(a) === normUrl(b) ? 'same' : normUrl(a).split('/')[0] === normUrl(b).split('/')[0] ? 'maybe' : 'diff'));
    push('openingHours', '營業時間', p.openingHours, ext.openingHours, (a, b) => {
      const x = weeklySig(a), y = weeklySig(b); if (x === y) return 'same';
      const xs = x.split(';'), ys = y.split(';'); const comparable = xs.filter((v, i) => v !== '?' && ys[i] !== '?');
      if (!comparable.length) return 'unknown';
      return xs.some((v, i) => v !== '?' && ys[i] !== '?' && v !== ys[i]) ? 'diff' : 'maybe';
    });
    push('status', '店家狀態', p.status && p.status !== 'unknown' ? p.status : '', ext.status, (a, b) => (a === b ? 'same' : 'diff'));
    if (typeof ext.latitude === 'number') push('coords', '座標', hasCoords(p) ? p.latitude + ',' + p.longitude : '', ext.latitude + ',' + ext.longitude,
      () => (distanceKm(p, ext) < 0.05 ? 'same' : distanceKm(p, ext) < 0.3 ? 'maybe' : 'diff'));
    const worst = fields.some((f) => f.state === 'diff') ? 'diff' : fields.some((f) => f.state === 'maybe') ? 'maybe' : fields.every((f) => f.state === 'unknown') ? 'unknown' : 'same';
    return { fields, overall: worst };
  }
  /** 只把使用者「採用」的客觀欄位寫回；個人資料（評價、感受、心得、日期、收藏、再訪）永遠不在這裡 */
  function externalSnapshot(ext, cmp) { return { source: ext.source, checkedAt: nowISO(), fields: cmp.fields.map((f) => ({ field: f.key, externalValue: f.theirs === undefined ? null : (f.key === 'openingHours' ? ext.openingHours : f.theirs), status: f.state })) }; }
  const OBJECTIVE_FIELDS = ['address', 'phone', 'website', 'openingHours', 'status', 'coords'];
  function patchFromAdopted(ext, keys) {
    const patch = {};
    for (const k of keys) {
      if (!OBJECTIVE_FIELDS.includes(k)) continue;
      if (k === 'coords') { patch.latitude = ext.latitude; patch.longitude = ext.longitude; }
      else patch[k] = ext[k];
    }
    patch.lastExternalCheck = { at: nowISO(), source: ext.source };
    return patch;
  }


  /* ───────────── 商品價格與折扣 ─────────────
   * 原價 → 折扣 1 → 折扣 2 … → 折後價格；最終實付可以由使用者直接輸入（以使用者輸入為準）。
   * 沒有價格 = 未知，不是 0。
   */
  const round2 = (x) => Math.round(x * 100) / 100;
  function computePrice(r) {
    const steps = [];
    const orig = typeof r.originalPrice === 'number' && !isNaN(r.originalPrice) ? r.originalPrice : null;
    let cur = orig;
    for (const d of r.discounts || []) {
      if (!d || d.type === 'none') continue;
      const v = Number(d.value);
      let cut = null;
      if (cur != null && !isNaN(v)) cut = d.mode === 'percent' ? round2((cur * v) / 100) : d.mode === 'amount' ? v : null;
      if (cut != null) cur = round2(cur - cut);
      steps.push({ label: d.label || d.type, mode: d.mode, value: isNaN(v) ? null : v, cut, after: cut != null ? cur : null });
    }
    const afterDiscount = orig != null && steps.length ? cur : orig;
    const userFinal = typeof r.finalPrice === 'number' && !isNaN(r.finalPrice) ? r.finalPrice : null;
    const final = userFinal != null ? userFinal : afterDiscount;
    return { original: orig, steps, afterDiscount, final, finalIsComputed: userFinal == null && final != null,
      saved: orig != null && final != null ? round2(orig - final) : null, state: final != null ? 'known' : 'unknown' };
  }
  function priceState(item, records) { const k = (D.itemKinds.find((x) => x.id === item.kind) || {}).priced; if (!records.length) return k === false ? 'na' : 'unknown'; return records.some((r) => computePrice(r).final != null) ? 'known' : 'unknown'; }
  function unitPrice(item, final) {
    if (final == null || !item.size || !(item.size > 0)) return null;
    return { value: final / item.size, unit: item.unit || '單位' };
  }
  function itemKey(it) { return [it.brand, it.name, it.variant, it.size, it.unit].map((x) => String(x == null ? '' : x).trim().toLowerCase()).join('|'); }
  function pricesOf(db, itemId) { return Object.values(db.prices || {}).filter((r) => r.itemId === itemId).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || '').localeCompare(b.createdAt || '')); }
  /** 價格統計：只根據實際紀錄；不同幣別分開比較 */
  function priceStats(db, itemId) {
    const it = db.items[itemId];
    const recs = pricesOf(db, itemId).map((r) => Object.assign({ r }, computePrice(r))).filter((x) => x.final != null);
    const byCur = {};
    for (const x of recs) (byCur[x.r.currency] = byCur[x.r.currency] || []).push(x);
    const lowest = {};
    for (const [c, arr] of Object.entries(byCur)) lowest[c] = arr.reduce((m, x) => (m == null || x.final < m.final ? x : m), null);
    const avg = {}; for (const [c, arr] of Object.entries(byCur)) avg[c] = round2(arr.reduce((s, x) => s + x.final, 0) / arr.length);
    return { history: recs, byCurrency: byCur, lowest, avg, count: pricesOf(db, itemId).length, latest: recs[recs.length - 1] || null, hadDiscount: recs.some((x) => x.steps.length),
      usedCoupon: recs.some((x) => (x.r.discounts || []).some((d) => d.type === 'coupon')), unit: recs.length && it ? unitPrice(it, recs[recs.length - 1].final) : null };
  }
  /** 這次的價格和上次比（同幣別）：cheaper / same / higher / lowest */
  function compareToLast(db, itemId, final, currency, excludeId) {
    const recs = pricesOf(db, itemId).filter((r) => r.id !== excludeId && r.currency === currency).map((r) => Object.assign({ r }, computePrice(r))).filter((x) => x.final != null);
    if (!recs.length || final == null) return null;
    const last = recs[recs.length - 1]; const diff = round2(final - last.final);
    const min = Math.min(...recs.map((x) => x.final));
    const tol = Math.max(1, Math.abs(last.final) * 0.02);
    return { last, diff, state: Math.abs(diff) <= tol ? 'same' : diff < 0 ? 'cheaper' : 'higher', isLowest: final < min, min };
  }
  /** 同品牌同名稱、不同規格：用單位價格比較 */
  function variantsOf(db, item) {
    const nm = (x) => (x || '').trim().toLowerCase();
    return Object.values(db.items).filter((x) => x.id !== item.id && nm(x.name) === nm(item.name) && nm(x.brand) === nm(item.brand));
  }
  /** 某地區（或旅行）留下的提醒：想再買、想再吃、驚艷特色、下次記得 */
  function memoriesFor(cfg, db, nodeId) {
    const placeIn = (pid) => { const p = db.places[pid]; return p && !p.deleted && (!nodeId || evalGeoNode(cfg, p, nodeId) === MATCH); };
    const items = Object.values(db.items || {}).filter((it) => (it.placeIds || []).some(placeIn) || (!nodeId && !(it.placeIds || []).length));
    const pick = (f) => items.filter(f);
    return {
      buy: pick((it) => it.wantAgain && it.kind === 'product'),
      eat: pick((it) => it.wantAgain && ['food', 'drink', 'dessert'].includes(it.kind)),
      wow: pick((it) => it.kind === 'feature' || it.wow),
      remind: pick((it) => it.kind === 'reminder' || it.remind),
      missed: pick((it) => it.kind === 'missed' || it.status === 'notBought'),
      never: pick((it) => it.status === 'neverAgain'),
      priced: items.filter((it) => Object.values(db.prices || {}).some((r) => r.itemId === it.id)),
      all: items,
    };
  }

  function searchItems(cfg, db, text) {
    const toks = (text || '').toLowerCase().split(/[\s＋+]+/).filter(Boolean);
    if (!toks.length) return [];
    return Object.values(db.items || {}).filter((it) => {
      const places = (it.placeIds || []).map((id) => db.places[id]).filter(Boolean);
      const hay = [it.name, it.brand, it.variant, it.category, it.note, it.reasonNote, it.limitedType, it.limitedNote, (cfg.itemKinds.find((k) => k.id === it.kind) || {}).label,
        ...places.map((p) => p.name), ...places.flatMap((p) => placeGeoNames(cfg, p))].filter(Boolean).join(' ').toLowerCase();
      return toks.every((t) => hay.includes(t));
    });
  }
  /** 搜尋旅行：名稱、國家、地區、同行者、備註 */
  /* ───────────── 旅行生命週期 ─────────────
   * 規劃中 planning／已排定 scheduled／進行中 ongoing／已完成 completed／已取消 cancelled／已封存 archived
   * 已取消、已封存是使用者設定的狀態，其他依日期推算。取消、封存都不是刪除：旅行內容一律保留。 */
  const TRIP_STATUS = { planning: '規劃中', scheduled: '已排定', ongoing: '進行中', completed: '已完成', cancelled: '已取消', archived: '已封存' };
  function tripStatus(t, today) {
    if (!t) return null;
    if (t.status === 'cancelled' || t.status === 'archived') return t.status;
    if (!t.startDate) return 'planning';
    const d = today || new Date().toISOString().slice(0, 10);
    if (d < t.startDate) return t.status === 'planning' ? 'planning' : 'scheduled';
    if (d <= (t.endDate || t.startDate)) return 'ongoing';
    return 'completed';
  }
  // 重新規劃時複製的「規劃內容」（系統固定）：目的地路線、地點清單、旅行筆記。
  // 不複製：造訪紀錄、價格紀錄、照片、記憶（都以 tripId 屬於原旅行）、同行者、日期（由使用者重新填）。
  const TRIP_PLAN_FIELDS = ['countryId', 'regionId', 'destinations', 'placeIds', 'notes'];

  function searchTrips(cfg, db, text) {
    const toks = (text || '').toLowerCase().split(/[\s＋+]+/).filter(Boolean); if (!toks.length) return [];
    return Object.values(db.trips).filter((t) => {
      const places = Object.values(db.visits).filter((v) => v.tripId === t.id).map((v) => db.places[v.placeId]).filter(Boolean);
      const c = (cfg.countries || []).find((x) => x.id === t.countryId);
      const hay = [t.name, t.notes, TRIP_STATUS[tripStatus(t)], c && c.name, c && c.nameEn, t.regionId && cfg.nodes[t.regionId] && cfg.nodes[t.regionId].name,
        ...(t.participants || []).map((id) => ((cfg.companions || []).find((x) => x.id === id) || {}).label),
        ...places.flatMap((p) => [p.name, ...placeGeoNames(cfg, p)])].filter(Boolean).join(' ').toLowerCase();
      return toks.every((x) => hay.includes(x));
    }).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  }



  /* ───────────── 國家旅行足跡：旅行次數（決定地圖顏色）與地點數分開計算 ─────────────
   * 旅行次數 = 有造訪這個國家的 Trip 數；沒有歸入 Trip 的造訪，日期相隔 3 天以內視為同一次旅行。
   * 一次旅行去 8 個地方仍然只算 1 次。想去但沒去過的地點不算旅行。
   */
  const TRAVEL_LEVELS = [
    { id: 0, min: 0, max: 0, label: '未去過' }, { id: 1, min: 1, max: 1, label: '1 次' }, { id: 2, min: 2, max: 3, label: '2–3 次' },
    { id: 3, min: 4, max: 6, label: '4–6 次' }, { id: 4, min: 7, max: 9, label: '7–9 次' }, { id: 5, min: 10, max: Infinity, label: '10 次以上' },
  ];
  const travelLevel = (n) => (TRAVEL_LEVELS.find((l) => n >= l.min && n <= l.max) || TRAVEL_LEVELS[0]).id;
  function countryTravel(cfg, db, today) {
    today = today || ymd(new Date());
    const past = (t) => !(t.startDate && t.startDate > today); // 還沒出發的旅行不算「去過」
    const out = {};
    const get = (cid) => (out[cid] = out[cid] || { countryId: cid, trips: 0, places: 0, visitedPlaces: 0, cityIds: [], firstDate: null, lastDate: null, level: 0 });
    for (const p of Object.values(db.places)) if (!p.deleted && !p.archived && p.countryId) get(p.countryId).places++;
    const byC = {};
    for (const v of Object.values(db.visits)) {
      const p = db.places[v.placeId]; if (!p || p.deleted || !p.countryId) continue;
      (byC[p.countryId] = byC[p.countryId] || []).push({ v, p });
    }
    // 每趟旅行算進它經過的每一個國家（跨國旅行也只算該國一次）
    const tripsByC = {};
    for (const t of Object.values(db.trips)) if (past(t)) for (const cid of tripCountries(cfg, db, t)) (tripsByC[cid] = tripsByC[cid] || new Set()).add(t.id);
    for (const cid of new Set(Object.keys(byC).concat(Object.keys(tripsByC)))) {
      const c = get(cid);
      const arr = byC[cid] || [];
      const tripIds = tripsByC[cid] || new Set();
      const loose = [...new Set(arr.filter((x) => !x.v.tripId || !db.trips[x.v.tripId]).map((x) => x.v.visitDate || ''))].sort();
      let clusters = 0, prev = null;
      for (const d of loose) {
        if (!d) { if (!clusters) clusters = 1; continue; }
        if (!prev || (new Date(d) - new Date(prev)) / 864e5 > 3) clusters++;
        prev = d;
      }
      c.trips = tripIds.size + clusters;
      c.visitedPlaces = new Set(arr.map((x) => x.p.id)).size;
      const destIds = [...tripIds].flatMap((t) => tripDestinations(cfg, db, db.trips[t])).filter((id) => nodeCountry(cfg, id) === cid && cfg.nodes[id].level !== 'country');
      c.cityIds = [...new Set(arr.map((x) => x.p.cityId || x.p.regionId).filter(Boolean).concat(destIds))];
      const dates = arr.map((x) => x.v.visitDate).filter(Boolean).concat([...tripIds].flatMap((t) => [db.trips[t].startDate, db.trips[t].endDate]).filter(Boolean)).sort();
      c.firstDate = dates[0] || null; c.lastDate = dates[dates.length - 1] || null;
    }
    for (const cc of cfg.countries || []) {
      const extra = Math.max(0, parseInt(cc.extraTrips, 10) || 0);
      if (!extra && !cc.firstVisitDate) continue;
      const c = get(cc.id);
      c.recordedTrips = c.trips; c.extraTrips = extra; c.trips += extra;
      if (cc.firstVisitDate && (!c.firstDate || cc.firstVisitDate < c.firstDate)) c.firstDate = cc.firstVisitDate;
      if (cc.firstVisitDate && !c.lastDate) c.lastDate = cc.firstVisitDate;
    }
    for (const c of Object.values(out)) { if (c.recordedTrips === undefined) { c.recordedTrips = c.trips; c.extraTrips = 0; } c.level = travelLevel(c.trips); }
    return out;
  }

  /* ───────────── 資料存取層 ─────────────
   * backend 介面：{ put(kind,id,obj), del(kind,id) }，kind ∈ place/visit/trip/geo/config
   * db = { places, visits, trips, geo, config }
   */
  function createRepo(backend, initial) {
    const db = initial || { places: {}, visits: {}, trips: {}, geo: {}, items: {}, prices: {}, businesses: {}, config: null };
    if (!db.businesses) db.businesses = {};
    if (!db.avatars) db.avatars = {}; // 自訂頭像（type=custom，只在自己的私人資料庫）
    db.items = db.items || {}; db.prices = db.prices || {};
    const listeners = new Set();
    const emit = () => listeners.forEach((fn) => fn(db));
    let geoRev = 0, cfgMemo = null;
    const touch = (kind) => { if (kind === 'geo' || kind === 'config') geoRev++; };
    const coll = { place: 'places', visit: 'visits', trip: 'trips', geo: 'geo', item: 'items', price: 'prices', business: 'businesses', avatar: 'avatars' };
    const repo = {
      db,
      onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      /* 效能：國家／城市／區域結構只在 geo 或 config 改變時重建；地點、造訪、旅行的修改不再觸發整份重算 */
      config() { if (!cfgMemo || cfgMemo.rev !== geoRev) cfgMemo = { rev: geoRev, cfg: buildConfig(db.config, Object.values(db.geo)) }; return cfgMemo.cfg; },
      invalidateConfig() { geoRev++; },
      /** 從雲端／本機載入時直接替換（不寫回） */
      applyRemote(kind, id, obj) {
        db._rev = (db._rev || 0) + 1; touch(kind);
        if (kind === 'config') db.config = obj; else if (obj) db[coll[kind]][id] = obj; else delete db[coll[kind]][id];
      },
      emit,
      async save(kind, obj) {
        obj = Object.assign({}, obj, { updatedAt: nowISO() }); db._rev = (db._rev || 0) + 1; touch(kind);
        const prev = kind === 'config' ? db.config : db[coll[kind]][obj.id];
        if (kind === 'config') db.config = obj; else db[coll[kind]][obj.id] = obj;
        emit();
        try { await backend.put(kind, obj.id || 'config', obj); }
        catch (e) {
          // 寫入失敗：畫面不能顯示「好像存好了」的資料 → 還原記憶體中的舊版本，再把錯誤丟給畫面（⚠️ 儲存失敗）
          if (kind === 'config') db.config = prev; else if (prev === undefined) delete db[coll[kind]][obj.id]; else db[coll[kind]][obj.id] = prev;
          db._rev = (db._rev || 0) + 1; touch(kind); emit(); throw e;
        }
        return obj;
      },
      async remove(kind, id) {
        const prev = db[coll[kind]][id]; delete db[coll[kind]][id]; db._rev = (db._rev || 0) + 1; touch(kind); emit();
        try { await backend.del(kind, id); } catch (e) { if (prev !== undefined) db[coll[kind]][id] = prev; db._rev = (db._rev || 0) + 1; touch(kind); emit(); throw e; }
      },

      /** 新增地點：只要有名稱就能建立，其他全部可以之後補 */
      async createPlace(input) {
        input = normalizeCategory(Object.fromEntries(Object.entries(input || {}).filter(([, v]) => v !== undefined)));
        const t = nowISO();
        const p = Object.assign({ id: uid('p'), name: '', countryId: null, regionId: null, cityId: null, adminId: null, tourismId: null,
          address: '', latitude: null, longitude: null, phone: '', website: '', googleMapsUrl: '', category: null, subcategory: null,
          tags: [], openingHours: null, specialOpeningHours: [], openingHoursLastVerified: null, addressLastVerified: null,
          photos: [], favorite: false, wishlist: false, revisitWish: false, status: 'unknown', previousNames: [], locationHistory: [], source: 'mine', createdAt: t }, input);
        if (!p.name || !p.name.trim()) throw new Error('需要名稱');
        p.name = p.name.trim();
        if (p.openingHours && !p.openingHoursLastVerified) p.openingHoursLastVerified = t.slice(0, 10);
        if ((p.address || hasCoords(p)) && !p.addressLastVerified) p.addressLastVerified = t.slice(0, 10);
        p.addressStatus = addressStatus(p); p.openingHoursStatus = hasOpeningHours(p) ? 'confirmed' : 'unknown';
        return repo.save('place', p);
      },
      /** 補資料：只改有傳進來的欄位，搜尋結果即時重新計算 */
      async updatePlace(id, patch) {
        const p = normalizeCategory(Object.assign({}, db.places[id], patch));
        const today = nowISO().slice(0, 10);
        if ('openingHours' in patch || 'specialOpeningHours' in patch) p.openingHoursLastVerified = today;
        if ('address' in patch || 'latitude' in patch || 'longitude' in patch) p.addressLastVerified = today;
        p.addressStatus = addressStatus(p); p.openingHoursStatus = hasOpeningHours(p) ? 'confirmed' : 'unknown';
        return repo.save('place', p);
      },
      async setPlaceGeo(id, nodeId) {
        const cfg = repo.config();
        return repo.updatePlace(id, geoFieldsFromNode(cfg, nodeId));
      },
      /** 同一個地點再去一次：新增 VisitRecord，不會新增 Place */
      async addVisit(placeId, input) {
        if (!db.places[placeId]) throw new Error('找不到地點');
        const v = Object.assign({ id: uid('v'), placeId, tripId: null, visitDate: nowISO().slice(0, 10), rating: null, revisit: null,
          feelingTags: [], negTags: [], personalNote: '', photos: [], createdAt: nowISO(), createdFrom: 'manual' }, input, { placeId });
        // 使用者沒有指定旅程、也沒有明確選「不屬於任何旅程」→ 依日期＋地點自動歸入（唯一符合才自動）
        if (!v.tripId && v.tripChoice !== 'none') { const a = autoTripFor(repo.config(), db, db.places[placeId], v.visitDate); if (a.tripId) { v.tripId = a.tripId; v.tripAuto = true; } }
        await repo.save('visit', v);
        if (v.tripId && db.trips[v.tripId]) {
          const tr = db.trips[v.tripId];
          if (!(tr.placeIds || []).includes(placeId)) await repo.save('trip', Object.assign({}, tr, { placeIds: (tr.placeIds || []).concat(placeId) }));
        }
        return v;
      },
      /** 資料遷移：已經存在、但還沒歸到旅程的造訪 → 依日期＋地點自動歸入（只處理唯一符合；不覆蓋使用者的選擇） */
      async linkVisitsToTrips() {
        const cfg = repo.config(); let n = 0;
        for (const v of Object.values(db.visits)) {
          if (v.tripId || v.tripChoice === 'none') continue;
          const p = db.places[v.placeId]; if (!p || p.deleted) continue;
          const a = autoTripFor(cfg, db, p, v.visitDate); if (!a.tripId) continue;
          await repo.save('visit', Object.assign({}, v, { tripId: a.tripId, tripAuto: true }));
          const tr = db.trips[a.tripId]; if (!(tr.placeIds || []).includes(p.id)) await repo.save('trip', Object.assign({}, tr, { placeIds: (tr.placeIds || []).concat(p.id) }));
          n++;
        }
        return n;
      },
      async updateVisit(id, patch) { return repo.save('visit', Object.assign({}, db.visits[id], patch)); },
      /** 旅行狀態：只改 status，不動任何旅行內容。null＝恢復成依日期推算 */
      async setTripStatus(id, status) {
        const t = db.trips[id]; if (!t) throw new Error('找不到旅行');
        if (![null, 'planning', 'cancelled', 'archived'].includes(status)) throw new Error('旅行狀態不正確');
        const rec = Object.assign({}, t, { status, statusChangedAt: nowISO() });
        if (status === null) delete rec.status;
        return repo.save('trip', rec);
      },
      /** 以此行程重新規劃：建立一趟新的旅行（新 ID、狀態規劃中、記錄來源），只複製規劃內容；新舊之後互不影響 */
      async cloneTrip(sourceId, input) {
        const src = db.trips[sourceId]; if (!src) throw new Error('找不到旅行');
        const name = String((input && input.name) || '').trim(); if (!name) throw new Error('需要旅行名稱');
        const plan = JSON.parse(JSON.stringify(Object.fromEntries(TRIP_PLAN_FIELDS.map((k) => [k, src[k]]))));  // 深拷貝：不共用陣列
        return repo.createTrip(Object.assign(plan, { name, startDate: (input && input.startDate) || '', endDate: (input && input.endDate) || '',
          participants: [], status: 'planning', sourceTripId: sourceId }));
      },
      async createTrip(input) {
        const tr = Object.assign({ id: uid('t'), name: '', countryId: null, regionId: null, startDate: '', endDate: '', destinations: [], placeIds: [], participants: [], notes: '', createdAt: nowISO() }, input);
        await repo.ensureCountries(tripCountries(repo.config(), db, tr));
        return repo.save('trip', tr);
      },
      /** 選了還不在「我的國家」的目的地（例如巴黎）→ 自動加入法國；國旗、ISO、中心點都來自內建資料 */
      async ensureCountries(ids) {
        const cfg = repo.config();
        for (const id of ids || []) if (META_BY_ID[id] && !cfg.countries.some((c) => c.id === id)) await repo.upsertConfigItem('countries', { id, removed: false, addedAt: nowISO() });
      },
      /** 自訂目的地：名稱、國家、區域、類型、地圖位置 → 成為正式目的地，下次可以直接搜尋使用 */
      async createDestination(input) {
        const name = (input.name || '').trim(); if (!name) throw new Error('需要名稱');
        await repo.ensureCountries([input.countryId]);
        const cfg = repo.config();
        const parent = input.parent && cfg.nodes[input.parent] ? input.parent : input.countryId;
        const pn = cfg.nodes[parent];
        const level = pn && pn.level === 'country' ? 'city' : pn && pn.level === 'region' ? 'city' : 'admin';
        const n = { id: uid('g'), level, name, parent, lat: input.lat != null ? +input.lat : (pn ? pn.lat : null), lng: input.lng != null ? +input.lng : (pn ? pn.lng : null),
          type: input.type || 'custom', area: input.area || null, custom: true, approx: input.lat == null, createdAt: nowISO() };
        return repo.save('geo', n);
      },
      /** 內建資料（行政區、商圈）不能改：使用者的收藏、備註另存在同 id 的覆蓋紀錄（overlay），基礎資料不動 */
      async setGeoMeta(id, patch) {
        const cur = db.geo[id];
        const base = D.geo.some((g) => g.id === id);
        const keep = base ? Object.fromEntries(Object.entries(cur || {}).filter(([k]) => ['id', 'overlay', 'favorite', 'note', 'updatedAt'].includes(k))) : (cur || { id });
        const rec = Object.assign({}, keep, { id }, base ? { overlay: true } : {}, Object.fromEntries(Object.entries(patch || {}).filter(([k]) => ['favorite', 'note'].includes(k))), { updatedAt: nowISO() });
        return repo.save('geo', rec);
      },
      /** 精選地點 → 我的地點（同一個景點只會有一筆，以 curatedId 連結） */
      async placeFromPoi(poiId) {
        const cfg = repo.config(); const p = cfg.pois[poiId]; if (!p) throw new Error('找不到地點');
        const have = Object.values(db.places).find((x) => x.curatedId === poiId && !x.deleted);
        if (have) return have;
        const g = geoFieldsFromNode(cfg, p.parent);
        return repo.createPlace(Object.assign(g, { name: p.name, category: p.category, subcategory: p.sub || null, aliases: (p.aliases || []).slice(), address: p.address || '', latitude: p.lat, longitude: p.lng,
          locationPrecision: p.precision === 'representative' ? 'approximate' : 'exact', curatedId: poiId, source: p.source, sourceDate: p.sourceDate, website: p.website || '', openingHours: null }));
      },
      /** 精選地點的使用者設定（停用、備註）另存，不改內建資料 */
      async setPoiMeta(poiId, patch) {
        const cur = db.geo[poiId] || { id: poiId, poiOverlay: true };
        return repo.save('geo', Object.assign({}, cur, Object.fromEntries(Object.entries(patch).filter(([k]) => ['hidden', 'note'].includes(k))), { id: poiId, poiOverlay: true, updatedAt: nowISO() }));
      },
      /** 新增商圈：上層（國家／城市／行政區）自動帶入；同一行政區內同名就直接用已有的那筆，不重複建立 */
      async createBusinessDistrict(parentId, input) {
        const cfg = repo.config();
        const pn = cfg.nodes[parentId]; if (!pn) throw new Error('找不到上層地區');
        const name = String((input && input.name) || '').trim(); if (!name) throw new Error('需要名稱');
        const k = normName(name);
        const dup = (cfg.children[parentId] || []).map((id) => cfg.nodes[id]).find((n) => n && [n.name, n.label, ...(n.aliases || [])].filter(Boolean).some((x) => normName(x) === k));
        if (dup) return Object.assign({ existed: true }, dup);
        const a = ancestors(cfg, parentId);
        await repo.ensureCountries([a.length ? a[0].id : null].filter(Boolean));
        const lat = input.lat != null ? +input.lat : pn.lat, lng = input.lng != null ? +input.lng : pn.lng;
        return repo.save('geo', { id: uid('g'), level: 'tourism', type: 'business_district', name, parent: parentId, categories: (input.categories || []).slice(), aliases: (input.aliases || []).slice(),
          lat: lat == null ? null : lat, lng: lng == null ? null : lng, approx: input.lat == null, isPreset: false, custom: true, source: 'user', createdAt: nowISO() });
      },
      async createGeoNode(input) {
        const n = Object.assign({ id: uid('g'), level: 'tourism', name: '', parent: null, lat: null, lng: null, createdAt: nowISO() }, input);
        if (!n.name.trim()) throw new Error('需要名稱');
        return repo.save('geo', n);
      },
      /** 一次性：把舊分類的地點轉成新分類（回傳轉換筆數） */
      async migrateCategories() {
        let n = 0;
        for (const p of Object.values(db.places)) if (D.legacyCategories[p.category]) { await repo.save('place', normalizeCategory(p)); n++; }
        return n;
      },
      /* 刪除先進回收區，可以還原 */
      async trashPlace(id) { return repo.updatePlace(id, { deleted: true, deletedAt: nowISO() }); },
      async restoreFromTrash(id) { return repo.updatePlace(id, { deleted: false, deletedAt: null }); },
      /* 標籤管理（系統標籤只能停用／改名，不刪除；使用中的標籤只能停用，歷史資料保留） */
      async saveConfigPatch(patch) { return repo.save('config', Object.assign({}, db.config || {}, patch, { id: 'config' })); },
      async upsertConfigItem(listKey, item) {
        const list = ((db.config || {})[listKey] || []).filter((x) => x.id !== item.id);
        const prev = ((db.config || {})[listKey] || []).find((x) => x.id === item.id) || {};
        list.push(Object.assign({}, prev, item));
        return repo.saveConfigPatch({ [listKey]: list });
      },
      /* 同行者（Person）：新增不會自動加入任何旅行 */
      async addPerson(input) {
        const label = (input.label || '').trim(); if (!label) throw new Error('需要名字');
        const p = Object.assign({ id: uid('per'), label, nickname: '', relation: '', role: '', notes: '', photo: null, createdAt: nowISO() }, input, { label });
        if (!input.id) p.id = uid('per'); // 2026-11-14 修正：呼叫端傳 id: undefined 時不能蓋掉新 id（否則同行者打不開、也刪不掉）
        await repo.upsertConfigItem('companions', p); return p;
      },
      personInUse(id) { return Object.values(db.trips).some((t) => (t.participants || []).includes(id)) || Object.values(db.visits).some((v) => (v.companions || []).includes(id)); },
      async deletePerson(id) {
        if (repo.personInUse(id)) return repo.upsertConfigItem('companions', { id, hidden: true }); // 有紀錄 → 停用，歷史保留
        const isDefault = D.companions.some((c) => c.id === id);
        if (isDefault) return repo.upsertConfigItem('companions', { id, hidden: true, removed: true });
        return repo.saveConfigPatch({ companions: ((db.config || {}).companions || []).filter((x) => x.id !== id) });
      },
      async addTag(label, opts) {
        label = (label || '').trim(); if (!label) throw new Error('需要標籤名稱');
        const cfg = repo.config();
        const exist = cfg.tags.find((t) => t.label === label);
        if (exist) { if (exist.disabled) await repo.upsertConfigItem('tags', { id: exist.id, disabled: false }); return exist; }
        const t = Object.assign({ id: uid('u:'), label, icon: '🏷️', groups: [], custom: true }, opts || {});
        await repo.upsertConfigItem('tags', t); return t;
      },
      tagInUse(id) { return Object.values(db.visits).some((v) => (v.feelingTags || []).includes(id) || (v.negTags || []).includes(id)) || Object.values(db.places).some((p) => (p.tags || []).includes(id)); },
      async deleteTag(id) {
        const t = repo.config().tag[id];
        if (!t) return;
        if (t.system || repo.tagInUse(id)) return repo.upsertConfigItem('tags', { id, disabled: true }); // 停用，不破壞歷史
        const list = ((db.config || {}).tags || []).filter((x) => x.id !== id);
        return repo.saveConfigPatch({ tags: list });
      },
      async mergeTags(fromId, toId) {
        const rep = (arr) => [...new Set((arr || []).map((x) => (x === fromId ? toId : x)))];
        for (const v of Object.values(db.visits)) if ((v.feelingTags || []).includes(fromId) || (v.negTags || []).includes(fromId))
          await repo.save('visit', Object.assign({}, v, { feelingTags: rep(v.feelingTags), negTags: rep(v.negTags) }));
        for (const p of Object.values(db.places)) if ((p.tags || []).includes(fromId)) await repo.save('place', Object.assign({}, p, { tags: rep(p.tags) }));
        await repo.upsertConfigItem('tags', { id: fromId, disabled: true, mergedInto: toId });
      },
      /* 匯入：mode 'skip' 略過可能重複／'all' 全部建立；同 id 的會更新 */
      async importData(data, analysis, opt) {
        opt = opt || {};
        const res = { places: 0, updated: 0, visits: 0, trips: 0, geo: 0, skipped: 0 };
        for (const g of data.geo || []) { if (g && g.id && g.name) { await repo.save('geo', g); res.geo++; } }
        if (data.config && opt.config) await repo.save('config', Object.assign({}, data.config, { id: 'config' }));
        const skip = new Set(opt.includeDuplicates ? [] : analysis.duplicates.map((d) => d.place));
        for (const p of data.places || []) {
          if (!p || !p.name || skip.has(p)) { if (skip.has(p)) res.skipped++; continue; }
          const clean = Object.assign({}, p);
          if (clean.latitude != null && (isNaN(+clean.latitude) || Math.abs(+clean.latitude) > 90)) { clean.latitude = null; clean.longitude = null; }
          if (clean.id && db.places[clean.id]) { await repo.save('place', Object.assign({}, db.places[clean.id], clean)); res.updated++; }
          else { await repo.createPlace(clean); res.places++; }
        }
        for (const t of data.trips || []) if (t && t.id) { await repo.save('trip', t); res.trips++; }
        for (const v of data.visits || []) if (v && v.id && v.placeId && db.places[v.placeId]) { await repo.save('visit', v); res.visits++; }
        for (const it of data.items || []) if (it && it.id && it.name) { await repo.save('item', it); res.items = (res.items || 0) + 1; }
        for (const r of data.prices || []) if (r && r.id && r.itemId) { await repo.save('price', r); res.prices = (res.prices || 0) + 1; }
        return res;
      },
      /* 還原備份：讓資料回到備份當時的狀態（呼叫前請先建立目前狀態的備份） */
      async restoreSnapshot(snap) {
        const keep = { place: new Set((snap.places || []).map((x) => x.id)), visit: new Set((snap.visits || []).map((x) => x.id)), trip: new Set((snap.trips || []).map((x) => x.id)), geo: new Set((snap.geo || []).map((x) => x.id)), item: new Set((snap.items || []).map((x) => x.id)), price: new Set((snap.prices || []).map((x) => x.id)), business: new Set((snap.businesses || []).map((x) => x.id)), avatar: new Set((snap.avatars || []).map((x) => x.id)) };
        for (const [kind, key] of [['place', 'places'], ['visit', 'visits'], ['trip', 'trips'], ['geo', 'geo'], ['item', 'items'], ['price', 'prices'], ['business', 'businesses'], ['avatar', 'avatars']])
          for (const id of Object.keys(db[key] || {})) if (!keep[kind].has(id) && !(kind === 'avatar' && !snap.avatars)) await repo.remove(kind, id); // 舊備份沒有頭像欄位 → 不刪現有的自訂頭像
        if (snap.config) await repo.save('config', Object.assign({}, snap.config, { id: 'config' }));
        for (const g of snap.geo || []) await repo.save('geo', g);
        for (const p of snap.places || []) await repo.save('place', p);
        for (const t of snap.trips || []) await repo.save('trip', t);
        for (const v of snap.visits || []) await repo.save('visit', v);
        for (const it of snap.items || []) await repo.save('item', it);
        for (const r of snap.prices || []) await repo.save('price', r);
        for (const b of snap.businesses || []) await repo.save('business', b);
        for (const a of snap.avatars || []) await repo.save('avatar', a);
      },

      /* 封存（不是永久刪除），可以復原 */
      async archivePlace(id) { return repo.updatePlace(id, { archived: true, archivedAt: nowISO() }); },
      async restorePlace(id) { return repo.updatePlace(id, { archived: false, archivedAt: null }); },
      /* 改名：保留舊名稱，搜尋兩個都找得到 */
      async renamePlace(id, newName) {
        const p = db.places[id]; newName = (newName || '').trim();
        if (!newName || newName === p.name) return p;
        const prev = (p.previousNames || []).filter((n) => n !== newName);
        if (!prev.includes(p.name)) prev.push(p.name);
        return repo.updatePlace(id, { name: newName, previousNames: prev, nameChangedAt: nowISO().slice(0, 10) });
      },
      /* 搬遷：舊地址進入 locationHistory */
      async relocatePlace(id, loc) {
        const p = db.places[id];
        const hist = (p.locationHistory || []).slice();
        if (p.address || hasCoords(p)) hist.push({ address: p.address || '', latitude: p.latitude, longitude: p.longitude, until: nowISO().slice(0, 10),
          adminId: p.adminId, tourismId: p.tourismId });
        return repo.updatePlace(id, Object.assign({ address: loc.address || '', latitude: loc.latitude ?? null, longitude: loc.longitude ?? null, locationHistory: hist, status: 'active' }, loc.geo || {}));
      },
      async setStatus(id, status) { return repo.updatePlace(id, { status, statusUpdatedAt: nowISO().slice(0, 10) }); },
      /* 合併：把 dropId 的所有造訪、照片、標籤、收藏、旅行都移到 keepId，不遺失歷史 */
      async mergePlaces(keepId, dropId) {
        const k = db.places[keepId], d = db.places[dropId];
        if (!k || !d || keepId === dropId) throw new Error('無法合併');
        const fill = {};
        for (const f of ['address', 'latitude', 'longitude', 'phone', 'website', 'googleMapsUrl', 'category', 'subcategory', 'countryId', 'regionId', 'cityId', 'adminId', 'tourismId'])
          if ((k[f] === null || k[f] === '' || k[f] === undefined) && d[f] !== null && d[f] !== '' && d[f] !== undefined) fill[f] = d[f];
        if (!k.openingHours && d.openingHours) { fill.openingHours = d.openingHours; fill.openingHoursLastVerified = d.openingHoursLastVerified; }
        const names = new Set([...(k.previousNames || []), ...(d.previousNames || [])]);
        if (d.name !== k.name) names.add(d.name);
        Object.assign(fill, {
          previousNames: [...names], tags: [...new Set([...(k.tags || []), ...(d.tags || [])])],
          photos: [...(k.photos || []), ...(d.photos || [])], favorite: !!(k.favorite || d.favorite), wishlist: !!(k.wishlist || d.wishlist),
          revisitWish: !!(k.revisitWish || d.revisitWish), specialOpeningHours: [...(k.specialOpeningHours || []), ...(d.specialOpeningHours || [])],
          locationHistory: [...(k.locationHistory || []), ...(d.locationHistory || [])], mergedFrom: [...(k.mergedFrom || []), dropId],
        });
        await repo.updatePlace(keepId, fill);
        for (const v of Object.values(db.visits)) if (v.placeId === dropId) await repo.save('visit', Object.assign({}, v, { placeId: keepId }));
        for (const t of Object.values(db.trips)) if ((t.placeIds || []).includes(dropId))
          await repo.save('trip', Object.assign({}, t, { placeIds: [...new Set(t.placeIds.map((x) => (x === dropId ? keepId : x)))] }));
        for (const r of Object.values(db.prices)) if (r.placeId === dropId) await repo.save('price', Object.assign({}, r, { placeId: keepId }));
        for (const it of Object.values(db.items)) if ((it.placeIds || []).includes(dropId)) await repo.save('item', Object.assign({}, it, { placeIds: [...new Set(it.placeIds.map((x) => (x === dropId ? keepId : x)))] }));
        await repo.save('place', Object.assign({}, db.places[dropId], { archived: true, mergedInto: keepId, archivedAt: nowISO() }));
        return db.places[keepId];
      },
      async permanentlyDelete(id) {
        for (const v of Object.values(db.visits)) if (v.placeId === id) await repo.remove('visit', v.id);
        for (const t of Object.values(db.trips)) if ((t.placeIds || []).includes(id)) await repo.save('trip', Object.assign({}, t, { placeIds: t.placeIds.filter((x) => x !== id) }));
        await repo.remove('place', id);
      },
      /** 重複偵測：名稱相似＋城市相同＋地址相近 */
      findDuplicates(input) {
        const cfg = repo.config();
        const out = [];
        for (const p of Object.values(db.places)) {
          if (p.deleted || p.id === input.id) continue;
          const s = similarity(input.name, p.name, p.previousNames);
          if (s < 0.5) continue;
          const sameCity = !!(input.cityId || input.regionId) && (input.cityId || input.regionId) === (p.cityId || p.regionId);
          const cityConflict = !!(input.cityId || input.regionId) && !!(p.cityId || p.regionId) && !sameCity;
          if (cityConflict) continue; // 不同城市的同名店多半是分店，不算重複
          let near = false;
          if (hasCoords(input) && hasCoords(p)) near = distanceKm(input, p) < 0.3;
          else if (input.address && p.address) near = similarity(input.address, p.address) > 0.6;
          const score = s + (sameCity ? 0.3 : 0) + (near ? 0.4 : 0);
          out.push({ place: p, score, reasons: [s >= 0.95 ? '名稱相同' : '名稱相似', sameCity && '城市相同', near && '位置相近'].filter(Boolean) });
        }
        return out.sort((a, b) => b.score - a.score).slice(0, 5);
      },
      /* 我的發現與價格紀錄：價格永遠新增一筆，不覆蓋歷史 */
      async createItem(input) {
        input = Object.fromEntries(Object.entries(input || {}).filter(([, v]) => v !== undefined));
        const it = Object.assign({ id: uid('i'), kind: 'product', brand: '', name: '', variant: '', size: null, unit: '', limitedType: '無', limitedNote: '', rating: null,
          reasons: [], reasonNote: '', note: '', wantAgain: false, remind: false, wow: false, status: null, statusReasons: [], worthBack: null, worthBackReasons: [],
          favorite: false, placeIds: [], photos: [], category: '', firstDiscoveredDate: nowISO().slice(0, 10), createdAt: nowISO() }, input);
        if (!it.name || !String(it.name).trim()) throw new Error('需要名稱');
        it.name = String(it.name).trim();
        return repo.save('item', it);
      },
      async updateItem(id, patch) { return repo.save('item', Object.assign({}, db.items[id], patch)); },
      async linkItemPlace(itemId, placeId) { const it = db.items[itemId]; if (placeId && !(it.placeIds || []).includes(placeId)) await repo.updateItem(itemId, { placeIds: (it.placeIds || []).concat(placeId) }); },
      async addPrice(itemId, input) {
        if (!db.items[itemId]) throw new Error('找不到商品');
        const cfg = repo.config();
        // 沒指定幣別 → 預設幣別（預設 TWD），不再預設日圓
        const r = Object.assign({ id: uid('r'), itemId, placeId: null, tripId: null, date: nowISO().slice(0, 10), currency: cfg.defaultCurrency || 'TWD', originalPrice: null, discounts: [],
          finalPrice: null, quantity: 1, priceNote: '', photos: [], createdAt: nowISO() }, input, { itemId });
        // 固定這筆紀錄當時的匯率（線上／手動／預設參考匯率）；之後匯率變動，這筆歷史紀錄不重算
        if (!r.fxAtRecord && root.TM && root.TM.fxSnapshot) r.fxAtRecord = root.TM.fxSnapshot(r.currency, cfg, nowISO().slice(0, 10));
        await repo.save('price', r);
        if (r.placeId) await repo.linkItemPlace(itemId, r.placeId);
        return db.prices[r.id];
      },
      async updatePrice(id, patch) {
        const before = db.prices[id] || {}; const r = Object.assign({}, before, patch);
        // 只有幣別改了才重新取匯率；只改金額、日期、備註 → 保留當初的匯率
        if (r.currency !== before.currency) r.fxAtRecord = root.TM && root.TM.fxSnapshot ? root.TM.fxSnapshot(r.currency, repo.config(), nowISO().slice(0, 10)) : null;
        await repo.save('price', r); if (r.placeId) await repo.linkItemPlace(r.itemId, r.placeId); return r; },
      async deleteItem(id) { for (const r of Object.values(db.prices)) if (r.itemId === id) await repo.remove('price', r.id); await repo.remove('item', id); },
      findSimilarPlaces(name) {
        const n = (name || '').trim().toLowerCase(); if (n.length < 2) return [];
        return Object.values(db.places).filter((p) => !p.deleted && (p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase())));
      },
    };
    return repo;
  }
  function memoryBackend() { return { log: [], async put(k, id, o) { this.log.push(['put', k, id]); }, async del(k, id) { this.log.push(['del', k, id]); } }; }

  const api = { MATCH, UNKNOWN, NO, STATE_ORDER, LEVEL_RANK, LEVEL_FIELD, LEVEL_LABEL, WD, uid, ymd, pad, toMin, fmtMin,
    buildConfig, matchTrips, autoTripFor, wantStatus, ancestors, nodeCountry, resolveNode, destName, tripDestinations, tripCountries, destinationTravel, placeNameKey, descendants, geoFieldsFromNode, placeDeepestNode, placeCityNode, placeGeoNames, placeGroupKey,
    visitsOf, summarize, periodsFor, hasOpeningHours, hoursComplete, evalHours, evalHoursOnDay, hoursText, openNowState, dateToWeekday, addDays,
    hasCoords, addressStatus, hoursStatus, completeness, isComplete, parseGoogleMapsUrl,
    emptyFilter, activeFilterCount, evalGeoNode, evaluatePlace, textMatches, runSearch, parseQuery, applyQuick, resolveHoursDay,
    createRepo, memoryBackend, visitIndex, visitsOfTrip, normalizeCategory, wantsAgain, similarity, distanceKm, stats, exportJSON, exportPlacesCSV, exportVisitsCSV, parseCSV, placesFromCSV,
    META, META_BY_ID, META_BY_NUM, levelLabel, searchCountries, TRAVEL_LEVELS, travelLevel, countryTravel, searchItems, searchTrips, TRIP_STATUS, tripStatus, TRIP_PLAN_FIELDS, computePrice, priceState, unitPrice, itemKey, pricesOf, priceStats, compareToLast, variantsOf, memoriesFor, tagUsage, tagsForCategory, analyzeImport, parseImportFile, topN, SOURCE_TYPES, providers, registerProvider, compareExternal, patchFromAdopted, externalSnapshot, OBJECTIVE_FIELDS };
  root.TM = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
