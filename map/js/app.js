/* 我的旅行地圖 — 介面層（第一部分：基礎、元件、首頁、地圖、搜尋、地區頁、篩選）
 * 資料 → 元件 → 頁面。所有頁面都從同一個 repo（Data Layer）讀取。
 */
(function (root) {
  const TM = root.TM, TMS = root.TMStore, TMM = root.TMMap;
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attr = (o) => esc(JSON.stringify(o));

  const S = root.S = {
    repo: null, cfg: null, backend: null, mode: 'loading', loadNote: '', stack: [], tab: 'home',
    filter: TM.emptyFilter(), query: '', recognized: [], nodeFilters: {}, mapMode: 'all', listState: 'min',
    sheet: null, dialog: null, toast: null, assets: null, downloads: null, map: null, mapInfo: null, highlight: null,
  };
  const UI = root.UI = { S, esc, attr, $, views: {}, actions: {}, sheets: {} };
  UI.icon = root.TMIcons.icon;
  const CAT_ICON = { food: 'food', sight: 'sight', shop: 'shop', stay: 'stay', exp: 'exp', move: 'move', other: 'other' };
  /** 分類 icon：內建分類使用線條 icon；使用者自己新增的分類用通用標記 */
  UI.catIcon = (c) => UI.icon(c ? CAT_ICON[c.id || c] || 'pin' : 'pin');

  /* ───────────── 導覽 ───────────── */
  // 底部五個目的地；「＋」是動作（右下角浮動按鈕），不是頁面
  const TABS = ['map', 'trips', 'search', 'favs', 'me'];
  const ROOT = { map: 'home', trips: 'trips', search: 'search', favs: 'favs', me: 'me' };
  S.tabStacks = {};
  UI.top = () => S.stack[S.stack.length - 1];
  UI.go = (view, params, opt) => {
    saveScroll();
    const entry = { view, params: params || {}, scroll: 0 };
    if (opt && opt.replace) S.stack[S.stack.length - 1] = entry; else S.stack.push(entry);
    S.sheet = null; render(true);
  };
  UI.back = () => { if (S.stack.length > 1) { S.stack.pop(); S.sheet = null; render(false); } else UI.tab('map'); };
  /** 切換分頁：保留每個分頁原本的頁面與捲動位置；再點一次目前分頁 → 回到該分頁第一層 */
  UI.tab = (t, opt) => {
    if (t === 'add') return UI.openAdd();
    if (t === 'home') t = 'map';
    if (!TABS.includes(t)) t = 'map';
    saveScroll();
    if (S.tab === t && !(opt && opt.keep)) { if (S.stack.length > 1) S.stack = [S.stack[0]]; else { S.stack[0].scroll = 0; } }
    else {
      if (S.tab) S.tabStacks[S.tab] = S.stack;
      S.tab = t;
      S.stack = (opt && opt.fresh) || !S.tabStacks[t] ? [{ view: ROOT[t], params: {}, scroll: 0 }] : S.tabStacks[t];
    }
    S.sheet = null;
    try { if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t); } catch (e) {}
    render(false);
  };
  /** 進入完整地圖（地圖分頁的第二層），可以帶入要定位的國家或地點 */
  UI.openFullMap = (action) => {
    S.mapInfo = null; // 每次從搜尋／其他頁進入地圖都從乾淨狀態開始，不殘留上一張卡片
    S.mapAction = action || null;
    if (S.tab) S.tabStacks[S.tab] = S.stack;
    saveScroll();
    S.tab = 'map'; S.stack = [{ view: 'home', params: {}, scroll: 0 }, { view: 'fullmap', params: {}, scroll: 0 }];
    S.sheet = null; render(true);
  };
  function saveScroll() { const t = UI.top(); if (t) t.scroll = window.scrollY; }
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.includes(h) && S.tab !== h) UI.tab(h); });

  /* ───────────── 共用工具 ───────────── */
  UI.cfg = () => S.cfg;
  UI.ctx = () => ({ cfg: S.cfg, db: S.repo.db });
  UI.cat = (id) => (id && S.cfg.cat[id]) || null;
  UI.node = (id) => (id && S.cfg.nodes[id]) || null;
  UI.country = (id) => S.cfg.countries.find((c) => c.id === id) || null;
  UI.today = () => TM.ymd(new Date());
  UI.fmtDate = (d) => (d ? d.replace(/-/g, '/') : '');
  UI.areaText = (p, opts) => {
    const n = (id) => UI.node(id) && UI.node(id).name;
    const parts = [];
    if (!(opts && opts.noCountry) && p.countryId) parts.push((UI.country(p.countryId) || {}).flag || '');
    const city = n(p.cityId) || n(p.regionId); if (city) parts.push(city);
    const area = n(p.tourismId) || n(p.adminId); if (area) parts.push(area);
    return parts.filter(Boolean).join(' ');
  };
  UI.grade = (r) => (r ? '<span class="grade ' + r + '">' + r + '</span>' : '<span class="grade none">未評</span>');
  UI.statePill = (st, text) => '<span class="pill ' + st + '">' + (st === 'match' ? '●' : st === 'unknown' ? '○' : '●') + ' ' + esc(text) + '</span>';
  const STATUS = { active: ['營業中', 'match'], temporarilyClosed: ['暫停營業', 'warn'], closed: ['已歇業', 'nomatch'], relocated: ['已搬遷', 'warn'], renamed: ['已改名', 'warn'], unknown: ['狀態未確認', 'unknown'] };
  UI.STATUS = STATUS;
  UI.statusPill = (p, always) => { const s = p.status || 'unknown'; if (!always && (s === 'active' || s === 'unknown')) return ''; const [t, c] = STATUS[s] || STATUS.unknown; return '<span class="pill ' + c + '">' + t + '</span>'; };
  UI.thumb = (p, sum) => {
    const ph = (p.photos || [])[0] || (sum && sum.visits.map((v) => (v.photos || [])[0]).find(Boolean));
    const cat = UI.cat(p.category);
    return ph ? '<img loading="lazy" decoding="async" src="' + esc(TMS.thumbUrl(ph)) + '" alt="">' : UI.catIcon(cat);
  };
  UI.summary = (p) => TM.summarize(S.repo.db, p);

  /** 地點列（列表元件） */
  UI.placeRow = (r, opt) => {
    opt = opt || {};
    const p = r.place, sum = r.sum || UI.summary(p), cat = UI.cat(p.category);
    const tags = Object.keys(sum.tagState).filter((t) => sum.tagState[t] === 1).slice(0, 3).map((t) => S.cfg.tag[t] ? S.cfg.tag[t].label : t);
    const why = (r.checks || []).filter((c) => c.state !== 'match' && c.note).map((c) => UI.statePill(c.state, c.note)).join('');
    const meta = [cat ? cat.label + (p.subcategory ? '・' + p.subcategory : '') : '分類未知', opt.noArea ? '' : UI.areaText(p) || '地區未知'].filter(Boolean).join(' · ');
    const flags = (p.favorite ? '<span class="fav">' + UI.icon('heart') + '</span>' : '') + (p.wishlist && !sum.visits.length ? '<span title="想去">' + UI.icon('wish') + '</span>' : '');
    return '<button class="row' + (S.highlight === p.id ? ' hl' : '') + '" data-a="openPlace" data-x="' + p.id + '" id="row-' + p.id + '">' +
      '<span class="ic">' + UI.thumb(p, sum) + '</span><span class="body"><span class="nm"><span class="t">' + esc(p.name) + '</span>' + flags + UI.statusPill(p) + '</span>' +
      '<span class="meta">' + esc(meta) + '</span>' + (tags.length ? '<span class="tg">' + tags.map((t) => '<i>' + esc(t) + '</i>').join('') + '</span>' : '') +
      (why ? '<span class="why">' + why + '</span>' : '') + '</span>' + UI.grade(sum.rating) + '</button>';
  };
  /** 索引列：編號・名稱・類型・地區・小圖・收藏／去過 */
  UI.ixRow = (p, k, extra) => {
    const sum = UI.summary(p); const c = UI.cat(p.category); const ph = UI.style().photo !== 'low' ? UI.photoOfPlace && UI.photoOfPlace(p) : null;
    return '<button class="ix' + (S.highlight === p.id ? ' hl' : '') + '" data-a="openPlace" data-x="' + p.id + '"><span class="ix-n">' + (k == null ? UI.catIcon(p.category) : String(k + 1).padStart(2, '0')) + '</span><span class="ix-tx"><b>' + esc(p.name) + '</b><small>' +
      esc([c ? c.label + (p.subcategory ? '・' + p.subcategory : '') : '分類未知', UI.areaText(p) || '地區未知'].join('　')) + '</small>' + (extra || '') + '</span>' + (ph ? '<span class="ix-ph"><img loading="lazy" decoding="async" src="' + esc(root.TMStore.thumbUrl(ph)) + '" alt=""></span>' : '') +
      '<span class="ix-f">' + UI.grade(sum.rating) + (p.favorite ? '<i class="fv">' + UI.icon('heart') + '</i>' : '') + (sum.visits.length ? '<i class="vs">去過</i>' : p.wishlist ? '<i class="ws">想去</i>' : '') + '</span></button>';
  };
  UI.rowsFor = (places) => places.map((p) => ({ place: p, sum: UI.summary(p), state: 'match', checks: [] }));
  UI.empty = (t, btn) => '<div class="empty">' + t + (btn ? '<div style="margin-top:12px">' + btn + '</div>' : '') + '</div>';
  UI.header = (title, opt) => {
    opt = opt || {};
    return '<div class="top">' + (opt.noBack ? '' : '<button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button>') +
      '<h1>' + title + '</h1>' + (opt.right || '') + '</div>';
  };
  UI.toast = (msg, action) => {
    S.toast = { msg, action, t: Date.now() };
    renderToast();
    clearTimeout(UI._tt); UI._tt = setTimeout(() => { S.toast = null; renderToast(); }, action ? 6000 : 2600);
  };
  function renderToast() {
    let el = $('#toast');
    if (!S.toast) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.innerHTML = esc(S.toast.msg) + (S.toast.action ? ' <button class="linkbtn" style="color:var(--primary-light);margin-left:10px" data-a="' + S.toast.action.a + '" data-x="' + esc(S.toast.action.x || '') + '">' + esc(S.toast.action.label) + '</button>' : '');
  }
  UI.dialog = (title, body, buttons) => { S.dialog = { title, body, buttons }; renderSheet(); renderNav(); };
  UI.openSheet = (name, params) => { S.sheet = { name, params: params || {} }; renderSheet(); renderNav(); };
  UI.closeSheet = () => { S.sheet = null; S.dialog = null; renderSheet(); renderNav(); };
  UI.async = async (fn, okMsg) => {
    try { const r = await fn(); if (okMsg) UI.toast(okMsg); return r; }
    catch (e) { console.error(e); UI.toast(e && e.code === 'quota_exceeded' ? '⚠️ 儲存失敗：儲存空間已滿，請封存或刪除部分資料' : '⚠️ 儲存失敗：' + (e && e.message ? e.message : e) + '（資料沒有寫入，畫面已還原）'); }
  };

  /* ───────────── 搜尋執行 ───────────── */
  UI.search = (f) => TM.runSearch(UI.ctx(), Object.assign({}, f, { hours: TM.resolveHoursDay(f.hours) }));
  UI.places = () => Object.values(S.repo.db.places).filter((p) => !p.deleted && !p.archived);

  /* ───────────── 首頁 ───────────── */
  UI.views.home = () => {
    if (S.mapInfo && !S.mapInfo.iso) S.mapInfo = null; // 回到首頁地球＝世界層級，不殘留上一次的國家／城市卡
    const db = S.repo.db, ds = UI.ds;
    const all = UI.places();
    const recent = Object.values(db.visits).filter((v) => db.places[v.placeId] && !db.places[v.placeId].archived && !db.places[v.placeId].deleted)
      .sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
    const seen = new Set(), recentList = [];
    for (const v of recent) { if (seen.has(v.placeId)) continue; seen.add(v.placeId); recentList.push({ p: db.places[v.placeId], date: v.visitDate }); if (recentList.length >= 6) break; }
    const memo = Object.values(db.items || {}).filter((it) => it.wantAgain || it.remind || it.kind === 'reminder' || it.kind === 'missed' || it.status === 'notBought')
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 3);
    const wish = all.filter((p) => p.wishlist && !UI.summary(p).visits.length).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 6);
    const tv = S.travel || TM.countryTravel(S.cfg, db);
    const visitedCountries = Object.values(tv).filter((t) => t.trips > 0);
    const cityIds = new Set(Object.values(tv).flatMap((t) => t.cityIds || []));
    const today = UI.today();
    const trips = Object.values(db.trips).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    const nextTrip = trips.filter((t) => t.startDate && t.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    const lastTrip = trips.find((t) => !t.startDate || t.startDate <= today);
    const footN = Object.values(db.visits).filter((v) => db.places[v.placeId] && !db.places[v.placeId].deleted).length;
    const sub = visitedCountries.length ? visitedCountries.length + ' 個國家・' + cityIds.size + ' 個城市' : '轉動地球，從第一個目的地開始';
    const LH = UI.layout();
    const header = ds.pageHeader({ eyebrow: { magazine: 'MY TRAVEL MAGAZINE', ticket: 'PASSPORT · No.' + String(trips.length).padStart(3, '0'), atlas: 'ATLAS INDEX', photo: 'MINIMAL JOURNAL', night: 'NIGHT JOURNAL', essay: 'TRAVEL ESSAYS' }[LH] || 'MY TRAVEL MAP', title: '我的旅行', sub, right: '<button class="roundbtn" data-a="tab" data-x="search" aria-label="搜尋">' + UI.icon('search') + '</button>' });
    // 地球下方：文字＋細線＋小型資訊（不是卡片）
    const under = ds.legend() + '<div class="jr-footline"><span>' + footN + ' 個旅行足跡・點國家在地球上聚焦</span><button class="jr-more" data-a="tab" data-x="trips">全部旅行 →</button></div>';
    const ctry = S.cfg.countries.filter((c) => !c.hidden).map((c) => ({ c, t: tv[c.id] || { trips: 0, places: 0, level: 0 } })).sort((a, b) => b.t.trips - a.t.trips || b.t.places - a.t.places);
    ds.resetSec && ds.resetSec();
    const L = UI.layout();
    // 首頁各區塊（資料相同，版型決定排列）
    const B = {
      header: () => header,
      globe: () => '<section class="globehero" id="homeMapSlot"></section><div class="rtm-cap" id="rtCap"></div><div id="homeCtxSlot" aria-live="polite"></div><div class="globeunder">' + under + '</div>',
      last: () => (!lastTrip && L === 'ticket' ? '' : lastTrip ? ds.journalPage(lastTrip, { kicker: '最近的一頁', link: '打開這趟旅行' }) : ds.empty('還沒有旅行', '第一趟旅行，就從選一個目的地開始。', '<button class="ds-cta" data-a="newTrip">＋ 新增旅行</button>')),
      next: () => ds.nextTrip(nextTrip),
      search: () => ds.searchLine(),
      explore: () => '<div class="jr-sp"></div>' + ds.kicker('探索') + ds.quickExplore(),
      foot: () => ds.section('最近留下的足跡', { more: recentList.length ? ['favsTab', 'visited'] : null }) + (recentList.length ? ds.footprints(recentList) : ds.empty('還沒留下第一個足跡', '去過的第一個地方，就從現在開始。', '<button class="ds-cta" data-a="addFlow" data-x="visited">＋ 新增足跡</button>')),
      memo: () => (memo.length ? ds.kicker('下一次想做什麼？') + '<ul class="jr-lines memo">' + memo.map((it) => '<li><button data-a="openItem" data-x="' + it.id + '"><span class="d">○</span><span class="tx"><b>' + esc(UI.itemTitle ? UI.itemTitle(it) : it.name) + '</b><small>' + esc(it.wantAgain ? '想再一次' : it.kind === 'missed' || it.status === 'notBought' ? '上次沒做到' : '下次記得') + '</small></span></button></li>').join('') + '</ul>' : ''),
      wish: () => ds.section('想去的地方', { more: wish.length ? ['favsTab', 'wish'] : null }) + (wish.length ? ds.wishes(wish) : ds.empty('這裡還空著', '下次旅行，也許就是從這裡開始。', '<button class="ds-cta" data-a="addFlow" data-x="wish">＋ 想去的地方</button>')),
      countries: () => ds.section('我的足跡', { more: ['go', 'manage', '＋ 國家', 'countries'] }) + '<div class="ds-list">' + ctry.filter((x) => x.t.trips || x.t.places).map((x) => ds.countryRow(x.c, x.t)).join('') + '</div>' +
        (ctry.some((x) => !x.t.trips && !x.t.places) ? '<p class="ds-note">還沒去過：' + ctry.filter((x) => !x.t.trips && !x.t.places).map((x) => '<button class="inline" data-a="openNode" data-x="' + x.c.id + '">' + x.c.flag + ' ' + esc(x.c.name) + '</button>').join('　') + '</p>' : ''),
      rule: () => ds.rule({ dot: true }),
      rule2: () => ds.rule(),
      photos: () => { const ph = recentList.map((x) => UI.photoOfPlace(x.p) && { p: x.p, ph: UI.photoOfPlace(x.p) }).filter(Boolean).slice(0, 7); if (RX && UI.rtHomePhotos && UI.rtHomePhotos[RX]) { // 主題照片牆：從最近造訪依序找「有照片」的地點，最多 7 張（不受足跡列表 6 筆的限制）
          const seen2 = new Set(), ph2 = []; for (const v of recent) { if (seen2.has(v.placeId)) continue; seen2.add(v.placeId); const p = db.places[v.placeId], x = UI.photoOfPlace(p); if (x) ph2.push({ p, ph: x }); if (ph2.length >= 7) break; }
          if (ph2.length) return UI.rtHomePhotos[RX](ph2); } return ph.length ? ds.section('最近留下的足跡') + '<div class="pg home-pg n' + ph.length + '">' + ph.map((x, k) => '<button class="g' + k + '" data-a="openPlace" data-x="' + x.p.id + '"><img loading="lazy" decoding="async" src="' + esc(root.TMStore.thumbUrl(x.ph)) + '" alt=""><small>' + esc(x.p.name) + '</small></button>').join('') + '</div>' : B.foot(); },
    };
    const ORDER = {
      journal: ['header', 'globe', 'rule', 'last', 'rule2', 'next', 'search', 'explore', 'foot', 'memo', 'wish', 'countries'],
      magazine: ['header', 'last', 'globe', 'foot', 'next', 'wish', 'countries', 'search'],
      ticket: ['header', 'next', 'last', 'globe', 'search', 'foot', 'countries', 'memo', 'wish'],
      atlas: ['header', 'globe', 'countries', 'rule2', 'last', 'next', 'search'],
      photo: ['header', 'photos', 'last', 'globe', 'wish', 'next', 'search', 'countries'],
      night: ['header', 'globe', 'last', 'next', 'foot', 'memo', 'wish', 'countries', 'search'],
      essay: ['header', 'last', 'rule', 'globe', 'next', 'foot', 'wish', 'countries', 'search'],
    };
    // 8 個文化主題：首頁的區塊順序與版面骨架各自不同（不是同一個版面換色）
    const RX = UI.rtxNow && UI.rtxNow();
    const ORDER_RT = {
      tw: ['header', 'search', 'globe', 'countries', 'last', 'foot', 'next', 'wish'],       // 城市刊物：先查詢，再地圖，地方誌式國家表
      jp: ['header', 'globe', 'last', 'foot', 'countries', 'wish', 'next'],                 // 檔案：地圖為圖版，其後是索引
      us: ['header', 'last', 'globe', 'countries', 'foot', 'next', 'wish', 'search'],       // 報紙：頭條故事先，地圖冊其次
      kr: ['header', 'globe', 'last', 'photos', 'next', 'wish', 'countries', 'foot'],      // 首爾生活誌：世界地圖（FIG.01）→ 最近一趟 → 照片 → 下次還要
      fr: ['header', 'last', 'globe', 'foot', 'wish', 'next', 'countries'],                 // 藝文誌：專題先，地圖作插圖
      it: ['header', 'globe', 'last', 'wish', 'foot', 'next'],                               // 生活誌：大圖版開場
      ch: ['header', 'globe', 'countries', 'last', 'foot', 'next', 'wish'],                // 高山旅行出版：地圖 → 國家索引（01 / 02…）→ 最近旅行
      uk: ['header', 'last', 'globe', 'countries', 'foot', 'wish', 'next'],                 // Gazette：頭版＋地圖插頁＋目錄
      th: ['header', 'last', 'search', 'globe', 'wish', 'countries', 'foot', 'next'],       // 熱帶城市雜誌：本期主打先，地圖色塊其次
      es: ['header', 'globe', 'last', 'countries', 'next', 'wish', 'foot'],                 // 地中海雜誌：大圖版（地球）開場，特輯其次
      au: ['header', 'globe', 'foot', 'last', 'next', 'countries', 'wish'],                 // 海岸戶外誌：寬幅地圖＋地理資訊先
      mx: ['header', 'last', 'countries', 'globe', 'wish', 'next', 'foot'],                 // 色彩當代誌：色塊分區、數字先
    };
    const order = RX && ORDER_RT[RX] ? ORDER_RT[RX] : (ORDER[L] || ORDER.journal);
    const html = order.map((k) => '<div class="hb hb-' + k + '">' + B[k]() + '</div>').join('') + storageLine();
    return { live: true, html: '<div class="home' + (RX ? ' rth rth-' + RX : '') + '">' + html + '</div>', after: () => { mountMap($('#homeMapSlot'), true); } };
  };
  /** 全部分類與次分類（數量自動計算） */
  UI.views.cats = () => {
    const all = UI.places();
    return { live: true, html: UI.header('全部分類') + '<p class="muted" style="margin-top:0">分類代表「要找哪一種旅行資料」；親子、限定、平價等情境請用標籤篩選。</p>' +
      S.cfg.categories.filter((c) => !c.hidden).map((c) => {
        const list = all.filter((p) => p.category === c.id);
        const subs = (c.subs || []).map((sb) => [sb, list.filter((p) => p.subcategory === sb).length]);
        return '<div class="card" style="margin-top:10px"><button class="switch" style="width:100%;background:none;border:0;padding:0;min-height:40px" data-a="quickCat" data-x="' + c.id + '"><span style="font-size:16px"><b>' + UI.catIcon(c) + ' ' + esc(c.label) + '</b></span><span class="muted">' + list.length + ' ›</span></button>' +
          (subs.length ? '<div class="chips" style="margin-top:6px">' + subs.map(([sb, n]) => '<button class="chip sm" data-a="quickSub" data-x="' + c.id + '" data-y="' + esc(sb) + '">' + esc(sb) + ' <span class="n">' + n + '</span></button>').join('') + '</div>' : '') + '</div>';
      }).join('') };
  };
  /** 國家卡片：有紀錄的優先，依旅行次數、最近旅行、地點數排序；左側色條代表旅行次數 */
  function storageLine() {
    if (S.mode === 'cloud') return '<div class="storage">' + UI.icon('cloud') + ' 資料保存在你的 Claude 帳號私人資料庫，只有你看得到 · ' + UI.places().length + ' 個地點</div>';
    return '<div class="storage warn">' + UI.icon('warn') + ' 目前無法連到雲端資料庫，資料只暫存在這台瀏覽器。' + esc(S.loadNote || '') + '請在 Claude 中開啟此頁以保存到雲端。</div>';
  }
  UI.storageLine = storageLine;

  /* ───────────── 地圖（全螢幕） ───────────── */
  let mapWrap = null;
  function ensureMap() {
    if (S.map) return S.map;
    mapWrap = document.createElement('div'); mapWrap.id = 'mapwrap';
    mapWrap.innerHTML = '<div id="map"></div><div id="mapui"></div>';
    document.body.appendChild(mapWrap);
    S.map = root.TMGlobe.createGlobe($('#map', mapWrap), {
      // 點國家：地圖本身平滑 pan + zoom 進入這個國家，同時下方卡片換成這個國家（首頁地球與完整地圖同一套規則）
      // 點國家＝進入這個國家：首頁地球直接切到完整地圖並放大到該國（不再先跳資訊卡、不需要第二次「探索我的地圖」）
      onCountry: (iso, enName) => {
        const cid = S.map.isoToCountry[iso] || ((TM.META_BY_NUM[iso] || {}).id) || null;
        if (!cid) { S.mapInfo = { iso, enName }; renderMapUI(); return; }
        // 首頁：留在首頁，地球平移＋放大聚焦這個國家，下方出現國家資訊卡（不換頁）
        if (S.map.summary) { S.mapInfo = { countryId: cid }; setMapFocus('country', cid); renderMapUI(); S.map.focusCountry(cid, countryDataPts(cid), homeVisible()); return; }
        S.mapInfo = null; setMapFocus('country', cid); renderMapUI(); S.map.focusCountry(cid, countryDataPts(cid), mapVisible()); renderMapUI();
      },
      // 點地圖上的標示：一次只往下一層（在日本點到澀谷的標示 → 先進東京；在東京再點 → 澀谷）
      // 首頁地球（世界層級）點到任何城市標示：一次只進一層 → 先進入它所在的國家
      onCity: (nodeId0) => { if (S.map.summary) { const c0 = TM.nodeCountry(S.cfg, nodeId0); if (c0) { S.mapInfo = { countryId: c0 }; setMapFocus('country', c0); renderMapUI(); S.map.focusCountry(c0, countryDataPts(c0), homeVisible()); } return; } const nodeId = stepDown(nodeId0); S.mapInfo = { cityId: nodeId }; const n = S.cfg.nodes[nodeId]; if (!S.map.summary && n && n.level !== 'country') { S.map.focusNode(nodeId); setMapFocus(nodeLevel(n), nodeId); } renderMapUI(); },
      onCluster: (ids) => {
        if (S.map.summary) { const c0 = ids.map((id) => TM.nodeCountry(S.cfg, id)).find(Boolean); if (c0) { S.mapInfo = { countryId: c0 }; setMapFocus('country', c0); renderMapUI(); S.map.focusCountry(c0, countryDataPts(c0), homeVisible()); return; } }
        // 疊在一起的是「同一條地理路徑」（台中市＋台中市西區）→ 不是兩個城市，直接當成點上層那一個
        const top = ids.find((a) => ids.every((b) => b === a || TM.ancestors(S.cfg, b).some((x) => x.id === a)));
        if (top) { const t2 = stepDown(top); S.map.selNode = t2; S.mapInfo = { cityId: t2 }; const top0 = top; { const top = t2; void top0; if (!S.map.summary) { S.map.focusNode(top); setMapFocus(nodeLevel(S.cfg.nodes[top]), top); } } renderMapUI(); return; }
        S.mapInfo = { cluster: ids }; renderMapUI();
      },
      onEntity: (e) => {
        S.mapInfo = { ent: e };
        // 依目前層級決定點到的是什麼：地區／商圈 → 再放大一層；景點、店家 → Place
        if (e.kind === 'node' && S.cfg.nodes[e.id]) { const nid = stepDown(e.id); if (nid !== e.id) S.mapInfo = { cityId: nid }; S.map.focusNode(nid); setMapFocus(nodeLevel(S.cfg.nodes[nid]), nid); }
        else {
          // 還在國家／地區／城市層級時點到我的地點 → 先進到它所在的下一層地區，到了最細的地區才進入地點
          const f = S.mapFocus || { level: 'world' }; const pl = e.kind === 'mine' && S.repo.db.places[e.id];
          const deep = pl && TM.placeDeepestNode(pl); const nid = deep && stepDown(deep);
          if (nid && ['world', 'country', 'region', 'city'].includes(f.level) && nid !== f.id && S.cfg.nodes[nid]) { S.mapInfo = { cityId: nid }; S.map.focusNode(nid); setMapFocus(nodeLevel(S.cfg.nodes[nid]), nid); }
          else { S.map.focusEntity && S.map.focusEntity(e); setMapFocus('place', e.kind + ':' + e.id); }
        }
        renderMapUI();
      },
      onZoom: () => renderMapUI(true),
      onBlank: () => { if (S.mapInfo) { S.mapInfo = null; renderMapUI(); } else if (S.map.summary && S.mapFocus && S.mapFocus.level !== 'world') A.mapWorld(); },
      onWorldError: () => UI.toast('地球的國界資料載入失敗，請重新整理'),
    });
    UI.initPerf && UI.initPerf();
    mapWrap.addEventListener('click', onClick);
    return S.map;
  }
  function mountMap(slot, homeCard) {
    const m = ensureMap();
    if (homeCard && slot) { mapWrap.classList.add('homecard'); slot.prepend(mapWrap); }
    else { mapWrap.classList.remove('homecard'); document.body.appendChild(mapWrap); }
    m.setSummary(!!homeCard);
    m.setPadding(homeCard ? { top: 0, bottom: 0 } : { top: 104, bottom: 196 });
    mapWrap.classList.remove('hidden');
    updateMapData();
    m.invalidate();
    renderMapUI();
  }
  function hideMap() { if (mapWrap) { mapWrap.classList.add('hidden'); document.body.appendChild(mapWrap); mapWrap.classList.remove('homecard'); } }
  function mapRows() {
    // 首頁地球＝我的整個旅行世界：不套用搜尋條件；完整地圖才顯示搜尋／篩選結果
    if (S.map && S.map.summary) return UI.rowsFor(UI.places()).map((r) => Object.assign(r, { state: 'match' }));
    const res = UI.search(S.filter);
    let rows = res.visible;
    if (S.mapMode === 'visited') rows = rows.filter((r) => r.sum.visits.length);
    if (S.mapMode === 'wish') rows = rows.filter((r) => r.place.wishlist);
    if (S.mapMode === 'fav') rows = rows.filter((r) => r.place.favorite);
    if (['sight', 'food', 'shop', 'stay'].includes(S.mapMode)) rows = rows.filter((r) => r.place.category === S.mapMode);
    if (S.mapMode === 'items') { const ids = new Set(Object.values(S.repo.db.items || {}).filter((i) => i.kind === 'product').flatMap((i) => i.placeIds || [])); rows = rows.filter((r) => ids.has(r.place.id)); }
    return rows;
  }
  function updateMapData() {
    S.travel = TM.countryTravel(S.cfg, S.repo.db); if (!S.map) return;
    S.mapRowsCache = mapRows();
    S.map.searchMode = !S.map.summary && !!(TM.activeFilterCount(S.filter) || S.filter.text);
    // 旅行的目的地也是足跡（還沒記錄地點也會出現在地球上）
    const dm = {}, today = UI.today();
    if (!S.map.searchMode && (S.mapMode === 'all' || S.mapMode === 'visited' || S.map.summary)) {
      for (const t of Object.values(S.repo.db.trips)) {
        const fut = t.startDate && t.startDate > today;
        for (const id of TM.tripDestinations(S.cfg, S.repo.db, t)) { if (S.cfg.nodes[id].level === 'country') continue; const d = dm[id] = dm[id] || { id, trips: 0, upcoming: false }; if (fut) d.upcoming = true; else d.trips++; }
      }
    }
    S.map.setDests(Object.values(dm));
    S.map.setData(S.mapRowsCache, S.cfg, S.travel);
    if (S.map.setEntities) S.map.setEntities(mapEntities());
  }
  /** 地圖上的實體（全部來自同一套資料：內建地區／商圈／夜市、精選景點、我的地點） */
  function mapEntities() {
    const cfg = S.cfg, db = S.repo.db, out = [];
    const mineCurated = new Set();
    const itemsAt = {}; for (const it of Object.values(db.items || {})) for (const id of it.placeIds || []) itemsAt[id] = (itemsAt[id] || 0) + 1;
    for (const r of S.mapRowsCache || []) {
      const p = r.place; if (!TM.hasCoords(p)) continue; if (p.curatedId) mineCurated.add(p.curatedId);
      out.push({ id: p.id, kind: 'mine', type: TM.entityOfPlace(p), name: p.name, lat: p.latitude, lng: p.longitude, fav: !!p.favorite, visited: !!(r.sum && r.sum.visits && r.sum.visits.length), items: itemsAt[p.id] || 0 });
    }
    for (const n of Object.values(cfg.nodes)) if (n.level === 'tourism' && typeof n.lat === 'number' && !n.hidden) out.push({ id: n.id, kind: 'node', type: TM.entityOfNode(n), name: n.label || n.name, lat: n.lat, lng: n.lng });
    for (const p of Object.values(cfg.pois || {})) if (!p.hidden && !mineCurated.has(p.id)) out.push({ id: p.id, kind: 'poi', type: TM.entityOfNode(Object.assign({ level: 'poi' }, p)), name: p.name, lat: p.lat, lng: p.lng, recommended: !!p.recommended });
    return out;
  }
  UI.mapEntities = mapEntities;
  UI.updateMapData = updateMapData;
  function entityInfoHtml(e) {
    const cfg = S.cfg; let path = '', go = '', label = '查看詳情', ex = '';
    if (e.kind === 'poi') { const p = cfg.pois[e.id]; path = p ? TM.geoPath(cfg, p.parent).slice(1).join('・') : ''; go = 'openPoi'; }
    else if (e.kind === 'node') { const n = cfg.nodes[e.id]; path = n ? TM.geoPath(cfg, n.parent).slice(1).join('・') : ''; go = 'openNode'; label = e.type === 'night_market' ? '查看夜市' : e.type === 'shopping_district' ? '查看商圈' : '查看地區'; }
    else { const p = S.repo.db.places[e.id]; path = p ? [UI.areaText(p), p.address].filter(Boolean).join('　') : ''; go = 'openPlace'; ex = e.visited ? '去過' : e.fav ? '收藏' : ''; }
    const src = e.kind === 'poi' ? cfg.pois[e.id] : e.kind === 'node' ? cfg.nodes[e.id] : S.repo.db.places[e.id];
    const acc = src && TM.accuracyOf(src); const conf = src && src.confidence;
    const csrc = src && TM.coordSourceOf ? TM.coordSourceOf(src) : null;
    const status = [acc ? '座標：' + TM.ACCURACY_LABEL[acc] : '', csrc ? '來源：' + (TM.COORD_SOURCE_LABEL[csrc] || csrc) : '', conf === 'low' ? '資料精度有限' : conf === 'high' ? '已查證' : '', acc && acc !== 'exact' && S.map && S.map.level && S.map.level() === 'near' ? '此地點目前只有概略位置' : ''].filter(Boolean).join('・');
    return '<div class="mapinfo ent"><div class="hd"><div><b>' + esc(e.name) + '</b> <i class="tb tb-' + esc(e.type) + '">' + esc(TM.entityLabel(e.type)) + '</i>' + (ex ? ' <span class="pill match">' + ex + '</span>' : '') + '<div class="muted" style="font-size:12px">' + esc(path) + '</div>' + (status ? '<div class="ent-st">' + esc(status) + '</div>' : '') + '</div><button class="x" data-a="mapInfoClose" aria-label="關閉">' + UI.icon('close') + '</button></div>' +
      '<div class="btnrow" style="margin-top:10px"><button class="btn pri sm" data-a="' + go + '" data-x="' + esc(e.id) + '">' + label + ' →</button></div></div>';
  }
  UI.views.fullmap = () => ({ map: true, html: '', after: () => {
    mountMap(null, false);
    // 進入完整地圖：依目前結果自動聚焦（全部足跡／搜尋結果／篩選結果），不從空白世界地圖開始
    const act = S.mapAction; S.mapAction = null;
    setTimeout(() => {
      if (act && act.place) { if (!S.map.focusPlace(act.place, S.repo.db.places[act.place])) UI.toast('這個地點還沒有位置'); }
      else if (act && act.countryZoom) { setMapFocus('country', act.countryZoom); renderMapUI(); S.map.focusCountry(act.countryZoom, countryDataPts(act.countryZoom), mapVisible()); renderMapUI(); }
      else if (act && act.node && S.cfg.nodes[act.node]) { const n = S.cfg.nodes[act.node]; const nid = n.level === 'country' ? null : act.node; const cid = TM.nodeCountry(S.cfg, act.node); if (nid) { S.mapInfo = { cityId: nid }; S.map.focusNode(nid); setMapFocus(nodeLevel(n), nid); } else if (cid) { setMapFocus('country', cid); S.map.focusCountry(cid, countryDataPts(cid), mapVisible()); } renderMapUI(); }
      else if (act && act.country) S.map.focusNode(act.country);
      else {
        // 搜尋某個地區（京都、首爾……）：地球平滑轉到那裡，標記亮起；其他結果：轉到包含全部結果的位置
        const g = S.filter.geo.length === 1 ? S.filter.geo[0] : null;
        const gn = g && S.cfg.nodes[g];
        const sure = S.mapRowsCache.filter((r) => r.state !== 'unknown');
        if (gn && (gn.level !== 'country' || !sure.length)) S.map.focusNode(g);
        else if (!S.map.fitToRows(sure.length ? sure : S.mapRowsCache) && g) S.map.focusNode(g);
        if (gn && gn.level === 'country') { const c = UI.country(g); if (c && c.iso) S.map.selectCountry(c.iso); }
      }
      renderMapUI();
    }, 60);
  } });
  /** 這個國家裡我已有資料的位置（地點座標；沒有座標就用所在城市／行政區） */
  /* ── 地圖層級：world → country → region → city → area → place（每一層：中心、縮放、標示、資訊卡、層級列一起變） ── */
  const nodeLevel = (n) => (!n ? 'world' : n.level === 'country' ? 'country' : n.level === 'region' ? 'region' : n.level === 'city' ? 'city' : n.level === 'poi' ? 'place' : 'area');
  function setMapFocus(level, id) { S.mapFocus = { level, id }; S.mapListOpen = false; }
  /** 依目前所在的層級，把點到的地區換成「下一層」的那一個（不跳層） */
  function stepDown(nodeId) {
    const cfg = S.cfg; const n = cfg.nodes[nodeId]; if (!n || !S.map || S.map.summary) return nodeId;
    const chain = []; for (let x = n, g = 0; x && x.level !== 'country' && g < 12; x = cfg.nodes[x.parent], g++) chain.unshift(x.id);
    const f = S.mapFocus || { level: 'world' };
    if (f.level === 'world' || f.level === 'country') return chain[0] || nodeId;
    const i = chain.indexOf(f.id);
    return i >= 0 && chain[i + 1] ? chain[i + 1] : nodeId;
  }
  UI.mapStepDown = stepDown;
  /** 目前焦點的完整路徑（給層級列與「上一層」用） */
  function mapPath() {
    const f = S.mapFocus; if (!f || f.level === 'world') return [];
    const cfg = S.cfg; const out = [];
    const pushNode = (id) => { const n = cfg.nodes[id]; if (!n) return; if (n.level === 'country') { const c = UI.country(id); out.push({ level: 'country', id, name: c ? c.name : n.name }); return; } out.push({ level: nodeLevel(n), id, name: n.label || n.name }); };
    const chainOf = (nodeId) => { const cid = TM.nodeCountry(cfg, nodeId); if (cid) out.push({ level: 'country', id: cid, name: (UI.country(cid) || {}).name || (TM.META_BY_ID[cid] || {}).zh || cid }); const up = []; for (let n = cfg.nodes[nodeId], g = 0; n && n.level !== 'country' && g < 12; n = cfg.nodes[n.parent], g++) up.push(n.id); for (const id of up.reverse()) pushNode(id); };
    if (f.level === 'country') out.push({ level: 'country', id: f.id, name: (UI.country(f.id) || {}).name || (TM.META_BY_ID[f.id] || {}).zh || f.id });
    else if (f.level === 'place') {
      const [kind, id] = String(f.id).split(':');
      if (kind === 'poi' && cfg.pois[id]) { chainOf(cfg.pois[id].parent); out.push({ level: 'place', id: f.id, name: cfg.pois[id].name }); }
      else { const p = S.repo.db.places[id]; if (p) { const d = TM.placeDeepestNode(p); if (d) chainOf(d); else if (p.countryId) out.push({ level: 'country', id: p.countryId, name: (UI.country(p.countryId) || {}).name || '' }); out.push({ level: 'place', id: f.id, name: p.name }); } }
    } else chainOf(f.id);
    const seen = new Set(); return out.filter((x) => !seen.has(x.level + x.id) && seen.add(x.level + x.id));
  }
  UI.mapState = () => ({ level: (S.mapFocus || {}).level || 'world', id: (S.mapFocus || {}).id || null, path: mapPath().map((x) => x.level + ':' + x.name), globe: S.map && S.map.debug ? S.map.debug.state() : null });
  function mapCrumbHtml(home) {
    const path = mapPath(); if (!path.length) return '';
    return '<nav class="mapcrumb' + (home ? ' home' : '') + '"><button class="mc-up" data-a="mapUp" aria-label="回上一層">←</button><button data-a="mapGo" data-x="world">世界</button>' +
      path.map((x, i) => '<i>›</i>' + (i === path.length - 1 ? '<b>' + esc(x.name) + '</b>' : '<button data-a="mapGo" data-x="' + esc(x.level + '|' + x.id) + '">' + esc(x.name) + '</button>')).join('') + '</nav>';
  }
  /** 首頁地球：卡片在下面時，地球的可見區域 */
  function homeVisible() { const info = $('#mapui .homeinfo'); const el = $('#map'); if (!info || !el) return { top: 46, bottom: 30 }; /* 上方層級列、下方圖例 */ const b = el.getBoundingClientRect(); return { top: 0, bottom: Math.max(0, b.bottom - info.getBoundingClientRect().top) }; }
  UI.actions.mapGo = (x) => {
    if (x === 'world') return A.mapWorld();
    const [level, id] = x.split('|');
    S.mapInfo = null;
    if (level === 'country') { setMapFocus('country', id); S.mapInfo = S.map.summary ? { countryId: id } : null; renderMapUI(); S.map.focusCountry(id, countryDataPts(id), S.map.summary ? homeVisible() : mapVisible()); return; }
    if (level === 'place') return;
    setMapFocus(level, id); S.mapInfo = { cityId: id }; S.map.focusNode(id); renderMapUI();
  };
  UI.actions.mapUp = () => { const path = mapPath(); const up = path[path.length - 2]; if (!up) return A.mapWorld(); A.mapGo(up.level + '|' + up.id); };
  function countryDataPts(cid) {
    const out = [];
    for (const p of UI.places()) { if (p.countryId !== cid) continue; const pos = S.map && S.map.position(p); if (pos) out.push([pos.lng, pos.lat]); }
    return out;
  }
  /** 完整地圖上看得到的區域：扣掉上方搜尋列與下方抽屜 */
  function mapVisible() {
    const top = $('#mapui .maptop'), wd = $('#mapui .wd') || $('#mapui .mapinfo');
    const t = top ? top.getBoundingClientRect().bottom + 40 : 110;
    const b = wd ? Math.max(0, innerHeight - wd.getBoundingClientRect().top) : 200;
    return { top: t, bottom: b };
  }
  /** 國家卡片 → 關閉資訊卡 → 定位這個國家 → 放大到國家層級（下一層：城市／行政區）。所有國家同一套規則 */
  UI.actions.mapCountryZoom = (cid) => {
    if (!UI.country(cid) && !(TM.META_BY_ID && TM.META_BY_ID[cid])) return; // 不在我的國家清單也能看完整地圖（META 後援）
    S.mapInfo = null; if (S.sheet) UI.closeSheet();
    if (!S.map || S.map.summary || UI.top().view !== 'fullmap') { UI.openFullMap({ countryZoom: cid }); return; }
    setMapFocus('country', cid); renderMapUI(); S.map.focusCountry(cid, countryDataPts(cid), mapVisible());
  };
  UI.actions.openFullMap = (x) => { S.mapInfo = null; if (x) { S.filter = Object.assign(TM.emptyFilter(), { geo: [x] }); S.query = ''; S.manual = { geo: [x] }; S.recognized = []; } UI.openFullMap(x ? { country: x } : null); };
  function legendHtml() {
    return '<div class="legend"><b>旅行次數</b>' + TM.TRAVEL_LEVELS.map((l) => '<span><i style="background:var(--map-visited' + l.id + ')"></i>' + (l.id === 0 ? '未去' : l.label.replace(' 次以上', '+').replace(' 次', '')) + '</span>').join('') + '</div>';
  }
  /** 首頁地球聚焦國家時的「選取資訊卡」：固定高度，資料多只在卡片裡捲動；不是下一頁 */
  function countryCtxHtml(cid) {
    const m = (TM.META_BY_ID && TM.META_BY_ID[cid]) || {};
    const c = UI.country(cid) || { id: cid, name: m.zh || cid, flag: m.flag || '' };
    const t = (S.travel || {})[cid] || { trips: 0, places: 0, cityIds: [] };
    const places = UI.places().filter((p) => p.countryId === cid);
    const ids = new Set(places.map((p) => p.id));
    const cnt = (k) => places.filter((p) => p.category === k).length;
    const prods = Object.values(S.repo.db.items || {}).filter((it) => !it.deleted && it.kind === 'product' && (it.placeIds || []).some((x) => ids.has(x))).length;
    const cities = (t.cityIds || []).map((id) => UI.node(id)).filter(Boolean);
    return '<div class="mapinfo hctx" data-hctx="' + esc(cid) + '"><div class="hctx-h"><span class="f">' + (c.flag || '') + '</span><div><b>' + esc(c.name) + '</b><small>' + esc((m.en || '').toUpperCase()) + '</small></div><button class="x" data-a="mapWorld" aria-label="回到全球">' + UI.icon('x') + '</button></div>' +
      '<div class="hctx-b"><p class="hctx-l">' + (t.trips ? '我的旅行・去過 ' + t.trips + ' 次' : '還沒去過') + '</p><p class="hctx-l2">' + cities.length + ' 個城市 · ' + places.length + ' 個地點</p>' +
      '<p class="hctx-s">' + esc(['收藏 ' + places.filter((p) => p.favorite).length, '景點 ' + cnt('sight'), '餐廳 ' + cnt('food'), '購物 ' + cnt('shop'), '住宿 ' + cnt('stay'), '商品 ' + prods].join(' · ')) + '</p>' +
      (cities.length ? '<div class="chips">' + cities.map((n) => '<button class="chip sm" data-a="openNode" data-x="' + n.id + '">' + esc(n.label || n.name) + '</button>').join('') + '</div>' : '') +
      (t.firstDate ? '<p class="hctx-s">第一次 ' + t.firstDate.slice(0, 4) + '・最近一次 ' + t.lastDate.slice(0, 4) + '</p>' : '') + '</div>' +
      '<div class="hctx-f">' + (UI.country(cid) ? '<button class="linkbtn" data-a="openNode" data-x="' + esc(cid) + '">查看' + esc(c.name) + '全部資料 →</button>' : '<button class="linkbtn" data-a="addCountryFromMap" data-x="' + esc(m.num || '') + '" data-y="' + esc(m.en || '') + '">＋ 加入我的國家</button>') +
      '<button class="linkbtn muted" data-a="mapCountryZoom" data-x="' + esc(cid) + '">完整地圖</button></div></div>';
  }
  function countryInfoHtml(cid) {
    if (S.map && S.map.summary) return countryCtxHtml(cid);
    const c = UI.country(cid); if (!c) return '';
    const t = (S.travel || {})[cid] || { trips: 0, places: 0, cityIds: [] };
    const cities = (t.cityIds || []).map((id) => UI.node(id) && (UI.node(id).label || UI.node(id).name)).filter(Boolean);
    return '<div class="mapinfo ccard" data-a="mapCountryZoom" data-x="' + c.id + '"><div class="hd"><span class="f">' + c.flag + '</span><div><b>' + esc(c.name) + '</b><span class="cgo">查看' + esc(c.name) + '旅行 →</span><div class="muted" style="font-size:12px">' + (t.trips ? '旅行 ' + t.trips + ' 次' : '還沒有旅行紀錄') + '</div></div><button class="x" data-a="mapInfoClose" aria-label="關閉">✕</button></div>' +
      '<div class="stats"><span>旅行 <b>' + (t.trips || 0) + '</b> 次</span><span><b>' + (t.places || 0) + '</b> 個地點</span><span><b>' + cities.length + '</b> 個城市</span></div>' +
      (t.firstDate ? '<div class="muted" style="font-size:12.5px;margin:-4px 0 6px">第一次 ' + t.firstDate.slice(0, 4) + '　最近一次 ' + t.lastDate.slice(0, 4) + '</div>' : '') +
      (cities.length ? '<div class="muted" style="font-size:12.5px;margin-bottom:10px">去過：' + esc(cities.slice(0, 8).join('・')) + (cities.length > 8 ? '……' : '') + '</div>' : '') +
      (S.map && S.map.summary ? '<button class="btn pri block" data-a="mapCountryZoom" data-x="' + c.id + '">查看' + esc(c.name) + '旅行 →</button>' : UI.memoriesBox(c.id) + '<div class="btnrow" style="margin-top:10px"><button class="btn sm" data-a="openNode" data-x="' + c.id + '">分類瀏覽</button><button class="btn pri sm" data-a="mapCountryFilter" data-x="' + c.id + '">只看' + esc(c.name) + '</button></div>') + '</div>';
  }
  /** 點城市：我的旅行、各分類數量，再進入詳細資料（地球 → 國家 → 城市 → 詳細資料） */
  function cityInfoHtml(nodeId) {
    const n = UI.node(nodeId); if (!n) return '';
    const db = S.repo.db;
    const inNode = (p) => p.regionId === nodeId || p.cityId === nodeId || p.adminId === nodeId || p.tourismId === nodeId;
    const places = UI.places().filter(inNode);
    const ids = new Set(places.map((p) => p.id));
    const visits = Object.values(db.visits).filter((v) => ids.has(v.placeId));
    const today = UI.today();
    const under = (id) => id === nodeId || TM.ancestors(S.cfg, id).some((a) => a.id === nodeId);
    const trips = Object.values(db.trips).filter((t) => TM.tripDestinations(S.cfg, db, t).some(under) || visits.some((v) => v.tripId === t.id)).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    const pastN = trips.filter((t) => !(t.startDate && t.startDate > today)).length;
    const items = Object.values(db.items || {}).filter((it) => it.kind === 'product' && (it.placeIds || []).some((id) => ids.has(id)));
    const cnt = (c) => places.filter((p) => p.category === c).length;
    const country = UI.country(TM.nodeCountry(S.cfg, nodeId));
    const anc = TM.ancestors(S.cfg, nodeId).slice(1, -1).map((x) => x.name);
    const stat = (icon, label, v, a, x) => '<button class="cstat" data-a="' + a + '" data-x="' + esc(x) + '"' + (v ? '' : ' disabled') + '>' + UI.icon(icon) + '<span>' + label + '</span><b>' + v + '</b></button>';
    const isC = n.level === 'country';
    return '<div class="mapinfo' + (isC ? ' ccard" data-a="mapCountryZoom" data-x="' + nodeId : '') + '"><div class="hd"><span class="f">' + (country ? country.flag : '') + '</span><div><b>' + esc(n.label || n.name) + '</b>' + (isC ? '<span class="cgo">查看' + esc(n.label || n.name) + '地圖 →</span>' : '') + '<div class="muted" style="font-size:12px">' + (isC ? '' : esc(UI.destPath(nodeId).split(' › ').slice(0, -1).join(' › ')) + (n.type && n.type !== 'city' ? '・' + esc(((root.TM_DEFAULTS.DEST_TYPES || []).find((x) => x.id === n.type) || {}).label || '') : '')) + '</div></div><button class="x" data-a="mapInfoClose" aria-label="關閉">✕</button></div>' +
      '<div class="flabel" style="margin:10px 0 4px">我的旅行' + (pastN ? '・去過 ' + pastN + ' 次' : '') + '</div>' +
      (trips.length ? '<div class="chips" style="margin:0 0 8px">' + trips.slice(0, 4).map((t) => '<button class="chip sm" data-a="openTrip" data-x="' + t.id + '">' + UI.icon(t.startDate && t.startDate > today ? 'calendar' : 'route') + ' ' + esc(t.name) + '</button>').join('') + '</div>' : '<div class="muted" style="font-size:12.5px;margin-bottom:8px">' + (visits.length ? '去過 ' + visits.length + ' 次（還沒有歸到旅行）' : '還沒有造訪紀錄') + '</div>') +
      // 地圖上下文：一行精簡統計（不再是六格大按鈕），細節進入「全部資料」再看
      (S.map && !S.map.summary ? '<div class="mctx-s">' + esc(['收藏 ' + places.filter((p) => p.favorite).length, '景點 ' + cnt('sight'), '餐廳 ' + cnt('food'), '購物 ' + cnt('shop'), '住宿 ' + cnt('stay'), '商品 ' + items.length].join(' · ')) + '</div>' :
      '<div class="cstats">' + stat('heart', '收藏', places.filter((p) => p.favorite).length, 'openNode', nodeId) + stat('sight', '景點', cnt('sight'), 'openNode', nodeId) + stat('food', '餐廳', cnt('food'), 'openNode', nodeId) +
        stat('shop', '購物', cnt('shop'), 'openNode', nodeId) + stat('stay', '住宿', cnt('stay'), 'openNode', nodeId) + stat('item', '商品', items.length, 'openNode', nodeId) + '</div>') +
      '<div class="btnrow" style="margin-top:10px">' + (S.map && !S.map.summary ? '<button class="btn sm" data-a="mapCountryFilter" data-x="' + nodeId + '">只看這裡</button>' : '') + '<button class="btn pri sm" data-a="openNode" data-x="' + nodeId + '">查看' + esc(n.label || n.name) + '全部資料 ›</button></div></div>';
  }
  /** 畫面上靠在一起的城市：先選一個 */
  function clusterInfoHtml(ids) {
    const rows = ids.map((id) => UI.node(id)).filter(Boolean);
    return '<div class="mapinfo"><div class="hd"><div><b>這一帶有 ' + rows.length + ' 個城市</b><div class="muted" style="font-size:12px">選一個看我的資料</div></div><button class="x" data-a="mapInfoClose" aria-label="關閉">✕</button></div>' +
      '<div class="chips" style="margin-top:10px">' + rows.map((n) => '<button class="chip" data-a="mapCity" data-x="' + n.id + '">' + UI.icon('pin') + ' ' + esc(n.name) + '</button>').join('') + '</div></div>';
  }
  function renderMapUI(light) {
    if (UI.rt) UI.rt.sync();
    const ui = mapWrap && $('#mapui', mapWrap); if (!ui || mapWrap.classList.contains('hidden')) return;
    const home = mapWrap.classList.contains('homecard');
    const tier = S.map.tier();
    const rows = S.mapRowsCache || [];
    const n = TM.activeFilterCount(S.filter) + (S.filter.text ? 1 : 0);
    const ppk = S.map.ppk || 0;
    const hint = ppk >= 12 ? '最近距離：景點・夜市・商家・我的足跡' : ppk >= 4 ? '靠近：景點・夜市・商圈・我的足跡' : ppk >= 0.8 ? '放大：地區・商圈' : tier === 'area' ? '已放大：顯示區域' : '轉動地球・點國家或城市・放大看商圈與景點';
    const unplaced = rows.filter((r) => !S.map.position(r.place)).length;
    let info = '';
    if (S.mapInfo && S.mapInfo.ent) info = entityInfoHtml(S.mapInfo.ent);
    else if (S.mapInfo && S.mapInfo.countryId) info = countryInfoHtml(S.mapInfo.countryId);
    else if (S.mapInfo && S.mapInfo.cityId) info = cityInfoHtml(S.mapInfo.cityId);
    else if (S.mapInfo && S.mapInfo.cluster) info = clusterInfoHtml(S.mapInfo.cluster);
    else if (S.mapInfo && S.mapInfo.iso) {
      const mm = TM.META_BY_NUM[S.mapInfo.iso];
      info = '<div class="mapinfo"><div class="hd"><span class="f">' + (mm ? mm.flag : '🏳️') + '</span><div><b>' + esc(mm ? mm.zh : S.mapInfo.enName) + '</b><div class="muted" style="font-size:12px">' + esc(mm ? mm.en : '') + '</div></div><button class="x" data-a="mapInfoClose" aria-label="關閉">' + UI.icon('close') + '</button></div>' +
        '<div class="stats">還沒有旅行紀錄（未去過）</div><button class="btn soft block" data-a="addCountryFromMap" data-x="' + esc(S.mapInfo.iso) + '" data-y="' + esc(S.mapInfo.enName) + '">＋ 把這個國家加入我的旅行地圖</button></div>';
    }
    if (light && $('.zoomhint', ui)) { $('.zoomhint', ui).textContent = hint; return; }
    // 沒有 ＋／−／定位按鈕：單指拖曳、雙指縮放、點地理區域進入下一層；回上一層用地圖上方的層級列
    const tools = mapCrumbHtml(home);
    if (home) {
      // 國家選取資訊卡放在地球「下方」（不疊在地球上），地球整塊都看得到；其他資訊卡維持原本位置
      if (UI.rtMapCaption) UI.rtMapCaption();
    const isCtx = info && info.indexOf('hctx') >= 0; const slot = $('#homeCtxSlot');
      if (slot) slot.innerHTML = isCtx ? info : '';
      ui.innerHTML = tools + (info && !(isCtx && slot) ? '<div class="homeinfo">' + info + '</div>' : legendHtml());
      return;
    }
    const focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.i === 'mapQ';
    ui.innerHTML = '<div class="maptop"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><div class="searchbox">' + UI.icon('search') + '<input data-i="mapQ" type="text" enterkeyhint="search" placeholder="搜尋地圖上的地點" value="' + esc(S.query) + '" autocomplete="off"></div>' +
      '<button class="iconbtn" data-a="openFilter" data-x="search">' + UI.icon('filter') + '篩選' + (n ? ' ' + n : '') + '</button></div>' + (stateBarHtml() || '<div class="zoomhint">' + hint + '</div>') + tools + (info || tools || tier === 'area' || tier === 'pin' ? '' : legendHtml().replace('class="legend"', 'class="legend full"')) +
      (info || worldDrawer(rows, unplaced));
    if (focused) { const i = $('[data-i="mapQ"]', ui); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }
  UI.renderMapUI = renderMapUI;
  /** 完整地圖：我的旅行世界（上方統計、下方抽屜：旅行足跡／最近去過／收藏地點／熱門目的地） */
  function worldDrawer(rows, unplaced) {
    rows = rows || [];
    const db = S.repo.db;
    const tv = S.travel || TM.countryTravel(S.cfg, db, UI.today());
    const cs = Object.values(tv).filter((t) => t.trips > 0);
    const cities = new Set(cs.flatMap((t) => t.cityIds || []));
    const foot = Object.values(db.visits).filter((v) => db.places[v.placeId] && !db.places[v.placeId].deleted);
    const tab = S.mapTab || 'foot';
    const stats = '<div class="wd-stats"><div><b>' + cs.length + '</b><small>國家</small></div><div><b>' + cities.size + '</b><small>城市</small></div><div><b>' + Object.keys(db.trips).length + '</b><small>旅程</small></div><div><b>' + foot.length + '</b><small>足跡</small></div></div>';
    const tabs = [['foot', '旅行足跡'], ['recent', '最近去過'], ['fav', '收藏地點'], ['hot', '熱門目的地']];
    const mc = S.map && S.map.mapCountry;
    if (mc && UI.rt && UI.rt.drawerHead) {
      const inC = (p) => p && p.countryId === mc;
      rows = rows.filter((r) => inC(r.place));
      const body2 = tab === 'fav' ? (UI.places().filter((p) => p.favorite && inC(p)).map((p) => UI.ixRow(p, null)).join('') || '<p class="muted">這個國家還沒有收藏</p>') : tab === 'recent' ? (foot.filter((v) => inC(db.places[v.placeId])).sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || '')).slice(0, 12).map((v) => UI.ixRow(db.places[v.placeId], null)).join('') || '<p class="muted">這個國家還沒有造訪紀錄</p>') : mapListHtml(rows, rows.filter((r) => !S.map.position(r.place)).length);
      // 國家的地圖上下文卡：國名＋摘要＋這個國家裡可以再進入的地方（點了＝地圖進入那一層）；足跡清單在「查看全部資料」裡
      if (!S.mapListOpen) {
        const tv2 = (S.travel || {})[mc] || {};
        const mine = (tv2.cityIds || []).map((id) => S.cfg.nodes[id]).filter(Boolean);
        const kids = Object.values(S.cfg.nodes).filter((n) => n.parent === mc && !n.hidden && typeof n.lat === 'number' && !mine.includes(n)).sort((a, b) => (b.popular ? 1 : 0) - (a.popular ? 1 : 0)).slice(0, 24);
        const chipN = (n, on) => '<button class="chip sm' + (on ? ' on' : '') + '" data-a="mapCity" data-x="' + n.id + '">' + esc(n.label || n.name) + '</button>';
        return '<div class="wd rt-wd mctx">' + UI.rt.drawerHead(mc) + '<div class="wd-b">' +
          (mine.length ? '<div class="mctx-k">我去過</div><div class="chips">' + mine.map((n) => chipN(n, true)).join('') + '</div>' : '') +
          (kids.length ? '<div class="mctx-k">' + esc(((TM.META_BY_ID[mc] || {}).labels || {}).region || '地區') + '</div><div class="chips">' + kids.map((n) => chipN(n, false)).join('') + '</div>' : '<p class="muted" style="font-size:12.5px">這個國家的地區資料尚未建立，地圖上只有國界。</p>') +
          (rows.length ? '<button class="linkbtn" style="margin-top:8px" data-a="mapListOpen">看這個國家的 ' + rows.length + ' 個足跡 →</button>' : '') + '</div></div>';
      }
      return '<div class="wd rt-wd">' + UI.rt.drawerHead(mc) + '<div class="ds-tabs scroll wd-tabs">' + tabs.slice(0, 3).map(([k, l]) => '<button class="' + (tab === k ? 'on' : '') + '" data-a="mapTab" data-x="' + k + '">' + l + '</button>').join('') + '</div><div class="wd-b">' + (tab === 'foot' ? body2 : '<div class="ixl">' + body2 + '</div>') + '</div></div>';
    }
    let body = '';
    if (tab === 'foot') body = mapListHtml(rows, unplaced);
    else if (tab === 'recent') { const seen = new Set(); const list = foot.sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || '')).filter((v) => !seen.has(v.placeId) && seen.add(v.placeId)).slice(0, 12); body = list.length ? '<div class="ixl">' + list.map((v) => UI.ixRow(db.places[v.placeId], null, '<span class="wd-d">' + esc((v.visitDate || '').replace(/-/g, '/')) + '</span>')).join('') + '</div>' : '<p class="muted">還沒有足跡</p>'; }
    else if (tab === 'fav') { const list = UI.places().filter((p) => p.favorite); body = list.length ? '<div class="ixl">' + list.slice(0, 20).map((p) => UI.ixRow(p, null)).join('') + '</div>' : '<p class="muted">還沒有收藏</p>'; }
    else { const hot = Object.values(S.cfg.nodes).filter((n) => n.popular && !n.hidden && ['city', 'region'].includes(n.level)).slice(0, 24); body = '<div class="chips">' + hot.map((n) => '<button class="chip sm" data-a="openNode" data-x="' + n.id + '">' + esc(n.label || n.name) + '</button>').join('') + '</div>'; }
    return '<div class="wd"><div class="wd-h"><span>我的旅行世界</span>' + stats + '</div><div class="ds-tabs scroll wd-tabs">' + tabs.map(([k, l]) => '<button class="' + (tab === k ? 'on' : '') + '" data-a="mapTab" data-x="' + k + '">' + l + '</button>').join('') + '</div><div class="wd-b">' + body + '</div></div>';
  }
  UI.actions.mapTab = (x) => { S.mapTab = x; renderMapUI(); };
  UI.actions.mapListOpen = () => { S.mapListOpen = !S.mapListOpen; renderMapUI(); };
  /** 目前地圖顯示的「結果狀態」：每個條件一個 chip，可個別移除 */
  function filterChips(f) {
    const out = [];
    if (f.text) out.push(['text', '', '搜尋：' + f.text]);
    for (const g of f.geo) out.push(['geo', g, UI.node(g) ? UI.node(g).label || UI.node(g).name : g]);
    for (const c of f.categories) out.push(['categories', c, (UI.cat(c) || {}).label]);
    for (const c of f.subcategories) out.push(['subcategories', c, c]);
    for (const t of f.tags) out.push(['tags', t, '#' + (S.cfg.tag[t] ? S.cfg.tag[t].label : t)]);
    if (f.minRating) out.push(['minRating', '', f.minRating + ' 以上']);
    if (f.hours) out.push(['hours', '', '營業 ' + f.hours.start + '–' + f.hours.end]);
    if (f.favoritesOnly) out.push(['favoritesOnly', '', '收藏']);
    if (f.wish !== 'any') out.push(['wish', '', '想去']);
    if (f.revisitWish) out.push(['revisitWish', '', '想再去']);
    if (f.visited !== 'any') out.push(['visited', '', f.visited === 'yes' ? '去過' : '還沒去過']);
    for (const c of f.companions || []) out.push(['companions', c, '同行 ' + (((S.cfg.companions || []).find((x) => x.id === c)) || {}).label]);
    for (const c of f.revisit) out.push(['revisit', c, '再訪：' + ((S.cfg.revisits.find((r) => r.id === c)) || {}).label]);
    for (const c of f.status) out.push(['status', c, (UI.STATUS[c] || [c])[0]]);
    for (const k in f.data) if (f.data[k] !== 'any') out.push(['data', k, ({ address: '地址', hours: '營業時間', geo: '行政區', phone: '電話', website: '網站' }[k]) + (f.data[k] === 'known' ? '有資料' : '未知')]);
    if (f.completeOnly) out.push(['completeOnly', '', '只看資料完整']);
    return out;
  }
  UI.actions.chipX = (x, el) => {
    const f = S.filter, k = el.dataset.k;
    if (k === 'text') { f.text = ''; S.query = ''; }
    else if (Array.isArray(f[k])) f[k] = f[k].filter((v) => v !== x);
    else if (k === 'data') f.data[x] = 'any';
    else if (k === 'wish' || k === 'visited') f[k] = 'any';
    else f[k] = k === 'minRating' || k === 'hours' ? null : false;
    S.manual = JSON.parse(JSON.stringify(f)); S.recognized = describeFilter(f);
    updateMapData(); if (UI.top().view === 'fullmap' && S.map) S.map.fitToRows(S.mapRowsCache, { top: 110, bottom: 190 });
    render(); renderMapUI();
  };
  function mapListHtml(rows, unplaced) {
    const modes = [['all', '全部'], ['visited', '去過'], ['sight', '景點'], ['food', '餐廳'], ['shop', '購物'], ['stay', '住宿'], ['items', '商品'], ['fav', '收藏'], ['wish', '想去']];
    const chips = filterChips(S.filter);
    const full = S.listState === 'full';
    const total = UI.places().length;
    if (!total) return '<div class="maplist"><div class="mb" style="padding:14px"><b>還沒有旅行足跡</b><p class="muted" style="margin:4px 0 10px">新增第一個去過的地方，地圖就會出現足跡。</p><button class="btn pri block" data-a="addFlow" data-x="visited">＋ 新增旅行足跡</button></div></div>';
    const card = (r) => { const p = r.place, c = UI.cat(p.category); return '<button class="mcard' + (S.highlight === p.id ? ' hl' : '') + '" id="mcard-' + p.id + '" data-a="mapFocus" data-x="' + p.id + '"><span class="t">' + UI.catIcon(c) + esc(p.name) + '</span><span class="m">' + esc(UI.areaText(p, { noCountry: true }) || '地區未知') + '</span><span class="g">' + UI.grade(r.sum.rating) + (r.state === 'unknown' ? '<span class="pill unknown">部分未知</span>' : '') + (S.map && !S.map.position(p) ? '<span class="pill unknown">沒有位置</span>' : '') + '</span></button>'; };
    return '<div class="maplist ' + (full ? 'full' : '') + '">' +
      '<div class="mstate"><b>' + (chips.length ? rows.length + ' 個結果' : '全部旅行足跡・' + rows.length + ' 個地點') + '</b>' + (unplaced ? '<span class="muted">（' + unplaced + ' 個沒有位置）</span>' : '') +
      '<button class="linkbtn" style="margin-left:auto" data-a="mapListToggle">' + (full ? UI.icon('globe') + ' 地球' : UI.icon('list') + ' 列表') + '</button></div>' +
      '<div class="chips scroll" style="padding:0 2px 8px">' + modes.map(([k, l]) => '<button class="chip sm' + (S.mapMode === k ? ' on' : '') + '" data-a="mapMode" data-x="' + k + '">' + l + '</button>').join('') + '</div>' +
      (full ? '<div class="mb">' + (rows.length ? '<div class="list">' + rows.slice(0, 300).map((r) => UI.placeRow(r).replace('data-a="openPlace"', 'data-a="mapFocus"').replace('id="row-', 'id="mrow-')).join('') + '</div>' : UI.empty('沒有符合的地點')) + '</div>'
        : (rows.length ? '<div class="hscroll mcards" id="mcards">' + rows.slice(0, 120).map(card).join('') + '</div>' : '<div class="mini-empty" style="margin:0 12px 12px">沒有符合的地點　<button class="btn sm" data-a="clearFilter">清除條件</button></div>')) +
      '<div class="attr">國界與海岸線 © Natural Earth</div></div>';
  }
  function stateBarHtml() {
    const chips = filterChips(S.filter);
    if (!chips.length) return '';
    return '<div class="statebar"><div class="chips scroll" style="margin:0;padding:0">' + chips.map(([k, v, l]) => '<button class="chip sm on" data-a="chipX" data-k="' + k + '" data-x="' + esc(v) + '">' + esc(l) + ' ✕</button>').join('') + '<button class="chip sm" data-a="clearFilter">清除全部</button></div></div>';
  }

  /* ───────────── 搜尋 ───────────── */
  UI.views.search = () => {
    const res = UI.search(S.filter);
    const b = res.buckets;
    const n = TM.activeFilterCount(S.filter);
    const quick = (S.cfg.quickFilters || []);
    const qOn = (qf) => (qf.hours && S.filter.hours && S.filter.hours.start === qf.hours.start && S.filter.hours.end === qf.hours.end) || (qf.minRating && S.filter.minRating === qf.minRating) || (qf.tag && S.filter.tags.includes(qf.tag)) || (qf.sub && S.filter.subcategories.includes(qf.sub));
    let ixN = 0;
    const withMap = (r) => { const why = (r.checks || []).filter((c) => c.state !== 'match' && c.note).map((c) => UI.statePill(c.state, c.note)).join(''); return UI.ixRow(r.place, ixN++, why ? '<span class="why">' + why + '</span>' : ''); };
    const hasAny = !!(S.filter.text || n);
    const unkTitle = S.filter.hours && !S.filter.geo.length && !S.filter.tags.length ? '營業時間未知' : '部分資料未知';
    const vis = (rows) => rows.filter((r) => r.state === 'match' || (r.state === 'unknown' && S.filter.showUnknown));
    // 各類結果（全部來自同一個資料層）
    const text = S.filter.text;
    const items = Object.values(S.repo.db.items || {});
    const itemHits = text ? TM.searchItems(S.cfg, S.repo.db, text) : (hasAny ? [] : items);
    const products = itemHits.filter((i) => i.kind === 'product');
    const foods = itemHits.filter((i) => ['food', 'drink', 'dessert'].includes(i.kind));
    const placeRows = vis(res.rows);
    const stayRows = placeRows.filter((r) => r.place.category === 'stay');
    const trips = text ? TM.searchTrips(S.cfg, S.repo.db, text) : (hasAny ? [] : Object.values(S.repo.db.trips).sort((x, y) => (y.startDate || '').localeCompare(x.startDate || '')));
    const tabs = [['all', '全部', null], ['places', '地點', placeRows.length], ['products', '商品', products.length], ['foods', '食物', foods.length], ['stays', '住宿', stayRows.length], ['trips', '旅行', trips.length]];
    const tab = S.searchTab || 'all';
    const sec = (st, title, rows) => rows.length ? '<div class="bucket"><span class="dot ' + st + '"></span>' + title + '<span class="cnt">' + rows.length + '</span></div><div class="list">' + rows.slice(0, 200).map(withMap).join('') + '</div>' : '';
    const placesBody = () => (!UI.places().length ? UI.empty('還沒有地點。去過哪裡，就從這裡開始建立你的旅行地圖。', '<button class="btn pri sm" data-a="addFlow" data-x="visited">＋ 新增第一個地點</button>') :
      sec('match', hasAny ? '符合' : '全部地點', b.match) +
      (S.filter.showUnknown ? sec('unknown', unkTitle, b.unknown) : (b.unknown.length ? '<p class="muted" style="margin-top:12px">已隱藏 ' + b.unknown.length + ' 個資料未知的地點（篩選 → 顯示未知資料）</p>' : '')) +
      (b.nomatch.length ? (S.filter.showNoMatch ? sec('nomatch', '已知不符合', b.nomatch) + '<button class="morebtn" data-a="toggleNoMatch">隱藏不符合</button>' : '<button class="morebtn" data-a="toggleNoMatch">顯示不符合（' + b.nomatch.length + '）</button>') : '') +
      (!b.match.length && !b.unknown.length && !b.nomatch.length ? UI.empty('找不到「' + esc(S.query) + '」。', '<button class="btn soft sm" data-a="addFlow" data-x="place" data-y="' + esc(S.filter.text) + '">＋ 用這個名稱新增地點</button>') : ''));
    const itemList = (arr, empty, kind) => arr.length ? '<div class="list" style="margin-top:12px">' + arr.slice(0, 200).map((i) => UI.itemRow(i)).join('') + '</div>' : '<div style="margin-top:12px">' + UI.empty(empty, '<button class="btn soft sm" data-a="addItemFlow" data-x="' + kind + '">＋ 新增' + (kind === 'product' ? '商品' : '食物') + '</button>') + '</div>';
    const tripRow = (t) => UI.ds.travel(t, { role: 'list' });
    const tripList = (arr) => arr.length ? '<div class="ds-trips" style="margin-top:12px">' + arr.map(tripRow).join('') + '</div>' : '<div style="margin-top:12px">' + UI.empty(hasAny ? '沒有符合的旅行。' : '還沒有旅行。建立第一趟旅行。', '<button class="btn soft sm" data-a="newTrip">＋ 新增旅行</button>') + '</div>';
    const more = (k, l) => '<button class="more" data-a="searchTab" data-x="' + k + '">查看全部 ›</button>';
    const group = (title, k, count, inner) => count ? UI.ds.section(title, { count, more: ['searchTab', k] }) + inner : '';
    // 目的地結果：地圖型（座標＋去過幾次），點進去是「我與這個地方的關係」
    const destIds = (S.filter.geo || []).filter((g) => S.cfg.nodes[g]);
    const destHtml = destIds.length && (tab === 'all') ? UI.ds.section('目的地') + '<div class="ds-list">' + destIds.map((g) => { const nd = S.cfg.nodes[g]; const dt = TM.destinationTravel(S.cfg, S.repo.db, UI.today())[g] || { trips: 0 }; return UI.ds.row({ a: 'openNode', x: g, lead: '<span class="globe-ic">' + UI.icon('globe') + '</span>', title: esc(nd.label || nd.name), meta: esc([UI.destPath(g).split(' › ').slice(0, -1).join('・'), UI.coordOf(g), dt.trips ? '去過 ' + dt.trips + ' 次' : dt.visits ? dt.visits + ' 個足跡' : '還沒去過'].filter(Boolean).join('　')) }); }).join('') + '</div>' : '';
    let body;
    if (tab === 'places') body = placesBody();
    else if (tab === 'products') body = itemList(products, '還沒有商品。記錄旅途中買到的東西與價格。', 'product');
    else if (tab === 'foods') body = itemList(foods, '還沒有食物紀錄。', 'food');
    else if (tab === 'stays') body = stayRows.length ? '<div class="list" style="margin-top:12px">' + stayRows.map(withMap).join('') + '</div>' : '<div style="margin-top:12px">' + UI.empty('沒有住宿資料。', '<button class="btn soft sm" data-a="addFlow" data-x="stay">＋ 新增住宿</button>') + '</div>';
    else if (tab === 'trips') body = tripList(trips);
    else {
      body = !hasAny || (!products.length && !foods.length && !trips.length) ? placesBody() :
        (group('地點', 'places', placeRows.length, '<div class="list">' + placeRows.slice(0, 5).map(withMap).join('') + '</div>') +
        group('商品', 'products', products.length, '<div class="list">' + products.slice(0, 3).map((i) => UI.itemRow(i)).join('') + '</div>') +
        group('食物', 'foods', foods.length, '<div class="list">' + foods.slice(0, 3).map((i) => UI.itemRow(i)).join('') + '</div>') +
        group('住宿', 'stays', stayRows.length, '<div class="list">' + stayRows.slice(0, 3).map(withMap).join('') + '</div>') +
        group('旅行', 'trips', trips.length, '<div class="ds-trips">' + trips.slice(0, 3).map(tripRow).join('') + '</div>') +
        (b.nomatch.length && !placeRows.length ? '<button class="morebtn" data-a="searchTab" data-x="places">已知不符合的地點（' + b.nomatch.length + '）</button>' : '') +
        (!placeRows.length && !products.length && !foods.length && !trips.length ? '<div style="margin-top:14px">' + UI.empty('找不到「' + esc(S.query) + '」。', '<button class="btn soft sm" data-a="addFlow" data-x="place" data-y="' + esc(S.filter.text) + '">＋ 用這個名稱新增地點</button>') + '</div>' : ''));
    }
    body = destHtml + body;
    return {
      live: true, keepFocus: true,
      html: UI.ds.pageHeader({ eyebrow: 'INDEX', title: '我的旅行索引', back: S.stack.length > 1, right: '<button class="ds-pill" data-a="openFilter" data-x="search">' + UI.icon('filter') + ' 篩選' + (n ? ' <b>' + n + '</b>' : '') + '</button>' }) +
        '<div class="searchbox"><span>' + UI.icon('search') + '</span><input id="q" type="text" enterkeyhint="search" placeholder="搜尋地點、城市、商圈、餐廳、商品……" value="' + esc(S.query) + '" data-i="query" autocomplete="off">' + (S.query ? '<button class="clr" data-a="clearQuery">✕</button>' : '') + '</div>' +
        (S.query ? UI.suggestHtml(S.query) : (!TM.activeFilterCount(S.filter) && UI.searchHomeHtml ? UI.searchHomeHtml() : '')) +
        (S.recognized.length ? '<div class="recog">' + S.recognized.map((r) => '<span>' + esc(r.label) + '</span>').join('') + (S.filter.text ? '<span style="background:var(--surface-secondary);color:var(--text-secondary)">文字：' + esc(S.filter.text) + '</span>' : '') + '</div>' : '') +
        '<div class="ds-tabs scroll">' + tabs.map(([k, l, c]) => '<button class="' + (tab === k ? 'on' : '') + '" data-a="searchTab" data-x="' + k + '">' + l + (c != null && (hasAny || k !== 'all') ? ' <small>' + c + '</small>' : '') + '</button>').join('') + '</div>' +
        (tab === 'all' || tab === 'places' || tab === 'stays' ? '<div class="chips scroll" style="margin-top:10px">' + quick.map((qf, i) => '<button class="chip sm' + (qOn(qf) ? ' on' : '') + '" data-a="quickFilter" data-x="' + i + '">' + esc(qf.label) + '</button>').join('') +
          S.cfg.categories.filter((c) => !c.hidden).map((c) => '<button class="chip sm' + (S.filter.categories.includes(c.id) ? ' on' : '') + '" data-a="toggleCatFilter" data-x="' + c.id + '">' + esc(c.label) + '</button>').join('') + '</div>' : '') +
        (S.filter.categories.length === 1 && UI.cat(S.filter.categories[0]) && (UI.cat(S.filter.categories[0]).subs || []).length && tab !== 'trips' ? (function () { const c = UI.cat(S.filter.categories[0]); const list = UI.places().filter((p) => p.category === c.id); return '<div class="chips scroll" style="margin-top:8px"><button class="chip sm' + (!S.filter.subcategories.length ? ' on' : '') + '" data-a="subChip" data-x="">全部 <span class="n">' + list.length + '</span></button>' + c.subs.map((sb) => { const k = list.filter((p) => p.subcategory === sb).length; return '<button class="chip sm' + (S.filter.subcategories.includes(sb) ? ' on' : '') + '" data-a="subChip" data-x="' + esc(sb) + '">' + esc(sb) + ' <span class="n">' + k + '</span></button>'; }).join('') + '</div>'; })() : '') +
        (hasAny ? '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm soft" data-a="mapFromSearch">' + UI.icon('globe') + ' 在地球上查看</button><button class="btn sm" data-a="clearFilter">清除全部</button><button class="btn sm" data-a="compareFromSearch">比較</button></div>' : '') +
        body,
    };
  };
  UI.actions.searchTab = (x) => { S.searchTab = x; UI.render(true); };
  UI.setQuery = (q, keepManual) => {
    S.query = q;
    const parsed = TM.parseQuery(S.cfg, q);
    // 手動在篩選面板設定的條件保留；搜尋列解析出的條件覆蓋同類條件
    const keep = keepManual ? S.filter : TM.emptyFilter();
    const f = parsed.filter;
    const merged = Object.assign({}, keep, { text: f.text });
    for (const k of ['geo', 'categories', 'subcategories', 'tags']) merged[k] = [...new Set([...(S.manual ? S.manual[k] || [] : []), ...f[k]])];
    merged.minRating = f.minRating || (S.manual && S.manual.minRating) || null;
    merged.hours = f.hours || (S.manual && S.manual.hours) || null;
    merged.data = Object.assign({}, keep.data, ...Object.entries(f.data).filter(([, v]) => v !== 'any').map(([k, v]) => ({ [k]: v })));
    merged.companions = f.companions.length ? f.companions : (S.manual && S.manual.companions) || [];
    if (f.favoritesOnly) merged.favoritesOnly = true; if (f.wish !== 'any') merged.wish = f.wish; if (f.revisitWish) merged.revisitWish = true; if (f.visited !== 'any') merged.visited = f.visited;
    S.filter = merged; S.recognized = parsed.recognized;
  };

  /* ───────────── 國家／城市／地區頁：分類 → 地區分組 ───────────── */
  UI.views.node = ({ nodeId }) => {
    const node = UI.node(nodeId); if (!node) return { html: UI.header('找不到地區') };
    const country = UI.country(TM.nodeCountry(S.cfg, nodeId));
    const nf = S.nodeFilters[nodeId] = S.nodeFilters[nodeId] || Object.assign(TM.emptyFilter(), { geo: [nodeId] });
    const st = TM.stats(S.cfg, S.repo.db, nodeId);
    const res = UI.search(nf);
    const rows = res.visible;
    const anc = TM.ancestors(S.cfg, nodeId);
    // 子地區（有資料的）
    const kids = TM.descendants(S.cfg, nodeId).map((id) => S.cfg.nodes[id]).filter((n) => !n.hidden && (n.level === 'city' || n.level === 'region' || (node.level !== 'country' && n.level !== 'tourism') || n.level === 'admin'))
      .map((n) => ({ n, c: UI.places().filter((p) => TM.evalGeoNode(S.cfg, p, n.id) === 'match').length })).filter((x) => x.c)
      .filter((x) => { const lv = TM.LEVEL_RANK[x.n.level], base = TM.LEVEL_RANK[node.level]; return node.level === 'country' ? lv <= 2 : lv === base + 1 || (lv === base + 2 && !TM.descendants(S.cfg, nodeId).some((id) => S.cfg.nodes[id].level === ['country', 'region', 'city', 'admin', 'tourism'][base + 1])); })
      .sort((a, b) => b.c - a.c);
    // 分類 → 地區
    const byCat = {};
    for (const r of rows) { const c = r.place.category || '_none'; (byCat[c] = byCat[c] || []).push(r); }
    const catOrder = S.cfg.categories.map((c) => c.id).concat('_none').filter((c) => byCat[c]);
    const n = TM.activeFilterCount(nf) - 1 + (nf.geo.length > 1 || nf.geo[0] !== nodeId ? 1 : 0);
    const ds = UI.ds, ST = UI.style();
    // 我與這個地方的關係：去過幾次、哪些旅行
    const under = (id) => id === nodeId || TM.ancestors(S.cfg, id).some((x) => x.id === nodeId);
    const inNode = (p) => [p.countryId, p.regionId, p.cityId, p.adminId, p.tourismId].includes(nodeId);
    const today = UI.today();
    const trips = Object.values(S.repo.db.trips).filter((t) => TM.tripDestinations(S.cfg, S.repo.db, t).some(under) || TM.tripCountries(S.cfg, S.repo.db, t).includes(nodeId) || Object.values(S.repo.db.visits).some((v) => v.tripId === t.id && S.repo.db.places[v.placeId] && inNode(S.repo.db.places[v.placeId])))
      .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    const pastN = trips.filter((t) => !(t.startDate && t.startDate > today)).length;
    const ph = UI.destPhoto(nodeId);
    const nm = node.label || node.name;
    const path = node.level === 'country' ? '' : UI.destPath(nodeId).split(' › ').slice(0, -1).join(' › ');
    const typeL = node.level === 'tourism' ? ({ area: '地區', night_market: '夜市', business_district: '商圈' }[node.type] || '商圈') : node.level === 'admin' ? '行政區' : node.type && node.type !== 'city' ? ((root.TM_DEFAULTS.DEST_TYPES || []).find((x) => x.id === node.type) || {}).label : '';
    const rel = '<div class="dn-rel"><span><b>' + (pastN || 0) + '</b>次旅行</span><span><b>' + st.places + '</b>個地點</span><span><b>' + st.favorites + '</b>收藏</span></div>';
    const visual = ph && ST.photo !== 'low' ? '<figure class="dn-photo">' + '<img loading="lazy" decoding="async" src="' + esc(TMS.thumbUrl(ph)) + '" alt=""></figure>' : '<div class="dn-globe"><canvas class="mini-globe" data-node="' + esc(nodeId) + '"></canvas></div>';
    // 我去過這裡：名稱 → 地圖／照片 → 去過幾次 → 哪些旅行
    const cover = '<div class="dn">' + (path ? '<small class="dn-path">' + esc(path) + (typeL ? '・' + esc(typeL) : '') + '</small>' : '') +
      '<h1>' + (node.level === 'country' && (node.flag || (country && country.flag)) ? (node.flag || country.flag) + ' ' : '') + esc(nm) + (typeL && node.level === 'tourism' ? ' <span class="tbadge">' + esc(typeL) + '</span>' : '') + '</h1>' +
      ((node.relatedTo || []).concat(Object.values(S.cfg.nodes).filter((x) => (x.relatedTo || []).includes(nodeId)).map((x) => x.id)).filter((x) => S.cfg.nodes[x]).map((x) => '<button class="chip sm" data-a="openNode" data-x="' + x + '">相關：' + esc(S.cfg.nodes[x].label || S.cfg.nodes[x].name) + '（' + ({ area: '地區', night_market: '夜市' }[S.cfg.nodes[x].type] || '商圈') + '）</button>').join('')) +
      '<p class="dn-line">' + (pastN ? '我去過這裡 ' + pastN + ' 次' : trips.length ? '下一趟會去這裡' : '還沒去過，但已經記下了') + '</p>' +
      '<p class="dn-meta">' + [st.places ? st.places + ' 個地點' : '', st.favorites ? st.favorites + ' 個收藏' : '', node.lat != null ? esc(UI.coordOf(nodeId)) + '・' + (UI.accuracyHtml(node) || '座標：概略') : ''].filter(Boolean).join('　') + '</p>' + visual + '</div>';
    const tripsHtml = trips.length ? ds.kicker('去過的旅行') + '<div class="ds-trips">' + trips.slice(0, 6).map((t) => ds.journalLine(t)).join('') + '</div>' : '';
    const ORDER = ['sight', 'food', 'shop', 'stay'];
    const catOrder2 = ORDER.filter((c) => byCat[c]).concat(catOrder.filter((c) => !ORDER.includes(c)));
    const catLabel = { sight: '景點', food: '吃喝', shop: '購物', stay: '住宿' };
    const secFor = (c) => {
      const cat = UI.cat(c); const list = byCat[c];
      const title = catLabel[c] || (cat ? cat.label : '分類未知');
      const withPh = ST.photo !== 'low' ? list.filter((r) => UI.photoOfPlace(r.place)).slice(0, ST.photo === 'high' ? 3 : 1) : [];
      return ds.section(title, { count: list.length }) + (withPh.length ? ds.photos(withPh.map((r) => UI.photoOfPlace(r.place)), { max: withPh.length, cls: 'pair' }) : '') +
        '<ul class="jr-lines">' + list.map((r) => '<li><button data-a="openPlace" data-x="' + r.place.id + '"><span class="d">' + UI.catIcon(r.place.category) + '</span><span class="tx"><b>' + esc(r.place.name) + (r.place.favorite ? ' <i class="fv">' + UI.icon('heart') + '</i>' : '') + '</b><small>' + esc([r.place.subcategory, node.level === 'city' ? '' : UI.placeArea(r.place), r.sum.visits.length ? '去過 ' + r.sum.visits.length + ' 次' : '想去'].filter(Boolean).join('・')) + '</small></span>' + UI.grade(r.sum.rating) + '</button></li>').join('') + '</ul>';
    };
    const favs = rows.filter((r) => r.place.favorite);
    return {
      live: true,
      html: '<div class="tbar"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><span></span><button class="ds-pill" data-a="nodeMap" data-x="' + nodeId + '">' + UI.icon('globe') + ' 在地球上看</button></div>' + cover +
        (anc.length > 1 && node.level !== 'country' ? '' : '') +
        (node.level === 'tourism' ? UI.bdToolsHtml(nodeId) : '') +
        tripsHtml + UI.memoriesBox(nodeId) +
        (node.level !== 'tourism' && (node.level !== 'country' || TM.getBusinessDistricts(S.cfg, { areaId: nodeId }).length) ? UI.bdSectionHtml(nodeId, 'node') : '') +
        UI.poiSectionHtml(nodeId) +
        (kids.length ? ds.kicker('這裡的區域') + '<div class="chips scroll">' + kids.map((k) => '<button class="chip sm" data-a="openNode" data-x="' + k.n.id + '">' + esc(k.n.label || k.n.name) + ' <span class="n">' + k.c + '</span></button>').join('') + '</div>' : '') +
        '<div class="chips scroll ds-filters"><button class="chip sm' + (n > 0 ? ' on' : '') + '" data-a="openFilter" data-x="node" data-y="' + nodeId + '">' + UI.icon('filter') + ' 篩選' + (n > 0 ? ' ' + n : '') + '</button>' +
        S.cfg.categories.filter((c) => !c.hidden && UI.places().some((p) => p.category === c.id && TM.evalGeoNode(S.cfg, p, nodeId) !== 'nomatch')).map((c) => '<button class="chip sm' + (nf.categories.includes(c.id) ? ' on' : '') + '" data-a="nodeCat" data-x="' + nodeId + '" data-y="' + c.id + '">' + esc(c.label) + '</button>').join('') +
        (n > 0 ? '<button class="chip sm" data-a="nodeClear" data-x="' + nodeId + '">清除</button>' : '') + '</div>' +
        (rows.length ? catOrder2.map(secFor).join('') + (favs.length ? ds.section('收藏', { count: favs.length }) + '<ul class="jr-lines">' + favs.map((r) => '<li><button data-a="openPlace" data-x="' + r.place.id + '"><span class="d">' + UI.icon('heart') + '</span><span class="tx"><b>' + esc(r.place.name) + '</b><small>' + esc(UI.placeArea(r.place)) + '</small></span></button></li>').join('') + '</ul>' : '')
          : ds.empty('這裡還空著', '下次旅行，也許就是從這裡開始。', '<button class="ds-cta" data-a="nodeAddMenu" data-x="' + nodeId + '">＋ 在' + esc(nm) + '新增</button>')) +
        (res.buckets.nomatch.length && nf.geo.length === 1 && n > 0 ? (nf.showNoMatch ? '' : '<button class="morebtn" data-a="nodeNoMatch" data-x="' + nodeId + '">顯示不符合（' + res.buckets.nomatch.length + '）</button>') : '') +
        '<div class="ds-links"><button data-a="nodeAddMenu" data-x="' + nodeId + '">＋ 新增</button><button data-a="go" data-x="check" data-y="' + nodeId + '">資料檢查</button></div>',
      after: () => {
        const c = document.querySelector('canvas.mini-globe[data-node]');
        if (c) { const k = node.lat != null ? [node.lng, Math.min(45, Math.max(-10, node.lat))] : [125, 25]; root.TMGlobe.renderMini(c, root.TMThemes.tokensFor(UI.themeSel ? UI.themeSel() : null), { levelIso: (S.map && S.map.levelIso) || {}, markers: node.lat != null && node.level !== 'country' ? [[node.lng, node.lat]] : [], center: k }); }
      },
    };
  };

  /* ───────────── 篩選面板 ───────────── */
  UI.sheets.filter = (params) => {
    const f = params.draft;
    const res = UI.search(f);
    const shown = res.visible.length;
    const all = UI.places();
    const chip = (on, a, x, label, extra) => '<button class="chip sm' + (on ? ' on' : '') + '" data-a="' + a + '" data-x="' + esc(x) + '"' + (extra || '') + '>' + label + '</button>';
    const seg = (key, val, opts) => '<div class="seg">' + opts.map(([v, l]) => '<button class="' + (val === v ? 'on' : '') + '" data-a="fSet" data-x="' + key + '" data-y="' + v + '">' + l + '</button>').join('') + '</div>';
    // 地區
    const scopeCountries = params.target === 'node' ? [TM.nodeCountry(S.cfg, params.nodeId)] : S.cfg.countries.filter((c) => !c.hidden).map((c) => c.id);
    const placeCount = (id) => all.filter((p) => TM.evalGeoNode(S.cfg, p, id) === 'match').length;
    let geoHtml = '';
    if (params.target !== 'node') geoHtml += '<div class="lvl">國家</div><div class="chips">' + S.cfg.countries.filter((c) => !c.hidden).map((c) => chip(f.geo.includes(c.id), 'fGeo', c.id, c.flag + ' ' + esc(c.name) + ' <span class="n">' + placeCount(c.id) + '</span>')).join('') + '</div>';
    const activeCountries = params.target === 'node' ? scopeCountries : scopeCountries.filter((c) => f.geo.some((g) => TM.nodeCountry(S.cfg, g) === c));
    const showAll = params.showAllAreas;
    for (const lv of ['region', 'city', 'admin', 'tourism']) {
      const nodes = Object.values(S.cfg.nodes).filter((n) => n.level === lv && !n.hidden && activeCountries.includes(TM.nodeCountry(S.cfg, n.id)))
        .filter((n) => params.target !== 'node' || TM.ancestors(S.cfg, n.id).some((a) => a.id === params.nodeId))
        .map((n) => ({ n, c: placeCount(n.id) })).filter((x) => showAll || x.c || f.geo.includes(x.n.id));
      if (!nodes.length) continue;
      geoHtml += '<div class="lvl">' + TM.LEVEL_LABEL[lv] + '</div><div class="chips">' + nodes.map((x) => chip(f.geo.includes(x.n.id), 'fGeo', x.n.id, esc(x.n.name) + ' <span class="n">' + x.c + '</span>')).join('') + '</div>';
    }
    if (!activeCountries.length && params.target !== 'node') geoHtml += '<p class="muted" style="margin:8px 0 0">先選國家，就會出現城市、行政區、旅遊區。</p>';
    geoHtml += '<button class="linkbtn" style="margin-top:8px" data-a="fShowAllAreas">' + (showAll ? '只顯示有地點的地區' : '顯示全部地區（含沒有地點的）') + '</button>';
    // 感想：依所選分類顯示
    // 感想標籤：已使用過的標籤＋所選分類的推薦標籤＋已勾選的（沒被用過的標籤篩了也全是未知）
    const usage = TM.tagUsage(S.repo.db);
    const rel = new Set(); for (const c of (f.categories.length ? f.categories : [null])) for (const t of TM.tagsForCategory(S.cfg, S.repo.db, c, 12).common) rel.add(t.id);
    const tagList = S.cfg.tags.filter((t) => !t.mergedInto && (f.tags.includes(t.id) || (!t.disabled && (rel.has(t.id) || (usage[t.id] && (!f.categories.length || !t.groups || t.custom || t.groups.some((g) => f.categories.some((c) => ((S.cfg.categoryTagProfile[c] || {}).groups || []).includes(g)))))))))
      .sort((a, b) => ((usage[b.id] || {}).n || 0) - ((usage[a.id] || {}).n || 0));
    const subs = S.cfg.categories.filter((c) => f.categories.includes(c.id)).flatMap((c) => c.subs || []);
    const h = f.hours;
    const day = h ? h.day || { type: 'today' } : { type: 'today' };
    return {
      title: '篩選',
      body:
        '<div class="fsec"><div class="t">地區 <small>可多選</small></div>' + geoHtml + '</div>' +
        '<div class="fsec"><div class="t">分類</div><div class="chips">' + S.cfg.categories.filter((c) => !c.hidden).map((c) => chip(f.categories.includes(c.id), 'fCat', c.id, UI.catIcon(c) + ' ' + esc(c.label))).join('') + '</div>' +
        (subs.length ? '<div class="lvl">子分類</div><div class="chips">' + [...new Set(subs)].map((s) => chip(f.subcategories.includes(s), 'fSub', s, esc(s))).join('') + '</div>' : '') + '</div>' +
        '<div class="fsec"><div class="t">我的評價 <small>最低</small></div>' + seg('minRating', f.minRating || '', [['', '不限'], ['S', 'S'], ['A', 'A以上'], ['B', 'B以上'], ['C', 'C以上']]) + '</div>' +
        '<div class="fsec"><div class="t">我的標籤 <small>依分類顯示常用</small></div><div class="chips">' + tagList.map((t) => chip(f.tags.includes(t.id), 'fTag', t.id, (t.icon ? t.icon + ' ' : '') + esc(t.label) + (usage[t.id] ? ' <span class="n">' + usage[t.id].n + '</span>' : ''))).join('') + '</div>' +
        (f.tags.length > 1 ? '<div style="margin-top:10px">' + seg('tagMode', f.tagMode, [['all', '符合全部'], ['any', '符合任一']]) + '</div>' : '') + '</div>' +
        '<div class="fsec"><div class="t">我想找這個時間有營業的店 <label style="font-weight:400;font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" data-a="fHoursOn" ' + (h ? 'checked' : '') + ' style="width:20px;height:20px;accent-color:var(--primary)">啟用</label></div>' +
        (h ? '<div class="timepair"><input class="inp" type="time" step="300" value="' + esc(h.start) + '" data-i="fStart"><span>→</span><input class="inp" type="time" step="300" value="' + esc(h.end) + '" data-i="fEnd"></div>' +
          '<div class="chips" style="margin-top:8px">' + [['08:00', '10:00', '早餐'], ['12:00', '14:00', '午餐'], ['18:00', '21:30', '晚餐'], ['20:00', '23:30', '宵夜']].map(([a, b, l]) => chip(h.start === a && h.end === b, 'fHoursPreset', a + '-' + b, l + ' ' + a + '–' + b)).join('') + '</div>' +
          '<div class="lvl">哪一天</div>' + seg('hoursDay', day.type, [['today', '今天'], ['date', '指定日期'], ['weekday', '星期'], ['any', '任何一天']]) +
          (day.type === 'date' ? '<div style="margin-top:8px">' + UI.dateField(day.date || UI.today(), 'i:fDate') + '</div>' : '') +
          (day.type === 'weekday' ? '<div class="chips" style="margin-top:8px">' + TM.WD.map((w, i) => chip(Number(day.weekday) === i, 'fWeekday', String(i), '週' + w)).join('') + '</div>' : '') +
          '<div class="lvl">時間符合方式</div>' + seg('hoursMode', h.mode || 'overlap', [['overlap', '有任何重疊'], ['cover', '完整涵蓋我的時間']]) +
          '<p class="muted" style="margin:8px 0 0">沒有營業時間資料的店會列在「未知」，不會被當成不符合。</p>' : '') + '</div>' +
        '<div class="fsec"><div class="t">再訪意願</div><div class="chips">' + S.cfg.revisits.map((r) => chip(f.revisit.includes(r.id), 'fRevisit', r.id, r.icon + ' ' + esc(r.label))).join('') + '</div></div>' +
        '<div class="fsec"><div class="t">我的狀態</div><div class="chips">' + chip(f.favoritesOnly, 'fToggle', 'favoritesOnly', '收藏') + chip(f.wish === 'yes', 'fWish', 'yes', '想去') + chip(f.revisitWish, 'fToggle', 'revisitWish', '想再去') +
        chip(f.visited === 'yes', 'fVisited', 'yes', '去過') + chip(f.visited === 'no', 'fVisited', 'no', '還沒去過') + '</div>' +
        '<div class="lvl">造訪日期</div><div class="timepair"><div style="flex:1;min-width:0">' + UI.dateField(f.visitFrom, 'i:fVFrom', { placeholder: '從' }) + '</div><span>→</span><div style="flex:1;min-width:0">' + UI.dateField(f.visitTo, 'i:fVTo', { placeholder: '到' }) + '</div></div></div>' +
        '<div class="fsec"><div class="t">同行者 <small>和誰一起去過</small></div><div class="chips">' + (S.cfg.companions || []).filter((c) => !c.hidden).map((c) => chip((f.companions || []).includes(c.id), 'fComp', c.id, esc(c.label))).join('') + '</div></div>' +
        '<div class="fsec"><div class="t">店家狀態</div><div class="chips">' + Object.entries(STATUS).filter(([k]) => k !== 'unknown').map(([k, [l]]) => chip(f.status.includes(k), 'fStatus', k, l)).join('') + '</div></div>' +
        '<div class="fsec"><div class="t">資料狀態</div>' +
        [['address', '地址'], ['hours', '營業時間'], ['geo', '行政區／旅遊區'], ['phone', '電話'], ['website', '官方網站']].map(([k, l]) => '<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="width:100px;font-size:14px">' + l + '</span><div style="flex:1">' + seg('data.' + k, f.data[k], [['any', '不限'], ['known', '有資料'], ['unknown', '未知']]) + '</div></div>').join('') + '</div>' +
        '<div class="fsec"><div class="t">進階</div>' +
        '<label class="switch"><span>顯示未知資料 <small class="muted">（預設開）</small></span><input type="checkbox" data-a="fToggle" data-x="showUnknown" ' + (f.showUnknown ? 'checked' : '') + '></label>' +
        '<label class="switch"><span>顯示已知不符合</span><input type="checkbox" data-a="fToggle" data-x="showNoMatch" ' + (f.showNoMatch ? 'checked' : '') + '></label>' +
        '<label class="switch"><span>只顯示資料完整的地點<br><small class="muted">需要地址、行政區、座標、分類、營業時間</small></span><input type="checkbox" data-a="fToggle" data-x="completeOnly" ' + (f.completeOnly ? 'checked' : '') + '></label>' +
        '<label class="switch"><span>包含已封存</span><input type="checkbox" data-a="fToggle" data-x="showArchived" ' + (f.showArchived ? 'checked' : '') + '></label></div>',
      foot: '<button class="btn" data-a="fClear">清除全部</button><button class="btn pri" style="flex:2" data-a="fApply">顯示 ' + shown + ' 個地點' + (res.buckets.unknown.length && f.showUnknown && res.buckets.match.length !== shown ? '<small style="font-weight:400;opacity:.8">（含 ' + res.buckets.unknown.length + ' 未知）</small>' : '') + '</button>',
    };
  };

  /* ───────────── 動作 ───────────── */
  const A = UI.actions;
  A.back = () => UI.back();
  A.tab = (x) => UI.tab(x);
  A.go = (x, el) => UI.go(x, Object.assign({}, el.dataset.y ? { arg: el.dataset.y } : {}));
  A.openNode = (x) => { S.mapInfo = null; UI.go('node', { nodeId: x }); };
  A.openPlace = (x) => UI.go('place', { id: x });
  A.quickCat = (x) => { S.filter = Object.assign(TM.emptyFilter(), { categories: [x] }); S.query = ''; S.recognized = [{ label: UI.cat(x).label }]; S.manual = { categories: [x] }; S.searchTab = 'places'; UI.tab('search', { fresh: true }); };
  A.favsTab = (x) => { S.favsTab = x; S.favsFilter = {}; UI.tab('favs', { fresh: true }); };
  A.quickSub = (c, el) => { const sb = el.dataset.y; S.filter = Object.assign(TM.emptyFilter(), { categories: [c], subcategories: [sb] }); S.query = ''; S.recognized = [{ label: UI.cat(c).label }, { label: sb }]; S.manual = { categories: [c], subcategories: [sb] }; S.searchTab = 'places'; UI.tab('search', { fresh: true }); };
  A.quickTag = (t) => { S.searchTab = 'all'; S.filter = Object.assign(TM.emptyFilter(), { tags: [t] }); S.query = ''; S.manual = { tags: [t] }; S.recognized = [{ label: '👶 ' + (S.cfg.tag[t] || {}).label }]; UI.tab('search', { fresh: true }); };
  A.subChip = (sb) => { const f = S.filter; f.subcategories = sb ? (f.subcategories.includes(sb) ? [] : [sb]) : []; S.manual = Object.assign(S.manual || {}, { subcategories: f.subcategories.slice() }); render(); };
  A.clearQuery = () => { S.query = ''; UI.setQuery('', true); S.filter.text = ''; render(); setTimeout(() => $('#q') && $('#q').focus(), 0); };
  A.clearFilter = () => { S.filter = TM.emptyFilter(); S.query = ''; S.recognized = []; S.manual = null; updateMapData(); if (UI.top().view === 'fullmap' && S.map) S.map.fitToRows(S.mapRowsCache, { top: 110, bottom: 190 }); render(); renderMapUI(); };
  A.toggleNoMatch = () => { S.filter.showNoMatch = !S.filter.showNoMatch; render(); };
  A.quickFilter = (x) => {
    const qf = S.cfg.quickFilters[+x]; const f = S.filter; S.manual = S.manual || {};
    if (qf.hours) { const on = f.hours && f.hours.start === qf.hours.start && f.hours.end === qf.hours.end; f.hours = on ? null : { start: qf.hours.start, end: qf.hours.end, mode: 'overlap', day: { type: 'today' } }; S.manual.hours = f.hours; }
    if (qf.minRating) { f.minRating = f.minRating === qf.minRating ? null : qf.minRating; S.manual.minRating = f.minRating; }
    if (qf.tag) { f.tags = f.tags.includes(qf.tag) ? f.tags.filter((t) => t !== qf.tag) : f.tags.concat(qf.tag); S.manual.tags = f.tags.slice(); }
    render();
  };
  A.toggleCatFilter = (x) => { const f = S.filter; f.categories = f.categories.includes(x) ? f.categories.filter((c) => c !== x) : f.categories.concat(x); S.manual = Object.assign(S.manual || {}, { categories: f.categories.slice() }); render(); };
  A.mapFromSearch = () => { S.mapMode = 'all'; S.listState = 'half'; UI.openFullMap(); };
  A.mapWorld = () => { S.mapInfo = null; setMapFocus('world', null); S.map.leaveCountry && S.map.leaveCountry(); S.map.clearSelection && S.map.clearSelection(); S.map.resetView(); renderMapUI(); }; // 世界＝看得到整顆地球
  A.mapCity = (x) => { S.mapInfo = { cityId: x }; S.map.focusNode(x); setMapFocus(nodeLevel(S.cfg.nodes[x]), x); renderMapUI(); };
  A.mapCountryFilter = (cid) => { S.mapInfo = null; S.filter = Object.assign(TM.emptyFilter(), { geo: [cid] }); S.manual = { geo: [cid] }; S.query = ''; S.recognized = describeFilter(S.filter); updateMapData(); S.map.focusNode(cid); renderMapUI(); };
  let mqT = null;
  A.i_mapQ = (v) => { clearTimeout(mqT); mqT = setTimeout(() => { UI.setQuery(v, true); updateMapData(); if (S.mapRowsCache.length) S.map.fitToRows(S.mapRowsCache, { top: 110, bottom: 190 }); renderMapUI(); }, 350); };
  A.mapInfoClose = () => { S.mapInfo = null; renderMapUI(); };
  A.mapListToggle = () => { S.listState = S.listState === 'full' ? 'half' : 'full'; renderMapUI(); };
  A.mapMode = (x) => { S.mapMode = x; updateMapData(); renderMapUI(); };
  A.mapFocus = (x) => {
    S.highlight = x;
    if (!S.map.focusPlace(x)) UI.toast('這個地點還沒有位置 · 到地點頁補充', { a: 'openPlace', x, label: '補充' });
    else if (S.listState === 'full') S.listState = 'half';
    renderMapUI(); setTimeout(() => { const el = $('#mcard-' + x); el && el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }, 60);
  };
  A.nodeMap = (x) => { S.filter = Object.assign(TM.emptyFilter(), { geo: [x] }); S.manual = { geo: [x] }; S.recognized = [{ label: '📍 ' + UI.node(x).name }]; S.query = ''; UI.openFullMap({ country: x }); };
  A.nodeCat = (x, el) => { const nf = S.nodeFilters[x]; const c = el.dataset.y; nf.categories = nf.categories.includes(c) ? nf.categories.filter((y) => y !== c) : nf.categories.concat(c); render(); };
  A.nodeClear = (x) => { S.nodeFilters[x] = Object.assign(TM.emptyFilter(), { geo: [x] }); render(); };
  A.nodeNoMatch = (x) => { S.nodeFilters[x].showNoMatch = true; render(); };

  // 篩選面板
  A.openFilter = (x, el) => {
    const nodeId = el.dataset.y;
    const src = x === 'node' ? S.nodeFilters[nodeId] : S.filter;
    UI.openSheet('filter', { target: x, nodeId, draft: JSON.parse(JSON.stringify(src)) });
  };
  const fd = () => S.sheet.params.draft;
  const tog = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : arr.concat(v));
  A.fGeo = (x) => { fd().geo = tog(fd().geo, x); renderSheet(); };
  A.fCat = (x) => { fd().categories = tog(fd().categories, x); renderSheet(); };
  A.fSub = (x) => { fd().subcategories = tog(fd().subcategories, x); renderSheet(); };
  A.fTag = (x) => { fd().tags = tog(fd().tags, x); renderSheet(); };
  A.fRevisit = (x) => { fd().revisit = tog(fd().revisit, x); renderSheet(); };
  A.fComp = (x) => { fd().companions = tog(fd().companions || [], x); renderSheet(); };
  A.fStatus = (x) => { fd().status = tog(fd().status, x); renderSheet(); };
  A.fWish = (x) => { fd().wish = fd().wish === x ? 'any' : x; renderSheet(); };
  A.fVisited = (x) => { fd().visited = fd().visited === x ? 'any' : x; renderSheet(); };
  A.fToggle = (x) => { fd()[x] = !fd()[x]; renderSheet(); };
  A.fShowAllAreas = () => { S.sheet.params.showAllAreas = !S.sheet.params.showAllAreas; renderSheet(); };
  A.fSet = (key, el) => {
    const v = el.dataset.y, f = fd();
    if (key === 'minRating') f.minRating = v || null;
    else if (key === 'tagMode') f.tagMode = v;
    else if (key === 'hoursMode') f.hours.mode = v;
    else if (key === 'hoursDay') f.hours.day = v === 'date' ? { type: 'date', date: UI.today() } : v === 'weekday' ? { type: 'weekday', weekday: new Date().getDay() } : { type: v };
    else if (key.startsWith('data.')) f.data[key.slice(5)] = v;
    renderSheet();
  };
  A.fHoursOn = () => { const f = fd(); f.hours = f.hours ? null : { start: '18:00', end: '21:30', mode: 'overlap', day: { type: 'today' } }; renderSheet(); };
  A.fHoursPreset = (x) => { const [a, b] = x.split('-'); Object.assign(fd().hours, { start: a, end: b }); renderSheet(); };
  A.fWeekday = (x) => { fd().hours.day = { type: 'weekday', weekday: +x }; renderSheet(); };
  A.fClear = () => {
    const p = S.sheet.params;
    p.draft = Object.assign(TM.emptyFilter(), p.target === 'node' ? { geo: [p.nodeId] } : {});
    renderSheet();
  };
  A.fApply = () => {
    const p = S.sheet.params;
    if (p.target === 'node') { if (!p.draft.geo.length) p.draft.geo = [p.nodeId]; S.nodeFilters[p.nodeId] = p.draft; }
    else {
      S.filter = p.draft; S.manual = JSON.parse(JSON.stringify(p.draft));
      // 搜尋列只保留文字；條件以面板為準
      S.query = p.draft.text || ''; S.recognized = describeFilter(p.draft);
      updateMapData();
      if (UI.top().view === 'fullmap' && S.map) { S.mapInfo = null; S.map.fitToRows(S.mapRowsCache, { top: 110, bottom: 190 }); }
    }
    UI.closeSheet(); render(); renderMapUI();
  };
  function describeFilter(f) {
    const out = [];
    for (const g of f.geo) out.push({ label: '📍 ' + (UI.node(g) ? UI.node(g).name : g) });
    for (const c of f.categories) out.push({ label: (UI.cat(c) || {}).label });
    if (f.minRating) out.push({ label: f.minRating + ' 以上' });
    for (const t of f.tags) out.push({ label: '🏷️ ' + (S.cfg.tag[t] ? S.cfg.tag[t].label : t) });
    if (f.hours) out.push({ label: '營業 ' + f.hours.start + '–' + f.hours.end });
    return out;
  }

  /* ───────────── 事件委派 ───────────── */
  function onClick(e) {
    const el = e.target.closest('[data-a]'); if (!el) return;
    if (el.tagName === 'INPUT' && el.type === 'checkbox') { /* 讓 change 處理 */ }
    const a = el.dataset.a, fn = A[a];
    if (!fn) return;
    if (el.tagName !== 'INPUT') e.preventDefault();
    e.stopPropagation();
    fn(el.dataset.x, el, e);
  }
  function onInput(e) {
    const el = e.target;
    // 中文輸入法（注音、拼音…）組字中不要觸發搜尋／重畫：iPhone 上組字被打斷會讓文字消失、游標亂跳。組字結束（compositionend）再處理一次。
    if (e.isComposing || el.__composing) return;
    if (el.dataset.i && A['i_' + el.dataset.i]) return A['i_' + el.dataset.i](el.value, el, e);
    if (el.dataset.f) return UI.setDraftField(el);
  }
  UI.setDraftField = (el) => {
    const t = S.sheet && el.closest('.sheet') ? S.sheet.params : UI.top().params;
    const d = t.draft; if (!d) return;
    const path = el.dataset.f.split('.');
    let o = d; for (let i = 0; i < path.length - 1; i++) o = o[path[i]] = o[path[i]] || {};
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.num !== undefined) { const t = String(v).replace(/[０-９．]/g, (c) => (c === '．' ? '.' : String.fromCharCode(c.charCodeAt(0) - 0xFEE0))).replace(/[,，\s]/g, ''); const n = parseFloat(t); v = t === '' || isNaN(n) ? null : n; }
    o[path[path.length - 1]] = v;
    if (el.dataset.rerender !== undefined) { el.closest('.sheet') ? renderSheet() : render(); }
  };
  let qTimer = null;
  A.i_query = (v) => { if (UI.ensureGeoNames && /[a-z]/i.test(v)) UI.ensureGeoNames().then(() => { if (S.query) UI.renderSoon(); });
    clearTimeout(qTimer); qTimer = setTimeout(() => { UI.setQuery(v, true); render(); if (UI.pushRecent) { clearTimeout(UI._rq); UI._rq = setTimeout(() => UI.pushRecent(v), 1500); } }, 200); };
  A.i_fStart = (v) => { fd().hours.start = v; renderSheetLight(); };
  A.i_fEnd = (v) => { fd().hours.end = v; renderSheetLight(); };
  A.i_fDate = (v) => { fd().hours.day = { type: 'date', date: v }; renderSheetLight(); };
  A.i_fVFrom = (v) => { fd().visitFrom = v; renderSheetLight(); };
  A.i_fVTo = (v) => { fd().visitTo = v; renderSheetLight(); };
  function renderSheetLight() { const sf = $('.sheet .sf'); if (!sf || !S.sheet) return; const s = UI.sheets[S.sheet.name](S.sheet.params); sf.innerHTML = s.foot || ''; }

  /* ───────────── 繪製 ───────────── */
  let rafId = 0;
  /** 重畫時保留正在輸入的欄位：同一個 data-i／data-f 欄位重畫後恢復焦點與游標（輸入的文字以使用者打的為準），避免手機上打字被打斷 */
  function keepTyping(fn, arg) {
    const a = document.activeElement;
    const key = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && (a.dataset.i ? '[data-i="' + a.dataset.i + '"]' : a.dataset.f ? '[data-f="' + a.dataset.f + '"]' : null);
    if (!key) return fn(arg);
    let st = null, en = null; try { st = a.selectionStart; en = a.selectionEnd; } catch (e) { /* type=number 等不支援 */ }
    const val = a.value, inSheet = !!a.closest('.sheet');
    const r = fn(arg);
    const b = document.querySelector((inSheet ? '.sheet ' : '#view ') + key);
    // 只有內容沒被程式刻意改掉時才還原焦點與游標（例如選了商圈後清空搜尋框，就不要把舊字放回去）
    if (b && b !== a && b.value === val) { b.focus({ preventScroll: true }); try { if (st != null) b.setSelectionRange(st, en); } catch (e) { /* ignore */ } }
    return r;
  }
  function render(resetScroll) { return keepTyping(renderInner, resetScroll); }
  function renderInner(resetScroll) {
    const top = UI.top(); if (!top) return;
    const app = $('#view');
    if (S.mode === 'loading') { app.innerHTML = '<div class="loading">載入你的旅行資料…' + (S.loadNote ? '<br><small>' + esc(S.loadNote) + '</small>' : '') + '</div>'; renderNav(); return; }
    const fn = UI.views[top.view];
    const out = fn ? fn(top.params) : { html: UI.header('找不到頁面') };
    top.live = out.live; top.form = out.form;
    const active = document.activeElement, activeKey = active && active.dataset ? (active.dataset.i || active.dataset.f) : null;
    const selStart = active && active.selectionStart;
    if (!out.map) { hideMap(); app.classList.remove('hidden'); app.innerHTML = '<div class="view" data-view="' + esc(top.view) + '">' + (S.stack.length === 1 && UI.tsTopBar ? UI.tsTopBar() : '') + out.html + '</div>'; }
    else { app.classList.add('hidden'); app.innerHTML = ''; }
    renderNav();
    if (UI.rt) UI.rt.sync();
    if (root.TMMap && root.TMMap.sweep) root.TMMap.sweep(); // 舊頁面的小地圖釋放
    out.after && out.after();
    if (activeKey && out.keepFocus) { const el = app.querySelector('[data-i="' + activeKey + '"],[data-f="' + activeKey + '"]'); if (el) { el.focus(); try { el.setSelectionRange(selStart, selStart); } catch (e) {} } }
    if (resetScroll === true) window.scrollTo(0, 0);
    else if (resetScroll === false) window.scrollTo(0, top.scroll || 0);
  }
  UI.render = render;
  UI.renderSoon = () => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(() => { const t = UI.top(); if (t && t.live) { const y = window.scrollY; render(); window.scrollTo(0, y); } if (S.sheet && S.sheet.name === 'filter') renderSheet(); }); };
  function renderNav() {
    const nav = $('#nav');
    const items = [['map', 'globe', '地圖'], ['trips', 'route', '旅行'], ['search', 'search', '搜尋'], ['favs', 'heart', '收藏'], ['me', 'user', '我的']];
    nav.innerHTML = '<div class="in">' + items.map(([k, e, l]) => '<button class="' + (S.tab === k ? 'on' : '') + '" data-a="tab" data-x="' + k + '"><span class="e">' + UI.icon(e) + '</span>' + l + '</button>').join('') + '</div>';
    // FAB 不是全站固定元件：首頁＝小＋；旅行列表＝＋ 新增旅行；旅行詳情＝＋ 新增造訪；其他瀏覽頁不顯示
    let fab = $('#fab');
    if (!fab) { fab = document.createElement('button'); fab.id = 'fab'; fab.className = 'fab'; document.body.appendChild(fab); }
    const t = UI.top();
    const v = t && t.view;
    let mode = null;
    if (v === 'home') mode = ['openAdd', '', null, '新增'];
    else if (v === 'trips') mode = ['newTrip', '', '新增旅行', '新增旅行'];
    else if (v === 'trip' && t.params && !t.params.edit) mode = ['tripAddVisit', t.params.id, '新增造訪', '新增造訪'];
    const hide = !mode || S.mode === 'loading' || !!S.sheet || !!S.dialog;
    fab.classList.toggle('hidden', hide);
    if (mode) {
      fab.dataset.a = mode[0]; fab.dataset.x = mode[1];
      fab.classList.toggle('ext', !!mode[2]);
      fab.setAttribute('aria-label', mode[3]);
      fab.innerHTML = UI.icon('plus') + (mode[2] ? '<span>' + mode[2] + '</span>' : '');
    }
  }
  UI.renderNav = renderNav;
  /** ＋ 新增：依目前情境把最相關的項目排在第一個 */
  UI.openAdd = () => {
    const t = UI.top() || {}; const v = t.view;
    let first = 'visited';
    if (v === 'item' || v === 'itemEdit' || v === 'price' || (v === 'favs' && ['products', 'next', 'wow', 'remind'].includes(S.favsTab)) || (v === 'search' && S.searchTab === 'products')) first = 'item:product';
    else if (v === 'search' && S.searchTab === 'foods' || (v === 'favs' && S.favsTab === 'foods')) first = 'item:food';
    else if (v === 'manage' && t.params && t.params.arg === 'companions') first = 'person';
    else if (v === 'trips' || v === 'trip') first = 'trip';
    else if (v === 'search' && S.searchTab === 'stays') first = 'stay';
    UI.openSheet('addMenu', { first, placeId: v === 'place' ? t.params.id : null });
  };
  UI.actions.openAdd = () => UI.openAdd();
  function renderSheet() { return keepTyping(renderSheetInner); }
  function renderSheetInner() {
    let root = $('#sheetroot');
    if (!S.sheet && !S.dialog) { root.innerHTML = ''; document.body.style.overflow = ''; if (window.TMMap && window.TMMap.sweep) window.TMMap.sweep(); return; }
    const prevScroll = $('.sheet .sb') ? $('.sheet .sb').scrollTop : 0;
    let s;
    if (S.dialog) s = { title: S.dialog.title, body: S.dialog.body, foot: S.dialog.buttons.map((b) => '<button class="btn ' + (b.cls || '') + '" data-a="' + b.a + '" data-x="' + esc(b.x || '') + '">' + esc(b.label) + '</button>').join('') };
    else s = UI.sheets[S.sheet.name](S.sheet.params);
    const kick = !S.dialog && UI.sheetKicker ? UI.sheetKicker(S.sheet.name, S.sheet.params) : '';
    root.innerHTML = '<div class="scrim" data-a="closeSheet"></div><div class="sheet" role="dialog" data-sheet="' + esc(S.dialog ? 'dialog' : S.sheet.name) + '"><div class="grab"></div><div class="sh">' + (kick ? '<small class="sh-k">' + esc(kick) + '</small>' : '') + '<h3>' + s.title + '</h3><button class="back" data-a="closeSheet" aria-label="關閉">✕</button></div><div class="sb">' + s.body + '</div>' + (s.foot ? '<div class="sf">' + s.foot + '</div>' : '') + '</div>';
    document.body.style.overflow = 'hidden';
    const sb = $('.sheet .sb'); if (sb && S._sheetSame) sb.scrollTop = prevScroll;
    S._sheetSame = true;
    s.after && s.after();
  }
  UI.renderSheet = renderSheet;
  A.closeSheet = () => { S._sheetSame = false; UI.closeSheet(); };
  const _open = UI.openSheet; UI.openSheet = (n, p) => { S._sheetSame = false; _open(n, p); };

  /* ───────────── 主題 ───────────── */
  /** 雲端存的主題（換裝置也一樣）→ 套用；只換顏色，不重建地球 */
  UI.syncTheme = () => {
    const sel = (S.repo.db.config || {}).theme; if (!sel) return;
    const key = JSON.stringify(sel); if (key === S._themeKey) return;
    S._themeKey = key; root.TMThemes.apply(sel);
    const before = JSON.stringify(UI.style()); UI.applyStyle(sel);
    if (S.map) S.map.refreshTheme();
    if (before !== JSON.stringify(UI.style())) UI.renderSoon && UI.renderSoon();
  };
  /** 切換風格：色彩只更新顏色；閱讀方式只重新排列畫面。地球不重建、資料不重新載入、不回到首頁 */

  /* ───────────── 啟動 ───────────── */
  /* ── 鍵盤：用 visualViewport 算出鍵盤高度，欄位自動捲到鍵盤上方 ── */
  function initKeyboard() {
    const vv = window.visualViewport; const de = document.documentElement;
    const upd = () => {
      if (!vv) return;
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      de.style.setProperty('--kb', kb + 'px'); de.style.setProperty('--vvh', vv.height + 'px');
      de.classList.toggle('kb-open', kb > 120);
    };
    if (vv) { vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); upd(); }
    const reveal = (el) => {
      if (!el || !el.matches || !el.matches('input:not([type=checkbox]):not([type=radio]):not([type=color]),textarea,select,[contenteditable]')) return;
      setTimeout(() => {
        try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); }
        // 面板裡：確保欄位與底部按鈕都在鍵盤上方
        const sb = el.closest('.sb'); if (sb && vv) { const r = el.getBoundingClientRect(); const limit = vv.height + vv.offsetTop - 90; if (r.bottom > limit) sb.scrollTop += r.bottom - limit; }
      }, 280);
    };
    document.addEventListener('focusin', (e) => reveal(e.target));
    if (vv) vv.addEventListener('resize', () => { const a = document.activeElement; if (a && a !== document.body) reveal(a); });
  }
  UI.boot = async function () {
    initKeyboard();
    document.body.addEventListener('click', onClick);
    // iPhone：鍵盤開著時按底部「儲存」，第一下會先收鍵盤、按鈕跟著移位，點擊落空 → 看起來「按了沒反應」。
    // 底部固定按鈕在按下的瞬間不讓輸入框失焦（值已經由 input 事件寫入草稿），點擊一定落在按鈕上，之後再收鍵盤。
    document.body.addEventListener('pointerdown', (e) => {
      const b = e.target.closest && e.target.closest('.stickyfoot [data-a], .sheet .foot [data-a]');
      const a = document.activeElement;
      if (b && a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) { e.preventDefault(); b.dataset.blurAfter = '1'; }
    }, true);
    document.body.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-blur-after]'); if (b) { delete b.dataset.blurAfter; const a = document.activeElement; if (a && a.blur) a.blur(); } }, true);
    document.body.addEventListener('input', onInput);
    document.body.addEventListener('compositionstart', (e) => { if (e.target && e.target.dataset) e.target.__composing = true; });
    document.body.addEventListener('compositionend', (e) => { const t = e.target; if (!t || !t.dataset) return; t.__composing = false; if (t.dataset.i || t.dataset.f) onInput({ target: t, isComposing: false }); });
    document.body.addEventListener('change', (e) => { const t = e.target; if (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search|url|tel|email|number|)$/.test(t.type) && t.inputMode !== 'x')) return; if (t.dataset.f || t.dataset.i) onInput(e); });
    const h = location.hash.slice(1);
    S.tab = TABS.includes(h) ? h : 'map';
    S.stack = [{ view: ROOT[S.tab], params: {}, scroll: 0 }];
    render();

    let db = null, user = null;
    const cl = root.claude && root.claude.use ? root.claude : null;
    const slow = setTimeout(() => { S.loadNote = '連線較慢，仍在嘗試連到雲端資料庫…'; render(); }, 10000);
    if (cl) {
      try { [db, user, S.assets, S.downloads] = await Promise.all([cl.use('db'), cl.use('user'), cl.use('assets'), cl.use('downloads')]); } catch (e) {}
    }
    const id = user ? await user.id() : null;
    S.userId = id || 'local'; // 自訂頭像的 ownerId
    try { S.isOwner = !!(user && user.isOwner && user.isOwner()); } catch (e) { S.isOwner = false; }
    let backend;
    if (db && id) {
      backend = TMS.cloudBackend(db, id);
      S.repo = TM.createRepo(backend);
      S.mode = 'cloud';
      await new Promise((resolve) => {
        const t = setTimeout(() => { S.loadNote = '雲端資料庫回應較慢，顯示的資料可能不是最新。'; resolve(); }, 10000);
        backend.subscribe(S.repo, () => { clearTimeout(t); resolve(); }, (e) => { clearTimeout(t); S.loadNote = '雲端連線中斷（' + (e && e.code) + '）。'; resolve(); });
      });
    } else {
      backend = TMS.localBackend();
      S.repo = TM.createRepo(backend, backend.initial);
      backend.bind(S.repo);
      S.mode = 'local';
      S.loadNote = !cl ? '（此頁不在 Claude 中開啟）' : !id ? '（沒有登入身分）' : '';
    }
    clearTimeout(slow);
    S.backend = backend;
    S.cfg = S.repo.config();
    try { if (TM.ExchangeRateProvider) TM.ExchangeRateProvider.load(); } catch (e) { console.warn('fx', e); } // 匯率失敗不影響任何資料
    UI.syncTheme();
    // 資料遷移：舊的、還沒歸到旅程的造訪 → 依日期＋地點自動歸入（唯一符合才處理，使用者選過的不動）
    // 資料結構更新：第一次遇到新版本 → 先在複本試跑、提示備份，使用者確認才寫入；之後每次開啟只做不改變既有資料的補齊
    const onRepoChange = () => { S.cfg = S.repo.config(); UI.syncTheme(); updateMapData(); renderMapUI(); UI.renderSoon(); };
    // 大量寫入（資料整理、旅行地點同步）期間先不重畫，結束後只重畫一次；否則每存一筆就重算地球資料，手機上會卡住很久
    // 背景大量寫入時：最多每 4 秒更新一次畫面（你自己編輯的內容仍會出現，只是不會每存一筆就重算一次）
    let batchTimer = null;
    S.repo.onChange(() => {
      if (!S.batchWrite) { onRepoChange(); return; }
      S.batchDirty = true;
      if (!batchTimer) batchTimer = setTimeout(() => { batchTimer = null; if (S.batchDirty) { S.batchDirty = false; onRepoChange(); } }, 4000);
    });
    UI.endBatch = () => { S.batchWrite = false; if (batchTimer) { clearTimeout(batchTimer); batchTimer = null; } if (S.batchDirty) { S.batchDirty = false; onRepoChange(); } };
    if (S.repo.db.config && S.repo.db.config.serverEndpoint) TMS.serverProvider.endpoint = S.repo.db.config.serverEndpoint;
    // 先把畫面顯示出來：資料已經載入，下面的整理工作每一筆都要寫回雲端（手機上一筆約 0.5–1 秒），
    // 以前要等全部寫完才離開「載入中」，地點一多就像卡住。現在改成背景慢慢做，不擋畫面。
    render(true);
    setTimeout(async () => {
      S.batchWrite = true;
      try { if (S.repo.normalizeCompanions && await S.repo.normalizeCompanions()) S.cfg = S.repo.config(); } catch (e) { console.warn('companions', e); }
      try { if (UI.migrationBoot) S.migration = await UI.migrationBoot(); else if (S.repo.migrateEntities) S.migration = await S.repo.migrateEntities(); } catch (e) { console.warn('migration', e); }
      try { const n = await S.repo.linkVisitsToTrips(); if (n) setTimeout(() => UI.toast('已把 ' + n + ' 筆造訪自動歸入符合日期與地點的旅程'), 1200); } catch (e) { /* ignore */ }
      try { const n = await S.repo.migrateCategories(); if (n) UI.toast('已把 ' + n + ' 筆地點轉成新的分類'); } catch (e) {}
      UI.endBatch();
      if (UI.tripSyncBoot) setTimeout(() => UI.tripSyncBoot(), 1500); // 旅行規劃 → 地圖：自動同步地點（整理完再做，不跟整理工作搶寫入）
    }, 300);
  };
})(window);
