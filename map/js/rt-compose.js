/* 我的旅行地圖 — 主題專屬的版面組成（Theme-specific composition）
 *
 * 共用的是資料、動作（data-a）、驗證、儲存；不共用的是 DOM 結構與資訊排列。
 * 目前有兩個主題有自己的組成：
 *   韓國 kr｜Seoul Contemporary Magazine
 *   瑞士 ch｜Swiss Modern Alpine Editorial
 * 地點頁：把共用的「造訪」「商品」「備註」三個折疊列區塊換成各主題自己組成的區塊（同一份資料、同一組動作）。
 * 新增旅行：每一步的內頁由主題自己排版；裡面仍呼叫共用的互動元件（目的地搜尋、日曆）＝只共用邏輯與輸入行為。
 */
(function (root) {
  const UI = root.UI, TM = root.TM, S = UI.S, A = UI.actions;
  const esc = UI.esc;
  const db = () => S.repo.db;
  const pad = (n) => String(n).padStart(2, '0');
  const tagLabel = (id) => { const t = S.cfg.tag[id]; return t ? t.label : id; };
  const ymd = (iso, sep) => (iso ? iso.slice(0, 10).split('-').join(sep || '.') : '');
  const wd = (iso) => { const d = new Date(iso + 'T00:00:00'); return isNaN(d) ? '' : ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()]; };
  const compName = (id) => ((S.cfg.companions || []).find((x) => x.id === id) || { label: id }).label;
  const revisitOf = (id) => id && (S.cfg.revisits || []).find((r) => r.id === id);
  const photo = (ph, full) => (ph && root.TMStore ? '<img loading="lazy" decoding="async" src="' + esc(full ? root.TMStore.photoUrl(ph) : root.TMStore.thumbUrl(ph)) + '" alt="" onerror="this.parentNode.classList.add(\'ph-x\');this.remove()">' : '');

  /** 地點頁要用的資料（全部來自共用資料，不另存） */
  function placeData(pl) {
    const sum = UI.summary(pl);
    const visits = sum.visits.slice().sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || ''));
    const items = Object.values(db().items).filter((it) => !it.deleted && (it.placeIds || []).includes(pl.id)).map((it) => {
      const ps = TM.priceStats(db(), it.id); const L = ps.latest;
      const recs = TM.pricesOf(db(), it.id).filter((r) => !r.placeId || r.placeId === pl.id);
      return { it, last: L, count: recs.length };
    });
    const notes = visits.filter((v) => v.personalNote).map((v) => ({ text: v.personalNote, date: v.visitDate, trip: db().trips[v.tripId] }));
    if (pl.memoryLine) notes.unshift({ text: pl.memoryLine, date: null, trip: null, line: true });
    return { sum, visits, items, notes };
  }
  const priceHtml = (L) => (L && L.final != null ? UI.price(L.final, L.r.currency, { fx: L.r.fxAtRecord }) : '<span class="unknown-txt">價格未記錄</span>');

  /* ═════════ 韓國：地點頁下半部 ═════════ */
  function placeKR(pl, D) {
    // VISITS：最新一次是「特稿」（大日期、照片 4:5、心得），其餘是錯位的編輯式紀錄（日期欄｜內容欄，偶數列反向）
    const v0 = D.visits[0];
    const vMeta = (v) => [((t) => t ? t.name : '')(db().trips[v.tripId]), (v.companions || []).length ? 'WITH ' + v.companions.map(compName).join('、') : '', ((r) => r ? r.label : '')(revisitOf(v.revisit))].filter(Boolean);
    const vTags = (v) => (v.feelingTags || []).map(tagLabel).concat((v.negTags || []).map((t) => '× ' + tagLabel(t)));
    const visits = '<section class="kx kx-visits" data-k="visits"><header class="kx-h"><b>VISITS</b><span lang="ko">방문 기록</span><i>造訪 · ' + pad(D.visits.length) + '</i></header>' +
      (v0 ? '<button class="kx-feat" data-a="editVisit" data-x="' + v0.id + '"><span class="kx-date"><b>' + ymd(v0.visitDate).slice(2) + '</b><small>' + wd(v0.visitDate) + ' · LATEST</small></span>' +
        ((v0.photos || [])[0] ? '<span class="kx-ph">' + photo(v0.photos[0], true) + '</span>' : '') +
        '<span class="kx-meta">' + vMeta(v0).map((x) => '<em>' + esc(x) + '</em>').join('') + '</span>' +
        (vTags(v0).length ? '<span class="kx-tags">' + vTags(v0).map((x) => '<i>' + esc(x) + '</i>').join(' / ') + '</span>' : '') +
        (v0.personalNote ? '<q>' + esc(v0.personalNote) + '</q>' : '') + (v0.rating ? '<span class="kx-grade">' + esc(v0.rating) + '</span>' : '') + '</button>' : '<p class="kx-empty">還沒有造訪紀錄。第一次來的時候，記下日期就好。</p>') +
      D.visits.slice(1).map((v, i) => '<button class="kx-row' + (i % 2 ? ' r' : '') + '" data-a="editVisit" data-x="' + v.id + '"><span class="kx-date"><b>' + ymd(v.visitDate).slice(2) + '</b><small>' + wd(v.visitDate) + '</small></span><span class="kx-body">' +
        vMeta(v).map((x) => '<em>' + esc(x) + '</em>').join('') + (vTags(v).length ? '<span class="kx-tags">' + vTags(v).map(esc).join(' / ') + '</span>' : '') + (v.personalNote ? '<span class="kx-note">「' + esc(v.personalNote) + '」</span>' : '') + '</span>' +
        ((v.photos || [])[0] ? '<span class="kx-th">' + photo(v.photos[0]) + '</span>' : '') + '</button>').join('') +
      '<button class="kx-add" data-a="newVisit" data-x="' + pl.id + '">＋ 새 방문 · 新增造訪</button></section>';
    // PURCHASE EDIT：第一件是主角（大字名稱＋大價格＋店家／日期註記），其他是 7／5、5／7 交錯的商品塊
    const it0 = D.items[0];
    const prodMeta = (x) => [x.it.category, x.last ? ymd(x.last.r.date) : '', x.count > 1 ? x.count + ' 筆價格' : ''].filter(Boolean);
    const products = '<section class="kx kx-items" data-k="items"><header class="kx-h"><b>PURCHASE EDIT</b><span lang="ko">구매 기록</span><i>吃過／買過 · ' + pad(D.items.length) + '</i></header>' +
      (it0 ? '<button class="kx-pfeat" data-a="openItem" data-x="' + it0.it.id + '">' + ((it0.it.photos || [])[0] ? '<span class="kx-ph">' + photo(it0.it.photos[0], true) + '</span>' : '<span class="kx-no">01</span>') +
        '<span class="kx-pt"><small>' + prodMeta(it0).map(esc).join(' · ') + '</small><b>' + esc(UI.itemTitle(it0.it)) + '</b><span class="kx-price">' + priceHtml(it0.last) + '</span></span></button>' : '<p class="kx-empty">在這裡吃過、買過的東西會排在這裡。</p>') +
      (D.items.length > 1 ? '<div class="kx-pgrid">' + D.items.slice(1).map((x, i) => '<button class="kx-pblk' + (i % 4 === 0 || i % 4 === 3 ? ' w' : '') + '" data-a="openItem" data-x="' + x.it.id + '"><small>' + pad(i + 2) + ' — ' + esc(prodMeta(x).join(' · ')) + '</small><b>' + esc(UI.itemTitle(x.it)) + '</b><span class="kx-price">' + priceHtml(x.last) + '</span></button>').join('') + '</div>' : '') +
      '<button class="kx-add" data-a="newItem" data-x="' + pl.id + '">＋ 새 기록 · 記錄吃過／買過</button></section>';
    // NOTES：第一句是大型引言（櫻桃色引號），其他是小型編者註
    const n0 = D.notes[0];
    const notes = '<section class="kx kx-notes" data-k="notes"><header class="kx-h"><b>NOTES</b><span lang="ko">메모</span><i>我的備註 · ' + pad(D.notes.length) + '</i></header>' +
      (n0 ? '<blockquote class="kx-quote"><p>' + esc(n0.text) + '</p><cite>' + (n0.line ? 'MEMORY LINE' : ymd(n0.date) + (n0.trip ? ' · ' + esc(n0.trip.name) : '')) + '</cite></blockquote>' : '<p class="kx-empty">一兩句就好——在造訪紀錄裡寫的心得會出現在這裡。</p>') +
      (D.notes.length > 1 ? '<ol class="kx-notelist">' + D.notes.slice(1).map((n) => '<li><span>' + esc(n.text) + '</span><small>' + (n.line ? 'MEMORY LINE' : ymd(n.date)) + '</small></li>').join('') + '</ol>' : '') + '</section>';
    return visits + products + notes;
  }

  /* ═════════ 瑞士：地點頁下半部 ═════════ */
  function placeCH(pl, D) {
    const coord = TM.hasCoords(pl) ? Math.abs(pl.latitude).toFixed(3) + '° ' + (pl.latitude >= 0 ? 'N' : 'S') + ' / ' + Math.abs(pl.longitude).toFixed(3) + '° ' + (pl.longitude >= 0 ? 'E' : 'W') : 'NO COORDINATES';
    // 02 VISITS：時間軸（左：日期軸、右：內容；每一筆是軸上的一個刻度）
    const visits = '<section class="cx cx-visits" data-k="visits"><header class="cx-h"><b>02</b><span>VISITS</span><i>' + pad(D.visits.length) + ' / ' + esc(coord) + '</i></header>' +
      (D.visits.length ? '<ol class="cx-axis">' + D.visits.map((v, i) => { const t = db().trips[v.tripId];
        return '<li><button data-a="editVisit" data-x="' + v.id + '"><span class="cx-t"><b>' + ymd(v.visitDate) + '</b><small>' + wd(v.visitDate) + ' · ' + pad(D.visits.length - i) + '</small></span><span class="cx-b">' +
          (t ? '<small>ROUTE — ' + esc(t.name) + '</small>' : '') +
          ((v.feelingTags || []).length || (v.negTags || []).length ? '<span class="cx-tags">' + (v.feelingTags || []).map((x) => '<i>+ ' + esc(tagLabel(x)) + '</i>').join('') + (v.negTags || []).map((x) => '<i class="n">− ' + esc(tagLabel(x)) + '</i>').join('') + '</span>' : '') +
          ((v.companions || []).length ? '<small>WITH — ' + esc(v.companions.map(compName).join(', ')) + '</small>' : '') +
          (v.personalNote ? '<span class="cx-note">' + esc(v.personalNote) + '</span>' : '') + '</span>' +
          (v.rating ? '<span class="cx-grade">' + esc(v.rating) + '</span>' : '') + ((v.photos || [])[0] ? '<span class="cx-ph">' + photo(v.photos[0]) + '</span>' : '') + '</button></li>'; }).join('') + '</ol>' : '<p class="cx-empty">00 — 還沒有造訪紀錄</p>') +
      '<button class="cx-add" data-a="newVisit" data-x="' + pl.id + '"><b>+</b> 新增造訪</button></section>';
    // 03 PRODUCTS：精準資料表（No.｜名稱／分類｜最近價格｜日期），價格欄右對齊、等寬數字
    const products = '<section class="cx cx-items" data-k="items"><header class="cx-h"><b>03</b><span>PRODUCTS</span><i>' + pad(D.items.length) + ' ITEMS</i></header>' +
      (D.items.length ? '<div class="cx-table"><div class="cx-th"><span>NO.</span><span>ITEM</span><span>LAST PRICE</span></div>' + D.items.map((x, i) =>
        '<button class="cx-tr" data-a="openItem" data-x="' + x.it.id + '"><span class="cx-n">' + pad(i + 1) + '</span><span class="cx-nm"><b>' + esc(UI.itemTitle(x.it)) + '</b><small>' + esc([x.it.category, x.last ? ymd(x.last.r.date) : 'NO RECORD', x.count + ' REC'].filter(Boolean).join(' · ')) + '</small></span><span class="cx-pr">' + priceHtml(x.last) + '</span></button>').join('') + '</div>' : '<p class="cx-empty">00 — 還沒有商品或價格</p>') +
      '<button class="cx-add" data-a="newItem" data-x="' + pl.id + '"><b>+</b> 記錄吃過／買過</button></section>';
    // 04 MEMORY：一段陳述（大字）＋ 日期／座標註記；底下細等高線只是背景
    const n0 = D.notes[0];
    const notes = '<section class="cx cx-notes" data-k="notes"><header class="cx-h"><b>04</b><span>MEMORY</span><i>' + pad(D.notes.length) + ' NOTES</i></header>' +
      (n0 ? '<div class="cx-memo"><p>' + esc(n0.text) + '</p><dl><dt>DATE</dt><dd>' + (n0.date ? ymd(n0.date) : '—') + '</dd><dt>POSITION</dt><dd>' + esc(coord) + '</dd>' + (n0.trip ? '<dt>ROUTE</dt><dd>' + esc(n0.trip.name) + '</dd>' : '') + '</dl></div>' : '<p class="cx-empty">00 — 還沒有備註</p>') +
      (D.notes.length > 1 ? '<ol class="cx-notelist">' + D.notes.slice(1).map((n, i) => '<li><b>' + pad(i + 2) + '</b><span>' + esc(n.text) + '</span><small>' + (n.date ? ymd(n.date) : '—') + '</small></li>').join('') + '</ol>' : '') + '</section>';
    return visits + products + notes;
  }

  const PLACE = { kr: placeKR, ch: placeCH };
  const basePlace = UI.views.place;
  UI.views.place = (p) => {
    const out = basePlace(p);
    const rx = UI.rtxNow && UI.rtxNow(); const pl = db().places[p.id];
    if (!pl || !PLACE[rx] || !out || !out.html) return out;
    // 拿掉共用的三個折疊列（造訪、商品、備註）＋共用的心得引言，換成主題自己組成的區塊
    let h = out.html.replace(/<section class="dsec[^"]*" data-k="(visits|items|notes)">[\s\S]*?<\/section>/g, '').replace(/<blockquote class="pd-why">[\s\S]*?<\/blockquote>/, '');
    const at = h.indexOf('<section class="dsec');
    const comp = '<div class="rt-comp rt-comp-' + rx + '">' + PLACE[rx](pl, placeData(pl)) + '</div>';
    out.html = at > 0 ? h.slice(0, at) + comp + h.slice(at) : h + comp;
    // 瑞士的區塊編號接在共用區塊之後（共用區塊用 CSS counter；這裡算出實際顯示了幾個）
    if (rx === 'ch') { const prev = out.after; out.after = (el) => { if (prev) prev(el); const root = (el && el.querySelector ? el : document);
      const n = [...root.querySelectorAll('.rt-place > .dsec')].filter((x) => x.offsetParent !== null).length;
      root.querySelectorAll('.cx-h > b').forEach((b, i) => { b.textContent = pad(n + i + 1); }); }; }
    return out;
  };

  /* ═════════ 新增旅行：每一步的內頁組成 ═════════ */
  const people = () => (S.cfg.companions || []).filter((c) => !c.hidden && !c.removed);
  const nights = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 864e5) : null);
  const destRows = (d, cls) => (d.destinations || []).map((x, i, all) => { const id = TM.resolveNode(S.cfg, x); const n = S.cfg.nodes[id] || {};
    return '<li class="' + cls + '"><span class="n">' + pad(i + 1) + '</span><span class="nm"><b>' + esc(TM.destName(S.cfg, x)) + '</b><small>' + esc((n.en || '').toUpperCase() || (UI.destPath ? UI.destPath(id).split(' › ').slice(0, -1).join(' · ') : '')) + '</small></span>' +
      (typeof n.lat === 'number' ? '<span class="co">' + Math.abs(n.lat).toFixed(2) + '°' + (n.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(n.lng).toFixed(2) + '°' + (n.lng >= 0 ? 'E' : 'W') + '</span>' : '<span class="co">—</span>') +
      '<span class="tools"><button data-a="dMove" data-x="' + i + '" data-y="-1" data-l="tripDraft" aria-label="往前"' + (i ? '' : ' disabled') + '>↑</button><button data-a="dMove" data-x="' + i + '" data-y="1" data-l="tripDraft" aria-label="往後"' + (i < all.length - 1 ? '' : ' disabled') + '>↓</button><button data-a="dDel" data-x="' + i + '" data-l="tripDraft" aria-label="刪除">✕</button></span></li>'; }).join('');
  const dParts = (iso) => (iso ? { y: iso.slice(0, 4), m: iso.slice(5, 7), d: iso.slice(8, 10), w: wd(iso) } : null);

  const WIZ = {
    // 韓國：像一本正在編輯的旅行刊物（封面 → 日期 → 目的地 → 撰稿人 → 封面確認）
    kr: (c) => {
      const { sp, d, k, pos } = c; const no = pad(pos + 1);
      const head = (en, ko, zh) => '<header class="kw-h"><div class="kw-top"><span>SEOUL / TRAVEL ARCHIVE — DRAFT</span><span>p.' + no + '</span></div><h2><b>' + en + '</b><span lang="ko">' + ko + '</span></h2><p>' + zh + '</p></header>';
      if (k === 3) { if (!d.name && !sp.nameTouched) d.name = UI.tripSuggestName(d);
        return head('Opening', '여행의 시작', '先為這期旅行取一個標題，寫一段編者的話。') +
          '<div class="kw-open"><div class="kw-l"><label class="kw-lab" for="kwName">TRIP NAME · 旅行名稱</label><input id="kwName" class="kw-title" data-i="tripName" value="' + esc(d.name) + '" placeholder="Seoul Spring Trip"></div>' +
          '<aside class="kw-side"><small>ISSUE</small><b>' + new Date().getFullYear() + '</b><small>DESTINATIONS</small><b>' + pad((d.destinations || []).length) + '</b></aside></div>' +
          '<div class="kw-quote"><label class="kw-lab">EDITOR\'S NOTE · 期待／備註（選填）</label><textarea class="kw-note" data-f="notes" rows="4" placeholder="想吃的、想去的、想買的，或只是一句心情">' + esc(d.notes || '') + '</textarea></div>'; }
      if (k === 1) { const a = dParts(d.startDate), b = dParts(d.endDate); const n = nights(d.startDate, d.endDate);
        return head('Dates', '여행 날짜', '先點出發日，再點回程日。只知道出發日也可以。') +
          '<div class="kw-dates"><button type="button" class="kw-d" data-a="drOpen" data-x="start" data-y="sheet"><small>FROM · 출발</small><b>' + (a ? a.m + '.' + a.d : '— —') + '</b><span>' + (a ? a.y + ' · ' + a.w : '點這裡選出發日') + '</span></button><i>—</i><button type="button" class="kw-d" data-a="drOpen" data-x="end" data-y="sheet"><small>TO · 도착</small><b>' + (b ? b.m + '.' + b.d : '— —') + '</b><span>' + (b ? b.y + ' · ' + b.w : '點這裡選回程日') + '</span></button>' +
          '<div class="kw-n"><b>' + (n != null ? n + 1 : '–') + '</b><small>DAYS</small><b>' + (n != null ? n : '–') + '</b><small>NIGHTS</small></div></div>'; }
      if (k === 0) { if (!sp.dest) sp.dest = UI.newDestState('trip');
        return head('Places', '목적지', '一座城市一頁。可以多個、可以跨國，順序就是路線。') +
          ((d.destinations || []).length ? '<ol class="kw-dest">' + destRows(d, 'kw-dr') + '</ol>' : '<p class="kw-empty">還沒有目的地——從下面搜尋第一座城市。</p>') +
          '<div class="kw-pick"><span class="kw-lab">ADD A CITY · 新增目的地</span><div class="dpanel wiz-dest">' + UI.destPickerHtml(sp.dest) + '</div></div>'; }
      if (k === 2) { const sel = d.participants || [];
        return head('Contributors', '함께 가는 사람', '這期的撰稿人：我和同行者。點名字加入或移除。') +
          '<ol class="kw-crew">' + '<li><button type="button" class="' + (d.meAbsent ? '' : 'on') + '" data-a="tripMe"><span class="kw-av">' + (UI.userAvatar ? UI.userAvatar(56) : '') + '</span><span class="kw-who"><small>01 — EDITOR</small><b>' + esc(UI.myName()) + '</b><em>' + (d.meAbsent ? '本次未參與' : '參與') + '</em></span></button></li>' +
          people().map((p, i) => '<li><button type="button" class="' + (sel.includes(p.id) ? 'on' : '') + '" data-a="tripPerson" data-x="' + esc(p.id) + '"><span class="kw-av">' + UI.personAvatar(p, 56) + '</span><span class="kw-who"><small>' + pad(i + 2) + ' — ' + esc(UI.personRel(p) || 'WITH') + '</small><b>' + esc(p.label) + '</b><em>' + (sel.includes(p.id) ? '同行' : '—') + '</em></span></button></li>').join('') +
          '<li><button type="button" class="kw-new" data-a="tripPersonNew"><span class="kw-av">＋</span><span class="kw-who"><small>NEW</small><b>新增同行者</b></span></button></li></ol>' +
          '<p class="kw-count">' + ((sel.length + (d.meAbsent ? 0 : 1)) ? pad(sel.length + (d.meAbsent ? 0 : 1)) + ' CONTRIBUTORS' : '還沒有選人') + '</p>'; }
      // 確認：封面
      const names = (d.destinations || []).map((x) => TM.destName(S.cfg, x)); const a = dParts(d.startDate), b = dParts(d.endDate);
      const crew = (d.meAbsent ? [] : [UI.myName()]).concat((d.participants || []).map(compName));
      return head('Cover', '표지', '這就是這期旅行的封面。點任何一塊可以回去修改。') +
        '<div class="kw-cover"><div class="kw-ctop"><span>ISSUE ' + new Date().getFullYear() + '</span><span>' + (a ? a.y + '.' + a.m : '') + '</span></div>' +
        '<button type="button" class="kw-cn" data-a="wizGo" data-x="3"><b>' + esc(d.name || UI.tripSuggestName(d) || '未命名的旅行') + '</b></button>' +
        '<button type="button" class="kw-cd" data-a="wizGo" data-x="0"><small>PLACES</small>' + (names.length ? names.map((n, i) => '<span>' + pad(i + 1) + ' ' + esc(n) + '</span>').join('') : '<i>尚未設定</i>') + '</button>' +
        '<button type="button" class="kw-cdt" data-a="wizGo" data-x="1"><small>DATES</small><b>' + (a ? a.m + '.' + a.d : '—') + (b && d.endDate !== d.startDate ? ' — ' + b.m + '.' + b.d : '') + '</b></button>' +
        '<button type="button" class="kw-cc" data-a="wizGo" data-x="2"><small>WITH</small><span>' + (crew.length ? crew.map(esc).join(' · ') : '（沒有人）') + '</span></button>' +
        (d.notes ? '<button type="button" class="kw-cq" data-a="wizGo" data-x="3"><q>' + esc(d.notes) + '</q></button>' : '') + '</div>';
    },
    // 瑞士：建立一份旅行檔案（01 / DESTINATION … 05 / REVIEW），編號、座標、日期資料都對齊同一個網格
    ch: (c) => {
      const { sp, d, k, pos } = c; const no = pad(pos + 1);
      const LBL = ['DESTINATION', 'DATE', 'COMPANIONS', 'FILE NAME', 'REVIEW'];
      const head = (zh, note) => '<header class="cw-h"><div class="cw-idx"><b>' + no + '</b><span>/ ' + LBL[k] + '</span><i></i><span>' + no + ' / 05</span></div><h2>' + zh + '</h2><p>' + note + '</p></header>';
      if (k === 0) { if (!sp.dest) sp.dest = UI.newDestState('trip');
        return head('目的地與路線', '依路線順序加入城市；第一站在最上面。') +
          '<div class="cw-table"><div class="cw-th"><span>NO.</span><span>DESTINATION</span><span>COORD.</span><span></span></div>' + ((d.destinations || []).length ? '<ol class="cw-dest">' + destRows(d, 'cw-dr') + '</ol>' : '<p class="cw-empty">00 — 尚未加入目的地</p>') + '</div>' +
          '<div class="cw-pick"><span class="cw-lab">ADD / 新增目的地</span><div class="dpanel wiz-dest">' + UI.destPickerHtml(sp.dest) + '</div></div>'; }
      if (k === 1) { const n = nights(d.startDate, d.endDate);
        return head('日期', '點出發日，再點回程日。只知道出發日也可以先存。') +
          '<div class="cw-dates"><button type="button" data-a="drOpen" data-x="start" data-y="sheet"><small>02.1 START</small><b>' + (d.startDate ? ymd(d.startDate) : 'SELECT') + '</b><em>' + (d.startDate ? wd(d.startDate) : '—') + '</em></button><button type="button" data-a="drOpen" data-x="end" data-y="sheet"><small>02.2 END</small><b>' + (d.endDate ? ymd(d.endDate) : 'SELECT') + '</b><em>' + (d.endDate ? wd(d.endDate) : '—') + '</em></button>' +
          '<div><small>02.3 DAYS</small><b>' + (n != null ? pad(n + 1) : '—') + '</b></div><div><small>02.4 NIGHTS</small><b>' + (n != null ? pad(n) : '—') + '</b></div></div>'; }
      if (k === 2) { const sel = d.participants || [];
        return head('同行者', '勾選這份檔案的參與者。') +
          '<div class="cw-table"><div class="cw-th"><span>NO.</span><span>NAME</span><span>RELATION</span><span>IN</span></div><ol class="cw-crew">' +
          '<li><button type="button" class="' + (d.meAbsent ? '' : 'on') + '" data-a="tripMe"><span class="n">01</span><span class="nm">' + esc(UI.myName()) + '</span><span class="rl">SELF</span><span class="ck">' + (d.meAbsent ? '□' : '■') + '</span></button></li>' +
          people().map((p, i) => '<li><button type="button" class="' + (sel.includes(p.id) ? 'on' : '') + '" data-a="tripPerson" data-x="' + esc(p.id) + '"><span class="n">' + pad(i + 2) + '</span><span class="nm">' + esc(p.label) + '</span><span class="rl">' + esc(UI.personRel(p) || '—') + '</span><span class="ck">' + (sel.includes(p.id) ? '■' : '□') + '</span></button></li>').join('') +
          '</ol></div><button type="button" class="cw-add" data-a="tripPersonNew"><b>+</b> 新增同行者</button>'; }
      if (k === 3) { if (!d.name && !sp.nameTouched) d.name = UI.tripSuggestName(d);
        const code = 'TRIP-' + ((d.startDate || '').slice(0, 7).replace('-', '') || '0000') + '-' + pad((d.destinations || []).length);
        return head('檔案名稱', '旅行名稱與備註。檔案代碼自動產生。') +
          '<div class="cw-form"><div class="cw-f"><span class="cw-lab">04.1 NAME</span><input class="cw-in" data-i="tripName" value="' + esc(d.name) + '" placeholder="例：2027 Zürich–Bern–Genève"></div>' +
          '<div class="cw-f"><span class="cw-lab">04.2 CODE</span><span class="cw-code">' + esc(code) + '</span></div>' +
          '<div class="cw-f"><span class="cw-lab">04.3 NOTE</span><textarea class="cw-in" data-f="notes" rows="4" placeholder="想去的、想吃的、想買的">' + esc(d.notes || '') + '</textarea></div></div>'; }
      const names = (d.destinations || []).map((x) => TM.destName(S.cfg, x));
      const crew = (d.meAbsent ? [] : [UI.myName()]).concat((d.participants || []).map(compName));
      const n = nights(d.startDate, d.endDate);
      const row = (i, l, v, step) => '<button type="button" class="cw-rv" data-a="wizGo" data-x="' + step + '"><span class="n">' + pad(i) + '</span><span class="l">' + l + '</span><span class="v">' + v + '</span><span class="e">EDIT</span></button>';
      return head('檔案確認', '確認無誤後建立。點任一列回去修改。') +
        '<div class="cw-review">' + row(1, 'ROUTE', names.length ? names.map(esc).join('<i>↓</i>') : '<em>尚未設定</em>', 0) +
        row(2, 'DATE', d.startDate ? ymd(d.startDate) + (d.endDate && d.endDate !== d.startDate ? ' — ' + ymd(d.endDate) + ' · ' + pad(n + 1) + ' DAYS' : '') : '<em>尚未設定</em>', 1) +
        row(3, 'WITH', crew.length ? crew.map(esc).join(', ') : '<em>（沒有人）</em>', 2) + row(4, 'NAME', esc(d.name || UI.tripSuggestName(d) || '未命名'), 3) + (d.notes ? row(5, 'NOTE', esc(d.notes), 3) : '') + '</div>';
    },
  };
  UI.rtWizard = WIZ;

  /* ═════════ 韓國首頁：照片牆（7／5 錯位跨頁） ═════════
   * 12 欄網格；每一列是 7＋5 或 5＋7，小的那張往下錯開；第 5 張是滿版。
   * 張數不成對時，最後一張靠右放（7 欄）＋旁邊放圖說，不留一個空洞。
   * 照片方向不固定：每個框的比例是版面決定的（4:5、1:1、3:4、3:2、16:9），照片以 cover 填滿裁切。
   * 載入失敗：留下框、斜紋底與圖說，不出現破圖示。 */
  const SLOT = ['w7 a45', 'w5 a11 dn', 'w5 a34 dn', 'w7 a32', 'full a169', 'w7 a32', 'w5 a45 dn'];
  UI.rtHomePhotos = {
    kr: (list) => {
      const n = list.length;
      const lastVisit = (p) => { const v = UI.summary(p).visits.map((x) => x.visitDate).filter(Boolean).sort().pop(); return v ? ymd(v).slice(2) : ''; };
      const fig = (x, k, cls) => '<figure class="kp ' + cls + '"><button data-a="openPlace" data-x="' + esc(x.p.id) + '" aria-label="' + esc(x.p.name) + '"><span class="kp-f"><img loading="lazy" decoding="async" src="' + esc(root.TMStore.thumbUrl(x.ph)) + '" alt="" onload="this.parentNode.dataset.o=this.naturalWidth>=this.naturalHeight?\'l\':\'p\'" onerror="this.parentNode.classList.add(\'ph-x\');this.remove()"></span></button>' +
        '<figcaption><b>' + pad(k + 1) + '</b><span>' + esc(x.p.name) + '</span>' + (lastVisit(x.p) ? '<i>' + lastVisit(x.p) + '</i>' : '') + '</figcaption></figure>';
      let body;
      if (n === 1) body = fig(list[0], 0, 'w7 a45') + '<div class="kp-side"><small>FIG. 01</small><p>' + esc(list[0].p.name) + '</p><span>多留下幾張照片，這裡會排成跨頁。</span></div>';
      else body = list.map((x, k) => { let c = SLOT[k];
        const lone = (n === 3 && k === 2) || (n === 6 && k === 5); // 不成對的最後一張（列的結構：[1,2] [3,4] [5 滿版] [6,7]）
        if (lone) c = 'w7 a32 lone'; return fig(x, k, c); }).join('') + (n === 3 || n === 6 ? '<div class="kp-side lone-cap"><small>' + pad(n) + ' / ' + pad(n) + '</small><span>最近留下的足跡</span></div>' : '');
      return '<section class="kp-wall n' + n + '"><header class="kp-h"><b>PHOTO ESSAY</b><span lang="ko">사진 기록</span><i>最近的足跡 · ' + pad(n) + '</i></header><div class="kp-grid">' + body + '</div><button class="kp-more" data-a="favsTab" data-x="visited">全部足跡 →</button></section>';
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
