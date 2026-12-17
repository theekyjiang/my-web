/* 我的旅行地圖 — Theme Runtime（2026-11-13）
 *
 * Theme 不只是配色：選了主題之後，實際頁面的「頁首資訊結構」、卡片、導覽列、地圖框、分隔線、字體、密度都跟著換。
 *   ThemeProvider  ＝ UI.rt（設定、繼承、色彩層）
 *   ThemeRuntime   ＝ 這個檔案：<html data-rtx="us"> ＋ 每個主題自己的 PageShell／Header 結構（UI.rtMast）
 *   元件樣式       ＝ rt-runtime.css（以 [data-rtx] 為範圍，只改視覺，不碰 data-a 等互動）
 * 所有數字都來自使用者自己的資料（國家、城市、旅行、地點、收藏），沒有就是 0；不放假資料。
 */
(function (root) {
  const UI = root.UI, S = UI.S, TM = root.TM, esc = UI.esc;
  const IDS = root.TMRegional.RT.ORDER, NO = root.TMRegional.RT.NO; // 主題清單只有一份（regional.js）

  /** 目前這一頁的 runtime 主題（全站預設 global 不套 runtime 骨架） */
  // 主題選擇／完整預覽頁：<html> 不帶 data-rtx（避免外層規則滲進預覽），所以這兩頁本身也不能輸出主題骨架的 HTML。
  // 以前這裡沒有判斷：頁首輸出了義大利拱廊、英國花飾的 SVG，卻沒有對應的尺寸 CSS → SVG 撐滿整個寬度，變成巨大黑色圖形。
  const isPvPage = () => { const t = UI.top && UI.top(); return !!(t && (t.view === 'theme' || t.view === 'themeFull')); };
  UI.rtxNow = () => { try { if (isPvPage()) return null; const id = UI.rt && UI.rt.themeIdNow(); return IDS.includes(id) ? id : null; } catch (e) { return null; } };

  /* ───────── 真實統計 ───────── */
  function stats() {
    const db = S.repo.db; const tv = TM.countryTravel(S.cfg, db, UI.today());
    const cs = Object.values(tv).filter((t) => t.trips > 0);
    const cities = new Set(cs.flatMap((t) => t.cityIds || []));
    const places = Object.values(db.places).filter((p) => !p.deleted && !p.archived);
    const pts = places.filter((p) => p.latitude != null && p.longitude != null);
    const c = pts.length ? { lat: pts.reduce((a, p) => a + +p.latitude, 0) / pts.length, lng: pts.reduce((a, p) => a + +p.longitude, 0) / pts.length } : null;
    return { countries: cs.length, cities: cities.size, trips: Object.keys(db.trips).length, places: places.length, favs: places.filter((p) => p.favorite).length, center: c };
  }
  const pad = (n) => String(n).padStart(2, '0');
  const now = () => new Date();
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const DAY = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const ESTACION = (d) => ['INVIERNO', 'INVIERNO', 'PRIMAVERA', 'PRIMAVERA', 'PRIMAVERA', 'VERANO', 'VERANO', 'VERANO', 'OTOÑO', 'OTOÑO', 'OTOÑO', 'INVIERNO'][d.getMonth()];
  const season = (d) => ['WINTER', 'WINTER', 'SPRING', 'SPRING', 'SPRING', 'SUMMER', 'SUMMER', 'SUMMER', 'AUTUMN', 'AUTUMN', 'AUTUMN', 'WINTER'][d.getMonth()];
  const coord = (c) => c ? Math.abs(c.lat).toFixed(2) + '°' + (c.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(c.lng).toFixed(2) + '°' + (c.lng >= 0 ? 'E' : 'W') : '';

  /** 頁面的英文名（各主題用自己的語言寫頁首；義大利、法國用自己的語言） */
  const PAGES = {
    '我的旅行': { en: 'My Travels', it: 'Viaggi', fr: 'Voyages', es: 'Mis viajes', ko: '나의 여행', sec: 'A' },
    '我的旅行索引': { en: 'The Index', it: 'Indice', fr: 'Index', es: 'Índice', ko: '여행 인덱스', sec: 'C' },
    '我的收藏': { en: 'Collection', it: 'Collezione', fr: 'Collection', es: 'Colección', ko: '컬렉션', sec: 'D' },
    '我的': { en: 'Profile', it: 'Profilo', fr: 'Profil', es: 'Perfil', ko: '프로필', sec: 'E' },
  };
  function pageInfo(o) {
    const raw = String(o.title || '').replace(/<[^>]+>/g, '');
    const p = PAGES[raw] || {};
    const en = p.en || String(o.eyebrow || '').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) || raw;
    const tripsTab = UI.top().view === 'trips';
    if (tripsTab) return { raw, en: 'Journeys', it: 'Itinerari', fr: 'Carnets', es: 'Itinerarios', ko: '여행 기록', sec: 'B', tripsTab };
    return { raw, en, it: p.it || en, fr: p.fr || en, es: p.es || en, ko: p.ko || '', sec: p.sec || 'B', home: UI.top().view === 'home', tripsTab };
  }
  // 有返回鍵的頁面：返回＋右側操作放在同一條「操作列」（正常版面流，不再 absolute 漂在標題、報頭或裝飾色塊上）
  const act = (o) => o.back ? '<div class="rtm-bar"><button class="back rtm-back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button>' + (o.right ? '<div class="rtm-act">' + o.right + '</div>' : '') + '</div>'
    : (o.right ? '<div class="rtm-act">' + o.right + '</div>' : '');
  const sub = (o) => (o.sub ? '<p class="rtm-sub">' + o.sub + '</p>' : '');
  /** 頁首要用的四個數字：首頁＝足跡；旅行頁＝旅行；收藏頁＝收藏 */
  function figures(st, pi) {
    if (pi.raw === '我的收藏') return [['收藏', 'SAVED', st.favs], ['地點', 'PLACES', st.places], ['國家', 'COUNTRIES', st.countries], ['城市', 'CITIES', st.cities]];
    if (pi.tripsTab) return [['旅行', 'TRIPS', st.trips], ['國家', 'COUNTRIES', st.countries], ['城市', 'CITIES', st.cities], ['地點', 'PLACES', st.places]];
    return [['國家', 'COUNTRIES', st.countries], ['城市', 'CITIES', st.cities], ['旅行', 'TRIPS', st.trips], ['地點', 'PLACES', st.places]];
  }

  /* ───────── 8 種頁首：資訊結構本身不同，不是換字 ───────── */
  const M = {
    // 台灣：城市導視。深色資訊帶（路線號＋方向）→ 大標題 → 中英混排 → 2×2 資訊格
    tw: (o, st, pi, f) => '<header class="rtm rtm-tw">' + act(o) +
      '<div class="rtm-band"><span class="ln">M' + (pi.sec.charCodeAt(0) - 64) + '</span><b>' + esc(pi.raw) + '</b><span class="dir">' + esc(pi.en.toUpperCase()) + ' ▸</span></div>' +
      '<h1>' + esc(pi.raw).replace('・', '<span>・</span>') + '</h1><div class="rtm-en">' + esc(pi.en.toUpperCase()) + '　' + now().getFullYear() + '</div>' + sub(o) +
      (o.back ? '' : '<div class="rtm-cells">' + f.map(([z, e, n]) => '<div><small>' + e + ' ' + z + '</small><b>' + n + '</b></div>').join('') + '</div>') + '</header>',
    // 日本：出版檔案。小字編號＋縱書標題＋日期章＋細線目錄＋頁碼（留白最多）
    jp: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-jp' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-no">' + esc(pi.en.toUpperCase()) + ' — No.' + NO.jp + '</div>' +
        '<h1>' + esc(pi.raw) + '</h1>' + (o.back ? sub(o) : '<div class="rtm-seal">' + String(d.getFullYear()).slice(2) + '<br>' + (d.getMonth() + 1) + '.' + d.getDate() + '</div>' +
        '<ol>' + f.slice(0, 3).map(([z, , n]) => '<li>' + z + '<i>' + n + '</i></li>').join('') + '</ol>' + sub(o) + '<div class="rtm-pg">— ' + pad(pi.sec.charCodeAt(0) - 64) + ' —</div>') + '</header>'; },
    // 美國：報紙。報頭＋日期線＋超大英文標題＋州際公路盾牌＋三欄數字
    us: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-us">' + act(o) + '<div class="rtm-mast"><b>THE TRAVEL LEDGER</b><span>' + DAY[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear() + ' · VOL.' + NO.us + ' · SECTION ' + pi.sec + '</span></div>' +
        '<h1>' + esc(pi.en.toUpperCase()) + '</h1><div class="rtm-zh">' + esc(pi.raw) + '</div>' + sub(o) +
        (o.back ? '' : '<div class="rtm-row"><div class="rtm-shield"><svg width="40" height="44" viewBox="0 0 40 44" aria-hidden="true" focusable="false"><path d="M3 4h34v20c0 10-8 16-17 18C11 40 3 34 3 24z"/></svg><b>' + f[0][2] + '</b><small>' + f[0][1] + '</small></div>' +
        f.slice(1).map(([, e, n]) => '<div class="rtm-n"><b>' + n + '</b>' + e + '</div>').join('') + '</div>') + '</header>'; },
    // 韓國：Lookbook。滿版黑底、超大英文、紅色中文、外框大數字、小英文標籤
    // 韓國（Seoul Contemporary Magazine）：刊頭列（城市／期數／頁碼）＋7／5 欄標題（英文大標、韓文、中文三層）＋偏移的數字區
    kr: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-kr' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-top"><span>SEOUL / TRAVEL ARCHIVE</span><span>p.' + NO.kr + ' · ' + d.getFullYear() + '.' + pad(d.getMonth() + 1) + '</span></div>' +
        '<div class="rtm-grid"><div class="rtm-l"><h1>' + esc(pi.en) + '</h1><div class="rtm-ko">' + esc(pi.ko || '') + '</div></div><div class="rtm-r"><i class="rtm-dot" aria-hidden="true"></i><div class="rtm-zh">' + esc(pi.raw) + '</div>' + (st.center ? '<small>' + coord(st.center) + '</small>' : '') + '</div></div>' + sub(o) +
        (o.back ? '' : '<div class="rtm-fig"><div class="rtm-big"><b>' + f[0][2] + '</b><span>' + f[0][1] + '</span></div><ul>' + f.slice(1).map(([z, e, n]) => '<li><span>' + e + '</span><b>' + pad(n) + '</b></li>').join('') + '</ul></div>') + '</header>'; },
    // 法國：藝文誌。N°、不對稱色塊、斜體大標、編輯註記（法文）、版權行
    fr: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-fr' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-img" aria-hidden="true"></div><div class="rtm-no">N°<i>' + (pi.sec.charCodeAt(0) - 64) + '</i></div>' +
        '<h1>' + esc(pi.raw) + '<i>' + esc(pi.fr) + '</i></h1>' + sub(o) +
        (o.back ? '' : '<p class="rtm-note"><span>Note de l’éditeur —</span>' + st.countries + ' pays, ' + st.cities + ' villes, ' + st.places + ' lieux, ' + st.trips + ' voyages.</p><div class="rtm-col">❧ Carnet de voyage · ' + MOIS[d.getMonth()] + ' ' + d.getFullYear() + '</div>') + '</header>'; },
    // 義大利：時尚建築。滿版陶土色帶、拱廊線稿、超大 Bodoni 斜體、極端比例的數字
    it: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-it' + (o.back ? ' cmp' : '') + '">' + act(o) +
        '<svg class="rtm-arch" width="96" height="120" viewBox="0 0 120 150" aria-hidden="true" focusable="false">' + [0, 1, 2].map((i) => { const x = 6 + i * 38; return '<path d="M' + x + ' 150V70a17 17 0 0 1 34 0V150"/><path d="M' + (x + 4) + ' 150V72a13 13 0 0 1 26 0V150"/>'; }).join('') + '<path d="M2 52H118M2 46H118M6 40H114"/></svg>' +
        '<div class="rtm-mast">V I A G G I O</div><h1>' + esc(pi.it) + '</h1><div class="rtm-zh">' + esc(pi.raw) + '</div>' + sub(o) +
        (o.back ? '' : '<div class="rtm-n"><b>' + f[0][2] + '</b>' + ({ COUNTRIES: 'paesi', TRIPS: 'viaggi', SAVED: 'preferiti', STOPS: 'tappe' }[f[0][1]] || 'luoghi') + '</div><div class="rtm-meta">' + st.cities + ' CITTÀ · ' + st.places + ' LUOGHI · ' + ROMAN[d.getMonth()] + '.' + d.getFullYear() + '</div>') + '</header>'; },
    // 瑞士：導視與製圖。粗線格、編號、座標、編號表、方向標誌（幾乎沒有裝飾）
    // 瑞士（Swiss Modern Alpine Editorial）：編號＋細線＋頁序（01 / 05）、精準大標、等寬座標、四欄數字格
    ch: (o, st, pi, f) => { const n = pi.sec.charCodeAt(0) - 64;
      return '<header class="rtm rtm-ch' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-idx"><b>' + pad(n) + '</b><i></i><span>' + pad(n) + ' / 05</span></div>' +
        '<h1>' + esc(pi.raw) + '</h1><div class="rtm-en">' + esc(pi.en.toUpperCase()) + '</div>' +
        '<div class="rtm-coord">' + (st.center ? coord(st.center).split(/\s+/).map((x) => '<span>' + esc(x) + '</span>').join('') : '<span>NO COORDINATES YET</span>') + '</div>' + sub(o) +
        (o.back ? '' : '<div class="rtm-n">' + f.map(([z, e, n]) => '<div><small>' + e + '</small><b>' + n + '</b><span>' + z + '</span></div>').join('') + '</div>') + '</header>'; },
    // 英國：復古旅行指南。雙線框＋邊角花飾＋報頭＋古典標題＋時刻表式點線
    uk: (o, st, pi, f) => { const d = now(); const orn = (c) => '<svg class="rtm-orn ' + c + '" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M2 18V6a4 4 0 0 1 4-4h12M6 18V9a3 3 0 0 1 3-3h9"/><circle cx="6" cy="6" r="1.4"/></svg>';
      return '<header class="rtm rtm-uk' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-frame">' + orn('tl') + orn('tr') + orn('bl') + orn('br') +
        '<div class="rtm-mast">THE TRAVEL GAZETTE</div><div class="rtm-vol">VOL. ' + NO.uk + ' · ' + season(d) + ' ' + d.getFullYear() + '</div><div class="rtm-rule"></div>' +
        '<h1>' + esc(pi.raw) + '</h1><div class="rtm-en">' + esc(pi.en) + '</div>' + sub(o) +
        (o.back ? '' : '<ul>' + f.map(([, e, n]) => '<li><span>' + e.charAt(0) + e.slice(1).toLowerCase() + '</span><i>' + pad(n) + '</i></li>').join('') + '</ul>') + '</div></header>'; },
    // 泰國：熱帶城市雜誌。圓角芒果色塊＋期號膠囊＋粗無襯線大標＋右上圓形「本期數字」＋市場價目牌式統計
    th: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-th' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-blk"><div class="rtm-pill">BKK EDITION · ISSUE ' + NO.th + ' · ' + MON[d.getMonth()] + ' ' + d.getFullYear() + '</div>' +
        '<h1>' + esc(pi.raw) + '</h1><div class="rtm-en">' + esc(pi.en) + '</div>' + sub(o) +
        (o.back ? '' : '<div class="rtm-sun" aria-hidden="true"><b>' + f[0][2] + '</b><small>' + f[0][1] + '</small></div>') + '</div>' +
        (o.back ? '' : '<ul class="rtm-tags">' + f.slice(1).map(([z, e, n]) => '<li><b>' + pad(n) + '</b><span>' + e + '</span></li>').join('') + '</ul>') + '</header>'; },
    // 西班牙：地中海雜誌。深藍拱窗（大型襯線數字）＋雜誌刊頭＋大型襯線標題＋粗細雙線＋三欄襯線數字
    es: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-es' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-row">' +
        '<div class="rtm-arch" aria-hidden="true"><b>' + (o.back ? 'Nº' : f[0][2]) + '</b><small>' + (o.back ? NO.es : f[0][1]) + '</small></div>' +
        '<div class="rtm-tx"><div class="rtm-mast">REVISTA · Nº ' + NO.es + ' · ' + ESTACION(d) + ' ' + d.getFullYear() + '</div><h1>' + esc(pi.es) + '</h1><div class="rtm-zh">' + esc(pi.raw) + '</div></div></div>' +
        '<div class="rtm-rule"></div>' + sub(o) +
        (o.back ? '' : '<div class="rtm-n">' + f.slice(1).map(([z, , n]) => '<div><b>' + n + '</b><span>' + z + '</span></div>').join('') + '</div>') + '</header>'; },
    // 澳洲：海岸戶外誌。等高線色帶（寬幅）＋座標資訊條（等寬字）＋大標＋步道式資訊標籤
    au: (o, st, pi, f) => {
      const topo = '<svg class="rtm-topo" width="390" height="56" viewBox="0 0 390 56" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + [0, 1, 2, 3, 4].map((i) => '<path d="M0 ' + (10 + i * 9) + ' C 70 ' + (2 + i * 9) + ', 130 ' + (24 + i * 8) + ', 200 ' + (12 + i * 9) + ' S 330 ' + (2 + i * 10) + ', 390 ' + (16 + i * 8) + '"/>').join('') + '</svg>';
      return '<header class="rtm rtm-au' + (o.back ? ' cmp' : '') + '">' + act(o) + (o.back ? '' : topo) +
        '<div class="rtm-geo"><span>FIELD GUIDE ' + NO.au + '</span><span>' + (st.center ? coord(st.center) : 'NO COORDINATES YET') + '</span></div>' +
        '<h1>' + esc(pi.raw) + '</h1><div class="rtm-en">' + esc(pi.en) + '</div>' + sub(o) +
        (o.back ? '' : '<ul class="rtm-trail">' + f.map(([z, e, n]) => '<li><small>' + e + '</small><b>' + n + '</b><span>' + z + '</span></li>').join('') + '</ul>') + '</header>'; },
    // 墨西哥：色彩當代誌。珊瑚色大塊（超大標題）＋芥末／青綠不同尺寸數字塊＋深藍刊期條
    mx: (o, st, pi, f) => { const d = now();
      return '<header class="rtm rtm-mx' + (o.back ? ' cmp' : '') + '">' + act(o) + '<div class="rtm-a"><small>EDICIÓN ' + NO.mx + '</small><h1>' + esc(pi.es) + '</h1><div class="rtm-zh">' + esc(pi.raw) + '</div></div>' + sub(o) +
        (o.back ? '' : '<div class="rtm-g"><div class="rtm-b"><b>' + f[0][2] + '</b><span>' + f[0][1] + '</span></div><div class="rtm-c">' + f.slice(1, 3).map(([, e, n]) => '<p><b>' + n + '</b>' + e + '</p>').join('') + '</div></div>') +
        '<div class="rtm-d">' + MES[d.getMonth()] + ' ' + d.getFullYear() + ' · ' + esc(pi.en.toUpperCase()) + '</div></header>'; },
  };
  /** 旅行詳細頁的開頭：同一個主題頁首骨架，換成這趟旅行自己的資料（目的地、地點、國家、天數） */
  UI.rtTripHead = (info, t, dests, metaLine) => {
    const id = UI.rtxNow(); if (!id) return null;
    const D = S.repo.db; const vs = Object.values(D.visits).filter((v) => v.tripId === t.id && D.places[v.placeId] && !D.places[v.placeId].deleted);
    const pts = vs.map((v) => D.places[v.placeId]).filter((p) => p.latitude != null);
    const center = pts.length ? { lat: pts.reduce((a, p) => a + +p.latitude, 0) / pts.length, lng: pts.reduce((a, p) => a + +p.longitude, 0) / pts.length } : null;
    const days = t.startDate && t.endDate ? Math.round((new Date(t.endDate) - new Date(t.startDate)) / 864e5) + 1 : 0;
    const en = (info.ccs || []).map((c) => (TM.META_BY_ID[c] || {}).en || c).join(' · ') || 'Journey';
    const st = { countries: (info.ccs || []).length, cities: dests.length, places: info.places || 0, trips: 1, favs: 0, center };
    const pi = { raw: info.title, en, it: en, fr: en, es: en, sec: 'B', tripsTab: false, trip: true };
    const f = [['目的地', 'STOPS', dests.length], ['地點', 'PLACES', st.places], ['國家', 'COUNTRIES', st.countries], ['天數', 'DAYS', days]];
    const o = { title: info.title, sub: esc(info.range || '日期未定') + (metaLine ? '　' + esc(metaLine) : '') };
    return M[id](o, st, pi, f).replace('class="rtm ', 'class="rtm rtm-trip ');
  };
  UI.rtMast = (o, id) => { id = id || UI.rtxNow(); const st = stats(); const pi = pageInfo(o); return M[id](o, st, pi, figures(st, pi)); };

  /* 頁首：全站共用的 ds.pageHeader 由主題接手 */
  const base = UI.ds.pageHeader;
  UI.ds.pageHeader = (o) => { const id = UI.rtxNow(); if (!id) return base(o); try { return UI.rtMast(o, id); } catch (e) { return base(o); } };

  /* 「我的」頁：原本的個人頁首換成主題頁首（保留編輯按鈕） */
  const baseMe = UI.views.me;
  UI.views.me = UI.views.settings = (p) => {
    const out = baseMe(p); const id = UI.rtxNow(); if (!id) return out;
    const prof = (S.repo.db.config && S.repo.db.config.profile) || {};
    const head = UI.rtMast({ title: '我的', sub: esc(prof.nickname || '') + (prof.nickname ? '・' : '') + (S.mode === 'cloud' ? '已用 Claude 帳號登入・資料私人' : '未連線雲端・資料只在這台瀏覽器'), right: '<button class="ds-pill" data-a="profileEdit">編輯</button>' }, id);
    const idRow = '<button class="me-idrow" data-a="avatarOpen">' + UI.userAvatar(60) + '<span><b>' + esc(prof.nickname || '我') + '</b><small>頭像・' + esc(UI.userAvatarName() || '尚未選擇') + '　更換 ›</small></span></button>';
    out.html = out.html.replace(/^<div class="me-head">[\s\S]*?<\/button><\/div><div class="me-rec">[\s\S]*?<\/div><\/div>(?=<div class="jr-h)/, head + idRow);
    return out;
  };

  /* 地圖說明列：各主題自己的圖說（中心座標是地圖目前要看的位置，不是裝置位置） */
  UI.rtMapCaption = () => {
    const el = document.getElementById('rtCap'); if (!el) return;
    const id = UI.rtxNow(); if (!id) { el.innerHTML = ''; return; }
    const ms = UI.mapState ? UI.mapState() : { level: 'world' };
    let c = null, name = '世界', en = 'THE WORLD';
    if (ms.level === 'country' && ms.id) { const m = TM.META_BY_ID[ms.id] || {}; c = m.lat != null ? { lat: m.lat, lng: m.lng } : null; name = (UI.country(ms.id) || {}).name || m.zh || ms.id; en = (m.en || ms.id).toUpperCase(); }
    else if (S.map && S.map.debug) { const g = S.map.debug.state(); c = { lat: g.lat, lng: g.lon }; }
    const T = { tw: '地圖 MAP ▸ ' + name, jp: '図 1　' + name, us: 'ROUTE MAP — ' + en, kr: 'FIG. 01 — ' + en, fr: 'Fig. 1 — <i>' + esc(name) + '</i>', it: 'TAVOLA I · ' + en, ch: '01 · ' + en.toUpperCase() + ' · ' + name, uk: 'PLATE I. — ' + en, th: 'MAP · ' + en + ' ●', es: 'LÁMINA 1 — <i>' + esc(name) + '</i>', au: 'FIELD MAP · ' + en, mx: 'MAPA · ' + en };
    el.innerHTML = '<span>' + T[id] + '</span><em>' + coord(c) + '</em>';
  };
})(window);
