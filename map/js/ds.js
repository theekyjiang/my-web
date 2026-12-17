/* 我的旅行地圖 — Travel Journal Engine（電子旅行手帳）
 *
 * 一本核心的旅行手帳。資料是後台邏輯，手帳是前台呈現。
 * 主題（色彩）＋四個「程度」決定閱讀方式，不是換一套網站：
 *   contentDensity  compact / comfortable / spacious
 *   photoPriority   low / medium / high
 *   decorationLevel minimal / balanced / journal
 *   layoutRhythm    linear / journal / editorial / collage
 * 預設：comfortable・medium・balanced・journal。
 *
 * 手帳節奏：大（旅行標題）→ 中（地點／日期）→ 小（metadata）→ 圖（照片／地球）→ 線（路線／分隔）→ 留白。
 * 卡片只用在真正需要分隔或互動的內容；日期、地點、路線、一句話、座標、次數、照片都直接存在頁面上。
 *
 * 新增功能前先問：世界層／旅行層／資料層？Page／Section／List／Rail／Timeline／Detail？有沒有既有元件？真的需要卡片嗎？會不會更像 Dashboard？
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, esc = UI.esc;
  const TMS = root.TMStore;
  const db = () => S.repo.db;

  /* ── 四個程度 ── */
  const DIMS = {
    density: { label: '資訊密度', opts: [['compact', '緊湊'], ['comfortable', '舒適'], ['spacious', '寬鬆']] },
    photo: { label: '照片比重', opts: [['low', '低'], ['medium', '中'], ['high', '高']] },
    deco: { label: '裝飾程度', opts: [['minimal', '極簡'], ['balanced', '平衡'], ['journal', '手帳']] },
    font: { label: '字級', opts: [['small', '小'], ['standard', '標準'], ['large', '大']] },
    rhythm: { label: '排列節奏', opts: [['linear', '線性'], ['journal', '手帳'], ['editorial', '雜誌'], ['collage', '拼貼']] },
  };
  /* ── 版型風格（Layout Style）：不只是換色，而是整本手帳的版面語言 ──
   * 每一種版型決定：首頁排列、照片比例、標題、Section、日期、路線、裝飾、留白、按鈕、metadata、導覽、FAB */
  const LAYOUTS = [
    { id: 'journal', no: '01', name: '電子手帳', en: 'JOURNAL', desc: '紙張、日期、細線、手寫筆記感', style: { density: 'comfortable', photo: 'medium', deco: 'journal', rhythm: 'journal' } },
    { id: 'magazine', no: '02', name: '旅行雜誌', en: 'MAGAZINE', desc: '大標題、大照片、不對稱、大量留白', style: { density: 'spacious', photo: 'high', deco: 'minimal', rhythm: 'editorial' } },
    { id: 'atlas', no: '03', name: '地圖索引', en: 'ATLAS INDEX', desc: '地圖是主角，資料像地圖集的索引', style: { density: 'compact', photo: 'low', deco: 'minimal', rhythm: 'linear' } },
    { id: 'ticket', no: '04', name: '復古護照', en: 'PASSPORT', desc: 'Trip No.、入境章、虛線、打孔', style: { density: 'comfortable', photo: 'low', deco: 'journal', rhythm: 'journal' } },
    { id: 'photo', no: '05', name: '極簡旅誌', en: 'MINIMAL', desc: '大量留白、照片與文字安靜排列', style: { density: 'spacious', photo: 'high', deco: 'minimal', rhythm: 'editorial' } },
    { id: 'night', no: '06', name: '深色夜行', en: 'NIGHT', desc: '同一套色彩的深色紙張，夜裡讀的手帳', style: { density: 'comfortable', photo: 'medium', deco: 'balanced', rhythm: 'journal' } },
    { id: 'essay', no: '07', name: '旅行散文', en: 'ESSAY', desc: '置中標題、引文優先、柔和的段落與照片說明', style: { density: 'spacious', photo: 'medium', deco: 'balanced', rhythm: 'linear' } },
  ];
  const LAYOUT_BY = Object.fromEntries(LAYOUTS.map((l) => [l.id, l]));
  UI.LAYOUTS = LAYOUTS; UI.LAYOUT_BY = LAYOUT_BY;
  /* LEGACY（2026-11-13 標記）：舊「版型」系統（journal／magazine／ticket…）。畫面外觀已由 8 主題 Theme Runtime 接手，
   * 舊版型的 CSS 已刪除；但部分頁面的 HTML 結構仍依 UI.layout() 分支（例如 ticket 版型的旅行票卡），
   * 舊資料可能存著這個設定 → 刪除前需要先做資料遷移，暫時保留。 */
  UI.layout = () => (S.style && S.style.layout) || 'journal';
  const RHYTHM_DESC = { linear: '由上而下、安靜地讀', journal: '日期標記與不對稱的手帳頁', editorial: '照片先出現，標題比較大', collage: '照片拼貼，文字穿插其中' };
  const DEFAULT_STYLE = { density: 'comfortable', photo: 'medium', deco: 'balanced', rhythm: 'journal', font: 'standard' };
  /** 完整風格預設 = 色彩 × 閱讀方式（使用者仍可自行調整） */
  const PRESETS = [
    { id: 'p-indigo', name: '靛藍手帳', color: 'indigo', style: { density: 'comfortable', photo: 'medium', deco: 'balanced', rhythm: 'journal' } },
    { id: 'p-paper', name: '暖陽旅誌', color: 'paper', style: { density: 'spacious', photo: 'high', deco: 'balanced', rhythm: 'editorial' } },
    { id: 'p-sage', name: '灰綠筆記', color: 'sage', style: { density: 'comfortable', photo: 'low', deco: 'minimal', rhythm: 'linear' } },
    { id: 'p-postal', name: '復古旅章', color: 'postal', style: { density: 'comfortable', photo: 'medium', deco: 'journal', rhythm: 'journal' } },
    { id: 'p-night', name: '夜行旅記', color: 'night', style: { density: 'spacious', photo: 'high', deco: 'minimal', rhythm: 'editorial' } },
    { id: 'p-wisteria', name: '紫藤拼貼', color: 'wisteria', style: { density: 'comfortable', photo: 'high', deco: 'balanced', rhythm: 'collage' } },
  ];
  // 舊版「六種版型」設定 → 換算成程度（不遺失使用者的選擇）
  const FROM_LAYOUT = { journal: {}, magazine: { density: 'spacious', photo: 'high', rhythm: 'editorial' }, atlas: { photo: 'low', deco: 'minimal', rhythm: 'linear' }, collage: { photo: 'high', rhythm: 'collage' }, minimal: { density: 'spacious', photo: 'low', deco: 'minimal', rhythm: 'linear' }, ticket: { deco: 'journal' } };
  const RHYTHM_LAYOUT = { journal: 'journal', editorial: 'magazine', linear: 'atlas', collage: 'collage' };
  const normStyle = (sel) => {
    sel = sel || {};
    const old = sel.layout === 'minimal' ? 'atlas' : sel.layout === 'collage' ? 'journal' : sel.layout;
    let layout = (sel.style && sel.style.layout === 'collage' ? 'journal' : sel.style && sel.style.layout) || (LAYOUT_BY[old] ? old : null) || (sel.style && sel.style.rhythm && RHYTHM_LAYOUT[sel.style.rhythm]) || 'journal';
    if (!LAYOUT_BY[layout]) layout = 'journal';
    const st = Object.assign({}, DEFAULT_STYLE, LAYOUT_BY[layout].style, sel.layout && !sel.style ? FROM_LAYOUT[sel.layout] || {} : {}, sel.style || {}, { layout });
    for (const k of Object.keys(DIMS)) if (!DIMS[k].opts.some(([v]) => v === st[k])) st[k] = LAYOUT_BY[layout].style[k] || DEFAULT_STYLE[k];
    return st;
  };
  UI.DIMS = DIMS; UI.PRESETS = PRESETS; UI.DEFAULT_STYLE = DEFAULT_STYLE; UI.RHYTHM_DESC = RHYTHM_DESC; UI.normStyle = normStyle;
  UI.style = () => S.style || DEFAULT_STYLE;
  UI.applyStyle = (sel) => {
    S.style = normStyle(sel);
    const d = document.documentElement.dataset;
    d.density = S.style.density; d.photo = S.style.photo; d.deco = S.style.deco; d.rhythm = S.style.rhythm; d.layout = S.style.layout; d.font = S.style.font || 'standard';
    return S.style;
  };
  try { UI.applyStyle(JSON.parse(localStorage.getItem('tm.theme') || 'null')); } catch (e) { UI.applyStyle(null); }

  /* ── 資料整理（只讀） ── */
  const ym = (d) => (d ? d.slice(0, 7).replace('-', '.') : '');
  const dRange = (a, b) => { if (!a) return ''; const A = a.replace(/-/g, '/'); if (!b || b === a) return A; return A + ' — ' + (b.slice(0, 4) === a.slice(0, 4) ? b.slice(5).replace('-', '/') : b.replace(/-/g, '/')); };
  const photoOfPlace = (p) => { if (!p) return null; const ph = (p.photos || [])[0]; if (ph) return ph; for (const v of TM.visitsOf(db(), p.id)) if ((v.photos || [])[0]) return v.photos[0]; return null; }; // 用造訪索引，不掃全部造訪
  UI.photoOfPlace = photoOfPlace;
  const img = (ph, cls) => '<img class="' + (cls || '') + '" loading="lazy" decoding="async" src="' + esc(TMS.thumbUrl(ph)) + '" alt="">';
  /** 目的地所在的區域（日本・關西） */
  const regionOf = (id) => { const p = UI.destPath ? UI.destPath(id).split(' › ') : []; return p.slice(0, -1).join('・'); };
  UI.tripInfo = (t) => {
    const all = Object.values(db().trips).sort((a, b) => (a.startDate || a.createdAt || '').localeCompare(b.startDate || b.createdAt || ''));
    const dests = TM.tripDestinations(S.cfg, db(), t);
    const vs = TM.visitsOfTrip(db(), t.id).filter((v) => db().places[v.placeId] && !db().places[v.placeId].deleted)
      .sort((a, b) => (a.visitDate || '').localeCompare(b.visitDate || ''));
    const photos = [];
    for (const v of vs) { for (const ph of v.photos || []) photos.push(ph); for (const ph of db().places[v.placeId].photos || []) photos.push(ph); if (photos.length > 8) break; }
    const ccs = TM.tripCountries(S.cfg, db(), t);
    const names = dests.map((id) => TM.destName(S.cfg, id));
    const areas = [...new Set(dests.map((id) => { const n = S.cfg.nodes[id]; return n && n.area; }).filter(Boolean))];
    // 標題：同一區的多個目的地用區名（沖繩），否則用目的地名（京都・大阪）
    const title = areas.length === 1 && names.length > 2 ? areas[0] : names.length ? names.slice(0, 3).join('・') + (names.length > 3 ? '…' : '') : t.name;
    const quote = t.notes || (vs.find((v) => v.personalNote) || {}).personalNote || '';
    const regions = [...new Set(dests.map(regionOf).filter(Boolean))];
    return { t, dests, names, title, ccs, regions, range: dRange(t.startDate, t.endDate), ym: ym(t.startDate), year: (t.startDate || '').slice(0, 4), month: (t.startDate || '').slice(5, 7),
      places: new Set(vs.map((v) => v.placeId)).size, visits: vs, photos, photo: photos[0] || null, future: !!(t.startDate && t.startDate > UI.today()),
      no: String(all.indexOf(t) + 1).padStart(3, '0'), quote };
  };
  UI.placeArea = (p) => { const n = (id) => UI.node(id) && (UI.node(id).label || UI.node(id).name); return [n(p.cityId) || n(p.regionId) || n(p.adminId), (UI.country(p.countryId) || {}).name].filter(Boolean).join('・') || '地區未知'; };
  const coord = (lat, lng) => (typeof lat === 'number' ? Math.abs(lat).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(lng).toFixed(2) + '°' + (lng >= 0 ? 'E' : 'W') : '');
  UI.coordOf = (id) => { const n = UI.node(id); return n ? coord(n.lat, n.lng) : ''; };
  function destPhoto(id) {
    for (const p of UI.places()) { if (p.cityId === id || p.regionId === id || p.adminId === id || p.tourismId === id) { const ph = photoOfPlace(p); if (ph) return ph; } }
    return null;
  }
  UI.destPhoto = destPhoto;
  const photoCount = (role) => { const p = UI.style().photo; return role === 'line' ? (p === 'low' ? 0 : 1) : p === 'low' ? 1 : p === 'medium' ? 1 : 3; };

  const ds = UI.ds = {};
  /* ── 頁首：大標題，右側只有一個動作 ── */
  ds.pageHeader = (o) => '<header class="ph">' + (o.back ? '<button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button>' : '') +
    '<div class="ph-t">' + (o.eyebrow ? '<div class="ph-ey">' + o.eyebrow + '</div>' : '') + '<h1>' + o.title + '</h1>' + (o.sub ? '<p class="ph-sub">' + o.sub + '</p>' : '') + '</div>' + (o.right || '') + '</header>';
  /* ── 小標：手帳裡的小標，不是 Dashboard 的區塊標題 ── */
  const EN = { '最近留下的足跡': 'RECENT MEMORIES', '想去的地方': 'WISHLIST', '我的足跡': 'FOOTPRINTS', '收藏': 'FAVORITES', '去過的旅行': 'JOURNEYS', '商圈': 'NEIGHBORHOODS', '旅行': 'JOURNEYS', '景點': 'SIGHTS', '吃喝': 'FOOD & DRINK', '購物': 'SHOPPING', '住宿': 'STAY', '地球效能': 'GLOBE', '色彩': 'COLOR', '版型': 'LAYOUT', '下一趟': 'NEXT JOURNEY', '最近的一頁': 'LATEST JOURNEY', '探索': 'EXPLORE' };
  UI.EN = EN;
  let secNo = 0;
  ds.resetSec = () => { secNo = 0; };
  ds.section = (title, o) => { o = o || {}; const L = UI.layout(); const en = o.en || EN[title];
    const kick = o.kicker || (en && L !== 'journal' && L !== 'collage' ? (L === 'ticket' ? 'No.' + String(++secNo).padStart(2, '0') + ' · ' + en : en) : '');
    return '<div class="jr-h' + (o.big ? ' big' : '') + '"><h2>' + (kick ? '<small>' + esc(kick) + '</small>' : '') + '<span>' + esc(title) + (o.count != null ? ' <i class="cnt">' + o.count + '</i>' : '') + '</span></h2>' +
    (o.more ? '<button class="jr-more" data-a="' + o.more[0] + '"' + (o.more[1] != null ? ' data-x="' + esc(o.more[1]) + '"' : '') + (o.more[3] ? ' data-y="' + esc(o.more[3]) + '"' : '') + '>' + esc(o.more[2] || '全部') + ' →</button>' : '') + '</div>'; };
  ds.kicker = (t) => { const L = UI.layout(); const en = EN[t]; return '<div class="jr-kick">' + esc((L === 'magazine' || L === 'atlas' || L === 'photo' || L === 'ticket') && en ? en : t) + '</div>'; };
  /** 線：路線／分隔（裝飾程度決定是否帶小點） */
  ds.rule = (o) => '<div class="jr-rule' + (o && o.dot ? ' dot' : '') + '" aria-hidden="true"><i></i></div>';
  /* ── EmptyState：旅行語言＋淡淡的路線 ── */
  ds.empty = (title, body, action) => '<div class="ds-empty"><svg viewBox="0 0 120 36" class="ds-route-line" aria-hidden="true"><path d="M4 28 C 30 4, 52 34, 74 16 S 108 8, 116 10" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 4"/><circle cx="4" cy="28" r="2.6"/><circle cx="116" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>' +
    '<b>' + title + '</b>' + (body ? '<p>' + body + '</p>' : '') + (action || '') + '</div>';
  ds.tabs = (items, cur, a) => '<div class="ds-tabs" role="tablist">' + items.map(([k, l]) => '<button role="tab" class="' + (cur === k ? 'on' : '') + '" data-a="' + a + '" data-x="' + k + '">' + esc(l) + '</button>').join('') + '</div>';
  ds.rail = (items, cls) => '<div class="ds-rail ' + (cls || '') + '">' + items.join('') + '</div>';
  ds.row = (o) => '<button class="ds-row" data-a="' + o.a + '"' + (o.x != null ? ' data-x="' + esc(o.x) + '"' : '') + '>' + (o.lead ? '<span class="lead">' + o.lead + '</span>' : '') + '<span class="tx"><b>' + o.title + '</b>' + (o.meta ? '<small>' + o.meta + '</small>' : '') + '</span>' + (o.right ? '<span class="rt">' + o.right + '</span>' : '') + '</button>';
  ds.avatars = (ids, o) => {
    const people = (ids || []).map((id) => (S.cfg.companions || []).find((c) => c.id === id)).filter(Boolean);
    if (!people.length) return '<div class="ds-people empty"><span>同行者　<i>尚未加入</i></span><button class="jr-more" data-a="' + o.a + '" data-x="' + esc(o.x) + '">選擇 →</button></div>';
    return '<button class="ds-people" data-a="' + o.a + '" data-x="' + esc(o.x) + '"><span class="lbl">同行者</span><span class="av">' + people.slice(0, 6).map((p) => '<i>' + (UI.personAvatar ? UI.personAvatar(p, 34, o.ctx) : esc((p.label || '?').slice(0, 1))) + '</i>').join('') + '</span><small>' + esc(people.map((p) => p.label).join('・')) + '</small></button>';
  };
  /** 旅行的人：我（這趟的頭像 → 沒有就用預設頭像；本次未參與就不顯示）＋同行者 */
  ds.tripPeople = (t) => {
    const tp = S.repo.tripPeople(t);
    const items = (tp.me ? [{ me: true, label: UI.myName ? UI.myName() : '我' }] : []).concat(tp.companions);
    if (!items.length) return '<div class="ds-people empty"><span>同行者　<i>' + (t.meAbsent ? '這趟沒有我，也還沒選同行者' : '尚未加入') + '</i></span><button class="jr-more" data-a="editTrip" data-x="' + esc(t.id) + '">選擇 →</button></div>';
    return '<button class="ds-people trip-people" data-a="editTrip" data-x="' + esc(t.id) + '"><span class="av">' + items.slice(0, 7).map((p) => '<i>' + (p.me ? UI.userAvatar(34, { trip: t }) : UI.personAvatar(p, 34)) + '</i>').join('') + '</span><small>' + esc(items.map((p) => p.label).join('・')) + (t.meAbsent ? '<em>（本次我沒有參與）</em>' : '') + '</small></button>';
  };
  /** 「這裡的我」：這趟旅行／這個地點自己的頭像（沒有設定就顯示預設頭像），點了只改這裡 */
  ds.entityAvatar = (kind, ent) => {
    if (!UI.userAvatar) return '';
    const own = !!(ent.avatarId && TM.resolveAvatar(ent.avatarId, UI.avatarLib && UI.avatarLib() || TM.normalizeAvatarLibrary({}), S.repo.db));
    return '<button class="ent-av" data-a="avatarFor" data-x="' + kind + '" data-y="' + esc(ent.id) + '">' + UI.userAvatar(40, { [kind]: ent }) +
      '<span><b>' + (kind === 'trip' ? '這趟旅行的我' : '在這裡的我') + '</b><small>' + (own ? '這裡自己的頭像' : '使用預設頭像') + '・更換 ›</small></span></button>';
  };
  ds.memoryEntry = (tripId) => '<button class="ds-memo" data-a="tripMemories" data-x="' + tripId + '"><b><span class="spark">✦</span> 這趟旅行，想留下什麼？</b><span>照片、味道、買到的東西，<br>或某個讓你記得很久的地方……</span><em>＋ 開始記錄</em></button>';
  /** 探索：一行文字，帶微小圖示（不是 8 個方塊） */
  ds.quickExplore = () => {
    const order = ['food', 'sight', 'shop', 'stay', 'family', 'exp', 'move', 'other'];
    return '<div class="jr-explore">' + order.map((id) => {
      if (id === 'family') return '<button data-a="quickTag" data-x="family">' + UI.icon('family') + '親子</button>';
      const c = UI.cat(id); if (!c || c.hidden) return '';
      return '<button data-a="quickCat" data-x="' + id + '">' + UI.catIcon(c) + esc(id === 'other' ? '服務' : c.label) + '</button>';
    }).join('') + '</div>';
  };
  ds.legend = () => '<div class="ds-legend"><span class="lb">旅行足跡</span>' + [['0', '未去'], ['1', '1'], ['2', '2–3'], ['3', '4–6'], ['4', '7–9'], ['5', '10+']].map(([l, t]) => '<span><i style="background:var(--map-visited' + l + ')"></i>' + t + '</span>').join('') + '</div>';
  ds.searchLine = () => '<button class="jr-search" data-a="tab" data-x="search">' + UI.icon('search') + '<span>搜尋地點・城市・商品・食物・標籤……</span></button>';

  /* ── 照片組：依「照片比重」與「排列節奏」決定張數與比例（不裁掉重點：用 object-position center） ── */
  ds.photos = (list, o) => {
    o = o || {};
    const n = Math.min(list.length, o.max != null ? o.max : photoCount(o.role));
    if (!n) return '';
    const ph = list.slice(0, n);
    const r = UI.style().rhythm;
    const cls = 'jr-ph n' + n + ' r-' + r + (o.cls ? ' ' + o.cls : '');
    return '<div class="' + cls + '">' + ph.map((x, i) => '<figure class="f' + i + '">' + img(x) + '</figure>').join('') + '</div>';
  };

  /* ── 手帳的一頁（最近的一頁／旅行列表） ── */
  const ctryNames = (i) => i.ccs.map((cc) => { const c = UI.country(cc) || (TM.META_BY_ID || {})[cc]; return c ? c.name || c.zh : cc; });
  const stampOf = (i) => '<span class="tk-stamp" aria-hidden="true"><b>' + esc((i.names[0] || i.title || '').slice(0, 4)) + '</b><i>' + esc(i.ym || '—') + '</i></span>';
  /** 票券：Trip No.・DESTINATION・DATE・COUNTRY・ROUTE・打孔線・郵戳（票券語言融入 UI，不是滿版票券） */
  ds.ticket = (t, o) => {
    o = o || {};
    const i = UI.tripInfo(t);
    const en = o.kicker ? (EN[o.kicker] || o.kicker) : (i.future ? 'NEXT JOURNEY' : 'JOURNEY');
    return '<article class="tk' + (i.future ? ' future' : '') + '" data-a="openTrip" data-x="' + t.id + '" role="link" tabindex="0">' +
      '<div class="tk-top"><span class="tk-no">TRIP No.' + esc(i.no) + '</span><span class="tk-kick">' + esc(en) + '</span></div>' +
      '<div class="tk-main"><div class="tk-f wide"><small>DESTINATION</small><b>' + esc(i.title) + '</b>' + (i.title !== t.name && t.name ? '<em>' + esc(t.name) + '</em>' : '') + '</div>' +
      '<div class="tk-f"><small>DATE</small><b>' + esc(i.range || '未定') + '</b></div><div class="tk-f"><small>COUNTRY</small><b>' + esc(ctryNames(i).join('・') || '—') + '</b></div></div>' +
      '<div class="tk-perf" aria-hidden="true"></div>' +
      '<div class="tk-route"><small>ROUTE</small><span>' + (i.names.length ? i.names.map(esc).join('<i>→</i>') : '尚未加入目的地') + '</span></div>' +
      (o.photos !== false && UI.style().photo !== 'low' ? ds.photos(i.photos, { role: 'line', max: 3, cls: 'tk-ph' }) : '') +
      stampOf(i) + '</article>';
  };
  /** 照片旅誌：照片先說話，文字只是小小的日期與地點 */
  const photoPage = (t, o) => {
    const i = UI.tripInfo(t);
    const ph = i.photos.slice(0, 5);
    const grid = '<div class="pg n' + ph.length + '">' + ph.map((x, k) => '<figure class="g' + k + '">' + img(x) + '</figure>').join('') + '</div>';
    return '<article class="jp pj" data-a="openTrip" data-x="' + t.id + '" role="link" tabindex="0">' + (o.kicker ? '<div class="jr-kick">' + esc(EN[o.kicker] || o.kicker) + '</div>' : '') + grid +
      '<div class="pj-cap"><small>' + esc(i.range) + '</small><b>' + esc(i.title) + '</b>' + (i.quote ? '<span>' + esc(i.quote) + '</span>' : '') + '</div></article>';
  };
  /** 旅行雜誌：LATEST JOURNEY ／ 年份＋大標題 ／ 大照片 */
  const magPage = (t, o) => {
    const i = UI.tripInfo(t);
    const ph = i.photos[0];
    return '<article class="jp mg" data-a="openTrip" data-x="' + t.id + '" role="link" tabindex="0"><div class="mg-k">' + esc(o.kicker ? EN[o.kicker] || o.kicker : 'JOURNEY') + '<span>' + esc(i.range) + '</span></div>' +
      '<h3 class="mg-t"><small>' + esc(i.year || '') + '</small>' + esc(i.title) + '</h3>' + (ph ? '<figure class="mg-ph">' + img(ph) + '</figure>' : '<div class="mg-rule"></div>') +
      '<div class="mg-meta">' + [i.regions[0], i.names.length > 1 ? i.names.join(' → ') : '', i.places ? i.places + ' 個足跡' : ''].filter(Boolean).map((x) => '<span>' + esc(x) + '</span>').join('') + '</div>' +
      (i.quote ? '<p class="mg-q">' + esc(i.quote) + '</p>' : '') + '<span class="jp-go">' + esc(o.link || '閱讀這一篇') + ' →</span></article>';
  };
  ds.journalPage = (t, o) => {
    o = o || {};
    const L = UI.layout();
    if (L === 'ticket') return ds.ticket(t, o);
    if (L === 'magazine') return magPage(t, o);
    if (L === 'photo' && UI.tripInfo(t).photos.length) return photoPage(t, o);
    const i = UI.tripInfo(t);
    const r = UI.style().rhythm;
    const open = ' data-a="openTrip" data-x="' + t.id + '"';
    const route = i.names.length > 1 ? '<p class="jp-route">' + i.names.map(esc).join('<i>→</i>') + '</p>' : '';
    const meta = '<p class="jp-meta">' + [esc(i.range), esc(i.regions[0] || ''), i.places ? i.places + ' 個足跡' : ''].filter(Boolean).join('　') + '</p>';
    const photos = ds.photos(i.photos, { role: 'page' });
    const quote = i.quote ? '<blockquote class="jp-q">' + esc(i.quote) + '</blockquote>' : '';
    const date = '<span class="jp-date"><b>' + esc(i.month || '—') + '</b><small>' + esc(i.year || '') + '</small></span>';
    const head = '<h3 class="jp-t">' + esc(i.title) + '</h3>' + (i.title !== t.name ? '<p class="jp-name">' + esc(t.name) + '</p>' : '');
    const kick = o.kicker ? '<div class="jr-kick">' + esc(L === 'atlas' || L === 'photo' ? EN[o.kicker] || o.kicker : o.kicker) + '</div>' : '';
    const link = '<span class="jp-go">' + (o.link || '查看這一頁') + ' →</span>';
    let body;
    if (r === 'editorial') body = photos + '<div class="jp-tx">' + kick + '<small class="jp-yr">' + esc(i.ym) + '</small>' + head + route + meta + quote + link + '</div>';
    else if (r === 'linear') body = '<div class="jp-tx">' + kick + head + route + meta + photos + quote + link + '</div>';
    else if (r === 'collage') body = kick + photos + '<div class="jp-tx">' + date + '<div>' + head + route + meta + '</div></div>' + quote + link;
    else body = kick + '<div class="jp-row">' + date + '<div class="jp-tx">' + head + route + meta + '</div></div>' + photos + quote + link;
    return '<article class="jp r-' + r + (i.photos.length ? ' has-ph' : '') + '"' + open + ' role="link" tabindex="0">' + body + '</article>';
  };
  /** 旅行列表的一行（較精簡的手帳頁） */
  ds.journalLine = (t) => {
    const i = UI.tripInfo(t);
    const L = UI.layout();
    if (L === 'ticket') return '<button class="tkl" data-a="openTrip" data-x="' + t.id + '"><span class="tkl-no"><small>No.</small>' + esc(i.no) + '</span><span class="tkl-tx"><b>' + esc(i.title) + '</b><small>' + esc([i.range || '日期未定', i.names.length > 1 ? i.names.join(' → ') : ''].filter(Boolean).join('　')) + '</small></span><span class="tkl-st">' + esc(i.future ? 'NEXT' : i.year || '') + '</span></button>';
    if (L === 'magazine') return '<button class="mgl" data-a="openTrip" data-x="' + t.id + '"><small>' + esc(i.ym || '—') + '</small><b>' + esc(i.title) + '</b>' + (i.photo && UI.style().photo !== 'low' ? '<span class="mgl-ph">' + img(i.photo) + '</span>' : '') + '<span class="mgl-m">' + esc([i.regions[0], i.future ? '準備中' : ''].filter(Boolean).join('・')) + '</span></button>';
    if (L === 'photo' && i.photo) return '<button class="pjl" data-a="openTrip" data-x="' + t.id + '">' + img(i.photo) + '<span><small>' + esc(i.ym || '') + '</small><b>' + esc(i.title) + '</b></span></button>';
    const ph = UI.style().photo !== 'low' && i.photo ? '<span class="jl-ph">' + img(i.photo) + '</span>' : '';
    return '<button class="jl" data-a="openTrip" data-x="' + t.id + '"><span class="jp-date"><b>' + esc(i.month || '—') + '</b><small>' + esc(i.year || '') + '</small></span><span class="jl-tx"><b>' + esc(i.title) + '</b>' +
      (i.names.length > 1 ? '<span class="jl-rt">' + i.names.map(esc).join(' → ') + '</span>' : '') + '<small>' + [esc(t.name !== i.title ? t.name : ''), esc(i.range), i.future ? '準備中' : ''].filter(Boolean).join('　') + '</small></span>' + ph + '</button>';
  };
  /** 下一趟：準備中的旅行（淡淡的路線） */
  ds.nextTrip = (t) => {
    const L = UI.layout();
    if (t && L === 'ticket') return ds.ticket(t, { kicker: '下一趟', photos: false });
    if (!t && L === 'ticket') return '<button class="tk blank" data-a="newTrip"><div class="tk-top"><span class="tk-no">TRIP No.———</span><span class="tk-kick">NEXT JOURNEY</span></div><div class="tk-main"><div class="tk-f wide"><small>DESTINATION</small><b>下一趟想去哪裡？</b></div><div class="tk-f"><small>DATE</small><b>——/——</b></div><div class="tk-f"><small>COUNTRY</small><b>——</b></div></div><div class="tk-perf" aria-hidden="true"></div><div class="tk-route"><small>ROUTE</small><span>＋ 開始規劃</span></div></button>';
    if (L === 'magazine') {
      if (!t) return '<button class="mgn empty" data-a="newTrip"><div class="mg-k">NEXT JOURNEY</div><b>下一趟想去哪裡？</b><span class="jp-go">開始規劃 →</span></button>';
      const i = UI.tripInfo(t);
      return '<button class="mgn" data-a="openTrip" data-x="' + t.id + '"><div class="mg-k">NEXT JOURNEY<span>' + esc(i.range || '日期未定') + '</span></div><b>' + esc(i.title) + '</b>' + (i.names.length > 1 ? '<small>' + esc(i.names.join(' → ')) + '</small>' : '') + '<span class="jp-go">準備這趟旅行 →</span></button>';
    }
    if (!t) return '<button class="jn empty" data-a="newTrip"><div class="jr-kick">下一趟</div><b>下一趟想去哪裡？</b><span class="jn-plan">＋ 開始規劃</span></button>';
    const i = UI.tripInfo(t);
    return '<button class="jn" data-a="openTrip" data-x="' + t.id + '"><div class="jr-kick">' + (L === 'atlas' || L === 'photo' ? 'NEXT JOURNEY' : '下一趟') + '</div><small class="jn-ym">' + esc(i.ym || '日期未定') + '</small><b class="jn-t">' + esc(i.title) + '</b>' +
      (i.names.length ? '<span class="jn-rt">' + i.names.map(esc).join(' → ') + '</span>' : '') +
      '<svg class="jn-line" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true"><path d="M6 16 C 60 4, 110 22, 160 12 S 250 6, 294 10" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="4 5"/><circle cx="6" cy="16" r="3"/><circle cx="294" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>' +
      '<small class="jn-st">準備中的旅行　' + esc(i.range) + '</small><span class="jn-plan">＋ 開始規劃</span></button>';
  };

  /* ── 旅程路線：極細的手繪線，小節點（瀏覽模式沒有管理工具） ── */
  ds.route = (ids, o) => {
    o = o || {};
    if (!ids.length) return '';
    const n = ids.length;
    return '<div class="jr-route">' + (o.kicker === false ? '' : '<div class="jr-kick">TRIP ROUTE</div>') + '<div class="jr-route-b"><svg class="jr-route-line" viewBox="0 0 12 100" preserveAspectRatio="none" aria-hidden="true"><path d="M6 2 C 9 20, 3 35, 6 50 S 9 80, 6 98" fill="none" stroke="currentColor" stroke-width="0.8" vector-effect="non-scaling-stroke"/></svg><ol>' +
      ids.map((id, k) => '<li><button data-a="openNode" data-x="' + id + '"><span class="no">' + '①②③④⑤⑥⑦⑧⑨⑩⑪⑫'.charAt(k) + '</span><span class="tx"><b>' + esc(TM.destName(S.cfg, id)) + '</b><small>' + esc(regionOf(id)) + '</small></span></button>' + (k < n - 1 ? '<span class="dn">↓</span>' : '') + '</li>').join('') + '</ol></div></div>';
  };

  /* ── 最近留下的足跡：依節奏呈現，不是同樣大小的卡片 ── */
  ds.footprints = (list) => {
    const r = UI.style().rhythm, p = UI.style().photo;
    if (r === 'collage' || (r === 'editorial' && p !== 'low')) {
      return ds.rail(list.map((x) => { const ph = photoOfPlace(x.p); return '<button class="fp' + (ph ? ' has' : '') + '" data-a="openPlace" data-x="' + x.p.id + '">' + (ph ? img(ph) : '<span class="fp-paper">' + UI.catIcon(x.p.category) + '</span>') + '<b>' + esc(x.p.name) + '</b><small>' + esc(UI.placeArea(x.p)) + (x.date ? '・' + esc(ym(x.date)) : '') + '</small></button>'; }), 'fprail');
    }
    return '<ul class="jr-lines">' + list.map((x, k) => {
      const ph = p !== 'low' && k % 3 === 0 ? photoOfPlace(x.p) : null;
      return '<li><button data-a="openPlace" data-x="' + x.p.id + '"><span class="d">' + esc(x.date ? x.date.slice(5).replace('-', '.') : '—') + '</span><span class="tx"><b>' + esc(x.p.name) + '</b><small>' + esc(UI.placeArea(x.p)) + '</small></span>' + (ph ? '<span class="th">' + img(ph) + '</span>' : '') + '</button></li>';
    }).join('') + '</ul>';
  };
  /* ── 想去的地方：照片優先，沒有照片用紙張與文字 ── */
  ds.wishes = (list) => {
    const withPh = list.filter((p) => photoOfPlace(p));
    const p = UI.style().photo;
    const top = p !== 'low' && withPh.length ? '<div class="jw-ph">' + withPh.slice(0, p === 'high' ? 3 : 2).map((x) => '<button data-a="openPlace" data-x="' + x.id + '">' + img(photoOfPlace(x)) + '<small>想去</small><b>' + esc(x.name) + '</b></button>').join('') + '</div>' : '';
    const rest = list.filter((x) => !(p !== 'low' && withPh.slice(0, p === 'high' ? 3 : 2).includes(x)));
    return top + (rest.length ? '<ul class="jr-lines wish">' + rest.map((x) => '<li><button data-a="openPlace" data-x="' + x.id + '"><span class="d">' + UI.icon('wish') + '</span><span class="tx"><b>' + esc(x.name) + '</b><small>' + esc(UI.placeArea(x)) + '</small></span></button></li>').join('') + '</ul>' : '');
  };
  ds.footprint = (p, date) => ds.footprints([{ p, date }]);
  ds.wish = (p) => ds.wishes([p]);
  ds.countryRow = (c, t) => ds.row({ a: 'openNode', x: c.id, lead: '<span class="flag">' + c.flag + '</span>', title: esc(c.name), meta: (t.trips ? t.trips + ' 次' : '還沒去過') + ' · ' + (t.places || 0) + ' 個地點', right: '<span class="lvdot" style="background:var(--map-visited' + (t.level || 0) + ')"></span>' });
  // 舊名稱相容：其他頁面呼叫 ds.travel 時，用手帳頁／手帳行
  ds.travel = (t, o) => ((o && (o.role === 'last' || o.big)) ? ds.journalPage(t, { kicker: o.role === 'last' ? '最近的一頁' : '' }) : ds.journalLine(t));
  ds.travelSlot = () => ds.nextTrip(null);

  /** 一天的手帳：日期、地點、照片、文字穿插 */
  ds.dayEntry = (o) => {
    const first = o.index === 0;
    const photos = ds.photos(o.photos, { max: first ? photoCount('page') : Math.min(2, photoCount('page') + 1), cls: first ? 'lead' : 'pair' });
    return '<section class="jd' + (first ? ' first' : '') + '"><div class="jd-h"><small>' + esc(o.label) + '</small>' + (o.index ? '<span class="nx">NEXT</span>' : '') + '<h3>' + esc(o.title) + '</h3></div>' + photos +
      (o.notes.length ? o.notes.map((n) => '<p class="jd-note">' + esc(n) + '</p>').join('') : '') +
      '<ul class="jd-places">' + o.places.map((p) => '<li><button data-a="openPlace" data-x="' + p.id + '">' + UI.catIcon(p.category) + '<b>' + esc(p.name) + '</b>' + (o.times[p.id] ? '<small>' + esc(o.times[p.id]) + '</small>' : '') + '</button></li>').join('') + '</ul></section>';
  };

  ds.CHECKLIST = ['這是世界層、旅行層、還是資料層？', '適合 Globe／Page／Section／List／Rail／Timeline／Detail 哪一種？', '有沒有既有元件？有就不要新增視覺元件。', '真的需要卡片嗎？只是為了放背景就不要。', '會不會更像 Dashboard？會就重新設計。'];
})(typeof globalThis !== 'undefined' ? globalThis : window);
