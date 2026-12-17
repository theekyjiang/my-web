/* 我的旅行地圖 — 介面層（第二部分：地點、新增、編輯、造訪、標籤、旅行、收藏、設定、資料檢查、比較、匯入匯出）*/
(function (root) {
  const D = root.TM_DEFAULTS, TM = root.TM, TMS = root.TMStore, TMM = root.TMMap, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const R = () => S.repo, db = () => S.repo.db;
  const WEEK = [1, 2, 3, 4, 5, 6, 0];
  const clone = (o) => JSON.parse(JSON.stringify(o == null ? null : o));
  const tog = (arr, v) => ((arr || []).includes(v) ? arr.filter((x) => x !== v) : (arr || []).concat(v));
  const P = () => UI.top().params;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const tagLabel = (id) => { const t = S.cfg.tag[id]; return t ? (t.icon ? t.icon + ' ' : '') + t.label : id; };
  const chip = (on, a, x, label, extra, cls) => '<button class="chip sm' + (on ? ' on' : '') + (cls ? ' ' + cls : '') + '" data-a="' + a + '" data-x="' + esc(x) + '"' + (extra || '') + '>' + label + '</button>';

  /* ═════════════ 新增入口 ═════════════ */
  UI.sheets.addMenu = (sp) => {
    const all = [['visited', 'pin', '地點', '新增一個去過的地方'], ['wish', 'wish', '想去的地點', '名稱、地區、分類就好'], ['trip', 'route', '旅行', '新增一趟旅行'],
      ['daily', 'item', '日常購物', '不用旅行：選商圈／店家 → 商品 → 價格'], ['item:product', 'item', '商品', '品牌、價格、折扣'], ['item:food', 'food', '食物', '吃過、想再吃的'], ['stay', 'stay', '住宿', ''], ['person', 'people', '同行者', '家人、朋友'],
      ['item:reminder', 'star', '下次記得', '下次要買、要吃、要做的事'], ['place', 'shop', '店家', ''], ['sight', 'sight', '景點', '']];
    const first = (sp && sp.first) || 'visited';
    all.sort((x, y) => (y[0] === first) - (x[0] === first));
    return { title: '新增',
      body: '<div class="list">' + all.map(([k, e, t, d]) => '<button class="row" data-a="addFlow" data-x="' + k + '"' + (sp && sp.placeId && k.startsWith('item:') ? ' data-p="' + sp.placeId + '"' : '') + '><span class="ic">' + UI.icon(e) + '</span><span class="body"><span class="nm">' + t + '</span>' + (d ? '<span class="meta">' + d + '</span>' : '') + '</span></button>').join('') + '</div>' };
  };
  const FLOWS = {
    visited: { title: '去過的地方', steps: ['search', 'geo', 'category', 'visit', 'tags', 'revisit', 'extra'] },
    wish: { title: '想去的地方', steps: ['search', 'geo', 'category', 'source'] },
    place: { title: '新增店家', steps: ['search', 'geo', 'category', 'address', 'hours'] },
    stay: { title: '新增住宿', steps: ['search', 'geo', 'address', 'hours'], category: 'stay' },
    sight: { title: '新增景點', steps: ['search', 'geo', 'category', 'address', 'hours'], category: 'sight', sub: true },
    food: { title: '新增餐廳', steps: ['search', 'geo', 'category', 'address', 'hours'], category: 'food', sub: true },
    cafe: { title: '新增咖啡', steps: ['search', 'geo', 'address', 'hours'], category: 'food', subcategory: '咖啡' },
    shop: { title: '新增購物', steps: ['search', 'geo', 'category', 'address', 'hours'], category: 'shop', sub: true },
    move: { title: '新增交通', steps: ['search', 'geo', 'category', 'address', 'hours'], category: 'move', sub: true },
    other: { title: '新增其他地點', steps: ['search', 'geo', 'category', 'address', 'hours'], category: 'other', sub: true },
  };
  A.addFlow = (mode, el) => {
    if (mode.startsWith('item:')) { S.sheet = null; UI.renderSheet(); return el && el.dataset.p ? A.newItem(el.dataset.p, { dataset: { y: mode.slice(5) } }) : A.addItemFlow(mode.slice(5)); }
    if (mode === 'trip') return A.newTrip();
    if (mode === 'daily') return A.dailyBuy();
    if (mode === 'person') { S.sheet = null; UI.renderSheet(); return A.personNew(); }
    const nodeId = el && el.dataset.z;
    const flow = FLOWS[mode] || FLOWS.place;
    const draft = { name: (el && el.dataset.y) || '', category: flow.category || null, subcategory: flow.subcategory || null, countryId: null, regionId: null, cityId: null, adminId: null, tourismId: null,
      address: '', googleMapsUrl: '', latitude: null, longitude: null, openingHours: null, specialOpeningHours: [], website: '', photos: [], wishlist: mode === 'wish' };
    if (nodeId) Object.assign(draft, TM.geoFieldsFromNode(S.cfg, nodeId));
    const visit = { visitDate: UI.today(), tripId: null, rating: null, revisit: null, feelingTags: [], negTags: [], companions: [], personalNote: '', photos: [] };
    S.sheet = null; UI.renderSheet();
    UI.go('add', { mode, step: 0, draft, visit, placeId: null, geoCursor: nodeId || null, tagUI: {} });
  };

  UI.views.add = (p) => {
    const flow = FLOWS[p.mode];
    const steps = flow.steps.filter((s) => !(p.placeId && ['geo', 'category', 'address', 'hours', 'source'].includes(s)));
    const step = steps[p.step];
    const d = p.draft, v = p.visit;
    const bar = '<div class="steps">' + steps.map((s, i) => '<i class="' + (i <= p.step ? 'on' : '') + '"></i>').join('') + '</div>';
    const existing = p.placeId ? db().places[p.placeId] : null;
    let body = '', title = '';
    if (step === 'search') {
      title = '店名／地點名稱';
      const q = d.name.trim();
      const matches = placeMatches(q);
      body = '<input class="inp" id="addName" data-f="name" data-i="addName" placeholder="輸入名稱，例：ABC Drug" value="' + esc(d.name) + '" autocomplete="off" enterkeyhint="next">' +
        '<div id="addMatches">' + matchesHtml(matches, q, p.mode) + '</div>';
    } else if (step === 'geo') {
      title = '選擇目的地';
      body = '<p class="muted" style="margin:0 0 10px">直接點選熱門目的地；找不到再用「自訂地點」。之後都可以再改。</p>' + UI.placeDestHtml(p, 'add');
    } else if (step === 'category') {
      title = '分類';
      const cats = S.cfg.categories.filter((c) => !c.hidden);
      body = '<div class="tiles">' + cats.map((c) => '<button class="tile' + (d.category === c.id ? ' on' : '') + '" style="' + (d.category === c.id ? 'border-color:var(--primary);background:var(--primary-soft)' : '') + '" data-a="addCat" data-x="' + c.id + '"><span class="e">' + UI.catIcon(c) + '</span>' + esc(c.label) + '</button>').join('') + '</div>' +
        (d.category && (UI.cat(d.category).subs || []).length ? '<div class="lvl" style="margin-top:14px">子分類（選填）</div><div class="chips">' + UI.cat(d.category).subs.map((s) => chip(d.subcategory === s, 'addSub', s, esc(s))).join('') + '</div>' : '');
    } else if (step === 'visit') {
      title = '這次造訪';
      const plx = existing || d;
      if (v.tripId == null && v.tripChoice !== 'none' && !p.tripEditing) { const a = TM.autoTripFor(S.cfg, db(), plx, v.visitDate); if (a.tripId) { v.tripId = a.tripId; v.tripAuto = true; } }
      body = '<div class="field"><label>日期</label>' + UI.dateField(v.visitDate, 'i:vDate') + '</div>' +
        '<div class="field"><label>我的評價</label>' + ratingPicker(v.rating, 'vRating') + '</div>' +
        '<div class="field"><label>旅程</label><div id="vtrip">' + UI.visitTripHtml(v, plx) + '</div>' + (p.newTrip ? tripPicker(v, d) : '') + '</div>';
    } else if (step === 'tags') {
      title = '我的感受';
      body = '<p class="muted" style="margin:0 0 8px">可以多選。點一次＝有，再點一次＝明確沒有（✕），再點取消。</p>' + UI.tagPickerHtml(v, existing ? existing.category : d.category, p.tagUI, 'visit', true);
    } else if (step === 'revisit') {
      title = '還想再去嗎？';
      body = '<div style="display:grid;gap:8px">' + S.cfg.revisits.map((r) => '<button class="btn block' + (v.revisit === r.id ? ' pri' : '') + '" style="justify-content:flex-start;font-weight:500" data-a="vRevisit" data-x="' + r.id + '">' + r.icon + ' ' + esc(r.label) + '</button>').join('') + '</div>';
    } else if (step === 'extra') {
      title = '其他（都可以不填）';
      body = '<div class="field"><label>一句話備註</label><textarea class="inp" data-f="personalNote" data-scope="visit" placeholder="例：下次來還會再買。">' + esc(v.personalNote) + '</textarea></div>' +
        '<div class="field"><label>同行者</label>' + companionPicker(v.companions, 'vComp') + '</div>' +
        '<div class="field"><label>照片</label>' + photoInput('visitDraft') + photosHtml(v.photos, 'vPhotoDel') + '</div>';
    } else if (step === 'source') {
      title = '在哪裡看到的？（選填）';
      body = '<div class="field"><label>網址（官網、文章、社群貼文都可以）</label><input class="inp" type="url" data-f="website" value="' + esc(d.website) + '" placeholder="https://"></div>' +
        '<div class="field"><label>Google Maps 連結（選填）</label><input class="inp" type="url" data-i="gmapUrl" value="' + esc(d.googleMapsUrl) + '" placeholder="貼上 Google Maps 分享連結"><div id="gmapHint">' + gmapHint(d) + '</div></div>' +
        '<div class="field"><label>標記來源</label><div class="chips">' + ['網路看到', '朋友推薦', '家人推薦', '社群看到'].map((l) => { const t = S.cfg.tags.find((x) => x.label === l); return t ? chip((d.tags || []).includes(t.id), 'addSrcTag', t.id, esc(tagLabel(t.id))) : ''; }).join('') + '</div></div>';
    } else if (step === 'address') {
      title = '地址與位置';
      body = UI.locationEditorHtml(d) + '<p class="muted">沒有正式地址就留空，會顯示「尚未填寫地址」，系統不會自己猜。</p>';
    } else if (step === 'hours') {
      title = '營業時間';
      body = '<p class="muted" style="margin:0 0 8px">不知道就跳過，搜尋時會歸在「營業時間未知」，不會被排除。</p>' + UI.hoursEditorHtml(d);
    }
    const last = p.step === steps.length - 1;
    const canSave = !!(existing || d.name.trim());
    const subject = existing ? '<div class="note">' + UI.icon('pin') + ' ' + esc(existing.name) + ' · ' + esc(UI.areaText(existing) || '') + '（已有的地點，這次只新增造訪紀錄）</div>' : '';
    return {
      form: true,
      html: UI.header(flow.title, { right: '<span class="muted">' + (p.step + 1) + '/' + steps.length + '</span>' }) + bar + subject +
        '<div class="stephead">' + (p.step + 1) + ' / ' + steps.length + '</div><h2 class="steptitle">' + title + '</h2>' + body +
        '<div style="height:90px"></div><div class="stickyfoot"><div class="inner btnrow">' +
        (p.step > 0 ? '<button class="btn" style="flex:0 0 auto" data-a="addPrev">‹</button>' : '') +
        (!last ? '<button class="btn" data-a="addNext" ' + (step === 'search' && !canSave ? 'disabled' : '') + '>' + (step === 'search' ? '下一步' : '跳過／下一步') + '</button>' : '') +
        '<button class="btn pri" data-a="addSave" ' + (canSave ? '' : 'disabled') + '>' + (last ? '完成' : '先儲存') + '</button></div></div>',
      after: () => { if (step === 'search') { const el = $('#addName'); if (el && !p.focused) { el.focus(); p.focused = true; } } if (step === 'geo') UI.destAfter(); },
    };
  };
  /** 先搜尋既有地點（前綴／包含／別名／地址），再搜尋精選地點；避免同一家店建立兩筆 */
  function placeMatches(q) {
    if (!q || !TM.longEnough(q)) return [];
    const r = TM.searchAll(S.cfg, db(), q, { limit: 12 });
    const seen = new Set(); const out = [];
    for (const it of r.all || r.items) {
      if (it.kind === 'place' && !seen.has(it.id)) { seen.add(it.id); out.push({ x: it.place, kind: 'place' }); }
      else if (it.kind === 'business') for (const b of it.branches || []) { if (!seen.has(b.id)) { seen.add(b.id); out.push({ x: b, kind: 'place' }); } }
      else if (it.kind === 'poi') out.push({ poi: it.node, kind: 'poi', path: it.path });
      if (out.length >= 8) break;
    }
    // 舊的相似度比對（打錯字、舊名稱）補在後面
    for (const x of Object.values(db().places)) { if (x.deleted || seen.has(x.id)) continue; if (TM.similarity(q, x.name, x.previousNames) >= 0.45) { seen.add(x.id); out.push({ x, kind: 'place' }); } if (out.length >= 10) break; }
    return out;
  }
  function matchesHtml(matches, q, mode) {
    if (matches.some((m) => m.kind)) {
      if (!q) return '<p class="muted" style="margin-top:10px">先搜尋，避免重複建立同一家店。</p>';
      const mine = matches.filter((m) => m.kind === 'place'), pois = matches.filter((m) => m.kind === 'poi');
      const TL = (D.POI_TYPE_LABEL || {});
      return (mine.length ? '<div class="lvl">我的地點（選這裡，不會重複建立）</div><div class="ixl">' + mine.map((m) => '<button class="ix" data-a="addUseExisting" data-x="' + m.x.id + '"><span class="ix-n">' + UI.catIcon(m.x.category) + '</span><span class="ix-tx"><b>' + esc(m.x.name) + '</b><small>【' + esc(UI.placeType(m.x)) + '】' + esc(UI.areaText(m.x) || '') + '</small></span>' + (UI.wantLabel(m.x) ? '<span class="ix-f"><i class="' + UI.wantLabel(m.x)[1] + '">' + UI.wantLabel(m.x)[0] + '</i></span>' : '') + '</button>').join('') + '</div>' : '') +
        (pois.length ? '<div class="lvl">內建地點</div><div class="ixl">' + pois.map((m) => '<button class="ix" data-a="addUsePoi" data-x="' + m.poi.id + '"><span class="ix-n">' + UI.catIcon(m.poi.category) + '</span><span class="ix-tx"><b>' + esc(m.poi.name) + '</b><small>【' + esc(TL[m.poi.type] || '景點') + '】' + esc(m.path.slice(1).join('・')) + '</small></span></button>').join('') + '</div>' : '') +
        '<button class="btn soft block" style="margin-top:12px" data-a="addNext">＋ 建立新地點「' + esc(q) + '」</button>';
    }
    if (!q) return '<p class="muted" style="margin-top:10px">先搜尋，避免重複建立同一家店。</p>';
    return (matches.length ? '<div class="lvl">已經有的地點</div><div class="list">' + matches.map((m) => '<button class="row" data-a="addUseExisting" data-x="' + m.x.id + '"><span class="ic">' + UI.thumb(m.x) + '</span><span class="body"><span class="nm">' + esc(m.x.name) + (m.x.archived ? ' <span class="pill unknown">已封存</span>' : '') + '</span><span class="meta">' + esc([UI.cat(m.x.category) && UI.cat(m.x.category).label, UI.areaText(m.x)].filter(Boolean).join(' · ')) + ((m.x.previousNames || []).length ? ' · 曾用名 ' + esc(m.x.previousNames.join('、')) : '') + '</span></span><span class="muted" style="font-size:12px;align-self:center">' + (mode === 'visited' ? '新增造訪 ›' : '使用 ›') + '</span></button>').join('') + '</div>' : '') +
      '<button class="btn soft block" style="margin-top:12px" data-a="addNext">＋ 建立新地點「' + esc(q) + '」</button>';
  }
  A.i_addName = (val, el) => { P().draft.name = val; const box = $('#addMatches'); if (box) { const q = val.trim(); UI.debounce('addName', () => { const b2 = $('#addMatches'); if (b2) b2.innerHTML = matchesHtml(placeMatches(q), q, P().mode); }, 150); }
    document.querySelectorAll('[data-a="addSave"],[data-a="addNext"]').forEach((b) => { if (b.closest('.stickyfoot')) b.disabled = !val.trim(); }); };
  A.addUsePoi = async (poiId) => { const pl = await UI.async(() => R().placeFromPoi(poiId)); if (!pl) return; S.cfg = R().config(); A.addUseExisting(pl.id); };
  /** 地點類型（給使用者看的）：商家／景點／住宿／交通 */
  UI.placeType = (x) => { if (TM.entityOfPlace && (x.entityType || x.businessId)) { const e = TM.entityOfPlace(x); return TM.entityLabel(e); } if (x.curatedId && S.cfg.pois[x.curatedId]) return (D.POI_TYPE_LABEL || {})[S.cfg.pois[x.curatedId].type] || '景點'; return { food: '商家・餐飲', shop: '商家・購物', sight: '景點', exp: '體驗', stay: '住宿', move: '交通', other: '商家' }[x.category] || '地點'; };
  A.addUseExisting = (id) => {
    const p = P(); const x = db().places[id];
    if (p.mode === 'visited') { p.placeId = id; p.step = 0; p.visit.tripId = p.visit.tripId || null; p.visit.createdFrom = p.visit.tripId ? 'trip' : 'search'; p.steps = null; const steps = FLOWS.visited.steps.filter((s) => !['geo', 'category'].includes(s)); p.step = steps.indexOf('visit'); UI.render(true); return; }
    if (p.mode === 'wish') { UI.async(() => R().updatePlace(id, { wishlist: true, archived: false }), '已加入「想去」'); UI.go('place', { id }, { replace: true }); return; }
    UI.go('place', { id }, { replace: true });
  };
  const flowSteps = (p) => FLOWS[p.mode].steps.filter((s) => !(p.placeId && ['geo', 'category', 'address', 'hours', 'source'].includes(s)));
  A.addNext = () => { const p = P(); const n = flowSteps(p).length; if (p.step < n - 1) { p.step++; UI.render(true); } };
  A.addPrev = () => { const p = P(); if (p.step > 0) { p.step--; UI.render(true); } };
  A.addCat = (x) => { const d = P().draft; d.category = d.category === x ? null : x; d.subcategory = null; UI.render(); };
  A.addSub = (x) => { const d = P().draft; d.subcategory = d.subcategory === x ? null : x; UI.render(); };
  A.addSrcTag = (x) => { const d = P().draft; d.tags = tog(d.tags || [], x); UI.render(); };
  A.vRating = (x) => { const v = draftVisit(); v.rating = v.rating === x ? null : x; rerender(); };
  A.vRevisit = (x) => { const v = draftVisit(); v.revisit = v.revisit === x ? null : x; rerender(); };
  A.vComp = (x) => { const v = draftVisit(); v.companions = tog(v.companions, x); rerender(); };
  A.vTrip = (x) => { const v = draftVisit(); v.tripId = v.tripId === x ? null : x; v.tripChoice = null; v.tripAuto = false; P().tripEditing = false; const tr = v.tripId && db().trips[v.tripId]; if (tr && !(v.companions || []).length && (tr.participants || []).length) v.companions = tr.participants.slice(); rerender(); };
  A.vNewTrip = () => { const p = P(); p.newTrip = { name: '', startDate: draftVisit().visitDate, endDate: draftVisit().visitDate }; rerender(); };
  A.vNewTripSave = async () => {
    const p = P(); const nt = p.newTrip; if (!nt || !nt.name.trim()) return UI.toast('請輸入旅行名稱');
    const pl = p.placeId ? db().places[p.placeId] : p.draft;
    const t = await UI.async(() => R().createTrip({ name: nt.name.trim(), startDate: nt.startDate, endDate: nt.endDate, countryId: pl && pl.countryId, regionId: pl && pl.regionId, destinations: pl && (pl.cityId || pl.regionId) ? [pl.cityId || pl.regionId] : [] }));
    if (t) { draftVisit().tripId = t.id; p.newTrip = null; rerender(); }
  };
  A.i_newTripName = (v) => { P().newTrip.name = v; };
  const draftVisit = () => (UI.top().view === 'visit' ? P().draft : P().visit);
  const rerender = () => { const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  // data-scope="visit" 的欄位寫到 visit 草稿
  const _set = UI.setDraftField;
  UI.setDraftField = (el) => {
    if (el.dataset.scope === 'visit' && UI.top().view === 'add') { const v = P().visit; v[el.dataset.f] = el.value; return; }
    if (el.dataset.scope === 'newTrip') { P().newTrip[el.dataset.f] = el.value; return; }
    return _set(el);
  };

  A.addSave = async () => {
    const p = P(); const d = p.draft, v = p.visit;
    if (!p.placeId && !d.name.trim()) return UI.toast('請先輸入名稱');
    if (!p.placeId && !p.dupChecked) {
      const dups = R().findDuplicates(d).filter((x) => x.score >= 1.2 || x.reasons.includes('名稱相同'));
      if (dups.length) {
        p.dupChecked = true;
        return UI.dialog('⚠️ 可能已經存在', '<p style="margin-top:0">你是不是要使用這個地點？</p><div class="list">' + dups.map((x) => '<button class="row" data-a="addUseExisting" data-x="' + x.place.id + '"><span class="ic">' + UI.thumb(x.place) + '</span><span class="body"><span class="nm">' + esc(x.place.name) + '</span><span class="meta">' + esc(UI.areaText(x.place)) + ' · ' + esc(x.reasons.join('、')) + '</span></span><span class="muted" style="align-self:center;font-size:12px">使用既有 ›</span></button>').join('') + '</div>',
          [{ label: '仍然建立新的', a: 'addSaveForce', cls: '' }]);
      }
    }
    let placeId = p.placeId;
    const hasVisit = p.mode === 'visited';
    if (!placeId) {
      const input = clone(d);
      if (hasVisit) input.status = 'active'; // 今天實際去過 → 當時營業中
      const created = await UI.async(() => R().createPlace(input));
      if (!created) return;
      placeId = created.id;
    }
    if (hasVisit) await UI.async(() => R().addVisit(placeId, clone(v)));
    S.dialog = null; UI.renderSheet();
    UI.toast(hasVisit ? '✓ 已記錄這次造訪' : '✓ 已建立');
    UI.go('place', { id: placeId, justCreated: !hasVisit && !p.placeId }, { replace: true });
    // 想去的地方，剛好在進行中或即將出發的旅程目的地裡 → 問要不要安排進這趟旅程
    if (p.mode === 'wish') {
      const pl = db().places[placeId]; const d0 = TM.placeDeepestNode(pl); if (!d0) return;
      const anc = new Set(TM.ancestors(S.cfg, d0).map((n) => n.id)); const today = UI.today();
      const cand = Object.values(db().trips).filter((t) => t.startDate && (t.endDate || t.startDate) >= today && TM.tripDestinations(S.cfg, db(), t).some((x) => anc.has(x)));
      if (cand.length) setTimeout(() => UI.dialog('加入旅程？', '<p style="margin-top:0">「' + esc(pl.name) + '」在這' + (cand.length > 1 ? '幾' : '') + '趟旅程的目的地裡：</p>', cand.slice(0, 3).map((t) => ({ label: '加入「' + t.name + '」', a: 'wishToTrip', x: t.id + '|' + placeId, cls: 'pri' })).concat([{ label: '先不要', a: 'closeSheet' }])), 400);
    }
  };
  A.wishToTrip = async (x) => { const [tid, pid] = x.split('|'); const t = db().trips[tid]; S.dialog = null; UI.closeSheet(); await UI.async(() => R().save('trip', Object.assign({}, t, { placeIds: [...new Set((t.placeIds || []).concat(pid))] })), '✓ 已安排在「' + t.name + '」'); rerender(); };
  A.addSaveForce = () => { S.dialog = null; UI.renderSheet(); A.addSave(); };

  /* ── 評價／旅行／同行者／照片 元件 ── */
  function ratingPicker(cur, act) {
    return '<div class="seg" style="padding:4px">' + S.cfg.ratings.map((r) => '<button class="' + (cur === r.id ? 'on' : '') + '" style="min-height:54px;flex-direction:column;display:flex;align-items:center;justify-content:center" data-a="' + act + '" data-x="' + r.id + '"><b style="font-size:18px">' + r.id + '</b><small style="font-size:10.5px">' + r.label + '</small></button>').join('') + '</div>';
  }
  function tripPicker(v, place) {
    const trips = Object.values(db().trips).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')).slice(0, 8);
    const nt = P().newTrip;
    return '<div class="chips">' + trips.map((t) => chip(v.tripId === t.id, 'vTrip', t.id, esc(t.name))).join('') + chip(false, 'vNewTrip', '', '＋ 新旅行') + '</div>' +
      (nt ? '<div class="card" style="margin-top:8px"><input class="inp" data-i="newTripName" placeholder="例：2027 京都大阪 5 日" value="' + esc(nt.name) + '"><div style="margin-top:8px">' + UI.dateRangeFieldHtml(nt, 'newTrip') + '</div><button class="btn pri sm block" style="margin-top:8px" data-a="vNewTripSave">建立旅行</button></div>' : '');
  }
  function companionPicker(sel, act) {
    const list = (S.cfg.companions || []).filter((c) => !c.hidden && !c.removed);
    return '<div class="chips">' + list.map((c) => '<button class="chip pchip' + ((sel || []).includes(c.id) ? ' on' : '') + '" data-a="' + act + '" data-x="' + esc(c.id) + '">' + (UI.personAvatar ? UI.personAvatar(c, 22) : '') + esc(c.label) + '</button>').join('') + '<button class="chip sm" data-a="go" data-x="people">' + UI.icon('settings') + '</button></div>';
  }
  function photoInput(target) {
    if (!S.assets) return '<p class="muted" style="margin:0">' + (S.mode === 'cloud' ? '照片上傳需要編輯權限。' : '照片需要在 Claude 中開啟此頁、連上雲端後才能上傳。') + '</p>';
    return '<label class="btn sm" style="cursor:pointer">' + UI.icon('camera') + ' 選擇照片<input type="file" accept="image/*" multiple hidden data-i="photoUpload" data-target="' + target + '"></label>';
  }
  function photosHtml(list, delAct) {
    if (!list || !list.length) return '';
    return '<div class="photos" style="margin-top:8px">' + list.map((ph, i) => '<div class="ph"><img loading="lazy" src="' + esc(TMS.thumbUrl(ph)) + '" alt="">' + (delAct ? '<button data-a="' + delAct + '" data-x="' + i + '">✕</button>' : '') + '</div>').join('') + '</div>';
  }
  UI.photosHtml = photosHtml;
  A.i_photoUpload = async (val, el) => {
    const files = [...(el.files || [])]; if (!files.length) return;
    const target = el.dataset.target;
    UI.toast('上傳中…');
    const out = [];
    for (const f of files) {
      try { out.push(await TMS.uploadPhoto(S.assets, f)); }
      catch (e) { UI.toast('照片上傳失敗：' + (e.message || e.code || e)); }
    }
    if (!out.length) return;
    if (target === 'visitDraft') { draftVisit().photos = (draftVisit().photos || []).concat(out); rerender(); }
    else if (target === 'placeDraft') { P().draft.photos = (P().draft.photos || []).concat(out); rerender(); }
    else if (target.startsWith('place:')) { const id = target.slice(6); await UI.async(() => R().updatePlace(id, { photos: (db().places[id].photos || []).concat(out) }), '✓ 已新增 ' + out.length + ' 張照片'); }
    UI.toast('✓ 已上傳 ' + out.length + ' 張照片');
  };
  A.vPhotoDel = (i) => { draftVisit().photos.splice(+i, 1); rerender(); };
  A.pPhotoDel = (i) => { P().draft.photos.splice(+i, 1); rerender(); };

  /* ── 標籤選擇器：常用 → 更多（依群組）→ 搜尋 → 新增我的標籤 ── */
  UI.tagPickerHtml = (state, catId, ui, mode, triState) => {
    ui = ui || {};
    const pos = state.feelingTags || state.tags || [], neg = state.negTags || [];
    const tc = TM.tagsForCategory(S.cfg, db(), catId, 10);
    const st = (id) => (pos.includes(id) ? 'on' : neg.includes(id) ? 'neg' : '');
    const tchip = (t) => '<button class="chip sm ' + st(t.id) + '" data-a="tagTap" data-x="' + esc(t.id) + '" data-y="' + (triState ? 3 : 2) + '">' + (st(t.id) === 'neg' ? '✕ ' : '') + (t.icon ? t.icon + ' ' : '') + esc(t.label) + '</button>';
    const q = (ui.q || '').trim();
    let html = '<div class="searchbox" style="height:40px;margin-bottom:10px"><span>' + UI.icon('search') + '</span><input data-i="tagSearch" placeholder="搜尋標籤，或輸入新標籤名稱" value="' + esc(ui.q || '') + '"></div>';
    if (q) {
      const found = S.cfg.tags.filter((t) => !t.disabled && !t.mergedInto && t.label.includes(q)).slice(0, 30);
      html += '<div class="chips">' + found.map(tchip).join('') + '</div>' + (!S.cfg.tags.some((t) => t.label === q) ? '<button class="btn soft sm" style="margin-top:10px" data-a="tagCreate" data-x="' + esc(q) + '">＋ 新增我的標籤「' + esc(q) + '」</button>' : '');
    } else {
      const selected = [...pos, ...neg].filter((id) => !tc.common.some((t) => t.id === id)).map((id) => S.cfg.tag[id]).filter(Boolean);
      html += '<div class="lvl">常用' + (catId && UI.cat(catId) ? '・' + esc(UI.cat(catId).label) : '') + '</div><div class="chips">' + tc.common.concat(selected).map(tchip).join('') + '</div>';
      if (tc.custom.length) html += '<div class="lvl">我的標籤</div><div class="chips">' + tc.custom.map(tchip).join('') + '</div>';
      html += '<button class="linkbtn" style="margin-top:12px" data-a="tagMore">' + (ui.more ? '收起 ▲' : '＋ 更多標籤 ▼') + '</button>';
      if (ui.more) {
        html += tc.groups.filter((g) => g.tags.length).map((g) => {
          const open = ui.open && ui.open[g.g.id];
          return '<div style="border-top:1px solid var(--line);margin-top:8px"><button class="switch" style="width:100%;background:none;border:0;padding:0" data-a="tagGroup" data-x="' + g.g.id + '"><span>' + esc(g.g.label) + (g.related ? '' : ' <small class="muted">（較少用在這個分類）</small>') + '</span><span class="muted">' + (open ? '▲' : g.tags.length + ' ▼') + '</span></button>' +
            (open ? '<div class="chips" style="padding-bottom:10px">' + g.tags.map(tchip).join('') + '</div>' : '') + '</div>';
        }).join('');
      }
    }
    return '<div id="tagPicker" data-cat="' + esc(catId || '') + '">' + html + '</div>';
  };
  const tagState = () => {
    if (S.sheet && S.sheet.name === 'placeTags') return { s: SP().draft, ui: SP().tagUI, cat: SP().cat, tri: false };
    const t = UI.top();
    if (t.view === 'add') return { s: t.params.visit, ui: t.params.tagUI, cat: t.params.placeId ? db().places[t.params.placeId].category : t.params.draft.category, tri: true };
    if (t.view === 'visit') return { s: t.params.draft, ui: t.params.tagUI, cat: (db().places[t.params.placeId] || {}).category, tri: true };
    return null;
  };
  const refreshTags = () => { const ts = tagState(); const box = $('#tagPicker'); if (!ts || !box) return; box.outerHTML = UI.tagPickerHtml(ts.s, ts.cat, ts.ui, '', ts.tri); };
  A.tagTap = (id, el) => {
    const ts = tagState(); if (!ts) return; const s = ts.s;
    const key = s.feelingTags ? 'feelingTags' : 'tags';
    s[key] = s[key] || []; s.negTags = s.negTags || [];
    if (s[key].includes(id)) { s[key] = s[key].filter((x) => x !== id); if (el.dataset.y === '3') s.negTags.push(id); }
    else if (s.negTags.includes(id)) s.negTags = s.negTags.filter((x) => x !== id);
    else s[key].push(id);
    refreshTags();
  };
  A.tagMore = () => { const ts = tagState(); ts.ui.more = !ts.ui.more; refreshTags(); };
  A.tagGroup = (g) => { const ts = tagState(); ts.ui.open = ts.ui.open || {}; ts.ui.open[g] = !ts.ui.open[g]; refreshTags(); };
  A.i_tagSearch = (v) => { const ts = tagState(); ts.ui.q = v; clearTimeout(A._ts); A._ts = setTimeout(() => { refreshTags(); const i = $('[data-i="tagSearch"]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 200); };
  A.tagCreate = async (label) => {
    const ts = tagState();
    const cat = ts.cat;
    const t = await UI.async(() => R().addTag(label, { cats: cat ? [cat] : [] }));
    if (!t) return;
    S.cfg = R().config();
    const key = ts.s.feelingTags ? 'feelingTags' : 'tags';
    ts.s[key] = (ts.s[key] || []).concat(t.id); ts.ui.q = '';
    refreshTags(); UI.toast('✓ 已新增標籤「' + label + '」');
  };

  /* ── 地區選擇器 ── */
  UI.geoPickerHtml = (d, cursor, ctx, opt) => {
    const cfg = S.cfg;
    const deepest = TM.placeDeepestNode(d);
    const cur = cursor && cfg.nodes[cursor] ? cursor : deepest;
    const countries = cfg.countries.filter((c) => !c.hidden);
    let html = opt && opt.noCountries ? '' : '<div class="chips">' + countries.map((c) => chip(d.countryId === c.id, 'geoPick', c.id, c.flag + ' ' + esc(c.name))).join('') + chip(false, 'go', 'manage', '＋ 其他國家', ' data-y="countries"') + '</div>';
    if (!d.countryId) return html;
    const anc = cur ? TM.ancestors(cfg, cur) : [cfg.nodes[d.countryId]];
    // 目前停在哪一層：選到商圈時，停在它所屬的行政區（才看得到同一區的其他商圈）
    let here = anc[anc.length - 1];
    if (here.level === 'tourism' && here.parent && cfg.nodes[here.parent]) here = cfg.nodes[here.parent];
    const crumbs = TM.ancestors(cfg, here.id);
    html += '<div class="crumbs" style="margin-top:' + (opt && opt.noCountries ? 4 : 14) + 'px">' + crumbs.map((a, i) => '<button data-a="geoCursor" data-x="' + a.id + '">' + esc(a.label || a.name) + '</button>' + (i < crumbs.length - 1 ? '<span class="sep">›</span>' : '')).join('') + '</div>';
    const country = UI.country(d.countryId);
    const lvLabel = (lv) => TM.levelLabel(country, lv) || TM.LEVEL_LABEL[lv];
    html += '<div class="note" style="margin-top:0">目前：<b>' + esc(deepest ? TM.ancestors(cfg, deepest).slice(1).map((n) => n.label || n.name).join(' › ') || cfg.nodes[d.countryId].name : '尚未選擇') + '</b></div>';
    // 搜尋（優先目前範圍）：城市、行政區、商圈都搜得到
    const gq = (ctx === 'sheet' ? SP() : P()).geoQ || '';
    const hasSub = (cfg.children[here.id] || []).some((id) => cfg.nodes[id] && cfg.nodes[id].level !== 'tourism');
    if (hasSub || here.level === 'country') html += '<div class="searchbox geo-q">' + UI.icon('search') + '<input data-i="geoQ" type="text" placeholder="搜尋' + esc(here.label || here.name) + '的行政區、商圈" value="' + esc(gq) + '" autocomplete="off"></div><div id="geoQRes">' + (gq ? geoQRes(gq, here.id, d.countryId) : '') + '</div>';
    const kids = (cfg.children[here.id] || []).map((id) => cfg.nodes[id]).filter((n) => !n.hidden && n.level !== 'tourism').sort((a, b) => TM.LEVEL_RANK[a.level] - TM.LEVEL_RANK[b.level] || (a.label || a.name).localeCompare(b.label || b.name, 'zh-Hant'));
    if (kids.length) html += '<div class="lvl">' + esc(lvLabel(kids[0].level)) + '</div><div class="list">' + kids.map((n) => '<div class="gopt' + (TM.ancestors(cfg, deepest || '').some((a) => a.id === n.id) ? ' on' : '') + '"><button class="pick" data-a="geoPick" data-x="' + n.id + '">' + esc(n.label || n.name) + ' <small>' + esc(lvLabel(n.level)) + '</small></button>' + '<button class="drill" data-a="geoCursor" data-x="' + n.id + '" aria-label="更細">›</button></div>').join('') + '</div>';
    // 商圈：任何城市／行政區都有（沒有資料也能新增）
    if (here.level !== 'country' || !kids.length) html += UI.bdSectionHtml(here.id, 'picker');
    const nextLevels = ['region', 'city', 'admin'].filter((lv) => TM.LEVEL_RANK[lv] > TM.LEVEL_RANK[here.level] && TM.levelLabel(country, lv));
    const ng = (ctx === 'sheet' ? SP() : P()).newGeo;
    if (ng) html += '<div class="card" style="margin-top:10px"><div class="flabel">在「' + esc(here.label || here.name) + '」下新增</div><div class="chips" style="margin-bottom:8px">' + nextLevels.map((lv) => chip(ng.level === lv, 'geoNewLevel', lv, esc(lvLabel(lv)))).join('') + '</div>' +
      '<input class="inp" data-i="geoNewName" placeholder="名稱，例：北屯區" value="' + esc(ng.name) + '"><div class="btnrow" style="margin-top:8px"><button class="btn sm" data-a="geoNewCancel">取消</button><button class="btn sm pri" data-a="geoNewSave">新增並選擇</button></div></div>';
    else if (nextLevels.length) html += '<button class="linkbtn" style="margin-top:10px" data-a="geoNew" data-x="' + here.id + '">＋ 新增' + esc(lvLabel(nextLevels[0])) + '</button>';
    return html;
  };
  function geoQRes(q, scope, cc) {
    return UI.acHtml(q, { scope, action: 'geoPick', limit: 10, levels: ['region', 'city', 'admin', 'tourism'], onlyScope: false, scopeCountry: cc });
  }
  A.i_geoQ = (v) => {
    const c = (S.sheet && S.sheet.name === 'geoSheet' ? SP() : P()); c.geoQ = v;
    UI.debounce('geoQ', () => {
      const d = c.draft; const box = $('#geoQRes'); if (!box) return;
      const here = (c.geoCursor && S.cfg.nodes[c.geoCursor]) ? c.geoCursor : TM.placeDeepestNode(d) || d.countryId;
      box.innerHTML = v.trim() ? geoQRes(v, here, d.countryId) : '';
    });
  };
  const geoCtx = () => (S.sheet && S.sheet.name === 'geoSheet' ? SP() : P());
  A.geoPick = (id) => {
    const c = geoCtx(); const d = c.draft;
    Object.assign(d, TM.geoFieldsFromNode(S.cfg, id));
    if (d.addressDetail != null && UI.addrCompose) d.address = UI.addrCompose(UI.addrParts(d), d.addressDetail);
    // 停在選到的那一層（就算底下還沒有資料，也能在這裡新增商圈）
    c.geoCursor = id; c.geoQ = '';
    c.newGeo = null; if (S.bdForm && S.bdForm.ctx === 'picker' && S.bdForm.parent !== id) S.bdForm = null;
    S.sheet && S.sheet.name === 'geoSheet' ? UI.renderSheet() : rerender();
  };
  A.geoCursor = (id) => { const c = geoCtx(); c.geoCursor = id; c.newGeo = null; S.sheet && S.sheet.name === 'geoSheet' ? UI.renderSheet() : rerender(); };
  A.geoNew = (parent) => {
    const c = geoCtx(); const here = S.cfg.nodes[parent]; const country = UI.country(TM.nodeCountry(S.cfg, parent));
    const lvs = ['region', 'city', 'admin'].filter((lv) => TM.LEVEL_RANK[lv] > TM.LEVEL_RANK[here.level] && TM.levelLabel(country, lv));
    c.newGeo = { parent, level: lvs[0] || 'tourism', name: '' };
    S.sheet && S.sheet.name === 'geoSheet' ? UI.renderSheet() : rerender();
    setTimeout(() => { const i = $('[data-i="geoNewName"]'); i && i.focus(); }, 30);
  };
  A.geoNewLevel = (lv) => { geoCtx().newGeo.level = lv; S.sheet && S.sheet.name === 'geoSheet' ? UI.renderSheet() : rerender(); };
  A.i_geoNewName = (v) => { geoCtx().newGeo.name = v; };
  A.geoNewCancel = () => { geoCtx().newGeo = null; S.sheet && S.sheet.name === 'geoSheet' ? UI.renderSheet() : rerender(); };
  A.geoNewSave = async () => {
    const c = geoCtx(); const ng = c.newGeo; if (!ng.name.trim()) return UI.toast('請輸入名稱');
    const d = c.draft;
    const n = await UI.async(() => R().createGeoNode({ level: ng.level, name: ng.name.trim(), parent: ng.parent, lat: TM.hasCoords(d) ? d.latitude : null, lng: TM.hasCoords(d) ? d.longitude : null }));
    if (!n) return;
    S.cfg = R().config();
    A.geoPick(n.id);
    UI.toast('✓ 已新增「' + n.name + '」');
  };

  /* ── 位置編輯 ── */
  UI.locationEditorHtml = (d) => UI.addrFieldHtml(d, (S.sheet && S.sheet.name === 'extCheck' ? SP() : P())) +
    '<div class="field"><label>Google Maps 連結</label><input class="inp" type="url" data-i="gmapUrl" value="' + esc(d.googleMapsUrl) + '" placeholder="貼上分享連結，會嘗試讀出座標"><div id="gmapHint">' + gmapHint(d) + '</div></div>' +
    '<div class="field"><label>地圖位置</label><div class="btnrow"><button class="btn sm" data-a="pickLoc">' + UI.icon('pin') + ' 在地圖上選點</button>' + (TM.hasCoords(d) ? '<button class="btn sm" data-a="clearCoords">清除座標</button>' : '') + '</div>' +
    '<div class="timepair" style="margin-top:8px"><input class="inp" inputmode="decimal" placeholder="緯度" data-f="latitude" data-num value="' + (d.latitude ?? '') + '"><input class="inp" inputmode="decimal" placeholder="經度" data-f="longitude" data-num value="' + (d.longitude ?? '') + '"></div></div>';
  function gmapHint(d) {
    if (!d.googleMapsUrl) return '';
    const r = TM.parseGoogleMapsUrl(d.googleMapsUrl) || {};
    if (r.latitude != null) return '<p class="muted" style="margin:6px 0 0">✓ 讀到座標 ' + r.latitude + ', ' + r.longitude + (r.nameHint ? '（連結中的名稱：' + esc(r.nameHint) + '）' : '') + '。地址不會自動填入。</p>';
    return '<p class="muted" style="margin:6px 0 0">' + (r.isShortLink ? '這是短網址，網頁無法展開讀出座標。已保存連結；可以用「在地圖上選點」補位置。' : '連結裡沒有座標，已保存連結。') + '</p>';
  }
  A.i_gmapUrl = (v) => {
    const t = S.sheet && S.sheet.name === 'extCheck' ? SP() : P(); const d = t.draft; d.googleMapsUrl = v;
    const r = TM.parseGoogleMapsUrl(v);
    if (r && r.latitude != null) { d.latitude = r.latitude; d.longitude = r.longitude; document.querySelectorAll('[data-f="latitude"]').forEach((e) => (e.value = r.latitude)); document.querySelectorAll('[data-f="longitude"]').forEach((e) => (e.value = r.longitude)); }
    const h = $('#gmapHint'); if (h) h.innerHTML = gmapHint(d);
  };
  A.clearCoords = () => { const d = P().draft; d.latitude = null; d.longitude = null; rerender(); };
  A.pickLoc = () => { const d = P().draft; UI.openSheet('pickLoc', { lat: d.latitude, lng: d.longitude, start: TM.hasCoords(d) ? null : d }); };
  UI.sheets.pickLoc = (sp) => ({
    title: '在地圖上選點',
    body: '<p class="muted" style="margin:0 0 8px">點地圖放置圖釘，可以拖曳微調。地圖只有國界與區域名稱，沒有街道圖，精確位置建議用 Google Maps 連結。</p><div id="picker" style="height:52vh;border-radius:10px;overflow:hidden;border:1px solid var(--line)"></div><p class="muted" id="pickVal" style="margin:8px 0 0">' + (sp.lat != null ? sp.lat + ', ' + sp.lng : '尚未選點') + '</p>',
    foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="pickLocOk">使用這個位置</button>',
    after: () => {
      if (sp.picker) sp.picker.destroy();
      let init = null;
      if (sp.lat != null) init = { lat: sp.lat, lng: sp.lng, exact: true, zoom: 15 };
      else if (sp.start) { const n = ['tourismId', 'adminId', 'cityId', 'regionId'].map((k) => sp.start[k] && S.cfg.nodes[sp.start[k]]).find((x) => x && typeof x.lat === 'number'); const c = UI.country(sp.start.countryId); if (n) init = { lat: n.lat, lng: n.lng, zoom: n.level === 'tourism' ? 15 : 12 }; else if (c) init = { lat: c.center[0], lng: c.center[1], zoom: c.zoom }; }
      sp.picker = TMM.createPicker($('#picker'), init, S.cfg, (lat, lng) => { sp.lat = lat; sp.lng = lng; const el = $('#pickVal'); if (el) el.textContent = lat + ', ' + lng; });
    },
  });
  A.pickLocOk = () => { const sp = SP(); if (sp.lat == null) return UI.toast('請先在地圖上點一下'); const d = P().draft; d.latitude = sp.lat; d.longitude = sp.lng; sp.picker && sp.picker.destroy(); UI.closeSheet(); UI.afterMapPick(P(), sp.lat, sp.lng); rerender(); };

  /* ── 營業時間編輯 ── */
  UI.hoursEditorHtml = (d, prefix) => {
    prefix = prefix || '';
    const oh = d.openingHours || { weekly: {} };
    const w = oh.weekly || {};
    let html = '<div class="card" style="padding:4px 12px">' + WEEK.map((day) => {
      const v = w[day]; const mode = v === undefined || v === null ? 'unknown' : v.length ? 'open' : 'closed';
      return '<div class="hday"><span class="d">' + TM.WD[day] + '</span><div class="ps">' +
        '<select class="inp" data-a="noop" data-i="hDayMode" data-day="' + day + '" data-pre="' + prefix + '"><option value="unknown"' + (mode === 'unknown' ? ' selected' : '') + '>未填</option><option value="open"' + (mode === 'open' ? ' selected' : '') + '>營業</option><option value="closed"' + (mode === 'closed' ? ' selected' : '') + '>公休</option></select>' +
        (mode === 'open' ? v.map((pr, i) => '<div class="p"><input class="inp time" type="time" step="300" value="' + esc(pr.open) + '" data-i="hTime" data-day="' + day + '" data-idx="' + i + '" data-k="open" data-pre="' + prefix + '"><span>–</span><input class="inp time" type="time" step="300" value="' + esc(pr.close) + '" data-i="hTime" data-day="' + day + '" data-idx="' + i + '" data-k="close" data-pre="' + prefix + '"><button class="x" data-a="hDel" data-x="' + day + '" data-y="' + i + '" data-pre="' + prefix + '">✕</button></div>').join('') +
          '<div style="display:flex;gap:12px"><button class="linkbtn" data-a="hAdd" data-x="' + day + '" data-pre="' + prefix + '">＋ 新增時段</button>' + (day === 1 ? '<button class="linkbtn" data-a="hCopy" data-x="1" data-pre="' + prefix + '">套用到每一天</button>' : '') + '</div>' : '') +
        '</div></div>';
    }).join('') + '</div>';
    if (prefix !== 'ext') {
      const sp = d.specialOpeningHours || [];
      html += '<div class="lvl" style="margin-top:14px">特殊日期（優先於每週時間）</div>' + sp.map((s, i) => '<div class="card" style="margin-bottom:8px"><div class="timepair">' + UI.dateField(s.date, 'i:spDate:' + i) + '<select class="inp" data-i="spType" data-idx="' + i + '">' + S.cfg.specialTypes.map((t) => '<option value="' + t.id + '"' + (s.type === t.id ? ' selected' : '') + '>' + t.label + '</option>').join('') + '</select><button class="x" style="border:0;background:var(--sunk);border-radius:99px;width:34px;height:34px;flex:none" data-a="spDel" data-x="' + i + '">✕</button></div>' +
        (s.type !== 'closed' ? '<div class="timepair" style="margin-top:8px"><input class="inp" type="time" step="300" value="' + esc((s.periods && s.periods[0] && s.periods[0].open) || '') + '" data-i="spTime" data-idx="' + i + '" data-k="open"><span>–</span><input class="inp" type="time" step="300" value="' + esc((s.periods && s.periods[0] && s.periods[0].close) || '') + '" data-i="spTime" data-idx="' + i + '" data-k="close"></div>' : '') + '</div>').join('') +
        '<button class="linkbtn" data-a="spAdd">＋ 新增特殊營業時間</button>';
    }
    return '<div id="hoursEd">' + html + '</div>';
  };
  const hDraft = (el) => { const pre = el && el.dataset.pre; if (pre === 'ext') return SP().manual; return (S.sheet && S.sheet.name === 'extCheck' ? SP() : P()).draft; };
  const ensureOH = (d) => { d.openingHours = d.openingHours || { weekly: {} }; d.openingHours.weekly = d.openingHours.weekly || {}; return d.openingHours.weekly; };
  const refreshHours = (el) => { const pre = el && el.dataset.pre; if (pre === 'ext') return UI.renderSheet(); const box = $('#hoursEd'); if (box) box.outerHTML = UI.hoursEditorHtml(hDraft(el)); };
  const cleanOH = (d) => { const w = d.openingHours && d.openingHours.weekly; if (w && !Object.values(w).some((x) => Array.isArray(x))) d.openingHours = null; };
  A.noop = () => {};
  A.i_hDayMode = (v, el) => { const d = hDraft(el); const w = ensureOH(d); const day = el.dataset.day; if (v === 'unknown') delete w[day]; else if (v === 'closed') w[day] = []; else w[day] = [{ open: '11:00', close: '21:00' }]; cleanOH(d); refreshHours(el); };
  A.i_hTime = (v, el) => { const w = ensureOH(hDraft(el)); w[el.dataset.day][+el.dataset.idx][el.dataset.k] = v; };
  A.hAdd = (day, el) => { const w = ensureOH(hDraft(el)); w[day] = (w[day] || []).concat({ open: '17:00', close: '21:00' }); refreshHours(el); };
  A.hDel = (day, el) => { const d = hDraft(el); const w = ensureOH(d); w[day].splice(+el.dataset.y, 1); if (!w[day].length) w[day] = []; refreshHours(el); };
  A.hCopy = (day, el) => { const w = ensureOH(hDraft(el)); for (const x of WEEK) w[x] = clone(w[day]); refreshHours(el); };
  A.spAdd = () => { const d = hDraft(); d.specialOpeningHours = (d.specialOpeningHours || []).concat({ date: UI.today(), type: 'closed', periods: [] }); refreshHours(); };
  A.spDel = (i) => { hDraft().specialOpeningHours.splice(+i, 1); refreshHours(); };
  A.i_spDate = (v, el) => { hDraft().specialOpeningHours[+el.dataset.idx].date = v; };
  A.i_spType = (v, el) => { const s = hDraft().specialOpeningHours[+el.dataset.idx]; s.type = v; if (v !== 'closed' && !(s.periods && s.periods.length)) s.periods = [{ open: '10:00', close: '18:00' }]; refreshHours(); };
  A.i_spTime = (v, el) => { const s = hDraft().specialOpeningHours[+el.dataset.idx]; s.periods = s.periods && s.periods.length ? s.periods : [{ open: '', close: '' }]; s.periods[0][el.dataset.k] = v; };

  /* ═════════════ 地點詳細頁 ═════════════ */
  UI.views.place = (p) => {
    const pl = db().places[p.id];
    if (!pl) return { html: UI.header('找不到地點') + UI.empty('這個地點可能已被永久刪除。') };
    const sum = UI.summary(pl), cat = UI.cat(pl.category), cfg = S.cfg;
    const open = p.open = p.open || {};
    const posTags = Object.keys(sum.tagState).filter((t) => sum.tagState[t] === 1);
    const comp = TM.completeness(cfg, pl);
    const cover = (pl.photos || [])[0] || sum.visits.map((v) => (v.photos || [])[0]).find(Boolean);
    const today = new Date().getDay();
    const hs = TM.hoursStatus(pl);
    const hsPill = { confirmed: '<span class="pill match">🟢 已確認</span>', stale: '<span class="pill warn">🟡 可能需要更新</span>', unknown: '<span class="pill unknown">⚪ 未知</span>' }[hs];
    const sec = (key, title, summary, inner) => '<section class="dsec' + (open[key] ? ' open' : '') + '" data-k="' + key + '"><button class="dsec-h" data-a="secToggle" data-x="' + key + '"><span><b>' + title + '</b><small>' + summary + '</small></span>' + UI.icon(open[key] ? 'up' : 'down') + '</button>' + (open[key] ? '<div class="dsec-b">' + inner + '</div>' : '') + '</section>';
    const nodeLink = TM.placeDeepestNode(pl);
    const notes = sum.visits.filter((v) => v.personalNote);
    const ownPh = pl.photos || []; const coverPh = ownPh.find((x) => x && x.isCover);
    const allPhotos = [...(coverPh ? [coverPh] : []), ...ownPh.filter((x) => x !== coverPh), ...sum.visits.flatMap((v) => v.photos || [])];
    const ext = pl.externalSuggestion;
    const hoursRows = WEEK.map((d) => '<tr class="' + (d === today ? 'today' : '') + '"><td>週' + TM.WD[d] + '</td><td>' + esc(TM.hoursText(TM.periodsFor(pl, { weekday: d }))) + '</td></tr>').join('');
    const special = (pl.specialOpeningHours || []).filter((s) => s.date >= UI.today()).sort((a, b) => a.date.localeCompare(b.date));
    const basicSummary = [pl.address ? '地址 ✓' : '地址尚未補充', TM.hasOpeningHours(pl) ? '今天 ' + TM.hoursText(TM.periodsFor(pl, { date: UI.today() })) : '營業時間尚未確認', pl.phone ? '電話 ✓' : ''].filter(Boolean).join(' · ');
    return {
      live: true,
      html: '<div class="tbar"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><span></span><button class="ds-pill" data-a="placeMore" data-x="' + pl.id + '">' + UI.icon('other') + ' 更多</button></div>' +
        (p.justCreated ? '<div class="note" style="background:var(--success-soft);color:var(--success)">✓ 已建立「' + esc(pl.name) + '」<div class="btnrow" style="margin-top:8px"><button class="btn pri sm" data-a="newVisit" data-x="' + pl.id + '">＋ 現在新增造訪紀錄</button><button class="btn sm" data-a="dismissCreated">之後再說</button></div></div>' : '') +
        (pl.deleted ? '<div class="note" style="background:var(--error-soft);color:var(--error)">' + UI.icon('trash') + ' 這個地點在回收區 <button class="linkbtn" data-a="restoreTrash" data-x="' + pl.id + '">還原</button></div>' : pl.archived ? '<div class="note">' + UI.icon('archive') + ' 已封存' + (pl.mergedInto && db().places[pl.mergedInto] ? '（已合併到「<button class="linkbtn" data-a="openPlace" data-x="' + pl.mergedInto + '">' + esc(db().places[pl.mergedInto].name) + '</button>」）' : '') + ' <button class="linkbtn" data-a="restorePlace" data-x="' + pl.id + '">復原</button></div>' : '') +
        (function () {
          // 地點索引頁：地理階層 → 商圈 → 名稱 → 分類／評價／去過 → 照片（大＋小）→ 位置精度
          const chain = nodeLink ? TM.ancestors(cfg, nodeLink) : [];
          const geo = chain.filter((n) => n.level !== 'tourism');
          const bd = chain.find((n) => n.level === 'tourism');
          const crumbs = geo.length ? '<nav class="pi-path">' + geo.map((n) => '<button data-a="openNode" data-x="' + n.id + '">' + esc(n.label || n.name) + '</button>').join('<i>→</i>') + '</nav>' : '<p class="pi-path"><span class="unknown-txt">地區未知</span> <button class="linkbtn" data-a="editPlace" data-x="' + pl.id + '" data-y="geo">補充</button></p>';
          const prec = TM.hasCoords(pl) ? (pl.locationPrecision === 'approximate' ? '位置：概略座標' : '位置：精確座標') : (pl.tourismId || pl.adminId || pl.cityId ? '位置判定：概略（依' + (pl.tourismId ? '商圈' : pl.adminId ? '行政區' : '城市') + '中心）' : '位置：尚未設定');
          const ph = allPhotos.slice(0, 5);
          const wall = ph.length ? '<div class="pi-wall n' + ph.length + '">' + ph.map((x, k) => '<figure class="w' + k + '"><img loading="lazy" decoding="async" src="' + esc(k === 0 ? TMS.photoUrl(x) : TMS.thumbUrl(x)) + '" alt=""></figure>').join('') + '</div>' : '';
          const visits = sum.visits.length;
          const stat = [cat ? UI.catIcon(cat) + ' ' + esc(cat.label) + (pl.subcategory ? '・' + esc(pl.subcategory) : '') : '<span class="unknown-txt">分類未知</span>', visits ? '去過 ' + visits + ' 次' : pl.wishlist ? '想去' : '', pl.favorite ? UI.icon('heart') + ' 收藏' : ''].filter(Boolean);
          return '<header class="pi">' + crumbs + (bd ? '<button class="pi-bd" data-a="openNode" data-x="' + bd.id + '"><small>AREA</small>' + esc(bd.label || bd.name) + '</button>' : '') +
            '<div class="pi-t"><h1>' + esc(pl.name) + '</h1>' + UI.grade(sum.rating) + '</div>' +
            (pl.brand && !pl.businessId ? '<p class="pi-sub">品牌：' + esc(pl.brand) + '（分店各自記錄）</p>' : '') + ((pl.previousNames || []).length ? '<p class="pi-sub">曾用名：' + esc(pl.previousNames.join('、')) + '</p>' : '') +
            '<p class="pi-stat">' + stat.map((x) => '<span>' + x + '</span>').join('') + UI.statusPill(pl) + '</p>' + wall +
            '<p class="pi-prec">' + UI.icon('pin') + ' ' + esc(prec) + (pl.searchedAt && pl.source ? '　資料來源：' + esc(pl.source) : '') + '</p></header>' + UI.placeRelHtml(pl) + (UI.branchHtml ? UI.branchHtml(pl) : '');
        })() +
        (posTags.length ? '<div class="chips" style="margin-top:10px">' + posTags.slice(0, 4).map((t) => '<span class="chip sm" style="background:var(--sunk);border-color:transparent">' + esc(tagLabel(t)) + '</span>').join('') + (posTags.length > 4 ? '<button class="chip sm" data-a="secToggle" data-x="tags">+' + (posTags.length - 4) + '</button>' : '') + '</div>' : '') +
        (pl.memoryLine || notes[0] ? '<blockquote class="pd-why">' + esc(pl.memoryLine || notes[0].personalNote) + '</blockquote>' : '') +
        UI.memoriesBox(null, { placeId: pl.id, title: '上次來這裡' }) +
        (ext ? '<div class="note" style="background:var(--warning-soft);color:var(--text);margin-top:12px">' + UI.icon('search') + ' 有一筆外部資料待確認（' + esc(ext.source && ext.source.label || '') + '） <button class="linkbtn" data-a="extReview" data-x="' + pl.id + '">查看差異</button></div>' : '') +
        (function () { const its = Object.values(db().items).filter((it) => (it.placeIds || []).includes(pl.id)); return sec('items', '我吃過／買過的東西（' + its.length + '）', its.length ? its.slice(0, 3).map((it) => it.name).join('、') : '商品、食物、特色、下次記得', (its.length ? '<div class="list">' + its.map((it) => UI.itemRow(it, { noPlace: true })).join('') + '</div>' : '') + '<div class="chips" style="margin-top:8px"><button class="chip sm" data-a="newItem" data-x="' + pl.id + '" data-y="product">＋ ' + UI.icon('shop') + ' 商品</button><button class="chip sm" data-a="newItem" data-x="' + pl.id + '" data-y="food">＋ ' + UI.icon('food') + ' 食物</button><button class="chip sm" data-a="newItem" data-x="' + pl.id + '" data-y="feature">＋ ' + UI.icon('spark') + ' 特色</button><button class="chip sm" data-a="newItem" data-x="' + pl.id + '" data-y="reminder">＋ ' + UI.icon('wish') + ' 下次記得</button><button class="chip sm" data-a="newItem" data-x="' + pl.id + '" data-y="missed">＋ ⏳ 沒做到</button></div>'); })() +
        sec('basic', '實際資訊', basicSummary,
          '<div class="kv"><span class="k">地址</span><span class="v">' + (pl.address ? esc(pl.address) : '<span class="unknown-txt">⚪ 尚未補充</span>') + (pl.addressLastVerified ? '<div class="sub">地址最後確認：' + UI.fmtDate(pl.addressLastVerified) + '</div>' : '') + (TM.hasCoords(pl) ? '<div class="sub">座標 ' + pl.latitude + ', ' + pl.longitude + '</div>' : '<div class="sub">⚪ 沒有座標' + (pl.tourismId || pl.adminId ? '（地圖上用區域概略位置）' : '') + '</div>') + '</span></div>' +
          '<div class="kv"><span class="k">營業時間</span><span class="v">' + (TM.hasOpeningHours(pl) || special.length ? '<table class="htable">' + hoursRows + '</table>' + (special.length ? '<div class="sub" style="margin-top:6px">特殊日期：' + special.map((s) => UI.fmtDate(s.date) + ' ' + ((S.cfg.specialTypes.find((t) => t.id === s.type) || {}).label || '') + (s.type !== 'closed' ? ' ' + TM.hoursText(s.periods) : '')).join('；') + '</div>' : '') : '<span class="unknown-txt">⚪ 尚未確認</span>') +
          '<div class="sub" style="margin-top:4px">' + hsPill + (pl.openingHoursLastVerified ? ' 最後確認：' + UI.fmtDate(pl.openingHoursLastVerified) : '') + '</div></span></div>' +
          '<div class="kv"><span class="k">電話</span><span class="v">' + (pl.phone ? esc(pl.phone) : '<span class="unknown-txt">⚪ 尚未記錄</span>') + '</span></div>' +
          '<div class="kv"><span class="k">網站</span><span class="v">' + (pl.website ? '<a href="' + esc(pl.website) + '" target="_blank" rel="noopener">' + esc(pl.website) + '</a>' : '<span class="unknown-txt">未知</span>') + '</span></div>' +
          (pl.googleMapsUrl ? '<div class="kv"><span class="k">地圖</span><span class="v"><a href="' + esc(pl.googleMapsUrl) + '" target="_blank" rel="noopener">在 Google Maps 開啟</a></span></div>' : '') +
          '<div class="kv"><span class="k">狀態</span><span class="v">' + UI.statusPill(pl, true) + (pl.statusUpdatedAt ? ' <small class="muted">' + UI.fmtDate(pl.statusUpdatedAt) + '</small>' : '') + '</span></div>' +
          ((pl.externalSnapshots || []).length ? '<div class="kv"><span class="k">外部比對</span><span class="v">' + pl.externalSnapshots.slice(-3).reverse().map((sn) => '<div class="sub">' + UI.fmtDate(sn.checkedAt.slice(0, 10)) + ' · ' + esc((sn.source || {}).label || '') + '：' + sn.fields.filter((f) => f.status !== 'unknown').map((f) => ({ address: '地址', phone: '電話', website: '網站', openingHours: '營業時間', status: '狀態', coords: '座標' }[f.field] || f.field) + ({ same: '🟢', maybe: '🟡', diff: '🔴' }[f.status] || '⚪')).join(' ') + '</div>').join('') + '</span></div>' : '') +
          ((pl.locationHistory || []).length ? '<div class="kv"><span class="k">搬遷紀錄</span><span class="v">' + pl.locationHistory.map((h) => '<div class="sub">至 ' + UI.fmtDate(h.until) + '：' + esc(h.address || (h.latitude + ',' + h.longitude)) + '</div>').join('') + '</span></div>' : '')) +
        sec('visits', '我的紀錄（' + sum.visits.length + '）', sum.visits.length ? '最近一次 ' + UI.fmtDate(sum.lastVisit) : '還沒有紀錄',
          (sum.visits.length ? sum.visits.map((v) => { const t = db().trips[v.tripId]; return '<button class="row" style="padding:10px 0" data-a="editVisit" data-x="' + v.id + '"><span class="body"><span class="nm">' + UI.fmtDate(v.visitDate) + (t ? ' <span class="muted" style="font-weight:400">' + esc(t.name) + '</span>' : '') + '</span>' +
            '<span class="tg">' + (v.feelingTags || []).map((x) => '<i>' + esc(tagLabel(x)) + '</i>').join('') + (v.negTags || []).map((x) => '<i style="text-decoration:line-through">' + esc(tagLabel(x)) + '</i>').join('') + '</span>' +
            '<span class="meta">' + [((rv) => rv ? rv.icon + ' ' + rv.label : '')(v.revisit && S.cfg.revisits.find((r) => r.id === v.revisit)), (v.companions || []).length && '👥 ' + v.companions.map((c) => ((S.cfg.companions || []).find((x) => x.id === c) || { label: c }).label).join('、'), (v.photos || []).length && '📷 ' + v.photos.length].filter(Boolean).join(' · ') + '</span>' +
            (v.personalNote ? '<span class="meta" style="white-space:normal">「' + esc(v.personalNote) + '」</span>' : '') + '</span>' + UI.grade(v.rating) + '</button>'; }).join('') : '') + '<button class="btn soft sm block" style="margin-top:8px" data-a="newVisit" data-x="' + pl.id + '">＋ 新增造訪</button>') +
        (posTags.length ? sec('tags', '我的標籤（' + posTags.length + '）', posTags.slice(0, 3).map(tagLabel).join('、'), '<div class="chips">' + posTags.map((t) => '<span class="chip sm">' + esc(tagLabel(t)) + '</span>').join('') + '</div><button class="linkbtn" style="margin-top:8px" data-a="editTags" data-x="' + pl.id + '">編輯地點標籤</button>') : '') +
        sec('notes', '我的備註（' + notes.length + '）', notes.length ? '「' + esc(notes[0].personalNote.slice(0, 24)) + '」' : '一兩句就好，在造訪紀錄裡寫', notes.map((v) => '<p style="margin:6px 0">「' + esc(v.personalNote) + '」<small class="muted"> ' + UI.fmtDate(v.visitDate) + '</small></p>').join('') || '<p class="muted">還沒有備註。</p>') +
        sec('photos', '照片（' + allPhotos.length + '）', allPhotos.length ? '點照片可以設封面、加說明' : '沒有照片也完全沒關係', (allPhotos.length ? (UI.placePhotoGrid ? UI.placePhotoGrid(pl) + photosHtml(allPhotos.filter((x) => !(pl.photos || []).includes(x))) : photosHtml(allPhotos)) : '<p class="muted">還沒有照片。</p>') + (S.assets ? '<label class="btn sm" style="margin-top:8px;cursor:pointer">' + UI.icon('camera') + ' 新增照片<input type="file" accept="image/*" multiple hidden data-i="photoUpload" data-target="place:' + pl.id + '"></label>' : '')) +
        sec('comp', '資料完整度 ' + comp.pct + '%', '資料少不代表地點不好，只是還沒補', '<div class="bar"><i style="width:' + comp.pct + '%"></i></div><div class="checks">' + comp.items.map(([l, ok]) => '<span class="' + (ok ? 'y' : 'nn') + '">' + l + '</span>').join('') + '</div><button class="btn soft sm" style="margin-top:10px" data-a="editPlace" data-x="' + pl.id + '" data-y="missing">＋ 補充缺少資料</button>') +
        '<section class="dsec keep">' + '<div class="chips" style="margin-top:12px">' +
        chip(pl.favorite, 'togFav', pl.id, UI.icon('heart') + ' 收藏') + chip(pl.wishlist, 'togWish', pl.id, UI.icon('wish') + ' 想去') +
        '<span class="chip sm" style="' + (sum.visits.length ? 'background:var(--primary-soft);border-color:var(--primary-light);color:var(--primary)' : 'color:var(--ink3)') + '">' + UI.icon('pin') + ' ' + (sum.visits.length ? '去過 ' + sum.visits.length + ' 次' : '還沒去過') + '</span>' +
        chip(TM.wantsAgain(pl, sum), 'togAgain', pl.id, UI.icon('repeat') + ' ' + (sum.revisit ? esc((S.cfg.revisits.find((r) => r.id === sum.revisit) || {}).label) : '想再去')) + '</div>' + '</section>' +
        '<div class="btnrow" style="margin-top:14px"><button class="btn pri" data-a="newVisit" data-x="' + pl.id + '">＋ 新增造訪</button><button class="btn" data-a="editPlace" data-x="' + pl.id + '">' + UI.icon('edit') + ' 編輯</button></div>' +
        '<div class="chips scroll" style="margin-top:8px"><button class="chip sm" data-a="editPlace" data-x="' + pl.id + '" data-y="missing">＋ 補充資料</button>' + (S.assets ? '<label class="chip sm" style="cursor:pointer">' + UI.icon('camera') + ' 新增照片<input type="file" accept="image/*" multiple hidden data-i="photoUpload" data-target="place:' + pl.id + '"></label>' : '') + '<button class="chip sm" data-a="editTags" data-x="' + pl.id + '">' + UI.icon('item') + ' 編輯標籤</button><button class="chip sm" data-a="extCheck" data-x="' + pl.id + '">' + UI.icon('search') + ' 檢查最新資料</button><button class="chip sm" data-a="placeOnMap" data-x="' + pl.id + '">' + UI.icon('map') + ' 地圖</button></div>' +
        '<p class="muted" style="margin-top:14px;font-size:11.5px">建立 ' + UI.fmtDate((pl.createdAt || '').slice(0, 10)) + ' · 更新 ' + UI.fmtDate((pl.updatedAt || '').slice(0, 10)) + ' · ' + UI.icon('wish') + ' 我自己新增</p>',
    };
  };
  A.secToggle = (k) => { const p = P(); p.open = p.open || {}; p.open[k] = !p.open[k]; rerender(); };
  A.dismissCreated = () => { P().justCreated = false; rerender(); };
  A.togFav = (id) => { const pl = db().places[id]; UI.async(() => R().updatePlace(id, { favorite: !pl.favorite, favoritedAt: !pl.favorite ? new Date().toISOString() : null }), !pl.favorite ? '❤️ 已收藏' : '已取消收藏'); };
  A.togWish = (id) => { const pl = db().places[id]; UI.async(() => R().updatePlace(id, { wishlist: !pl.wishlist }), !pl.wishlist ? '📌 已加入想去' : '已移出想去'); };
  A.togAgain = (id) => { const pl = db().places[id]; const sum = UI.summary(pl); if (!pl.revisitWish && sum.revisit === 'love') return UI.toast('最近一次造訪選了「很想再去」，到造訪紀錄修改'); UI.async(() => R().updatePlace(id, { revisitWish: !pl.revisitWish }), !pl.revisitWish ? '🔁 已標記想再去' : '已取消想再去'); };
  A.placeOnMap = (id) => { S.highlight = id; S.listState = 'half'; UI.openFullMap({ place: id }); };
  A.restorePlace = (id) => UI.async(() => R().restorePlace(id), '✓ 已復原');
  A.restoreTrash = (id) => UI.async(() => R().restoreFromTrash(id), '✓ 已從回收區還原');
  A.placeMore = (id) => UI.openSheet('placeMore', { id });
  UI.sheets.placeMore = ({ id }) => {
    const pl = db().places[id];
    const item = (a, icon, t, d, cls) => '<button class="row" data-a="' + a + '" data-x="' + id + '"><span class="ic">' + icon + '</span><span class="body"><span class="nm"' + (cls ? ' style="color:var(--no)"' : '') + '>' + t + '</span>' + (d ? '<span class="meta">' + d + '</span>' : '') + '</span></button>';
    return { title: esc(pl.name), body: '<div class="list">' +
      item('statusSheet', '🏪', '店家狀態／改名／搬遷', UI.STATUS[pl.status || 'unknown'][0]) + item('mergeStart', '🔀', '合併重複地點', '把另一筆的造訪、照片、標籤都併過來') + item('compareWith', '⚖️', '和其他地點比較', '') + item('extCheck', '🔎', '檢查最新資料', '外部資料只提供建議，不會自動覆蓋') +
      (pl.archived ? item('restorePlace', '📦', '復原封存', '') : item('archivePlace', '📦', '封存', '保留所有歷史，不出現在一般搜尋')) +
      (pl.deleted ? item('restoreTrash', '♻️', '從回收區還原', '') : item('trashPlace', '🗑️', '刪除（移到回收區）', '可以從設定 → 回收區還原', true)) + '</div>' };
  };
  A.archivePlace = (id) => { UI.closeSheet(); UI.async(() => R().archivePlace(id)).then(() => UI.toast('地點已移至封存', { a: 'restorePlace', x: id, label: '復原' })); };
  A.trashPlace = (id) => {
    const n = UI.summary(db().places[id]).visits.length;
    UI.dialog('刪除這個地點？', (n ? '<p>這個地點有 <b>' + n + '</b> 筆造訪紀錄。建議改用「封存」：保留歷史，只是不出現在一般搜尋。</p>' : '') + '<p class="muted">刪除會先放到回收區，可以還原。</p>',
      [{ label: '封存就好', a: 'archivePlace', x: id }, { label: '移到回收區', a: 'trashConfirm', x: id, cls: 'danger' }]);
  };
  A.trashConfirm = (id) => { UI.closeSheet(); UI.async(() => R().trashPlace(id)).then(() => { UI.back(); UI.toast('已移到回收區', { a: 'restoreTrash', x: id, label: '還原' }); }); };

  /* 店家狀態／改名／搬遷 */
  A.statusSheet = (id) => UI.openSheet('status', { id, draft: { name: db().places[id].name, address: '', latitude: null, longitude: null }, mode: null });
  UI.sheets.status = (sp) => {
    const pl = db().places[sp.id];
    return { title: '店家狀態',
      body: '<div class="chips">' + Object.entries(UI.STATUS).map(([k, [l]]) => chip((pl.status || 'unknown') === k, 'setStatus', k, l)).join('') + '</div>' +
        '<div class="fsec"><div class="t">改名</div><p class="muted" style="margin:0 0 6px">舊名稱會保留，搜尋舊名也找得到。</p><input class="inp" data-f="name" value="' + esc(sp.draft.name) + '"><button class="btn sm pri" style="margin-top:8px" data-a="doRename" data-x="' + sp.id + '">確認改名</button></div>' +
        '<div class="fsec"><div class="t">搬遷</div><p class="muted" style="margin:0 0 6px">舊地址「' + esc(pl.address || '未知') + '」會留在搬遷紀錄，過去的造訪仍屬於這個地點。</p><input class="inp" data-f="address" placeholder="新地址" value="' + esc(sp.draft.address) + '">' +
        '<div class="timepair" style="margin-top:8px"><input class="inp" inputmode="decimal" placeholder="新緯度（選填）" data-f="latitude" data-num><input class="inp" inputmode="decimal" placeholder="新經度（選填）" data-f="longitude" data-num></div><button class="btn sm pri" style="margin-top:8px" data-a="doRelocate" data-x="' + sp.id + '">記錄搬遷</button></div>' };
  };
  A.setStatus = (k) => { const id = SP().id; UI.async(() => R().setStatus(id, k), '✓ 狀態：' + UI.STATUS[k][0]).then(() => UI.renderSheet()); };
  A.doRename = (id) => { const n = SP().draft.name.trim(); if (!n) return; UI.async(async () => { await R().renamePlace(id, n); await R().setStatus(id, 'active'); }, '✓ 已改名，舊名已保留').then(() => UI.closeSheet()); };
  A.doRelocate = (id) => { const d = SP().draft; if (!d.address.trim() && d.latitude == null) return UI.toast('請輸入新地址或座標'); UI.async(() => R().relocatePlace(id, { address: d.address.trim(), latitude: d.latitude, longitude: d.longitude }), '✓ 已記錄搬遷').then(() => UI.closeSheet()); };

  /* 合併 */
  A.mergeStart = (id) => UI.openSheet('merge', { id, q: '', pick: null });
  UI.sheets.merge = (sp) => {
    const pl = db().places[sp.id];
    const q = sp.q.trim();
    const cands = Object.values(db().places).filter((x) => x.id !== sp.id && !x.deleted && !x.mergedInto).map((x) => ({ x, s: q ? TM.similarity(q, x.name, x.previousNames) : TM.similarity(pl.name, x.name, x.previousNames) })).filter((m) => (q ? m.s > 0.3 : m.s > 0.4)).sort((a, b) => b.s - a.s).slice(0, 8);
    const other = sp.pick && db().places[sp.pick];
    return { title: '合併地點',
      body: other ? '<p>把「<b>' + esc(other.name) + '</b>」合併到「<b>' + esc(pl.name) + '</b>」：</p><ul class="muted" style="padding-left:18px;margin:0"><li>' + UI.summary(other).visits.length + ' 筆造訪、' + (other.photos || []).length + ' 張照片、標籤、收藏、旅行紀錄全部移過來</li><li>空白欄位會用對方的資料補上</li><li>「' + esc(other.name) + '」會變成曾用名，可以搜尋</li><li>被合併的那筆會封存（可追溯），不會消失</li></ul>'
        : '<input class="inp" data-i="mergeQ" placeholder="搜尋要合併進來的地點" value="' + esc(sp.q) + '"><div class="list" style="margin-top:10px">' + (cands.length ? cands.map((m) => '<button class="row" data-a="mergePick" data-x="' + m.x.id + '"><span class="ic">' + UI.thumb(m.x) + '</span><span class="body"><span class="nm">' + esc(m.x.name) + '</span><span class="meta">' + esc(UI.areaText(m.x)) + ' · ' + UI.summary(m.x).visits.length + ' 次造訪</span></span></button>').join('') : '<div class="empty">沒有相似的地點</div>') + '</div>',
      foot: other ? '<button class="btn" data-a="mergePick" data-x="">重選</button><button class="btn pri" style="flex:2" data-a="mergeDo">確認合併</button>' : '' };
  };
  A.i_mergeQ = (v) => { SP().q = v; clearTimeout(A._mq); A._mq = setTimeout(() => { UI.renderSheet(); const i = $('[data-i="mergeQ"]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 250); };
  A.mergePick = (x) => { SP().pick = x || null; UI.renderSheet(); };
  A.mergeDo = () => { const sp = SP(); UI.async(() => R().mergePlaces(sp.id, sp.pick), '✓ 已合併，歷史資料都保留').then(() => UI.closeSheet()); };

  /* 地點標籤（地點本身的標籤，和每次造訪的感受分開） */
  A.editTags = (id) => { const pl = db().places[id]; UI.openSheet('placeTags', { id, cat: pl.category, draft: { tags: (pl.tags || []).slice() }, tagUI: {} }); };
  UI.sheets.placeTags = (sp) => ({ title: '🏷️ 地點標籤', body: '<p class="muted" style="margin:0 0 8px">這裡是地點本身的標籤；每次造訪的感受在「造訪紀錄」裡。分類不是標籤。</p>' + UI.tagPickerHtml(sp.draft, sp.cat, sp.tagUI, 'place', false), foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="placeTagsSave">儲存</button>' });
  A.placeTagsSave = () => { const sp = SP(); UI.async(() => R().updatePlace(sp.id, { tags: sp.draft.tags }), '✓ 已更新標籤').then(() => UI.closeSheet()); };

  /* ═════════════ 編輯地點（分組全螢幕編輯） ═════════════ */
  A.editPlace = (id, el) => { const pl = db().places[id]; UI.go('edit', { id, focus: el && el.dataset.y, draft: clone(pl), renameKeep: false, geoCursor: null, tagUI: {} }); };
  UI.views.edit = (p) => {
    const d = p.draft, orig = db().places[p.id];
    if (!orig) return { html: UI.header('找不到地點') };
    const missing = p.focus === 'missing';
    const card = (title, inner, isMissing) => '<div class="card fgrp" style="margin-top:12px' + (missing && isMissing ? ';border-color:var(--warning);background:var(--warning-soft)' : '') + '"><div class="flabel" style="font-size:14px;color:var(--ink)">' + title + (missing && isMissing ? ' <span class="pill warn">缺少</span>' : '') + '</div>' + inner + '</div>';
    const subs = d.category && UI.cat(d.category) ? UI.cat(d.category).subs || [] : [];
    const geoOpen = p.geoOpen || p.focus === 'geo';
    const sections = [
      ['basic', card('基本資料', '<div class="field"><label>名稱</label><input class="inp" data-f="name" value="' + esc(d.name) + '"></div><div class="field"><label>品牌／連鎖（選填，同品牌不同分店是不同地點）</label><input class="inp" data-f="brand" value="' + esc(d.brand || '') + '" placeholder="例：ABC-MART"></div>' + (d.name !== orig.name ? '<label class="switch"><span>這是店家改名（保留舊名稱「' + esc(orig.name) + '」）</span><input type="checkbox" data-a="renameKeep" ' + (p.renameKeep ? 'checked' : '') + '></label>' : '') +
        '<div class="flabel">分類</div><div class="chips">' + S.cfg.categories.filter((c) => !c.hidden).map((c) => chip(d.category === c.id, 'eCat', c.id, UI.catIcon(c) + ' ' + esc(c.label))).join('') + '</div>' +
        (subs.length ? '<div class="lvl">子分類</div><div class="chips">' + subs.map((s) => chip(d.subcategory === s, 'eSub', s, esc(s))).join('') + '</div>' : '') +
        '<div class="flabel" style="margin-top:14px">地區</div>' + (geoOpen ? UI.placeDestHtml(p, 'edit') : '<div class="note" style="margin:0">' + esc(TM.placeDeepestNode(d) ? TM.ancestors(S.cfg, TM.placeDeepestNode(d)).map((n) => n.name).join(' › ') : '⚪ 地區未知') + ' <button class="linkbtn" data-a="eGeoOpen">修改</button></div>'), !d.category || !d.adminId), !d.category || !d.adminId],
      ['loc', card('位置', UI.locationEditorHtml(d), !d.address || !TM.hasCoords(d)), !d.address || !TM.hasCoords(d)],
      ['hours', card('營業資訊', UI.hoursEditorHtml(d), !TM.hasOpeningHours(d)), !TM.hasOpeningHours(d)],
      ['contact', card('聯絡', '<div class="field"><label>電話</label><input class="inp" type="tel" data-f="phone" value="' + esc(d.phone) + '"></div><div class="field"><label>官方網站</label><input class="inp" type="url" data-f="website" value="' + esc(d.website) + '" placeholder="https://"></div>', !d.phone || !d.website), !d.phone || !d.website],
      ['mine', card('我的資料', '<label class="switch"><span>' + UI.icon('heart') + ' 收藏</span><input type="checkbox" data-f="favorite" ' + (d.favorite ? 'checked' : '') + '></label><label class="switch"><span>' + UI.icon('wish') + ' 想去</span><input type="checkbox" data-f="wishlist" ' + (d.wishlist ? 'checked' : '') + '></label><label class="switch"><span>' + UI.icon('repeat') + ' 想再去</span><input type="checkbox" data-f="revisitWish" ' + (d.revisitWish ? 'checked' : '') + '></label>' +
        '<div class="field"><label>' + UI.icon('note') + ' 我會記得這裡，是因為……（一句話）</label><input class="inp" maxlength="60" data-f="memoryLine" value="' + esc(d.memoryLine || '') + '" placeholder="例：第一次買到這款嬰兒乳液的地方"></div>' +
        '<p class="muted" style="margin:8px 0 0">評價、感受、同行者、備註屬於每一次造訪，在地點頁的「我的造訪」修改。</p>', false), false],
      ['photos', card('照片', photoInput('placeDraft') + photosHtml(d.photos, 'pPhotoDel') + '<p class="muted" style="margin:6px 0 0">第一張是封面。</p>', !(d.photos || []).length), !(d.photos || []).length],
    ];
    if (missing) sections.sort((a, b) => (b[2] ? 1 : 0) - (a[2] ? 1 : 0));
    return { form: true, after: () => UI.destAfter(),
      html: UI.header(missing ? '＋ 補充資料' : '編輯') + '<div class="muted">' + esc(orig.name) + '</div>' + sections.map((s) => s[1]).join('') +
        '<div style="height:90px"></div><div class="stickyfoot"><div class="inner btnrow"><button class="btn" data-a="back">取消</button><button class="btn pri" style="flex:2" data-a="eSave">儲存</button></div></div>' };
  };
  A.eCat = (x) => { const d = P().draft; d.category = d.category === x ? null : x; d.subcategory = null; rerender(); };
  A.eSub = (x) => { const d = P().draft; d.subcategory = d.subcategory === x ? null : x; rerender(); };
  A.eGeoOpen = () => { P().geoOpen = true; rerender(); };
  A.renameKeep = () => { P().renameKeep = !P().renameKeep; };
  A.eSave = async () => {
    const p = P(), d = p.draft, orig = db().places[p.id];
    if (!d.name || !d.name.trim()) return UI.toast('名稱不能是空的');
    const patch = {};
    for (const k of ['brand', 'memoryLine', 'category', 'subcategory', 'countryId', 'regionId', 'cityId', 'adminId', 'tourismId', 'address', 'googleMapsUrl', 'latitude', 'longitude', 'phone', 'website', 'favorite', 'wishlist', 'revisitWish', 'photos', 'openingHours', 'specialOpeningHours'])
      if (JSON.stringify(d[k] ?? null) !== JSON.stringify(orig[k] ?? null)) patch[k] = d[k];
    if (typeof patch.latitude === 'number' && isNaN(patch.latitude)) patch.latitude = null;
    if (typeof patch.longitude === 'number' && isNaN(patch.longitude)) patch.longitude = null;
    if (patch.openingHours) cleanOH(patch);
    if ('favorite' in patch) patch.favoritedAt = patch.favorite ? new Date().toISOString() : null;
    const ok = await UI.async(async () => {
      if (d.name.trim() !== orig.name) { if (p.renameKeep) await R().renamePlace(p.id, d.name); else patch.name = d.name.trim(); }
      if (Object.keys(patch).length) await R().updatePlace(p.id, patch);
      return true;
    });
    if (ok) { UI.toast('✓ 已儲存，搜尋與地圖已更新'); UI.back(); }
  };

  /* ═════════════ 造訪紀錄（新增／編輯） ═════════════ */
  A.newVisit = (placeId, el) => UI.go('visit', { placeId, visitId: null, draft: { createdFrom: (el && el.dataset && el.dataset.y) || 'place', visitDate: UI.today(), tripId: guessTrip(placeId), tripAuto: !!guessTrip(placeId), rating: null, revisit: null, feelingTags: [], negTags: [], companions: [], personalNote: '', photos: [] }, tagUI: {} });
  A.editVisit = (vid) => { const v = db().visits[vid]; UI.go('visit', { placeId: v.placeId, visitId: vid, draft: clone(v), tagUI: {} }); };
  function guessTrip(placeId, date) { const pl = db().places[placeId]; if (!pl) return null; return TM.autoTripFor(S.cfg, db(), pl, date || UI.today()).tripId; }
  /** 旅程歸屬：唯一符合（日期＋地點）→ 已加入；多趟符合 → 請選；沒有 → 尚未連結旅程 */
  UI.visitTripHtml = (v, pl) => { const draftVisit = () => v;
    const m = TM.autoTripFor(S.cfg, db(), pl, v.visitDate);
    const t = v.tripId && db().trips[v.tripId];
    const tinfo = (x) => esc(x.name) + '<small>' + esc([x.startDate, x.endDate].filter(Boolean).join(' — ').replace(/-/g, '/')) + '</small>';
    if (t && !P().tripEditing) { const auto = v.tripAuto || m.tripId === t.id; return '<div class="vt on"><span>' + UI.icon('route') + '</span><div><b>' + (auto ? '已自動加入：' : '已加入：') + tinfo(t) + '</b>' + (auto ? '<em>依日期與地點判斷（只有這一趟符合）</em>' : '') + '</div><span class="vt-acts"><button class="linkbtn" data-a="vTripEdit">修改</button><button class="linkbtn" data-a="vTripNone">移除</button></span></div>'; }
    const cands = m.candidates.map((c) => c.trip);
    const all = Object.values(db().trips).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')).filter((x) => !cands.includes(x)).slice(0, 6);
    return '<div class="vt">' + (cands.length > 1 ? '<p class="vt-q">可能屬於以下旅行（有 ' + cands.length + ' 趟符合，請選一趟）</p>' : cands.length === 1 ? '<p class="vt-q">日期符合這趟旅程，但地點不在目的地裡：要加入嗎？</p>' : '<p class="vt-q">尚未連結旅程' + (v.visitDate ? '（' + esc(v.visitDate.replace(/-/g, '/')) + ' 沒有符合的旅程）' : '') + '</p>') +
      cands.map((x) => '<button class="vt-o' + (v.tripId === x.id ? ' on' : '') + '" data-a="vTrip" data-x="' + x.id + '"><i></i>' + tinfo(x) + '</button>').join('') +
      '<details class="vt-more"' + (P().tripEditing ? ' open' : '') + '><summary>＋ 加入其他旅程</summary>' + all.map((x) => '<button class="vt-o' + (v.tripId === x.id ? ' on' : '') + '" data-a="vTrip" data-x="' + x.id + '"><i></i>' + tinfo(x) + '</button>').join('') + '</details><button class="linkbtn" data-a="vNewTrip" data-x="">＋ 建立新旅程</button>' +
      (v.tripId ? '<button class="linkbtn" data-a="vTripNone">不屬於任何旅程</button>' : '') + '</div>';
  };
  /* ── 地點 ↔ 想去 ↔ 造訪 ↔ 旅程：同一個地點的不同視角 ── */
  const WS = { want: ['想去', 'ws'], scheduled: ['已安排', 'sc'], visited: ['已去過', 'vs'], revisit: ['已去過・再訪想去', 'vs'], paused: ['暫時擱置', 'mu'], dropped: ['不再想去', 'mu'] };
  UI.wantLabel = (pl) => { const st = TM.wantStatus(S.cfg, db(), pl, UI.today()); return st ? WS[st] : null; };
  UI.placeRelHtml = (pl) => {
    const st = TM.wantStatus(S.cfg, db(), pl, UI.today());
    const vs = Object.values(db().visits).filter((v) => v.placeId === pl.id).sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || ''));
    const trips = [...new Set(vs.map((v) => v.tripId).filter(Boolean))].map((id) => db().trips[id]).filter(Boolean);
    const planned = Object.values(db().trips).filter((t) => (t.placeIds || []).includes(pl.id) && !trips.includes(t));
    const lab = st ? WS[st] : null;
    return '<section class="prel">' + (lab ? '<span class="prel-st ' + lab[1] + '">' + lab[0] + '</span>' : '') +
      '<p class="prel-l">' + (vs.length ? '去過 <b>' + vs.length + '</b> 次・最近造訪 <b>' + esc((vs[0].visitDate || '').replace(/-/g, '/')) + '</b>' : '還沒有造訪紀錄') + (pl.favReason ? '<br><small>想去的原因：' + esc(pl.favReason) + '</small>' : '') + '</p>' +
      (trips.length ? trips.map((t) => '<button class="prel-t" data-a="openTrip" data-x="' + t.id + '">' + UI.icon('route') + '<span><b>' + esc(t.name) + '</b><small>' + esc([t.startDate, t.endDate].filter(Boolean).join(' — ').replace(/-/g, '/')) + '</small></span><em>查看這趟旅程 →</em></button>').join('') : '') +
      (planned.length ? planned.map((t) => '<button class="prel-t plan" data-a="openTrip" data-x="' + t.id + '">' + UI.icon('route') + '<span><b>已安排在 ' + esc(t.name) + '</b><small>' + esc([t.startDate, t.endDate].filter(Boolean).join(' — ').replace(/-/g, '/')) + '</small></span><em>→</em></button>').join('') : '') +
      '<div class="btnrow prel-a"><button class="btn sm pri" data-a="newVisit" data-x="' + pl.id + '" data-y="' + (pl.wishlist ? 'wishlist' : 'place') + '">＋ 記錄這次造訪</button>' +
      (st === 'visited' ? '<button class="btn sm" data-a="wantAgain" data-x="' + pl.id + '">＋ 再想去一次</button>' : '') +
      (st === 'want' || st === 'scheduled' ? '<button class="btn sm" data-a="wantSet" data-x="' + pl.id + '" data-y="paused">暫時擱置</button>' : '') +
      (st === 'paused' || st === 'dropped' ? '<button class="btn sm" data-a="wantSet" data-x="' + pl.id + '" data-y="">恢復想去</button>' : '') + '</div></section>';
  };
  A.wantAgain = async (id) => { const p = db().places[id]; await UI.async(() => R().save('place', Object.assign({}, p, { revisitWish: true, wishlist: true })), '✓ 已加入「再訪想去」'); rerender(); };
  A.wantSet = async (id, el) => { const p = db().places[id]; await UI.async(() => R().save('place', Object.assign({}, p, { wantState: el.dataset.y || null, wishlist: el.dataset.y ? p.wishlist : true }))); rerender(); };
  A.vTripEdit = () => { P().tripEditing = true; rerender(); };
  A.vTripNone = () => { const v = draftVisit(); v.tripId = null; v.tripChoice = 'none'; P().tripEditing = false; rerender(); };
  A.i_vDate = (val) => { const p = P(); const v = draftVisit(); v.visitDate = val; const pl = db().places[p.placeId] || p.draft; if (!pl) return;
    if (!p.tripEditing && v.tripChoice !== 'none') { const a = TM.autoTripFor(S.cfg, db(), pl, val); v.tripId = a.tripId; v.tripAuto = !!a.tripId; }
    const box = $('#vtrip'); if (box) box.innerHTML = UI.visitTripHtml(v, pl); };
  UI.views.visit = (p) => {
    const pl = db().places[p.placeId], v = p.draft;
    if (!pl) return { html: UI.header('找不到地點') };
    return { form: true,
      html: UI.header(p.visitId ? '編輯造訪' : '＋ 新增造訪') + '<div class="note">' + UI.icon('pin') + ' ' + esc(pl.name) + ' · ' + esc(UI.areaText(pl) || '') + '</div>' +
        '<div class="timepair"><div style="flex:1"><label class="flabel">日期</label>' + UI.dateField(v.visitDate || '', 'i:vDate') + '</div><div style="flex:0 0 120px"><label class="flabel">時間（選填）</label><input class="inp" type="time" data-f="visitTime" value="' + esc(v.visitTime || '') + '"></div></div>' +
        '<div class="field"><label>我的評價（這一次）</label>' + ratingPicker(v.rating, 'vRating') + '</div>' +
        '<div class="field"><label>我的感受</label>' + UI.tagPickerHtml(v, pl.category, p.tagUI, 'visit', true) + '</div>' +
        '<div class="field"><label>還想再去嗎？</label><div class="chips">' + S.cfg.revisits.map((r) => chip(v.revisit === r.id, 'vRevisit', r.id, r.icon + ' ' + esc(r.label))).join('') + '</div></div>' +
        '<div class="field"><label>旅程</label><div id="vtrip">' + UI.visitTripHtml(v, pl) + '</div>' + (P().newTrip ? tripPicker(v, pl) : '') + '</div>' +
        '<div class="field"><label>同行者</label>' + companionPicker(v.companions, 'vComp') + '</div>' +
        '<div class="field"><label>我的備註（一兩句就好）</label><textarea class="inp" data-f="personalNote" placeholder="例：長輩走起來有點累。">' + esc(v.personalNote || '') + '</textarea></div>' +
        '<div class="field"><label>照片</label>' + photoInput('visitDraft') + photosHtml(v.photos, 'vPhotoDel') + '</div>' +
        (p.visitId ? '<button class="btn danger sm" data-a="visitDelete">刪除這筆造訪</button>' : '') +
        '<div style="height:90px"></div><div class="stickyfoot"><div class="inner btnrow"><button class="btn" data-a="back">取消</button><button class="btn pri" style="flex:2" data-a="visitSave">儲存</button></div></div>' };
  };
  A.visitSave = async () => {
    const p = P(); const v = clone(p.draft);
    const ok = await UI.async(async () => {
      if (p.visitId) { await R().updateVisit(p.visitId, v); const tr = v.tripId && db().trips[v.tripId]; if (tr && !(tr.placeIds || []).includes(p.placeId)) await R().save('trip', Object.assign({}, tr, { placeIds: (tr.placeIds || []).concat(p.placeId) })); }
      else await R().addVisit(p.placeId, v);
      return true;
    });
    if (ok) { UI.toast('✓ 已儲存造訪，統計與地圖已更新'); UI.back(); }
  };
  A.visitDelete = () => UI.dialog('刪除這筆造訪？', '<p>這筆造訪的評價、感受與備註會被刪除，地點本身保留。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '刪除', a: 'visitDeleteDo', cls: 'danger' }]);
  A.visitDeleteDo = () => { const p = P(); UI.closeSheet(); UI.async(() => R().remove('visit', p.visitId), '已刪除造訪').then(() => UI.back()); };

  /* ═════════════ 旅行／足跡／統計 ═════════════ */
  UI.views.trips = (p) => {
    const tab = p.tab || S.tripsTab || 'trips';
    const segs = [['trips', '旅行'], ['foot', '我的足跡'], ['stats', '統計']];
    let body = '';
    if (tab === 'trips') {
      const allTrips = Object.values(db().trips).sort((a, b) => (b.startDate || b.createdAt || '').localeCompare(a.startDate || a.createdAt || ''));
      const shelved = allTrips.filter((t) => ['cancelled', 'archived'].includes(TM.tripStatus(t)));
      const trips = allTrips.filter((t) => !shelved.includes(t));
      const byYear = {};
      for (const t of trips) { const y = (t.startDate || t.createdAt || '').slice(0, 4) || '未設定日期'; (byYear[y] = byYear[y] || []).push(t); }
      const loose = Object.values(db().visits).filter((v) => !v.tripId && db().places[v.placeId] && !db().places[v.placeId].deleted);
      let first = true;
      // 三種檢視：手帳列表／票券／時間軸（和版型無關，使用者自己選）
      const tv = S.tripView || 'journal';
      const viewSw = '<div class="seg3">' + [['journal', '手帳列表'], ['ticket', '旅票'], ['timeline', '時間軸']].map(([k, l]) => '<button class="' + (tv === k ? 'on' : '') + '" data-a="tripViewSet" data-x="' + k + '">' + l + '</button>').join('') + '</div>';
      const ticketOf = (t) => UI.ds.ticket(t, { photos: false });
      const tl = () => '<ol class="tl">' + Object.keys(byYear).sort().map((y) => '<li class="tl-y"><b>' + esc(y) + '</b><ol>' + byYear[y].slice().sort((a, b) => (a.startDate || '').localeCompare(b.startDate || '')).map((t) => { const i = UI.tripInfo(t); return '<li><button data-a="openTrip" data-x="' + t.id + '"><span class="tl-dot' + (i.future ? ' f' : '') + '"></span><small>' + esc(i.range || '日期未定') + '</small><strong>' + esc(i.title) + '</strong>' + (i.names.length > 1 ? '<em>' + esc(i.names.join(' → ')) + '</em>' : '') + '</button></li>'; }).join('') + '</ol></li>').join('') + '</ol>';
      // ✨ 我的旅行頁：獨立的個人旅行網站，這裡只放入口（內容由那個網站自己呈現）
      const myPage = '<a class="row daily-entry my-travel-page" href="' + UI.MY_TRAVEL_PAGE + '" target="_blank" rel="noopener"><span class="ic" aria-hidden="true">✨</span><span class="body"><span class="nm">我的旅行頁</span><span class="meta">我的個人旅行網站（另開新頁）</span></span><span class="muted" aria-hidden="true">↗</span></a>';
      body = viewSw + myPage + '<button class="row daily-entry" data-a="openDaily"><span class="ic">' + UI.icon('item') + '</span><span class="body"><span class="nm">日常購物</span><span class="meta">平常逛街買的，不用先建立旅行</span></span><span class="muted">›</span></button>' + (trips.length ? (tv === 'timeline' ? tl() : Object.keys(byYear).sort().reverse().map((y) => UI.ds.kicker(y) + '<div class="ds-trips">' + byYear[y].map((t) => { if (tv === 'ticket') return ticketOf(t); const h = UI.ds.travel(t, { role: 'list', big: first }); first = false; return h; }).join('') + '</div>').join(''))
          : UI.ds.empty('還沒有旅行', '第一趟旅行，就從選一個目的地開始。', '<button class="ds-cta" data-a="newTrip">＋ 新增旅行</button>')) +
        (shelved.length ? UI.ds.section('曾經規劃', { en: 'PLANNED BEFORE', count: shelved.length }) + '<div class="ixl">' + shelved.map((t) => { const i = UI.tripInfo(t); return '<button class="row" data-a="openTrip" data-x="' + t.id + '"><span class="body"><span class="nm">' + esc(i.title) + '</span><span class="meta">' + esc(TM.TRIP_STATUS[TM.tripStatus(t)]) + '・' + esc(i.range || '日期未定') + '</span></span><span class="muted">›</span></button>'; }).join('') + '</div>' : '') +
        (loose.length ? UI.ds.section('還沒歸到旅行的足跡') + '<div class="ixl">' + [...new Set(loose.map((v) => v.placeId))].slice(0, 20).map((id) => UI.ixRow(db().places[id], null)).join('') + '</div>' : '');
    } else if (tab === 'foot') {
      const st = TM.stats(S.cfg, db());
      const years = {};
      for (const v of Object.values(db().visits)) { const pl = db().places[v.placeId]; if (!pl || pl.deleted || !v.visitDate) continue; const y = v.visitDate.slice(0, 4); years[y] = years[y] || new Set(); if (pl.countryId) years[y].add(pl.countryId); }
      body = '<div class="ds-list" style="margin-top:12px">' + S.cfg.countries.filter((c) => !c.hidden).map((c) => {
        const s = TM.stats(S.cfg, db(), c.id); if (!s.places) return '';
        const last = Object.values(db().visits).filter((v) => db().places[v.placeId] && db().places[v.placeId].countryId === c.id).map((v) => v.visitDate).sort().pop();
        return UI.ds.row({ a: 'openNode', x: c.id, lead: '<span class="flag">' + c.flag + '</span>', title: esc(c.name), meta: s.trips + ' 次 · ' + s.cities + ' 個城市 · ' + s.places + ' 個地點' + (last ? ' · 最近 ' + UI.fmtDate(last).slice(0, 7) : '') });
      }).join('') + '</div>' + (st.places ? '' : UI.ds.empty('還沒有足跡', '去過的第一個地方，就從現在開始。')) +
        (Object.keys(years).length ? '<div class="sec"><h2>依年份</h2></div><div class="list">' + Object.keys(years).sort().reverse().map((y) => '<div class="row"><span class="ic" style="font-size:13px;font-weight:700">' + y + '</span><span class="body"><span class="nm">' + [...years[y]].map((c) => (UI.country(c) || {}).flag + ' ' + (UI.country(c) || {}).name).join('　') + '</span></span></div>').join('') + '</div>' : '');
    } else {
      const st = TM.stats(S.cfg, db());
      const box = (n, l) => '<span><b>' + n + '</b>' + l + '</span>';
      body = '<div class="ds-stats wide">' + box(st.countries, '國家') + box(st.cities, '城市') + box(st.places, '地點') + box(st.trips, '旅行') + box(st.visits, '造訪') + box(st.favorites, '收藏') + box(st.wishlist, '想去') + box(st.again, '想再去') + box(st.visited, '去過') + '</div>' +
        '<div class="sec"><h2>最常去城市</h2></div>' + (st.topCities.length ? '<div class="list">' + st.topCities.map((x) => '<button class="row" data-a="openNode" data-x="' + x.id + '"><span class="body"><span class="nm">' + esc((UI.node(x.id) || {}).name) + '</span></span><span class="muted">' + x.n + ' 次造訪</span></button>').join('') + '</div>' : '<p class="muted">還沒有資料</p>') +
        '<p class="muted" style="margin-top:14px">這些只是你自己的資料統計，系統不會替地點打分數。</p>';
    }
    return { live: true, html: UI.ds.pageHeader({ eyebrow: 'MY JOURNEYS', title: '我的旅行', sub: Object.keys(db().trips).length + ' 趟旅行', back: S.stack.length > 1 }) + UI.ds.tabs(segs, tab, 'tripsTab') + '<div class="ds-page">' + body + '</div>' };
  };
  A.tripViewSet = (x) => { S.tripView = x; UI.render(); };
  A.tripsTab = (x) => { S.tripsTab = x; P().tab = x; UI.render(); };
  // A.newTrip：由 forms.js 的分步新增旅行取代（同名動作後載入會覆蓋，這裡的舊版已刪除，2026-11-13）
  A.editTrip = (id) => { const d = clone(db().trips[id]); d.destinations = TM.tripDestinations(S.cfg, db(), db().trips[id]); UI.openSheet('tripEdit', { id, draft: d }); };
  UI.sheets.tripEdit = (sp) => ({ title: sp.id ? '編輯旅行' : '＋ 新增旅行',
    body: '<div class="field"><label>名稱</label><input class="inp" data-f="name" value="' + esc(sp.draft.name) + '" placeholder="例：2027 京都＋大阪＋奈良"></div><div class="field"><label>日期</label>' + UI.dateRangeHtml(sp.draft, sp.dr || (sp.dr = {})) + '</div>' +
      '<div class="field"><label>目的地（可以多個、可以跨國，順序就是旅行路線）</label>' + UI.destListHtml((sp.draft.destinations || []).map((x) => TM.resolveNode(S.cfg, x)), 'tripDraft') +
        (sp.dest ? '<div class="dpanel">' + UI.destPickerHtml(sp.dest) + '<button class="btn pri block" style="margin-top:12px" data-a="tripDestDone">完成選擇</button></div>' : '<button class="btn soft sm" style="margin-top:8px" data-a="tripDestAdd">' + UI.icon('plus') + ' 新增目的地</button>') + '</div>' +
      '<div class="field"><label>參與者</label>' + UI.mePickHtml(sp.draft, sp.id ? db().trips[sp.id] : null) + '</div>' +
      '<div class="field"><label>同行者</label>' + UI.personPickHtml(sp.draft.participants) + '</div>' +
      (sp.id ? '<div class="field"><label>本次旅行頭像</label><div class="trip-av-row">' + UI.userAvatar(48, { trip: db().trips[sp.id] }) + '<span>' + (db().trips[sp.id].avatarId ? '這趟旅行專用頭像' : '使用我的預設頭像') + '</span><button class="btn sm" data-a="avatarFor" data-x="trip" data-y="' + sp.id + '">更換</button></div><p class="muted" style="margin:6px 0 0">只改這趟旅行；我的預設頭像和其他旅行不會跟著變。</p></div>' : '') +
      '<div class="field"><label>旅行備註（選填）</label><input class="inp" data-f="notes" value="' + esc(sp.draft.notes || '') + '"></div>' +
      (!sp.id && (sp.draft.destinations || []).length ? UI.memoriesBox(TM.nodeCountry(S.cfg, sp.draft.destinations[0]), { title: '上次旅行留下的提醒' }) : '') +
      (sp.id ? '<button class="btn danger sm" data-a="tripDelete" data-x="' + sp.id + '">刪除這趟旅行</button><p class="muted">刪除旅行不會刪除地點或造訪，只是不再歸入這趟旅行。</p>' : ''),
    foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="tripSave">儲存</button>', after: UI.destAfter });
  A.tripPerson = (x) => { const d = SP().draft; d.participants = tog(d.participants || [], x); UI.renderSheet(); };
  A.tripPersonNew = () => { SP().newPerson = ''; UI.renderSheet(); setTimeout(() => { const i = $('[data-i="tripNewPerson"]'); i && i.focus(); }, 30); };
  A.i_tripNewPerson = (v) => { SP().newPerson = v; };
  A.tripSave = async () => {
    const sp = SP(); const d = sp.draft; if (!d.name || !d.name.trim()) return UI.toast('請輸入名稱');
    d.destinations = (d.destinations || []).map((x) => TM.resolveNode(S.cfg, x));
    if (d.destinations.length) d.countryId = TM.nodeCountry(S.cfg, d.destinations[0]);
    if (sp.id) await R().ensureCountries(d.destinations.map((x) => TM.nodeCountry(S.cfg, x)));
    const t = await UI.async(() => (sp.id ? R().save('trip', Object.assign({}, db().trips[sp.id], d)) : R().createTrip(d)), '✓ 已儲存旅行');
    if (t) { UI.closeSheet(); if (!sp.id) UI.go('trip', { id: t.id }); }
  };
  UI.MY_TRAVEL_PAGE = '../index.html';  // 「我的旅行」頁面（只在這裡寫一次）

  /* ── 旅行生命週期：取消出發、封存、恢復、以此行程重新規劃 ── */
  UI.tripLifecycleHtml = (t) => {
    const st = TM.tripStatus(t), src = t.sourceTripId && db().trips[t.sourceTripId];
    const btn = (a, label, cls) => '<button class="btn sm' + (cls ? ' ' + cls : '') + '" data-a="' + a + '" data-x="' + t.id + '">' + label + '</button>';
    const msg = st === 'cancelled' ? '這趟旅行沒有出發。原本的規劃都完整保留，可以隨時拿來重新規劃。'
      : st === 'archived' ? '已封存：不放在主要旅行列表，資料完整保留。' : '';
    return '<section class="trip-life" data-status="' + st + '"><div class="tl-head"><span class="tl-st">' + esc(TM.TRIP_STATUS[st]) + '</span>' +
      (src ? '<button class="linkbtn" data-a="openTrip" data-x="' + src.id + '">參考自：' + esc(src.name || '旅行') + '</button>' : '') + '</div>' +
      (msg ? '<p class="ds-note">' + msg + '</p>' : '') +
      '<div class="btnrow">' + btn('tripReplan', '↗ 以此行程重新規劃', st === 'cancelled' || st === 'completed' || st === 'archived' ? 'pri' : '') +
      (st === 'planning' || st === 'scheduled' ? btn('tripPlanToggle', st === 'planning' ? '改為已排定' : '改回規劃中') : '') + (st === 'cancelled' || st === 'archived' ? btn('tripRestore', '恢復') : (st !== 'completed' ? btn('tripCancel', '取消出發') : '') + btn('tripArchive', '封存')) + '</div></section>';
  };
  A.tripCancel = (id) => UI.dialog('取消出發？', '<p>只會把這趟旅行標記為「已取消」。名稱、日期、路線、地點、筆記都完整保留，之後可以用「以此行程重新規劃」再利用。</p>',
    [{ label: '返回', a: 'closeSheet' }, { label: '取消出發', a: 'tripStatusDo', x: id + '|cancelled', cls: 'danger' }]);
  A.tripArchive = (id) => A.tripStatusDo(id + '|archived');
  /** 規劃中 ↔ 已排定：和取消一樣先確認；已排定＝依日期自動判斷（日期到了變進行中、結束變已完成） */
  A.tripPlanToggle = (id) => { const t = db().trips[id]; const toPlan = TM.tripStatus(t) !== 'planning';
    UI.dialog(toPlan ? '改回「規劃中」？' : '改為「已排定」？', '<p>' + (toPlan ? '這趟旅行會標記為規劃中，日期到了之前都不會顯示倒數。' : '之後依日期自動判斷：出發前是已排定，旅行期間是進行中，結束後是已完成。') + '行程與地點都不會變動。</p>',
      [{ label: '返回', a: 'closeSheet' }, { label: '確認變更', a: 'tripStatusDo', x: id + '|' + (toPlan ? 'planning' : ''), cls: 'pri' }]); };
  A.tripRestore = (id) => A.tripStatusDo(id + '|');
  A.tripStatusDo = async (x) => { const [id, st] = String(x).split('|'); UI.closeSheet(); await UI.async(() => R().setTripStatus(id, st || null), st === 'cancelled' ? '已標記為已取消，規劃都保留' : st === 'archived' ? '已封存' : st === 'planning' ? '已改為規劃中' : '已更新狀態'); UI.render(); };
  A.tripReplan = (id) => { const t = db().trips[id];
    UI.dialog('以此行程重新規劃', '<p class="muted">會建立一趟新的旅行，帶入原本的路線、地點與筆記；造訪紀錄、價格、照片不會帶過去。兩趟之後互不影響。</p>' +
      '<label class="flabel" for="rpName">新旅行名稱</label><input class="inp" id="rpName" value="' + esc(t.name || '') + '">' +
      '<label class="flabel" for="rpStart">出發日（可以之後再填）</label><input class="inp" id="rpStart" type="date">' +
      '<label class="flabel" for="rpEnd">回程日</label><input class="inp" id="rpEnd" type="date">',
      [{ label: '取消', a: 'closeSheet' }, { label: '建立新旅行', a: 'tripReplanDo', x: id, cls: 'pri' }]); };
  A.tripReplanDo = async (id) => {
    const v = (k) => (document.getElementById(k) || {}).value || '';
    const name = v('rpName').trim(); if (!name) return UI.toast('請輸入新旅行名稱');
    if (v('rpStart') && v('rpEnd') && v('rpEnd') < v('rpStart')) return UI.toast('回程日不能早於出發日');
    UI.closeSheet();
    const nt = await UI.async(() => R().cloneTrip(id, { name, startDate: v('rpStart'), endDate: v('rpEnd') }), '已建立新旅行');
    if (nt && nt.id) UI.go('trip', { id: nt.id });
  };
  A.tripDelete = (id) => UI.dialog('刪除這趟旅行？', '<p>地點與造訪紀錄都會保留。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '刪除旅行', a: 'tripDeleteDo', x: id, cls: 'danger' }]);
  A.tripDeleteDo = async (id) => { UI.closeSheet(); await UI.async(async () => { for (const v of Object.values(db().visits)) if (v.tripId === id) await R().updateVisit(v.id, { tripId: null }); await R().remove('trip', id); }, '已刪除旅行'); UI.back(); };
  A.openTrip = (id) => UI.go('trip', { id, mode: 'date' });
  /** 旅行詳情的「＋ 新增造訪」：直接歸入這趟旅行，地區先帶第一個目的地 */
  A.tripAddVisit = (id) => {
    const t = db().trips[id]; if (!t) return;
    const d0 = TM.tripDestinations(S.cfg, db(), t)[0];
    A.addFlow('visited', { dataset: { z: d0 || '' } });
    const p = P(); p.visit.tripId = id;
    if (t.startDate && t.startDate <= UI.today()) p.visit.visitDate = t.startDate;
  };
  UI.views.trip = (p) => {
    const t = db().trips[p.id]; if (!t) return { html: UI.header('找不到旅行') };
    const vs = Object.values(db().visits).filter((v) => v.tripId === t.id && db().places[v.placeId] && !db().places[v.placeId].deleted).sort((a, b) => (a.visitDate || '').localeCompare(b.visitDate || '') || (a.visitTime || '99').localeCompare(b.visitTime || '99') || (a.createdAt || '').localeCompare(b.createdAt || ''));
    const mode = p.mode || 'date';
    const rowFor = (v) => (v.visitTime ? '<div class="muted" style="font-size:12px;margin:6px 2px 2px">' + esc(v.visitTime) + '</div>' : '') + UI.placeRow({ place: db().places[v.placeId], sum: UI.summary(db().places[v.placeId]), state: 'match', checks: [] });
    let body = '';
    const info = UI.tripInfo(t);
    const dests = info.dests;
    const L = UI.layout();
    const ds = UI.ds;
    const md = (d) => (d && d.length === 10 ? d.slice(5).replace('-', '/') : d || '日期未定');
    const wd = (d) => (d && d.length === 10 ? '週' + TM.WD[TM.dateToWeekday(d)] : '');
    // 依日期分組
    const byDay = {}; for (const v of vs) (byDay[v.visitDate || ''] = byDay[v.visitDate || ''] || []).push(v);
    const areaOf = (pl) => { const n = UI.node(pl.tourismId && S.cfg.nodes[pl.tourismId] && S.cfg.nodes[pl.tourismId].parent ? (pl.cityId || pl.regionId) : (pl.cityId || pl.regionId)); return n ? n.label || n.name : ''; };
    // 旅程紀錄：每天去了哪裡（同一天跨城市用 →）；日期區間內沒有紀錄的日子也列出
    const days = [];
    if (t.startDate && t.endDate && t.endDate >= t.startDate && TM.addDays) { for (let d = t.startDate, k = 0; d <= t.endDate && k < 60; d = TM.addDays(d, 1), k++) days.push(d); }
    for (const d of Object.keys(byDay)) if (d && !days.includes(d)) days.push(d);
    days.sort();
    let prevArea = '';
    const buyByDay = {}; for (const g of (TM.purchasesOfTrip ? TM.purchasesOfTrip(db(), t) : [])) buyByDay[g.date] = g.records.length;
    const itin = days.map((d, i) => {
      const list = byDay[d] || [];
      const areas = [...new Set(list.map((v) => areaOf(db().places[v.placeId])).filter(Boolean))];
      const line = areas.length ? (prevArea && areas[0] !== prevArea ? [prevArea].concat(areas) : areas).join(' → ') : '';
      if (areas.length) prevArea = areas[areas.length - 1];
      const nb = (buyByDay[d] || 0);
      return '<li class="it-d' + (list.length ? '' : ' none') + '"><span class="it-n">DAY ' + String(i + 1).padStart(2, '0') + '</span><span class="it-dt"><b>' + esc(md(d)) + '</b><small>' + esc(wd(d)) + '</small></span><span class="it-tx">' + (line ? esc(line) : '<i>還沒有紀錄</i>') + (list.length || nb ? '<small>' + [list.length ? list.length + ' 個足跡' : '', nb ? '買了 ' + nb + ' 樣' : ''].filter(Boolean).join('・') + '</small>' : '') + '</span>' + (t.startDate && d >= t.startDate && d <= (t.endDate || t.startDate) ? '<button class="it-buy" data-a="tripBuy" data-x="' + t.id + '" data-y="' + d + '" aria-label="新增 ' + esc(md(d)) + ' 的購買">＋購買</button>' : '') + '</li>';
    }).join('');
    // Theme Template 用的資料（同一份資料，主題只決定呈現）
    const rtx = UI.rtxNow && UI.rtxNow();
    let prevA2 = '';
    const dayData = days.map((d, i) => { const list = byDay[d] || []; const areas = [...new Set(list.map((v) => areaOf(db().places[v.placeId])).filter(Boolean))];
      const line = areas.length ? (prevA2 && areas[0] !== prevA2 ? [prevA2].concat(areas) : areas).join(' → ') : ''; if (areas.length) prevA2 = areas[areas.length - 1];
      return { n: i + 1, date: d, md: md(d), wd: wd(d), line, areas, count: list.length, buy: buyByDay[d] || 0,
        buyBtn: t.startDate && d >= t.startDate && d <= (t.endDate || t.startDate) ? '<button class="it-buy" data-a="tripBuy" data-x="' + t.id + '" data-y="' + d + '" aria-label="新增 ' + esc(md(d)) + ' 的購買">＋購買</button>' : '',
        visits: list.map((v) => { const pl = db().places[v.placeId]; const cat = UI.cat(pl.category); return { id: pl.id, name: pl.name, time: v.visitTime || '', cat: cat ? cat.label : '', icon: UI.catIcon(pl.category), area: UI.areaText ? UI.areaText(pl) : '', note: v.personalNote || '', photo: (v.photos || [])[0] || (pl.photos || [])[0] || null }; }) }; });
    const destData = dests.map((id) => { const n = S.cfg.nodes[id] || {}; return { id, name: TM.destName(S.cfg, id), sub: (UI.destPath(id).split(' › ')[1] || ''), lat: n.lat, lng: n.lng }; });
    const tplRoute = rtx && UI.rtTpl && !p.edit && dests.length ? UI.rtTpl.route(rtx, { trip: t, info, dests: destData }) : null;
    const tplDays = rtx && UI.rtTpl && days.length ? UI.rtTpl.days(rtx, { trip: t, info, days: dayData }) : null;
    const tplLog = rtx && UI.rtTpl && vs.length ? UI.rtTpl.log(rtx, { trip: t, info, days: dayData.filter((d) => d.count) }) : null;
    if (!vs.length) body = ds.empty('還沒留下第一個足跡', '這趟旅行的第一個地方，<br>就從現在開始。', '<button class="ds-cta" data-a="tripAddVisit" data-x="' + t.id + '">＋ 新增造訪</button>');
    else if (mode === 'date') {
      // 足跡：日期、分類、地點、照片、小筆記組成的手帳紀錄
      body = Object.keys(byDay).sort().map((d) => {
        const list = byDay[d];
        return '<section class="fp-day"><div class="fp-dh"><b>' + esc(md(d)) + '</b><small>' + esc(wd(d)) + '</small></div><ol class="fp-list">' + list.map((v) => {
          const pl = db().places[v.placeId]; const ph = (v.photos || [])[0] || (pl.photos || [])[0];
          const cat = UI.cat(pl.category);
          return '<li><button data-a="openPlace" data-x="' + pl.id + '"><span class="fp-ic">' + UI.catIcon(pl.category) + '</span><span class="fp-tx"><b>' + esc(pl.name) + '</b><small>' + esc([v.visitTime, cat ? cat.label + (pl.subcategory ? '・' + pl.subcategory : '') : '', UI.areaText ? UI.areaText(pl) : ''].filter(Boolean).join('　')) + '</small>' + (v.personalNote ? '<em>' + esc(v.personalNote) + '</em>' : '') + '</span>' + (ph && UI.style().photo !== 'low' ? '<span class="fp-ph"><img loading="lazy" decoding="async" src="' + esc(root.TMStore.thumbUrl(ph)) + '" alt=""></span>' : '') + '</button></li>';
        }).join('') + '</ol></section>';
      }).join('');
    } else if (mode === 'area') {
      const g = {}; for (const v of vs) { const pl = db().places[v.placeId]; const k = TM.placeGroupKey(S.cfg, pl, pl.countryId).name; (g[k] = g[k] || []).push(v); }
      body = Object.keys(g).map((k) => '<div class="area">' + esc(k) + '</div><div class="list">' + g[k].map(rowFor).join('') + '</div>').join('');
    } else if (mode === 'cat') {
      const g = {}; for (const v of vs) { const c = db().places[v.placeId].category || '_'; (g[c] = g[c] || []).push(v); }
      body = Object.keys(g).map((c) => '<div class="area">' + (UI.cat(c) ? esc(UI.cat(c).label) : '分類未知') + '</div><div class="list">' + g[c].map(rowFor).join('') + '</div>').join('');
    } else {
      body = '<div id="routeMap" class="routemap"></div><p class="ds-note">依造訪時間順序連線；虛線圖釘是依地區的概略位置。</p>';
    }
    const edit = !!p.edit;
    const ctry = info.ccs.map((c) => { const k = UI.country(c); return k ? k.name : ''; }).filter(Boolean);
    const metaLine = [ctry.join('・'), dests.length ? dests.length + ' 個目的地' : '', info.places ? info.places + ' 個足跡' : ''].filter(Boolean).join(' · ');
    // 開頭：Trip No.・年份・標題・日期・國家（旅行標題，不是資料表）
    const opening = (UI.rtTripHead && UI.rtTripHead(info, t, dests, metaLine)) || (L === 'ticket' ? ds.ticket(t, { photos: false, kicker: info.future ? '下一趟' : '' }) :
      '<header class="jo2"><div class="jo2-no"><span>TRIP No.' + esc(info.no) + '</span>' + (info.future ? '<em>準備中</em>' : '') + '</div><small class="jo2-yr">' + esc(info.year || '日期未定') + '</small><h1>' + esc(info.title) + '</h1>' +
      (info.title !== t.name ? '<p class="jo2-name">' + esc(t.name) + '</p>' : '') +
      '<p class="jo2-date">' + esc(info.range || '日期未定') + '</p><p class="jo2-meta">' + esc(metaLine) + '</p></header>');
    const top = '<div class="tbar"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><span></span>' + (edit ? '<button class="ds-pill on" data-a="tripEditToggle">完成</button>' : '<button class="ds-pill" data-a="tripEditToggle">' + UI.icon('edit') + ' 編輯</button>') + '</div>';
    // ROUTE：細線＋節點（護照版型：每個目的地一枚章）
    const routeLine = !dests.length ? '<p class="ds-note">還沒有目的地。<button class="inline" data-a="tripViewDestAdd">＋ 新增目的地</button></p>' :
      L === 'ticket' ? '<div class="stamps">' + dests.map((id, k) => '<button class="stamp" data-a="openNode" data-x="' + id + '" style="--r:' + ((k % 3) - 1) * 7 + 'deg"><b>' + esc(TM.destName(S.cfg, id)) + '</b><small>' + esc((info.ym || '').replace('.', '/')) + '</small></button>').join('') + '</div>' :
      '<div class="rl"><div class="rl-k">ROUTE</div><ol class="rl-line">' + dests.map((id, k) => '<li><button data-a="openNode" data-x="' + id + '"><i class="rl-dot' + (k === 0 ? ' first' : k === dests.length - 1 ? ' last' : '') + '"></i><b>' + esc(TM.destName(S.cfg, id)) + '</b><small>' + esc((UI.destPath(id).split(' › ')[1] || '')) + '</small></button></li>').join('') + '</ol></div>';
    const routeSec = edit
      ? ds.kicker('TRIP ROUTE・編輯') + UI.destListHtml(dests, 'tripView', { add: 'tripViewDestAdd' }) + '<button class="jr-more" style="margin-top:8px" data-a="tripViewDestAdd">＋ 新增目的地</button>' +
        (!t.destinations || !t.destinations.length ? (dests.length ? '<p class="ds-note">目的地是依造訪紀錄推算的；調整順序或新增後會直接儲存。</p>' : '') : '') +
        '<div class="ds-edit-row"><button class="btn sm" data-a="editTrip" data-x="' + t.id + '">名稱、日期、同行者</button><button class="btn sm danger" data-a="tripDelete" data-x="' + t.id + '">刪除旅行</button></div>'
      : routeLine;
    const note = info.quote ? '<section class="jnote"><div class="jnote-k">旅行筆記</div><p>' + esc(info.quote) + '</p></section>' : '<button class="jnote empty" data-a="editTrip" data-x="' + t.id + '"><div class="jnote-k">旅行筆記</div><p>寫一句這趟旅行最想留下的話……</p></button>';
    const mem = UI.memoriesBox(t.regionId || t.countryId || null, { title: '上次旅行留下的提醒' });
    return { live: true,
      html: '<div class="trip"' + (rtx ? ' data-tpl="' + rtx + '"' : '') + '>' + top + opening + (tplRoute || routeSec) + UI.tripLifecycleHtml(t) + note +
        (days.length ? ds.section('旅程紀錄', { en: 'ITINERARY' }) + (tplDays || '<ol class="itin">' + itin + '</ol>') : '') +
        ds.section('足跡', { en: 'FOOTPRINTS', count: vs.length || null }) + (mode === 'date' ? (tplLog || '<div class="fp">' + body + '</div>') : '<p class="ds-note">目前用「' + { area: '地區', cat: '分類', map: '路線' }[mode] + '」檢視，在下方。</p>') +
        (function () {
          // 這趟旅程想去／已安排（還沒有造訪的地點）＋ 我想去、而且就在這趟目的地範圍的地方
          const visited = new Set(vs.map((v) => v.placeId));
          const plan = (t.placeIds || []).map((id) => db().places[id]).filter((x) => x && !x.deleted && !visited.has(x.id));
          const under = (pl) => { const d = TM.placeDeepestNode(pl); if (!d) return false; const anc = new Set(TM.ancestors(S.cfg, d).map((n) => n.id)); return dests.some((x) => anc.has(x)); };
          const sugg = UI.places().filter((x) => x.wishlist && !(t.placeIds || []).includes(x.id) && !visited.has(x.id) && TM.wantStatus(S.cfg, db(), x, UI.today()) === 'want' && under(x)).slice(0, 8);
          return (plan.length ? ds.section('這趟想去', { en: 'PLANNED', count: plan.length }) + '<div class="ixl">' + plan.map((x) => UI.ixRow(x, null, '<span class="why"><button class="inline" data-a="newVisit" data-x="' + x.id + '" data-y="trip">＋ 記錄造訪</button></span>')).join('') + '</div>' : '') +
            (sugg.length ? ds.section('想去的地方就在這趟範圍', { en: 'WISHLIST', count: sugg.length }) + '<div class="ixl">' + sugg.map((x) => UI.ixRow(x, null, '<span class="why"><button class="inline" data-a="tripAddPlace" data-x="' + x.id + '" data-y="' + t.id + '">＋ 加入這趟旅程</button></span>')).join('') + '</div>' : '');
        })() +
        (UI.tripBoughtHtml ? UI.tripBoughtHtml(t) : '') +
        ds.section('同行者', { en: 'WITH', count: R().tripPeople(t).count || null }) + ds.tripPeople(t) + ds.entityAvatar('trip', t) +
        ds.section('這趟旅行想留下什麼？', { en: 'KEEP' }) + '<ul class="keep">' + [['camera', '照片', 'tripMemories'], ['food', '味道', 'tripMemories'], ['shop', '買到的東西', 'tripBought'], ['pin', '印象最深的地方', 'tripMemories'], ['note', '備註', 'editTrip']].map(([ic, l, a]) => '<li><button data-a="' + a + '" data-x="' + t.id + '">' + UI.icon(ic) + '<b>' + l + '</b><span>›</span></button></li>').join('') + '</ul>' + (mem || '') +
        '<div class="jr-sp"></div>' + ds.kicker('換個方式看') + ds.tabs([['date', '日期'], ['area', '地區'], ['cat', '分類'], ['map', '路線']], mode, 'tripMode') + (mode === 'date' ? '' : body) + '</div>',
      after: () => { if (mode === 'map' && vs.length) drawRoute(vs); } };
  };
  A.tripBought = () => { const e = document.getElementById('bought'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  A.tripAddPlace = async (pid, el) => { const t = db().trips[el.dataset.y]; await UI.async(() => R().save('trip', Object.assign({}, t, { placeIds: [...new Set((t.placeIds || []).concat(pid))] })), '✓ 已加入，狀態改為「已安排」'); rerender(); };
  A.tripEditToggle = () => { const p = P(); p.edit = !p.edit; UI.render(); };
  A.tripMode = (x) => { P().mode = x; UI.render(); };
  function drawRoute(vs) {
    const el = $('#routeMap'); if (!el) return;
    const pk = TMM.createPicker(el, null, S.cfg, () => {});
    pk.map.off('click');
    const pos = (pl) => { if (TM.hasCoords(pl)) return [pl.latitude, pl.longitude, false]; for (const k of ['tourismId', 'adminId', 'cityId', 'regionId']) { const n = pl[k] && S.cfg.nodes[pl[k]]; if (n && typeof n.lat === 'number') return [n.lat, n.lng, true]; } return null; };
    const pts = [];
    vs.forEach((v, i) => {
      const pl = db().places[v.placeId]; const ps = pos(pl); if (!ps) return;
      pts.push([ps[0], ps[1]]);
      const cat = UI.cat(pl.category);
      L.marker([ps[0], ps[1]], { icon: L.divIcon({ className: 'badge-ico', html: '<div class="pin' + (ps[2] ? ' approx' : '') + '"><div class="h"><span>' + UI.catIcon(cat) + '</span></div></div><div class="badge" style="top:-52px"><b>' + (i + 1) + '</b>' + esc(pl.name) + '</div>', iconSize: [0, 0] }) }).addTo(pk.map).on('click', () => UI.go('place', { id: pl.id }));
    });
    if (pts.length > 1) { L.polyline(pts, { color: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(), weight: 3, opacity: 0.7, dashArray: '6 6' }).addTo(pk.map); pk.map.fitBounds(L.latLngBounds(pts).pad(0.25)); }
    else if (pts.length) pk.map.setView(pts[0], 14);
  }

  /* ═════════════ 收藏 ═════════════ */
  UI.views.favs = (p) => {
    const ALIAS = { products: 'buy', foods: 'eat', wow: 'idea', remind: 'next', again: 'wish' };
    const tab = ALIAS[S.favsTab] || S.favsTab || 'wish';
    const all = UI.places();
    const items = Object.values(db().items);
    const sum = (x) => UI.summary(x);
    const pl = {
      wish: all.filter((x) => (x.wishlist && !sum(x).visits.length) || TM.wantsAgain(x, sum(x))),
      fav: all.filter((x) => x.favorite),
      eat: all.filter((x) => x.category === 'food' && (x.wishlist || x.favorite)),
      stay: all.filter((x) => x.category === 'stay' && (x.wishlist || x.favorite)),
      exp: all.filter((x) => ['exp', 'sight'].includes(x.category) && (x.wishlist || x.favorite)),
      visited: all.filter((x) => sum(x).visits.length),
    };
    const it = {
      eat: items.filter((i) => ['food', 'drink', 'dessert'].includes(i.kind)),
      buy: items.filter((i) => i.kind === 'product'),
      idea: items.filter((i) => i.kind === 'feature' || i.wow),
      next: items.filter((i) => i.wantAgain || i.remind || ['reminder', 'missed'].includes(i.kind) || i.status === 'notBought'),
    };
    const tabs = [['wish', '想去'], ['fav', '收藏'], ['eat', '想吃'], ['buy', '想買'], ['stay', '想住'], ['exp', '想體驗'], ['idea', '旅行靈感'], ['next', '下次'], ['visited', '去過']];
    const ff = S.favsFilter = S.favsFilter || {};
    let places = (pl[tab] || []).slice();
    const countries = [...new Set(places.map((x) => x.countryId).filter(Boolean))];
    if (ff.country) places = places.filter((x) => x.countryId === ff.country);
    places.sort((a, b) => (b.favoritedAt || b.updatedAt || '').localeCompare(a.favoritedAt || a.updatedAt || ''));
    const its = (it[tab] || []).slice().sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const L = UI.style().photo === 'low' ? 'minimal' : '';
    // 有照片的先用照片呈現，其餘是輕量列表
    const withPh = places.filter((x) => UI.photoOfPlace(x));
    const lite = (x) => '<button class="lite" data-a="openPlace" data-x="' + x.id + '"><span class="dot c-' + (x.category || 'other') + '">' + UI.catIcon(x.category) + '</span><span class="tx"><b>' + esc(x.name) + '</b><small>' + esc(UI.placeArea(x)) + (TM.wantsAgain(x, sum(x)) && tab === 'wish' ? '・想再去' : '') + '</small></span>' + (x.favorite && tab !== 'fav' ? '<span class="fv">' + UI.icon('heart') + '</span>' : '') + '</button>';
    const intro = { wish: '還沒去過、或很想再去一次的地方。', fav: '想特別保留的地方，和評價無關。', eat: '想吃的店與食物。', buy: '想買、買過想再買的東西。', stay: '想住、住過喜歡的住宿。', exp: '想體驗的景點與活動。', idea: '旅途中的特別發現。', next: '想再買、想再吃、下次記得。', visited: '留下過足跡的地方。' }[tab];
    const empty = { wish: ['這裡還空著', '下次旅行，也許就是從這裡開始。', '<button class="ds-cta" data-a="addFlow" data-x="wish">＋ 想去的地方</button>'], buy: ['還沒有想買的東西', '旅途中買到的、看到想買的，都可以先留著。', '<button class="ds-cta" data-a="addItemFlow" data-x="product">＋ 新增商品</button>'], eat: ['還沒有想吃的', '吃過難忘的、想吃的，都留在這裡。', '<button class="ds-cta" data-a="addItemFlow" data-x="food">＋ 新增食物</button>'], idea: ['還沒有旅行靈感', '旅途中讓你停下腳步的小發現。', '<button class="ds-cta" data-a="addItemFlow" data-x="feature">＋ 新增發現</button>'], next: ['還沒有「下次」', '在地點裡標記「想再買／想再吃／下次記得」。', ''] }[tab] || ['這裡還空著', '看到喜歡的地方，按收藏就會出現在這裡。', ''];
    // 分類索引：吃喝／景點／購物／住宿／親子／體驗／交通／服務（數量來自目前分頁）
    const CATS = [['food', '吃喝'], ['sight', '景點'], ['shop', '購物'], ['stay', '住宿'], ['family', '親子'], ['exp', '體驗'], ['move', '交通'], ['other', '服務']];
    const isFam = (x) => (UI.summary(x).tagState || {}).family === 1 || (x.tags || []).includes('family');
    const inCat = (x, c) => (c === 'family' ? isFam(x) : x.category === c);
    const base = places;
    if (ff.cat) places = places.filter((x) => inCat(x, ff.cat));
    const catIdx = '<div class="cidx">' + CATS.map(([c, l]) => { const n = base.filter((x) => inCat(x, c)).length; return '<button class="' + (ff.cat === c ? 'on' : '') + (n ? '' : ' zero') + '" data-a="favsF" data-x="cat:' + c + '"><span class="ic">' + (c === 'family' ? UI.icon('family') : UI.catIcon(c)) + '</span><b>' + l + '</b><small>' + n + '</small></button>'; }).join('') + '</div>';
    const idx = (x, k) => '<button class="ix" data-a="openFav" data-x="' + x.id + '"><span class="ix-n">' + String(k + 1).padStart(2, '0') + '</span><span class="ix-tx"><b>' + esc(x.name) + '</b><small>' + esc([UI.placeArea(x), (UI.cat(x.category) || {}).label + (x.subcategory ? '・' + x.subcategory : '')].filter(Boolean).join('　')) + '</small></span>' +
      (UI.style().photo !== 'low' && UI.photoOfPlace(x) ? '<span class="ix-ph"><img loading="lazy" decoding="async" src="' + esc(TMS.thumbUrl(UI.photoOfPlace(x))) + '" alt=""></span>' : '') +
      '<span class="ix-f">' + (x.favorite ? '<i class="fv">' + UI.icon('heart') + '</i>' : '') + (UI.summary(x).visits.length ? '<i class="vs">去過</i>' : x.wishlist ? '<i class="ws">想去</i>' : '') + '</span></button>';
    const hasAny = places.length || its.length;
    return { live: true,
      html: UI.ds.pageHeader({ eyebrow: 'MY COLLECTION', title: '我的收藏', sub: intro, back: S.stack.length > 1 }) +
        '<div class="ds-tabs scroll">' + tabs.map(([k, l]) => '<button class="' + (tab === k ? 'on' : '') + '" data-a="favsSet" data-x="' + k + '">' + l + '</button>').join('') + '</div>' +
        '<div class="ds-page">' + (base.length ? catIdx : '') +
        (countries.length > 1 ? '<div class="chips scroll" style="margin-top:10px">' + countries.map((c) => chip(ff.country === c, 'favsF', 'country:' + c, (UI.country(c) || {}).flag + ' ' + esc((UI.country(c) || {}).name))).join('') + '</div>' : '') +
        (withPh.length > 1 && L !== 'minimal' && !ff.cat ? UI.ds.photos(withPh.slice(0, 3).map((x) => UI.photoOfPlace(x)), { max: Math.min(3, withPh.length), cls: 'pair' }) : '') +
        (places.length ? UI.ds.section(ff.cat ? (CATS.find((c) => c[0] === ff.cat) || [])[1] : '最近收藏', { en: 'INDEX', count: places.length }) + '<div class="ixl">' + places.map(idx).join('') + '</div>' : base.length ? '<p class="ds-note">這個分類還沒有收藏。</p>' : '') +
        (its.length ? UI.ds.section('東西', { count: its.length }) + '<div class="list">' + its.map((i) => UI.itemRow(i)).join('') + '</div>' : '') +
        (!hasAny ? UI.ds.empty(empty[0], empty[1], empty[2]) : '') + '</div>' };
  };
  A.favsSet = (x) => { S.favsTab = x; S.favsFilter = {}; UI.render(); };
  A.favsF = (x) => { const [k, v] = x.split(':'); const ff = S.favsFilter; ff[k] = ff[k] === v ? null : v; UI.render(); };

  /* ═════════════ 比較 ═════════════ */
  A.compareWith = (id) => { UI.closeSheet(); const pl = db().places[id]; UI.go('compare', { ids: [id], pool: 'cat', cat: pl.category, cityId: pl.cityId || pl.regionId }); };
  A.compareFromSearch = () => UI.go('compare', { ids: [], pool: 'search' });
  UI.views.compare = (p) => {
    const ids = p.ids;
    let pool = p.pool === 'search' ? UI.search(S.filter).visible.map((r) => r.place) : UI.places().filter((x) => x.category === p.cat && (!p.cityId || TM.evalGeoNode(S.cfg, x, p.cityId) !== 'nomatch'));
    pool = pool.filter((x) => !ids.includes(x.id)).slice(0, 40);
    const sel = ids.map((id) => db().places[id]).filter(Boolean);
    const sums = sel.map((x) => UI.summary(x));
    const base = sel.find((x) => TM.hasCoords(x));
    const tagRows = [...new Set(['cp', 'family', 'baby', 'variety', 'cheap', ...sums.flatMap((s) => Object.keys(s.tagState))])].slice(0, 14);
    const cell = (v) => '<td style="padding:8px 4px;border-bottom:1px solid var(--line);text-align:center;font-size:13px">' + v + '</td>';
    const row = (label, vals) => '<tr><th style="text-align:left;font-weight:500;color:var(--ink2);font-size:12.5px;padding:8px 4px;border-bottom:1px solid var(--line);width:84px">' + label + '</th>' + vals.map(cell).join('') + '</tr>';
    const triCell = (st) => (st === 1 ? '<span style="color:var(--ok)">✓</span>' : st === -1 ? '<span style="color:var(--no)">✕</span>' : '<span class="muted">—</span>');
    const table = sel.length >= 2 ? '<div style="overflow-x:auto;margin-top:12px"><table style="width:100%;border-collapse:collapse;table-layout:fixed"><tr><th></th>' + sel.map((x) => '<th style="font-size:13px;padding:6px 4px;word-break:break-all"><button class="linkbtn" data-a="openPlace" data-x="' + x.id + '">' + esc(x.name) + '</button><br><button class="linkbtn" style="color:var(--ink3);font-size:11px" data-a="cmpDel" data-x="' + x.id + '">移除</button></th>').join('') + '</tr>' +
      row('評價', sums.map((s) => UI.grade(s.rating))) + row('收藏', sel.map((x) => (x.favorite ? '❤️' : '<span class="muted">—</span>'))) + row('去過', sums.map((s) => s.visits.length + ' 次')) +
      row('今天營業', sel.map((x) => (TM.hasOpeningHours(x) ? esc(TM.hoursText(TM.periodsFor(x, { date: UI.today() }))) : '<span class="muted">未知</span>'))) +
      row('距離', sel.map((x) => (base && TM.hasCoords(x) ? (x === base ? '基準' : TM.distanceKm(base, x).toFixed(1) + ' km') : '<span class="muted">未知</span>'))) +
      row('資料完整度', sel.map((x) => TM.completeness(S.cfg, x).pct + '%')) +
      tagRows.map((t) => row(esc(tagLabel(t)), sums.map((s) => triCell(s.tagState[t])))).join('') + '</table></div><p class="muted">✓ 有標記、✕ 明確沒有、— 沒有資料（未知）。只比較實際存在的資料，不產生分數。</p>' : '<p class="muted" style="margin-top:12px">選 2～4 個地點來比較。</p>';
    return { live: true, html: UI.header('比較地點') + '<div class="chips">' + sel.map((x) => '<span class="chip sm on">' + esc(x.name) + '</span>').join('') + '</div>' + table +
      (sel.length < 4 ? '<div class="sec"><h2>加入比較</h2></div>' + (pool.length ? '<div class="list">' + UI.rowsFor(pool).map((r) => UI.placeRow(r).replace('data-a="openPlace"', 'data-a="cmpAdd"')).join('') + '</div>' : UI.empty('沒有可以比較的地點')) : '') };
  };
  A.cmpAdd = (id) => { P().ids.push(id); UI.render(); };
  A.cmpDel = (id) => { P().ids = P().ids.filter((x) => x !== id); UI.render(); };

  /* ═════════════ 外部資料比對 ═════════════ */
  A.extCheck = (id) => { UI.closeSheet(); UI.openSheet('extCheck', { id, stage: 'source', providers: null, ext: null, result: null, decisions: {}, manual: { sourceType: 'official', url: '', address: '', phone: '', website: '', status: '' } }); checkProviders(); };
  A.extReview = (id) => { const pl = db().places[id]; const ext = pl.externalSuggestion; UI.openSheet('extCheck', { id, stage: 'diff', ext, result: TM.compareExternal(pl, ext), decisions: {} }); };
  async function checkProviders() {
    const sp = SP(); const pl = db().places[sp.id];
    sp.providers = TM.providers.map((p) => ({ p, state: 'checking' })); UI.renderSheet();
    for (const x of sp.providers) { try { const r = await x.p.available(pl); x.state = r.ok ? 'ok' : 'no'; x.reason = r.reason; } catch (e) { x.state = 'no'; x.reason = String(e.message || e); } if (S.sheet && S.sheet.name === 'extCheck') UI.renderSheet(); }
  }
  UI.sheets.extCheck = (sp) => {
    const pl = db().places[sp.id];
    if (sp.stage === 'source') {
      const anyOk = (sp.providers || []).some((x) => x.state === 'ok');
      const checking = (sp.providers || []).some((x) => x.state === 'checking');
      return { title: '🔎 檢查最新資料',
        body: '<p class="muted" style="margin-top:0">外部資料只會產生「建議」，每一欄都由你決定採用或保留。你的評價、感受、備註、照片、日期、收藏、再訪意願永遠不會被改動。</p>' +
          '<div class="lvl">自動來源（依可信度排序）</div><div class="list">' + (sp.providers || []).map((x) => '<div class="row"><span class="ic">' + (TM.SOURCE_TYPES.find((s) => s.id === x.p.sourceType) || {}).icon + '</span><span class="body"><span class="nm">' + esc(x.p.label) + '</span><span class="meta" style="white-space:normal">' + (x.state === 'checking' ? '確認中…' : x.state === 'ok' ? '可以使用' : esc(x.reason || '無法使用')) + '</span></span>' + (x.state === 'ok' ? '<button class="btn sm pri" style="align-self:center" data-a="extRun" data-x="' + x.p.id + '">查詢</button>' : '') + '</div>').join('') + '</div>' +
          (!checking && !anyOk ? '<div class="note" style="background:var(--surface-secondary)">目前無法取得外部資料。你的旅行資料庫其他功能都照常可以使用。</div>' : '') +
          '<div class="lvl" style="margin-top:16px">或：手動輸入你從官方網站查到的資料</div>' +
          '<div class="field"><label>來源</label><div class="chips">' + TM.SOURCE_TYPES.map((s) => chip(sp.manual.sourceType === s.id, 'extSrc', s.id, s.icon + ' ' + s.label)).join('') + '</div></div>' +
          '<div class="field"><label>來源網址</label><input class="inp" type="url" data-f="url" data-scope="manual" value="' + esc(sp.manual.url) + '" placeholder="https://"></div>' +
          '<div class="field"><label>地址</label><input class="inp" data-f="address" data-scope="manual" value="' + esc(sp.manual.address) + '"></div>' +
          '<div class="field"><label>電話</label><input class="inp" data-f="phone" data-scope="manual" value="' + esc(sp.manual.phone) + '"></div>' +
          '<div class="field"><label>網站</label><input class="inp" data-f="website" data-scope="manual" value="' + esc(sp.manual.website) + '"></div>' +
          '<div class="field"><label>店家狀態</label><div class="chips">' + ['active', 'temporarilyClosed', 'closed', 'relocated'].map((k) => chip(sp.manual.status === k, 'extStatus', k, UI.STATUS[k][0])).join('') + '</div></div>' +
          '<div class="field"><label>營業時間</label>' + UI.hoursEditorHtml({ openingHours: sp.manual.openingHours }, 'ext').replace(/id="hoursEd"/, '') + '</div>',
        foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="extManual">比對</button>' };
    }
    if (sp.stage === 'loading') return { title: '🔎 查詢中…', body: '<div class="loading">正在向 ' + esc(sp.loadingLabel) + ' 查詢…</div>' };
    if (sp.stage === 'none') return { title: '🔎 檢查最新資料', body: '<div class="note">' + esc(sp.noneMsg || '目前無法取得外部資料。') + '</div>', foot: '<button class="btn block" data-a="extBack">返回</button>' };
    const res = sp.result;
    const sIcon = { same: ['🟢', '一致', 'match'], maybe: ['🟡', '可能不同', 'warn'], unknown: ['⚪', '無法確認', 'unknown'], diff: ['🔴', '明確不同', 'nomatch'] };
    const fmt = (k, v) => (v == null || v === '' ? '<span class="unknown-txt">（沒有）</span>' : k === 'openingHours' ? WEEK.map((d) => '週' + TM.WD[d] + ' ' + esc(TM.hoursText(TM.periodsFor({ openingHours: v }, { weekday: d })))).join('<br>') : k === 'status' ? esc((UI.STATUS[v] || [v])[0]) : esc(v));
    const changed = res.fields.filter((f) => f.state === 'maybe' || f.state === 'diff');
    return { title: '🔎 資料比對',
      body: '<p class="muted" style="margin-top:0">來源：' + (TM.SOURCE_TYPES.find((s) => s.id === (sp.ext.source || {}).type) || {}).icon + ' ' + esc((sp.ext.source || {}).label || '') + (sp.ext.source && sp.ext.source.url ? ' · <a href="' + esc(sp.ext.source.url) + '" target="_blank" rel="noopener">開啟</a>' : '') + '</p>' +
        (!changed.length ? '<div class="note" style="background:var(--success-soft);color:var(--success)">✓ 目前資料沒有發現明顯差異</div>' : '') +
        res.fields.map((f) => { const [ic, lab, cls] = sIcon[f.state]; const dec = sp.decisions[f.key];
          return '<div class="card" style="margin-top:8px"><div style="display:flex;justify-content:space-between;align-items:center"><b>' + f.label + '</b><span class="pill ' + cls + '">' + ic + ' ' + lab + '</span></div>' +
            '<div class="kv"><span class="k">我的資料</span><span class="v">' + fmt(f.key, f.key === 'coords' ? f.mine : pl[f.key]) + '</span></div><div class="kv"><span class="k">外部資料</span><span class="v">' + fmt(f.key, f.key === 'coords' ? f.theirs : sp.ext[f.key]) + '</span></div>' +
            (f.state === 'maybe' || f.state === 'diff' ? '<div class="chips">' + chip(dec === 'adopt', 'extDec', f.key + ':adopt', '採用外部資料') + chip(dec === 'keep', 'extDec', f.key + ':keep', '保留我的資料') + '<button class="chip sm" data-a="extManualEdit" data-x="' + sp.id + '">手動修改</button></div>' : '') + '</div>'; }).join(''),
      foot: '<button class="btn" data-a="extLater">之後再決定</button><button class="btn pri" style="flex:2" data-a="extApply">完成</button>' };
  };
  const _set2 = UI.setDraftField;
  UI.setDraftField = (el) => { if (el.dataset.scope === 'manual') { SP().manual[el.dataset.f] = el.value; return; } return _set2(el); };
  A.extSrc = (x) => { SP().manual.sourceType = x; UI.renderSheet(); };
  A.extStatus = (x) => { const m = SP().manual; m.status = m.status === x ? '' : x; UI.renderSheet(); };
  A.extBack = () => { SP().stage = 'source'; UI.renderSheet(); };
  A.extRun = async (pid) => {
    const sp = SP(); const prov = TM.providers.find((x) => x.id === pid); const pl = db().places[sp.id];
    sp.stage = 'loading'; sp.loadingLabel = prov.label; UI.renderSheet();
    try {
      const ext = await prov.fetch(pl, S.cfg);
      if (!ext) { sp.stage = 'none'; sp.noneMsg = '在 ' + prov.label + ' 找不到可以確定是同一家店的資料。'; }
      else { sp.ext = ext; sp.result = TM.compareExternal(pl, ext); sp.stage = 'diff'; await R().updatePlace(sp.id, { externalSuggestion: ext, externalSnapshots: (pl.externalSnapshots || []).concat(TM.externalSnapshot(ext, sp.result)).slice(-20) }); }
    } catch (e) { sp.stage = 'none'; sp.noneMsg = '目前無法取得外部資料（' + (e.message || e) + '）。'; }
    UI.renderSheet();
  };
  A.extManual = () => {
    const sp = SP(); const m = sp.manual; const st = TM.SOURCE_TYPES.find((s) => s.id === m.sourceType);
    const ext = { source: { type: m.sourceType, label: st.label + '（手動輸入）', url: m.url, fetchedAt: new Date().toISOString() } };
    for (const k of ['address', 'phone', 'website', 'status']) if (m[k]) ext[k] = m[k];
    if (m.openingHours && TM.hasOpeningHours({ openingHours: m.openingHours })) ext.openingHours = m.openingHours;
    if (Object.keys(ext).length === 1) return UI.toast('請至少填一個欄位');
    sp.ext = ext; sp.result = TM.compareExternal(db().places[sp.id], ext); sp.stage = 'diff'; UI.renderSheet();
  };
  A.extDec = (x) => { const [k, d] = x.split(':'); const sp = SP(); sp.decisions[k] = sp.decisions[k] === d ? null : d; UI.renderSheet(); };
  A.extManualEdit = (id) => { UI.closeSheet(); A.editPlace(id, { dataset: {} }); };
  A.extLater = async () => { const sp = SP(); if (sp.ext) await UI.async(() => R().updatePlace(sp.id, { externalSuggestion: sp.ext }), '已保留這筆比對，之後可以在地點頁查看'); UI.closeSheet(); };
  A.extApply = async () => {
    const sp = SP(); const adopt = Object.entries(sp.decisions).filter(([, v]) => v === 'adopt').map(([k]) => k);
    const patch = TM.patchFromAdopted(sp.ext, adopt);
    patch.lastExternalCheck.decisions = sp.decisions; patch.externalSuggestion = null;
    const plx = db().places[sp.id]; const snap = TM.externalSnapshot(sp.ext, sp.result);
    const snaps = (plx.externalSnapshots || []).filter((x) => !(x.source && sp.ext.source && x.checkedAt && x.source.fetchedAt === sp.ext.source.fetchedAt));
    patch.externalSnapshots = snaps.concat(snap).slice(-20);
    if (adopt.includes('openingHours')) patch.openingHoursLastVerified = UI.today();
    if (adopt.includes('address') || adopt.includes('coords')) patch.addressLastVerified = UI.today();
    await UI.async(() => R().updatePlace(sp.id, patch), adopt.length ? '✓ 已採用 ' + adopt.length + ' 項外部資料' : '✓ 已保留我的資料');
    UI.closeSheet();
  };

  /* 資料檢查頁（這一筆／城市／國家／全部） */
  UI.views.check = (p) => {
    const scope = p.arg || 'all';
    const node = scope !== 'all' ? UI.node(scope) : null;
    const list = UI.places().filter((x) => !node || TM.evalGeoNode(S.cfg, x, scope) === 'match');
    const pending = list.filter((x) => x.externalSuggestion);
    const stale = list.filter((x) => TM.hoursStatus(x) === 'stale');
    const never = list.filter((x) => !x.lastExternalCheck && (x.address || TM.hasOpeningHours(x) || x.phone));
    const run = p.run;
    const sec = (title, arr, note) => arr.length ? '<div class="sec"><h2>' + title + '</h2><span class="muted">' + arr.length + '</span></div>' + (note ? '<p class="muted" style="margin:0 0 6px">' + note + '</p>' : '') + '<div class="list">' + UI.rowsFor(arr.slice(0, 60)).map((r) => UI.placeRow(r).replace('data-a="openPlace"', 'data-a="extCheck"')).join('') + '</div>' : '';
    return { live: true,
      html: UI.header('資料檢查') + '<p class="muted" style="margin-top:0">範圍：' + esc(node ? node.name : '全部') + ' · ' + list.length + ' 個地點。點一筆即可「檢查這一筆」。</p>' +
        '<div class="chips scroll">' + chip(scope === 'all', 'checkScope', 'all', '全部') + S.cfg.countries.filter((c) => UI.places().some((x) => x.countryId === c.id)).map((c) => chip(scope === c.id, 'checkScope', c.id, c.flag + ' ' + esc(c.name))).join('') +
        (node && node.level !== 'country' ? chip(true, 'checkScope', scope, esc(node.name)) : '') + '</div>' +
        '<button class="btn soft block" style="margin-top:12px" data-a="checkRun" data-x="' + scope + '">自動檢查這個範圍</button>' +
        (run ? '<div class="note">' + esc(run) + '</div>' : '') +
        sec('🟡 待確認的外部資料', pending, '已查到外部資料，等你決定採用或保留。') + sec('營業時間可能需要更新', stale, '超過一年沒有確認。') + sec('從未比對過', never, '') +
        (!pending.length && !stale.length && !never.length ? UI.empty('目前沒有需要檢查的地點。') : '') };
  };
  A.checkScope = (x) => { P().arg = x; P().run = null; UI.render(); };
  A.checkRun = async (scope) => {
    const p = P();
    const avail = [];
    for (const pr of TM.providers) { try { const r = await pr.available(); if (r.ok) avail.push(pr); } catch (e) {} }
    if (!avail.length) { p.run = '目前無法取得外部資料。沒有可用的自動來源（此網站在 Claude 的安全環境中不能直接連到外部網站，也不能在網頁中保存 API Key）。可以點單筆地點，用「手動輸入官方資料」比對。'; UI.render(); return; }
    const node = scope !== 'all' ? UI.node(scope) : null;
    const list = UI.places().filter((x) => !node || TM.evalGeoNode(S.cfg, x, scope) === 'match').slice(0, 50);
    UI.dialog('自動檢查 ' + list.length + ' 個地點？', '<p>會使用 ' + esc(avail[0].label) + '，每筆約 1 秒（遵守外部服務的使用量限制，一次最多 50 筆）。結果只會成為「待確認」，不會改你的資料。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '開始', a: 'checkRunGo', x: scope, cls: 'pri' }]);
    S._checkList = list; S._checkProv = avail[0];
  };
  A.checkRunGo = async () => {
    UI.closeSheet(); const p = P(); const list = S._checkList, prov = S._checkProv; let found = 0, i = 0;
    for (const pl of list) {
      i++; p.run = '檢查中 ' + i + '/' + list.length + '…'; UI.render();
      try { const ext = await prov.fetch(pl, S.cfg); if (ext) { const c = TM.compareExternal(pl, ext); if (c.overall === 'maybe' || c.overall === 'diff') { found++; await R().updatePlace(pl.id, { externalSuggestion: ext }); } } } catch (e) {}
      await new Promise((r) => setTimeout(r, 1100));
    }
    p.run = '完成：' + found + ' 筆可能有更新，請逐筆確認。'; UI.render();
  };

  /* ═════════════ 設定 ═════════════ */
  UI.views.me = () => {
    const item = (a, icon, t, d, x, y) => '<button class="row" data-a="' + a + '" data-x="' + (x || '') + '"' + (y ? ' data-y="' + y + '"' : '') + '><span class="ic">' + icon + '</span><span class="body"><span class="nm">' + t + '</span>' + (d ? '<span class="meta" style="white-space:normal">' + d + '</span>' : '') + '</span><span class="muted" style="align-self:center">›</span></button>';
    const trash = Object.values(db().places).filter((x) => x.deleted).length, arch = Object.values(db().places).filter((x) => x.archived && !x.deleted).length;
    const people = (S.cfg.companions || []).filter((c) => !c.hidden && !c.removed);
    const prof = (S.cfg && S.repo.db.config && S.repo.db.config.profile) || {};
    return { live: true,
      html: '<div class="me-head"><button class="me-av" data-a="avatarOpen" aria-label="更換頭像">' + UI.userAvatar(56) + '</button><div><h1>' + esc(prof.nickname || '我的') + '</h1><small>' + (S.mode === 'cloud' ? '已用 Claude 帳號登入・資料私人' : '未連線雲端・資料只在這台瀏覽器') + '</small></div><button class="ds-pill" data-a="profileEdit">編輯</button></div>' +
        (function () { const tv = TM.countryTravel(S.cfg, db(), UI.today()); const cs = Object.values(tv).filter((t) => t.trips > 0); const cities = new Set(cs.flatMap((t) => t.cityIds || []));
          const rec = [['COUNTRIES', '國家', cs.length], ['CITIES', '城市', cities.size], ['TRIPS', '旅行', Object.keys(db().trips).length], ['FOOTPRINTS', '足跡', Object.values(db().visits).filter((v) => db().places[v.placeId] && !db().places[v.placeId].deleted).length], ['SAVED', '收藏', UI.places().filter((x) => x.favorite).length]];
          return '<div class="me-rec">' + rec.map(([e, l, n]) => '<div><small>' + e + '</small><b>' + n + '</b><span>' + l + '</span></div>').join('') + '</div>'; })() +
        UI.ds.section('同行者', { more: ['go', 'people', '管理'] }) + '<button class="ds-people" data-a="go" data-x="people"><span class="av">' + people.slice(0, 7).map((c) => '<i>' + UI.personAvatar(c, 34) + '</i>').join('') + '</span><small>' + esc(people.map((c) => c.label).join('・') || '尚未加入') + '</small></button>' +
        '<div class="sec"><h2>我的旅行風格</h2></div><div class="list">' + item('go', UI.icon('palette'), '色彩 × 版型', UI.themeName(), 'theme') + '</div>' +
        '<div class="sec"><h2>旅行紀錄</h2></div><div class="list">' + item('go', UI.icon('money'), '旅行帳本', '每趟旅行的花費、分類、換算台幣', 'ledger') + item('go', UI.icon('item'), '日常購物', '不用建立旅行，平常在商圈／店家買的東西', 'daily') + item('go', UI.icon('people'), '這趟旅程的人', '同行者、一起去過的地方、喜好', 'people') + item('go', UI.icon('layers'), '地區管理', '國家 → 地區 → 行政區 → 商圈 → 景點，逐層管理', 'regions') + '</div>' +
        '<div class="sec"><h2>設定</h2></div><div class="list">' + item('go', UI.icon('cloud'), '資料同步', S.mode === 'cloud' ? '已同步到雲端私人資料庫，換裝置打開同一個網址就能看到。' : '未連線雲端：' + esc(S.loadNote || '')) + item('defCurSheet', UI.icon('money'), '預設幣別', esc(TM.defaultCurrency(S.cfg) + '｜' + TM.currencyName(TM.defaultCurrency(S.cfg))) + '・外幣價格會顯示「≈ 換算」') + item('fxSheet', UI.icon('money'), '匯率', (TM.ExchangeRateProvider.status === 'ok' ? '線上匯率・' + esc(((TM.ExchangeRateProvider.live || {}).fetchedAt || '').slice(0, 10).replace(/-/g, '/')) : '線上匯率暫時無法取得・可手動填寫') + '；原始價格永遠保留') + item('go', UI.icon('layers'), '外部資料來源', '真實資料比對的來源與狀態', 'providers') + '</div>' +
        '<div class="sec"><h2>資料管理</h2></div><div class="list">' + item('go', UI.icon('food'), '分類', '吃喝、景點、購物、住宿、體驗、交通與次分類', 'manage', 'categories') + item('go', UI.icon('item'), '標籤', '新增、改名、停用、合併', 'manage', 'tags') + item('go', UI.icon('globe'), '國家', '搜尋選擇國家，國旗與代碼自動帶入', 'manage', 'countries') + item('go', UI.icon('pin'), '地區', '城市、行政區、旅遊區／商圈', 'manage', 'geo') +
        item('go', UI.icon('search'), '資料檢查', '外部資料比對、需要確認的資料', 'check') + item('go', UI.icon('archive'), '已封存（' + arch + '）', '', 'bin', 'archived') + item('go', UI.icon('trash'), '回收區（' + trash + '）', '可以還原，或永久刪除', 'bin', 'trash') + '</div>' +
        '<div class="sec"><h2>備份與同步</h2></div><div class="list">' + item('backupCreate', UI.icon('download'), '建立備份', S.mode === 'cloud' ? '存一份到雲端，也可以下載檔案' : '下載備份檔') + item('backupList', UI.icon('repeat'), '還原備份', '從雲端備份或備份檔還原') +
        item('exportJSON', UI.icon('upload'), '匯出 JSON', '全部資料') + item('exportCSV', UI.icon('note'), '匯出 CSV', '地點與造訪，可用 Excel／Numbers 開啟') + item('exportPhotos', UI.icon('camera'), '照片打包下載', 'ZIP 檔') +
        '<label class="row" style="cursor:pointer"><span class="ic">' + UI.icon('download') + '</span><span class="body"><span class="nm">匯入 JSON／CSV</span><span class="meta">匯入前會先預覽：重複、缺少欄位、格式錯誤</span></span><input type="file" accept=".json,.csv,application/json,text/csv" hidden data-i="importFile"></label>' + item('demoSheet', UI.icon('spark'), '示範資料', '載入或清除少量示範地點') + '</div>' +
        '<div class="sec"><h2>關於</h2></div><div class="card"><p style="margin:0">我的旅行地圖・個人旅行資料庫</p><p class="muted" style="margin:6px 0 0">資料存在只屬於你帳號的私人區域；分享網址給別人，對方打開看到的是他自己的空白資料庫。國界資料 © Natural Earth；國家資料來自 ISO 3166-1 與 Unicode CLDR。</p></div>' + UI.storageLine() };
  };
  UI.views.settings = UI.views.me;
  A.profileEdit = () => UI.openSheet('profile', { draft: Object.assign({ nickname: '' }, (db().config || {}).profile || {}) });
  UI.sheets.profile = (sp) => ({ title: '我的資料', body: (UI.userAvatar ? '<button class="pf-av" data-a="avatarOpen">' + UI.userAvatar(72) + '<span><b>頭像</b><small>點一下更換 ›</small></span></button>' : '') + '<div class="field"><label>暱稱</label><input class="inp" data-f="nickname" value="' + esc(sp.draft.nickname || '') + '" placeholder="例：沐沐媽"></div><p class="muted">登入使用你的 Claude 帳號，不需要另外的密碼。</p>', foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="profileSave">儲存</button>' });
  A.profileSave = () => { const d = SP().draft; const prev = (db().config || {}).profile || {}; UI.async(() => R().saveConfigPatch({ profile: Object.assign({}, prev, { nickname: (d.nickname || '').trim() }) }), '✓ 已儲存').then(() => UI.closeSheet()); };

  /* 封存／回收區 */
  UI.views.bin = (p) => {
    const trash = p.arg === 'trash';
    const list = Object.values(db().places).filter((x) => (trash ? x.deleted : x.archived && !x.deleted));
    return { live: true, html: UI.header(trash ? '🗑️ 回收區' : '📦 已封存') + '<p class="muted" style="margin-top:0">' + (trash ? '刪除的地點會先放在這裡，連同造訪紀錄都可以還原。' : '封存的地點保留所有歷史，只是預設不出現在一般搜尋（篩選 → 包含已封存）。') + '</p>' +
      (list.length ? '<div class="list">' + UI.rowsFor(list).map((r) => '<div style="display:flex;align-items:center;border-bottom:1px solid var(--line)">' + UI.placeRow(r).replace('border-bottom:1px solid var(--line)', '') + '<div style="display:flex;flex-direction:column;gap:4px;padding:6px">' + (trash ? '<button class="btn sm" data-a="restoreTrash" data-x="' + r.place.id + '">還原</button><button class="btn sm danger" data-a="permDelete" data-x="' + r.place.id + '">永久刪除</button>' : '<button class="btn sm" data-a="restorePlace" data-x="' + r.place.id + '">復原</button>') + '</div></div>').join('') + '</div>' : UI.empty('這裡是空的。')) };
  };
  A.permDelete = (id) => { const n = UI.summary(db().places[id]).visits.length; UI.dialog('永久刪除？', '<p>「' + esc(db().places[id].name) + '」' + (n ? '和 <b>' + n + '</b> 筆造訪紀錄' : '') + '會永久刪除，<b>無法還原</b>。建議先建立備份。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '永久刪除', a: 'permDeleteDo', x: id, cls: 'danger' }]); };
  A.permDeleteDo = (id) => { UI.closeSheet(); UI.async(() => R().permanentlyDelete(id), '已永久刪除'); };

  /* 管理：分類、標籤、同行者、國家、地區 */
  UI.views.manage = (p) => {
    const kind = p.arg;
    if (kind === 'countries') return UI.views.countries(p);
    const ed = p.edit;
    let html = '';
    if (kind === 'categories') {
      html = UI.header('分類與子分類') + '<div class="list">' + S.cfg.categories.map((c) => '<button class="row" data-a="mEdit" data-x="' + c.id + '"><span class="ic">' + UI.catIcon(c) + '</span><span class="body"><span class="nm">' + esc(c.label) + (c.hidden ? ' <span class="pill unknown">已停用</span>' : '') + '</span><span class="meta">' + esc((c.subs || []).join('、') || '沒有子分類') + '</span></span></button>').join('') + '</div><button class="btn soft block" style="margin-top:12px" data-a="mNew">＋ 新增分類</button>';
      if (ed) html += editCard('<div class="field"><label>圖示（一個 emoji）</label><input class="inp" data-f="icon" value="' + esc(ed.icon || '') + '"></div><div class="field"><label>名稱</label><input class="inp" data-f="label" value="' + esc(ed.label || '') + '"></div><div class="field"><label>子分類（用「、」分隔）</label><input class="inp" data-f="subsText" value="' + esc(ed.subsText) + '"></div>' + (ed.id && !ed._new ? '<label class="switch"><span>停用（舊資料保留）</span><input type="checkbox" data-f="hidden" ' + (ed.hidden ? 'checked' : '') + '></label>' : ''));
    } else if (kind === 'tags') {
      const usage = TM.tagUsage(db());
      const q = (p.q || '').trim();
      const tags = S.cfg.tags.filter((t) => !t.mergedInto && (!q || t.label.includes(q)));
      const groups = [{ g: { id: '_custom', label: '我的標籤' }, tags: tags.filter((t) => t.custom) }, ...S.cfg.tagGroups.map((g) => ({ g, tags: tags.filter((t) => !t.custom && (t.groups || [])[0] === g.id) }))].filter((x) => x.tags.length);
      html = UI.header('我的標籤') + '<p class="muted" style="margin-top:0">標籤 ≠ 分類。系統標籤可以改名、停用；使用中的標籤刪除時會改為停用，歷史紀錄保留。</p>' +
        '<div class="searchbox" style="height:42px"><span>' + UI.icon('search') + '</span><input data-i="mTagQ" placeholder="搜尋標籤" value="' + esc(p.q || '') + '"></div><button class="btn soft block" style="margin-top:10px" data-a="mNew">＋ 新增我的標籤</button>' +
        (ed ? editCard('<div class="field"><label>圖示</label><input class="inp" data-f="icon" value="' + esc(ed.icon || '') + '"></div><div class="field"><label>名稱</label><input class="inp" data-f="label" value="' + esc(ed.label || '') + '"></div>' +
          '<div class="flabel">適用分類（不選＝全部）</div><div class="chips">' + S.cfg.categories.map((c) => chip((ed.cats || []).includes(c.id), 'mTagCat', c.id, UI.catIcon(c) + ' ' + esc(c.label))).join('') + '</div>' +
          (ed._new ? '' : '<label class="switch"><span>' + UI.icon('wish') + ' 固定在常用</span><input type="checkbox" data-f="pinned" ' + (ed.pinned ? 'checked' : '') + '></label><label class="switch"><span>停用</span><input type="checkbox" data-f="disabled" ' + (ed.disabled ? 'checked' : '') + '></label>' +
            '<div class="flabel" style="margin-top:10px">合併到另一個標籤</div><select class="inp" data-f="mergeTo"><option value="">（不合併）</option>' + S.cfg.tags.filter((t) => t.id !== ed.id && !t.disabled && !t.mergedInto).map((t) => '<option value="' + esc(t.id) + '">' + esc(t.label) + '</option>').join('') + '</select>' +
            '<p class="muted">使用次數：' + ((usage[ed.id] || {}).n || 0) + '</p><button class="btn sm danger" data-a="mTagDelete" data-x="' + esc(ed.id) + '">刪除</button>')) : '') +
        groups.map((x) => '<div class="sec"><h2>' + esc(x.g.label) + '</h2><span class="muted">' + x.tags.length + '</span></div><div class="chips">' + x.tags.map((t) => '<button class="chip sm' + (t.disabled ? ' neg' : '') + '" data-a="mEdit" data-x="' + esc(t.id) + '">' + (t.pinned ? '📌' : '') + (t.icon || '') + ' ' + esc(t.label) + (usage[t.id] ? ' <span class="n">' + usage[t.id].n + '</span>' : '') + '</button>').join('') + '</div>').join('');
    } else if (kind === 'companions') {
      const people = (S.cfg.companions || []).filter((c) => !c.removed);
      const tripsOf = (id) => Object.values(db().trips).filter((t) => (t.participants || []).includes(id)).length;
      html = UI.header('同行者') + '<p class="muted" style="margin-top:0">同行者人數不限。新增的人不會自動加入任何旅行，每趟旅行各自選擇。</p><div class="list">' + people.map((c) => '<button class="row" data-a="mEdit" data-x="' + c.id + '"><span class="avatar">' + (c.photo ? '<img loading="lazy" decoding="async" src="' + esc(TMS.photoUrl(c.photo)) + '" alt="">' : esc(c.label.slice(0, 1))) + '</span><span class="body"><span class="nm">' + esc(c.label) + (c.nickname ? ' <span class="muted" style="font-weight:400">（' + esc(c.nickname) + '）</span>' : '') + (c.hidden ? ' <span class="pill unknown">已停用</span>' : '') + '</span><span class="meta">' + esc([c.relation, c.role].filter(Boolean).join('・') || '—') + ' · ' + tripsOf(c.id) + ' 趟旅行</span></span></button>').join('') + '</div><button class="btn soft block" style="margin-top:12px" data-a="mNew">＋ 新增同行者</button>';
      if (ed) html += editCard('<div class="field"><label>名字</label><input class="inp" data-f="label" value="' + esc(ed.label || '') + '"></div><div class="timepair"><div style="flex:1"><label class="flabel">暱稱</label><input class="inp" data-f="nickname" value="' + esc(ed.nickname || '') + '"></div><div style="flex:1"><label class="flabel">關係</label><input class="inp" data-f="relation" value="' + esc(ed.relation || '') + '" placeholder="家人／朋友／同事"></div></div>' +
        '<div class="field"><label>角色（選填）</label><input class="inp" data-f="role" value="' + esc(ed.role || '') + '" placeholder="例：負責開車"></div><div class="field"><label>備註</label><input class="inp" data-f="notes" value="' + esc(ed.notes || '') + '"></div>' +
        '<div class="field"><label>照片</label>' + (S.assets ? '<label class="btn sm" style="cursor:pointer">' + UI.icon('camera') + ' 選擇照片<input type="file" accept="image/*" hidden data-i="personPhoto"></label>' : '<p class="muted" style="margin:0">照片需要連上雲端後才能上傳。</p>') + (ed.photo ? ' <span class="avatar"><img loading="lazy" decoding="async" src="' + esc(TMS.photoUrl(ed.photo)) + '" alt=""></span>' : '') + '</div>' +
        (ed._new ? '' : '<label class="switch"><span>停用（舊紀錄保留）</span><input type="checkbox" data-f="hidden" ' + (ed.hidden ? 'checked' : '') + '></label><button class="btn sm danger" data-a="personDelete" data-x="' + esc(ed.id) + '">刪除</button>'));
    } else if (kind === 'countries') {
      html = UI.header('國家') + '<div class="list">' + S.cfg.countries.map((c) => '<button class="row" data-a="mEdit" data-x="' + c.id + '"><span class="ic">' + c.flag + '</span><span class="body"><span class="nm">' + esc(c.name) + (c.hidden ? ' <span class="pill unknown">已隱藏</span>' : '') + '</span><span class="meta">' + ['region', 'city', 'admin', 'tourism'].map((lv) => (c.labels || {})[lv]).filter((x) => x && x !== '（不使用）').join(' → ') + '</span></span></button>').join('') + '</div><button class="btn soft block" style="margin-top:12px" data-a="mNew">＋ 新增國家</button>';
      if (ed) html += editCard('<div class="timepair"><div style="flex:0 0 80px"><label class="flabel">國旗</label><input class="inp" data-f="flag" value="' + esc(ed.flag || '') + '" placeholder="🇹🇭"></div><div style="flex:1"><label class="flabel">名稱</label><input class="inp" data-f="name" value="' + esc(ed.name || '') + '" placeholder="泰國"></div></div>' +
        '<div class="field"><label>地圖國碼（ISO 數字，選填，用來在地圖上標示去過）</label><input class="inp" inputmode="numeric" data-f="iso" value="' + esc(ed.iso || '') + '" placeholder="例：764"></div>' +
        '<div class="field"><label>地圖中心（緯度, 經度）</label><div class="timepair"><input class="inp" inputmode="decimal" data-f="lat" data-num value="' + (ed.lat ?? '') + '"><input class="inp" inputmode="decimal" data-f="lng" data-num value="' + (ed.lng ?? '') + '"></div></div>' +
        '<div class="flabel">各層級名稱（不使用的層級留空）</div>' + ['region', 'city', 'admin', 'tourism'].map((lv) => '<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><span style="width:96px;font-size:13px">' + TM.LEVEL_LABEL[lv] + '</span><input class="inp" data-f="labels.' + lv + '" value="' + esc(((ed.labels || {})[lv] || '').replace('（不使用）', '')) + '"></div>').join('') +
        (ed._new ? '' : '<label class="switch"><span>隱藏</span><input type="checkbox" data-f="hidden" ' + (ed.hidden ? 'checked' : '') + '></label>'));
    } else if (kind === 'geo') {
      const cur = p.cursor;
      const node = cur ? UI.node(cur) : null;
      const kids = cur ? (S.cfg.children[cur] || []).map((id) => S.cfg.nodes[id]) : S.cfg.countries.map((c) => S.cfg.nodes[c.id]);
      const count = (id) => Object.values(db().places).filter((x) => !x.deleted && TM.evalGeoNode(S.cfg, x, id) === 'match').length;
      html = UI.header('地區') + (node ? '<div class="crumbs">' + '<button data-a="mGeoCursor" data-x="">全部</button><span class="sep">›</span>' + TM.ancestors(S.cfg, cur).map((a) => '<button data-a="mGeoCursor" data-x="' + a.id + '">' + esc(a.name) + '</button>').join('<span class="sep">›</span>') + '</div>' : '') +
        '<div class="list">' + kids.map((n) => '<div class="gopt"><button class="pick" data-a="' + (n.level === 'country' ? 'mGeoCursor' : 'mEdit') + '" data-x="' + n.id + '">' + esc(n.name) + ' <small>' + TM.LEVEL_LABEL[n.level] + ' · ' + count(n.id) + '</small>' + (n.hidden ? ' <span class="pill unknown">已隱藏</span>' : '') + '</button>' + (n.level !== 'tourism' ? '<button class="drill" data-a="mGeoCursor" data-x="' + n.id + '">›</button>' : '') + '</div>').join('') + (!kids.length ? '<div class="empty">這裡下面還沒有地區</div>' : '') + '</div>' +
        (node ? '<button class="btn soft block" style="margin-top:12px" data-a="mNew">＋ 在「' + esc(node.name) + '」下新增</button>' : '');
      if (ed) {
        const country = UI.country(TM.nodeCountry(S.cfg, ed.parent || ed.id));
        const lvs = ['region', 'city', 'admin', 'tourism'].filter((lv) => (!ed.parent || TM.LEVEL_RANK[lv] > TM.LEVEL_RANK[(UI.node(ed.parent) || {}).level || 'country']) && TM.levelLabel(country, lv));
        html += editCard('<div class="field"><label>名稱</label><input class="inp" data-f="name" value="' + esc(ed.name || '') + '"></div><div class="flabel">層級</div><div class="chips">' + lvs.map((lv) => chip(ed.level === lv, 'mGeoLevel', lv, esc(TM.levelLabel(country, lv)))).join('') + '</div>' +
          '<div class="field"><label>中心位置（選填，地圖分群用）</label><div class="timepair"><input class="inp" inputmode="decimal" data-f="lat" data-num value="' + (ed.lat ?? '') + '" placeholder="緯度"><input class="inp" inputmode="decimal" data-f="lng" data-num value="' + (ed.lng ?? '') + '" placeholder="經度"></div></div>' +
          (ed._new ? '' : '<label class="switch"><span>隱藏（已使用的地點保留）</span><input type="checkbox" data-f="hidden" ' + (ed.hidden ? 'checked' : '') + '></label>'));
      }
    }
    return { form: !!ed, live: !ed, html };
  };
  function editCard(inner) { const p = P(); return '<div class="card" style="margin-top:14px;border-color:var(--primary-light)"><div class="flabel" style="color:var(--ink);font-size:15px">' + (p.edit._new ? '新增' : '編輯') + '</div>' + inner + '<div class="btnrow" style="margin-top:12px"><button class="btn sm" data-a="mCancel">取消</button><button class="btn sm pri" data-a="mSave">儲存</button></div></div>'; }
  const mList = { categories: 'categories', tags: 'tags', companions: 'companions', countries: 'countries' };
  A.mEdit = (id) => {
    const p = P(); const kind = p.arg; let item;
    if (kind === 'geo') item = clone(S.cfg.nodes[id]);
    else if (kind === 'countries') { item = clone(S.cfg.countries.find((x) => x.id === id)); item.lat = item.center && item.center[0]; item.lng = item.center && item.center[1]; }
    else item = clone(S.cfg[mList[kind]].find((x) => x.id === id));
    if (kind === 'categories') item.subsText = (item.subs || []).join('、');
    p.draft = p.edit = item; UI.render(); setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 30);
  };
  A.mNew = () => {
    const p = P(); const k = p.arg;
    const base = { categories: { icon: '📌', label: '', subsText: '' }, tags: { icon: '🏷️', label: '', cats: [] }, companions: { label: '', nickname: '', relation: '', role: '', notes: '', photo: null }, countries: { flag: '🏳️', name: '', labels: { region: '第一級區域', city: '城市', admin: '行政區', tourism: '旅遊區／商圈' } }, geo: { name: '', parent: p.cursor, level: null, lat: null, lng: null } }[k];
    if (k === 'geo') { const cty = UI.country(TM.nodeCountry(S.cfg, p.cursor)); const lvs = ['region', 'city', 'admin', 'tourism'].filter((lv) => TM.LEVEL_RANK[lv] > TM.LEVEL_RANK[UI.node(p.cursor).level] && TM.levelLabel(cty, lv)); base.level = lvs[0]; }
    p.draft = p.edit = Object.assign({ _new: true }, base);
    if (p.newCountry && k === 'countries') { p.draft.iso = p.newCountry.iso; p.draft.name = ''; p.draft.enName = p.newCountry.enName; }
    UI.render(); setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 30);
  };
  A.mCancel = () => { const p = P(); p.edit = p.draft = null; UI.render(); };
  A.mGeoCursor = (x) => { const p = P(); p.cursor = x || null; p.edit = null; UI.render(true); };
  A.mGeoLevel = (lv) => { P().draft.level = lv; UI.render(); };
  A.mTagCat = (c) => { const d = P().draft; d.cats = tog(d.cats || [], c); UI.render(); };
  A.i_mTagQ = (v) => { P().q = v; clearTimeout(A._mt); A._mt = setTimeout(() => { UI.render(); const i = $('[data-i="mTagQ"]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 250); };
  A.mTagDelete = async (id) => {
    const inUse = R().tagInUse(id); const t = S.cfg.tag[id];
    UI.dialog(inUse || t.system ? '停用這個標籤？' : '刪除這個標籤？', inUse ? '<p>這個標籤正在被歷史紀錄使用，為了不破壞歷史資料，會改為「停用」：不再出現在選單，但舊紀錄仍顯示。</p>' : t.system ? '<p>系統標籤不能刪除，會改為停用。</p>' : '<p>這個標籤沒有被使用，將會刪除。</p>', [{ label: '取消', a: 'closeSheet' }, { label: inUse || t.system ? '停用' : '刪除', a: 'mTagDeleteDo', x: id, cls: 'danger' }]);
  };
  A.mTagDeleteDo = async (id) => { UI.closeSheet(); await UI.async(() => R().deleteTag(id), '✓ 已處理'); const p = P(); p.edit = p.draft = null; UI.render(); };
  A.mSave = async () => {
    const p = P(); const k = p.arg; const d = p.draft;
    const ok = await UI.async(async () => {
      if (k === 'categories') {
        if (!d.label.trim()) throw new Error('需要名稱');
        const item = { id: d.id || TM.uid('c'), label: d.label.trim(), icon: d.icon || '📌', subs: d.subsText.split(/[、,，]/).map((x) => x.trim()).filter(Boolean), hidden: !!d.hidden };
        await R().upsertConfigItem('categories', item);
      } else if (k === 'tags') {
        if (d._new) await R().addTag(d.label, { icon: d.icon, cats: d.cats || [] });
        else {
          await R().upsertConfigItem('tags', { id: d.id, label: d.label.trim(), icon: d.icon, cats: d.cats || [], pinned: !!d.pinned, disabled: !!d.disabled });
          if (d.mergeTo) await R().mergeTags(d.id, d.mergeTo);
        }
      } else if (k === 'companions') {
        if (!d.label.trim()) throw new Error('需要名稱');
        if (d._new) await R().addPerson({ label: d.label, nickname: d.nickname || '', relation: d.relation || '', role: d.role || '', notes: d.notes || '', photo: d.photo || null });
        else await R().upsertConfigItem('companions', { id: d.id, label: d.label.trim(), nickname: d.nickname || '', relation: d.relation || '', role: d.role || '', notes: d.notes || '', photo: d.photo || null, hidden: !!d.hidden });
      } else if (k === 'countries') {
        if (!d.name.trim()) throw new Error('需要名稱');
        const labels = {}; for (const lv of ['region', 'city', 'admin', 'tourism']) labels[lv] = (d.labels && d.labels[lv] || '').trim() || '（不使用）';
        const id = d.id || 'C' + TM.uid('').slice(-6).toUpperCase();
        await R().upsertConfigItem('countries', { id, name: d.name.trim(), flag: d.flag || '🏳️', iso: (d.iso || '').trim() ? String(+d.iso).padStart(3, '0') : '', center: d.lat != null && d.lng != null && !isNaN(d.lat) ? [d.lat, d.lng] : [20, 100], zoom: 5, labels, hidden: !!d.hidden });
      } else if (k === 'geo') {
        if (!d.name.trim()) throw new Error('需要名稱');
        if (d._new) await R().createGeoNode({ name: d.name.trim(), level: d.level, parent: d.parent, lat: isNaN(d.lat) ? null : d.lat, lng: isNaN(d.lng) ? null : d.lng });
        else await R().save('geo', { id: d.id, name: d.name.trim(), level: d.level, parent: d.parent, lat: isNaN(d.lat) ? null : d.lat, lng: isNaN(d.lng) ? null : d.lng, hidden: !!d.hidden });
      }
      return true;
    }, '✓ 已儲存，立即生效');
    if (ok) { p.edit = p.draft = null; p.newCountry = null; S.cfg = R().config(); UI.render(); }
  };

  /* 外部資料來源設定 */
  UI.views.providers = (p) => {
    p.states = p.states || {};
    if (!p.checked) { p.checked = true; (async () => { for (const pr of TM.providers) { try { p.states[pr.id] = await pr.available(); } catch (e) { p.states[pr.id] = { ok: false, reason: String(e) }; } } UI.render(); })(); }
    return { form: true, html: UI.header('外部資料來源') + '<p class="muted" style="margin-top:0">比對時的來源優先順序：官方網站 → 官方店家頁 → 可信地圖資料 → 其他可靠來源。不使用不明部落格、SEO 農場、複製網站。</p>' +
      '<div class="list">' + TM.providers.map((pr) => { const s = p.states[pr.id]; return '<div class="row"><span class="ic">' + (TM.SOURCE_TYPES.find((x) => x.id === pr.sourceType) || {}).icon + '</span><span class="body"><span class="nm">' + esc(pr.label) + ' ' + (s ? (s.ok ? '<span class="pill match">可用</span>' : '<span class="pill unknown">無法使用</span>') : '<span class="pill unknown">確認中</span>') + '</span><span class="meta" style="white-space:normal">' + esc(s && !s.ok ? s.reason : '') + '</span></span></div>'; }).join('') + '<div class="row"><span class="ic">' + UI.icon('edit') + '</span><span class="body"><span class="nm">手動輸入官方資料 <span class="pill match">可用</span></span><span class="meta" style="white-space:normal">在地點頁「' + UI.icon('search') + ' 檢查最新資料」輸入你在官方網站看到的資訊，系統逐欄比對。</span></span></div></div>' +
      '<div class="card" style="margin-top:14px"><div class="flabel" style="color:var(--ink)">伺服器端 API（例如 Google Places）</div><p class="muted" style="margin-top:0">API Key 絕對不能放在網頁裡。如果你有自己的伺服器（或 Cloud Function）幫忙查詢，把它的網址填在這裡；網頁只會呼叫你的伺服器。回傳格式：{ address, phone, website, openingHours, status, latitude, longitude }。</p>' +
      '<input class="inp" type="url" data-i="srvUrl" value="' + esc(S.cfg.serverEndpoint || '') + '" placeholder="https://your-server.example.com/place-lookup"><button class="btn sm pri" style="margin-top:8px" data-a="srvSave">儲存</button></div>' };
  };
  A.i_srvUrl = (v) => { P().srv = v; };
  A.srvSave = async () => { const v = (P().srv ?? S.cfg.serverEndpoint ?? '').trim(); await UI.async(() => R().saveConfigPatch({ serverEndpoint: v }), '✓ 已儲存'); TMS.serverProvider.endpoint = v || null; P().checked = false; UI.render(); };

  /* ═════════════ 匯出／匯入／備份 ═════════════ */
  const stamp = () => TM.ymd(new Date()).replace(/-/g, '');
  async function saveFile(filename, data, label) {
    if (S.downloads) {
      try { await S.downloads.save({ filename, data }); UI.toast('✓ ' + (label || '已下載')); return true; }
      catch (e) { if (e && e.code === 'declined') { UI.toast('已取消下載'); return false; } if (e && e.code !== 'unavailable') { UI.toast('下載失敗：' + (e.message || e.code)); return false; } }
    }
    // 無法下載時：顯示內容讓使用者複製
    if (typeof data === 'string') { UI.dialog('複製資料', '<p class="muted">這個環境無法直接下載檔案，請複製下面的內容另存為「' + esc(filename) + '」。</p><textarea class="inp" style="height:40vh;font-size:12px" readonly>' + esc(data) + '</textarea>', [{ label: '複製', a: 'copyDialogText', cls: 'pri' }, { label: '關閉', a: 'closeSheet' }]); return false; }
    UI.toast('這個環境無法下載檔案'); return false;
  }
  A.copyDialogText = async () => { const t = $('.sheet textarea'); try { await navigator.clipboard.writeText(t.value); UI.toast('✓ 已複製'); } catch (e) { t.select(); UI.toast('請長按選取後複製'); } };
  A.exportJSON = () => saveFile('my-travel-map-' + stamp() + '.json', TM.exportJSON(db()), '已匯出 JSON');
  A.exportCSV = async () => { if (await saveFile('my-travel-map-places-' + stamp() + '.csv', TM.exportPlacesCSV(S.cfg, db()), '已匯出地點 CSV')) await saveFile('my-travel-map-visits-' + stamp() + '.csv', TM.exportVisitsCSV(S.cfg, db()), '已匯出造訪 CSV'); };
  A.exportPhotos = async () => {
    const photos = [];
    for (const pl of Object.values(db().places)) (pl.photos || []).forEach((ph, i) => photos.push({ ph, name: pl.name + '_' + (i + 1) }));
    for (const v of Object.values(db().visits)) { const pl = db().places[v.placeId]; (v.photos || []).forEach((ph, i) => photos.push({ ph, name: (pl ? pl.name : 'visit') + '_' + (v.visitDate || '') + '_' + (i + 1) })); }
    if (!photos.length) return UI.toast('還沒有照片');
    UI.toast('打包 ' + photos.length + ' 張照片中…');
    try {
      if (!root.JSZip) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const zip = new root.JSZip(); const used = {};
      for (const { ph, name } of photos) { const r = await fetch(TMS.photoUrl(ph)); if (!r.ok) continue; let n = name.replace(/[\\/:*?"<>|]/g, '_'); used[n] = (used[n] || 0) + 1; if (used[n] > 1) n += '_' + used[n]; zip.file(n + '.jpg', await r.blob()); }
      const blob = await zip.generateAsync({ type: 'blob' });
      await saveFile('my-travel-map-photos-' + stamp() + '.zip', blob, '已打包照片');
    } catch (e) { UI.toast('照片打包失敗：' + (e.message || e)); }
  };
  A.i_importFile = async (v, el) => {
    const f = el.files && el.files[0]; if (!f) return;
    const text = await f.text(); el.value = '';
    let data; try { data = TM.parseImportFile(S.cfg, text, f.name); } catch (e) { return UI.toast('檔案格式錯誤，無法讀取：' + e.message); }
    const an = TM.analyzeImport(S.cfg, db(), data);
    UI.openSheet('importPreview', { data, an, filename: f.name, includeDuplicates: false, config: false });
  };
  UI.sheets.importPreview = (sp) => {
    const an = sp.an;
    return { title: '匯入預覽',
      body: '<p class="muted" style="margin-top:0">' + esc(sp.filename) + (sp.data.exportedAt ? ' · 匯出於 ' + UI.fmtDate(sp.data.exportedAt.slice(0, 10)) : '') + '</p>' +
        '<div class="card"><div class="kv"><span class="k">新增地點</span><span class="v"><b>' + an.newPlaces.length + '</b></span></div><div class="kv"><span class="k">更新地點</span><span class="v">' + an.updatePlaces.length + '（同一個 id，會覆蓋成檔案中的版本）</span></div><div class="kv"><span class="k">可能重複</span><span class="v">' + an.duplicates.length + '</span></div><div class="kv"><span class="k">造訪／旅行</span><span class="v">' + an.visits + ' ／ ' + an.trips + '</span></div>' + (an.geo ? '<div class="kv"><span class="k">地區</span><span class="v">' + an.geo + '</span></div>' : '') + '</div>' +
        (an.duplicates.length ? '<div class="sec"><h2>可能重複</h2></div><div class="list">' + an.duplicates.slice(0, 20).map((d) => '<div class="row"><span class="body"><span class="nm">' + esc(d.place.name) + '</span><span class="meta">↔ 現有「' + esc(d.match.name) + '」· ' + esc(d.reasons.join('、')) + '</span></span></div>').join('') + '</div><label class="switch"><span>也建立這些可能重複的地點</span><input type="checkbox" data-a="impDup" ' + (sp.includeDuplicates ? 'checked' : '') + '></label>' : '') +
        (an.errors.length ? '<div class="sec"><h2>錯誤（會略過）</h2></div>' + an.errors.slice(0, 30).map((e) => '<p class="muted" style="margin:2px 0">' + esc(e) + '</p>').join('') : '') +
        (an.warnings.length ? '<div class="sec"><h2>提醒</h2></div>' + an.warnings.slice(0, 30).map((e) => '<p class="muted" style="margin:2px 0">' + esc(e) + '</p>').join('') : '') +
        (an.hasConfig ? '<label class="switch"><span>同時匯入分類、標籤、國家、同行者設定</span><input type="checkbox" data-a="impCfg" ' + (sp.config ? 'checked' : '') + '></label>' : ''),
      foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="impGo">確認匯入</button>' };
  };
  A.impDup = () => { SP().includeDuplicates = !SP().includeDuplicates; };
  A.impCfg = () => { SP().config = !SP().config; };
  A.impGo = async () => {
    const sp = SP(); UI.closeSheet(); UI.toast('匯入中…');
    const r = await UI.async(() => R().importData(sp.data, sp.an, { includeDuplicates: sp.includeDuplicates, config: sp.config }));
    if (r) UI.toast('✓ 匯入完成：新增 ' + r.places + '、更新 ' + r.updated + '、略過 ' + r.skipped + '、造訪 ' + r.visits);
  };

  // 雲端備份：存在 data/users/<id>/ 下的獨立集合，分段保存
  const bkColl = (which) => S.backend && S.backend.mode === 'cloud' ? S.dbcap.doc('data/users/' + S.uidStr + '/' + which).collection('items') : null;
  async function cloudBackup(label) {
    const json = TM.exportJSON(db());
    const id = 'b' + Date.now().toString(36);
    const size = 180000, n = Math.ceil(json.length / size);
    for (let i = 0; i < n; i++) await bkColl('backupdata').doc(id + '-' + i).set({ i, chunk: json.slice(i * size, (i + 1) * size) });
    await bkColl('backupmeta').doc(id).set({ id, at: new Date().toISOString(), label: label || '手動備份', n, places: Object.keys(db().places).length, visits: Object.keys(db().visits).length });
    return id;
  }
  async function cloudLoad(meta) {
    let s = '';
    for (let i = 0; i < meta.n; i++) { const d = await bkColl('backupdata').doc(meta.id + '-' + i).get(); if (!d.exists) throw new Error('備份資料不完整'); s += d.data().chunk; }
    return JSON.parse(s);
  }
  A.backupCreate = async () => {
    if (bkColl('backupmeta')) { const id = await UI.async(() => cloudBackup('手動備份'), '✓ 已建立雲端備份'); if (!id) return; }
    UI.dialog('💾 備份', '<p>' + (bkColl('backupmeta') ? '已在你的雲端私人區域保存一份備份。' : '') + '也建議下載一份備份檔存到自己的電腦或雲端硬碟，避免被單一平台綁住。</p>', [{ label: '關閉', a: 'closeSheet' }, { label: '下載備份檔', a: 'exportJSON', cls: 'pri' }]);
  };
  A.backupList = async () => {
    let metas = [];
    if (bkColl('backupmeta')) { try { const s = await bkColl('backupmeta').get(); metas = s.docs.map((d) => d.data()).sort((a, b) => b.at.localeCompare(a.at)); } catch (e) {} }
    UI.openSheet('backups', { metas });
  };
  UI.sheets.backups = (sp) => ({ title: '♻️ 還原備份',
    body: '<p class="muted" style="margin-top:0">還原會讓資料回到備份當時的狀態。還原前系統會自動先備份目前的資料。</p>' +
      (sp.metas.length ? '<div class="list">' + sp.metas.map((m) => '<div class="row"><span class="body"><span class="nm">' + esc(m.label) + '</span><span class="meta">' + esc(m.at.slice(0, 16).replace('T', ' ')) + ' · ' + m.places + ' 個地點 · ' + m.visits + ' 筆造訪</span></span><button class="btn sm" style="align-self:center" data-a="restoreCloud" data-x="' + m.id + '">還原</button></div>').join('') + '</div>' : '<div class="empty">' + (bkColl('backupmeta') ? '還沒有雲端備份' : '未連線雲端，只能用備份檔還原') + '</div>') +
      '<label class="btn block" style="margin-top:12px;cursor:pointer">從備份檔還原（.json）<input type="file" accept=".json,application/json" hidden data-i="restoreFile"></label>' });
  A.restoreCloud = (id) => { const m = SP().metas.find((x) => x.id === id); UI.dialog('還原這份備份？', '<p>資料將回到 <b>' + esc(m.at.slice(0, 16).replace('T', ' ')) + '</b> 的狀態（' + m.places + ' 個地點）。目前的資料會先自動備份。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '還原', a: 'restoreGo', x: 'cloud:' + id, cls: 'pri' }]); S._bkMetas = SP().metas; };
  A.i_restoreFile = async (v, el) => {
    const f = el.files && el.files[0]; if (!f) return;
    try { const snap = JSON.parse(await f.text()); if (!snap.places) throw new Error('不是備份檔'); S._restoreSnap = snap; UI.dialog('從備份檔還原？', '<p>資料將回到這份備份的狀態（' + snap.places.length + ' 個地點）。目前的資料會先自動備份。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '還原', a: 'restoreGo', x: 'file', cls: 'pri' }]); }
    catch (e) { UI.toast('無法讀取備份檔：' + e.message); }
  };
  A.restoreGo = async (x) => {
    UI.closeSheet(); UI.toast('還原中…');
    const ok = await UI.async(async () => {
      const snap = x === 'file' ? S._restoreSnap : await cloudLoad(S._bkMetas.find((m) => m.id === x.slice(6)));
      if (bkColl('backupmeta')) await cloudBackup('還原前自動備份');
      else await saveFile('my-travel-map-before-restore-' + stamp() + '.json', TM.exportJSON(db()), '已下載還原前的資料');
      await R().restoreSnapshot(snap);
      return true;
    });
    if (ok) UI.toast('✓ 已還原備份');
  };

  /* 示範資料：明確標示「示範」，可一鍵清除 */
  A.demoSheet = () => {
    const n = Object.values(db().places).filter((x) => x.demo).length;
    UI.dialog('🧪 示範資料', '<p>示範資料是少量虛構的地點（名稱都以「示範｜」開頭），用來試用搜尋、篩選與地圖。刻意有些缺地址、缺營業時間，讓你看到「未知」的效果。</p><p class="muted">目前有 ' + n + ' 筆示範地點。</p>',
      [n ? { label: '清除示範資料', a: 'demoClear', cls: 'danger' } : { label: '關閉', a: 'closeSheet' }, { label: '載入示範資料', a: 'demoLoad', cls: 'pri' }]);
  };
  A.demoLoad = async () => {
    UI.closeSheet();
    const all = (o, c) => ({ weekly: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [{ open: o, close: c }]])) });
    const g = (id) => TM.geoFieldsFromNode(S.cfg, id);
    const items = [
      [Object.assign({ name: '示範｜池袋拉麵', category: 'eat', subcategory: '拉麵', openingHours: all('11:00', '22:00'), latitude: 35.7302, longitude: 139.7118, address: '（示範地址）' }, g('jp-tokyo-ikebukuro')), { rating: 'A', feelingTags: ['tasty', 'family'], revisit: 'love' }],
      [Object.assign({ name: '示範｜池袋居酒屋', category: 'eat', subcategory: '居酒屋', openingHours: all('17:00', '23:30'), latitude: 35.7288, longitude: 139.7135 }, g('jp-tokyo-ikebukuro')), { rating: 'B', feelingTags: ['crowd'] }],
      [Object.assign({ name: '示範｜池袋咖啡（營業時間未知）', category: 'drink' }, g('jp-tokyo-ikebukuro')), { rating: 'A', feelingTags: ['family'] }],
      [Object.assign({ name: '示範｜新宿藥妝', category: 'drug', openingHours: all('10:00', '21:00'), latitude: 35.6905, longitude: 139.7003 }, g('jp-tokyo-shinjuku-t')), { rating: 'S', feelingTags: ['baby', 'variety', 'cheap'] }],
      [Object.assign({ name: '示範｜銀座甜點', category: 'dessert', latitude: 35.6712, longitude: 139.7655 }, g('jp-tokyo-ginza')), { rating: 'A' }],
      [Object.assign({ name: '示範｜沒有地區的店', category: 'eat', countryId: 'JP' }), null],
      [Object.assign({ name: '示範｜國際通藥妝', category: 'drug', openingHours: all('10:00', '22:00') }, g('jp-naha-kokusai')), { rating: 'A', feelingTags: ['baby'] }],
      [Object.assign({ name: '示範｜中山商圈小吃', category: 'eat', openingHours: all('11:30', '20:00'), latitude: 25.0527, longitude: 121.5205 }, g('tw-taipei-zhongshan-sq')), { rating: 'A', feelingTags: ['cp'] }],
      [Object.assign({ name: '示範｜明洞美妝', category: 'shop' }, g('kr-seoul-myeongdong')), { rating: 'B' }],
      [Object.assign({ name: '示範｜三里屯咖啡', category: 'drink', wishlist: true }, g('cn-beijing-sanlitun')), null],
    ];
    await UI.async(async () => { for (const [pl, v] of items) { const c = await R().createPlace(Object.assign({ demo: true }, pl)); if (v) await R().addVisit(c.id, Object.assign({ visitDate: UI.today() }, v)); } }, '✓ 已載入 ' + items.length + ' 筆示範資料');
  };
  A.demoClear = async () => { UI.closeSheet(); await UI.async(async () => { for (const pl of Object.values(db().places).filter((x) => x.demo)) await R().permanentlyDelete(pl.id); }, '✓ 已清除示範資料'); };

})(window);

/* ═════════════ 國家：搜尋選擇 → 系統自動帶出固定資料 → 只填我的旅行資料 ═════════════ */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const R = () => S.repo, P = () => UI.top().params;
  const rerender = () => { const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  const sysInfo = (m) => '<details class="sysdata"><summary>系統資料（唯讀）</summary><div class="kv"><span class="k">ISO 3166-1</span><span class="v">' + esc(m.a2 + ' / ' + m.a3 + ' / ' + (m.num || '—')) + '</span></div><div class="kv"><span class="k">地圖中心</span><span class="v">由系統管理</span></div>' +
    '<div class="kv"><span class="k">地點層級</span><span class="v">' + ['region', 'city', 'admin', 'tourism'].map((lv) => TM.levelLabel(m, lv)).filter(Boolean).map(esc).join(' → ') + ' → 地點</span></div></details>';
  UI.views.countries = (p) => {
    const tv = TM.countryTravel(S.cfg, S.repo.db);
    if (p.pick) return { form: true, html: countryForm(p, tv) };
    const q = p.q || '';
    const results = TM.searchCountries(q);
    const mine = S.cfg.countries.filter((c) => !c.hidden);
    const card = (c) => { const t = tv[c.id] || { trips: 0, places: 0, level: 0 }; return '<button class="ctry" style="--lv:' + 'var(--map-visited' + (t.level || 0) + ')' + '" data-a="cOpen" data-x="' + c.id + '"><span class="f">' + c.flag + '</span><span><b>' + esc(c.name) + '</b><small>旅行 ' + (t.trips || 0) + ' 次<br>' + (t.places || 0) + ' 個地點</small></span></button>'; };
    return { live: !q, keepFocus: true,
      html: UI.header('我的國家') +
        '<div class="card" style="margin-bottom:14px"><div class="flabel" style="color:var(--ink);font-size:15px">＋ 新增國家</div>' +
        '<div class="searchbox" style="height:44px"><span>' + UI.icon('search') + '</span><input data-i="cQ" placeholder="搜尋國家名稱、英文名稱或代碼" value="' + esc(q) + '" autocomplete="off"></div>' +
        (q.trim() ? (results.length ? '<div class="list" style="margin-top:10px">' + results.map((m) => { const has = S.cfg.countries.find((c) => c.id === m.id && !c.hidden); return '<button class="row" data-a="' + (has ? 'cOpen' : 'cPick') + '" data-x="' + m.id + '"><span class="ic">' + m.flag + '</span><span class="body"><span class="nm">' + esc(m.zh) + '</span><span class="meta">' + esc(m.en) + '</span></span><span class="muted" style="align-self:center;font-size:12.5px">' + (has ? esc(m.zh) + '已建立・查看 ›' : '選擇 ›') + '</span></button>'; }).join('') + '</div>'
          : '<p class="muted" style="margin:10px 0 0">找不到這個國家，請確認名稱（可以輸入中文、英文或 JP、JPN、392 這類代碼）。</p>') : '<p class="muted" style="margin:8px 0 0">例：泰國、Thailand、TH。國旗、國碼、地圖位置都會自動帶入。</p>') + '</div>' +
        '<div class="countries">' + mine.map(card).join('') + '</div>' +
        (S.cfg.countries.some((c) => c.hidden) ? '<div class="sec"><h2>已隱藏</h2></div><div class="chips">' + S.cfg.countries.filter((c) => c.hidden).map((c) => '<button class="chip sm" data-a="cOpen" data-x="' + c.id + '">' + c.flag + ' ' + esc(c.name) + '</button>').join('') + '</div>' : '') };
  };
  function countryForm(p, tv) {
    const m = TM.META_BY_ID[p.pick]; const d = p.draft; const t = tv[p.pick] || { trips: 0, recordedTrips: 0, places: 0 };
    const recorded = t.recordedTrips || 0;
    const total = recorded + (d.extraTrips || 0);
    const exists = S.cfg.countries.some((c) => c.id === p.pick);
    return UI.header(exists ? m.flag + ' ' + esc(m.zh) : '新增國家') +
      '<div class="card"><div style="display:flex;gap:12px;align-items:center"><span style="font-size:40px">' + m.flag + '</span><div><b style="font-size:19px">' + esc(m.zh) + '</b><div class="muted">' + esc(m.en) + '</div></div></div>' +
      (exists ? '' : '<div class="pill match" style="margin-top:10px">✓ 已自動建立國家資料</div>') + sysInfo(m) + '</div>' +
      '<div class="card" style="margin-top:12px"><div class="flabel" style="color:var(--ink);font-size:15px">我的旅行</div>' +
      '<div class="field"><label>旅行次數</label><div class="stepper"><button data-a="cStep" data-x="-1" ' + (total <= recorded ? 'disabled' : '') + '>−</button><b>' + total + '</b><button data-a="cStep" data-x="1">＋</button></div>' +
      '<p class="muted" style="margin:6px 0 0">' + (recorded ? '網站已記錄 ' + recorded + ' 次旅行（自動計算）' + (d.extraTrips ? '，另外補登 ' + d.extraTrips + ' 次以前的旅行' : '') + '。' : '還沒有在網站記錄旅行。以前去過、但不打算逐筆補記的，可以直接按 ＋ 補登次數。') + '地圖顏色會依這個次數自動變化。</p></div>' +
      '<div class="field"><label>第一次旅行</label>' + UI.dateField(d.firstVisitDate || '', 'i:cFirst', { placeholder: '選擇日期（選填）' }) + '' + (t.firstDate && t.firstDate !== d.firstVisitDate ? '<p class="muted" style="margin:6px 0 0">網站紀錄中最早：' + UI.fmtDate(t.firstDate) + '</p>' : '') + '</div>' +
      '<div class="field"><label>最近一次旅行</label><div class="note" style="margin:0">' + (t.lastDate ? UI.fmtDate(t.lastDate) : '—') + '　<small class="muted">自動計算，不需要手填</small></div></div>' +
      '<div class="field"><label>旅行備註（選填）</label><input class="inp" data-i="cNotes" value="' + esc(d.notes || '') + '" placeholder="例：我們家最常去的國家"></div></div>' +
      (exists ? '<div class="btnrow" style="margin-top:12px"><button class="btn sm" data-a="openNode" data-x="' + p.pick + '">查看' + esc(m.zh) + '的地點</button><button class="btn sm" data-a="cHide" data-x="' + p.pick + '">' + (S.cfg.countries.find((c) => c.id === p.pick).hidden ? '取消隱藏' : '從首頁隱藏') + '</button></div>' : '') +
      '<div style="height:90px"></div><div class="stickyfoot"><div class="inner btnrow"><button class="btn" data-a="cCancel">取消</button><button class="btn pri" style="flex:2" data-a="cSave">儲存</button></div></div>';
  }
  A.i_cQ = (v) => { P().q = v; clearTimeout(A._cq); A._cq = setTimeout(() => { UI.render(); const i = $('[data-i="cQ"]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 200); };
  const openForm = (id) => { const c = S.cfg.countries.find((x) => x.id === id) || {}; const p = P(); p.pick = id; p.draft = { extraTrips: c.extraTrips || 0, firstVisitDate: c.firstVisitDate || '', notes: c.notes || '' }; UI.render(true); };
  A.cPick = (id) => openForm(id);
  A.cOpen = (id) => { if (UI.top().view !== 'manage' && UI.top().view !== 'countries') UI.go('manage', { arg: 'countries' }); openForm(id); };
  A.cCancel = () => { const p = P(); if (p.direct) return UI.back(); p.pick = null; p.q = ''; UI.render(true); };
  A.cStep = (x) => { const d = P().draft; d.extraTrips = Math.max(0, (d.extraTrips || 0) + (+x)); rerender(); };
  A.i_cFirst = (v) => { P().draft.firstVisitDate = v; };
  A.i_cNotes = (v) => { P().draft.notes = v; };
  A.cHide = async (id) => { const c = S.cfg.countries.find((x) => x.id === id); await UI.async(() => R().upsertConfigItem('countries', { id, hidden: !c.hidden }), c.hidden ? '已顯示' : '已從首頁隱藏（資料都保留）'); rerender(); };
  A.cSave = async () => {
    const p = P(); const d = p.draft; const m = TM.META_BY_ID[p.pick];
    const exists = S.cfg.countries.some((c) => c.id === p.pick);
    const ok = await UI.async(() => R().upsertConfigItem('countries', { id: p.pick, extraTrips: d.extraTrips || 0, firstVisitDate: d.firstVisitDate || '', notes: (d.notes || '').trim(), removed: false, addedAt: exists ? undefined : new Date().toISOString() }), exists ? '✓ 已儲存' : '✓ 已新增 ' + m.flag + ' ' + m.zh + '，地圖已更新');
    if (!ok) return;
    S.cfg = R().config();
    if (p.direct) return UI.back();
    p.pick = null; p.q = ''; UI.render(true);
  };
  // 從地圖點到還沒加入的國家：直接開啟新增表單
  A.addCountryFromMap = (iso) => { const m = TM.META_BY_NUM[iso]; if (!m) return UI.toast('找不到這個國家的資料'); S.mapInfo = null; UI.go('manage', { arg: 'countries', direct: true }); openForm(m.id); };
})(window);

(function (root) {
  const TM = root.TM, TMS = root.TMStore, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc;
  const P = () => UI.top().params;
  A.personNew = () => A.personEdit(null);
  A.i_personPhoto = async (v, el) => { const f = el.files && el.files[0]; if (!f || !S.assets) return; try { const b = await TMS.resizeImage(f, 600); const r = await S.assets.upload(b); P().draft.photo = { id: r.id }; UI.render(); } catch (e) { UI.toast('照片上傳失敗'); } };
  A.personDelete = (id) => {
    const used = S.repo.personInUse(id);
    UI.dialog(used ? '停用這位同行者？' : '刪除這位同行者？', used ? '<p>這位同行者出現在旅行或造訪紀錄中，為了保留歷史，會改為「停用」：不會出現在選單，但舊紀錄仍顯示。</p>' : '<p>沒有任何紀錄使用這位同行者，將會刪除。</p>', [{ label: '取消', a: 'closeSheet' }, { label: used ? '停用' : '刪除', a: 'personDeleteDo', x: id, cls: 'danger' }]);
  };
  A.personDeleteDo = async (id) => { UI.closeSheet(); await UI.async(() => S.repo.deletePerson(id), '✓ 已處理'); const p = P(); p.edit = p.draft = null; S.cfg = S.repo.config(); UI.render(); };
})(window);
