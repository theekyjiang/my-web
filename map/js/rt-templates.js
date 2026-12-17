/* 我的旅行地圖 — Theme Page Templates（2026-11-13）
 *
 *   TripDetail → ThemeRuntime → RouteTemplate／DailyRecordTemplate／DailyLogTemplate → 目前主題
 *   PlaceDetail → ThemeRuntime → PlaceHeaderTemplate（＋內容區排序與區塊語言，見 rt-runtime.css）
 *   TripEditor／所有 Bottom Sheet → SheetTemplate（頁首英文小標＋各主題的表單語言，見 rt-runtime.css）
 *
 * 功能與資料只有一份（views.js 算好資料陣列），這裡只決定「怎麼呈現」：每個主題一個小函式，不複製頁面程式。
 * 所有互動（data-a）沿用原本的動作；所有數字、距離、座標都由使用者自己的資料計算，沒有就不顯示。
 */
(function (root) {
  const UI = root.UI, S = UI.S, TM = root.TM, esc = UI.esc;
  const pad = (n) => String(n).padStart(2, '0');
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
  const rom = (n) => ROMAN[n - 1] || String(n);
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const hasLL = (d) => typeof d.lat === 'number' && typeof d.lng === 'number';
  const km = (a, b) => { const R = 6371, r = Math.PI / 180; const x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
  const bearing = (a, b) => { const r = Math.PI / 180; const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r); const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r); return (Math.atan2(y, x) / r + 360) % 360; };
  const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
  const ll = (d) => Math.abs(d.lat).toFixed(2) + '°' + (d.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(d.lng).toFixed(2) + '°' + (d.lng >= 0 ? 'E' : 'W');
  /** 路線總長（目的地之間的直線距離，標示為直線距離，不假裝是道路距離） */
  const legs = (ds) => { const out = []; for (let i = 1; i < ds.length; i++) if (hasLL(ds[i - 1]) && hasLL(ds[i])) out.push({ from: ds[i - 1], to: ds[i], km: km(ds[i - 1], ds[i]), deg: bearing(ds[i - 1], ds[i]) }); return out; };
  const totalKm = (ds) => Math.round(legs(ds).reduce((a, l) => a + l.km, 0));
  const dt = (iso) => { const d = new Date(iso + 'T00:00:00'); return isNaN(d) ? null : d; };
  const go = (id, inner, cls) => '<button class="' + (cls || 'rtr-go') + '" data-a="openNode" data-x="' + esc(id) + '">' + inner + '</button>';
  const openPl = (v, inner, cls) => '<button class="' + (cls || 'rtl-go') + '" data-a="openPlace" data-x="' + esc(v.id) + '">' + inner + '</button>';
  const thumb = (ph) => (ph && root.TMStore ? '<img loading="lazy" decoding="async" src="' + esc(root.TMStore.thumbUrl(ph)) + '" alt="">' : '');

  /** 小地圖（只有目的地的點與連線，不是假地圖）：日本、英國、瑞士用 */
  function miniMap(ds, o) {
    const pts = ds.filter(hasLL); if (!pts.length) return '';
    o = o || {}; const W = o.w || 120, H = o.h || 90, P = 14;
    const lo = pts.map((d) => d.lng), la = pts.map((d) => d.lat);
    const x0 = Math.min(...lo), x1 = Math.max(...lo), y0 = Math.min(...la), y1 = Math.max(...la);
    const span = Math.max(x1 - x0, y1 - y0, 0.05);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = (Math.min(W, H) - 2 * P) / span;
    const xy = (d) => [W / 2 + (d.lng - cx) * k, H / 2 - (d.lat - cy) * k];
    const line = pts.map((d) => xy(d).map((v) => v.toFixed(1)).join(',')).join(' ');
    // 比例尺：地圖上 1 個單位 ≈ 111 km × cos(緯度)
    const kmPerPx = 111 * Math.cos(cy * Math.PI / 180) / k; const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((v) => v / kmPerPx > 18) || 1000; const sl = nice / kmPerPx;
    return '<svg class="rtr-map" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + (o.frame ? '<rect x="1" y="1" width="' + (W - 2) + '" height="' + (H - 2) + '" class="fr"/>' : '') +
      (o.grid ? [1, 2, 3].map((i) => '<path class="gr" d="M' + (W * i / 4) + ' 0V' + H + 'M0 ' + (H * i / 4) + 'H' + W + '"/>').join('') : '') +
      (pts.length > 1 ? '<polyline class="ln" points="' + line + '"/>' : '') +
      pts.map((d, i) => { const [x, y] = xy(d); return '<circle class="pt" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (i === 0 || i === pts.length - 1 ? 3 : 2.2) + '"/>' + (o.num ? '<text x="' + (x + 5).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '">' + pad(i + 1) + '</text>' : ''); }).join('') +
      (o.scale ? '<g class="sc"><path d="M' + 8 + ' ' + (H - 8) + 'h' + sl.toFixed(1) + '"/><text x="8" y="' + (H - 11) + '">' + nice + ' km</text></g>' : '') + '</svg>';
  }

  /* ═════════ RouteTemplate ═════════ */
  const ROUTE = {
    // 台灣：捷運路線圖（路線色帶、站點、轉乘距離）
    tw: (c) => { const ds = c.dests; const n = ds.length; const W = 340; const step = n > 1 ? (W - 40) / (n - 1) : 0; const L = totalKm(ds);
      return '<section class="rtr rtr-tw"><div class="rtr-band"><span class="ln">R' + esc(c.info.no || '') + '</span><b>旅行路線</b>' + (L ? '<span class="km">' + L + ' km</span>' : '') + '</div>' +
        '<div class="rtr-line"><svg viewBox="0 0 ' + W + ' 30" aria-hidden="true"><path d="M20 15H' + (20 + step * (n - 1) || 20) + '" class="ln"/>' + ds.map((d, i) => '<circle cx="' + (20 + step * i) + '" cy="15" r="' + (i === 0 || i === n - 1 ? 7 : 5) + '" class="' + (i === 0 || i === n - 1 ? 'st0' : 'st1') + '"/>').join('') + '</svg>' +
        '<ol style="--n:' + n + '">' + ds.map((d, i) => '<li>' + go(d.id, '<b>' + esc(d.name) + '</b><small>' + pad(i + 1) + (d.sub ? ' · ' + esc(d.sub) : '') + '</small>') + '</li>').join('') + '</ol></div></section>'; },
    // 日本：旅程檔案（細線、順序、日期、小地圖、檔案編號）
    jp: (c) => { const ds = c.dests; const d0 = c.trip.startDate ? c.trip.startDate.replace(/-/g, '.') : '';
      return '<section class="rtr rtr-jp"><div class="rtr-k">JOURNEY RECORD — No.' + esc(c.info.no || '') + '</div><div class="rtr-cols"><ol>' + ds.map((d, i) => '<li>' + go(d.id, '<i>' + pad(i + 1) + '</i><b>' + esc(d.name) + '</b>' + (d.sub ? '<small>' + esc(d.sub) + '</small>' : '')) + '</li>').join('') + '</ol>' +
        '<figure>' + miniMap(ds, { w: 96, h: 120 }) + '<figcaption>' + esc(d0) + '</figcaption></figure></div></section>'; },
    // 美國：Road Trip Ledger（路線編號盾牌、粗線、城市節點、大距離數字）
    us: (c) => { const ds = c.dests; const L = totalKm(ds); const lg = legs(ds);
      return '<section class="rtr rtr-us"><div class="rtr-head"><span class="sh"><svg width="40" height="44" viewBox="0 0 40 44" aria-hidden="true" focusable="false"><path d="M3 4h34v20c0 10-8 16-17 18C11 40 3 34 3 24z"/></svg><b>' + esc(c.info.no || '') + '</b></span><span><small>ROUTE</small><b>' + esc(c.info.no || '') + '</b></span>' + (L ? '<span class="big">' + L + '<small>KM</small></span>' : '') + '</div>' +
        '<ol>' + ds.map((d, i) => '<li>' + go(d.id, '<b>' + esc(d.name) + '</b>' + (d.sub ? '<small>' + esc(d.sub) + '</small>' : '')) + (lg[i] && lg[i].from === d ? '<span class="leg">↓ ' + Math.round(lg[i].km) + ' KM</span>' : '') + '</li>').join('') + '</ol>' + (L ? '<p class="rtr-fn">＊目的地之間的直線距離</p>' : '') + '</section>'; },
    // 韓國（Seoul Contemporary Magazine）：7／5 欄。左欄大號編號站名（英韓中層級），右欄小地圖＋圖註
    kr: (c) => { const ds = c.dests; const L = totalKm(ds);
      return '<section class="rtr rtr-kr"><div class="rtr-k"><span>ROUTE</span><i></i><span>' + pad(ds.length) + ' STOPS' + (L ? ' · ' + L + ' KM' : '') + '</span></div><div class="rtr-cols"><ol>' +
        ds.map((d, i) => '<li>' + go(d.id, '<i>' + pad(i + 1) + '</i><b>' + esc(d.name) + '</b>' + (d.sub ? '<small>' + esc(d.sub) + '</small>' : '')) + '</li>').join('') + '</ol>' +
        '<figure>' + miniMap(ds, { w: 120, h: 150 }) + '<figcaption>FIG. 01 — ROUTE</figcaption></figure></div></section>'; },
    // 法國：雜誌式（一句話的路線、斜體、不對稱的註記）
    fr: (c) => { const ds = c.dests; const L = totalKm(ds);
      return '<section class="rtr rtr-fr"><p class="rtr-lede"><span>De </span>' + ds.map((d, i) => go(d.id, esc(d.name), 'rtr-it')).join('<span> à </span>') + '</p>' +
        '<aside><span>Itinéraire —</span>' + ds.length + ' étapes' + (L ? ', ' + L + ' km à vol d’oiseau.' : '.') + '</aside></section>'; },
    // 義大利：生活誌大標（巨大斜體地名、& 連接、細線、小型大寫距離）
    it: (c) => { const ds = c.dests; const L = totalKm(ds);
      return '<section class="rtr rtr-it"><div class="rtr-k">I T I N E R A R I O</div><div class="rtr-names">' + ds.map((d, i) => go(d.id, esc(d.name), 'rtr-it')).join('<span class="amp">&amp;</span>') + '</div>' + (L ? '<div class="rtr-km">' + L + ' CHILOMETRI</div>' : '') + '</section>'; },
    // 瑞士（Swiss Modern Alpine Editorial）：路線是視覺核心——大寫站名縱向排列、↓ 與距離、等寬座標；右側方格小地圖
    ch: (c) => { const ds = c.dests; const lg = legs(ds);
      return '<section class="rtr rtr-ch"><div class="rtr-k"><b>02</b><span>ROUTE</span><span>' + pad(ds.length) + ' / ' + (lg.length ? totalKm(ds) + ' KM' : '— KM') + '</span></div><div class="rtr-cols"><ol>' +
        ds.map((d, i) => '<li>' + go(d.id, '<b>' + esc(d.name) + '</b>' + (hasLL(d) ? '<small>' + ll(d) + '</small>' : '')) + (i < ds.length - 1 ? '<span class="leg">↓' + (lg.find((l) => l.from === d) ? ' ' + Math.round(lg.find((l) => l.from === d).km) + ' km' : '') + '</span>' : '') + '</li>').join('') + '</ol>' +
        miniMap(ds, { w: 100, h: 120, grid: true, num: true }) + '</div></section>'; },
    // 英國：復古旅行指南（Chapter、古典框、時刻表點線、古地圖小插圖＋比例尺）
    uk: (c) => { const ds = c.dests; const L = totalKm(ds);
      return '<section class="rtr rtr-uk"><div class="rtr-k">CHAPTER ' + rom(1) + '. — THE ROUTE</div><div class="rtr-cols"><ul>' + ds.map((d, i) => '<li>' + go(d.id, '<span>' + esc(d.name) + '</span><i>Stage ' + rom(i + 1) + '</i>') + '</li>').join('') + '</ul>' +
        '<figure>' + miniMap(ds, { w: 110, h: 90, frame: true, scale: true }) + '<figcaption>Plate ' + rom(1) + (L ? ' · ' + L + ' km' : '') + '</figcaption></figure></div></section>'; },
    // 泰國：市場站牌（可橫向滑動的彩色圓角站點卡、膠囊標題、大號碼）
    th: (c) => { const ds = c.dests; const L = totalKm(ds);
      return '<section class="rtr rtr-th"><div class="rtr-k"><span>ROUTE</span><b>' + ds.length + ' STOPS' + (L ? ' · ' + L + ' KM' : '') + '</b></div><ol class="rtr-cards">' + ds.map((d, i) => '<li class="c' + (i % 3) + '">' + go(d.id, '<i>' + pad(i + 1) + '</i><b>' + esc(d.name) + '</b>' + (d.sub ? '<small>' + esc(d.sub) + '</small>' : '')) + '</li>').join('') + '</ol></section>'; },
    // 西班牙：路線本身是版面元素（一道拱形弧線串起站點，下方大型襯線站名）
    es: (c) => { const ds = c.dests; const n = ds.length; const L = totalKm(ds); const W = 340, H = 70;
      const xs = ds.map((d, i) => (n > 1 ? 24 + (W - 48) * i / (n - 1) : W / 2)); const y = (x) => H - 12 - Math.sin(Math.PI * (x - 24) / (W - 48)) * (H - 28);
      return '<section class="rtr rtr-es"><div class="rtr-k">RECORRIDO · ' + n + ' PARADAS' + (L ? ' · ' + L + ' KM' : '') + '</div>' +
        '<svg class="rtr-arc" width="340" height="70" viewBox="0 0 340 70" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="ln" d="M24 ' + (H - 12) + ' Q ' + W / 2 + ' ' + (-H + 40) + ' ' + (W - 24) + ' ' + (H - 12) + '"/>' + xs.map((x, i) => '<circle class="' + (i === 0 || i === n - 1 ? 'st0' : 'st1') + '" cx="' + x.toFixed(1) + '" cy="' + (n > 1 ? y(x) : H - 40).toFixed(1) + '" r="' + (i === 0 || i === n - 1 ? 6 : 4.5) + '"/>').join('') + '</svg>' +
        '<ol>' + ds.map((d, i) => '<li>' + go(d.id, '<i>' + rom(i + 1) + '</i><b>' + esc(d.name) + '</b>') + '</li>').join('') + '</ol></section>'; },
    // 澳洲：步道里程表（累計距離、方位、等寬字座標）＋外框小地圖
    au: (c) => { const ds = c.dests; const lg = legs(ds); let acc = 0;
      return '<section class="rtr rtr-au"><div class="rtr-k"><b>TRAIL</b><span>' + ds.length + ' WAYPOINTS · ' + totalKm(ds) + ' KM STRAIGHT-LINE</span></div><div class="rtr-cols"><ol>' +
        ds.map((d, i) => { if (i && lg[i - 1]) acc += lg[i - 1].km; return '<li>' + go(d.id, '<span class="km">KM ' + Math.round(acc) + '</span><b>' + esc(d.name) + '</b>' + (hasLL(d) ? '<small>' + ll(d) + (i && lg[i - 1] ? ' · ' + compass(lg[i - 1].deg) : '') + '</small>' : '')) + '</li>'; }).join('') + '</ol>' +
        miniMap(ds, { w: 96, h: 110, frame: true, scale: true }) + '</div></section>'; },
    // 墨西哥：色塊站點（第一站整寬、其餘不同尺寸色塊）
    mx: (c) => { const ds = c.dests; const L = totalKm(ds);
      return '<section class="rtr rtr-mx"><div class="rtr-k">RUTA · ' + ds.length + ' PARADAS' + (L ? ' · ' + L + ' KM' : '') + '</div><ol>' + ds.map((d, i) => '<li class="b' + (i % 4) + (i === 0 ? ' w' : '') + '">' + go(d.id, '<i>' + pad(i + 1) + '</i><b>' + esc(d.name) + '</b>') + '</li>').join('') + '</ol></section>'; },
  };

  /* ═════════ DailyRecordTemplate（旅程紀錄：每一天） ═════════ */
  const DAY = {
    tw: (c) => '<ol class="rtd rtd-tw">' + c.days.map((d) => '<li class="' + (d.count ? '' : 'none') + '"><span class="no">D' + d.n + '</span><span class="dt"><b>' + esc(d.md) + '</b><small>' + esc(d.wd) + '</small></span><span class="tx">' + (d.line ? esc(d.line) : '<i>還沒有紀錄</i>') + (d.count || d.buy ? '<small>' + [d.count ? d.count + ' 個足跡' : '', d.buy ? '買了 ' + d.buy + ' 樣' : ''].filter(Boolean).join('・') + '</small>' : '') + '</span>' + d.buyBtn + '</li>').join('') + '</ol>',
    jp: (c) => '<ol class="rtd rtd-jp">' + c.days.map((d) => '<li class="' + (d.count ? '' : 'none') + '"><small class="dt">' + esc(d.date.replace(/-/g, '.')) + '</small><b>DAY ' + pad(d.n) + (d.areas.length ? ' — ' + esc(d.areas.join('・')) : '') + '</b>' + (d.count ? '<span class="ct">' + d.count + ' 場所</span>' : '<span class="ct">—</span>') + d.buyBtn + '</li>').join('') + '</ol>',
    us: (c) => '<ol class="rtd rtd-us">' + c.days.map((d) => { const x = dt(d.date); return '<li class="' + (d.count ? '' : 'none') + '"><span class="no"><small>DAY</small>' + pad(d.n) + '</span><span class="tx"><small>' + (x ? DAYS_EN[x.getDay()].toUpperCase() + ', ' + MON[x.getMonth()] + ' ' + x.getDate() : esc(d.md)) + '</small><b>' + (d.line ? esc(d.line) : 'NO ENTRIES') + '</b>' + (d.count ? '<em>' + d.count + ' STOPS' + (d.buy ? ' · ' + d.buy + ' BUYS' : '') + '</em>' : '') + '</span>' + d.buyBtn + '</li>'; }).join('') + '</ol>',
    kr: (c) => '<ol class="rtd rtd-kr">' + c.days.map((d, k) => { const x = dt(d.date); return '<li class="' + (k % 2 ? 'r' : 'l') + (d.count ? '' : ' none') + '"><span class="no"><small>DAY</small>' + pad(d.n) + '</span><span class="tx"><small>' + (x ? x.getFullYear() + '.' + pad(x.getMonth() + 1) + '.' + pad(x.getDate()) : esc(d.date)) + ' · ' + esc(d.wd) + '</small><b>' + (d.line ? esc(d.line) : '還沒有紀錄') + '</b>' + (d.count ? '<em>' + d.count + ' places</em>' : '') + '</span>' + d.buyBtn + '</li>'; }).join('') + '</ol>',
    fr: (c) => '<ol class="rtd rtd-fr">' + c.days.map((d) => { const x = dt(d.date); return '<li class="' + (d.count ? '' : 'none') + '"><span class="dt">' + (x ? x.getDate() + ' ' + MOIS[x.getMonth()] : esc(d.md)) + '</span><span class="tx"><b>' + (d.line ? esc(d.line) : 'Rien de noté') + '</b>' + (d.count ? '<small>Jour ' + d.n + ' — ' + d.count + ' lieux</small>' : '<small>Jour ' + d.n + '</small>') + '</span>' + d.buyBtn + '</li>'; }).join('') + '</ol>',
    it: (c) => '<ol class="rtd rtd-it">' + c.days.map((d) => '<li class="' + (d.count ? '' : 'none') + '"><em class="gi">GIORNO</em><span class="big">' + rom(d.n) + '</span><span class="tx"><b>' + (d.line ? esc(d.line) : '—') + '</b><small>' + esc(d.md) + (d.count ? ' · ' + d.count + ' LUOGHI' : '') + '</small></span>' + d.buyBtn + '</li>').join('') + '</ol>',
    ch: (c) => '<ol class="rtd rtd-ch">' + c.days.map((d) => { const x = dt(d.date); return '<li class="' + (d.count ? '' : 'none') + '"><span class="no">' + pad(d.n) + '</span><span class="dt">' + (x ? pad(x.getDate()) + '.' + pad(x.getMonth() + 1) + '.' + x.getFullYear() : esc(d.date)) + '</span><span class="tx">' + (d.line ? esc(d.line) : '—') + '</span><span class="ct">' + (d.count || 0) + '</span>' + d.buyBtn + '</li>'; }).join('') + '</ol>',
    uk: (c) => '<ol class="rtd rtd-uk">' + c.days.map((d) => { const x = dt(d.date); return '<li class="' + (d.count ? '' : 'none') + '"><div class="h"><b>Day ' + rom(d.n) + '.</b><span>' + (x ? DAYS_EN[x.getDay()] + ', ' + x.getDate() + ' ' + MON[x.getMonth()].charAt(0) + MON[x.getMonth()].slice(1).toLowerCase() : esc(d.md)) + '</span></div><p><span>' + (d.line ? esc(d.line) : 'No entries') + '</span><i>' + (d.count ? pad(d.count) : '—') + '</i></p>' + d.buyBtn + '</li>'; }).join('') + '</ol>',
    th: (c) => '<ol class="rtd rtd-th">' + c.days.map((d) => '<li class="' + (d.count ? '' : 'none') + '"><span class="no"><small>DAY</small>' + pad(d.n) + '</span><span class="tx"><b>' + (d.line ? esc(d.line) : '還沒有紀錄') + '</b><small>' + esc(d.md) + ' ' + esc(d.wd) + (d.count ? ' · ' + d.count + ' STOPS' : '') + '</small></span>' + d.buyBtn + '</li>').join('') + '</ol>',
    es: (c) => '<ol class="rtd rtd-es">' + c.days.map((d) => { const x = dt(d.date); return '<li class="' + (d.count ? '' : 'none') + '"><span class="big">' + (x ? x.getDate() : d.n) + '<small>' + (x ? MES[x.getMonth()] : '') + '</small></span><span class="tx"><small>DÍA ' + rom(d.n) + '</small><b>' + (d.line ? esc(d.line) : 'Sin notas') + '</b>' + (d.count ? '<em>' + d.count + ' lugares</em>' : '') + '</span>' + d.buyBtn + '</li>'; }).join('') + '</ol>',
    au: (c) => '<ol class="rtd rtd-au">' + c.days.map((d) => { const x = dt(d.date); return '<li class="' + (d.count ? '' : 'none') + '"><span class="dt">D' + pad(d.n) + '<small>' + esc(d.date) + (x ? ' ' + DAYS_EN[x.getDay()].slice(0, 3).toUpperCase() : '') + '</small></span><span class="tx"><b>' + (d.line ? esc(d.line) : 'No log entries') + '</b><small>' + (d.count ? d.count + ' WAYPOINTS' : '—') + '</small></span>' + d.buyBtn + '</li>'; }).join('') + '</ol>',
    mx: (c) => '<ol class="rtd rtd-mx">' + c.days.map((d, k) => '<li class="b' + (k % 4) + (d.count ? '' : ' none') + '"><span class="big">' + pad(d.n) + '</span><span class="tx"><small>DÍA · ' + esc(d.md) + '</small><b>' + (d.line ? esc(d.line) : '—') + '</b>' + (d.count ? '<em>' + d.count + ' LUGARES</em>' : '') + '</span>' + d.buyBtn + '</li>').join('') + '</ol>',
  };

  /* ═════════ DailyLogTemplate（足跡：每天的時間＋地點） ═════════ */
  const item = (v, inner) => openPl(v, inner);
  const LOG = {
    tw: (c) => '<div class="rtl rtl-tw">' + c.days.map((d) => '<section><h4><span class="no">D' + d.n + '</span>' + esc(d.md) + '<small>' + esc(d.wd) + '</small></h4><ol>' + d.visits.map((v) => '<li>' + item(v, '<span class="t">' + esc(v.time || '··:··') + '</span><span class="dot"></span><span class="x"><b>' + esc(v.name) + '</b><small>' + esc([v.cat, v.area].filter(Boolean).join('・')) + '</small>' + (v.note ? '<em>' + esc(v.note) + '</em>' : '') + '</span>' + (v.photo ? '<span class="ph">' + thumb(v.photo) + '</span>' : '')) + '</li>').join('') + '</ol></section>').join('') + '</div>',
    jp: (c) => '<div class="rtl rtl-jp">' + c.days.map((d) => '<section><h4><small>' + esc(d.date.replace(/-/g, '.')) + '</small>DAY ' + pad(d.n) + (d.areas.length ? ' — ' + esc(d.areas[0]) : '') + '</h4><ol>' + d.visits.map((v) => '<li>' + item(v, '<span class="t">' + esc(v.time || '—') + '</span><b>' + esc(v.name) + '</b>' + (v.note ? '<em>' + esc(v.note) + '</em>' : '')) + '</li>').join('') + '</ol><p class="ft">' + d.count + ' PLACES</p></section>').join('') + '</div>',
    us: (c) => '<div class="rtl rtl-us">' + c.days.map((d) => '<section><h4><b>DAY ' + pad(d.n) + '</b><span>' + esc((d.areas[0] || '').toUpperCase()) + '</span></h4><ol>' + d.visits.map((v) => '<li>' + item(v, '<span class="t">' + esc(v.time || '—:—') + '</span><span class="x"><b>' + esc(v.name) + '</b>' + (v.note ? '<em>“' + esc(v.note) + '”</em>' : '') + '</span>') + '</li>').join('') + '</ol><p class="ft">ROUTE ' + pad(d.n) + ' · ' + d.count + ' STOPS</p></section>').join('') + '</div>',
    kr: (c) => '<div class="rtl rtl-kr">' + c.days.map((d) => { const x = dt(d.date); return '<section><h4><b>DAY ' + pad(d.n) + '</b><span>' + (x ? x.getFullYear() + '.' + pad(x.getMonth() + 1) + '.' + pad(x.getDate()) : esc(d.md)) + '</span><i>' + d.count + '</i></h4>' +
      d.visits.map((v, i) => item(v, (v.photo ? '<span class="ph">' + thumb(v.photo) + '</span>' : '') + '<span class="x"><small>' + pad(i + 1) + ' — ' + esc([v.time, v.cat].filter(Boolean).join(' · ')) + '</small><b>' + esc(v.name) + '</b>' + (v.note ? '<em>' + esc(v.note) + '</em>' : '') + '</span>')).join('') + '</section>'; }).join('') + '</div>',
    fr: (c) => '<div class="rtl rtl-fr">' + c.days.map((d, k) => { const x = dt(d.date); return '<section class="' + (k % 2 ? 'r' : '') + '"><h4>' + (x ? x.getDate() + ' ' + MOIS[x.getMonth()] : esc(d.md)) + '<small>Jour ' + d.n + '</small></h4>' + d.visits.map((v) => item(v, (v.photo ? '<span class="ph">' + thumb(v.photo) + '</span>' : '') + '<span class="x"><b>' + esc(v.name) + '</b><small>' + esc([v.time, v.area].filter(Boolean).join(' — ')) + '</small>' + (v.note ? '<em>' + esc(v.note) + '</em>' : '') + '</span>')).join('') + '</section>'; }).join('') + '</div>',
    it: (c) => '<div class="rtl rtl-it">' + c.days.map((d) => '<section><h4><small>GIORNO · ' + esc(d.md) + '</small><span class="big">' + rom(d.n) + '</span><hr></h4>' + d.visits.map((v, i) => item(v, (v.photo ? '<span class="ph' + (i === 0 ? ' lead' : '') + '">' + thumb(v.photo) + '</span>' : '') + '<b>' + esc(v.name) + '</b><small>' + esc([v.time, v.cat].filter(Boolean).join(' · ').toUpperCase()) + '</small>')).join('') + '</section>').join('') + '</div>',
    ch: (c) => '<div class="rtl rtl-ch">' + c.days.map((d) => { const x = dt(d.date); return '<section><h4><b>DAY ' + pad(d.n) + '</b><span>' + (x ? pad(x.getDate()) + '.' + pad(x.getMonth() + 1) + '.' + x.getFullYear() : esc(d.md)) + '</span><span>' + pad(d.count) + ' / PLACES</span></h4><ol>' +
      d.visits.map((v, i) => '<li>' + item(v, '<span class="n">' + pad(i + 1) + '</span><span class="t">' + esc(v.time || '--:--') + '</span><span class="x"><b>' + esc(v.name) + '</b><small>' + esc([v.cat, v.area].filter(Boolean).join(' · ')) + '</small>' + (v.note ? '<em>' + esc(v.note) + '</em>' : '') + '</span>' + (v.photo ? '<span class="ph">' + thumb(v.photo) + '</span>' : '')) + '</li>').join('') + '</ol></section>'; }).join('') + '</div>',
    uk: (c) => '<div class="rtl rtl-uk">' + c.days.map((d) => { const x = dt(d.date); return '<section><h4><small>ISSUE ' + rom(d.n) + '</small>Day ' + rom(d.n) + (x ? ' — ' + x.getDate() + ' ' + MON[x.getMonth()].charAt(0) + MON[x.getMonth()].slice(1).toLowerCase() : '') + '</h4><ul>' + d.visits.map((v) => '<li>' + item(v, '<span class="t">' + esc(v.time || '—') + '</span><span class="x">' + esc(v.name) + '</span>') + '</li>').join('') + '</ul></section>'; }).join('<div class="orn">❦</div>') + '</div>',
    th: (c) => '<div class="rtl rtl-th">' + c.days.map((d) => '<section><h4><span class="no">DAY ' + pad(d.n) + '</span>' + esc(d.md) + '<small>' + esc(d.wd) + '</small></h4><div class="cards">' + d.visits.map((v) => item(v, (v.photo ? '<span class="ph">' + thumb(v.photo) + '</span>' : '') + '<span class="t">' + esc(v.time || '··:··') + '</span><b>' + esc(v.name) + '</b><small>' + esc([v.cat, v.area].filter(Boolean).join(' · ')) + '</small>')).join('') + '</div></section>').join('') + '</div>',
    es: (c) => '<div class="rtl rtl-es">' + c.days.map((d) => { const x = dt(d.date); return '<section><h4><span class="big">' + (x ? x.getDate() : d.n) + '</span><span><small>DÍA ' + rom(d.n) + '</small>' + (x ? MES[x.getMonth()] + ' ' + x.getFullYear() : esc(d.md)) + '</span></h4>' + d.visits.map((v, i) => item(v, (v.photo ? '<span class="ph' + (i === 0 ? ' arch' : '') + '">' + thumb(v.photo) + '</span>' : '') + '<span class="x"><b>' + esc(v.name) + '</b><small>' + esc([v.time, v.cat].filter(Boolean).join(' · ')) + '</small>' + (v.note ? '<em>' + esc(v.note) + '</em>' : '') + '</span>')).join('') + '</section>'; }).join('') + '</div>',
    au: (c) => '<div class="rtl rtl-au">' + c.days.map((d) => '<section><h4><b>D' + pad(d.n) + '</b><span>' + esc(d.date) + '</span><em>' + d.count + ' WAYPOINTS</em></h4><ol>' + d.visits.map((v) => '<li>' + item(v, '<span class="t">' + esc(v.time || '--:--') + '</span><span class="x"><b>' + esc(v.name) + '</b><small>' + esc([v.cat, v.area].filter(Boolean).join(' · ')) + '</small>' + (v.note ? '<em>' + esc(v.note) + '</em>' : '') + '</span>' + (v.photo ? '<span class="ph">' + thumb(v.photo) + '</span>' : '')) + '</li>').join('') + '</ol></section>').join('') + '</div>',
    mx: (c) => '<div class="rtl rtl-mx">' + c.days.map((d, k) => '<section class="b' + (k % 4) + '"><h4><span class="big">' + pad(d.n) + '</span><small>DÍA · ' + esc(d.md) + '</small></h4><div class="cards">' + d.visits.map((v, i) => openPl(v, (v.photo ? '<span class="ph">' + thumb(v.photo) + '</span>' : '') + '<b>' + esc(v.name) + '</b><small>' + esc([v.time, v.cat].filter(Boolean).join(' · ')) + '</small>', 'rtl-go' + (i === 0 ? ' big' : ''))).join('') + '</div></section>').join('') + '</div>',
  };

  /* ═════════ PlaceHeaderTemplate ═════════ */
  /** 地點編號：依建立時間排序後的序號（穩定，不會因為篩選而改變） */
  function placeNo(pl) {
    const all = Object.values(S.repo.db.places).filter((p) => !p.deleted).sort((a, b) => String(a.createdAt || a.id).localeCompare(String(b.createdAt || b.id)));
    return String(all.findIndex((p) => p.id === pl.id) + 1).padStart(3, '0');
  }
  const PLACE = {
    tw: (d) => '<header class="rtp rtp-tw"><div class="rtp-band"><span class="ln">' + esc(d.code) + '</span><b>' + esc(d.areaEn || d.area) + '</b><span class="no">No.' + d.no + '</span></div><h1>' + esc(d.name) + '</h1><p class="rtp-path">' + esc(d.path) + '</p><div class="rtp-cells">' + d.stats.map(([n, l]) => '<div><small>' + esc(l) + '</small><b>' + esc(n) + '</b></div>').join('') + '</div>' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '</header>',
    jp: (d) => '<header class="rtp rtp-jp"><div class="rtp-no">Nº ' + d.no + ' — PLACE ARCHIVE</div><h1>' + esc(d.name) + '</h1><div class="rtp-side"><small>' + esc(d.areaEn || d.area).toUpperCase() + '</small>' + (d.last ? '<span class="seal">' + esc(d.last) + '</span>' : '') + '</div><ol>' + d.stats.map(([n, l]) => '<li>' + esc(l) + '<i>' + esc(n) + '</i></li>').join('') + '</ol>' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '</header>',
    us: (d) => '<header class="rtp rtp-us"><div class="rtp-mast"><b>FIELD REPORT ' + d.no + '</b><span>' + esc(d.kicker.toUpperCase()) + '</span></div>' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '<h1>' + esc(d.name) + '</h1><div class="rtp-dl">' + esc((d.areaEn || d.area).toUpperCase()) + (d.countryEn ? ', ' + esc(d.countryEn.toUpperCase()) : '') + '</div><div class="rtp-row">' + d.stats.map(([n, l]) => '<div><b>' + esc(n) + '</b>' + esc(l) + '</div>').join('') + '</div></header>',
    kr: (d) => '<header class="rtp rtp-kr"><div class="rtp-top"><span>PLACE / ' + d.no + '</span><span>' + esc((d.areaEn || d.area).toUpperCase()) + '</span></div><div class="rtp-grid"><div class="rtp-l"><h1>' + esc(d.name) + '</h1><p class="rtp-path">' + esc(d.path) + '</p></div><div class="rtp-r">' + d.stats.map(([n, l]) => '<div><b>' + esc(String(n)) + '</b><span>' + esc(l) + '</span></div>').join('') + '</div></div>' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '<p class="rtp-note"><i></i>' + esc(d.kicker) + (d.last ? ' — last visit ' + esc(d.last) : '') + '</p></header>',
    fr: (d) => '<header class="rtp rtp-fr">' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '<div class="rtp-blk" aria-hidden="true"></div>') + '<div class="rtp-no">CARNET Nº ' + d.no + '</div><h1>' + esc(d.name) + '</h1><p class="rtp-ci"><i>' + esc(d.areaEn || d.area) + '</i></p><p class="rtp-note"><span>Fiche —</span>' + d.stats.map(([n, l]) => esc(n) + ' ' + esc(l)).join(', ') + '.</p></header>',
    it: (d) => '<header class="rtp rtp-it">' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '<div class="rtp-mast">LUOGO Nº ' + d.no + '</div><h1>' + esc(d.name) + '</h1><div class="rtp-zh">' + esc((d.areaEn || d.area).toUpperCase()) + '</div><div class="rtp-n"><b>' + esc(String(d.stats[0][0])) + '</b>' + esc(d.stats[0][1]) + '</div></header>',
    ch: (d) => '<header class="rtp rtp-ch"><div class="rtp-idx"><b>PLACE / ' + d.no + '</b><i></i><span>' + esc(d.code) + '</span></div><h1>' + esc(d.name) + '</h1><div class="rtp-coord">' + esc(d.coord || 'NO COORDINATES') + '</div>' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '<div class="rtp-n">' + [[d.kicker, 'TYPE']].concat(d.stats).map(([n, l]) => '<div><small>' + esc(l) + '</small><b>' + esc(String(n)) + '</b></div>').join('') + '</div></header>',
    uk: (d) => '<header class="rtp rtp-uk"><div class="rtp-frame"><div class="rtp-mast">THE TRAVEL GAZETTE</div><div class="rtp-vol">PLACE No. ' + d.no + ' · ' + esc(d.kicker) + '</div><div class="rtp-rule"></div><h1>' + esc(d.name) + '</h1><div class="rtp-en">' + esc(d.areaEn || d.area) + '</div>' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '<ul>' + d.stats.map(([n, l]) => '<li><span>' + esc(l) + '</span><i>' + esc(n) + '</i></li>').join('') + '</ul></div></header>',
    th: (d) => '<header class="rtp rtp-th"><div class="rtp-blk"><div class="rtp-pill">PLACE ' + d.no + ' · ' + esc((d.areaEn || d.area).toUpperCase()) + '</div><h1>' + esc(d.name) + '</h1><p class="rtp-path">' + esc(d.path) + '</p><div class="rtp-sun" aria-hidden="true"><b>' + esc(String(d.stats[0][0])) + '</b><small>' + esc(d.stats[0][1]) + '</small></div></div>' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '<ul class="rtp-tags">' + [d.kicker].concat(d.stats.slice(1).map(([n, l]) => l + ' ' + n)).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></header>',
    es: (d) => '<header class="rtp rtp-es"><div class="rtp-row"><div class="rtp-arch">' + (d.photo || '<b>' + d.no + '</b>') + '</div><div class="rtp-tx"><div class="rtp-mast">LUGAR Nº ' + d.no + '</div><h1>' + esc(d.name) + '</h1><p class="rtp-ci">' + esc(d.areaEn || d.area) + '</p></div></div><div class="rtp-rule"></div><div class="rtp-n">' + d.stats.map(([n, l]) => '<div><b>' + esc(String(n)) + '</b><span>' + esc(l) + '</span></div>').join('') + '</div></header>',
    au: (d) => '<header class="rtp rtp-au">' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '') + '<div class="rtp-geo"><span>WAYPOINT ' + d.no + '</span><span>' + esc(d.coord || d.code) + '</span></div><h1>' + esc(d.name) + '</h1><p class="rtp-path">' + esc(d.path) + '</p><ul class="rtp-trail">' + [[d.kicker, 'TYPE']].concat(d.stats).map(([n, l]) => '<li><small>' + esc(l) + '</small><b>' + esc(String(n)) + '</b></li>').join('') + '</ul></header>',
    mx: (d) => '<header class="rtp rtp-mx"><div class="rtp-a"><small>LUGAR ' + d.no + '</small><h1>' + esc(d.name) + '</h1></div><div class="rtp-g"><div class="rtp-b"><b>' + esc(String(d.stats[0][0])) + '</b><span>' + esc(d.stats[0][1]) + '</span></div><div class="rtp-c">' + (d.photo ? '<div class="rtp-ph">' + d.photo + '</div>' : '<p>' + esc(d.path) + '</p>') + '</div></div><div class="rtp-d">' + esc(d.kicker) + (d.last ? ' · ' + esc(d.last) : '') + '</div></header>',
  };
  /** 地點頁的資料（全部來自這個地點自己的紀錄） */
  UI.rtPlaceHead = (id, pl, sum) => {
    if (!PLACE[id]) return null;
    const path = TM.placeGeoNames(S.cfg, pl);
    const city = pl.cityId && S.cfg.nodes[pl.cityId]; const meta = TM.META_BY_ID[pl.countryId] || {};
    const cat = UI.cat(pl.category);
    const ph = (pl.photos || [])[0] || sum.visits.map((v) => (v.photos || [])[0]).find(Boolean);
    const g = sum.rating ? (S.cfg.ratings.find((r) => r.id === sum.rating) || {}).label : '';
    const stats = [[sum.visits.length, '次造訪']].concat(sum.lastVisit ? [[sum.lastVisit.slice(2).replace(/-/g, '.'), '最近']] : [], sum.rating ? [[sum.rating, g || '評價']] : []);
    const d = { no: placeNo(pl), name: pl.name, code: pl.countryId || '', kicker: (cat ? cat.label : '地點') + (pl.subcategory ? '・' + pl.subcategory : ''), path: path.join('・'),
      area: (city && (city.label || city.name)) || path[path.length - 1] || '', areaEn: city && city.en ? city.en : '', countryEn: meta.en || '',
      last: sum.lastVisit ? sum.lastVisit.replace(/-/g, '.') : '', coord: TM.hasCoords(pl) ? ll({ lat: +pl.latitude, lng: +pl.longitude }) : '', stats,
      photo: ph && root.TMStore ? '<img loading="lazy" decoding="async" src="' + esc(root.TMStore.photoUrl(ph)) + '" alt="">' : '' };
    return PLACE[id](d);
  };

  /* ═════════ SheetTemplate：表單頁首的英文小標（各主題用自己的方式呈現） ═════════ */
  const SHEET_EN = { tripEdit: (p) => (p && p.id ? 'EDIT TRIP' : 'NEW TRIP'), tripNew: 'NEW TRIP', visit: 'NEW VISIT', visitNew: 'NEW VISIT', visitEdit: 'EDIT VISIT', placeEdit: 'EDIT PLACE', placeNew: 'NEW PLACE', newPlace: 'NEW PLACE',
    filter: 'FILTER', drSheet: 'DATES', profile: 'PROFILE', personEdit: 'COMPANION', peAvatar: 'AVATAR', avCrop: 'CROP', priceEdit: 'PRICE', itemEdit: 'ITEM', purchase: 'PURCHASE' };
  UI.sheetKicker = (name, params) => { if (!UI.rtxNow || !UI.rtxNow()) return ''; const e = SHEET_EN[name]; const v = typeof e === 'function' ? e(params) : e; return v || 'FORM'; };

  const wrap = (T) => (id, c) => { try { return T[id] ? T[id](c) : null; } catch (e) { console.warn('template', id, e); return null; } };
  UI.rtTpl = { route: wrap(ROUTE), days: wrap(DAY), log: wrap(LOG), miniMap };
})(window);
