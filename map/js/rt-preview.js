/* 我的旅行地圖 — 主題預覽＝正式頁面的縮小呈現（2026-11-14）
 *
 * 以前的預覽是另外畫的一張海報（rt-tiles.js），和真正進入網站後的頁面不一樣。
 * 現在預覽直接呼叫「正式的」旅行詳細頁 UI.views.trip（同一個頁首、路線、每日紀錄、足跡、同行者、按鈕、導覽列），
 * 只是資料換成一份只存在記憶體的示範旅行（京都・大阪，2026.03.11–03.15，2 個城市、14 個地點、3 次造訪），
 * 並把頁面放在 data-rtx="xx" 的容器裡縮小顯示。示範資料不會寫進使用者的資料庫。
 */
(function (root) {
  const UI = root.UI, S = UI.S, TM = root.TM, RG = root.TMRegional, A = UI.actions, esc = UI.esc;
  const ORDER = RG.RT.ORDER, NAME_ZH = RG.RT.NAME_ZH, LINE = RG.RT.LINE; // 主題清單只有一份（regional.js）

  /* ── 示範旅行（只在記憶體） ── */
  let DEMO = null;
  function demoDb(real) {
    if (DEMO) return Object.assign({}, DEMO, { config: real.config, geo: real.geo, avatars: real.avatars });
    const P = [['錦市場', 'jp-ky-nishiki', 'food'], ['先斗町', 'jp-ky-pontocho', 'food'], ['祇園 辻利', 'jp-ky-gion', 'food'], ['新京極 書店', 'jp-ky-shinkyogoku', 'shop'], ['寺町 文具', 'jp-ky-teramachi', 'shop'],
      ['京都站 伊勢丹', 'jp-ky-station', 'shop'], ['烏丸 咖啡', 'jp-ky-karasuma', 'food'], ['河原町 藥妝', 'jp-ky-kawaramachi', 'shop'], ['梅田 阪急', 'jp-os-umeda', 'shop'], ['茶屋町 咖啡', 'jp-os-chayamachi', 'food'],
      ['中央區 拉麵', 'jp-osaka-chuo', 'food'], ['浪速 串炸', 'jp-osaka-naniwa', 'food'], ['天王寺 公園', 'jp-osaka-tennoji', 'sight'], ['阿倍野 展望台', 'jp-osaka-abeno', 'sight']];
    const places = {}; const ids = [];
    P.forEach(([name, node, category], i) => {
      const id = '__pv' + i; ids.push(id);
      places[id] = Object.assign({ id, name, category, createdAt: '2026-03-01T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z' }, TM.geoFieldsFromNode(S.cfg, node));
    });
    const visits = {}; [[0, '2026-03-11', 'A'], [3, '2026-03-12', 'B'], [8, '2026-03-14', 'A']].forEach(([i, d, r], k) => { visits['__pvv' + k] = { id: '__pvv' + k, placeId: ids[i], visitDate: d, tripId: '__pvtrip', rating: r, companions: [], photos: [] }; });
    const trips = { __pvtrip: { id: '__pvtrip', name: '京都・大阪', startDate: '2026-03-11', endDate: '2026-03-15', countryId: 'JP', destinations: ['jp-kyoto-city', 'jp-osaka-city'].filter((x) => S.cfg.nodes[x]), participants: ['mom', 'mumu'], placeIds: ids } };
    DEMO = { places, visits, trips, items: {}, prices: {}, businesses: {}, _rev: 1 };
    return Object.assign({}, DEMO, { config: real.config, geo: real.geo, avatars: real.avatars });
  }
  /** 用某個主題、示範資料呈現一個正式頁面；結束後一定還原（真的資料、目前主題） */
  UI.rtRenderAs = (id, fn) => {
    const realDb = S.repo.db, realNow = UI.rtxNow;
    try { S.repo.db = demoDb(realDb); UI.rtxNow = () => id; return fn(); } catch (e) { console.warn('preview', id, e); return '<p class="muted">預覽產生失敗</p>'; } finally { S.repo.db = realDb; UI.rtxNow = realNow; }
  };
  const nav = () => '<nav class="nav rtpv-nav"><div class="in">' + [['globe', '地圖'], ['route', '旅行'], ['search', '搜尋'], ['heart', '收藏'], ['user', '我的']].map(([e, l], i) => '<button class="' + (i === 1 ? 'on' : '') + '" tabindex="-1"><span class="e">' + UI.icon(e) + '</span>' + l + '</button>').join('') + '</div></nav>';
  /** 一個主題的「正式頁面」預覽：view＝trip（旅行詳細頁）或 place（地點詳細頁） */
  // 預覽的頁面只依「主題＋頁面種類」與示範資料決定（示範資料固定、不讀使用者資料）→ 算過一次就快取，
  // 主題選擇頁重畫（換色、返回）時不必再把 8 個完整頁面重新產生一次。配色走 inline CSS 變數，不在快取裡。
  const PV_CACHE = new Map();
  UI.rtPreview = (id, o) => {
    o = o || {};
    const r = RG.resolveWith(id, o.st || UI.rt.settings(), o.draft);
    const cfg = S.repo.db.config || {}; const ck = id + '|' + (o.view || 'trip') + '|' + JSON.stringify([cfg.profile, cfg.people, cfg.defaultCurrency]).length; // 個人頭像、同行者改了就重新產生
    let page = PV_CACHE.get(ck);
    // 四種正式頁面：旅行詳細、地點詳細、國家、城市（全部是正式的 view 函式＋示範資料）
    const VIEW = { trip: () => UI.views.trip({ id: '__pvtrip', mode: 'date' }), place: () => UI.views.place({ id: '__pv0' }), country: () => UI.views.node({ nodeId: 'JP' }), city: () => UI.views.node({ nodeId: 'jp-kyoto-city' }) };
    if (page == null) { page = UI.rtRenderAs(id, () => (VIEW[o.view] || VIEW.trip)().html); if (!/預覽產生失敗/.test(page)) PV_CACHE.set(ck, page); }
    // 縮圖：在旅行頁頁首之後插入一張小國家地圖（用該主題自己的地圖語言畫），讓 12 張卡片都看得到地圖處理方式
    if (o.thumb && !/rt-map-c/.test(page)) { const at = page.indexOf('<section class="rtr'); const fig = '<figure class="rt-map tpv-map"><canvas class="rt-map-c" data-country="JP"></canvas></figure>'; page = at > 0 ? page.slice(0, at) + fig + page.slice(at) : page + fig; }
    return '<div class="rtpv' + (o.full ? ' full' : o.thumb ? ' thumb' : '') + '" data-pv="' + id + '"><div class="rtpv-page" data-rtx="' + id + '" ' + RG.dataAttrs(r) + ' style="' + esc(RG.inlineStyle(r)) + '"><div class="view rtpv-view">' + page + '</div>' + nav() + '</div></div>';
  };
  /** 縮小比例＝卡片寬 ÷ 390 */
  UI.rtPreviewFit = () => { document.querySelectorAll('.rtpv:not(.full)').forEach((el) => { el.style.setProperty('--k', (el.clientWidth / 390).toFixed(4)); }); };
  /** 預覽裡的國家地圖（canvas）：用該主題的地圖語言畫示範足跡（京都、大阪） */
  const DEMO_GROUPS = [{ pos: [135.77, 35.01], name: '京都', visited: true, n: 8 }, { pos: [135.5, 34.69], name: '大阪', visited: true, n: 6 }];
  UI.rtPreviewMaps = () => { document.querySelectorAll('.rtpv canvas.rt-map-c').forEach((cv) => { const id = cv.closest('[data-pv]').dataset.pv; try { UI.rtDrawCountryMap(cv, cv.dataset.country, { r: RG.resolveWith(id, UI.rt.settings()), groups: DEMO_GROUPS }); } catch (e) { /* 預覽地圖失敗不影響頁面 */ } }); };

  /* ── 主題選擇：12 個主題比較格（手機 3 欄、平板／桌機 4 欄；同列等高）。點卡片 → 完整預覽；完整預覽裡才「使用這個主題」
   * 縮圖＝正式旅行詳細頁的「上半部」（各主題的頁首、路線、色彩、字體最有辨識度的部分）＋該主題的導覽列，不是另外畫的海報。 ── */
  const st = () => UI.rt.settings();
  const swatches = (id) => { const c = RG.resolveWith(id, st()).colors; return '<i class="tc-sw">' + [c.background, c.primary, c.secondary, c.accent, c.textPrimary].map((x) => '<span style="background:' + esc(x) + '"></span>').join('') + '</i>'; };
  UI.rtThemeGrid = () => '<div class="tc-grid">' + ORDER.map((id, i) => '<div class="tc' + (st().mode === id ? ' on' : '') + '" role="button" tabindex="0" data-a="rtFull" data-x="' + id + '" aria-label="' + esc(NAME_ZH[id]) + '主題完整預覽">' +
    '<div class="tc-pv">' + UI.rtPreview(id, { thumb: true }) + (st().mode === id ? '<em class="tc-on">使用中</em>' : '') + '</div>' +
    '<div class="tc-h"><b><span>' + String(i + 1).padStart(2, '0') + '</span>' + esc(NAME_ZH[id]) + '</b><small>' + esc(RG.THEMES[id].nameEn) + '</small>' + swatches(id) + '</div></div>').join('') + '</div>';
  UI.views.themeFull = ({ id, view }) => {
    view = view || 'trip';
    return { live: true, html: UI.ds.pageHeader({ eyebrow: 'PREVIEW', title: String(ORDER.indexOf(id) + 1).padStart(2, '0') + ' ' + NAME_ZH[id] + '・完整預覽', back: true, sub: esc(RG.THEMES[id].nameEn) + '<br>' + esc(LINE[id]) }) +
      '<div class="tf-tabs">' + [['country', '國家頁'], ['city', '城市頁'], ['trip', '旅行頁'], ['place', '地點頁']].map(([k, l]) => '<button class="chip sm' + (view === k ? ' on' : '') + '" data-a="rtFullView" data-x="' + k + '">' + l + '</button>').join('') + '</div>' +
      '<p class="ds-note">這是正式頁面用示範資料（京都・大阪）縮小呈現，不是另外畫的海報；示範資料不會存進你的旅行。</p>' +
      '<div class="tf-frame">' + UI.rtPreview(id, { view }) + '</div>' +
      '<div class="tf-act">' + (st().mode === id ? '<button class="btn block" disabled>✓ 使用中</button>' : '<button class="btn pri block" data-a="rtMode" data-x="' + id + '">使用「' + esc(NAME_ZH[id]) + '」主題</button>') + '</div>',
      after: () => { UI.rtPreviewFit(); UI.rtPreviewMaps(); } };
  };
  A.rtFull = (id) => UI.go('themeFull', { id, view: 'trip' });
  A.rtFullView = (v) => { UI.top().params.view = v; UI.render(); };
  root.addEventListener && root.addEventListener('resize', () => UI.rtPreviewFit && UI.rtPreviewFit());
})(window);
