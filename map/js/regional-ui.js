/* 我的旅行地圖 — Regional Theme 的介面層
 * 1. 依內容脈絡自動套用主題：國家／城市頁、地點、旅行、完整地圖聚焦的國家 → 該國（或地區、旅行）Theme；其他頁 → Global Theme
 * 2. 共用的「章節封面」元件：同一份資料、同一套 markup；骨架（版面、字體、比例）由 Theme 的 data-rt-cover 決定
 * 3. 國家章節頁、地點頁封面、國家地圖、Theme Comparison
 * 資料、導覽、操作邏輯完全不變。
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const RG = root.TMRegional, TT = root.TMThemes;
  const db = () => S.repo.db;
  /* ═════════ 0. 設定：主題（骨架）× 色彩（變體）分開 ═════════
   * rtTheme = { mode: 'auto'（依國家自動：Global → Country → Region → Trip）或 8 個主題之一（全站固定）,
   *             color: 'theme'（主題原色）／red／blue／green／ink／custom, custom: { primary, secondary, background, text, accent } }
   * 存在 config.rtTheme（雲端／本機資料庫）＋ localStorage（開啟時立即套用，不閃爍） */
  const KEY = 'tm.rt';
  const VARIANTS = [
    ['theme', '主題原色', null],
    // 色彩變體不是只換一個 HEX：主色、強調色、背景與文字的搭配、色塊、地圖重點、按鈕、邊框、標示一起換（版面骨架不動）
    ['red', '紅', { primary: '#A8322A', primaryDark: '#6B1C16', accent: '#C9853A', tint: '#C0392B', block: '#3B1F1B' }],
    ['blue', '藍', { primary: '#1F4E79', primaryDark: '#11304D', accent: '#3C7CB0', tint: '#2F6DA3', block: '#14263A' }],
    ['green', '綠', { primary: '#2F5D45', primaryDark: '#1A3A2A', accent: '#8A9A3C', tint: '#3F7A5A', block: '#1C2E24' }],
    ['ink', '墨', { primary: '#23272D', primaryDark: '#0E1013', accent: '#8A8F96', tint: '#333A44', block: '#111418' }],
    ['custom', '自訂', null],
  ];
  RG.VARIANTS = VARIANTS;
  const localGet = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const settings = () => Object.assign({ mode: 'auto', color: 'theme', custom: null }, localGet() || {}, (S.repo && S.repo.db.config && S.repo.db.config.rtTheme) || {});
  /** 自訂色彩 → 一層 colors 覆寫（其餘顏色自動推算；語意色不動） */
  function customLayer(cu) {
    if (!cu) return null; const c = {}; const bg = cu.background, tx = cu.text;
    if (cu.primary) Object.assign(c, { primary: cu.primary, primaryDark: TT.mix(cu.primary, '#000000', 0.62), mapHighlight: cu.primary, favorite: cu.primary });
    if (cu.secondary) Object.assign(c, { secondary: cu.secondary, visited: cu.secondary });
    if (bg) Object.assign(c, { background: bg, surface: TT.mix(bg, '#FFFFFF', 0.55), surfaceElevated: TT.mix(bg, tx || '#000000', 0.94), border: TT.mix(bg, tx || '#000000', 0.84), mapLand: TT.mix(bg, tx || '#000000', 0.92) });
    if (tx) Object.assign(c, { textPrimary: tx, textSecondary: TT.mix(tx, bg || '#FFFFFF', 0.72), textMuted: TT.mix(tx, bg || '#FFFFFF', 0.5) });
    if (cu.accent) Object.assign(c, { accent: cu.accent, wantToVisit: cu.accent });
    return c;
  }
  /** 一個主題 id ＋ 色彩設定 → 完整解析結果（色彩變體是最後一層，骨架不變） */
  /** 色彩變體 → 以這個主題自己的色票為底，推算整組色彩角色 */
  function variantLayer(v, b) {
    const M = TT.mix;
    return { primary: v.primary, primaryDark: v.primaryDark, accent: M(v.accent, b.accent, 0.75), secondary: v.block,
      background: M(b.background, v.tint, 0.95), surface: M(b.surface, v.tint, 0.97), surfaceElevated: M(b.surfaceElevated, v.tint, 0.9), border: M(b.border, v.primary, 0.8),
      textPrimary: M(b.textPrimary, v.primaryDark, 0.8), textSecondary: M(b.textSecondary, v.primaryDark, 0.85),
      mapLand: M(b.mapLand, v.tint, 0.93), mapWater: M(b.mapWater, v.tint, 0.72), mapBoundary: M(b.mapBoundary, v.primaryDark, 0.75), mapHighlight: v.primary,
      visited: v.primaryDark, favorite: v.primary, wantToVisit: v.accent };
  }
  RG.variantLayer = variantLayer;
  function resolveWith(id, st, customOverride) {
    st = st || settings();
    const vv = (VARIANTS.find((v) => v[0] === st.color) || [])[2];
    const colors = st.color === 'custom' ? customLayer(customOverride || st.custom) : vv ? variantLayer(vv, RG.resolve(id).colors) : null;
    return Object.assign(RG.resolve(id, colors ? { colors } : null), { color: st.color });
  }
  RG.resolveWith = resolveWith; RG.customLayer = customLayer;
  const off = () => false;

  /* ═════════ 1. 依脈絡套用 ═════════ */
  const html = document.documentElement;
  let current = null, applied = [], savedLayout = null;
  function ctxFor(top) {
    if (!top) return {};
    const p = top.params || {}, cfg = S.cfg, D = db();
    const ofPlace = (pl) => (pl ? { countryId: pl.countryId, regionId: pl.regionId } : {});
    switch (top.view) {
      case 'node': { const n = cfg.nodes[p.nodeId]; if (!n) return {}; const anc = TM.ancestors(cfg, n.id); const reg = anc.find((x) => x.level === 'region'); return { countryId: TM.nodeCountry(cfg, n.id), regionId: reg ? reg.id : null }; }
      case 'place': return ofPlace(D.places[p.id]);
      case 'poi': { const x = cfg.pois[p.id]; if (!x) return {}; const reg = TM.ancestors(cfg, x.parent).find((a) => a.level === 'region'); return { countryId: TM.nodeCountry(cfg, x.parent), regionId: reg ? reg.id : null }; }
      case 'business': { const br = R().branchesOf(p.id)[0]; return ofPlace(br); }
      case 'item': { const it = D.items[p.id]; const pl = it && (it.placeIds || []).map((id) => D.places[id]).find(Boolean); return ofPlace(pl); }
      case 'price': { const pl = p.draft && D.places[p.draft.placeId]; return ofPlace(pl); }
      case 'trip': { const t = D.trips[p.id]; if (!t) return {}; const cs = TM.tripCountries ? TM.tripCountries(cfg, D, t) : []; const dest = TM.tripDestinations(cfg, D, t); const reg = dest.map((d) => TM.ancestors(cfg, d).find((a) => a.level === 'region')).find(Boolean);
        return { tripThemeId: t.themeId || null, countryId: cs.length === 1 ? cs[0] : null, regionId: cs.length === 1 && reg ? reg.id : null }; }
      case 'fullmap': return S.map && S.map.mapCountry ? { countryId: S.map.mapCountry } : {};
      default: return {};
    }
  }
  const R = () => S.repo;
  const rt = UI.rt = {
    current: () => current,
    settings,
    invalidate() { current = null; },
    /** 目前這一頁要用哪個主題：固定主題 → 全站同一個；自動 → 依內容脈絡 */
    themeIdNow() { const st = settings(); return st.mode && st.mode !== 'auto' && RG.THEMES[st.mode] ? st.mode : RG.themeIdFor(ctxFor(UI.top())); },
    sync() {
      const st = settings();
      const id = rt.themeIdNow();
      // 風格設定頁裡有 7 個預覽，每個預覽自己帶主題屬性；頁面本身（<html>）不能再帶骨架屬性，否則外層規則會滲進預覽
      const top = UI.top && UI.top(); const isPv = !!(top && (top.view === 'theme' || top.view === 'themeFull')); // 預覽頁：外層不帶任何主題骨架，避免規則滲進預覽
      const key = id + '|' + st.color + '|' + (st.color === 'custom' ? JSON.stringify(st.custom || {}) : '') + (isPv ? '|pv' : '');
      if (key === current) return;
      const r = resolveWith(id, st);
      const vars = RG.cssVars(r);
      for (const k of applied) if (!(k in vars)) html.style.removeProperty(k);
      RG.applyTo(html, r); applied = Object.keys(vars);
      if (isPv) for (const k of Object.keys(RG.attrs(r))) if (k !== 'rt') delete html.dataset[k];
      html.dataset.rtMode = st.mode === 'auto' ? 'auto' : 'fixed';
      // Theme Runtime：整個網站（頁首、卡片、導覽列、地圖框）都跟著這個主題；全站預設 global 不套
      if (!isPv && RG.RT.has(id)) html.dataset.rtx = id; else delete html.dataset.rtx;
      if (savedLayout == null) savedLayout = html.dataset.layout || '';
      html.dataset.layout = 'rt';
      const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', vars['--background']);
      current = key; rt.lastId = id;
      if (S.map && S.map.refreshTheme) S.map.refreshTheme();
    },
    /** 儲存設定：資料庫（換裝置也一樣）＋ 本機（下次開啟立即套用） */
    async save(patch) {
      const next = Object.assign({}, settings(), patch);
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* 私密瀏覽：仍會存進資料庫 */ }
      current = null; rt.sync(); UI.render();
      return UI.async(() => S.repo.saveConfigPatch({ rtTheme: next }));
    },
    resolved: () => resolveWith(rt.lastId || 'global'),
  };
  // 舊的色彩系統套用後（開啟、雲端同步），主題要再蓋上去
  const baseSync = UI.syncTheme;
  UI.syncTheme = () => { baseSync && baseSync(); current = null; rt.sync(); };
  // 開啟時：還沒有資料庫之前先用本機設定套用，避免閃一下舊配色
  try { setTimeout(() => { if (!S.repo) { const id = (localGet() || {}).mode; const r = resolveWith(id && id !== 'auto' && RG.THEMES[id] ? id : 'global', Object.assign({ mode: 'auto', color: 'theme' }, localGet() || {})); RG.applyTo(html, r); html.dataset.layout = 'rt'; } }, 0); } catch (e) { /* ignore */ }

  /* ═════════ 2. 章節封面（同一份 markup，骨架由 Theme 決定） ═════════ */
  const num = (n) => (n == null ? '—' : String(n));
  const coordTxt = (lat, lng) => (typeof lat === 'number' ? Math.abs(lat).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S') + '　' + Math.abs(lng).toFixed(2) + '°' + (lng >= 0 ? 'E' : 'W') : '');
  /**
   * d = { code, kicker, title, en, line, stats:[[n,label]], coord, no, photo, mapCanvas, actions:[[label,a,x]] }
   * 每一個 Theme 用 CSS grid-template-areas／writing-mode／字級把同一組元素排成不同骨架
   */
  UI.rtCover = (d) => {
    const ph = d.photo ? '<figure class="rtc-media"><img loading="lazy" decoding="async" src="' + esc(root.TMStore.photoUrl ? root.TMStore.photoUrl(d.photo) : root.TMStore.thumbUrl(d.photo)) + '" alt=""></figure>' : '<div class="rtc-media none" aria-hidden="true"><span>' + esc(d.en || d.title) + '</span></div>';
    return '<section class="rtc' + (d.photo ? ' has-photo' : ' no-photo') + '">' + ph +
      '<div class="rtc-code">' + esc(d.code || '') + '</div><div class="rtc-no">' + esc(d.no || '') + '</div>' +
      '<div class="rtc-kicker">' + esc(d.kicker || '') + '</div><h1 class="rtc-title">' + esc(d.title) + '</h1>' + (d.en ? '<div class="rtc-en">' + esc(d.en) + '</div>' : '') +
      (d.line ? '<p class="rtc-line">' + esc(d.line) + '</p>' : '') +
      (d.stats && d.stats.length ? '<ul class="rtc-stats">' + d.stats.map(([n, l]) => '<li><b>' + esc(num(n)) + '</b><span>' + esc(l) + '</span></li>').join('') + '</ul>' : '') +
      (d.coord ? '<div class="rtc-coord">' + esc(d.coord) + '</div>' : '') +
      (d.actions && d.actions.length ? '<div class="rtc-acts">' + d.actions.map(([l, a, x]) => '<button class="rtc-go" data-a="' + a + '" data-x="' + esc(x) + '">' + esc(l) + '</button>').join('') + '</div>' : '') + '</section>';
  };

  /* ═════════ 3a. 國家地圖（跟著 Theme 換色、換線條；瑞士顯示經緯度刻度） ═════════ */
  function largestParts(f) {
    const g = f.geometry; if (!g || g.type !== 'MultiPolygon') return f;
    const ar = (p) => { const a = d3.geoArea(p); return a > 2 * Math.PI ? 4 * Math.PI - a : a; };
    const polys = g.coordinates.map((c) => ({ type: 'Polygon', coordinates: c })).map((p) => ({ p, a: ar(p), c: d3.geoCentroid(p) })).sort((a, b) => b.a - a.a);
    const main = polys[0];
    const keep = polys.filter((x) => d3.geoDistance(x.c, main.c) * 6371 < 1600 && x.a > main.a * 0.0005);
    return { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: keep.map((x) => x.p.coordinates) } };
  }
  function placePos(p) {
    if (TM.hasCoords(p)) return [p.longitude, p.latitude];
    const n = S.cfg.nodes[TM.placeDeepestNode(p)]; return n && typeof n.lat === 'number' ? [n.lng, n.lat] : null;
  }
  /** opt：{ r：指定主題（預覽用）, groups：[{pos:[lng,lat], name, visited}]（預覽用示範點，不讀資料） } */
  UI.rtDrawCountryMap = (canvas, cid, opt) => {
    opt = opt || {};
    // 不在「我的國家」清單裡的國家（例如還沒去過的美國）也要畫：從全球國家資料取 ISO 編號
    const m0 = TM.META_BY_ID && TM.META_BY_ID[cid];
    const c = UI.country(cid) || (m0 ? { id: cid, iso: m0.num, name: m0.zh } : null); if (!canvas || !c) return;
    // 國家頁地圖用較細的國界（50m／10m）；載入失敗才退回 110m
    (root.TMGlobe.loadHi ? root.TMGlobe.loadHi().catch(() => root.TMGlobe.loadWorld()) : root.TMGlobe.loadWorld()).then(() => {
      const W = root.TMGlobe.world(); const r = opt.r || rt.resolved(); const col = r.colors; const mapT = r.map || {};
      const f = W && (W.byId[c.iso]); if (!f) return;
      const w = canvas.clientWidth || 340, h = canvas.clientHeight || 240, dpr = Math.min(2, root.devicePixelRatio || 1);
      canvas.width = w * dpr; canvas.height = h * dpr;
      const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const places = opt.groups ? [] : UI.places().filter((p) => p.countryId === cid);
      const pts = opt.groups ? opt.groups.map((g) => g.pos) : places.map(placePos).filter(Boolean);
      const fitTo = { type: 'FeatureCollection', features: [largestParts(f)].concat(pts.length ? [{ type: 'Feature', geometry: { type: 'MultiPoint', coordinates: pts } }] : []) };
      const pad = r.id === 'ch' ? 30 : 18;
      const proj = d3.geoMercator().fitExtent([[pad, pad], [w - pad, h - pad]], fitTo);
      const path = d3.geoPath(proj, ctx);
      // 各主題的地圖繪製語言（底色、陸地、本國、邊界、格線）— 不是同一張圖換色
      const ID = r.id;
      const P = { // [海, 其他陸地, 本國填色, 本國邊線色, 本國邊線寬]
        tw: [col.mapWater, col.mapLand, TT.mix(col.primary, col.mapLand, 0.14), col.textPrimary, 1.2],
        jp: [col.surface, TT.mix(col.textPrimary, col.surface, 0.06), col.surface, col.textPrimary, 0.7],
        us: [col.mapWater, col.mapLand, TT.mix(col.primary, col.mapLand, 0.1), col.textPrimary, 2.2],
        kr: [col.mapWater, col.mapLand, TT.mix(col.secondary, col.mapLand, 0.14), col.textPrimary, 0.9],              // 韓國：淡藍海、暖白陸地、現代藍淡色本國、炭黑細邊
        fr: [col.surface, TT.mix(col.textPrimary, col.surface, 0.05), TT.mix(col.primary, col.surface, 0.1), col.textPrimary, 0.5],
        it: [col.mapWater, col.mapLand, TT.mix(col.primary, col.mapLand, 0.35), col.primaryDark, 0.8],
        ch: [col.mapWater, col.mapLand, col.surface, col.textPrimary, 1.1],                                              // 瑞士：高山藍湖、石灰陸地、紙白本國、炭黑精準邊線
        uk: [TT.mix(col.mapWater, col.surface, 0.5), col.mapLand, TT.mix(col.accent, col.mapLand, 0.08), col.textPrimary, 0.9],
        th: [col.mapWater, TT.mix(col.accent, '#FFFFFF', 0.72), TT.mix(col.accent, '#FFFFFF', 0.25), col.primary, 1.8],      // 泰國：天空藍海、淡芒果陸地、本國芒果色、番茄紅邊
        es: [col.surface, col.surfaceElevated, TT.mix(col.primary, col.surface, 0.24), col.secondary, 1.4],                    // 西班牙：奶油底、赭紅本國、深藍邊（幾何層級）
        au: [col.mapWater, col.mapLand, TT.mix(col.secondary, col.mapLand, 0.3), col.primary, 1.6],                             // 澳洲：海洋藍、沙色、尤加利綠本國、海岸線另加海帶
        mx: [col.mapWater, TT.mix(col.accent, '#FFFFFF', 0.7), TT.mix(col.primary, '#FFFFFF', 0.2), col.info, 1.8],              // 墨西哥：青綠海、淡芥末陸地、珊瑚紅本國、深藍邊
      }[ID] || [col.mapWater, col.mapLand, TT.mix(col.mapHighlight, col.mapLand, 0.12), col.mapHighlight, mapT.boundaryWidth || 0.8];
      ctx.fillStyle = P[0]; ctx.fillRect(0, 0, w, h);
      const grat = (step, color, dash) => { ctx.beginPath(); path(d3.geoGraticule().step([step, step])()); ctx.strokeStyle = color; ctx.lineWidth = 0.5; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]); };
      if (ID === 'jp') grat(1, 'rgba(0,0,0,.08)'); if (ID === 'uk') grat(2, 'rgba(80,60,40,.3)', [2, 3]); if (ID === 'ch') { grat(0.5, 'rgba(27,28,30,.07)'); grat(1, 'rgba(27,28,30,.16)'); } // 瑞士：0.5° 細格＋1° 主格（真實經緯網，不是裝飾地形線）
      const lo = (W.hi || W.lo);
      ctx.beginPath(); for (const x of lo) if (x !== f) path(x); ctx.fillStyle = P[1]; ctx.fill();
      ctx.lineWidth = 0.5; ctx.strokeStyle = TT.mix(col.mapBoundary, col.mapLand, 0.45); ctx.stroke();
      if (ID === 'au') { ctx.beginPath(); path(f); ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = TT.mix(col.primary, '#FFFFFF', 0.6); ctx.stroke(); } // 澳洲：海岸線是視覺主角（淺灘色帶）
      ctx.beginPath(); path(f); ctx.fillStyle = P[2]; ctx.fill();
      ctx.lineWidth = P[4]; ctx.strokeStyle = P[3]; ctx.stroke();
      if (ID === 'es') { ctx.beginPath(); path(d3.geoGraticule().step([2, 2])()); ctx.strokeStyle = 'rgba(30,58,112,.14)'; ctx.lineWidth = 0.6; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]); } // 西班牙：幾何格線
      if (ID === 'mx') { ctx.fillStyle = col.accent; ctx.fillRect(0, 0, w, 6); ctx.fillStyle = col.primary; ctx.fillRect(0, h - 6, w * 0.6, 6); ctx.fillStyle = col.secondary; ctx.fillRect(w * 0.6, h - 6, w * 0.4, 6); } // 墨西哥：上下色帶（地圖與版面色塊連成一體）
      if (ID === 'uk') { ctx.save(); ctx.translate(w - 22, 30); ctx.fillStyle = col.textPrimary; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(5, 6); ctx.lineTo(0, 2); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.font = '700 10px ' + r.typography.headingFont; ctx.textAlign = 'center'; ctx.fillText('N', 0, 18); ctx.restore(); ctx.textAlign = 'left'; } // 英國：羅盤
      if (ID === 'kr') { ctx.fillStyle = col.primary; ctx.fillRect(w - 26, 14, 10, 10); ctx.font = '600 9px ' + r.typography.metadataFont; ctx.fillStyle = col.textPrimary; ctx.textAlign = 'right'; ctx.fillText('FIG. 02 — ' + (c.name || cid), w - 32, 22); ctx.textAlign = 'left'; } // 韓國：雜誌圖註（小色塊＋圖號）
      if (ID === 'jp' || ID === 'uk' || ID === 'us' || ID === 'au' || ID === 'ch') { // 比例尺
        const p0 = proj.invert([20, h - 14]), p1 = proj.invert([90, h - 14]); if (p0 && p1) { const km = d3.geoDistance(p0, p1) * 6371; const nice = [10, 20, 50, 100, 200, 500, 1000].find((v) => v >= km * 0.5) || 1000; const px = 70 * nice / km;
          ctx.strokeStyle = col.textPrimary; ctx.fillStyle = col.textPrimary; ctx.lineWidth = ID === 'us' ? 3 : 1; ctx.beginPath(); ctx.moveTo(14, h - 12); ctx.lineTo(14 + px, h - 12); ctx.stroke(); ctx.font = (ID === 'us' ? '700 10px ' : 'italic 10px ') + r.typography.metadataFont; ctx.fillText(nice + ' km', 14, h - 20); } }
      if (ID === 'ch') {
        // 瑞士：外框刻度＋經緯度數字（資訊功能，不是裝飾）
        ctx.strokeStyle = col.textPrimary; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
        ctx.font = '600 9px ' + r.typography.metadataFont; ctx.fillStyle = col.textPrimary; ctx.strokeStyle = col.textPrimary; ctx.lineWidth = 0.6;
        const [[x0, y0], [x1, y1]] = [proj.invert([0, h]), proj.invert([w, 0])].map((p) => p);
        const step = Math.max(1, Math.round((x1 - x0) / 4));
        for (let lg = Math.ceil(x0 / step) * step; lg < x1; lg += step) { const p = proj([lg, y0]); ctx.beginPath(); ctx.moveTo(p[0], h); ctx.lineTo(p[0], h - 6); ctx.stroke(); ctx.fillText(lg + '°E', p[0] + 2, h - 8); ctx.beginPath(); ctx.moveTo(p[0], 0); ctx.lineTo(p[0], 6); ctx.stroke(); }
        const st2 = Math.max(1, Math.round((y1 - y0) / 4));
        for (let lt = Math.ceil(y0 / st2) * st2; lt < y1; lt += st2) { const p = proj([x0, lt]); ctx.beginPath(); ctx.moveTo(0, p[1]); ctx.lineTo(6, p[1]); ctx.stroke(); ctx.fillText(lt + '°N', 8, p[1] + 3); ctx.beginPath(); ctx.moveTo(w, p[1]); ctx.lineTo(w - 6, p[1]); ctx.stroke(); }
      }
      // 我的足跡：去過＝visited 色；只想去＝want 色（克制：只有點，不放卡通 pin）
      const groups = {};
      for (const p of places) { const pos = placePos(p); if (!pos) continue; const n = S.cfg.nodes[p.cityId || p.regionId] || null; const k = n ? n.id : pos.join(','); const g = groups[k] = groups[k] || { pos: n && typeof n.lat === 'number' ? [n.lng, n.lat] : pos, name: n ? n.label || n.name : p.name, n: 0, visited: false }; g.n++; if (UI.summary(p).visits.length) g.visited = true; }
      if (opt.groups) opt.groups.forEach((g, i) => { groups['o' + i] = g; });
      // 美國：公路旅行路線（依時間順序連線）；其他主題不畫路線
      const gl = Object.values(groups);
      const RL = { us: [[7, 4], 2.5, col.secondary], th: [[1, 6], 3.4, col.primary], es: [null, 2.2, col.secondary], au: [[3, 4], 1.8, col.accent], mx: [null, 5, col.accent] }[ID];
      if (RL && gl.length > 1) { // 路線：美＝公路虛線、泰＝圓點、西＝實線、澳＝步道細虛線、墨＝粗色帶
        ctx.beginPath(); gl.forEach((g, i) => { const p = proj(g.pos); if (p) (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); });
        if (RL[0]) ctx.setLineDash(RL[0]); ctx.lineCap = 'round'; ctx.lineWidth = RL[1]; ctx.strokeStyle = RL[2]; ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'butt';
      }
      ctx.textBaseline = 'middle';
      Object.values(groups).forEach((g, i) => {
        const p = proj(g.pos); if (!p) return;
        const s = ID === 'ch' ? 8 : ID === 'jp' ? 3 : ID === 'kr' ? 9 : 5;
        if (ID === 'kr') { // 韓國：編號圓點（雜誌圖解）
          ctx.beginPath(); ctx.arc(p[0], p[1], s, 0, 2 * Math.PI); ctx.fillStyle = col.secondary; ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = '700 9px ' + r.typography.metadataFont; ctx.textAlign = 'center'; ctx.fillText(String(i + 1).padStart(2, '0'), p[0], p[1] + 0.5); ctx.textAlign = 'left';
          ctx.font = '700 12.5px ' + r.typography.headingFont; ctx.fillStyle = col.textPrimary; ctx.fillText(g.name, p[0] + s + 5, p[1]); return; }
        ctx.beginPath(); if (ID === 'ch') ctx.rect(p[0] - s / 2, p[1] - s / 2, s, s);
        else if (ID === 'au') { ctx.moveTo(p[0], p[1] - s * 1.3); ctx.lineTo(p[0] + s * 1.2, p[1] + s * 0.8); ctx.lineTo(p[0] - s * 1.2, p[1] + s * 0.8); ctx.closePath(); }
        else if (ID === 'mx') { ctx.moveTo(p[0], p[1] - s * 1.3); ctx.lineTo(p[0] + s * 1.3, p[1]); ctx.lineTo(p[0], p[1] + s * 1.3); ctx.lineTo(p[0] - s * 1.3, p[1]); ctx.closePath(); }
        else if (ID === 'es') { ctx.moveTo(p[0] - s, p[1] + s); ctx.lineTo(p[0] - s, p[1]); ctx.arc(p[0], p[1], s, Math.PI, 0); ctx.lineTo(p[0] + s, p[1] + s); ctx.closePath(); }
        else ctx.arc(p[0], p[1], s, 0, 2 * Math.PI);
        ctx.fillStyle = ID === 'ch' ? col.primary : g.visited ? col.visited : col.wantToVisit; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = col.surface; ctx.stroke();
        if (ID === 'jp' || ID === 'uk') { ctx.beginPath(); ctx.arc(p[0], p[1], s + 4, 0, 2 * Math.PI); ctx.lineWidth = 0.7; ctx.strokeStyle = col.textPrimary; ctx.stroke(); }
        if (ID === 'th') { ctx.beginPath(); ctx.arc(p[0], p[1], s + 3.5, 0, 2 * Math.PI); ctx.lineWidth = 3; ctx.strokeStyle = col.accent; ctx.stroke(); }
        const LF = { jp: '400 11px ', fr: 'italic 400 13px ', it: 'italic 400 14px ', uk: 'italic 400 12px ', us: '700 11px ', ch: '700 12px ', th: '700 12.5px ', es: '400 15px ', au: '800 12px ', mx: '800 13px ' }[ID];
        ctx.font = (LF || ((r.typography.headingWeight >= 700 ? '700 ' : '600 ') + '12px ')) + (LF ? r.typography.headingFont : r.typography.bodyFont); ctx.fillStyle = col.textPrimary;
        const nm = ID === 'us' || ID === 'mx' ? String(g.name).toUpperCase() : g.name;
        ctx.fillText((ID === 'ch' ? String(i + 1).padStart(2, '0') + '  ' : ID === 'jp' ? String(i + 1).padStart(2, '0') + '  ' : ID === 'uk' ? ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][i] + '. ' : '') + nm, p[0] + s + (ID === 'jp' || ID === 'uk' ? 8 : 4), p[1]);
      });
    });
  };

  /* ═════════ 3b. 國家／城市章節頁（加在原本的地區頁上面；原本的分類、篩選、商圈功能全部保留） ═════════ */
  const baseNode = UI.views.node;
  /** 國家／城市頁下半部：把原本一長串的共用區塊分組成「區塊」（旅行、商圈、地點、區域、清單…），
   *  每組標上 data-b，主題用它決定順序與版型（雙欄、色塊、時間軸…）。只重新分組，內容與按鈕完全不動。 */
  const groupMore = (html) => {
    if (typeof document === 'undefined') return html;
    const tpl = document.createElement('template'); tpl.innerHTML = html;
    const kids = [...tpl.content.childNodes].filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
    const out = []; let cur = null;
    const open = (kind) => { cur = { kind, nodes: [] }; out.push(cur); };
    for (const n of kids) {
      const c = n.nodeType === 1 ? n.classList : { contains: () => false };
      const tx = (n.textContent || '').trim();
      if (c.contains('dn') || c.contains('dn-rel')) { open('hidden'); }
      else if (c.contains('jr-kick')) { open(/區域|地區|AREA/.test(tx) ? 'areas' : /旅行|TRIP/.test(tx) ? 'trips' : 'other'); }
      else if (c.contains('jr-h')) { const nx = n.nextElementSibling; open(nx && nx.classList.contains('ixl') ? 'places' : nx && nx.classList.contains('jr-lines') ? 'lines' : 'other'); }
      else if (n.nodeName === 'SECTION' && c.contains('bd')) { open('bd'); }
      else if (c.contains('card') && n.querySelector && n.querySelector('.switch')) { open('switch'); }
      else if (c.contains('ds-links')) { open('links'); }
      else if (!cur) { open('other'); }
      cur.nodes.push(n);
    }
    let li = 0;
    return out.map((g) => { const box = document.createElement('section'); box.className = 'rt-blk'; box.dataset.b = g.kind; if (g.kind === 'lines') box.dataset.n = String(++li); g.nodes.forEach((n) => box.appendChild(n)); return box.outerHTML; }).join('');
  };
  UI.views.node = (p) => {
    const out = baseNode(p);
    const n = S.cfg.nodes[p.nodeId];
    if (off() || !n || !['country', 'region', 'city'].includes(n.level)) return out;
    const cid = TM.nodeCountry(S.cfg, n.id); const c = UI.country(cid);
    const D = db();
    const under = (x) => [x.countryId, x.regionId, x.cityId, x.adminId, x.tourismId].includes(n.id);
    const places = UI.places().filter(under);
    const visitIds = new Set(places.map((x) => x.id));
    const visits = Object.values(D.visits).filter((v) => visitIds.has(v.placeId));
    const trips = Object.values(D.trips).filter((t) => (TM.tripCountries(S.cfg, D, t) || []).includes(n.id) || TM.tripDestinations(S.cfg, D, t).some((d) => d === n.id || TM.ancestors(S.cfg, d).some((a) => a.id === n.id)) || visits.some((v) => v.tripId === t.id));
    const past = trips.filter((t) => !(t.startDate && t.startDate > UI.today()));
    const cityIds = [...new Set(places.map((x) => x.cityId || x.regionId).filter(Boolean))];
    const last = visits.map((v) => v.visitDate).filter(Boolean).sort().pop();
    const meta = (TM.META || []).find((m) => m.id === cid) || {};
    const en = n.level === 'country' ? (meta.en || n.en || '') : (n.en || '');
    // 章節編號：依第一次去的時間排在第幾個國家
    let no = '';
    if (n.level === 'country') { const firsts = {}; for (const v of Object.values(D.visits)) { const pl = D.places[v.placeId]; if (pl && pl.countryId && v.visitDate && (!firsts[pl.countryId] || v.visitDate < firsts[pl.countryId])) firsts[pl.countryId] = v.visitDate; } const order = Object.entries(firsts).sort((a, b) => a[1].localeCompare(b[1])).map((x) => x[0]); const k = order.indexOf(cid); no = 'No.' + String(k >= 0 ? k + 1 : order.length + 1).padStart(2, '0'); }
    const lvL = { country: 'COUNTRY', region: 'REGION', city: 'CITY' }[n.level];
    const cover = UI.rtCover({ code: n.level === 'country' ? cid : (en || n.name).slice(0, 3).toUpperCase(), no, kicker: lvL + (c && n.level !== 'country' ? ' · ' + c.name : ''), title: n.label || n.name, en: en ? en.toUpperCase() : '',
      line: past.length ? '去過 ' + past.length + ' 次' + (last ? '・最近 ' + last.slice(0, 7).replace('-', '.') : '') : trips.length ? '下一趟會去這裡' : '還沒去過，先記下來',
      stats: [[past.length, '次旅行'], ...(n.level === 'country' ? [[cityIds.length, '個城市']] : []), [places.length, '個地點']],
      coord: typeof n.lat === 'number' ? coordTxt(n.lat, n.lng) + '　座標：' + TM.ACCURACY_LABEL[TM.accuracyOf(n) || 'approximate'] : '',
      actions: n.level === 'country' ? [['查看' + n.name + '地圖 →', 'mapCountryZoom', cid]] : [['在地圖上看 →', 'nodeMap', n.id]] });
    const mapBlock = n.level === 'country' ? '<figure class="rt-map"><canvas class="rt-map-c" data-country="' + esc(cid) + '"></canvas><figcaption>' + esc(cityIds.length ? '我的足跡：' + cityIds.map((id) => (S.cfg.nodes[id] || {}).name).filter(Boolean).slice(0, 6).join('・') : '這個國家還沒有足跡') + '</figcaption></figure>' : '';
    const ds = UI.ds;
    const cityRows = n.level === 'country' && cityIds.length ? '<section class="rt-sec rt-cities">' + ds.section('去過的城市', { en: 'CITIES', count: cityIds.length }) + '<ol class="rt-rows">' + cityIds.map((id, i) => { const cn = S.cfg.nodes[id]; if (!cn) return ''; const k = places.filter((x) => (x.cityId || x.regionId) === id).length; return '<li><button data-a="openNode" data-x="' + id + '"><i>' + String(i + 1).padStart(2, '0') + '</i><b>' + esc(cn.label || cn.name) + '</b><small>' + esc((cn.en || '').toUpperCase()) + '</small><em>' + k + ' 個地點</em></button></li>'; }).join('') + '</ol>' : '';
    const favs = places.filter((x) => x.favorite).slice(0, 6);
    const again = places.filter((x) => x.revisitWish || TM.wantsAgain && TM.wantsAgain(x, UI.summary(x))).slice(0, 6);
    const itemsAgain = Object.values(D.items).filter((it) => !it.deleted && it.wantAgain && (it.placeIds || []).some((id) => visitIds.has(id))).slice(0, 6);
    const row = (x) => '<li><button data-a="openPlace" data-x="' + x.id + '"><b>' + esc(x.name) + '</b><small>' + esc(UI.areaText(x) || '') + '</small></button></li>';
    const keep0 = (favs.length ? ds.section('我的收藏', { en: 'FAVORITES', count: favs.length }) + '<ul class="rt-rows plain">' + favs.map(row).join('') + '</ul>' : '') +
      (again.length || itemsAgain.length ? ds.section('下次還要', { en: 'NEXT TIME' }) + '<ul class="rt-rows plain">' + again.map(row).join('') + itemsAgain.map((it) => '<li><button data-a="openItem" data-x="' + it.id + '"><b>' + esc(UI.itemTitle(it)) + '</b><small>商品・想再買</small></button></li>').join('') + '</ul>' : '');
    const tbarEnd = out.html.indexOf('</div>') + 6;
    const keep = keep0 ? '<section class="rt-sec rt-keep">' + keep0 + '</section>' : '';
    out.html = '<div class="rt-page rt-node">' + out.html.slice(0, tbarEnd) + cover + mapBlock + cityRows + keep + '<div class="rt-more">' + groupMore(out.html.slice(tbarEnd)) + '</div></div>';
    const after0 = out.after;
    out.after = () => { after0 && after0(); const cv = document.querySelector('canvas.rt-map-c'); if (cv) UI.rtDrawCountryMap(cv, cv.dataset.country); };
    return out;
  };
  /** 完整地圖聚焦國家時，下方抽屜跟著變成這個國家的章節標頭 */
  rt.drawerHead = (cid) => {
    // 地圖上下文卡：只有國名、一行旅行摘要、一行精簡統計、一個「查看全部資料」；資料再多高度也不變
    const c = UI.country(cid); const meta = (TM.META_BY_ID && TM.META_BY_ID[cid]) || {};
    const name = c ? c.name : meta.zh || cid;
    const t = (S.travel || {})[cid] || {}; const places = UI.places().filter((p) => p.countryId === cid);
    const ids = new Set(places.map((p) => p.id));
    const prods = Object.values(db().items || {}).filter((it) => !it.deleted && it.kind === 'product' && (it.placeIds || []).some((x) => ids.has(x))).length;
    return '<div class="rt-dh"><button class="rt-dh-back" data-a="mapWorld">← 世界</button><div class="rt-dh-k">' + esc((meta.en || '').toUpperCase()) + '</div><div class="rt-dh-t">' + esc(name) + '</div>' +
      '<div class="rt-dh-l">' + esc([t.trips ? t.trips + ' 次旅行' : '還沒去過', ((t.cityIds || []).length || 0) + ' 個城市'].join(' · ')) + '</div>' +
      '<div class="rt-dh-s">' + esc('收藏 ' + places.filter((p) => p.favorite).length + ' · 地點 ' + places.length + ' · 商品 ' + prods) + '</div>' +
      '<button class="rt-dh-go" data-a="openNode" data-x="' + esc(cid) + '">查看' + esc(name) + '全部資料 →</button></div>';
  };

  /* ═════════ 3c. 地點頁封面（有照片：照片是主角；沒有照片：用地名與 Theme 字體做封面，不留空白框） ═════════ */
  const basePlace = UI.views.place;
  UI.views.place = (p) => {
    const out = basePlace(p);
    const pl = db().places[p.id]; if (off() || !pl) return out;
    const sum = UI.summary(pl);
    const photo = (pl.photos || [])[0] || sum.visits.map((v) => (v.photos || [])[0]).find(Boolean);
    const path = TM.placeGeoNames(S.cfg, pl);
    const et = TM.entityOfPlace ? TM.entityLabel(TM.entityOfPlace(pl)) : '';
    const g = sum.rating ? (S.cfg.ratings.find((r) => r.id === sum.rating) || {}).label : '';
    const cover = UI.rtCover({ code: (pl.countryId || ''), kicker: (et || 'PLACE') + (pl.subcategory ? '・' + pl.subcategory : ''), title: pl.name, en: pl.officialName && pl.officialName !== pl.name ? pl.officialName : '',
      line: path.join('・'), photo,
      stats: [[sum.visits.length, '次造訪'], ...(sum.lastVisit ? [[sum.lastVisit.slice(2, 7).replace('-', '.'), '最近']] : []), ...(sum.rating ? [[sum.rating, g || '評價']] : [])],
      coord: TM.hasCoords(pl) ? coordTxt(pl.latitude, pl.longitude) : '' });
    const tbarEnd = out.html.indexOf('</div>') + 6;
    // Theme Runtime：地點頁用自己的 PlaceHeaderTemplate（不是國家頁首）；內容區每一塊標上種類，讓主題決定順序與區塊語言
    const rx = UI.rtxNow && UI.rtxNow(); const head = rx && UI.rtPlaceHead ? UI.rtPlaceHead(rx, pl, sum) : null;
    const body = out.html.slice(tbarEnd); // 每個內容區塊都有 data-k（種類），主題用它決定順序與區塊語言
    out.html = '<div class="rt-page rt-place"' + (head ? ' data-tpl="' + rx + '"' : '') + '>' + out.html.slice(0, tbarEnd) + (head || cover) + (UI.ds.entityAvatar ? '<div class="ent-av-wrap">' + UI.ds.entityAvatar('place', pl) + '</div>' : '') + body + '</div>';
    return out;
  };

  /* ═════════ 4. Theme Comparison：同一筆資料，七種地域人格 ═════════ */
  const ORDER = RG.RT.ORDER;
})(typeof globalThis !== 'undefined' ? globalThis : window);
