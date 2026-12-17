/* 我的旅行地圖 — 地理智慧連動（純函式，無 DOM）
 * autocomplete：多語搜尋（中／日／韓／英／羅馬拼音／越南文去聲調），排序：完全符合 > 開頭符合 > 包含 > 別名 > 熱門 > 常用
 * resolveAddress：地址 → 國家／城市／行政區（例如「台中市南區復興路三段」→ 台灣・台中市・南區）
 * reverseLocate：地圖座標 → 最近的行政區（內建資料的概略中心點，會標示「概略」）
 * getBusinessDistricts：任何行政區都用同一個函式取得商圈，不寫死任何行政區
 */
(function (root) {
  const TM = root.TM || (typeof require !== 'undefined' ? require('./core.js') : null);
  const META = root.TM_COUNTRY_META || [];
  const D = root.TM_DEFAULTS || {};
  if (typeof require !== 'undefined' && D && !D.POIS) { try { require('./curated.js'); } catch (e) { /* ignore */ } }

  /* ── 正規化：大小寫、全形、聲調、日文新字體、臺／台、片假名 → 平假名 ── */
  const VAR = { 臺: '台', 区: '區', 県: '縣', 駅: '站', 渋: '澀', 沢: '澤', 浜: '濱', 斎: '齋', 広: '廣', 縄: '繩', 覇: '霸', 黒: '黑', 条: '條', 豊: '豐', 蔵: '藏', 栄: '榮', 楽: '樂', 関: '關', 鉄: '鐵', 横: '橫', 国: '國', 学: '學', 戸: '戶', 辺: '邊', 経: '經', 歩: '步', 舗: '鋪', 単: '單', 気: '氣', 発: '發', 売: '賣', 稲: '稻', 円: '圓', 湾: '灣', 门: '門', 东: '東', 西: '西', 车: '車', 场: '場', 区域: '區域', 戏: '戲', 弯: '灣', 岛: '島', 島: '島', 鳥: '鳥', 塩: '鹽', 桜: '櫻', 壷: '壺', 壺: '壺', 竜: '龍', 亜: '亞', 恵: '惠', 薬: '藥', 鉱: '礦', 両: '兩', 総: '總', 応: '應', 実: '實', 図: '圖', 沖: '沖', 縁: '緣', 様: '樣', 芸: '藝', 晩: '晚', 釈: '釋' };
  const VAR_RE = new RegExp(Object.keys(VAR).filter((k) => k.length === 1).join('|'), 'g');
  function norm(s) {
    s = String(s || '').normalize('NFKC').toLowerCase();
    s = s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC').replace(/đ/g, 'd');
    s = s.replace(VAR_RE, (c) => VAR[c]);
    s = s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)); // カタカナ → ひらがな
    return s.replace(/[\s・·\-_'’.,，。()（）「」／/&＆]/g, '');
  }
  const isCJK = (s) => /[぀-ヿ㐀-鿿가-힯]/.test(s);
  /** 1 個中日韓字或 2 個英文字母就開始建議 */
  function longEnough(q) { const n = norm(q); return isCJK(n) ? n.length >= 1 : n.length >= 2; }

  const stripSuffix = (s) => String(s).replace(/(特別市|廣域市|自治區|市|縣|區|町|村|府|都|道|郡)$/, '');
  const LV = { country: 0, region: 1, city: 2, admin: 3, tourism: 4 };
  const GROUPS = [['dest', '目的地'], ['city', '城市'], ['area', '行政區・地區'], ['bd', '商圈'], ['nm', '夜市'], ['sight', '景點'], ['food', '餐廳・市場'], ['shop', '購物'], ['stay', '住宿'], ['move', '交通'], ['exp', '體驗']];
  function groupOf(n) {
    if (n.level === 'poi') return n.category || 'sight';
    if (n.level === 'tourism') return n.type === 'night_market' ? 'nm' : n.type === 'area' ? 'area' : n.type === 'business_district' || n.isPreset || n.categories ? 'bd' : 'area';
    if (n.level === 'admin') return 'area';
    if (n.level === 'country' || n.level === 'region' || n.popular) return 'dest';
    return 'city';
  }
  function pathOf(cfg, id) { if (cfg.pois && cfg.pois[id]) return pathOf(cfg, cfg.pois[id].parent).concat(cfg.pois[id].name); const a = TM.ancestors(cfg, id); return a.map((n, i) => (i === a.length - 1 ? n.label || n.name : n.level === 'city' ? n.name : n.label || n.name)); }

  /* ── 搜尋索引（每份設定建一次） ── */
  const cache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function index(cfg) {
    if (cache && cache.has(cfg)) return cache.get(cfg);
    const out = [];
    for (const n of Object.values(cfg.nodes)) {
      if (n.hidden || n.removed) continue;
      const main = [n.label, n.name].filter(Boolean), alt = [n.en, n.local, n.kana, ...(n.aliases || [])].filter(Boolean);
      if (n.level === 'country') { const m = META.find((x) => x.id === n.id); if (m) alt.push(m.en, ...(m.aliases || []), m.a2, m.a3); }
      // 上層＋自己（「台中西區」「台中市西區」「大阪心齋橋」）
      const ctx = [];
      if (n.level === 'admin' || n.level === 'tourism') {
        let p = n.parent && cfg.nodes[n.parent], g = 0;
        while (p && g++ < 4 && p.level !== 'country') { for (const pn of [p.name, p.label, stripSuffix(p.name)].filter(Boolean)) for (const own of main) ctx.push(norm(pn + own)); p = p.parent && cfg.nodes[p.parent]; }
      }
      out.push({ id: n.id, n, keys: [...new Set(main.map(norm))], alts: [...new Set(alt.map(norm))].filter(Boolean), altRaw: alt, kw: [], ctx: [...new Set(ctx)] });
    }
    // 精選地點（景點、市場、餐廳……）：每一筆都是獨立項目
    for (const pt of Object.values(cfg.pois || {})) {
      const n = Object.assign({ level: 'poi' }, pt);
      const ctx = [];
      let pp = cfg.nodes[pt.parent], g = 0;
      while (pp && g++ < 5 && pp.level !== 'country') { for (const pn of [pp.name, pp.label, stripSuffix(pp.name)].filter(Boolean)) ctx.push(norm(pn + pt.name)); pp = pp.parent && cfg.nodes[pp.parent]; }
      const alt = [pt.en, pt.local, pt.kana, ...(pt.aliases || [])].filter(Boolean);
      out.push({ id: pt.id, n, keys: [norm(pt.name)], alts: [...new Set(alt.map(norm))], altRaw: alt, kw: (pt.keywords || []).map(norm), ctx: [...new Set(ctx)] });
    }
    // 還沒加入「我的國家」的國家也要搜得到
    for (const m of META) if (!cfg.nodes[m.id]) out.push({ id: m.id, n: { id: m.id, level: 'country', name: m.zh, flag: m.flag, meta: true, lat: m.lat, lng: m.lng }, keys: [norm(m.zh)], alts: [m.en, ...(m.aliases || []), m.a2, m.a3].filter(Boolean).map(norm), altRaw: [m.en, ...(m.aliases || [])], ctx: [], kw: [] });
    if (cache) cache.set(cfg, out);
    return out;
  }
  /** 編輯距離 ≤ 1（模糊比對用） */
  function near1(a, b) {
    if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    if (a.length === b.length) { if (a.slice(i + 1) === b.slice(i + 1)) return true; return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); }
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  function scoreKeys(q, keys, base, noContains) {
    let best = 0;
    for (const k of keys) {
      if (!k) continue;
      let s = 0;
      if (k === q) s = base;
      else if (k.startsWith(q)) s = base - 20 - Math.min(10, k.length - q.length);
      else if (!noContains && k.includes(q) && (isCJK(q) || q.length >= 3)) s = base - 40 - Math.min(10, k.length - q.length);
      else if (!isCJK(q) && q.length >= 4 && k.length >= q.length - 1 && (near1(q, k.slice(0, q.length)) || near1(q, k.slice(0, q.length + 1)) || near1(q, k.slice(0, q.length - 1)))) s = base - 58; // 拼錯一個字母（shinsaibshi）
      if (s > best) best = s;
    }
    return best;
  }
  /**
   * 自動完成。opt: { scope: 節點 id（在此範圍內優先）, used: {nodeId: 次數}, limit, levels: ['tourism', ...] }
   * 回傳 { items, groups, total }，每筆帶完整層級路徑（例如 日本・大阪・中央區・心齋橋）。
   */
  const fame = (n) => (n.aliases || []).length + (n.categories || []).length + (n.en ? 2 : 0) + (n.kana ? 2 : 0) + (n.popular ? 3 : 0);
  function autocomplete(cfg, q, opt) {
    opt = opt || {};
    if (!longEnough(q)) return { items: [], groups: [], total: 0 };
    // 多個詞（「京都 祇園」）：最後一個詞比對名稱，其他詞必須出現在上層或別名裡
    const toks = String(q).trim().split(/[\s　]+/).filter(Boolean);
    if (toks.length > 1 && !opt._whole) {
      // 先當成一整個詞（「da nang」「new york」），找得到高度相關的就用
      const whole = autocomplete(cfg, toks.join(''), Object.assign({}, opt, { _whole: true }));
      if (whole.items.length && whole.items[0].score >= 70) return whole;
      const sub = autocomplete(cfg, toks[toks.length - 1], Object.assign({}, opt, { limit: 200, _whole: true }));
      const ctxOk = (it) => { const hay = norm([...it.path, it.node.en, it.node.local, ...(it.node.aliases || [])].filter(Boolean).join('|')); return toks.slice(0, -1).every((t) => hay.includes(norm(t))); };
      const items = sub.items.filter(ctxOk).slice(0, opt.limit || 30);
      const groups = GROUPS.map(([k, label]) => ({ key: k, label, items: items.filter((r) => r.group === k) })).filter((g) => g.items.length);
      return { items, groups, total: sub.items.filter(ctxOk).length };
    }
    const nq = norm(q);
    const scopeSet = opt.scope ? new Set([opt.scope, ...TM.descendants(cfg, opt.scope)]) : null;
    const res = [];
    for (const e of index(cfg)) {
      if (opt.levels && !opt.levels.includes(e.n.level)) continue;
      if (opt.country && TM.nodeCountry(cfg, e.n.level === 'poi' ? e.n.parent : e.id) !== opt.country) continue;
      const s1 = scoreKeys(nq, e.keys, 100), s2 = Math.max(scoreKeys(nq, e.alts, 75, nq.length < 2), scoreKeys(nq, e.kw || [], 62, true)), s3 = nq.length >= 2 && e.ctx.some((k) => k.startsWith(nq)) ? (e.n.level === 'admin' ? 55 : 42 + Math.min(6, fame(e.n) / 2)) : 0;
      let s = Math.max(s1, s2, s3);
      if (!s) continue;
      const viaAlias = s2 > s1 && s2 >= s3;
      if (e.n.popular) s += 6;
      if (opt.used && opt.used[e.id]) s += Math.min(8, 2 + opt.used[e.id]);
      if (e.n.level === 'country') s += 3;
      const inScope = scopeSet && (scopeSet.has(e.id) || (e.n.level === 'poi' && scopeSet.has(e.n.parent)));
      if (inScope) s += 30;
      if (opt.scope && opt.onlyScope && !inScope) continue;
      const matched = viaAlias ? (e.altRaw.find((a) => norm(a).includes(nq)) || '') : '';
      res.push({ id: e.id, node: e.n, score: s, matched, ctxHit: s3 > s1 && s3 > s2, group: groupOf(e.n), path: e.n.meta ? [e.n.name] : pathOf(cfg, e.id) });
    }
    // 情境：搜「大阪」「台中西」時，帶出底下的常用商圈（分數較低，排在後面）
    const have = new Set(res.map((r) => r.id));
    const heads = res.filter((r) => (r.score >= 78 && ['region', 'city', 'admin', 'tourism'].includes(r.node.level)) || (r.node.level === 'admin' && r.score >= 50 && r.ctxHit)).sort((a, b) => b.score - a.score).slice(0, 2);
    for (const h of heads) {
      const kids = TM.descendants(cfg, h.id).map((id) => cfg.nodes[id]).filter((n) => n && !n.hidden && n.level === 'tourism' && !have.has(n.id) && (!opt.levels || opt.levels.includes('tourism')))
        .sort((a, b) => fame(b) - fame(a)).slice(0, 8);
      for (const n of kids) { have.add(n.id); res.push({ id: n.id, node: n, score: 20 + (n.popular ? 4 : 0) + (opt.used && opt.used[n.id] ? 4 : 0), matched: '', group: groupOf(n), path: pathOf(cfg, n.id), via: h.id }); }
      // 也帶出底下的熱門景點（清水 → 清水寺周邊的景點）
      if (!opt.levels || opt.levels.includes('poi')) {
        const under = new Set([h.id, ...TM.descendants(cfg, h.id)]);
        const ps = Object.values(cfg.pois || {}).filter((p) => under.has(p.parent) && !have.has(p.id)).sort((a, b) => (b.recommended ? 1 : 0) - (a.recommended ? 1 : 0)).slice(0, 6);
        for (const p of ps) { have.add(p.id); res.push({ id: p.id, node: Object.assign({ level: 'poi' }, p), score: 22 + (p.recommended ? 4 : 0), matched: '', group: groupOf({ level: 'poi', category: p.category }), path: pathOf(cfg, p.id), via: h.id }); }
      }
    }
    res.sort((a, b) => b.score - a.score || (LV[a.node.level] - LV[b.node.level]) || a.path.join('').length - b.path.join('').length);
    const total = res.length;
    const items = res.slice(0, opt.limit || 30);
    const groups = GROUPS.map(([k, label]) => ({ key: k, label, items: items.filter((r) => r.group === k) })).filter((g) => g.items.length);
    // 分組的排列：最高分那筆所在的組放最前面
    if (items.length) { const top = items[0].group; groups.sort((a, b) => (b.key === top) - (a.key === top)); }
    return { items, groups, total };
  }

  /* ── 地址 → 行政區 ── */
  /**
   * 從地址文字推出所在的國家／城市／行政區。opt.scope：使用者目前所在的範圍（例如已選台中市，地址只寫「南區復興路」也能判斷）
   * 回傳 { nodeId, countryId, regionId, cityId, adminId, tourismId, path, confidence: 'high'|'medium' } 或 null
   */
  function resolveAddress(cfg, text, opt) {
    opt = opt || {};
    const t = norm(text);
    if (!t || t.length < 2) return null;
    const nodes = Object.values(cfg.nodes).filter((n) => !n.hidden && !n.removed);
    const pos = (n) => {
      let best = -1, len = 0;
      for (const raw of [n.name, n.label, n.local, n.en].filter(Boolean)) {
        const k = norm(raw); if (k.length < 2) continue;
        const i = t.indexOf(k); if (i >= 0 && k.length > len) { best = i; len = k.length; }
      }
      return { i: best, len };
    };
    // 1. 找城市層（region / city）：名稱完整出現在地址裡
    let city = null, cityHit = null;
    for (const n of nodes) {
      if (n.level !== 'city' && n.level !== 'region') continue;
      const h = pos(n); if (h.i < 0) continue;
      if (!cityHit || h.len > cityHit.len || (h.len === cityHit.len && LV[n.level] > LV[city.level])) { city = n; cityHit = h; }
    }
    if (!city && opt.scope && cfg.nodes[opt.scope]) {
      const a = TM.ancestors(cfg, opt.scope).filter((n) => n.level === 'city' || n.level === 'region');
      if (a.length) { city = a[a.length - 1]; cityHit = { i: -1, len: 0 }; }
    }
    if (!city) {
      // 只有國家
      const c = nodes.find((n) => n.level === 'country' && pos(n).i >= 0);
      return c ? out(cfg, c.id, 'medium') : null;
    }
    // 城市底下若還有城市（例如東京都 → 武藏野市），往下找
    const under = (pid, lv) => TM.descendants(cfg, pid).map((id) => cfg.nodes[id]).filter((n) => n && !n.hidden && lv.includes(n.level));
    const after = cityHit.i < 0 ? 0 : cityHit.i + cityHit.len;
    const rest = t.slice(after);
    let deep = city;
    for (const n of under(city.id, ['city'])) { const k = norm(n.name); if (k.length >= 2 && rest.includes(k)) { deep = n; break; } }
    // 2. 行政區：名稱出現在城市名稱之後（避免「台中市」的「中」被當成中區）
    let admin = null, aLen = 0;
    const rest2 = t.slice(after);
    for (const n of under(deep.id, ['admin'])) {
      for (const raw of [n.name, n.local].filter(Boolean)) {
        const k = norm(raw);
        const hit = rest2.indexOf(k);
        if (hit >= 0 && hit <= 4 && k.length > aLen) { admin = n; aLen = k.length; }
        else if (!admin && k.length >= 3 && stripSuffix(k).length >= 2 && rest2.startsWith(stripSuffix(k))) { admin = n; aLen = stripSuffix(k).length; }
      }
    }
    // 3. 地址裡提到的商圈（名稱或別名，例如「復興路三段」）
    let bd = null, bLen = 0;
    for (const n of under(admin ? admin.id : deep.id, ['tourism'])) {
      for (const raw of [n.name, n.local, ...(n.aliases || [])].filter(Boolean)) { const k = norm(raw); if (k.length >= 2 && rest2.includes(k) && k.length > bLen) { bd = n; bLen = k.length; } }
    }
    if (!admin && bd) { const a = TM.ancestors(cfg, bd.id).find((n) => n.level === 'admin'); if (a) admin = a; }
    const id = admin ? admin.id : deep.id;
    const r = out(cfg, id, cityHit.i >= 0 && admin ? 'high' : 'medium');
    if (bd) r.tourismId = bd.id, r.suggestBusinessDistrict = bd.id;
    return r;
  }
  function out(cfg, id, confidence) {
    const r = { nodeId: id, countryId: null, regionId: null, cityId: null, adminId: null, tourismId: null, confidence };
    for (const n of TM.ancestors(cfg, id)) r[n.level + 'Id'] = n.id;
    r.path = pathOf(cfg, id);
    return r;
  }

  /* ── 地圖座標 → 行政區：用邊界（polygon）判斷，不用「最近的中心點」猜 ── */
  function km(a, b, c, d) { const R = 6371, r = Math.PI / 180; const x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * R; }
  const inRing = (x, y, ring) => { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
  function inGeom(lng, lat, g) {
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of polys) { if (!inRing(lng, lat, p[0])) continue; let hole = false; for (let k = 1; k < p.length; k++) if (inRing(lng, lat, p[k])) { hole = true; break; } if (!hole) return true; }
    return false;
  }
  const B = { towns: null, countries: null };
  /** 載入台灣鄉鎮市區邊界（GeoJSON features，properties.TOWNCODE） */
  function setTwBoundaries(features) { B.towns = features.map((f) => ({ code: f.properties.TOWNCODE, county: f.properties.COUNTYCODE, g: f.geometry, bb: bboxOf(f.geometry) })); }
  /** 載入國家邊界（world-atlas features，id = ISO 3166 numeric） */
  function setCountryShapes(features) { B.countries = features.map((f) => ({ num: String(f.id).padStart(3, '0'), g: f.geometry, bb: bboxOf(f.geometry) })); }
  function bboxOf(g) { let a = [180, 90, -180, -90]; const walk = (c) => { if (typeof c[0] === 'number') a = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[0]), Math.max(a[3], c[1])]; else c.forEach(walk); }; walk(g.coordinates); return a; }
  const inBB = (lng, lat, b) => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];
  function reverseLocate(cfg, lat, lng) {
    if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) return null;
    // 1. 台灣：鄉鎮市區邊界 point-in-polygon（邊界附近也以 polygon 為準）
    if (B.towns && lng > 118 && lng < 122.2 && lat > 21.8 && lat < 26.5) {
      const hit = B.towns.find((t) => inBB(lng, lat, t.bb) && inGeom(lng, lat, t.g));
      if (hit) {
        const node = Object.values(cfg.nodes).find((n) => n.townCode === hit.code);
        if (node) { const r = out(cfg, node.id, 'high'); r.method = 'boundary'; r.precision = 'boundary'; return withNear(cfg, r, lat, lng); }
      }
    }
    // 2. 國家：國界 polygon
    let cc = null;
    if (B.countries) { const hit = B.countries.find((c) => inBB(lng, lat, c.bb) && inGeom(lng, lat, c.g)); const m = hit && (TM.META || []).find((x) => x.num === hit.num); if (m) cc = m.id; }
    if (!cc) return null;
    // 3. 這個國家沒有行政區邊界資料：不猜行政區，只列出附近的地區讓使用者選
    const r = cfg.nodes[cc] ? out(cfg, cc, 'medium') : { nodeId: cc, countryId: cc, path: [((TM.META || []).find((x) => x.id === cc) || {}).zh || cc], confidence: 'medium' };
    r.method = 'country'; r.precision = 'country'; r.needsDistrict = true;
    return withNear(cfg, r, lat, lng, cc);
  }
  /** 附近的地區（只是候選，不自動帶入） */
  function withNear(cfg, r, lat, lng, cc) {
    const c = [];
    for (const n of Object.values(cfg.nodes)) {
      if (n.hidden || typeof n.lat !== 'number' || !['city', 'admin', 'tourism'].includes(n.level)) continue;
      if (cc && TM.nodeCountry(cfg, n.id) !== cc) continue;
      const d = km(lat, lng, n.lat, n.lng); if (d > (n.level === 'tourism' ? 3 : 25)) continue;
      c.push({ id: n.id, d: Math.round(d * 10) / 10, level: n.level });
    }
    r.nearby = c.sort((a, b) => a.d - b.d).slice(0, 6);
    const bd = c.filter((x) => x.level === 'tourism' && x.d < 1.2 && (!r.adminId || TM.ancestors(cfg, x.id).some((a) => a.id === r.adminId))).sort((a, b) => a.d - b.d)[0];
    if (bd) r.nearBusinessDistrict = bd.id;
    return r;
  }

  /* ── 商圈：任何行政區都用同一個函式 ── */
  function getBusinessDistricts(cfg, q) {
    q = q || {};
    const id = q.areaId || q.adminId || q.cityId || q.regionId || q.countryId; if (!id || !cfg.nodes[id]) return [];
    const ids = q.deep ? TM.descendants(cfg, id) : (cfg.children[id] || []);
    return ids.map((x) => cfg.nodes[x]).filter((n) => n && !n.hidden && !n.removed && n.level === 'tourism')
      .sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || (b.isPreset ? 1 : 0) - (a.isPreset ? 1 : 0) || 0);
  }
  /** 商圈的分類中文 */
  function bdCatLabel(id) { const x = (D.BUSINESS_CATS || []).find((c) => c[0] === id); return x ? x[1] : id; }

  /* ── 三層搜尋：內建資料、我的資料（優先）、外部 Adapter（找不到才用） ── */
  function registerSearchAdapter(a) { registerSearchProvider(Object.assign({ layer: 'external' }, a)); }
  const placeScore = (nq, p, cfg) => {
    const nm2 = norm(p.name);
    if (nm2 === nq) return [100, 'name'];
    if (nm2.startsWith(nq)) return [90 - Math.min(8, nm2.length - nq.length), 'name'];
    if (nm2.includes(nq)) return [78, 'name'];
    if ((p.aliases || []).some((a) => norm(a).includes(nq))) return [66, 'alias'];
    if (p.officialName && norm(p.officialName).includes(nq)) return [64, 'alias'];
    if ((p.keywords || []).some((a) => norm(a).includes(nq))) return [60, 'keyword'];
    if (p.address && norm(p.address).includes(nq)) return [56, 'address'];
    const tn = p.tourismId && cfg.nodes[p.tourismId]; if (tn && [tn.name, tn.label, ...(tn.aliases || [])].filter(Boolean).some((x) => norm(x).includes(nq))) return [48, 'area'];
    if (TM.placeGeoNames(cfg, p).some((x) => norm(x).includes(nq))) return [40, 'city'];
    if (p.subcategory && norm(p.subcategory).includes(nq)) return [36, 'type'];
    return [0, ''];
  };
  /**
   * 統一搜尋：我的地點、目的地／行政區／商圈、旅行。opt.limit：第一屏筆數（預設 8）
   * 每筆：{ kind, id, title, path, type, score, fav, visited, wish, photo }
   */
  /* ── SearchProvider：Builtin（內建）→ Personal（我的資料）→ External（外部，可插拔、非同步） ──
   * 同步 provider：search(ctx) 回傳結果陣列；外部 provider：available() ＋ async search(q)
   * 未來接 Google Places／Mapbox：只要 registerSearchProvider({ layer:'external', ... })，搜尋系統不用改 */
  const providers = [];
  function registerSearchProvider(pv) { const i = providers.findIndex((x) => x.id === pv.id); if (i >= 0) providers[i] = pv; else providers.push(pv); }
  const ENT = (t) => (TM.entityLabel ? TM.entityLabel(t) : t);
  registerSearchProvider({ id: 'personal', layer: 'personal', label: '我的資料', search(c) {
    const { cfg, db, toks, last, q } = c; const out = [];
    const bizBranches = {};
    for (const p of Object.values(db.places || {})) if (!p.deleted && p.businessId) (bizBranches[p.businessId] = bizBranches[p.businessId] || []).push(p);
    for (const p of Object.values(db.places || {})) {
      if (p.deleted || p.archived) continue;
      let [sc, via] = placeScore(last, p, cfg); if (toks.length > 1) { const w = placeScore(toks.join(''), p, cfg); if (w[0] > sc) [sc, via] = w; } if (!sc) continue;
      if (toks.length > 1 && !norm(p.name).includes(toks.join(''))) { const hay = norm([p.name, p.address, ...(p.aliases || []), ...TM.placeGeoNames(cfg, p)].filter(Boolean).join('|')); if (!toks.slice(0, -1).every((t) => hay.includes(t))) continue; }
      const visits = Object.values(db.visits || {}).filter((v) => v.placeId === p.id).length;
      const et = TM.entityOfPlace ? TM.entityOfPlace(p) : 'place';
      const biz = p.businessId && db.businesses && db.businesses[p.businessId];
      // 只有一間分店、名稱和商家相同 → 只顯示商家那一列（避免同一家店出現兩次）
      if (biz && (bizBranches[biz.id] || []).length === 1 && norm(biz.name) === norm(p.name)) continue;
      const c2 = (cfg.categories || []).find((x) => x.id === p.category);
      out.push({ kind: 'place', id: p.id, title: p.name, entity: et, path: (biz ? [biz.name] : []).concat(TM.placeGeoNames(cfg, p).slice(1)), type: ENT(et) + (et === 'branch' ? '' : p.subcategory ? '・' + p.subcategory : c2 ? '・' + c2.label : ''), via, layer: 'personal',
        score: sc + 18 + (p.favorite ? 6 : 0) + (visits ? 5 : 0) + (c.ctxCity && (p.cityId === c.ctxCity || p.regionId === c.ctxCity) ? 6 : 0), fav: !!p.favorite, visited: visits, wish: !!p.wishlist, place: p });
    }
    for (const b of Object.values(db.businesses || {})) {
      if (b.deleted) continue;
      const brs = bizBranches[b.id] || [];
      const keys = [b.name, b.officialName, ...(b.aliases || [])].filter(Boolean).map(norm);
      let sc = 0;
      for (const k of keys) { const v = k === last ? 100 : k.startsWith(last) ? 92 - Math.min(8, k.length - last.length) : k.includes(last) ? 78 : 0; if (v > sc) sc = v; }
      if (!sc && toks.length > 1) { const j = toks.join(''); if (keys.some((k) => k.includes(j))) sc = 80; }
      if (!sc && (b.keywords || []).some((k) => norm(k).includes(last))) sc = 60;
      if (!sc) continue;
      const one = brs.length === 1 ? brs[0] : null;
      const visits = Object.values(db.visits || {}).filter((v) => brs.some((p) => p.id === v.placeId)).length;
      out.push({ kind: 'business', id: b.id, title: b.name, entity: 'business', layer: 'personal', business: b, branches: brs, place: one,
        path: one ? TM.placeGeoNames(cfg, one).slice(1).concat(one.address ? [] : []) : brs.length ? [brs.length + ' 間分店'] : ['尚未加入分店'], sub: one && one.address ? one.address : '',
        type: ENT('business'), score: sc + 22 + (visits ? 5 : 0) + (brs.some((p) => p.favorite) ? 6 : 0), fav: brs.some((p) => p.favorite), visited: visits });
    }
    // 商品（不是商家）：永德堂薏仁牛奶【商品】，路徑顯示品牌／在哪一家買的
    const bizHit = out.some((x) => x.kind === 'business' && norm(x.title).startsWith(last));
    for (const it of Object.values(db.items || {})) {
      if (it.deleted) continue;
      const biz = it.businessId && db.businesses && db.businesses[it.businessId];
      const brand = biz ? biz.name : it.brand;
      const title = [brand && !String(it.name || '').startsWith(brand) ? brand : '', it.name, it.variant].filter(Boolean).join(' ');
      const nt = norm(title); const nn = norm(it.name || '');
      let sc = nn === last || nt === last ? 96 : nn.startsWith(last) ? 90 : nt.startsWith(last) ? 84 : nt.includes(last) ? 72 : (it.aliases || []).some((a) => norm(a).includes(last)) ? 66 : (it.keywords || []).some((a) => norm(a).includes(last)) ? 58 : [it.category, it.subcategory].filter(Boolean).some((a) => norm(a) === last) ? 40 : 0;
      if (!sc) continue;
      if (toks.length > 1 && !toks.every((x) => nt.includes(x))) continue;
      // 輸入的是商家名稱（永德）→ 商家優先；輸入的是商品名稱（薏仁牛奶）→ 商品優先
      const byBrandOnly = !nn.includes(last) && norm(brand || '').includes(last);
      const pl = (it.placeIds || []).map((id) => db.places[id]).filter(Boolean)[0];
      out.push({ kind: 'item', id: it.id, title: it.needsProduct ? title + '（商品尚未填寫）' : title, entity: 'product', layer: 'personal', path: [it.category ? it.category + (it.subcategory ? '・' + it.subcategory : '') : ''].concat(brand ? [brand] : pl ? [pl.name] : []).filter(Boolean), type: ENT('product'), score: sc + (byBrandOnly && bizHit ? 0 : 14), item: it });
    }
    for (const t of Object.values(db.trips || {})) {
      const n2 = norm(t.name); const ok = toks.every((x) => n2.includes(x)); if (!ok) continue;
      out.push({ kind: 'trip', id: t.id, title: t.name, entity: 'trip', layer: 'personal', path: [(t.startDate || '').replace(/-/g, '/')].filter(Boolean), type: '旅行', score: n2.startsWith(last) ? 70 : 52, trip: t });
    }
    return out;
  } });
  registerSearchProvider({ id: 'builtin', layer: 'builtin', label: '內建資料', search(c) {
    const { cfg, q, last, opt } = c; const out = [];
    const geo = autocomplete(cfg, q, { limit: 40, used: opt.used });
    const poiNames = new Set(geo.items.filter((it) => it.node.level === 'poi').map((it) => it.node.parent + '|' + norm(it.node.name)));
    for (const it of geo.items) if (it.node.level === 'poi') { const et = TM.entityOfNode ? TM.entityOfNode(it.node) : 'attraction'; out.push({ kind: 'poi', id: it.id, title: it.node.name, entity: et, layer: 'builtin', path: it.path.slice(0, -1), type: ENT(et) + ((D.POI_TYPE_LABEL || {})[it.node.type] && et === 'attraction' && it.node.type !== 'attraction' ? '・' + D.POI_TYPE_LABEL[it.node.type] : ''), score: it.score + (it.node.recommended ? 3 : 0), matched: it.matched, node: it.node, via: 'poi' }); }
    for (const it of geo.items) if (it.node.level !== 'poi' && !poiNames.has(it.id + '|' + norm(it.node.label || it.node.name))) { const et = TM.entityOfNode ? TM.entityOfNode(it.node) : 'place'; out.push({ kind: 'geo', id: it.id, title: it.node.label || it.node.name, entity: et, layer: 'builtin', path: it.path.slice(0, -1), type: GEO_TYPE(it.node), score: it.score, matched: it.matched, node: it.node, via: 'geo' }); }
    // GeoNames 本地城市（建置時整理好的檔案；載入後才會加入）
    if (GN.rows && !isCJK(last)) {
      let k = 0;
      for (const r of GN.rows) { const n2 = GN.norm[k++]; if (!n2.startsWith(last)) continue; if (out.some((x) => x.kind === 'geo' && norm(x.node.en || '') === n2)) continue;
        out.push({ kind: 'gn', id: 'gn:' + r[0] + ':' + r[3] + ':' + r[1], title: r[0], entity: 'city', layer: 'builtin', path: [((TM.META || []).find((m) => m.id === r[3]) || {}).zh || r[3], GN.admins[r[4]]].filter(Boolean), type: '城市（GeoNames）', score: n2 === last ? 58 : 34, gn: r }); if (out.length > 400) break; }
    }
    return out;
  } });
  /**
   * 統一搜尋：依序詢問同步 provider（內建、我的資料），合併排序。opt.limit：第一屏筆數（預設 8）
   * 每筆：{ kind, id, title, path, type, entity, layer, score, fav, visited, wish }
   */
  function searchAll(cfg, db, q, opt) {
    opt = opt || {};
    if (!longEnough(q)) return { items: [], total: 0 };
    const toks = String(q).trim().split(/[\s　]+/).filter(Boolean).map(norm);
    const last = toks[toks.length - 1];
    const ctx = { cfg, db, q, toks, last, opt, ctxCity: opt.ctxCity || null };
    let out = [];
    for (const pv of providers) if (pv.layer !== 'external' && pv.search) { try { out = out.concat(pv.search(ctx) || []); } catch (e) { /* 單一 provider 出錯不影響其他層 */ } }
    const linked = new Set(out.filter((x) => (x.kind === 'place' || x.kind === 'business') && x.place && x.place.curatedId).map((x) => x.place.curatedId));
    for (const p of Object.values(db.places || {})) if (!p.deleted && p.curatedId) linked.add(p.curatedId);
    out = out.filter((x) => !(x.kind === 'poi' && linked.has(x.id)));
    // 「八坂」同時是地區名、也是「八坂神社」的開頭：地區是以地標命名，地標（景點）排在地區前面；兩筆都保留、類型分開
    const nq = norm(String(q).replace(/[\s　]+/g, ''));
    const LANDMARK = /^(神社|大社|神宮|天滿宮|寺|院|城|公園|塔|宮|廟|大佛|稻荷大社)$/;
    for (const a of out) {
      if (a.kind !== 'geo' || !['area', 'shopping_district'].includes(a.entity) || norm(a.title) !== nq) continue;
      const lmName = (x) => (x.kind === 'poi' ? x.title : x.kind === 'place' && x.place && x.place.curatedId && cfg.pois[x.place.curatedId] ? cfg.pois[x.place.curatedId].name : x.kind === 'place' ? x.title : '');
      const lm = out.filter((x) => (x.kind === 'poi' || x.kind === 'place') && x.entity === 'attraction' && norm(lmName(x)).startsWith(nq) && LANDMARK.test(lmName(x).slice(String(q).trim().length)));
      for (const x of lm) if (x.score <= a.score) x.score = a.score + 1;
    }
    out.sort((a, b) => b.score - a.score || a.title.length - b.title.length);
    const exact = out.some((x) => norm(x.title) === norm(String(q).replace(/[\s　]+/g, '')));
    return { items: out.slice(0, opt.limit || 8), all: out, total: out.length, exact, adapters: providers.filter((p) => p.layer === 'external').map((a) => ({ id: a.id, label: a.label })) };
  }
  const GEO_TYPE = (n) => (n.level === 'country' ? '國家' : n.level === 'region' ? '地區' : n.level === 'city' ? '城市' : n.level === 'admin' ? '行政區' : n.type === 'night_market' ? '夜市' : n.type === 'area' ? '地區' : n.type === 'business_district' || n.isPreset ? '商圈' : '區域');
  const GN = { rows: null, norm: null, admins: [] };
  function setGeoNames(data) { GN.rows = data.rows; GN.admins = data.admins; GN.norm = data.rows.map((r) => norm(r[0])); GN.meta = data.meta; }
  /** 外部搜尋（第三層）：逐一詢問已設定的 Adapter；沒有任何 Adapter 時回傳原因，不讓功能壞掉 */
  async function searchExternal(q, ctx) {
    const res = { items: [], errors: [], tried: [] };
    for (const a of providers.filter((p) => p.layer === 'external')) {
      let av = { ok: true };
      try { av = a.available ? await a.available(ctx) : { ok: true }; } catch (e) { av = { ok: false, reason: e.message }; }
      res.tried.push({ id: a.id, label: a.label, ok: av.ok, reason: av.reason });
      if (!av.ok) continue;
      try { const list = await a.search(q, ctx); for (const x of list || []) res.items.push(Object.assign({ adapter: a.id, adapterLabel: a.label, searchedAt: new Date().toISOString() }, x)); }
      catch (e) { res.errors.push({ id: a.id, label: a.label, reason: e.message }); }
    }
    return res;
  }
  /** 外部結果 → 我的地點（名稱、分類、國家／城市／行政區／商圈、地址、座標、照片、來源、網址、搜尋時間） */
  function placeFromExternal(cfg, x) {
    const r = x.address ? resolveAddress(cfg, x.address) : null;
    const loc = !r && typeof x.lat === 'number' ? reverseLocate(cfg, x.lat, x.lng) : null;
    const g = r || loc || {};
    return { name: x.name, category: x.category || null, subcategory: x.subcategory || null, aliases: x.aliases || [],
      countryId: g.countryId || null, regionId: g.regionId || null, cityId: g.cityId || null, adminId: g.adminId || null, tourismId: g.tourismId || null,
      address: x.address || '', latitude: typeof x.lat === 'number' ? x.lat : null, longitude: typeof x.lng === 'number' ? x.lng : null,
      locationPrecision: typeof x.lat === 'number' ? (x.precision || 'exact') : null, geoPrecision: r ? r.confidence : loc ? 'approximate' : null,
      photos: x.photo ? [x.photo] : [], website: x.website || '', phone: x.phone || '',
      source: x.adapterLabel || x.source || '外部搜尋', sourceUrl: x.sourceUrl || null, searchedAt: x.searchedAt || new Date().toISOString(), isUserCreated: true };
  }

  Object.assign(TM, { setGeoNames, setTwBoundaries, setCountryShapes, inGeom, searchAll, searchExternal, registerSearchAdapter, registerSearchProvider, searchProviders: providers, placeFromExternal, geoNorm: norm, longEnough, autocomplete, resolveAddress, reverseLocate, getBusinessDistricts, bdCatLabel, geoPath: pathOf, GEO_GROUPS: GROUPS });
  if (typeof module !== 'undefined') module.exports = TM;
})(typeof globalThis !== 'undefined' ? globalThis : window);
