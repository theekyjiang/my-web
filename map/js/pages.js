/* 我的旅行地圖 — 專屬版型頁面：旅行帳本（花費）、這趟旅程的人（同行者）、收藏詳情、地區管理、搜尋首頁、完整預設
 * 每一頁都只讀 canonical data（places / visits / trips / items / prices / geo / pois），換版型不改資料。
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const TMS = root.TMStore, D = root.TM_DEFAULTS;
  const R = () => S.repo, db = () => S.repo.db;
  const P = () => UI.top().params, SP = () => (S.sheet ? S.sheet.params : null);
  const ds = () => UI.ds;
  const rerender = () => { const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  const nm = (n) => (n ? n.label || n.name : '');

  /* ═════════════ 旅行帳本（花費） ═════════════ */
  const SPEND = [['food', '餐飲', 'food'], ['shop', '購物', 'shop'], ['move', '交通', 'move'], ['stay', '住宿', 'stay'], ['sight', '景點', 'sight'], ['family', '親子', 'family'], ['other', '其他', 'other']];
  const spendCat = (r) => {
    const it = db().items[r.itemId]; const pl = db().places[r.placeId];
    if (it && ['food', 'drink', 'dessert'].includes(it.kind)) return 'food';
    if (pl) { if (pl.category === 'food') return 'food'; if (pl.category === 'shop') return 'shop'; if (pl.category === 'move') return 'move'; if (pl.category === 'stay') return 'stay'; if (['sight', 'exp'].includes(pl.category)) return 'sight'; }
    if (it && it.kind === 'product') return 'shop';
    return 'other';
  };
  UI.views.ledger = (p) => {
    const tid = p.tripId || null;
    const trips = Object.values(db().trips).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    const tr = tid && db().trips[tid];
    const recs = Object.values(db().prices || {}).filter((r) => !tid || (tr ? TM.purchaseInTrip(r, tr) : r.tripId === tid)).sort((a, b) => TM.purchaseDate(b).localeCompare(TM.purchaseDate(a)));
    const fx = S.cfg.fx || {};
    const byCur = {}; let twd = 0, twdKnown = true; const byCat = {};
    for (const r of recs) {
      const c = TM.computePrice(r); if (c.final == null) continue; const q = r.quantity || 1; const v = c.final * q;
      byCur[r.currency] = (byCur[r.currency] || 0) + v;
      const t = TM.recordInDefault(v, r, S.cfg); // 換算成預設幣別：用這筆紀錄當時的匯率（只顯示，不寫回） if (t == null) twdKnown = false; else twd += t;
      const k = spendCat(r); byCat[k] = byCat[k] || { twd: 0, n: 0, cur: {} }; byCat[k].n++; byCat[k].cur[r.currency] = (byCat[k].cur[r.currency] || 0) + v; if (t != null) byCat[k].twd += t;
    }
    const maxCat = Math.max(1, ...Object.values(byCat).map((x) => x.twd));
    const open = S.ledgerOpen = S.ledgerOpen || {};
    const t = tid && db().trips[tid];
    const rec = (r) => {
      const c = TM.computePrice(r), it = db().items[r.itemId], pl = db().places[r.placeId], k = spendCat(r);
      const o = open[r.id];
      return '<li class="lg-r' + (o ? ' open' : '') + '"><button class="lg-h" data-a="ledgerOpen" data-x="' + r.id + '"><span class="lg-d">' + esc((r.date || '').slice(5).replace('-', '/')) + '</span><span class="lg-t"><b>' + esc(it ? UI.itemTitle(it) : '未命名') + '</b><small>' + esc([SPEND.find((x) => x[0] === k)[1], pl ? pl.name : ''].filter(Boolean).join('・')) + '</small></span><span class="lg-v">' + UI.price(c.final != null ? c.final * (r.quantity || 1) : null, r.currency, { fx: r.fxAtRecord }) + '</span></button>' +
        (o ? '<div class="lg-b">' + [['商品', esc(it ? UI.itemTitle(it) : '—')], ['原價', c.original != null ? UI.money(c.original, r.currency) : '未知'], ['折扣', c.steps.length ? c.steps.map((s) => esc(s.label) + (s.cut != null ? ' −' + UI.money(s.cut, r.currency) : '')).join('、') : '無'], ['實付', UI.money(c.final, r.currency) + (r.quantity > 1 ? ' × ' + r.quantity : '')], ['貨幣', esc(r.currency)], ['換算台幣', f && c.final != null ? UI.money(c.final * (r.quantity || 1) * f.rate, f.to) + '<small>（' + esc(f.date || '') + ' 匯率）</small>' : r.currency === 'TWD' ? '—' : '尚未設定匯率'], ['購買地點', pl ? '<button class="linkbtn" data-a="openPlace" data-x="' + pl.id + '">' + esc(pl.name) + '</button>' : '未知'], ['備註', esc(r.priceNote || '—')]].map(([k2, v]) => '<div><span>' + k2 + '</span><b>' + v + '</b></div>').join('') +
          ((r.photos || []).length ? '<div class="lg-ph">' + r.photos.slice(0, 4).map((ph) => '<img loading="lazy" src="' + esc(TMS.thumbUrl(ph)) + '" alt="">').join('') + '</div>' : '') +
          '<div class="btnrow"><button class="btn sm" data-a="editPrice" data-x="' + r.id + '">編輯</button>' + (it ? '<button class="btn sm" data-a="openItem" data-x="' + it.id + '">商品頁</button>' : '') + '</div></div>' : '') + '</li>';
    };
    return { live: true, html: ds().pageHeader({ eyebrow: 'TRAVEL LEDGER', title: '旅行帳本', sub: t ? t.name : '所有旅行的花費', back: true }) +
      '<div class="chips scroll">' + '<button class="chip sm' + (!tid ? ' on' : '') + '" data-a="ledgerTrip" data-x="">全部</button>' + trips.map((x) => '<button class="chip sm' + (tid === x.id ? ' on' : '') + '" data-a="ledgerTrip" data-x="' + x.id + '">' + esc(x.name) + '</button>').join('') + '</div>' +
      '<section class="lg-sum"><small>' + (t ? '本次旅行總花費' : '總花費') + '</small>' + (Object.keys(byCur).length ? Object.entries(byCur).map(([c, v]) => '<div class="lg-cur"><span>' + esc(c) + '</span><b>' + UI.money(v, c) + '</b></div>').join('') : '<p class="muted">還沒有花費紀錄</p>') +
        (Object.keys(byCur).length ? '<div class="lg-cur twd"><span>≈ ' + esc(TM.defaultCurrency(S.cfg)) + '</span><b>' + UI.money(twd, TM.defaultCurrency(S.cfg)) + '</b></div>' + (!twdKnown ? '<p class="ds-note">部分幣別暫時無法取得匯率，沒有算進合計（原始金額仍列在上面）。<button class="inline" data-a="fxSheet">手動填匯率</button></p>' : '') : '') + '</section>' +
      ds().section('花費分類', { en: 'CATEGORIES' }) + '<ul class="lg-cats">' + SPEND.map(([k, l, ic]) => { const x = byCat[k]; return '<li class="' + (x ? '' : 'zero') + '"><span class="ic">' + (ic === 'family' ? UI.icon('family') : UI.catIcon(ic)) + '</span><b>' + l + '</b><span class="bar"><i style="width:' + (x ? Math.max(4, Math.round((x.twd / maxCat) * 100)) : 0) + '%"></i></span><span class="v">' + (x ? (x.twd ? UI.money(x.twd, TM.defaultCurrency(S.cfg)) : Object.entries(x.cur).map(([c, v]) => UI.money(v, c)).join(' ')) : '—') + '</span></li>'; }).join('') + '</ul>' +
      ds().section('消費紀錄', { en: 'RECORDS', count: recs.length }) + (recs.length ? '<ul class="lg-list">' + recs.map(rec).join('') + '</ul>' : ds().empty('還沒有消費紀錄', '在地點頁「記錄花費」，或從商品新增價格。', '<button class="ds-cta" data-a="addItemFlow" data-x="product">＋ 新增商品與價格</button>')) };
  };
  A.ledgerTrip = (x) => { P().tripId = x || null; UI.render(); };
  A.ledgerOpen = (id) => { S.ledgerOpen = S.ledgerOpen || {}; S.ledgerOpen[id] = !S.ledgerOpen[id]; rerender(); };

  /* ═════════════ 這趟旅程的人（同行者） ═════════════ */
  UI.views.people = () => {
    const all = (S.cfg.companions || []).filter((c) => !c.removed);
    const stat = (id) => {
      const trips = Object.values(db().trips).filter((t) => (t.participants || []).includes(id));
      const vs = Object.values(db().visits).filter((v) => (v.companions || []).includes(id) && db().places[v.placeId] && !db().places[v.placeId].deleted);
      const places = [...new Set(vs.map((v) => v.placeId))].map((x) => db().places[x]);
      const cities = [...new Set(places.map((p) => (UI.node(p.cityId || p.regionId) || {}).label || (UI.node(p.cityId || p.regionId) || {}).name).filter(Boolean))];
      return { trips, places, cities };
    };
    const card = (c) => {
      const s = stat(c.id);
      return '<article class="pp' + (c.hidden ? ' off' : '') + '"><div class="pp-h"><span class="pp-av">' + (c.photo ? '<img loading="lazy" src="' + esc(TMS.thumbUrl(c.photo)) + '" alt="">' : esc((c.label || '?').slice(0, 1))) + '</span><div><b>' + esc(c.label) + '</b><small>' + esc([c.relation || c.role, c.hidden ? '已停用' : ''].filter(Boolean).join('・') || '同行者') + '</small></div><button class="ds-pill" data-a="personEdit" data-x="' + c.id + '">編輯</button></div>' +
        '<dl class="pp-kv"><dt>旅程</dt><dd>' + (s.trips.length ? s.trips.length + ' 趟・' + s.trips.slice(0, 3).map((t) => '<button class="inline" data-a="openTrip" data-x="' + t.id + '">' + esc(t.name) + '</button>').join('、') : '還沒有一起的旅行') + '</dd>' +
        '<dt>一起去過</dt><dd>' + (s.cities.length ? esc(s.cities.slice(0, 6).join('・')) + '（' + s.places.length + ' 個地點）' : '—') + '</dd>' +
        (c.likes ? '<dt>喜好</dt><dd>' + esc(c.likes) + '</dd>' : '') + (c.notes ? '<dt>備註</dt><dd>' + esc(c.notes) + '</dd>' : '') + '</dl></article>';
    };
    const on = all.filter((c) => !c.hidden), off = all.filter((c) => c.hidden);
    return { live: true, html: ds().pageHeader({ eyebrow: 'FELLOW TRAVELERS', title: '這趟旅程的人', sub: on.length + ' 位同行者', back: true, right: '<button class="ds-pill" data-a="personEdit" data-x="">＋ 新增</button>' }) +
      (on.length ? on.map(card).join('') : ds().empty('還沒有同行者', '一起旅行的人，會出現在每一趟旅程裡。', '<button class="ds-cta" data-a="personEdit" data-x="">＋ 新增同行者</button>')) +
      (off.length ? ds().section('已停用', { count: off.length }) + off.map(card).join('') : '') };
  };
  A.personEdit = (id) => { const c = id ? (S.cfg.companions || []).find((x) => x.id === id) : null; UI.openSheet('personEdit', { id: id || null, draft: Object.assign({ label: '', relation: '', likes: '', notes: '', hidden: false }, c || {}) }); };
  UI.sheets.personEdit = (sp) => ({ title: sp.id ? '編輯同行者' : '新增同行者',
    body: '<div class="field"><label>名字</label><input class="inp" data-i="pe" data-k="label" value="' + esc(sp.draft.label) + '" placeholder="例：媽媽、小美"></div>' +
      '<div class="field"><label>角色／關係</label><input class="inp" data-i="pe" data-k="relation" value="' + esc(sp.draft.relation || '') + '" placeholder="例：家人、朋友、同事"></div>' +
      '<div class="field"><label>喜好</label><input class="inp" data-i="pe" data-k="likes" value="' + esc(sp.draft.likes || '') + '" placeholder="例：喜歡咖啡、怕辣、愛逛藥妝"></div>' +
      '<div class="field"><label>備註</label><textarea class="inp" data-i="pe" data-k="notes" rows="3">' + esc(sp.draft.notes || '') + '</textarea></div>' +
      (sp.id ? '<button class="btn sm' + (sp.draft.hidden ? ' pri' : '') + '" data-a="personToggle">' + (sp.draft.hidden ? '重新啟用' : '停用（歷史紀錄保留）') + '</button>' : ''),
    foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="personSave">儲存</button>' });
  A.i_pe = (v, el) => { SP().draft[el.dataset.k] = v; };
  A.personToggle = () => { const d = SP().draft; d.hidden = !d.hidden; UI.renderSheet(); };
  A.personSave = async () => {
    const sp = SP(); const d = sp.draft; if (!d.label || !d.label.trim()) return UI.toast('請輸入名字');
    const ok = await UI.async(() => (sp.id ? R().upsertConfigItem('companions', Object.assign({}, d, { id: sp.id, label: d.label.trim() })) : R().addPerson(d)), '✓ 已儲存');
    if (ok !== undefined) { S.cfg = R().config(); UI.closeSheet(); rerender(); }
  };

  /* ═════════════ 收藏詳情 ═════════════ */
  const FSTATE = [['wish', '想去'], ['went', '已去'], ['again', '再訪'], ['recommend', '推薦'], ['bought', '已購買']];
  UI.views.fav = ({ id }) => {
    const p = db().places[id]; if (!p) return { html: UI.header('找不到') };
    const sum = UI.summary(p); const c = UI.cat(p.category);
    const ph = UI.photoOfPlace(p);
    const st = p.favState || {};
    const auto = { went: sum.visits.length > 0, wish: !!p.wishlist, again: !!p.revisitWish };
    const tags = Object.keys(sum.tagState || {}).filter((t) => sum.tagState[t] === 1).map((t) => (S.cfg.tag[t] || {}).label || t);
    return { live: true, html: '<div class="tbar"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><span></span><button class="ds-pill" data-a="openPlace" data-x="' + id + '">完整資料 →</button></div>' +
      '<article class="fv">' + (ph ? '<figure class="fv-ph"><img loading="lazy" decoding="async" src="' + esc(TMS.photoUrl(ph)) + '" alt=""></figure>' : '') +
      '<small class="fv-k">MY COLLECTION</small><h1>' + esc(p.name) + '</h1><p class="fv-m">' + esc([c ? c.label + (p.subcategory ? '・' + p.subcategory : '') : '', UI.areaText(p)].filter(Boolean).join('　')) + '</p>' +
      '<div class="fv-st">' + FSTATE.map(([k, l]) => { const on = st[k] != null ? st[k] : !!auto[k]; return '<button class="' + (on ? 'on' : '') + '" data-a="favState" data-x="' + k + '">' + l + '</button>'; }).join('') + '</div>' +
      '<dl class="poi-kv"><dt>為什麼收藏</dt><dd><textarea class="inp lite" data-i="favF" data-k="favReason" rows="2" placeholder="例：朋友推薦的甜點、想帶媽媽來">' + esc(p.favReason || '') + '</textarea></dd>' +
      '<dt>想去時間</dt><dd><input class="inp lite" data-i="favF" data-k="wantWhen" value="' + esc(p.wantWhen || '') + '" placeholder="例：2027 春天、下次去京都"></dd>' +
      '<dt>標籤</dt><dd>' + (tags.length ? tags.map((t) => '<span class="chip sm static">' + esc(t) + '</span>').join(' ') : '<span class="muted">—</span>') + '</dd>' +
      '<dt>備註</dt><dd><textarea class="inp lite" data-i="favF" data-k="memoryLine" rows="2" placeholder="一句話就好">' + esc(p.memoryLine || '') + '</textarea></dd></dl>' +
      '<div class="poi-acts"><button class="btn" data-a="newVisit" data-x="' + id + '">＋ 足跡／照片</button><button class="btn" data-a="newItem" data-x="' + id + '" data-y="product">＋ 記錄花費</button></div></article>' };
  };
  A.openFav = (id) => UI.go('fav', { id });
  A.favState = async (k) => { const p = db().places[P().id]; const sum = UI.summary(p); const auto = { went: sum.visits.length > 0, wish: !!p.wishlist, again: !!p.revisitWish }; const st = Object.assign({}, p.favState || {}); st[k] = !(st[k] != null ? st[k] : auto[k]);
    const patch = { favState: st }; if (k === 'wish') patch.wishlist = st.wish; if (k === 'again') patch.revisitWish = st.again;
    await UI.async(() => R().save('place', Object.assign({}, p, patch))); rerender(); };
  const favT = {};
  A.i_favF = (v, el) => { const id = P().id, k = el.dataset.k; clearTimeout(favT[k]); favT[k] = setTimeout(() => { const p = db().places[id]; R().save('place', Object.assign({}, p, { [k]: v })); }, 500); };

  /* ═════════════ 地區管理：國家 → 地區 → 行政區 → 商圈 → 景點，逐層 ═════════════ */
  const LVL = { country: '國家', region: '地區', city: '城市', admin: '行政區', tourism: '商圈', poi: '景點' };
  const CONFL = { high: '高（已查證）', medium: '中（待查證）', low: '精度有限' };
  UI.views.regions = (p) => {
    const id = p.id || null; const cfg = S.cfg;
    const node = id && cfg.nodes[id];
    const q = (p.q || '').trim();
    let kids;
    if (!id) kids = cfg.countries.filter((c) => !c.hidden).map((c) => cfg.nodes[c.id]).filter(Boolean);
    else kids = (cfg.children[id] || []).map((x) => cfg.nodes[x]).filter((n) => n && (p.showOff || !n.hidden)).sort((a, b) => (TM.LEVEL_RANK[a.level] - TM.LEVEL_RANK[b.level]) || nm(a).localeCompare(nm(b), 'zh-Hant'));
    const pois = id ? (cfg.poiKids[id] || []).map((x) => cfg.pois[x]) : [];
    if (q) { const r = TM.autocomplete(cfg, q, { scope: id || undefined, onlyScope: !!id, limit: 40 }); kids = r.items.filter((it) => it.node.level !== 'poi').map((it) => cfg.nodes[it.id]).filter(Boolean); }
    const row = (n) => { const cnt = (cfg.children[n.id] || []).length + ((cfg.poiKids[n.id] || []).length); return '<li class="rg-r' + (n.hidden ? ' off' : '') + '"><button class="rg-main" data-a="regionsGo" data-x="' + n.id + '"><span class="rg-lv">' + esc(LVL[n.level] || n.level) + '</span><span class="rg-tx"><b>' + esc(n.flag ? n.flag + ' ' : '') + esc(nm(n)) + '</b><small>' + esc([typeof n.lat === 'number' ? n.lat.toFixed(3) + ', ' + n.lng.toFixed(3) : '無座標', n.locationPrecision === 'representative' ? '代表點' : n.locationPrecision === 'area' ? '區域代表' : n.locationPrecision === 'approximate' ? '概略' : '', n.custom ? '我建立的' : n.source || '', n.confidence ? '可信度 ' + (CONFL[n.confidence] || n.confidence) : ''].filter(Boolean).join('・')) + '</small></span>' + (cnt ? '<span class="rg-n">' + cnt + ' ›</span>' : '<span class="rg-n">›</span>') + '</button></li>'; };
    const crumbs = id ? '<nav class="pi-path"><button data-a="regionsGo" data-x="">全部國家</button>' + TM.ancestors(cfg, id).map((n) => '<i>→</i><button data-a="regionsGo" data-x="' + n.id + '">' + esc(nm(n)) + '</button>').join('') + '</nav>' : '';
    const nextLv = node ? { country: '地區／城市', region: '城市', city: '行政區', admin: '商圈', tourism: '景點' }[node.level] : null;
    return { live: true, keepFocus: true, html: ds().pageHeader({ eyebrow: 'ATLAS MANAGER', title: node ? nm(node) : '地區管理', sub: node ? LVL[node.level] + '・' + TM.geoPath(cfg, id).join('・') : '國家 → 地區 → 行政區 → 商圈 → 景點，逐層管理', back: true }) + crumbs +
      (node ? '<dl class="poi-kv rg-info"><dt>座標</dt><dd>' + (typeof node.lat === 'number' ? node.lat.toFixed(5) + ', ' + node.lng.toFixed(5) : '無') + (typeof node.lat === 'number' ? '<small>' + UI.accuracyHtml(node) + '</small>' : '') + (node.boundaryRef ? '<small>有行政區邊界資料（可用地圖選點判斷）</small>' : '') + '</dd><dt>資料來源</dt><dd>' + esc(node.custom ? '我建立的' : node.source || '—') + (node.sourceUrl ? '<small>' + esc(node.sourceUrl) + '</small>' : '') + '</dd><dt>可信度</dt><dd>' + esc(CONFL[node.confidence] || '—') + '</dd></dl>' +
        '<div class="btnrow rg-acts"><button class="btn sm" data-a="openNode" data-x="' + id + '">查看地區頁</button><button class="btn sm" data-a="nodeMap" data-x="' + id + '">' + UI.icon('globe') + ' 地圖</button>' + (node.custom ? '<button class="btn sm" data-a="regionRename" data-x="' + id + '">改名</button>' : '') + '<button class="btn sm" data-a="regionHide" data-x="' + id + '">' + (node.hidden ? '重新啟用' : '停用') + '</button></div>' : '') +
      '<div class="searchbox" style="margin-top:12px">' + UI.icon('search') + '<input data-i="rgQ" type="text" placeholder="在' + esc(node ? nm(node) : '全部') + '搜尋" value="' + esc(p.q || '') + '" autocomplete="off"></div>' +
      ds().section(q ? '搜尋結果' : node ? '下一層' : '國家', { count: kids.length }) + (kids.length ? '<ul class="rg">' + kids.slice(0, 200).map(row).join('') + '</ul>' : '<p class="muted">這一層還沒有資料。</p>') +
      (node && nextLv ? '<div class="btnrow"><button class="btn sm soft" data-a="regionAdd" data-x="' + id + '">＋ 新增' + nextLv + '</button>' + (node.level !== 'tourism' && node.level !== 'country' ? '<button class="btn sm soft" data-a="bdNew" data-x="' + id + '">＋ 新增商圈</button>' : '') + '</div>' : '') +
      (S.bdForm && S.bdForm.parent === id ? UI.bdSectionHtml(id, 'node') : '') +
      (pois.length ? ds().section('景點與地點', { count: pois.length }) + '<ul class="rg">' + pois.map((x) => '<li class="rg-r"><button class="rg-main" data-a="openPoi" data-x="' + x.id + '"><span class="rg-lv">' + esc((D.POI_TYPE_LABEL || {})[x.type] || '景點') + '</span><span class="rg-tx"><b>' + esc(x.name) + '</b><small>' + x.lat.toFixed(4) + ', ' + x.lng.toFixed(4) + '・可信度 ' + esc(CONFL[x.confidence] || '') + '・' + esc(x.source || '') + '</small></span><span class="rg-n">›</span></button></li>').join('') + '</ul>' : '') };
  };
  A.regionsGo = (id) => { UI.go('regions', { id: id || null }); };
  A.i_rgQ = (v) => { P().q = v; UI.debounce('rgQ', () => { const y = window.scrollY; UI.render(); window.scrollTo(0, y); }, 220); };
  A.regionHide = async (id) => { const n = S.cfg.nodes[id]; await UI.async(() => R().save('geo', Object.assign({}, db().geo[id] || { id, overlay: !n.custom }, { hidden: !n.hidden }))); S.cfg = R().config(); rerender(); };
  A.regionRename = (id) => UI.openSheet('regionRename', { id, name: nm(S.cfg.nodes[id]) });
  UI.sheets.regionRename = (sp) => ({ title: '改名', body: '<input class="inp" data-i="rgName" value="' + esc(sp.name) + '">', foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="regionRenameSave">儲存</button>' });
  A.i_rgName = (v) => { SP().name = v; };
  A.regionRenameSave = async () => { const sp = SP(); if (!sp.name.trim()) return; await UI.async(() => R().save('geo', Object.assign({}, db().geo[sp.id], { name: sp.name.trim() }))); S.cfg = R().config(); UI.closeSheet(); rerender(); };
  A.regionAdd = (id) => { const n = S.cfg.nodes[id]; if (n.level === 'admin' || n.level === 'tourism') { if (n.level === 'admin') return A.bdNew(id, { dataset: { y: 'node' } }); return A.nodeAddMenu(id); } UI.openSheet('regionAdd', { parent: id, name: '' }); };
  UI.sheets.regionAdd = (sp) => { const n = S.cfg.nodes[sp.parent]; return { title: '在「' + nm(n) + '」下新增', body: '<p class="muted">會加在：' + esc(TM.geoPath(S.cfg, sp.parent).join('・')) + '</p><input class="inp" data-i="rgAddName" value="' + esc(sp.name) + '" placeholder="名稱">', foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="regionAddSave">新增</button>' }; };
  A.i_rgAddName = (v) => { SP().name = v; };
  A.regionAddSave = async () => { const sp = SP(); const n = S.cfg.nodes[sp.parent]; if (!sp.name.trim()) return UI.toast('請輸入名稱');
    const lv = n.level === 'country' ? 'city' : n.level === 'region' ? 'city' : 'admin';
    const r = await UI.async(() => R().createGeoNode({ level: lv, name: sp.name.trim(), parent: sp.parent, lat: n.lat, lng: n.lng, custom: true, approx: true, locationPrecision: 'approximate' }), '✓ 已新增'); if (r) { S.cfg = R().config(); UI.closeSheet(); rerender(); } };

  /* ═════════════ 搜尋首頁：快速搜尋、最近搜尋、熱門地點、分類、國家、城市、商圈 ═════════════ */
  const RK = 'tm.recentQ';
  UI.recentSearches = () => { try { return JSON.parse(localStorage.getItem(RK) || '[]'); } catch (e) { return []; } };
  UI.pushRecent = (q) => { q = (q || '').trim(); if (!q || q.length < 2) return; try { const a = UI.recentSearches().filter((x) => x !== q); a.unshift(q); localStorage.setItem(RK, JSON.stringify(a.slice(0, 8))); } catch (e) { /* ignore */ } };
  UI.searchHomeHtml = () => {
    const rec = UI.recentSearches();
    const hot = Object.values(S.cfg.pois).filter((p) => p.recommended).slice(0, 10);
    const ctry = S.cfg.countries.filter((c) => !c.hidden);
    const cities = Object.values(S.cfg.nodes).filter((n) => n.popular && n.level === 'city' && !n.hidden).slice(0, 14);
    const bds = Object.values(S.cfg.nodes).filter((n) => n.level === 'tourism' && n.isPreset && (n.categories || []).length >= 3).slice(0, 12);
    const QUICK = ['晚上營業', '想去', '收藏', '親子', '咖啡', '夜市', '藥妝'];
    const chips = (arr, f) => '<div class="chips scroll">' + arr.map(f).join('') + '</div>';
    return '<section class="sh">' +
      ds().kicker('快速搜尋') + chips(QUICK, (x) => '<button class="chip sm" data-a="quickQ" data-x="' + esc(x) + '">' + esc(x) + '</button>') +
      (rec.length ? ds().kicker('最近搜尋') + chips(rec, (x) => '<button class="chip sm" data-a="quickQ" data-x="' + esc(x) + '">' + UI.icon('clock') + esc(x) + '</button>') + '<button class="linkbtn" data-a="recentClear">清除最近搜尋</button>' : '') +
      ds().section('熱門地點', { en: 'POPULAR' }) + '<div class="ixl">' + hot.map((p) => '<button class="ix" data-a="openPoi" data-x="' + p.id + '"><span class="ix-n">' + UI.catIcon(p.category) + '</span><span class="ix-tx"><b>' + esc(p.name) + '</b><small>' + esc(TM.geoPath(S.cfg, p.parent).slice(1).join('・')) + '</small></span></button>').join('') + '</div>' +
      ds().kicker('分類') + chips(S.cfg.categories.filter((c) => !c.hidden), (c) => '<button class="chip sm" data-a="toggleCatFilter" data-x="' + c.id + '">' + UI.catIcon(c) + ' ' + esc(c.label) + '</button>') +
      ds().kicker('國家') + chips(ctry, (c) => '<button class="chip sm" data-a="openNode" data-x="' + c.id + '">' + c.flag + ' ' + esc(c.name) + '</button>') +
      ds().kicker('城市') + chips(cities, (n) => '<button class="chip sm" data-a="openNode" data-x="' + n.id + '">' + esc(nm(n)) + '</button>') +
      ds().kicker('商圈') + chips(bds, (n) => '<button class="chip sm" data-a="openNode" data-x="' + n.id + '">' + esc(nm(n)) + '</button>') + '</section>';
  };
  A.quickQ = (q) => { UI.pushRecent(q); UI.setQuery(q, false); UI.render(); };
  A.recentClear = () => { try { localStorage.removeItem(RK); } catch (e) { /* ignore */ } UI.render(); };

  /* ═════════════ 完整預設（色彩＋版型＋裝飾＋密度＋字級） ═════════════ */
  // 2026-11-13 清理：舊「完整預設」（FULL_PRESETS／fullPreset）只被已刪除的舊設定頁使用，已移除。
})(typeof globalThis !== 'undefined' ? globalThis : window);
