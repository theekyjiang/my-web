/* 我的旅行地圖 — 實體搜尋與資料庫介面
 * 搜尋：內建資料 → 我的資料 → 搜尋更多地點（外部 provider）→ 預覽 → 加入我的資料 → 之後永久可以搜尋
 * 找不到才提供「＋ 手動建立」（只要名稱、類型、位置）
 * 商家頁（分店、商品、造訪）、分店區塊（所屬商家、商圈、附近景點）、資料類型轉換、從分店新增商品
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const D = root.TM_DEFAULTS, TMS = root.TMStore;
  const R = () => S.repo, db = () => S.repo.db;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const P = () => UI.top().params;
  const L = (t) => TM.entityLabel(t);
  const tb = (t) => '<i class="tb tb-' + esc(t) + '">' + esc(L(t)) + '</i>';
  const redraw = () => { if (S.sheet) { UI.renderSheet(); return; } const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  const ENT_ICON = { business: 'shop', branch: 'shop', restaurant: 'food', hotel: 'stay', attraction: 'sight', transport: 'move', shopping_mall: 'shop', market: 'shop', shopping_district: 'layers', night_market: 'spark', area: 'pin', district: 'layers', city: 'pin', country: 'flag', product: 'item', place: 'pin', trip: 'route' };
  const icon = (t) => UI.icon(ENT_ICON[t] || 'pin');

  /* ═════════ 搜尋結果（取代原本的「可能的地方」） ═════════ */
  UI.suggestHtml = (q) => {
    q = (q || '').trim(); if (!q) return '';
    if (/^https?:\/\//i.test(q)) { const li = TM.parseLink(q); const dup = R().findEntityDuplicates({ url: q, sourceId: li && li.sourceId }); return '<section class="sg"><div class="sg-k">貼上的連結</div>' + (dup.length ? '<div class="note dup"><b>這個連結已經在我的資料裡</b><br>' + dup.slice(0, 2).map((d) => '<button class="linkbtn" data-a="' + (d.kind === 'item' ? 'openItem' : d.kind === 'business' ? 'openBiz' : 'openPlace') + '" data-x="' + d.entity.id + '">' + esc(d.entity.name) + ' →</button>').join('　') + '</div>' : '') + '<button class="sg-row" data-a="fromLinkOpen" data-x="' + (li && /maps/.test(li.platform) ? 'map' : 'social') + '" data-y="' + esc(q) + '"><span class="sg-ic">' + UI.icon('link') + '</span><span class="sg-tx"><b>從這個連結建立</b><small>' + esc(li ? (TM.LINK_PLATFORM_LABEL[li.platform] || '網址') + (li.detectedName ? '・偵測到名稱：' + li.detectedName : '') : q) + '</small></span><span class="sg-ty"><i class="tb">下一步</i></span></button></section>'; }
    if (!TM.longEnough(q)) return '<p class="muted ac-hint">中文 1 個字、英文 2 個字母就會開始建議</p>';
    const more = S.sugMore === q;
    const r = TM.searchAll(S.cfg, db(), q, { limit: more ? 40 : 8, used: UI.geoUsed() });
    const ext = S.extRes && S.extRes.q === q ? S.extRes : null;
    let h = '<section class="sg"><div class="sg-k">搜尋結果' + (r.total ? '<span>' + r.total + '</span>' : '') + '</div>';
    if (r.items.length) {
      const G = [['我的地點・商家', (x) => x.kind === 'place' || x.kind === 'business'], ['商品', (x) => x.kind === 'item'], ['景點', (x) => x.entity === 'attraction'], ['夜市', (x) => x.entity === 'night_market'], ['商圈', (x) => x.entity === 'shopping_district'],
        ['餐廳・市場', (x) => x.kind === 'poi' && ['restaurant', 'market'].includes(x.entity)], ['百貨・購物', (x) => x.kind === 'poi' && ['shopping_mall', 'business'].includes(x.entity)], ['交通・住宿', (x) => x.kind === 'poi' && ['transport', 'hotel'].includes(x.entity)],
        ['目的地・地區・行政區', (x) => ['geo', 'gn'].includes(x.kind) && !['night_market', 'shopping_district'].includes(x.entity)], ['旅行', (x) => x.kind === 'trip']];
      h += UI.entityRow(r.items[0], true);
      const rest = r.items.slice(1); const used = new Set();
      for (const [label, f] of G) { const l = rest.filter((x) => !used.has(x) && f(x)); l.forEach((x) => used.add(x)); if (l.length) h += '<div class="sg-g">' + label + '</div>' + l.map((x) => UI.entityRow(x)).join(''); }
      if (r.total > r.items.length) h += '<button class="sg-more" data-a="sugMore" data-x="' + esc(q) + '">查看更多結果（' + r.total + '）→</button>';
    }
    h += extBlock(q, ext, r);
    return h + '</section>';
  };
  /** 一列結果：名稱、類型標籤、位置（地址） */
  UI.entityRow = (it, first) => {
    const a = { place: 'openPlace', business: 'openBiz', trip: 'openTrip', poi: 'openPoi', gn: 'gnAdd', item: 'openItem' }[it.kind] || 'openNode';
    const ph = it.kind === 'place' && UI.photoOfPlace ? UI.photoOfPlace(it.place) : null;
    const ic = ph ? '<img loading="lazy" decoding="async" src="' + esc(TMS.thumbUrl(ph)) + '" alt="">' : it.node && it.node.level === 'country' ? (it.node.flag || UI.icon('flag')) : icon(it.entity);
    const mine = it.kind === 'place' || it.kind === 'business' ? (it.fav ? '<i class="fv">' + UI.icon('heart') + '</i>' : '') + (it.visited ? '<i class="vs">去過</i>' : it.wish ? '<i class="ws">想去</i>' : '') : '';
    const src0 = (it.place || it.business || it.item || {}); const stp = src0.sourceType;
    const srcTag = (it.kind === 'place' || it.kind === 'business' || it.kind === 'item') && stp && stp !== 'builtin' ? '來源：' + (stp === 'manual' || stp === 'user_created' ? '我建立的資料' : TM.SOURCE_TYPE_LABEL[stp] || stp) : '';
    const sub = [it.path.join('・'), it.sub, srcTag].filter(Boolean).join('　');
    return '<button class="sg-row' + (first ? ' top1' : '') + '" data-a="' + a + '" data-x="' + esc(it.id) + '"><span class="sg-ic">' + ic + '</span><span class="sg-tx"><b>' + esc(it.title) + '</b><small>' + esc(sub) + '</small></span><span class="sg-ty">' + tb(it.entity === 'trip' ? 'place' : it.entity).replace('>其他<', '>' + esc(it.type) + '<') + mine + '</span></button>';
  };
  function extBlock(q, ext, r) {
    let h = '';
    if (!r.items.length) h += '<div class="sg-miss"><b>找不到符合的資料</b><p>內建資料和我的資料裡都沒有「' + esc(q) + '」。可以用連結建立，之後就搜尋得到：</p></div>';
    else h += '<div class="sg-k ext">沒有想找的？</div>';
    h += '<div class="mk-list">' +
      '<button class="mk" data-a="fromLinkOpen" data-x="map" data-y="' + esc(q) + '">' + UI.icon('pin') + '<span><b>＋ 從地圖連結建立</b><small>貼上 Google 地圖／Apple 地圖連結</small></span></button>' +
      '<button class="mk" data-a="fromLinkOpen" data-x="social" data-y="' + esc(q) + '">' + UI.icon('link') + '<span><b>＋ 從社群／網站連結建立</b><small>Instagram、Facebook、官方網站或其他網址</small></span></button>' +
      '<button class="mk" data-a="fromLinkOpen" data-x="manual" data-y="' + esc(q) + '">' + UI.icon('edit') + '<span><b>＋ 手動建立</b><small>小攤販、沒有地址也可以</small></span></button></div>';
    const extReady = TM.searchProviders.some((pv) => pv.layer === 'external' && pv.id !== 'maplink');
    if (ext) {
      const extItems = ext.items.filter((x) => x.adapter !== 'maplink');
      if (ext.loading) h += '<p class="sg-none">外部搜尋中……</p>';
      else if (extItems.length) h += '<div class="sg-k ext">外部搜尋</div>' + extItems.map((x) => '<button class="sg-row ext" data-a="extPreview" data-x="' + ext.items.indexOf(x) + '"><span class="sg-ic">' + icon(x.type || 'place') + '</span><span class="sg-tx"><b>' + esc(x.name) + '</b><small>' + esc(x.address || '') + '</small><small class="src">' + esc(x.adapterLabel) + '</small></span><span class="sg-ty">' + tb(x.type || 'place') + '</span></button>').join('');
      else { const off = ext.tried.filter((t) => t.id !== 'maplink'); h += '<div class="sg-none ext-off"><b>' + (off.some((t) => t.ok) ? '外部服務沒有找到「' + esc(q) + '」' : '外部搜尋目前沒有接通') + '</b>' + off.concat(ext.errors).filter((t) => t.id !== 'maplink').map((t) => '<span>' + esc(t.label) + '：' + esc(t.ok ? '沒有結果' : t.reason || '無法使用') + '</span>').join('') + '<span>用上面的連結或手動建立，不需要外部服務。</span></div>'; }
    } else if (extReady) h += '<button class="sg-more ext-go" data-a="extSearch" data-x="' + esc(q) + '">' + UI.icon('search') + ' 搜尋更多地點（外部服務）</button>';
    return h;
  }

  /* ═════════ 外部結果預覽 → 加入我的資料 ═════════ */
  A.extPreview = (i) => {
    const x = S.extRes && S.extRes.items[+i]; if (!x) return;
    const n = TM.normalizeExternal(x);
    const loc = n.latitude != null ? TM.reverseLocate(S.cfg, n.latitude, n.longitude) : null;
    UI.openSheet('extPreview', { x, n, type: n.type && n.type !== 'place' ? n.type : 'business', name: n.name, loc, dup: TM.findExisting(S.cfg, db(), n) });
  };
  UI.sheets.extPreview = (sp) => {
    const n = sp.n, d = sp.dup[0];
    const row = (k, v) => '<dt>' + k + '</dt><dd>' + (v ? v : '<span class="unknown-txt">外部資料沒有提供</span>') + '</dd>';
    const where = sp.loc ? TM.geoPath(S.cfg, sp.loc.adminId || sp.loc.cityId || sp.loc.countryId || '').join('・') + (sp.loc.adminId ? '' : '（行政區資訊待確認）') : '';
    return { title: '加入前預覽',
      body: (d ? '<div class="note dup"><b>已有這個地點</b><br>' + esc(d.kind === 'poi' ? d.entity.name : d.entity.name) + '（' + esc(d.reason) + '）<div class="btnrow" style="margin-top:8px"><button class="btn sm pri" data-a="extOpenDup">開啟已有的資料</button><button class="btn sm" data-a="extForce">不是同一個，仍要建立</button></div></div>' : '') +
        '<div class="field"><label>名稱</label><input class="inp" data-i="extName" value="' + esc(sp.name) + '" placeholder="例：永德堂"></div>' +
        '<div class="field"><label>類型</label><div class="chips">' + TM.ENTITY_PICKABLE.map((t) => '<button class="chip sm' + (sp.type === t ? ' on' : '') + '" data-a="extType" data-x="' + t + '">' + esc(L(t)) + '</button>').join('') + '</div></div>' +
        '<dl class="poi-kv">' + row('地址', esc(n.address)) + row('位置', where ? esc(where) : '') + row('座標', n.latitude != null ? n.latitude.toFixed(5) + ', ' + n.longitude.toFixed(5) : '') + row('電話', esc(n.phone)) +
        row('網站', n.website ? '<a href="' + esc(n.website) + '" target="_blank" rel="noopener">' + esc(n.website) + '</a>' : '') + row('營業時間', n.openingHours ? esc(typeof n.openingHours === 'string' ? n.openingHours : TM.hoursText(TM.periodsFor({ openingHours: n.openingHours }, { weekday: new Date().getDay() }))) : '') +
        row('評分', n.rating != null ? esc(String(n.rating)) : '') + row('照片', n.photo ? '有 1 張' : '') + row('資料來源', esc(n.source) + (n.sourceUrl ? ' <a href="' + esc(n.sourceUrl) + '" target="_blank" rel="noopener">開啟</a>' : '')) + '</dl>' +
        '<p class="muted">加入後可以修改任何欄位；原始外部資料會另外保留，重新同步時不會蓋掉你的修改。</p>',
      foot: d && !sp.force ? '' : '<button class="btn pri block" data-a="extConfirm">' + UI.icon('plus') + ' 加入我的資料</button>' };
  };
  A.i_extName = (v) => { SP().name = v; };
  A.extType = (t) => { SP().type = t; UI.renderSheet(); };
  A.extForce = () => { SP().force = true; SP().dup = []; UI.renderSheet(); };
  A.extOpenDup = () => { const d = SP().dup[0]; UI.closeSheet(); if (d.kind === 'poi') UI.go('poi', { id: d.entity.id }); else if (d.kind === 'business') UI.go('business', { id: d.entity.id }); else UI.go('place', { id: d.entity.id }); };
  A.extConfirm = async () => {
    const sp = SP(); const name = (sp.name || '').trim();
    if (!name) { UI.toast('請先填寫名稱'); return; }
    const res = await UI.async(() => R().addFromExternal(Object.assign({}, sp.x, { name }), { type: sp.type, force: !!sp.force }));
    if (!res) return;
    if (res.existed) { sp.dup = [res.match]; sp.force = false; UI.renderSheet(); UI.toast('已有這個地點'); return; }
    UI.closeSheet();
    UI.toast('✓ 已加入我的資料，之後搜尋「' + name.slice(0, 6) + '」就找得到');
    S.extRes = null;
    UI.go('place', { id: res.place.id, justCreated: true });
  };

  /* ═════════ 手動建立（真的找不到時的最後備案） ═════════ */
  A.manualNew = (q) => A.fromLinkOpen('manual', { dataset: { y: q || '' } });
  UI.sheets.manualNew = (sp) => ({ title: '手動建立地點',
    body: '<div class="field"><label>名稱</label><input class="inp" data-i="mnName" value="' + esc(sp.name) + '"></div>' +
      '<div class="field"><label>類型</label><div class="chips">' + TM.ENTITY_PICKABLE.map((t) => '<button class="chip sm' + (sp.type === t ? ' on' : '') + '" data-a="mnType" data-x="' + t + '">' + esc(L(t)) + '</button>').join('') + '</div></div>' +
      '<div class="field"><label>位置（城市、行政區或商圈）</label>' + (sp.nodeId ? '<div class="chips"><span class="chip sm on">' + esc(TM.geoPath(S.cfg, sp.nodeId).join('・')) + '</span><button class="linkbtn" data-a="mnGeoClear">更換</button></div>' :
        '<div class="searchbox">' + UI.icon('search') + '<input data-i="mnQ" type="search" placeholder="例：台中 西區、京都 祇園" value="' + esc(sp.q) + '" autocomplete="off"></div><div id="mnRes">' + (sp.q ? UI.acHtml(sp.q, { action: 'mnGeo', limit: 8 }) : '') + '</div>') + '</div>' +
      '<p class="muted">地址、電話、營業時間、地圖位置之後在地點頁補就好。</p>',
    foot: '<button class="btn pri block" data-a="mnSave">建立</button>' });
  A.i_mnName = (v) => { SP().name = v; };
  A.mnType = (t) => { SP().type = t; UI.renderSheet(); };
  A.i_mnQ = (v) => { SP().q = v; UI.debounce('mnQ', () => { const b = $('#mnRes'); if (b) b.innerHTML = v.trim() ? UI.acHtml(v, { action: 'mnGeo', limit: 8 }) : ''; }, 150); };
  A.mnGeo = (id) => { SP().nodeId = id; UI.renderSheet(); };
  A.mnGeoClear = () => { SP().nodeId = null; UI.renderSheet(); };
  A.mnSave = async () => {
    const sp = SP(); const name = (sp.name || '').trim(); if (!name) { UI.toast('請填寫名稱'); return; }
    const res = await UI.async(() => R().createManual({ name, type: sp.type, nodeId: sp.nodeId }), '✓ 已建立「' + name + '」，之後搜尋就找得到');
    if (res) { UI.closeSheet(); UI.go('place', { id: res.place.id, justCreated: true }); }
  };

  /* ═════════ 商家頁 ═════════ */
  A.openBiz = (id) => UI.go('business', { id });
  UI.views.business = ({ id }) => {
    const b = db().businesses[id]; if (!b) return { html: UI.header('找不到商家') };
    const brs = R().branchesOf(id); const prods = R().productsOf(id);
    const visits = Object.values(db().visits).filter((v) => brs.some((p) => p.id === v.placeId)).sort((x, y) => (y.visitDate || '').localeCompare(x.visitDate || ''));
    const bds = [...new Set(brs.map((p) => p.tourismId).filter(Boolean))].map((x) => S.cfg.nodes[x]).filter(Boolean);
    const ptype = brs[0] ? TM.entityLabel(TM.entityOfPlace(Object.assign({}, brs[0], { entityType: null, businessId: null }))) : '';
    return { live: true, html: '<div class="tbar"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><span></span><button class="ds-pill" data-a="bizEdit" data-x="' + id + '">' + UI.icon('edit') + ' 編輯</button></div>' +
      '<header class="pi"><div class="pi-t"><h1>' + esc(b.name) + '</h1></div><p class="pi-stat"><span>' + tb('business') + '</span>' + (b.form && b.form !== '店家' ? '<span>' + esc(b.form) + '</span>' : '') + (b.storeCategory ? '<span>' + esc(b.storeCategory) + '</span>' : ptype && ptype !== '商家' ? '<span>' + esc(ptype) + '</span>' : '') + '<span>' + brs.length + ' 間分店</span>' + (prods.length ? '<span>' + prods.length + ' 項商品</span>' : '') + (visits.length ? '<span>去過 ' + visits.length + ' 次</span>' : '') + '</p>' +
        ((b.aliases || []).length ? '<p class="pi-sub">別名：' + esc(b.aliases.join('、')) + '</p>' : '') + (b.description ? '<p class="poi-desc">' + esc(b.description) + '</p>' : '') + '</header>' +
      UI.ds.section('分店', { en: 'BRANCHES' }) + (brs.length ? '<div class="ixl">' + brs.map((p) => '<button class="ix" data-a="openPlace" data-x="' + p.id + '"><span class="ix-n">' + UI.icon('shop') + '</span><span class="ix-tx"><b>' + esc(p.name) + '</b><small>' + tb('branch') + ' ' + esc([UI.areaText(p), p.address].filter(Boolean).join('　') || '尚未填寫地址') + '</small></span></button>').join('') + '</div>' : UI.empty('還沒有分店')) +
        '<button class="sg-add" data-a="bizAddBranch" data-x="' + id + '">＋ 新增分店<small>每個實際店址是一間分店，各自有地址、座標、營業時間</small></button>' +
      UI.ds.section('商品', { en: 'PRODUCTS' }) + (prods.length ? '<div class="ixl">' + prods.map((it) => '<button class="ix" data-a="openItem" data-x="' + it.id + '"><span class="ix-n">' + UI.icon('item') + '</span><span class="ix-tx"><b>' + esc(it.name) + '</b><small>' + tb('product') + ' ' + esc(priceLine(it)) + '</small></span></button>').join('') + '</div>' : UI.empty('還沒有商品')) +
        (brs.length ? '<button class="sg-add" data-a="bizBuy" data-x="' + id + '">＋ 新增購買紀錄<small>店家、分店自動帶入；旅行預設不指定</small></button>' : '') +
      (bds.length ? UI.ds.section('相關地點', { en: 'NEARBY AREAS' }) + '<div class="chips">' + bds.map((n) => '<button class="chip sm" data-a="openNode" data-x="' + n.id + '">' + esc(n.label || n.name) + '（' + esc(TM.entityLabel(TM.entityOfNode(n))) + '）</button>').join('') + '</div>' : '') +
      UI.ds.section('我的造訪紀錄', { en: 'VISITS' }) + (visits.length ? '<div class="ixl">' + visits.slice(0, 12).map((v) => { const p = db().places[v.placeId]; const t = v.tripId && db().trips[v.tripId]; return '<button class="ix" data-a="openPlace" data-x="' + v.placeId + '"><span class="ix-n">' + UI.icon('pin') + '</span><span class="ix-tx"><b>' + UI.fmtDate(v.visitDate) + '　' + esc(p ? p.name : '') + '</b><small>' + (v.rating ? '★'.repeat(Math.min(5, v.rating)) + '　' : '') + esc(t ? t.name : '尚未連結旅程') + '</small></span></button>'; }).join('') + '</div>' : UI.empty('還沒有造訪紀錄')) +
      UI.linksHtml('business', b) + manageHtml(b, 'business') };
  };
  function priceLine(it) { const rs = TM.pricesOf(db(), it.id); const l = rs[rs.length - 1]; if (!l) return '還沒有價格紀錄'; const c = TM.computePrice(l); return '最近 ' + UI.fmtDate(l.date) + ' 實付 ' + (c.final != null ? TM.priceText(c.final, l.currency, null, l.fxAtRecord) : '未知'); }
  A.bizAddBranch = (bid) => UI.openSheet('bizBranch', { bid, name: db().businesses[bid].name + '・', q: '', nodeId: null });
  UI.sheets.bizBranch = (sp) => ({ title: '新增分店',
    body: '<div class="field"><label>分店名稱</label><input class="inp" data-i="bbName" value="' + esc(sp.name) + '" placeholder="例：永德堂・台中店"></div>' +
      '<div class="field"><label>位置</label>' + (sp.nodeId ? '<div class="chips"><span class="chip sm on">' + esc(TM.geoPath(S.cfg, sp.nodeId).join('・')) + '</span><button class="linkbtn" data-a="bbGeoClear">更換</button></div>' : '<div class="searchbox">' + UI.icon('search') + '<input data-i="bbQ" type="search" placeholder="城市或行政區" value="' + esc(sp.q) + '" autocomplete="off"></div><div id="bbRes"></div>') + '</div>',
    foot: '<button class="btn pri block" data-a="bbSave">建立分店</button>' });
  A.i_bbName = (v) => { SP().name = v; };
  A.i_bbQ = (v) => { SP().q = v; UI.debounce('bbQ', () => { const b = $('#bbRes'); if (b) b.innerHTML = v.trim() ? UI.acHtml(v, { action: 'bbGeo', limit: 8 }) : ''; }, 150); };
  A.bbGeo = (id) => { SP().nodeId = id; UI.renderSheet(); };
  A.bbGeoClear = () => { SP().nodeId = null; UI.renderSheet(); };
  A.bbSave = async () => { const sp = SP(); const name = (sp.name || '').replace(/・$/, '').trim(); const g = sp.nodeId ? TM.geoFieldsFromNode(S.cfg, sp.nodeId) : {}; const pl = await UI.async(() => R().addBranch(sp.bid, Object.assign(g, { name })), '✓ 已新增分店'); if (pl) { UI.closeSheet(); UI.go('place', { id: pl.id }); } };
  A.bizEdit = (id) => { const b = db().businesses[id]; UI.openSheet('bizEdit', { id, name: b.name, aliases: (b.aliases || []).join('、'), description: b.description || '', website: b.website || '' }); };
  UI.sheets.bizEdit = (sp) => ({ title: '編輯商家',
    body: '<div class="field"><label>名稱</label><input class="inp" data-i="beName" value="' + esc(sp.name) + '"></div><div class="field"><label>別名（用「、」分隔）</label><input class="inp" data-i="beAlias" value="' + esc(sp.aliases) + '"></div>' +
      '<div class="field"><label>品牌介紹</label><textarea class="inp" data-i="beDesc">' + esc(sp.description) + '</textarea></div><div class="field"><label>網站</label><input class="inp" type="url" data-i="beWeb" value="' + esc(sp.website) + '"></div>',
    foot: '<button class="btn pri block" data-a="beSave">儲存</button>' });
  A.i_beName = (v) => { SP().name = v; }; A.i_beAlias = (v) => { SP().aliases = v; }; A.i_beDesc = (v) => { SP().description = v; }; A.i_beWeb = (v) => { SP().website = v; };
  A.beSave = async () => { const sp = SP(); await UI.async(() => R().updateBusiness(sp.id, { name: sp.name.trim(), aliases: sp.aliases.split(/[、,，]/).map((x) => x.trim()).filter(Boolean), description: sp.description.trim(), website: sp.website.trim() }), '✓ 已儲存'); UI.closeSheet(); UI.render(); };

  /** 管理資料（一般畫面不顯示細節，展開才看得到） */
  function manageHtml(x, kind) {
    const st = x.sourceType || (x.curatedId ? 'builtin' : 'user_created');
    const ov = Object.keys(x.userOverrides || {});
    return '<details class="mgmt"><summary>' + UI.icon('data') + ' 資料管理</summary><dl class="poi-kv">' +
      '<dt>資料類型</dt><dd>' + tb(kind === 'business' ? 'business' : TM.entityOfPlace(x)) + (kind === 'place' ? ' <button class="linkbtn" data-a="convertOpen" data-x="' + x.id + '">轉換資料類型</button>' : '') + '</dd>' +
      '<dt>來源類型</dt><dd>' + esc(TM.SOURCE_TYPE_LABEL[st] || st) + '</dd>' +
      '<dt>來源名稱</dt><dd>' + esc(x.sourceName || x.source || '—') + '</dd>' + '<dt>來源 ID</dt><dd>' + esc(x.sourceId || '—') + '</dd>' +
      '<dt>來源網址</dt><dd>' + (x.sourceUrl ? '<a href="' + esc(x.sourceUrl) + '" target="_blank" rel="noopener">開啟</a>' : '—') + '</dd>' + '<dt>最後查證</dt><dd>' + esc(x.lastVerifiedAt || '—') + '</dd>' +
      (x.sourceData ? '<dt>原始外部資料</dt><dd>已保留' + (ov.length ? '；你改過：' + esc(ov.map((k) => ({ name: '名稱', address: '地址', latitude: '座標', longitude: '座標', phone: '電話', website: '網站', openingHours: '營業時間', adminId: '行政區', cityId: '城市', entityType: '類型', category: '分類' }[k] || k)).filter((v, i, a) => a.indexOf(v) === i).join('、')) + '（重新同步不會覆蓋）' : '') + '</dd>' : '') +
      '</dl></details>';
  }

  /* ═════════ 地點頁：分店／類型區塊 ═════════ */
  UI.branchHtml = (pl) => {
    let h = '';
    if (pl.typeReview === 'maybe_product') h += '<div class="note tr"><b>待確認資料類型</b><br>「' + esc(pl.name) + '」看起來是商品' + (pl.typeReviewHint ? '（屬於 ' + esc(pl.typeReviewHint) + '）' : '') + '，不是一個地點。原本的造訪、收藏、價格都會保留。<div class="btnrow" style="margin-top:8px"><button class="btn sm pri" data-a="convertOpen" data-x="' + pl.id + '">轉換資料類型</button><button class="btn sm" data-a="typeKeep" data-x="' + pl.id + '">它就是地點</button></div></div>';
    if (pl.typeReview === 'converted_keep') h += '<div class="note">這筆已轉成商品，但造訪紀錄沒有分店可以接手，所以先保留這個地點。</div>';
    const b = pl.businessId && db().businesses[pl.businessId];
    if (b) {
      const n = R().branchesOf(b.id).length;
      h += '<button class="biz-link" data-a="openBiz" data-x="' + b.id + '"><span>' + tb('branch') + ' 屬於</span><b>' + esc(b.name) + '</b><small>' + tb('business') + n + ' 間分店・查看商家 →</small></button>';
    }
    if (TM.hasCoords(pl)) {
      const near = Object.values(S.cfg.pois).filter((x) => x.id !== pl.curatedId).map((x) => ({ x, d: UI.km(pl.latitude, pl.longitude, x.lat, x.lng) })).filter((o) => o.d < 1.5).sort((a, b2) => a.d - b2.d).slice(0, 5);
      if (near.length) h += UI.ds.section('附近景點', { en: 'NEARBY' }) + '<div class="ixl">' + near.map((o) => { const e = TM.entityOfNode(o.x); return '<button class="ix" data-a="openPoi" data-x="' + o.x.id + '"><span class="ix-n">' + icon(e) + '</span><span class="ix-tx"><b>' + esc(o.x.name) + '</b><small>' + tb(e) + ' ' + (o.d < 1 ? Math.round(o.d * 1000) + ' m' : o.d.toFixed(1) + ' km') + '</small></span></button>'; }).join('') + '</div>';
    }
    return h + UI.linksHtml('place', pl) + manageHtml(pl, 'place');
  };
  A.typeKeep = (id) => UI.async(() => R().updatePlace(id, { typeReview: null }), '✓ 已確認是地點').then(() => UI.render());

  /* ═════════ 資料類型轉換 ═════════ */
  A.convertOpen = (id) => { const pl = db().places[id]; const h = TM.productHint(pl.name, Object.values(db().businesses)); UI.openSheet('convert', { id, target: pl.typeReview === 'maybe_product' ? 'product' : TM.entityOfPlace(pl), biz: h ? h.business.name : pl.typeReviewHint || '', pname: h ? h.productName : pl.name }); };
  UI.sheets.convert = (sp) => {
    const pl = db().places[sp.id];
    const opts = ['business', 'product', 'restaurant', 'attraction', 'shopping_district', 'night_market', 'hotel', 'market', 'shopping_mall', 'transport', 'place'];
    const vs = Object.values(db().visits).filter((v) => v.placeId === sp.id).length, prs = Object.values(db().prices).filter((r) => r.placeId === sp.id).length;
    return { title: '轉換資料類型',
      body: '<p class="muted" style="margin-top:0">「' + esc(pl.name) + '」目前是' + tb(TM.entityOfPlace(pl)) + '。轉換後原本的 ' + vs + ' 筆造訪、' + prs + ' 筆價格' + (pl.favorite ? '、收藏' : '') + '都會保留。</p>' +
        '<div class="chips">' + opts.map((t) => '<button class="chip sm' + (sp.target === t ? ' on' : '') + '" data-a="cvTarget" data-x="' + t + '">→ ' + esc(L(t === 'business' ? 'business' : t)) + '</button>').join('') + '</div>' +
        (sp.target === 'product' ? '<div class="field" style="margin-top:12px"><label>屬於哪個商家</label><input class="inp" data-i="cvBiz" value="' + esc(sp.biz) + '" placeholder="例：永德堂"></div><div class="field"><label>商品名稱</label><input class="inp" data-i="cvName" value="' + esc(sp.pname) + '"></div>' +
          '<p class="muted">會建立商品「' + esc(sp.pname || pl.name) + '」並連到商家；造訪紀錄改連到這個商家的分店（沒有分店會用原本的地址建立一間）。</p>' : ''),
      foot: '<button class="btn pri block" data-a="cvDo">轉換</button>' };
  };
  A.cvTarget = (t) => { SP().target = t; UI.renderSheet(); };
  A.i_cvBiz = (v) => { SP().biz = v; }; A.i_cvName = (v) => { SP().pname = v; };
  A.cvDo = async () => {
    const sp = SP();
    const r = await UI.async(() => R().convertPlace(sp.id, sp.target, { businessName: (sp.biz || '').trim() || null, productName: (sp.pname || '').trim() || null }));
    if (!r) return; UI.closeSheet();
    if (r.item) { UI.toast('✓ 已轉成商品' + (r.business ? '（' + r.business.name + '）' : '') + (r.movedVisits ? '，' + r.movedVisits + ' 筆造訪改連到分店' : '')); UI.go('item', { id: r.item.id }, { replace: true }); }
    else { UI.toast('✓ 已改成' + L(sp.target)); UI.render(); }
  };

  /* ═════════ 從分店新增商品：只問「你買了什麼」 ═════════ */
  const baseNewItem = A.newItem;
  A.newItem = (placeId, el) => {
    const kind = el && el.dataset && el.dataset.y;
    if (placeId && (kind === 'product' || !kind) && db().places[placeId]) return A.prodPickOpen(placeId);
    return baseNewItem(placeId, el);
  };
  /* ═════════ 商品頁：品牌、販售店、我的購買紀錄 ═════════ */
  UI.itemBrandHtml = (it) => {
    const b = it.businessId && db().businesses[it.businessId];
    const stores = R().storesOfItem(it.id);
    const recs = TM.pricesOf(db(), it.id).slice().reverse();
    if (!b && !stores.length) return '';
    return UI.ds.section('品牌與販售店', { en: 'BRAND' }) +
      (b ? '<button class="biz-link" data-a="openBiz" data-x="' + b.id + '"><span>品牌</span><b>' + esc(b.name) + '</b><small>' + tb('business') + '查看商家 →</small></button>' : '') +
      (stores.length ? '<div class="lvl">販售店</div><div class="ixl">' + stores.map((p) => '<button class="ix" data-a="openPlace" data-x="' + p.id + '"><span class="ix-n">' + UI.icon('shop') + '</span><span class="ix-tx"><b>' + esc(p.name) + '</b><small>' + tb(TM.entityOfPlace(p)) + ' ' + esc(UI.areaText(p) || '') + '</small></span></button>').join('') + '</div>' : '') +
      (recs.length ? '<div class="lvl">我的購買紀錄</div><div class="ixl">' + recs.slice(0, 6).map((r) => { const c = TM.computePrice(r); const p = db().places[r.placeId]; return '<button class="ix" data-a="editPrice" data-x="' + r.id + '"><span class="ix-n">' + UI.icon('money') + '</span><span class="ix-tx"><b>' + UI.fmtDate(r.date) + '　' + (c.final != null ? UI.price(c.final, r.currency, { fx: r.fxAtRecord }) : '?') + '</b><small>' + esc(p ? p.name : '') + '</small></span></button>'; }).join('') + '</div>' : '');
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ═════════ 從地圖連結／社群・網站連結／手動建立（同一張表單，最後一律成為「我的資料」） ═════════ */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const R = () => S.repo, db = () => S.repo.db;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const tb = (t) => '<i class="tb tb-' + esc(t) + '">' + esc(TM.entityLabel(t)) + '</i>';
  const SRC = { map: [['google_maps', 'Google 地圖'], ['apple_maps', 'Apple 地圖']], social: [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['official_website', '官方網站'], ['other_link', '其他網址']] };
  /** 「你要建立的是？」 */
  const TYPES = [['business', '店家'], ['branch', '分店'], ['restaurant', '餐廳'], ['product', '商品'], ['attraction', '景點'], ['shopping_district', '商圈'], ['night_market', '夜市'], ['event', '活動'], ['place', '其他']];

  A.fromLinkOpen = (mode, el) => {
    const q = (el && el.dataset && el.dataset.y) || '';
    const isUrl = /^https?:\/\//i.test(q);
    const sp = { mode, step: mode === 'manual' ? 2 : 1, platform: mode === 'map' ? 'google_maps' : 'instagram', url: isUrl ? q : '', info: null, name: isUrl ? '' : q, type: null, form: '店家', storeCategory: '', nodeId: null, gq: '', address: '', note: '', aliases: '', bq: '', businessId: null, category: '', subcategory: '', dup: null };
    if (isUrl) { const li = TM.parseLink(q); if (li) { sp.platform = li.platform === 'other_link' ? 'other_link' : li.platform; } }
    UI.openSheet('fromLink', sp);
    if (isUrl) A.flParse();
  };
  UI.sheets.fromLink = (sp) => {
    const title = sp.mode === 'map' ? '從地圖連結建立' : sp.mode === 'social' ? '從社群／網站連結建立' : '手動建立';
    if (sp.step === 1) return { title,
      body: '<div class="field"><label>來源</label><div class="radio-l">' + SRC[sp.mode].map(([k, l]) => '<button class="rb' + (sp.platform === k ? ' on' : '') + '" data-a="flPlat" data-x="' + k + '"><i></i>' + l + '</button>').join('') + '</div></div>' +
        '<div class="field"><label>網址</label><input class="inp" type="url" inputmode="url" data-i="flUrl" value="' + esc(sp.url) + '" placeholder="' + (sp.mode === 'map' ? 'https://maps.app.goo.gl/… 或 https://www.google.com/maps/place/…' : 'https://www.instagram.com/…') + '"></div>' +
        '<p class="muted">系統只讀網址本身看得出來的資訊（例如地圖連結裡的名稱與座標、社群帳號名稱），不會假裝抓到其他資料；其餘欄位由你填寫。</p>',
      foot: '<button class="btn pri block" data-a="flParse">解析／下一步</button>' };
    const li = sp.info;
    const typeChips = TYPES.map(([k, l]) => '<button class="rb' + (sp.type === k ? ' on' : '') + '" data-a="flType" data-x="' + k + '"><i></i>' + l + '</button>').join('');
    const isShop = sp.type === 'business' || sp.type === 'restaurant' || sp.type === 'branch';
    const pc = (S.cfg.productCategories || []); const cur = pc.find((c) => c.id === sp.category);
    const bizSel = sp.businessId && db().businesses[sp.businessId];
    const geoSel = sp.nodeId ? '<div class="chips"><span class="chip sm on">' + esc(TM.geoPath(S.cfg, sp.nodeId).join('・')) + '</span><button class="linkbtn" data-a="flGeoClear">更換</button></div>' : '<div class="searchbox">' + UI.icon('search') + '<input data-i="flGq" type="search" placeholder="例：台中 西區、京都 祇園（可略過）" value="' + esc(sp.gq) + '" autocomplete="off"></div><div id="flGeo">' + (sp.gq ? UI.acHtml(sp.gq, { action: 'flGeo', limit: 6 }) : '') + '</div>';
    const d = sp.dup && sp.dup[0];
    return { title,
      body: (li ? '<div class="src-card"><span class="src-k">來源</span><b>' + esc(TM.LINK_PLATFORM_LABEL[li.platform] || '網址') + '</b>' + (li.kind === 'post' || li.kind === 'reel' ? '<small>貼文</small>' : li.kind === 'profile' ? '<small>帳號頁</small>' : '') + '<a href="' + esc(li.url) + '" target="_blank" rel="noopener">開啟原始連結</a><small class="src-ok">原始連結：已保存</small>' +
          (li.lat != null ? '<small>座標：' + li.lat.toFixed(5) + ', ' + li.lng.toFixed(5) + '（來自網址）</small>' : '') + (li.note ? '<small>' + esc(li.note) + '</small>' : '') + '</div>' : '') +
        (d ? '<div class="note dup"><b>這筆資料可能已經存在</b><br>' + esc(d.entity.name) + '（' + esc(d.reason) + '）<div class="btnrow" style="margin-top:8px"><button class="btn sm pri" data-a="flOpenDup">查看原資料</button><button class="btn sm" data-a="flForce">仍要建立新的</button></div></div>' : '') +
        '<div class="field"><label>' + (li && sp.mode !== 'manual' ? '這個連結是什麼？' : '你要建立的是？') + '</label><div class="radio-l">' + typeChips + '</div></div>' +
        '<div class="field"><label>名稱</label><input class="inp" data-i="flName" value="' + esc(sp.name) + '" placeholder="' + (sp.type === 'product' ? '例：薏仁牛奶' : '例：永德堂、夜市阿婆雞蛋糕') + '">' +
          (li && li.detectedName && li.detectedName !== sp.name ? '<button class="detect" data-a="flUseName">偵測到名稱：' + esc(li.detectedName) + '　<u>使用</u></button>' : '') + '</div>' +
        '<div class="field"><label>別名（選填，用「、」分隔）</label><input class="inp" data-i="flAlias" value="' + esc(sp.aliases) + '" placeholder="例：阿婆甜點、那間甜點店"></div>' +
        (isShop ? (sp.type === 'branch' ? '<div class="field"><label>屬於哪個店家</label>' + bizPicker(sp, bizSel) + '</div>' : '') +
          '<div class="field"><label>營業型態</label><div class="radio-l">' + (S.cfg.businessForms || []).map((f) => '<button class="rb' + (sp.form === f ? ' on' : '') + '" data-a="flForm" data-x="' + esc(f) + '"><i></i>' + esc(f) + '</button>').join('') + '</div></div>' +
          '<div class="field"><label>店家分類</label><div class="radio-l">' + (S.cfg.storeCategories || []).map((f) => '<button class="rb' + (sp.storeCategory === f ? ' on' : '') + '" data-a="flStoreCat" data-x="' + esc(f) + '"><i></i>' + esc(f) + '</button>').join('') + '</div></div>' : '') +
        (sp.type === 'product' ? '<div class="field"><label>哪個店家的（選填）</label>' + bizPicker(sp, bizSel) + '</div>' +
          '<div class="field"><label>商品分類</label><div class="radio-l">' + pc.map((c) => '<button class="rb' + (sp.category === c.id ? ' on' : '') + '" data-a="flPCat" data-x="' + esc(c.id) + '"><i></i>' + esc(c.id) + '</button>').join('') + '</div>' +
          (cur && cur.subs.length ? '<div class="radio-l sub">' + cur.subs.map((x) => '<button class="rb' + (sp.subcategory === x ? ' on' : '') + '" data-a="flPSub" data-x="' + esc(x) + '"><i></i>' + esc(x) + '</button>').join('') + '</div>' : '') + '</div>' : '') +
        (sp.type !== 'product' ? '<div class="field"><label>城市／區域（選填）</label>' + geoSel + '</div>' +
          '<div class="field"><label>地址（選填）</label><input class="inp" data-i="flAddr" value="' + esc(sp.address) + '" placeholder="沒有固定地址可以留空"></div>' : '') +
        '<div class="field"><label>備註（選填）</label><textarea class="inp" data-i="flNote" placeholder="例：在台中旅遊時看到的">' + esc(sp.note) + '</textarea></div>',
      foot: '<button class="btn pri block" data-a="flSave"' + (sp.type ? '' : ' disabled') + '>' + UI.icon('plus') + ' 加入我的資料</button>',
      after: () => { if (!sp.type) { const b = document.querySelector('.sheet [data-a="flSave"]'); if (b) b.title = '請先選擇類型'; } } };
  };
  function bizPicker(sp, sel) {
    if (sel) return '<div class="chips"><span class="chip sm on">' + esc(sel.name) + '</span><button class="linkbtn" data-a="flBizClear">更換</button></div>';
    const n = TM.entityNorm(sp.bq || '');
    const list = n ? Object.values(db().businesses).filter((b) => !b.deleted && [b.name, ...(b.aliases || [])].some((x) => TM.entityNorm(x).includes(n))).slice(0, 6) : [];
    return '<div class="searchbox">' + UI.icon('search') + '<input data-i="flBq" type="search" placeholder="搜尋我的店家" value="' + esc(sp.bq) + '" autocomplete="off"></div><div id="flBiz">' + list.map((b) => '<button class="ix" data-a="flBiz" data-x="' + b.id + '"><span class="ix-n">' + UI.icon('shop') + '</span><span class="ix-tx"><b>' + esc(b.name) + '</b><small>' + tb('business') + '</small></span></button>').join('') + '</div>';
  }
  const rs = () => UI.renderSheet();
  A.flPlat = (k) => { SP().platform = k; rs(); };
  A.i_flUrl = (v) => { SP().url = v.trim(); };
  A.flParse = () => {
    const sp = SP(); if (!sp.url) { UI.toast('請貼上網址'); return; }
    const li = TM.parseLink(sp.url, sp.platform); if (!li || li.error) { UI.toast((li && li.error) || '這不是網址（要以 https:// 開頭）'); return; }
    if (sp.platform === 'official_website' && li.platform === 'other_link') li.platform = 'official_website';
    sp.info = li; sp.step = 2;
    // 地圖地點連結裡的名稱是地點名稱，可直接帶入；社群帳號名稱不是正式店名，只顯示「偵測到名稱」讓你確認
    if (li.platform === 'google_maps' || li.platform === 'apple_maps') { if (!sp.name && li.detectedName) sp.name = li.detectedName; if (!sp.type) sp.type = 'business'; if (li.address) sp.address = li.address;
      if (li.lat != null) { const loc = TM.reverseLocate(S.cfg, li.lat, li.lng); if (loc) sp.nodeId = loc.adminId || loc.cityId || null; } }
    if ((li.kind === 'profile' || li.kind === 'page') && !sp.type && li.platform !== 'other_link') sp.type = 'business';
    sp.dup = R().findEntityDuplicates({ url: li.url, sourceId: li.sourceId, name: sp.name, type: sp.type });
    rs();
  };
  A.flType = (k) => { SP().type = k; rs(); };
  A.i_flName = (v) => { SP().name = v; };
  A.i_flAlias = (v) => { SP().aliases = v; };
  A.flUseName = () => { const sp = SP(); sp.name = sp.info.detectedName.replace(/^@/, ''); rs(); };
  A.flForm = (x) => { SP().form = x; rs(); };
  A.flStoreCat = (x) => { const sp = SP(); sp.storeCategory = sp.storeCategory === x ? '' : x; rs(); };
  A.flPCat = (x) => { const sp = SP(); sp.category = x; sp.subcategory = ''; rs(); };
  A.flPSub = (x) => { const sp = SP(); sp.subcategory = sp.subcategory === x ? '' : x; rs(); };
  A.i_flGq = (v) => { SP().gq = v; UI.debounce('flGq', () => { const b = $('#flGeo'); if (b) b.innerHTML = v.trim() ? UI.acHtml(v, { action: 'flGeo', limit: 6 }) : ''; }, 150); };
  A.flGeo = (id) => { SP().nodeId = id; rs(); };
  A.flGeoClear = () => { const sp = SP(); sp.nodeId = null; sp.gq = ''; rs(); };
  A.i_flAddr = (v) => { SP().address = v; };
  A.i_flNote = (v) => { SP().note = v; };
  A.i_flBq = (v) => { SP().bq = v; UI.debounce('flBq', () => { const keep = document.activeElement; rs(); const i = $('[data-i="flBq"]'); if (i && keep && keep.dataset && keep.dataset.i === 'flBq') { i.focus(); i.setSelectionRange(v.length, v.length); } }, 200); };
  A.flBiz = (id) => { SP().businessId = id; rs(); };
  A.flBizClear = () => { SP().businessId = null; rs(); };
  A.flForce = () => { const sp = SP(); sp.force = true; sp.dup = null; rs(); };
  A.flOpenDup = () => { const d = SP().dup[0]; UI.closeSheet(); UI.go(d.kind === 'item' ? 'item' : d.kind === 'business' ? 'business' : 'place', { id: d.entity.id }); };
  A.flSave = async () => {
    const sp = SP(); const name = (sp.name || '').trim();
    if (!sp.type) { UI.toast('請先選擇類型'); return; }
    if (!name) { UI.toast('請輸入名稱'); return; }
    if (sp.type === 'branch' && !sp.businessId) { UI.toast('分店要先選擇屬於哪個店家'); return; }
    if (!sp.force) { const dup = R().findEntityDuplicates({ url: sp.info && sp.info.url, sourceId: sp.info && sp.info.sourceId, name, type: sp.type, address: sp.address }); if (dup.length) { sp.dup = dup; rs(); UI.toast('這筆資料可能已經存在'); return; } }
    const input = { type: sp.type === 'branch' ? 'business' : sp.type, name, aliases: sp.aliases.split(/[、,，]/).map((x) => x.trim()).filter(Boolean), url: sp.info ? sp.info.url : null, platform: sp.info ? sp.info.platform : null,
      form: sp.form, storeCategory: sp.storeCategory, nodeId: sp.nodeId, address: sp.address.trim(), note: sp.note.trim(), businessId: sp.businessId, category: sp.category, subcategory: sp.subcategory };
    let res;
    if (sp.type === 'branch') { const g = sp.nodeId ? TM.geoFieldsFromNode(S.cfg, sp.nodeId) : {}; const pl = await UI.async(() => R().addBranch(sp.businessId, Object.assign(g, { name, address: input.address, note: input.note, sourceType: sp.info ? TM.sourceTypeOfPlatform(sp.info.platform) : 'manual', sourceUrl: sp.info ? sp.info.url : null, latitude: sp.info && sp.info.lat, longitude: sp.info && sp.info.lng })));
      if (pl && sp.info) await R().addLink('place', pl.id, { url: sp.info.url, platform: sp.info.platform }); res = pl ? { kind: 'place', entity: pl } : null; }
    else res = await UI.async(() => R().createFromLink(input));
    if (!res) return;
    UI.closeSheet();
    UI.toast('✓ 已加入我的資料，之後搜尋「' + name.slice(0, 8) + '」就找得到');
    UI.go(res.kind === 'item' ? 'item' : 'place', { id: res.entity.id, justCreated: true });
  };

  /* 外部連結列表（店家、分店、商品都可以有很多個） */
  UI.linksHtml = (kind, e) => {
    const ls = e.links || [];
    return UI.ds.section('外部連結', { en: 'LINKS', count: ls.length || null }) + (ls.length ? '<ul class="lnk">' + ls.map((l) => '<li><span class="src-tag">' + esc(TM.LINK_PLATFORM_LABEL[l.platform] || '網址') + '</span><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.title || l.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42)) + '</a><button class="x" data-a="linkDel" data-x="' + kind + ':' + e.id + ':' + l.id + '" aria-label="移除">' + UI.icon('close') + '</button></li>').join('') + '</ul>' : '<p class="ds-note">還沒有連結。Google 地圖、Instagram、Facebook、官方網站都可以加。</p>') +
      '<button class="sg-add" data-a="linkAddOpen" data-x="' + kind + ':' + e.id + '">＋ 新增連結</button>';
  };
  A.linkAddOpen = (x) => { const [kind, id] = x.split(':'); UI.openSheet('linkAdd', { kind, id, url: '' }); };
  UI.sheets.linkAdd = (sp) => ({ title: '新增外部連結', body: '<div class="field"><label>網址</label><input class="inp" type="url" inputmode="url" data-i="laUrl" value="' + esc(sp.url) + '" placeholder="https://"></div><p class="muted">會自動辨認是 Google 地圖、Instagram、Facebook 或其他網址；一般網址會記為官方網站。</p>', foot: '<button class="btn pri block" data-a="laSave">加入</button>' });
  A.i_laUrl = (v) => { SP().url = v.trim(); };
  A.laSave = async () => { const sp = SP(); const li = TM.parseLink(sp.url); if (!li) { UI.toast('請輸入以 https:// 開頭的網址'); return; } await UI.async(() => R().addLink(sp.kind, sp.id, { url: li.url, platform: li.platform === 'other_link' ? 'official_website' : li.platform }), '✓ 已加入連結'); UI.closeSheet(); UI.render(); };
  A.linkDel = (x) => { const [kind, id, lid] = x.split(':'); UI.async(() => R().removeLink(kind, id, lid), '已移除連結').then(() => UI.render()); };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ═════════ 商品／購買紀錄／旅行（旅行是購買紀錄的「可選」關聯，商品本身沒有旅行） ═════════ */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const R = () => S.repo, db = () => S.repo.db;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const P = () => UI.top().params;
  const tb = (t) => '<i class="tb tb-' + esc(t) + '">' + esc(TM.entityLabel(t)) + '</i>';
  const md = (d) => (d ? d.slice(5).replace('-', '/') : '');
  const rerender = () => { const y = window.scrollY; UI.render(); window.scrollTo(0, y); };

  /** 商品分類：大分類 → 子分類（和店家分類分開） */
  UI.productCatPicker = (d, aMain, aSub) => {
    const pc = S.cfg.productCategories || []; const cur = pc.find((c) => c.id === d.category);
    return '<div class="radio-l">' + pc.map((c) => '<button class="rb' + (d.category === c.id ? ' on' : '') + '" data-a="' + aMain + '" data-x="' + esc(c.id) + '"><i></i>' + esc(c.id) + '</button>').join('') + '</div>' +
      (cur && cur.subs.length ? '<div class="radio-l sub">' + cur.subs.map((x) => '<button class="rb' + (d.subcategory === x ? ' on' : '') + '" data-a="' + aSub + '" data-x="' + esc(x) + '"><i></i>' + esc(x) + '</button>').join('') + '</div>' : '') +
      (d.legacyCategory ? '<p class="muted" style="margin:6px 0 0">舊分類：' + esc(d.legacyCategory) + '</p>' : '');
  };
  A.itPCat = (x) => { const d = P().draft; d.category = d.category === x ? '' : x; d.subcategory = ''; rerender(); };
  A.itPSub = (x) => { const d = P().draft; d.subcategory = d.subcategory === x ? '' : x; rerender(); };
  const catText = (it) => (it.category ? it.category + (it.subcategory ? ' → ' + it.subcategory : '') : '');

  /** 購買紀錄頁上方：店家、分店、商品、商品分類（讓 NT$75 知道是什麼） */
  UI.purchaseHeadHtml = (it, pl) => {
    const b = (pl && pl.businessId && db().businesses[pl.businessId]) || (it.businessId && db().businesses[it.businessId]);
    const row = (k, v, a) => '<div class="prh-r"><span>' + k + '</span>' + (v ? '<b>' + v + '</b>' : '<i>尚未填寫</i>') + (a || '') + '</div>';
    return '<div class="prh">' + row('店家', b ? esc(b.name) : '') + row('分店', pl && pl.businessId ? esc(pl.name) : '') +
      row('商品', it.needsProduct ? '' : esc(it.name), it.needsProduct ? '<button class="linkbtn" data-a="needProdOpen" data-x="' + it.id + '">＋補充產品</button>' : '') + row('產品分類', esc(catText(it)), !it.category ? '<button class="linkbtn" data-a="needProdOpen" data-x="' + it.id + '">＋選分類</button>' : '') + '</div>';
  };
  /** 旅行：預設「不指定」；指定時檢查日期 */
  UI.purchaseTripHtml = (d) => {
    const trips = Object.values(db().trips).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')).slice(0, 8);
    const t = d.tripId && db().trips[d.tripId]; const prob = t && TM.purchaseTripProblem(d, t);
    return '<div class="field"><label>旅行（選填）</label><div class="radio-l"><button class="rb' + (!d.tripId ? ' on' : '') + '" data-a="prTrip" data-x=""><i></i>不指定</button>' +
      trips.map((x) => '<button class="rb' + (d.tripId === x.id ? ' on' : '') + '" data-a="prTrip" data-x="' + x.id + '"><i></i>' + esc(x.name) + (x.startDate ? '<small>' + md(x.startDate) + (x.endDate ? '～' + md(x.endDate) : '') + '</small>' : '') + '</button>').join('') + '</div>' +
      (prob ? '<div class="note dup" style="margin-top:8px">' + esc(prob) + '。<div class="btnrow" style="margin-top:6px"><button class="btn sm" data-a="prFixDate">修改購買日期</button><button class="btn sm" data-a="prTrip" data-x="">取消旅行關聯</button></div></div>' :
        t ? '<p class="muted" style="margin:6px 0 0">會出現在「' + esc(t.name) + '」' + (TM.purchaseInTrip(d, t) ? '的 DAY ' + String(Math.round((Date.parse(TM.purchaseDate(d)) - Date.parse(t.startDate)) / 864e5) + 1).padStart(2, '0') : '') + '。</p>' : '<p class="muted" style="margin:6px 0 0">不指定也可以儲存；不會因為日期相同就自動放進任何旅行。</p>') + '</div>';
  };

  /** 補充產品（舊紀錄沒有商品、或商品名稱其實是店名） */
  A.needProdOpen = (id) => { const it = db().items[id]; UI.openSheet('needProd', { id, name: it.needsProduct ? '' : it.name, category: it.category || '', subcategory: it.subcategory || '' }); };
  UI.sheets.needProd = (sp) => ({ title: '補充產品', body: '<div class="field"><label>商品名稱</label><input class="inp" data-i="npName" value="' + esc(sp.name) + '" placeholder="例：薏仁牛奶"></div><div class="field"><label>商品分類</label>' + UI.productCatPicker(sp, 'npCat', 'npSub') + '</div><p class="muted">原本的價格、日期、店家都保留。</p>', foot: '<button class="btn pri block" data-a="npSave">儲存</button>' });
  A.i_npName = (v) => { SP().name = v; };
  A.npCat = (x) => { const sp = SP(); sp.category = sp.category === x ? '' : x; sp.subcategory = ''; UI.renderSheet(); };
  A.npSub = (x) => { const sp = SP(); sp.subcategory = sp.subcategory === x ? '' : x; UI.renderSheet(); };
  A.npSave = async () => { const sp = SP(); const it = db().items[sp.id]; const nm = sp.name.trim(); const patch = { category: sp.category, subcategory: sp.subcategory }; if (nm) { patch.name = nm; patch.needsProduct = false; } else if (it.needsProduct) { UI.toast('請輸入商品名稱'); return; } await UI.async(() => R().updateItem(sp.id, patch), '✓ 已補充'); UI.closeSheet(); rerender(); };

  /** 商品頁：每一次購買（含旅行或「未指定旅行」）與相關旅行 */
  const baseBrand = UI.itemBrandHtml;
  UI.itemBrandHtml = (it) => {
    const recs = TM.pricesOf(db(), it.id).slice().sort((a, b) => TM.purchaseDate(b).localeCompare(TM.purchaseDate(a)));
    const trips = [...new Set(recs.map((r) => r.tripId).filter(Boolean))].map((id) => db().trips[id]).filter(Boolean);
    const need = it.needsProduct ? '<div class="note tr"><b>商品：尚未填寫</b><br>這筆原本只記了店家「' + esc(it.name || it.brand || '') + '」和價格。<div class="btnrow" style="margin-top:8px"><button class="btn sm pri" data-a="needProdOpen" data-x="' + it.id + '">＋補充產品</button></div></div>' : '';
    const cat = '<p class="pi-sub">' + (catText(it) ? '商品分類：' + esc(catText(it)) : '商品分類：尚未選擇') + ' <button class="linkbtn" data-a="needProdOpen" data-x="' + it.id + '">修改</button></p>';
    const list = recs.length ? UI.ds.section('購買紀錄', { en: 'PURCHASES', count: recs.length }) + '<ol class="buy-l">' + recs.map((r) => { const c = TM.computePrice(r); const pl = db().places[r.placeId]; const t = r.tripId && db().trips[r.tripId]; const inT = t && TM.purchaseInTrip(r, t);
      return '<li><button data-a="editPrice" data-x="' + r.id + '"><span class="bd">' + esc((TM.purchaseDate(r) || '日期未填').replace(/-/g, '/')) + '</span><span class="bm"><b>' + (c.final != null ? UI.price(c.final, r.currency, { fx: r.fxAtRecord }) : '金額未填') + (r.quantity > 1 ? ' ×' + r.quantity : '') + '</b><small>' + esc(pl ? pl.name : '尚未填寫購買地點') + '</small></span><span class="bt">' + (t ? esc(t.name) + (inT ? '' : '（日期不符）') : '未指定旅行') + '</span></button></li>'; }).join('') + '</ol>' : '';
    const rel = trips.length ? UI.ds.section('相關旅行', { en: 'TRIPS' }) + '<div class="chips">' + trips.map((t) => '<button class="chip sm" data-a="openTrip" data-x="' + t.id + '">' + esc(t.name) + '</button>').join('') + '</div>' : '';
    return need + cat + (baseBrand ? baseBrand(it).replace(/<div class="lvl">我的購買紀錄<\/div>[\s\S]*$/, '') : '') + list + rel + UI.linksHtml('item', it);
  };

  /* ═════════ 新增購買：從店家／分店（不帶旅行）或從旅行 DAY（帶旅行與日期） ═════════ */
  A.bizBuy = (bid) => { const brs = R().branchesOf(bid); if (brs.length === 1) return A.prodPickOpen(brs[0].id); UI.openSheet('buyFlow', { step: 'shop', q: '', businessId: bid, tripId: null, date: null }); };
  A.tripBuy = (tid, el) => UI.openSheet('buyFlow', { step: 'shop', q: '', tripId: tid, date: (el && el.dataset.y) || null });
  /** 「在哪裡買的？」搜尋結果：只有這一區會隨輸入更新（輸入框本身不重畫，所以不會閃、不會清空、不會跳游標或失焦） */
  const bfResHtml = (sp) => {
    const n = TM.entityNorm(sp.q || '');
    let shops;
    if (sp.businessId) shops = R().branchesOf(sp.businessId);
    else { const all = Object.values(db().places).filter((p) => !p.deleted && (p.businessId || ['shop', 'food'].includes(p.category)) && (!sp.area || p.tourismId === sp.area || p.adminId === sp.area)); shops = (n ? all.filter((p) => TM.entityNorm([p.name, p.brand, ...(p.aliases || [])].join('|')).includes(n)) : all.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))).slice(0, 10); }
    // 搜尋也找商圈名稱（還沒有店家的商圈也能選，例：中山商圈、池袋）
    const areaHits = !sp.businessId && n ? Object.values(S.cfg.nodes || {}).filter((x) => x.level === 'tourism' && !x.hidden && TM.entityNorm(x.name).includes(n) && x.id !== sp.area).slice(0, 5) : [];
    const areaHitHtml = areaHits.length ? '<div class="ixl">' + areaHits.map((x) => { const up = UI.node(x.parent); return '<button class="ix" data-a="bfArea" data-x="' + esc(x.id) + '"><span class="ix-n">' + UI.icon('pin') + '</span><span class="ix-tx"><b>' + esc(x.name) + '</b><small>商圈' + (up ? '・' + esc(up.name) : '') + '</small></span></button>'; }).join('') + '</div>' : '';
    return '<div class="ixl">' + shops.map((p) => '<button class="ix" data-a="bfShop" data-x="' + p.id + '"><span class="ix-n">' + UI.icon('shop') + '</span><span class="ix-tx"><b>' + esc(p.name) + '</b><small>' + tb(TM.entityOfPlace(p)) + ' ' + esc(UI.areaText(p) || '尚未填寫地址') + '</small></span></button>').join('') + '</div>' +
      (!sp.businessId && sp.area && !shops.length ? '<p class="muted">「' + esc(UI.node(sp.area).name) + '」還沒有記錄過店家。</p>' : '') + areaHitHtml +
      (sp.q || sp.area ? '<button class="sg-add" data-a="bfNewShop" data-y="' + esc(sp.q || '') + '">＋ 建立店家' + (sp.q ? '「' + esc(sp.q) + '」' : '') + (sp.area && UI.node(sp.area) ? '<small>在「' + esc(UI.node(sp.area).name) + '」</small>' : '') + '</button>' : '') +
      '<button class="sg-add" data-a="bfShop" data-x="">不指定店家，直接選商品</button>';
  };
  UI.sheets.buyFlow = (sp) => {
    const t = sp.tripId && db().trips[sp.tripId];
    const ctx = t ? '<div class="ctx-tag">' + UI.icon('trip') + ' ' + esc(t.name) + (sp.date ? '　' + esc(sp.date.replace(/-/g, '/')) : '') + '</div>' : '';
    // 商圈：有店家的商圈／旅遊區排成一列，點了只看那個商圈的店（日常逛街也能直接選）
    const areaIds = sp.businessId ? [] : [...new Set((sp.area ? [sp.area] : []).concat(Object.values(db().places).filter((p) => !p.deleted && (p.businessId || ['shop', 'food'].includes(p.category)) && p.tourismId).map((p) => p.tourismId)))].filter((id) => UI.node(id));
    const areas = areaIds.length ? '<div class="field" style="margin:0 0 8px"><label>商圈</label><div class="chips">' + '<button class="chip sm' + (!sp.area ? ' on' : '') + '" data-a="bfArea" data-x="">全部</button>' + areaIds.map((id) => '<button class="chip sm' + (sp.area === id ? ' on' : '') + '" data-a="bfArea" data-x="' + esc(id) + '">' + esc(UI.node(id).name) + '</button>').join('') + '</div></div>' : '';
    return { title: '在哪裡買的？',
      body: ctx + (!t && sp.daily ? '<div class="ctx-tag">' + UI.icon('item') + ' 日常購物（不屬於任何旅行）</div>' : '') + areas + (sp.businessId ? '' : '<div class="searchbox">' + UI.icon('search') + '<input data-i="bfQ" type="search" enterkeyhint="search" placeholder="搜尋店家、分店或商圈" value="' + esc(sp.q) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>') +
        '<div id="bfRes">' + bfResHtml(sp) + '</div>' };
  };
  A.i_bfQ = (v) => { const sp = SP(); if (!sp) return; sp.q = v; UI.debounce('bfQ', () => { const box = $('#bfRes'); if (box && S.sheet && S.sheet.name === 'buyFlow') box.innerHTML = bfResHtml(S.sheet.params); }, 120); };
  A.bfArea = (id) => { const sp = SP(); const fromSearch = id && sp.area !== id && !document.querySelector('.sheet .chips [data-a="bfArea"][data-x="' + id + '"]'); sp.area = sp.area === id || !id ? null : id; if (fromSearch) sp.q = ''; UI.renderSheet(); };
  /** 建立店家：選了商圈就把店家放在那個商圈 */
  A.bfNewShop = (x, el) => { const area = SP().area; A.fromLinkOpen('manual', el); if (area && S.sheet && S.sheet.params) { S.sheet.params.nodeId = area; UI.renderSheet(); } };
  A.bfShop = (pid) => { const sp = SP(); A.prodPickOpen(pid || null, { tripId: sp.tripId, date: sp.date }); };

  /** 你買了什麼？（店家已知就不再問地點；商品沒有旅行欄位，旅行只記在這次購買） */
  A.prodPickOpen = (placeId, ctx) => UI.openSheet('prodPick', { placeId: placeId || null, q: '', tripId: (ctx && ctx.tripId) || null, date: (ctx && ctx.date) || null });
  UI.sheets.prodPick = (sp) => {
    const pl = sp.placeId && db().places[sp.placeId]; const b = pl && pl.businessId && db().businesses[pl.businessId]; const t = sp.tripId && db().trips[sp.tripId];
    return { title: '你買了什麼？',
      body: '<div class="prh">' + (pl ? '<div class="prh-r"><span>店家</span><b>' + esc(b ? b.name : pl.name) + '</b></div>' + (b ? '<div class="prh-r"><span>分店</span><b>' + esc(pl.name) + '</b></div>' : '') + '<div class="prh-r"><span>購買地點</span>' + (pl.address || UI.areaText(pl) ? '<b>' + esc(pl.address || UI.areaText(pl)) + '</b>' : '<i>尚未填寫地址</i>') + '</div>' : '<div class="prh-r"><span>店家</span><i>不指定</i></div>') +
        '<div class="prh-r"><span>旅行</span>' + (t ? '<b>' + esc(t.name) + (sp.date ? '　' + esc(sp.date.replace(/-/g, '/')) : '') + '</b>' : '<i>不指定</i>') + '</div></div>' +
        '<div class="searchbox">' + UI.icon('search') + '<input data-i="ppQ" type="search" placeholder="商品名稱，例：薏仁牛奶" value="' + esc(sp.q) + '" autocomplete="off"></div><div id="ppRes">' + ppRes(sp) + '</div>',
      after: () => { const i = $('[data-i="ppQ"]'); if (i && !sp.focused) { sp.focused = true; setTimeout(() => i.focus(), 60); } } };
  };
  function ppRes(sp) {
    const pl = sp.placeId && db().places[sp.placeId]; const bid = pl && pl.businessId; const q = TM.entityNorm(sp.q || '');
    const own = bid ? R().productsOf(bid) : pl ? Object.values(db().items).filter((it) => !it.deleted && (it.placeIds || []).includes(sp.placeId)) : [];
    const other = q ? Object.values(db().items).filter((it) => !it.deleted && it.kind === 'product' && !own.includes(it) && TM.entityNorm([it.brand, it.name, ...(it.aliases || [])].join('')).includes(q)).slice(0, 6) : [];
    const list = own.filter((it) => !q || TM.entityNorm([it.brand, it.name].join('')).includes(q)).concat(other);
    return (list.length ? '<div class="ixl">' + list.map((it) => '<button class="ix" data-a="ppPick" data-x="' + it.id + '"><span class="ix-n">' + UI.icon('item') + '</span><span class="ix-tx"><b>' + esc(UI.itemTitle(it)) + '</b><small>' + tb('product') + ' ' + esc([catText(it), own.includes(it) ? '這家的商品' : '其他地方買過'].filter(Boolean).join('　')) + '</small></span></button>').join('') + '</div>' : '') +
      (sp.q.trim() ? '<button class="sg-add" data-a="ppNew">＋ 新增商品「' + esc(sp.q.trim()) + '」<small>' + (pl ? '店家、分店、購買地點自動帶入' : '之後可以補店家') + '</small></button>' : '<p class="muted">輸入商品名稱，或選上面買過的商品</p>');
  }
  A.i_ppQ = (v) => { SP().q = v; UI.debounce('ppQ', () => { const b = $('#ppRes'); if (b) b.innerHTML = ppRes(SP()); }, 140); };
  const goPrice = (itemId, sp) => { UI.closeSheet(); UI.go('price', UI.newPriceParams(itemId, sp.placeId, { tripId: sp.tripId, date: sp.date, noLastPlace: !sp.placeId })); };
  A.ppPick = async (itemId) => { const sp = SP(); if (sp.placeId) await UI.async(() => R().linkItemPlace(itemId, sp.placeId)); goPrice(itemId, sp); };
  A.ppNew = async () => { const sp = SP(); const name = sp.q.trim(); const it = sp.placeId ? await UI.async(() => R().addProductAt(sp.placeId, name)) : await UI.async(() => R().createItem({ kind: 'product', name, placeIds: [] })); if (!it) return; UI.toast('✓ 已建立商品，接著填價格'); goPrice(it.id, sp); };

  /** 旅行頁「買到的東西」：只讀 tripId＝這趟、且購買日在旅行期間的購買紀錄，依購買日分 DAY */
  UI.tripBoughtHtml = (t) => {
    const groups = TM.purchasesOfTrip(db(), t);
    const n = groups.reduce((s, g) => s + g.records.length, 0);
    return '<div id="bought"></div>' + UI.ds.section('買到的東西', { en: 'BOUGHT', count: n || null }) + (n ? groups.map((g) => '<div class="bt-day"><div class="bt-dh">DAY ' + String(g.day).padStart(2, '0') + '｜' + esc(md(g.date)) + '</div><ul class="bt-l">' + g.records.map((r) => {
      const it = db().items[r.itemId] || {}; const c = TM.computePrice(r); const pl = db().places[r.placeId];
      return '<li><button data-a="openItem" data-x="' + esc(r.itemId) + '">' + (it.category ? '<span class="bt-c">' + esc(it.category) + '</span>' : '') + '<b>' + (it.needsProduct || !it.name ? '<i>尚未填寫商品</i>' : esc(it.name)) + '</b><small>' + esc([pl ? pl.name : '', c.final != null ? TM.priceText(c.final, r.currency, null, r.fxAtRecord) : ''].filter(Boolean).join('　')) + '</small></button></li>'; }).join('') + '</ul></div>').join('') :
      '<p class="ds-note">還沒有指定給這趟旅行的購買紀錄。在上面每一天點「＋購買」新增；平常記的購買不會自動出現在這裡。</p>');
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ═════════ 日常購物（2026-11-14）：不用先建立旅行，直接記錄平常在某個商圈／店家買的東西 ═════════
 * 購買紀錄本來就可以「不指定旅行」；這裡補上看得到的入口（新增選單、旅行頁、我的頁）和一個總覽頁。 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc;
  const db = () => S.repo.db;
  A.dailyBuy = () => { S.sheet = null; UI.openSheet('buyFlow', { step: 'shop', q: '', tripId: null, date: UI.today(), daily: true, area: null }); };
  A.openDaily = () => UI.go('daily', {});
  UI.views.daily = () => {
    const recs = Object.values(db().prices || {}).filter((r) => !r.deleted && !r.tripId && db().items[r.itemId] && !db().items[r.itemId].deleted)
      .sort((a, b) => (TM.purchaseDate(b) || '').localeCompare(TM.purchaseDate(a) || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
    const byDay = {}; for (const r of recs) { const d = TM.purchaseDate(r) || '日期未填'; (byDay[d] = byDay[d] || []).push(r); }
    const row = (r) => { const it = db().items[r.itemId]; const pl = db().places[r.placeId]; const c = TM.computePrice(r); const area = pl && (UI.node(pl.tourismId) || UI.node(pl.adminId));
      return '<button class="row" data-a="editPrice" data-x="' + esc(r.id) + '"><span class="body"><span class="nm">' + esc(UI.itemTitle(it)) + '</span><span class="meta">' + esc(pl ? pl.name : '店家未填') + (area ? '・' + esc(area.name) : '') + '</span></span><span class="meta"><b>' + UI.price(c.final, r.currency, { fx: r.fxAtRecord }) + '</b></span></button>'; };
    return { live: true, html: UI.ds.pageHeader({ eyebrow: 'EVERYDAY', title: '日常購物', sub: '不屬於任何旅行的購買紀錄・' + recs.length + ' 筆', back: true, right: '<button class="ds-pill" data-a="dailyBuy">＋ 記錄購物</button>' }) +
      (recs.length ? Object.keys(byDay).map((d) => UI.ds.kicker(d.replace(/-/g, '/')) + '<div class="list">' + byDay[d].map(row).join('') + '</div>').join('')
        : UI.ds.empty('還沒有日常購物', '平常逛街買的東西，不用先建立旅行：選商圈或店家 → 輸入商品 → 填價格就好。', '<button class="ds-cta" data-a="dailyBuy">＋ 記錄購物</button>')) };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
