/* 我的旅行地圖 — 3D 地球儀（d3-geo 正射投影 + canvas）
 * 國界／海岸線：Natural Earth（內含於網站）。
 * 地球固定在畫面中央，手指拖曳＝旋轉球體（不是移動圖片）；左右可以 360° 一直轉，上下有角度限制。
 * 放開手指有慣性，不會自動旋轉。縮放只有小幅度。
 * 國家依「旅行次數」固定分級上色；城市標記畫在球面上，轉到背面就被球體擋住。
 * 顏色全部來自主題 Theme Tokens（CSS 變數），切換主題時重新讀取。
 */
(function (root) {
  const TM = root.TM;
  const d3 = root.d3;
  const DEG = 180 / Math.PI, RAD = Math.PI / 180;
  const LAT_MIN = -42, LAT_MAX = 62; // 上下旋轉限制：不會轉到只剩南極／北極
  // 首頁地球也能進入國家（點國家 → 放大）：最大到國家層級；更細的層級在完整地圖
  const RANGE = { home: [0.92, 40], full: [0.92, 1600] };
  const EARTH_KM = 6371;

  // 分層載入：先載入低解析國界（約 100KB）立刻畫出地球，閒置時再補上較細的國界
  let W = null, wp = null, hp = null;
  const prep = (f) => {
    f.id = f.id == null ? null : String(f.id);
    f.c = d3.geoCentroid(f);
    const b = d3.geoBounds(f); f.b = b;
    // 這個國家「多大」：從中心到外框角落的最大角距（用來做背面剔除與標籤大小判斷）
    const corners = [[b[0][0], b[0][1]], [b[1][0], b[0][1]], [b[0][0], b[1][1]], [b[1][0], b[1][1]]];
    f.rad = Math.min(Math.PI, Math.max(...corners.map((p) => d3.geoDistance(f.c, p))));
    f.area = d3.geoArea(f);
  };
  const getJSON = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  function loadWorld() {
    if (wp) return wp;
    wp = getJSON('data/world-110m.json').then((t110) => {
      const lo = root.topojson.feature(t110, t110.objects.countries).features;
      lo.forEach(prep);
      W = { lo, hi: null, byId: {} };
      for (const f of lo) if (f.id) putById(f);
      return W;
    });
    return wp;
  }
  function loadHi() {
    if (hp) return hp;
    hp = loadWorld().then(() => Promise.all([getJSON('data/world-50m.json'), getJSON('data/hi-10m.json')])).then(([t50, hi]) => {
      const hiIds = new Set(hi.features.map((f) => String(f.id)));
      const mid = root.topojson.feature(t50, t50.objects.countries).features.filter((f) => !hiIds.has(String(f.id))).concat(hi.features);
      mid.forEach(prep);
      W.hi = mid; mixKeyReset();
      for (const f of mid) if (f.id) putById(f, true);
      return W;
    });
    return hp;
  }
  let mixKeyReset = () => {};
  const detail = () => (W && W.hi) || (W && W.lo) || [];

  /** 主題顏色（Theme Tokens）。地圖不使用另一套獨立顏色。 */
  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
    const land = v('--map-land', '#E6E0D2');
    return {
      sea: v('--map', '#CFDCE0'), seaHi: v('--map-sea-hi', '#E9F0F1'), land, border: v('--map-border', '#B9B09F'),
      levels: [land, v('--map-visited1', '#CFE1D8'), v('--map-visited2', '#A4C7B8'), v('--map-visited3', '#76A595'), v('--map-visited4', '#497C6D'), v('--map-visited5', '#2A5448')],
      primary: v('--primary', '#1F4D45'), primaryDark: v('--primary-dark', '#12332D'), accent: v('--accent', '#C98A3D'),
      favorite: v('--favorite', '#C4554D'), info: v('--info', '#3A6EA5'), text: v('--text', '#24302C'), textMuted: v('--text-muted', '#7C7F78'),
      surface: v('--surface', '#FBF8F1'), shadow: v('--map-shadow', 'rgba(40,40,30,.28)'), grat: v('--map-graticule', 'rgba(255,255,255,.35)'),
      font: v('--font', '"Noto Sans TC", system-ui, sans-serif'), dark: document.documentElement.dataset.dark === '1',
      // 主題的地圖處理（Map Treatment）：grid＝瑞士座標格線、route＝美國公路路線、hairline＝日本出版物細線、block＝韓國實心色塊、wayfinding＝台灣導視、editorial＝法、義
      labelFont: v('--rt-head-font', '') || v('--font', 'sans-serif'), labelCase: v('--map-label-case', 'none'),
      mapStyle: v('--map-style', 'atlas'), bw: parseFloat(v('--map-boundary-w', '0.6')) || 0.6, metaFont: v('--rt-meta-font', '') || v('--font', 'sans-serif'),
    };
  }

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const wrap = (x) => ((x + 540) % 360) - 180;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // 同一個 ISO 編號可能有兩筆（例：036 澳洲本土＋珊瑚海群島）：保留面積大的那一筆
  const areaOf = (f) => { if (f._a == null) { const a = d3.geoArea(f); f._a = a > 2 * Math.PI ? 4 * Math.PI - a : a; } return f._a; };
  function putById(f, replace) { const o = W.byId[f.id]; if (!o || (replace && o._src !== 'mid') || areaOf(f) > areaOf(o)) { if (replace) f._src = 'mid'; W.byId[f.id] = f; } }
  /** 國家地理範圍的資料欄位：只有「國界資料算不準主要國土」的國家才需要寫；其他國家一律從國界自動計算。
   *  mainlandBounds／primaryTerritoryBounds：[[西經度, 南緯度], [東經度, 北緯度]]；excludedFromInitialZoom：第一次聚焦時不納入的領土（說明用）。 */
  const COUNTRY_GEO = {
    US: { mainlandBounds: [[-124.8, 24.5], [-66.9, 49.4]], excludedFromInitialZoom: ['Alaska', 'Hawaii', 'Puerto Rico', 'Guam'] },
    JP: { primaryTerritoryBounds: [[129.4, 31.0], [145.9, 45.5]], primaryTerritory: ['Hokkaido', 'Honshu', 'Shikoku', 'Kyushu'], excludedFromInitialZoom: ['Okinawa', 'Ogasawara'] },
    AU: { mainlandBounds: [[113.1, -39.2], [153.7, -10.6]], excludedFromInitialZoom: ['Tasmania', 'Lord Howe', 'Christmas Island'] },
    TW: { mainlandBounds: [[120.0, 21.85], [122.05, 25.35]], excludedFromInitialZoom: ['Penghu', 'Kinmen', 'Matsu'] },
    FR: { mainlandBounds: [[-5.2, 41.3], [9.6, 51.1]], excludedFromInitialZoom: ['French Guiana', 'Réunion', 'Martinique', 'Guadeloupe', 'New Caledonia'] },
    NL: { mainlandBounds: [[3.3, 50.7], [7.3, 53.6]], excludedFromInitialZoom: ['Caribbean Netherlands'] },
    NO: { mainlandBounds: [[4.5, 57.9], [31.2, 71.2]], excludedFromInitialZoom: ['Svalbard'] },
    GB: { mainlandBounds: [[-8.2, 49.9], [1.8, 58.7]], excludedFromInitialZoom: ['Shetland', 'Overseas Territories'] },
    ES: { mainlandBounds: [[-9.4, 36.0], [3.4, 43.8]], excludedFromInitialZoom: ['Canary Islands'] },
    PT: { mainlandBounds: [[-9.6, 36.9], [-6.2, 42.2]], excludedFromInitialZoom: ['Azores', 'Madeira'] },
    NZ: { mainlandBounds: [[166.4, -47.3], [178.6, -34.4]], excludedFromInitialZoom: ['Chatham Islands'] },
    DK: { mainlandBounds: [[8.0, 54.5], [12.7, 57.8]], excludedFromInitialZoom: ['Greenland', 'Faroe Islands'] },
    CL: { mainlandBounds: [[-75.7, -55.9], [-66.4, -17.5]], excludedFromInitialZoom: ['Easter Island'] },
    EC: { mainlandBounds: [[-81.1, -5.0], [-75.2, 1.5]], excludedFromInitialZoom: ['Galápagos'] },
  };
  function createGlobe(el, opts) {
    opts = opts || {};
    const canvas = document.createElement('canvas');
    canvas.className = 'globe';
    canvas.setAttribute('aria-label', '可以用手指轉動的旅行地球儀');
    el.appendChild(canvas);
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx || !d3) return fallback(el, opts);
    const proj = d3.geoOrthographic().clipAngle(90).precision(0.7);
    const path = d3.geoPath(proj, ctx);
    const graticule = d3.geoGraticule10();
    let T = readTheme();

    const self = {
      summary: false, rows: [], cfg: null, travel: {}, isoToCountry: {}, levelIso: {}, selected: null, selNode: null, selCountry: null, searchMode: false,
      pad: { top: 0, bottom: 0 }, userMoved: false, hits: [], drawCount: 0,
    };
    // 視角：畫面中心看到的經緯度（lon/lat）與小幅縮放倍率 k
    let lon = 118, lat = 20, k = 1;
    let w = 0, h = 0, dpr = 1, r0 = 150, cx = 0, cy = 0;
    let fast = false, idleT = null, raf = null, anim = null, inertia = null, pulse = 0;
    const range = () => (self.summary ? RANGE.home : RANGE.full);
    // 效能模式：舊手機自動降低國界解析度、陰影與畫面密度，但保留旋轉、慣性、點擊
    let perfMode = 'auto', slow = 0;
    const autoLow = (() => { const n = root.navigator || {}; return (n.hardwareConcurrency && n.hardwareConcurrency <= 4) || (n.deviceMemory && n.deviceMemory <= 2); })();
    const perf = () => perfMode === 'performance' || (perfMode === 'auto' && (autoLow || slow > 6));
    self.setPerformance = (m) => { perfMode = m || 'auto'; slow = 0; layout(); request(); if (!perf()) loadHi().then(() => request()).catch(() => {}); };
    self.perfActive = () => perf();

    function layout() {
      const nw = el.clientWidth, nh = el.clientHeight;
      if (nw < 20 || nh < 20) return false;
      const ndpr = Math.min(perf() ? 1.5 : 2.5, root.devicePixelRatio || 1);
      if (nw !== w || nh !== h || ndpr !== dpr) {
        w = nw; h = nh; dpr = ndpr;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      const top = self.pad.top || 0, bottom = self.pad.bottom || 0;
      const avail = Math.max(120, h - top - bottom);
      cx = w / 2; cy = top + avail / 2;
      // 首頁：地球直徑約手機寬度 80%；完整地圖：在搜尋列與下方列表之間放一顆完整的球
      r0 = self.summary ? Math.min(w * 0.42, h * 0.45) : Math.min(w * 0.44, avail * 0.47);
      r0 = Math.max(70, r0);
      return true;
    }
    self.setPadding = (p) => { self.pad = Object.assign({ top: 0, bottom: 0 }, p); layout(); request(); };
    self.setSummary = (b) => { self.summary = !!b; canvas.style.touchAction = self.summary ? 'pan-y' : 'none'; k = clamp(k, ...range()); layout(); request(); };

    function request(isFast) {
      if (isFast) { fast = true; clearTimeout(idleT); idleT = setTimeout(() => { fast = false; request(); }, 160); }
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = null; draw(); });
    }
    self.redraw = () => request();
    self.refreshTheme = () => { T = readTheme(); request(); };

    /* ── 資料 ── */
    self.setData = function (rows, cfg, travel) {
      self.rows = rows || []; self.cfg = cfg; self.travel = travel || {};
      self.isoToCountry = {}; self.levelIso = {};
      for (const c of cfg.countries) if (c.iso) { self.isoToCountry[c.iso] = c.id; self.levelIso[c.iso] = (self.travel[c.id] || {}).level || 0; }
      if (!self.userMoved && !anim) { const v = self.homeView(); lon = v[0]; lat = v[1]; }
      request();
    };
    function position(p) {
      if (TM.hasCoords(p)) return { lat: p.latitude, lng: p.longitude, approx: false };
      const cfg = self.cfg; if (!cfg) return null;
      for (const key of ['tourismId', 'adminId', 'cityId', 'regionId']) {
        const n = p[key] && cfg.nodes[p[key]];
        if (n && typeof n.lat === 'number') return { lat: n.lat, lng: n.lng, approx: true, node: n };
      }
      return null; // 只有國家或沒有位置：不放在地球上（不假造位置）
    }
    self.position = position;
    self.setDests = (list) => { self.dests = list || []; request(); };
    const fine = () => !self.summary && k >= 1.7;
    self.tier = () => (fine() ? 'area' : 'city');
    self.getK = () => k;
    self.kRange = range;

    /** 地點依城市（放大後依區域）分組成標記 */
    function groups() {
      const cfg = self.cfg; if (!cfg) return [];
      const out = {};
      for (const r of self.rows) {
        const p = r.place;
        const gid = fine() ? (p.tourismId || p.adminId || p.cityId || p.regionId) : (p.cityId || p.regionId);
        if (!gid) continue;
        const n = cfg.nodes[gid];
        let g = out[gid];
        if (!g) {
          g = out[gid] = { id: gid, name: n ? (n.label || n.name) : gid, n: 0, visited: 0, fav: 0, lat: null, lng: null, pts: [] };
          if (n && typeof n.lat === 'number') { g.lat = n.lat; g.lng = n.lng; }
        }
        g.n++; if (r.sum && r.sum.visits && r.sum.visits.length) g.visited++; if (p.favorite) g.fav++;
        if (g.lat == null) { const pos = position(p); if (pos) g.pts.push(pos); }
        if (self.selected === p.id) g.hasSel = true;
      }
      // 旅行的目的地（就算還沒有記錄地點，也是足跡）
      for (const d of self.dests || []) {
        const n = cfg.nodes[d.id]; if (!n || typeof n.lat !== 'number') continue;
        const g = out[d.id] || (out[d.id] = { id: d.id, name: n.label || n.name, n: 0, visited: 0, fav: 0, lat: n.lat, lng: n.lng, pts: [] });
        g.trips = d.trips; if (d.trips) g.visited = Math.max(g.visited, 1); if (d.upcoming) g.upcoming = true;
      }
      return Object.values(out).map((g) => {
        if (g.lat == null && g.pts.length) { g.lat = g.pts.reduce((s, x) => s + x.lat, 0) / g.pts.length; g.lng = g.pts.reduce((s, x) => s + x.lng, 0) / g.pts.length; }
        return g;
      }).filter((g) => g.lat != null);
    }

    /** 標記是否屬於目前選取的地區（選「沖繩」→ 那霸、石垣島的標記都亮起） */
    function under(id, sel) {
      if (!sel || !self.cfg) return false;
      let n = self.cfg.nodes[id], g = 0;
      while (n && g++ < 10) { if (n.id === sel) return true; n = n.parent ? self.cfg.nodes[n.parent] : null; }
      return false;
    }
    /** 平常畫面：沒去過的國家用低解析國界；去過的國家（與低解析缺少的小國）才用細的國界 → 好看又省效能 */
    let mixKey = null, mixList = null;
    mixKeyReset = ((prev) => () => { prev(); mixKey = null; })(mixKeyReset);
    function mixed() {
      if (!W || !W.hi) return W ? W.lo : [];
      const key = JSON.stringify(self.levelIso);
      if (key === mixKey && mixList) return mixList;
      const loIds = new Set(W.lo.map((f) => f.id));
      const fine = new Set(W.hi.filter((f) => self.levelIso[f.id] || !loIds.has(f.id)).map((f) => f.id));
      mixList = W.lo.filter((f) => !fine.has(f.id)).concat(W.hi.filter((f) => fine.has(f.id)));
      mixKey = key; return mixList;
    }
    /* ── 繪製 ── */
    function draw() {
      if (!layout()) return;
      self.drawCount++;
      const tStart = performance.now();
      const R = r0 * k;
      proj.scale(R).translate([cx, cy]).rotate([-lon, -lat, 0]);
      proj.clipExtent(k > 4 ? [[-30, -30], [w + 30, h + 30]] : null);
      const viewRad = Math.min(Math.PI / 2, Math.asin(Math.min(1, Math.hypot(w, h) / 2 / R)) + 0.02);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const center = [lon, lat];
      // 陰影＋海洋（球體）
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI);
      if (!perf()) { ctx.shadowColor = T.shadow; ctx.shadowBlur = R * 0.16; ctx.shadowOffsetY = R * 0.06; }
      ctx.fillStyle = T.sea; ctx.fill();
      ctx.restore();
      // 球體處理依主題：平塗（韓、瑞、日、法）／漸層立體（其他）
      const flat = ['alpine', 'hairline', 'mediterranean', 'color'].includes(T.mapStyle);
      if (flat) { ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = T.sea; ctx.fill(); }
      else { const sea = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.05, cx, cy, R); sea.addColorStop(0, T.seaHi); sea.addColorStop(1, T.sea); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = sea; ctx.fill(); }
      // 經緯線：瑞士＝每 15° 黑色細格線、日本＝每 10° 極淡、英國＝虛線古地圖格線、台灣＝每 30° 主線；美、韓、法、義＝不畫（版面乾淨）
      const GR = { alpine: [15, 'rgba(27,28,30,.16)', 0.5, null], hairline: [10, 'rgba(0,0,0,.09)', 0.5, null], antique: [10, 'rgba(107,86,64,.35)', 0.6, [2, 3]], wayfinding: [30, 'rgba(43,47,51,.30)', 0.8, null], mediterranean: [20, 'rgba(31,58,110,.20)', 0.6, [4, 4]], coastal: [30, 'rgba(255,255,255,.55)', 0.7, null], atlas: [10, T.grat, 0.6, null] }[T.mapStyle];
      if (GR && (!perf() || !fast) && k < 40) { ctx.beginPath(); path(GR[0] === 10 ? graticule : d3.geoGraticule().step([GR[0], GR[0]])()); ctx.strokeStyle = GR[1]; ctx.lineWidth = GR[2]; if (GR[3]) ctx.setLineDash(GR[3]); ctx.stroke(); ctx.setLineDash([]); }
      // 國家：依旅行次數分級，同一色階一次填滿
      if (W) {
        const feats = fast || perf() ? W.lo : mixed();
        const vis = feats.filter((f) => d3.geoDistance(f.c, center) - f.rad < viewRad + 0.05);
        const lvOf = (f) => self.levelIso[f.id] || 0;
        ctx.lineJoin = 'round';
        for (let lv = 0; lv <= 5; lv++) {
          ctx.beginPath();
          let any = false;
          for (const f of vis) if (lvOf(f) === lv) { path(f); any = true; }
          if (!any) continue;
          ctx.fillStyle = T.levels[lv]; ctx.fill();
          ctx.strokeStyle = T.border; ctx.lineWidth = (lv ? 0.7 : 0.5) * (T.bw / 0.6); ctx.stroke();
        }
        if (self.selCountry && W.byId[self.selCountry]) {
          ctx.beginPath(); path(W.byId[self.selCountry]);
          ctx.strokeStyle = T.mapStyle === 'alpine' ? T.primary : T.primaryDark; ctx.lineWidth = T.mapStyle === 'hairline' ? 0.8 : T.mapStyle === 'route' ? 3 : 2; ctx.stroke();
        }
      }
      if (k < 4) drawRim(R);
      if (k > 3) drawTreatment(R, center);
      // 球體明暗：左上受光、邊緣變暗，旋轉時國家跟著球面弧度變形
      const sh = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.02, cx, cy, R * 1.0);
      const hiA = T.dark ? 0.08 : 0.3;
      sh.addColorStop(0, 'rgba(255,255,255,' + hiA + ')'); sh.addColorStop(0.35, 'rgba(255,255,255,' + hiA / 5 + ')');
      sh.addColorStop(0.75, 'rgba(0,0,0,0.04)'); sh.addColorStop(1, T.dark ? 'rgba(0,0,0,0.45)' : 'rgba(10,20,30,0.26)');
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = sh; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.stroke();

      drawLabelsAndMarkers(R, center);
      const cost = performance.now() - tStart;
      if (cost > 28) slow++; else if (slow > 0 && cost < 10) slow -= 0.25;
      if (pulse && performance.now() - pulse < 1800) request();
    }

    /** 世界層級的球體外框：每個主題自己的地圖框語言 */
    function drawRim(R) {
      const st = T.mapStyle; const ring = (r, wdt, col, dash) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.lineWidth = wdt; ctx.strokeStyle = col; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]); };
      if (st === 'alpine') { ring(R, 1, T.text); // 瑞士：精準細框＋每 15° 刻度（北方紅色長刻度）
        for (let a = 0; a < 360; a += 15) { const t = (a - 90) * Math.PI / 180, L = a % 90 === 0 ? 9 : 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(t) * R, cy + Math.sin(t) * R); ctx.lineTo(cx + Math.cos(t) * (R + L), cy + Math.sin(t) * (R + L)); ctx.lineWidth = a === 0 ? 2 : 0.8; ctx.strokeStyle = a === 0 ? T.primary : T.text; ctx.stroke(); } }
      else if (st === 'antique') { ring(R, 1, T.text); ring(R + 4, 0.6, T.text); } // 英國：雙線圓框
      else if (st === 'route') { ring(R, 3, T.text); } // 美國：粗黑外框（地圖冊）
      else if (st === 'seoul') { ring(R, 0.8, T.text); ctx.beginPath(); ctx.arc(cx, cy, R + 6, -Math.PI * 0.42, -Math.PI * 0.12); ctx.lineWidth = 3; ctx.strokeStyle = T.info; ctx.stroke(); ctx.fillStyle = T.primary; ctx.fillRect(cx + R * 0.78, cy - R * 0.98, 9, 9); } // 韓國：細框＋現代藍短弧＋櫻桃小方塊（雜誌圖解）
      else if (st === 'hairline') { ring(R, 0.6, T.text); ring(R + 10, 0.4, T.text, [1, 3]); } // 日本：細線＋點線外圈（檔案圖）
      else if (st === 'wayfinding') { ring(R, 2, T.primary); } // 台灣：路線色外框
      else if (st === 'editorial') { ring(R, 0.6, T.text); } // 法、義：細線
      else if (st === 'tropical') { ring(R, 2.5, T.primary); ring(R + 5, 2.5, T.accent); } // 泰國：番茄紅＋芒果黃雙色外框（色帶）
      else if (st === 'mediterranean') { ring(R, 1, T.text); ctx.beginPath(); ctx.arc(cx, cy, R + 7, Math.PI * 1.1, Math.PI * 1.9); ctx.lineWidth = 5; ctx.strokeStyle = T.accent; ctx.stroke(); } // 西班牙：細線＋上方一道柑橘色弧（建築拱）
      else if (st === 'coastal') { ring(R + 6, 12, 'rgba(46,140,170,.16)'); ring(R, 1.2, T.primary); } // 澳洲：外圈淡藍「海岸帶」＋海洋藍線
      else if (st === 'color') { ring(R, 6, T.primary); ring(R + 6, 6, T.accent); ring(R + 12, 3, T.info); } // 墨西哥：三道色塊環
    }
    /** 主題的地圖處理：只在放大到國家以後畫，世界層級保持乾淨 */
    function drawTreatment(R, center) {
      const st = T.mapStyle;
      if (st === 'alpine' || st === 'hairline') {
        // 經緯格線＋邊緣座標刻度（瑞士：每 1°、黑色、標座標；日本：每 1°、極淡、不標字）
        const step = k > 60 ? 0.25 : k > 15 ? 1 : 5;
        const g = d3.geoGraticule().step([step, step]).extent([[lon - 40, lat - 30], [lon + 40, lat + 30]])();
        ctx.beginPath(); path(g); ctx.strokeStyle = st === 'alpine' ? 'rgba(27,28,30,.2)' : 'rgba(0,0,0,.07)'; ctx.lineWidth = st === 'alpine' ? 0.6 : 0.5; ctx.stroke();
        if (st === 'alpine') {
          ctx.fillStyle = T.text; ctx.font = '600 9px ' + T.metaFont; ctx.textBaseline = 'top';
          const inv = proj.invert;
          for (let x = 40; x < w - 20; x += 80) { const ll = inv([x, 4]); if (ll) ctx.fillText(Math.abs(ll[0]).toFixed(step < 1 ? 2 : 1) + '°' + (ll[0] >= 0 ? 'E' : 'W'), x, (self.pad && self.pad.top) ? self.pad.top + 2 : 4); }
          ctx.textBaseline = 'middle';
          for (let y = 140; y < h - 40; y += 90) { const ll = inv([4, y]); if (ll) ctx.fillText(Math.abs(ll[1]).toFixed(step < 1 ? 2 : 1) + '°' + (ll[1] >= 0 ? 'N' : 'S'), 4, y); }
        }
      }
      if (st === 'antique') {
        // 英國：古地圖式的淡褐經緯線
        const g = d3.geoGraticule().step(k > 15 ? [1, 1] : [5, 5]).extent([[lon - 40, lat - 30], [lon + 40, lat + 30]])();
        ctx.beginPath(); path(g); ctx.strokeStyle = 'rgba(107,86,64,.28)'; ctx.lineWidth = 0.5; ctx.setLineDash([2, 2]); ctx.stroke(); ctx.setLineDash([]);
      }
      if (['route', 'tropical', 'mediterranean', 'coastal', 'color'].includes(st)) {
        // 路線：美國＝虛線公路；泰國＝圓點；西班牙＝實線（路線是版面元素）；澳洲＝細虛線步道；墨西哥＝粗色帶
        const RS = { route: [[7, 5], T.primary, 2.4], tropical: [[1, 5], T.primary, 3.2], mediterranean: [null, T.primaryDark, 2.2], coastal: [[3, 4], T.primary, 1.6], color: [null, T.accent, 4.5] }[st];
        // 公路旅行：我的足跡依第一次造訪的日期連成路線（只有真的造訪過的地點）
        const fv = (r) => { const v = r.sum && r.sum.visits; return v && v.length ? v[v.length - 1].visitDate || '' : ''; };
        const pts = (self.rows || []).filter((r) => r.place && fv(r) && typeof r.place.latitude === 'number' && (!self.mapCountry || r.place.countryId === self.mapCountry)).sort((a, b) => (fv(a) < fv(b) ? -1 : 1)).map((r) => [+r.place.longitude, +r.place.latitude]);
        if (pts.length >= 2) { ctx.beginPath(); path({ type: 'LineString', coordinates: pts }); if (RS[0]) ctx.setLineDash(RS[0]); ctx.lineCap = 'round'; ctx.strokeStyle = RS[1]; ctx.lineWidth = RS[2]; ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'butt'; }
      }
    }
    function drawLabelsAndMarkers(R, center) {
      const placed = [];
      const free = (x, y, ww, hh) => !placed.some((b) => x < b.x + b.w && x + ww > b.x && y < b.y + b.h && y + hh > b.y);
      const facing = (lng, lt) => Math.cos(d3.geoDistance([lng, lt], center));
      const font = (sz, wt) => (wt || 500) + ' ' + sz + 'px ' + (T.mapStyle === 'atlas' ? T.font : T.labelFont);
      const halo = (txt, x, y, color, sz, wt) => {
        ctx.font = font(sz, wt); ctx.lineWidth = 3; ctx.strokeStyle = T.surface; ctx.lineJoin = 'round';
        ctx.strokeText(txt, x, y); ctx.fillStyle = color; ctx.fillText(txt, x, y);
      };
      self.hits = [];
      // 1) 城市標記（貼在球面上，背面不顯示，接近邊緣淡出）
      const ppk = R / EARTH_KM; self.ppk = ppk;
      let gs = (ppk >= 6 ? [] : groups()).map((g) => { const f = facing(g.lng, g.lat); return Object.assign(g, { f }); }).filter((g) => g.f > 0.06);
      gs.forEach((g) => { const p = proj([g.lng, g.lat]); g.x = p[0]; g.y = p[1]; });
      // 畫面上靠得太近的城市合併成一個標記（例如京都＋大阪），點開再選
      gs.sort((a, b) => b.n - a.n);
      const merged = [];
      for (const g of gs) {
        const m = merged.find((x) => Math.hypot(x.x - g.x, x.y - g.y) < 15);
        if (m) { m.members.push(g); m.n += g.n; m.visited += g.visited; m.fav += g.fav; m.trips = (m.trips || 0) + (g.trips || 0); m.hasSel = m.hasSel || g.hasSel; m.sel = m.sel || under(g.id, self.selNode); }
        else merged.push(Object.assign({}, g, { members: [g], sel: under(g.id, self.selNode) }));
      }
      ctx.textBaseline = 'middle';
      const now = performance.now();
      // 標記本身先佔位，標籤後放（避免文字蓋住標記）
      for (const m of merged) { const rr = 4 + Math.min(5, Math.sqrt(m.n + (m.trips || 0)) * 1.1); m.r = rr; placed.push({ x: m.x - rr, y: m.y - rr, w: rr * 2, h: rr * 2 }); }
      // 2) 城市名稱先佔位（城市比國家名稱重要）
      ctx.font = font(11.5, 600);
      for (const m of [...merged].sort((a, b) => b.n - a.n)) {
        const label = m.members.length > 1 ? m.members[0].name + ' +' + (m.members.length - 1) : m.name;
        const tw = ctx.measureText(label).width;
        let lx = m.x + m.r + 4; const ly = m.y - 7;
        if (!free(lx, ly, tw, 14)) { lx = m.x - m.r - 4 - tw; if (!free(lx, ly, tw, 14)) lx = null; }
        if (lx == null && (m.sel || m.hasSel)) lx = m.x + m.r + 4;
        m.label = label; m.lx = lx;
        if (lx != null) placed.push({ x: lx, y: ly, w: tw, h: 14 });
      }
      // 選取但沒有資料的目的地，先替它的名稱佔位
      if (self.selNode && self.cfg && !merged.some((m) => m.sel)) {
        const n = self.cfg.nodes[self.selNode];
        if (n && n.level !== 'country' && typeof n.lat === 'number' && facing(n.lng, n.lat) > 0.06) { const p = proj([n.lng, n.lat]); ctx.font = font(12.5, 700); placed.push({ x: p[0] - 9, y: p[1] - 10, w: 24 + ctx.measureText(n.label || n.name).width, h: 20 }); }
      }
      // 2b) 國家名稱：去過的國家優先，其他只顯示面積夠大的（小而淡，不搶標記）
      if (W) {
        const cands = detail().filter((f) => f.id && (self.levelIso[f.id] || (f.rad * R > 34 && f.area > 0.002)));
        cands.sort((a, b) => (self.levelIso[b.id] || 0) - (self.levelIso[a.id] || 0) || b.area - a.area);
        let n = 0;
        for (const f of cands) {
          if (n > 26) break;
          const meta = TM.META_BY_NUM && TM.META_BY_NUM[f.id];
          if (!f.anchor) f.anchor = meta && meta.lat != null && d3.geoContains(f, [meta.lng, meta.lat]) ? [meta.lng, meta.lat] : f.c; // 只算一次
          const ll = f.anchor;
          const fc = facing(ll[0], ll[1]); if (fc < 0.35) continue;
          const name = meta ? meta.zh : (f.properties && f.properties.name) || '';
          if (!name) continue;
          const lv = self.levelIso[f.id] || 0;
          const sz = lv ? 11.5 : 10;
          ctx.font = font(sz, lv ? 700 : 500);
          const tw = ctx.measureText(name).width;
          const p = proj(ll); const x = p[0] - tw / 2, y = p[1] - sz / 2 - 1;
          if (!free(x - 2, y - 1, tw + 4, sz + 3)) continue;
          placed.push({ x: x - 2, y: y - 1, w: tw + 4, h: sz + 3 });
          ctx.globalAlpha = clamp((fc - 0.35) / 0.25, 0, 1) * (lv ? 1 : 0.85);
          ctx.textAlign = 'left';
          halo(name, x, p[1], lv ? T.text : T.textMuted, sz, lv ? 700 : 500);
          ctx.globalAlpha = 1; n++;
        }
      }
      // 3) 畫標記與城市名稱
      merged.sort((a, b) => a.n - b.n);
      for (const m of merged) {
        const a = clamp((m.f - 0.06) / 0.22, 0, 1);
        ctx.globalAlpha = a;
        const sel = m.sel || m.hasSel;
        const color = sel ? T.primaryDark : self.searchMode ? T.info : m.visited ? T.primary : T.accent;
        if (sel && pulse && now - pulse < 1800) {
          const t = ((now - pulse) % 900) / 900;
          ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 4 + t * 14, 0, 2 * Math.PI);
          ctx.strokeStyle = color; ctx.globalAlpha = a * (1 - t); ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = a;
        }
        const rr = m.r + (sel ? 2 : 0), MS = T.mapStyle;
        ctx.beginPath();
        if (MS === 'alpine') ctx.rect(m.x - rr, m.y - rr, rr * 2, rr * 2); // 瑞士：紅色方點
        else if (MS === 'route') { ctx.moveTo(m.x - rr, m.y - rr); ctx.lineTo(m.x + rr, m.y - rr); ctx.lineTo(m.x + rr, m.y + rr * 0.3); ctx.quadraticCurveTo(m.x, m.y + rr * 1.4, m.x - rr, m.y + rr * 0.3); ctx.closePath(); } // 美國：盾牌
        else if (MS === 'hairline') { ctx.arc(m.x, m.y, rr * 0.75, 0, 2 * Math.PI); } // 日本：小點
        else if (MS === 'mediterranean') { ctx.moveTo(m.x - rr, m.y + rr); ctx.lineTo(m.x - rr, m.y); ctx.arc(m.x, m.y, rr, Math.PI, 0); ctx.lineTo(m.x + rr, m.y + rr); ctx.closePath(); } // 西班牙：拱形
        else if (MS === 'coastal') { ctx.moveTo(m.x, m.y - rr * 1.2); ctx.lineTo(m.x + rr * 1.1, m.y + rr * 0.8); ctx.lineTo(m.x - rr * 1.1, m.y + rr * 0.8); ctx.closePath(); } // 澳洲：步道三角標
        else if (MS === 'color') { ctx.moveTo(m.x, m.y - rr * 1.25); ctx.lineTo(m.x + rr * 1.25, m.y); ctx.lineTo(m.x, m.y + rr * 1.25); ctx.lineTo(m.x - rr * 1.25, m.y); ctx.closePath(); } // 墨西哥：菱形色塊
        else ctx.arc(m.x, m.y, rr, 0, 2 * Math.PI);
        ctx.fillStyle = MS === 'alpine' ? (sel ? T.text : T.primary) : MS === 'seoul' ? (sel ? T.primary : T.info) : color; ctx.fill(); ctx.lineWidth = MS === 'hairline' ? 1 : 2; ctx.strokeStyle = T.surface; ctx.stroke();
        if (MS === 'antique' || MS === 'hairline') { ctx.beginPath(); ctx.arc(m.x, m.y, rr + 3.5, 0, 2 * Math.PI); ctx.lineWidth = 0.8; ctx.strokeStyle = color; ctx.stroke(); } // 英、日：外圈
        if (MS === 'tropical') { ctx.beginPath(); ctx.arc(m.x, m.y, rr + 3, 0, 2 * Math.PI); ctx.lineWidth = 2.5; ctx.strokeStyle = T.accent; ctx.stroke(); } // 泰國：芒果黃外圈
        if (m.fav) { ctx.beginPath(); ctx.arc(m.x + m.r * 0.8, m.y - m.r * 0.8, 2.6, 0, 2 * Math.PI); ctx.fillStyle = T.favorite; ctx.fill(); }
        if (m.lx != null) { ctx.textAlign = 'left'; halo(m.label, m.lx, m.y, sel ? T.primaryDark : T.text, 11.5, sel ? 700 : 600); }
        ctx.globalAlpha = 1;
        if (a > 0.4) self.hits.push({ x: m.x, y: m.y, r: m.r, ids: m.members.map((g) => g.id) });
      }
      // 3b) 選取的目的地還沒有任何資料（例如搜尋「京都」但還沒去過）：也在球面上亮一個標記
      if (self.selNode && self.cfg && !merged.some((m) => m.sel)) {
        const n = self.cfg.nodes[self.selNode];
        if (n && n.level !== 'country' && typeof n.lat === 'number' && facing(n.lng, n.lat) > 0.06) {
          const p = proj([n.lng, n.lat]);
          if (pulse && now - pulse < 1800) { const t = ((now - pulse) % 900) / 900; ctx.beginPath(); ctx.arc(p[0], p[1], 7 + t * 16, 0, 2 * Math.PI); ctx.strokeStyle = T.primaryDark; ctx.globalAlpha = 1 - t; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1; }
          ctx.beginPath(); ctx.arc(p[0], p[1], 6.5, 0, 2 * Math.PI); ctx.fillStyle = T.surface; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = T.primaryDark; ctx.stroke();
          ctx.textAlign = 'left'; halo(n.label || n.name, p[0] + 11, p[1], T.primaryDark, 12.5, 700);
          self.hits.push({ x: p[0], y: p[1], r: 7, ids: [n.id] });
        }
      }
      drawEntities(R, center, ppk, placed, facing, halo);
      // 4) 目前選取的地點（搜尋 → 地圖）
      if (self.selected && self.cfg) {
        const r = self.rows.find((x) => x.place.id === self.selected) || (self.extraPlace && self.extraPlace.id === self.selected ? { place: self.extraPlace } : null);
        const pos = r && position(r.place);
        if (pos && facing(pos.lng, pos.lat) > 0.06) {
          const p = proj([pos.lng, pos.lat]);
          const t = pulse ? ((now - pulse) % 900) / 900 : 1;
          if (pulse && now - pulse < 1800) { ctx.beginPath(); ctx.arc(p[0], p[1], 7 + t * 16, 0, 2 * Math.PI); ctx.strokeStyle = T.primaryDark; ctx.globalAlpha = 1 - t; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1; }
          ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 2 * Math.PI); ctx.fillStyle = T.primaryDark; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = T.surface; ctx.stroke();
          ctx.textAlign = 'center'; halo(r.place.name, p[0], p[1] - 17, T.primaryDark, 12.5, 700);
        }
      }
      ctx.textAlign = 'left';
    }


    /* ── LOD 實體圖層：遠看國家／城市；靠近看地區・商圈；更近看景點・夜市；再近看商家；最近看我的收藏與足跡 ──
     * 依「每公里幾個像素」(ppk) 決定顯示哪一層；只畫面向使用者的半球（背面不顯示）、畫面內的、不互相重疊的標記 */
    self.ents = [];
    self.setEntities = (list) => { self.ents = (list || []).filter((x) => typeof x.lat === 'number' && typeof x.lng === 'number'); request(); };
    const TIER = { area: 0.8, shopping_district: 0.8, night_market: 4, attraction: 4, market: 5, shopping_mall: 5, transport: 5, hotel: 8, restaurant: 12, business: 12, branch: 12, place: 12, mine: 5 };
    const PRI = { mine: 9, night_market: 7, attraction: 6, shopping_district: 5, market: 4, shopping_mall: 4, transport: 3, area: 3, hotel: 2, restaurant: 2, business: 2, branch: 2, place: 1 };
    self.tierFor = (t) => TIER[t] || 12;
    function glyph(t, x, y, s, fill, ring) {
      ctx.beginPath();
      if (t === 'attraction') { ctx.moveTo(x, y - s * 1.15); ctx.lineTo(x + s, y + s * 0.75); ctx.lineTo(x - s, y + s * 0.75); ctx.closePath(); }
      else if (t === 'shopping_district') { const r = s * 1.05; ctx.rect(x - r, y - r, r * 2, r * 2); }
      else if (t === 'area') { ctx.arc(x, y, s * 1.2, 0, 2 * Math.PI); ctx.setLineDash([2.5, 2]); ctx.lineWidth = 1.6; ctx.strokeStyle = fill; ctx.stroke(); ctx.setLineDash([]); return; }
      else if (t === 'night_market') { ctx.arc(x, y, s * 1.1, 0.35 * Math.PI, 1.65 * Math.PI, false); ctx.arc(x + s * 0.55, y - s * 0.1, s * 0.85, 1.55 * Math.PI, 0.45 * Math.PI, true); ctx.closePath(); }
      else if (t === 'hotel') { ctx.moveTo(x, y - s * 1.2); ctx.lineTo(x + s, y - s * 0.2); ctx.lineTo(x + s, y + s); ctx.lineTo(x - s, y + s); ctx.lineTo(x - s, y - s * 0.2); ctx.closePath(); }
      else if (t === 'market') { ctx.moveTo(x, y - s * 1.2); ctx.lineTo(x + s * 1.1, y); ctx.lineTo(x, y + s * 1.2); ctx.lineTo(x - s * 1.1, y); ctx.closePath(); }
      else if (t === 'transport') { ctx.arc(x, y, s, 0, 2 * Math.PI); }
      else if (t === 'mine') { ctx.arc(x, y, s * 1.25, 0, 2 * Math.PI); }
      else { const r = s * 0.95; ctx.rect(x - r, y - r * 0.7, r * 2, r * 1.7); }
      ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = ring || 1.6; ctx.strokeStyle = T.surface; ctx.stroke();
      if (t === 'shopping_district') { ctx.beginPath(); ctx.moveTo(x, y - s * 0.7); ctx.lineTo(x, y + s * 0.7); ctx.moveTo(x - s * 0.7, y); ctx.lineTo(x + s * 0.7, y); ctx.strokeStyle = T.surface; ctx.lineWidth = 1.1; ctx.stroke(); }
      if (t === 'transport') { ctx.beginPath(); ctx.moveTo(x - s * 0.6, y); ctx.lineTo(x + s * 0.6, y); ctx.strokeStyle = T.surface; ctx.lineWidth = 1.4; ctx.stroke(); }
      if (['business', 'branch', 'restaurant', 'place', 'shopping_mall'].includes(t)) { ctx.beginPath(); ctx.moveTo(x - s * 0.95, y - s * 0.25); ctx.lineTo(x + s * 0.95, y - s * 0.25); ctx.strokeStyle = T.surface; ctx.lineWidth = 1.1; ctx.stroke(); }
    }
    function drawEntities(R, center, ppk, placed, facing, halo) {
      self.lastEnts = [];
      if (self.summary || ppk < 0.8 || !self.ents.length) return;
      const color = (e) => (e.kind === 'mine' ? (e.visited ? T.primary : T.accent) : e.type === 'night_market' ? T.accent : e.type === 'attraction' ? T.primaryDark : e.type === 'shopping_district' || e.type === 'area' ? T.info : T.textMuted);
      const cands = [];
      for (const e of self.ents) {
        const tierType = e.kind === 'mine' ? 'mine' : e.type;
        if (ppk < (TIER[tierType] || 12)) continue;
        const f = facing(e.lng, e.lat); if (f <= 0.06) continue; // 背面不顯示
        const p = proj([e.lng, e.lat]); if (!p || p[0] < -10 || p[1] < -10 || p[0] > w + 10 || p[1] > h + 10) continue;
        cands.push({ e, x: p[0], y: p[1], f, pri: (PRI[tierType] || 1) + (e.fav ? 2 : 0) + (e.visited ? 1 : 0) + (e.recommended ? 0.5 : 0) + (self.selEnt === e.id ? 20 : 0) });
      }
      cands.sort((a, b) => b.pri - a.pri);
      const cap = perf() ? 45 : 80; let n = 0;
      const free = (x, y, ww, hh) => !placed.some((b) => x < b.x + b.w && x + ww > b.x && y < b.y + b.h && y + hh > b.y);
      const drawn = [];
      for (const c of cands) {
        if (n >= cap) break;
        const s = c.e.kind === 'mine' ? 5.2 : ppk > 20 ? 5 : 4.2;
        if (!free(c.x - s - 1, c.y - s - 1, s * 2 + 2, s * 2 + 2) && c.e.kind !== 'mine') continue;
        placed.push({ x: c.x - s - 1, y: c.y - s - 1, w: s * 2 + 2, h: s * 2 + 2 });
        drawn.push(Object.assign(c, { s })); n++;
      }
      ctx.textBaseline = 'middle';
      for (const c of drawn) {
        const a = clamp((c.f - 0.06) / 0.22, 0, 1); ctx.globalAlpha = a;
        const t = c.e.kind === 'mine' ? 'mine' : c.e.type;
        const sel = self.selEnt === c.e.id;
        glyph(t, c.x, c.y, c.s + (sel ? 1.5 : 0), sel ? T.primaryDark : color(c.e), c.e.kind === 'mine' ? 2.4 : 1.6);
        if (c.e.fav) { ctx.beginPath(); ctx.arc(c.x + c.s, c.y - c.s, 2.6, 0, 2 * Math.PI); ctx.fillStyle = T.favorite; ctx.fill(); }
        if (c.e.items) { ctx.beginPath(); ctx.rect(c.x - c.s - 3, c.y - c.s - 3, 4, 4); ctx.fillStyle = T.info; ctx.fill(); }
        // 名稱：放大到看得清楚、且不撞到別的文字才畫
        if (ppk >= 2 || c.e.kind === 'mine' || sel) {
          ctx.font = (sel || c.e.kind === 'mine' ? 700 : 500) + ' 11px ' + T.font; const tw = ctx.measureText(c.e.name).width;
          const lx = c.x + c.s + 4, ly = c.y - 7;
          if (sel || free(lx, ly, tw, 14)) { placed.push({ x: lx, y: ly, w: tw, h: 14 }); ctx.textAlign = 'left'; halo(c.e.name, lx, c.y, sel ? T.primaryDark : c.e.kind === 'mine' ? T.text : T.textMuted, 11, sel || c.e.kind === 'mine' ? 700 : 500); }
        }
        ctx.globalAlpha = 1;
        if (a > 0.4) self.hits.push({ x: c.x, y: c.y, r: c.s + 2, ent: c.e, ids: [c.e.id] });
        self.lastEnts.push(c.e.id);
      }
    }
    self.kForPpk = (ppk) => (ppk * EARTH_KM) / Math.max(70, r0);

    /* ── 旋轉／縮放 ── */
    function rotateBy(dx, dy) {
      const R = r0 * k;
      lon = wrap(lon - (dx / R) * DEG);
      const nl = lat + (dy / R) * DEG;
      lat = clamp(nl, ...latRange());
      return nl === lat;
    }
    function latRange() { return k > 3 ? [-70, 76] : [LAT_MIN, LAT_MAX]; }
    function setK(nk) { const [a, b] = range(); const old = k; k = clamp(nk, a, b); if (self.mapCountry && self.countryK && k < Math.max(self.countryK * 0.65, range()[0] * 1.02)) { self.mapCountry = null; self.selCountry = null; self.countryK = null; } if (k !== old) { opts.onZoom && opts.onZoom(k, self.tier()); } }
    self.zoomBy = (f) => { stopAll(); animateTo(lon, lat, clamp(k * f, ...range()), 320); self.userMoved = true; };
    function stopAll() { if (anim) { cancelAnimationFrame(anim.raf); anim = null; } if (inertia) { cancelAnimationFrame(inertia.raf); inertia = null; } }

    /** 平滑旋轉到目標（沿大圓轉過去；距離遠時中途稍微拉遠，像真的把地球轉過去） */
    function animateTo(tLon, tLat, tk, dur, done) {
      stopAll();
      tk = clamp(tk, ...range()); tLat = clamp(tLat, ...(tk > 3 ? [-70, 76] : [LAT_MIN, LAT_MAX]));
      if (!layout() || dur === 0) { lon = wrap(tLon); lat = tLat; setK(tk); request(); done && done(); return; }
      const from = [lon, lat], to = [tLon, tLat];
      const dist = d3.geoDistance(from, to);
      const interp = d3.geoInterpolate(from, to);
      const k0 = k, dip = Math.min(0.28, (dist / Math.PI) * 0.6);
      dur = dur || clamp(550 + 900 * (dist / Math.PI) + Math.abs(tk - k0) * 160, 500, 1500);
      const t0 = performance.now();
      anim = { raf: 0 };
      const step = () => {
        const t = clamp((performance.now() - t0) / dur, 0, 1), e = ease(t);
        const p = interp(e); lon = wrap(p[0]); lat = clamp(p[1], -70, 76);
        const kk = (k0 + (tk - k0) * e) * (1 - dip * Math.sin(Math.PI * e));
        k = Math.max(0.8, kk);
        fast = t < 1; draw();
        if (t < 1) anim.raf = requestAnimationFrame(step);
        else { anim = null; setK(tk); fast = false; request(); done && done(); }
      };
      anim.raf = requestAnimationFrame(step);
    }
    self.animateTo = animateTo;

    /* ── 手勢：拖曳旋轉、慣性、雙指縮放、點擊 ── */
    const pts = new Map();
    let down = null, last = null, vel = { x: 0, y: 0 }, pinch = null;
    const local = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const onSphere = (p) => Math.hypot(p.x - cx, p.y - cy) <= r0 * k + 6;
    // 首頁：手指放在球上＝轉地球；放在球外＝正常捲動頁面（避免想往下滑卻一直轉地球）
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0]; if (!t) return;
      const b = canvas.getBoundingClientRect();
      if (onSphere({ x: t.clientX - b.left, y: t.clientY - b.top }) || !self.summary || e.touches.length > 1) { if (e.cancelable) e.preventDefault(); }
    }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      if (self.summary && e.pointerType !== 'mouse' && !onSphere(local(e))) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const p = local(e); pts.set(e.pointerId, p);
      stopAll(); // 再次觸碰：停止慣性
      if (pts.size === 1) { down = { x: p.x, y: p.y, t: performance.now(), moved: false }; last = { x: p.x, y: p.y, t: performance.now() }; vel = { x: 0, y: 0 }; }
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k0: k }; if (down) down.moved = true; }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = local(e); pts.set(e.pointerId, p);
      if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()]; setK(pinch.k0 * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); self.userMoved = true; request(true); return; }
      if (!last) return;
      const now = performance.now(), dx = p.x - last.x, dy = p.y - last.y, dt = Math.max(1, now - last.t);
      if (down && Math.hypot(p.x - down.x, p.y - down.y) > 6) down.moved = true;
      if (down && !down.moved) return;
      rotateBy(dx, dy);
      vel = { x: 0.7 * vel.x + 0.3 * (dx / dt), y: 0.7 * vel.y + 0.3 * (dy / dt) };
      last = { x: p.x, y: p.y, t: now };
      self.userMoved = true;
      request(true);
      opts.onMove && opts.onMove();
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = local(e); pts.delete(e.pointerId);
      if (pts.size === 1) { const q = [...pts.values()][0]; last = { x: q.x, y: q.y, t: performance.now() }; pinch = null; vel = { x: 0, y: 0 }; return; }
      if (pts.size) return;
      pinch = null;
      const now = performance.now();
      if (down && !down.moved && now - down.t < 600 && e.type === 'pointerup') tap(p.x, p.y);
      else if (last && now - last.t < 80 && Math.hypot(vel.x, vel.y) > 0.08) startInertia();
      down = null; last = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { if (self.summary && !e.ctrlKey) return; e.preventDefault(); setK(k * Math.exp(-e.deltaY * 0.0015)); self.userMoved = true; request(true); }, { passive: false });
    function startInertia() {
      let v = { x: vel.x, y: vel.y }, t0 = performance.now();
      inertia = { raf: 0 };
      const step = () => {
        const now = performance.now(), dt = Math.min(40, now - t0); t0 = now;
        const free = rotateBy(v.x * dt, v.y * dt);
        if (!free) v.y = 0; // 碰到上下限制就停在那裡
        const f = Math.exp(-dt / 380); v.x *= f; v.y *= f;
        fast = true; draw();
        if (Math.hypot(v.x, v.y) > 0.012) inertia.raf = requestAnimationFrame(step);
        else { inertia = null; fast = false; request(); }
      };
      inertia.raf = requestAnimationFrame(step);
    }

    function countryAt(x, y) {
      if (!W) return null;
      const R = r0 * k;
      if (Math.hypot(x - cx, y - cy) > R) return null;
      const ll = proj.invert([x, y]); if (!ll) return null;
      const [lo, la] = ll;
      for (const f of detail()) {
        const b = f.b;
        const inLon = b[0][0] <= b[1][0] ? lo >= b[0][0] - 0.1 && lo <= b[1][0] + 0.1 : lo >= b[0][0] - 0.1 || lo <= b[1][0] + 0.1;
        if (!inLon || la < b[0][1] - 0.1 || la > b[1][1] + 0.1) continue;
        if (d3.geoContains(f, ll)) return f;
      }
      return null;
    }
    function tap(x, y) {
      // 世界層級：點到哪個國家就是那個國家（不會被城市標記搶走）；進到國家之後才點城市、地區、地點
      if (self.level() === 'world') { const f0 = countryAt(x, y); if (f0) { self.selCountry = f0.id; self.selNode = null; request(); opts.onCountry && opts.onCountry(f0.id, f0.properties && f0.properties.name); return; } }
      let best = null, bd = 1e9;
      for (const hh of self.hits) { const d = Math.hypot(hh.x - x, hh.y - y); if (d < hh.r + 12 && d < bd) { bd = d; best = hh; } }
      if (best && best.ent) { self.selEnt = best.ent.id; request(); opts.onEntity && opts.onEntity(best.ent); return; }
      if (best) {
        if (best.ids.length > 1) opts.onCluster && opts.onCluster(best.ids);
        else { self.selNode = best.ids[0]; self.selCountry = null; request(); opts.onCity && opts.onCity(best.ids[0]); }
        return;
      }
      const f = countryAt(x, y);
      if (f) { self.selCountry = f.id; self.selNode = null; request(); opts.onCountry && opts.onCountry(f.id, f.properties && f.properties.name); return; }
      self.selCountry = null; self.selNode = null; request();
      opts.onBlank && opts.onBlank();
    }
    self.tapAt = tap;

    /* ── 定位 ── */
    /** 預設角度：最近一次旅行的國家（稍微往西、往南偏，讓中國、韓國、東南亞也看得到）；沒有資料就是亞洲＋太平洋 */
    self.homeView = function () {
      const tv = Object.values(self.travel || {}).filter((t) => t.trips > 0 || t.places > 0);
      tv.sort((a, b) => (b.lastDate || '').localeCompare(a.lastDate || '') || b.trips - a.trips || b.places - a.places);
      const c = tv[0] && self.cfg && self.cfg.countries.find((x) => x.id === tv[0].countryId);
      if (c && c.center) return [wrap(c.center[1] - 10), clamp(c.center[0] - 8, 0, 40), 1];
      return [118, 18, 1];
    };
    self.resetView = function () { const v = self.homeView(); self.selCountry = null; self.selNode = null; self.mapCountry = null; animateTo(v[0], v[1], 1); };
    function kForExtent(rad) { const [a, b] = range(); if (!(rad > 0)) return b; return clamp(0.82 / Math.sin(Math.min(Math.PI / 2, rad * 1.15)), a, b); }
    self.focusPlace = function (id, place) {
      const r = self.rows.find((x) => x.place.id === id);
      const p = r ? r.place : place; if (!p) return false;
      const pos = position(p); if (!pos) return false;
      self.selected = id; self.extraPlace = r ? null : p; self.selNode = null; self.selCountry = null;
      animateTo(pos.lng, pos.lat, self.summary ? 1.25 : self.kForPpk(30), undefined, () => { pulse = performance.now(); request(); });
      return true;
    };
    self.focusEntity = (e) => { if (!e || typeof e.lat !== 'number') return false; self.selEnt = e.id; animateTo(e.lng, e.lat, self.summary ? 1.25 : self.kForPpk(Math.max(14, self.tierFor(e.type) * 2)), undefined, () => { pulse = performance.now(); request(); }); return true; };
    let kids = null;
    function ppkForNode(n) {
      const cfg = self.cfg;
      if (!kids || kids.cfg !== cfg) { kids = { cfg, m: {} }; for (const x of Object.values(cfg.nodes)) if (x.parent && typeof x.lat === 'number') (kids.m[x.parent] = kids.m[x.parent] || []).push(x); }
      const LIM = { region: [0.9, 8], city: [1.6, 12], admin: [3, 22], tourism: [8, 40], poi: [30, 30] }[n.level] || [0.9, 30];
      const DEF = { region: 2, city: 3, admin: 7, tourism: 16, poi: 30 }[n.level] || 2;
      const ch = (kids.m[n.id] || []).filter((x) => x.level !== 'poi' || n.level === 'tourism');
      if (!ch.length) return DEF;
      const dists = ch.map((x) => d3.geoDistance([n.lng, n.lat], [x.lng, x.lat]) * EARTH_KM).sort((a, b) => a - b);
      const far = dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.9))]; // 去掉最遠的 10%（離島、飛地）
      const pd = self.pad || {}; const half = Math.min(w, h - (pd.top || 0) - (pd.bottom || 0)) * 0.42;
      return clamp(half / Math.max(far, 1.5), LIM[0], LIM[1]);
    }
    self.ppkForNode = (id) => (self.cfg && self.cfg.nodes[id] ? ppkForNode(self.cfg.nodes[id]) : null);
    self.focusNode = function (nodeId) {
      const cfg = self.cfg; if (!cfg) return false;
      const c = cfg.countries.find((x) => x.id === nodeId);
      if (c) {
        const f = W && c.iso && W.byId[c.iso];
        const ll = c.center ? [c.center[1], c.center[0]] : f ? f.c : null; if (!ll) return false;
        self.selCountry = c.iso || null; self.selNode = null;
        animateTo(ll[0], ll[1], self.summary ? 1 : kForExtent(f ? f.rad : 0.2));
        return true;
      }
      const n = cfg.nodes[nodeId]; if (!n || typeof n.lat !== 'number') return false;
      self.selNode = nodeId; self.selCountry = null;
      // 依這個地區實際的範圍放大：子地區（城市、行政區、商圈）都要在畫面裡；沒有子地區才用該層級的預設距離
      const tp = self.summary ? 1.25 : self.kForPpk(ppkForNode(n));
      animateTo(n.lng, n.lat, Math.max(range()[0], tp), undefined, () => { pulse = performance.now(); request(); });
      return true;
    };
    self.fitPoints = function (pts) {
      if (!pts.length) return false;
      if (pts.length === 1) { animateTo(pts[0][0], pts[0][1], self.summary ? 1.25 : self.kForPpk(20)); return true; }
      const capK = self.summary ? 1 : 1.25; // 多個結果：保持看得到球體邊緣，不放大到失去地球感
      let c = d3.geoCentroid({ type: 'MultiPoint', coordinates: pts });
      if (!c || isNaN(c[0])) c = pts[0];
      const md = Math.max(...pts.map((p) => d3.geoDistance(c, p)));
      animateTo(c[0], c[1], Math.min(capK, kForExtent(md)));
      return true;
    };
    self.fitToRows = function (rows) {
      const pts = (rows || self.rows).map((r) => position(r.place)).filter(Boolean).map((x) => [x.lng, x.lat]);
      if (pts.length) return self.fitPoints(pts);
      const cids = [...new Set((rows || self.rows).map((r) => r.place.countryId).filter(Boolean))];
      return self.fitCountries(cids);
    };
    self.fitCountries = function (cids) {
      const pts = cids.map((cid) => self.cfg && self.cfg.countries.find((x) => x.id === cid)).filter((c) => c && c.center).map((c) => [c.center[1], c.center[0]]);
      if (!pts.length) return false;
      if (pts.length === 1) { animateTo(pts[0][0], pts[0][1], self.summary ? 1 : 1.4); return true; }
      return self.fitPoints(pts);
    };
    /** 國家層級：世界 → 這個國家（下一層是城市／行政區）。依國內已有資料調整中心與縮放；最多放大到「國家層級」，不會直接跳到城市或地點 */
    const LEVEL_PPK = { country: 0.75, city: 2.2 };
    self.level = () => { const ppk = (r0 * k) / EARTH_KM; return ppk < 0.8 ? (self.mapCountry ? 'country' : 'world') : ppk < 6 ? 'city' : 'near'; };
    /** vis：畫面上被上方工具列與下方抽屜遮住的高度（px）；國家與我的資料要落在「看得到的地圖區域」中間 */
    /** 國家地理範圍：先看資料欄位（COUNTRY_GEO 的 mainlandBounds／primaryTerritoryBounds），沒有才從國界計算主要國土 */
    function countryBounds(cid, f) {
      const g = COUNTRY_GEO[cid];
      if (g && (g.mainlandBounds || g.primaryTerritoryBounds)) return g.mainlandBounds || g.primaryTerritoryBounds;
      if (!f) return null;
      const m = mainland(f); return m.bbox;
    }
    function boundsSpan(bb, center) {
      const pr = d3.geoOrthographic().rotate([-center[0], -center[1]]).scale(1).translate([0, 0]).clipAngle(null);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const [[a, b], [c2, d]] = bb;
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        for (const p of [[a + (c2 - a) * t, b], [a + (c2 - a) * t, d], [a, b + (d - b) * t], [c2, b + (d - b) * t]]) { const q = pr(p); if (!q) continue; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      }
      return { w: Math.max(1e-4, x1 - x0), h: Math.max(1e-4, y1 - y0) };
    }
    /** 國家的「本土」：最大的一塊陸地＋離它 2500 km 內、面積至少 3% 的其他陸地 */
    function mainland(f) {
      if (f._main) return f._main;
      const g = f.geometry; let polys = [];
      if (g && g.type === 'MultiPolygon') polys = g.coordinates.map((c) => ({ type: 'Polygon', coordinates: c }));
      else if (g && g.type === 'Polygon') polys = [g];
      if (!polys.length) return (f._main = { c: f.c, rad: f.rad, bbox: [[f.c[0] - 2, f.c[1] - 2], [f.c[0] + 2, f.c[1] + 2]] });
      const ar = (pg) => { const a = d3.geoArea(pg); return a > 2 * Math.PI ? 4 * Math.PI - a : a; }; // 繞行方向相反的多邊形會算成「整顆地球減掉它」
      const parts = polys.map((pg) => ({ pg, a: ar(pg), c: d3.geoCentroid(pg) })).sort((a, b) => b.a - a.a);
      const big = parts[0];
      const keep = parts.filter((x) => x === big || (x.a >= big.a * 0.03 && d3.geoDistance(big.c, x.c) * EARTH_KM <= 2500));
      const mc = d3.geoCentroid({ type: 'MultiPolygon', coordinates: keep.map((x) => x.pg.coordinates) });
      let rad = 0, lo0 = Infinity, lo1 = -Infinity, la0 = Infinity, la1 = -Infinity;
      for (const x of keep) for (const ring of x.pg.coordinates) for (const pt of ring) {
        rad = Math.max(rad, d3.geoDistance(mc, pt));
        let lo = pt[0]; if (lo - mc[0] > 180) lo -= 360; if (mc[0] - lo > 180) lo += 360; // 跨換日線的國家（斐濟、俄羅斯東端）
        lo0 = Math.min(lo0, lo); lo1 = Math.max(lo1, lo); la0 = Math.min(la0, pt[1]); la1 = Math.max(la1, pt[1]);
      }
      return (f._main = { c: mc, rad, bbox: [[lo0, la0], [lo1, la1]] });
    }
    self.focusCountry = function (cid, pts, vis) {
      // 還不在「我的國家」清單裡的國家（例如還沒去過的日本）也能進入：從全球國家資料取 ISO 編號
      const m0 = root.TM && root.TM.META_BY_ID && root.TM.META_BY_ID[cid];
      const c = (self.cfg && self.cfg.countries.find((x) => x.id === cid)) || (m0 ? { id: cid, iso: m0.num, center: [m0.lat, m0.lng] } : null); if (!c) return false;
      const f = W && c.iso && W.byId[c.iso];
      self.selCountry = c.iso || null; self.selNode = null; self.selEnt = null; self.mapCountry = cid;
      loadHi().then(() => request()).catch(() => {}); // 進入國家一定用細國界（台灣、瑞士在 110m 只是粗略多邊形）
      const top = (vis && vis.top) || 0, bottom = (vis && vis.bottom) || 0;
      const visH = Math.max(160, h - top - bottom);
      const [ka, kb] = range();
      const kFor = (rad) => clamp((Math.min(w, visH) * 0.44) / Math.sin(Math.min(Math.PI / 2, Math.max(rad, 1e-4))) / r0, ka, kb);
      const kMax = self.kForPpk(LEVEL_PPK.country);
      // 進入國家＝整個國家的本土放進可見區域（不是只放大到我有資料的那一點）；遠方的離島、飛地（阿拉斯加、夏威夷、沖之鳥島）不算
      // 以「主要國土」的地理範圍（bounding box）決定視野：範圍中心＝鏡頭中心，整個範圍＋留白放進可見區域，再算出放大倍率
      const bb = countryBounds(cid, f) || (c.center ? [[c.center[1] - 3, c.center[0] - 3], [c.center[1] + 3, c.center[0] + 3]] : null);
      const center = [(bb[0][0] + bb[1][0]) / 2, (bb[0][1] + bb[1][1]) / 2];
      const PAD = 0.12;
      const span = boundsSpan(bb, center); // 在 scale=1 的正射投影下，範圍的寬與高
      const kFit = Math.min((w * (1 - 2 * PAD)) / span.w, (visH * (1 - 2 * PAD)) / span.h) / r0;
      const kk = clamp(Math.min(kFit, kMax), ka, kb); void pts; void kFor;
      self.countryK = kk;
      // 目標點要出現在可見區域的中心，而不是整個畫布的中心
      const yv = top + visH / 2; const dLat = Math.asin(clamp((cy - yv) / (r0 * kk), -0.9, 0.9)) * (180 / Math.PI);
      animateTo(center[0], clamp(center[1] - dLat, -70, 76), kk, undefined, () => request());
      return true;
    };
    self.leaveCountry = () => { self.mapCountry = null; self.countryK = null; };
    self.selectCountry = (iso) => { self.selCountry = iso; self.selNode = null; request(); };
    self.clearSelection = () => { self.selCountry = null; self.selNode = null; request(); };
    self.ready = () => !!W;
    // 容器大小改變（首頁 ↔ 完整地圖、手機轉向）只重新計算畫布大小，地球的角度不變
    self.invalidate = () => { layout(); request(); };
    if (root.ResizeObserver) new ResizeObserver(() => { layout(); request(); }).observe(el);
    root.addEventListener('resize', () => { layout(); request(); });

    /* ── 測試用（不影響使用者） ── */
    self.debug = {
      state: () => ({ level: self.level(), country: self.mapCountry || null, selCountry: self.selCountry, ppk: (r0 * k) / EARTH_KM, lon, lat, k, R: r0 * k, cx, cy, w, h, r0, anim: !!anim, inertia: !!inertia, drawCount: self.drawCount }),
      project: (lng, lt) => { draw(); const vis = Math.cos(d3.geoDistance([lng, lt], [lon, lat])) > 0; const p = proj([lng, lt]); return { x: p[0], y: p[1], visible: vis }; },
      countryScreen: (iso) => { const f = W && W.byId[iso]; if (!f) return null; const meta = TM.META_BY_NUM[iso]; const ll = meta ? [meta.lng, meta.lat] : f.c; return self.debug.project(ll[0], ll[1]); },
      hits: () => self.hits.map((x) => ({ x: x.x, y: x.y, ids: x.ids, ent: x.ent ? { id: x.ent.id, type: x.ent.type, kind: x.ent.kind } : null })),
      ents: () => (self.lastEnts || []).slice(), ppk: () => self.ppk,
      set: (a, b, c) => { stopAll(); lon = a; lat = clamp(b, LAT_MIN, LAT_MAX); if (c) k = c; draw(); },
    };

    loadWorld().then(() => { request(); const idle = root.requestIdleCallback || ((f) => setTimeout(f, 400)); idle(() => { if (!perf()) loadHi().then(() => request()).catch(() => {}); }); })
      .catch(() => { self.failed = true; opts.onWorldError && opts.onWorldError(); });
    return self;
  }

  /** 備援：瀏覽器不能畫地球時，不留空白，改用國家清單（仍可看足跡、點國家） */
  function fallback(el, opts) {
    el.innerHTML = '<div class="globe-fallback"></div>';
    const box = el.firstChild;
    const self = { fallback: true, summary: false, rows: [], cfg: null, travel: {}, isoToCountry: {}, levelIso: {}, hits: [], pad: {} };
    const render = () => {
      if (!self.cfg) return;
      const list = self.cfg.countries.filter((c) => !c.hidden).map((c) => ({ c, t: self.travel[c.id] || { trips: 0 } })).sort((a, b) => b.t.trips - a.t.trips);
      box.innerHTML = '<p>這台裝置無法顯示地球儀，改用國家清單。</p>' + list.map(({ c, t }) => '<button data-fb="' + c.iso + '" style="--lv:var(--map-visited' + (t.level || 0) + ')">' + c.flag + ' ' + c.name + ' <small>' + (t.trips || 0) + ' 次</small></button>').join('');
    };
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-fb]'); if (b && opts.onCountry) opts.onCountry(b.dataset.fb, ''); });
    const noop = () => false;
    Object.assign(self, {
      setData: (rows, cfg, travel) => { self.rows = rows; self.cfg = cfg; self.travel = travel || {}; for (const c of cfg.countries) if (c.iso) self.isoToCountry[c.iso] = c.id; render(); },
      setDests: noop, setPadding: noop, setSummary: (b) => { self.summary = b; }, position: () => null, tier: () => 'city', getK: () => 1, kRange: () => [1, 1],
      zoomBy: noop, resetView: noop, focusPlace: noop, focusNode: noop, fitToRows: noop, fitCountries: noop, fitPoints: noop, selectCountry: noop, clearSelection: noop,
      ready: () => true, invalidate: noop, redraw: render, refreshTheme: noop, setPerformance: noop, perfActive: noop, debug: {},
    });
    return self;
  }

  /** 小型地球預覽（主題選擇頁）：同一份國界、用指定主題的 Token 畫一張靜態的球 */
  function renderMini(canvas, t, o) {
    o = o || {};
    return loadWorld().then(() => {
      const w = canvas.clientWidth || 120, h = canvas.clientHeight || 120, dpr = Math.min(2, root.devicePixelRatio || 1);
      canvas.width = w * dpr; canvas.height = h * dpr;
      const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const R = Math.min(w, h) * 0.45, cx = w / 2, cy = h / 2;
      const proj = d3.geoOrthographic().clipAngle(90).scale(R).translate([cx, cy]).rotate([-(o.center || [125, 25])[0], -(o.center || [125, 25])[1]]);
      const path = d3.geoPath(proj, ctx);
      const g = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.05, cx, cy, R); g.addColorStop(0, t.mapSeaHi); g.addColorStop(1, t.map);
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = g; ctx.fill();
      const lv = o.levelIso || {};
      for (let l = 0; l <= 5; l++) { ctx.beginPath(); let any = false; for (const f of W.lo) if ((lv[f.id] || 0) === l) { path(f); any = true; } if (!any) continue; ctx.fillStyle = t['mapVisited' + l]; ctx.fill(); ctx.strokeStyle = t.mapBorder; ctx.lineWidth = 0.4; ctx.stroke(); }
      const sh = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.02, cx, cy, R); sh.addColorStop(0, 'rgba(255,255,255,0.28)'); sh.addColorStop(0.4, 'rgba(255,255,255,0.04)'); sh.addColorStop(1, 'rgba(10,20,30,0.24)');
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = sh; ctx.fill();
      (o.markers || []).forEach((m, i) => { const p = proj([m[0], m[1]]); if (!p || Math.cos(d3.geoDistance([m[0], m[1]], o.center || [125, 25])) < 0.05) return; ctx.beginPath(); ctx.arc(p[0], p[1], i === 0 ? 4 : 3, 0, 2 * Math.PI); ctx.fillStyle = i === 0 ? t.primaryDark : t.primary; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = t.surface; ctx.stroke(); });
    });
  }

  root.TMGlobe = { createGlobe, loadWorld, loadHi, renderMini, COUNTRY_GEO, readTheme, RANGE, LAT_MIN, LAT_MAX, world: () => W };
})(typeof globalThis !== 'undefined' ? globalThis : window);
