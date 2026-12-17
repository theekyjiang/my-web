/* 我的旅行地圖 — 資料完整性畫面（2026-11-12）
 * 只新增功能區塊，沿用現有元件樣式（note／btn／chips／list／card），不改視覺系統。 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc;
  const R = () => S.repo, db = () => S.repo.db;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const chip = (on, a, x, label) => '<button class="chip sm' + (on ? ' on' : '') + '" data-a="' + a + '" data-x="' + esc(x) + '">' + label + '</button>';
  const fmtDate = (d) => (d ? (UI.fmtDate ? UI.fmtDate(String(d).slice(0, 10)) : String(d).slice(0, 10)) : '日期未知');

  /* ═════════ 座標來源（P3） ═════════ */
  const COORD_SRC = { system: '內建資料', user: '使用者選擇', map_link: '地圖連結', external: '外部搜尋', area_representative: '地區代表點', import: '匯入檔案' };
  TM.COORD_SOURCE_LABEL = COORD_SRC;
  TM.coordSourceOf = (x) => {
    if (!x) return null;
    if (x.level || x.isBuiltIn) return 'system';
    if (!TM.hasCoords(x)) return null;
    if (x.coordinateSource) return x.coordinateSource;
    if (x.curatedId) return 'system';
    if (['google_maps', 'apple_maps'].includes(x.sourceType)) return 'map_link';
    if (x.sourceType === 'external' || x.searchedAt) return 'external';
    if (x.sourceType === 'imported') return 'import';
    return 'user';
  };
  const baseAcc = UI.accuracyHtml;
  if (baseAcc) UI.accuracyHtml = (x) => { const h = baseAcc(x); const s = TM.coordSourceOf(x); return h + (h && s ? '　來源：' + esc(COORD_SRC[s] || s) : ''); };
  UI.coordLine = (x) => {
    const acc = TM.accuracyOf ? TM.accuracyOf(x) : null; const s = TM.coordSourceOf(x);
    if (!acc && !s) return '';
    return (acc ? (TM.ACCURACY_LABEL[acc] || acc) : '') + (s ? '　來源：' + (COORD_SRC[s] || s) : '') + (acc && acc !== 'exact' ? '　（此地點目前只有概略位置）' : '');
  };

  /* ═════════ 地點頁：系統更新＋類型確認 ═════════ */
  function sysCard(pl) {
    const ups = TM.systemUpdates(S.cfg, pl); if (!ups.length) return '';
    const d = ups.map((u) => u.systemDate).filter(Boolean).sort().pop();
    return '<div class="note su" data-su="' + esc(pl.id) + '"><b>系統資料有更新</b><br><small>' + esc(ups[0].systemSource || '內建資料') + '・最後更新 ' + esc(fmtDate(d)) + '</small>' +
      ups.map((u) => '<div style="margin-top:8px"><b style="font-size:13px">' + esc(u.label) + '</b><div style="font-size:13px">我的資料：' + esc(TM.fmtSysValue(u.field, u.mine)) + '</div><div style="font-size:13px">系統資料：' + esc(TM.fmtSysValue(u.field, u.system)) + '</div></div>').join('') +
      '<p class="muted" style="margin:8px 0 0;font-size:12px">不會自動覆蓋你的資料，請選擇：</p>' +
      '<div class="btnrow" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm pri" data-a="suAll" data-x="' + esc(pl.id) + ':system">採用系統資料</button><button class="btn sm" data-a="suAll" data-x="' + esc(pl.id) + ':mine">保留我的資料</button><button class="btn sm" data-a="suDiff" data-x="' + esc(pl.id) + '">查看差異</button></div></div>';
  }
  A.suAll = async (x) => {
    const [id, choice] = x.split(':');
    const ups = TM.systemUpdates(S.cfg, db().places[id]);
    const ok = await UI.async(async () => { for (const u of ups) await R().resolveSystemUpdate(id, u.field, choice); return true; }, choice === 'system' ? '✓ 已儲存：採用系統資料' : '✓ 已儲存：保留我的資料');
    if (ok) { UI.closeSheet(); UI.render(); }
  };
  A.suDiff = (id) => UI.openSheet('sysDiff', { id });
  UI.sheets.sysDiff = (sp) => {
    const pl = db().places[sp.id]; const ups = TM.systemUpdates(S.cfg, pl);
    return { title: '查看差異：' + pl.name,
      body: (ups.length ? ups.map((u) => '<div class="card" style="margin-bottom:10px"><b>' + esc(u.label) + '</b>' +
        '<div class="kv"><span class="k">我的資料</span><span class="v">' + esc(TM.fmtSysValue(u.field, u.mine)) + '</span></div>' +
        '<div class="kv"><span class="k">系統資料</span><span class="v">' + esc(TM.fmtSysValue(u.field, u.system)) + '</span></div>' +
        (u.previousSystem !== undefined ? '<div class="kv"><span class="k">系統上一版</span><span class="v">' + esc(TM.fmtSysValue(u.field, u.previousSystem)) + '</span></div>' : '') +
        '<div class="kv"><span class="k">系統更新日期</span><span class="v">' + esc(fmtDate(u.systemDate)) + '</span></div><div class="kv"><span class="k">來源</span><span class="v">' + esc(u.systemSource || '') + '</span></div>' +
        '<div class="btnrow" style="margin-top:8px"><button class="btn sm pri" data-a="suOne" data-x="' + esc(sp.id + ':' + u.field + ':system') + '">採用系統資料</button><button class="btn sm" data-a="suOne" data-x="' + esc(sp.id + ':' + u.field + ':mine') + '">保留我的資料</button></div></div>').join('')
        : '<p class="muted">沒有需要處理的差異。</p>') +
        ((pl.systemUpdateLog || []).length ? '<div class="lvl">處理紀錄</div>' + pl.systemUpdateLog.slice(-6).reverse().map((l) => '<p class="muted" style="margin:2px 0;font-size:12px">' + esc(fmtDate(l.at)) + '　' + esc((TM.SYS_FIELDS.find((f) => f[0] === l.field) || [0, l.field])[1]) + '：' + (l.choice === 'system' ? '採用系統資料' : '保留我的資料') + '</p>').join('') : ''),
      foot: '<button class="btn block" data-a="closeSheet">關閉</button>' };
  };
  A.suOne = async (x) => {
    const [id, field, choice] = x.split(':');
    const r = await UI.async(() => R().resolveSystemUpdate(id, field, choice), '✓ 已儲存');
    if (r) { if (!TM.systemUpdates(S.cfg, db().places[id]).length) UI.closeSheet(); else UI.renderSheet(); UI.render(); }
  };

  function typeCard(pl) {
    if (!TM.isTypePending(pl)) return '';
    return '<div class="note tr" data-tr="' + esc(pl.id) + '"><b>⚠️ 此資料需要確認類型</b><br><span style="font-size:13px">「' + esc(pl.name) + '」' + (pl.typeReview === 'maybe_product' ? '看起來可能是商品' + (pl.typeReviewHint ? '（屬於 ' + esc(pl.typeReviewHint) + '）' : '') : '的類型還沒確認') +
      '。它是什麼？原本的造訪、收藏、價格都會保留。</span><div class="chips" style="margin-top:8px">' + TM.TYPE_CHOICES.map(([k, l]) => chip(false, 'typeConfirm', pl.id + ':' + k, esc(l))).join('') + '</div></div>';
  }
  A.typeConfirm = async (x) => {
    const [id, choice] = x.split(':');
    if (choice === 'product') { S._typeConfirmAfter = id; return A.convertOpen(id); }
    const r = await UI.async(() => R().confirmType(id, choice), '✓ 已儲存：已確認類型');
    if (r) UI.render();
  };
  // 轉成商品完成後也標記為「已確認」
  const baseCv = A.cvDo;
  if (baseCv) A.cvDo = async () => {
    const sp = SP(); const id = sp && sp.id; await baseCv();
    if (id && db().places[id] && !db().places[id].deleted) { try { await R().markTypeConfirmed(id, sp.target === 'product' ? 'product' : sp.target); } catch (e) { UI.toast('⚠️ 儲存失敗：' + (e.message || e)); } }
    S._typeConfirmAfter = null;
  };
  A.typeKeep = (id) => UI.async(() => R().markTypeConfirmed(id, 'other'), '✓ 已儲存：已確認類型').then(() => UI.render());

  const baseBranch = UI.branchHtml;
  UI.branchHtml = (pl) => sysCard(pl) + typeCard(pl) + (baseBranch ? baseBranch(Object.assign({}, pl, { typeReview: pl.typeReview === 'maybe_product' ? null : pl.typeReview })) : '') + coordNote(pl);
  function coordNote(pl) {
    const line = UI.coordLine(pl); if (!line) return '';
    return '<p class="muted" style="font-size:12px;margin:8px 0 0" data-coord-src>' + UI.icon('pin') + ' 座標：' + esc(line) + '</p>';
  }

  /* ═════════ 地區頁：地區 → 景點 ═════════ */
  const baseNode = UI.views.node;
  UI.views.node = (p) => {
    const r = baseNode(p);
    const n = UI.node(p.nodeId);
    if (!r || !n || n.level !== 'tourism' || (n.type && n.type !== 'area')) return r;
    const cor = R().areaCorrections(n.id);
    const box = '<div class="card" data-area-fix style="margin-top:16px">' +
      (cor.length ? '<div class="lvl" style="margin-top:0">由這個地區建立的景點</div><div class="list">' + cor.map((pl) => '<button class="row" data-a="openPlace" data-x="' + esc(pl.id) + '"><span class="body"><span class="nm">' + esc(pl.name) + '</span><span class="meta">景點・與地區「' + esc(n.name) + '」並存</span></span></button>').join('') + '</div>' : '') +
      '<p class="muted" style="margin:' + (cor.length ? '10px' : '0') + ' 0 8px;font-size:13px">「' + esc(n.name) + '」是地區。如果你要記錄的其實是一個景點：</p>' +
      '<div class="btnrow" style="flex-wrap:wrap"><button class="btn sm" data-a="areaFix" data-x="' + esc(n.id) + ':convert">轉換為景點</button><button class="btn sm" data-a="areaFix" data-x="' + esc(n.id) + ':create">建立獨立景點</button></div>' +
      '<p class="muted" style="margin:6px 0 0;font-size:12px">地區會保留（系統資料不刪除），景點另外建立一筆，兩者並存。</p></div>';
    r.html = (r.html || '') + box;
    return r;
  };
  A.areaFix = (x) => { const [id, mode] = x.split(':'); const n = UI.node(id); UI.openSheet('areaFix', { id, mode, name: mode === 'convert' ? n.name : '' }); };
  UI.sheets.areaFix = (sp) => {
    const n = UI.node(sp.id);
    return { title: sp.mode === 'convert' ? '轉換為景點' : '建立獨立景點',
      body: '<div class="field"><label>景點名稱</label><input class="inp" data-i="afName" value="' + esc(sp.name) + '" placeholder="例：' + esc(n.name) + '白川"></div>' +
        '<p class="muted">會建立一筆【景點】，位於「' + esc(n.name) + '」。' + (typeof n.lat === 'number' ? '座標先用地區代表點，標示為「概略位置」，之後可以改成精確點位。' : '這個地區沒有座標，景點先不放座標。') + '</p>',
      foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="afGo">建立</button>' };
  };
  A.i_afName = (v) => { SP().name = v; };
  A.afGo = async () => {
    const sp = SP(); if (!String(sp.name || '').trim()) return UI.toast('請輸入景點名稱');
    const r = await UI.async(() => R().attractionFromArea(sp.id, { name: sp.name, mode: sp.mode }));
    if (!r) return; UI.closeSheet();
    UI.toast(r.existed ? '已經有這個景點，直接打開' : '✓ 已儲存：已建立景點（地區保留）');
    UI.go('place', { id: r.place.id });
  };

  /* ═════════ 照片：封面、說明、刪除 ═════════ */
  A.photoMenu = (x) => { const [kind, id, pid] = x.split('|'); const ph = TM.photosOf(db(), kind, id).find((p) => p.id === pid); if (ph) UI.openSheet('photoMenu', { kind, id, pid, caption: ph.caption }); };
  UI.sheets.photoMenu = (sp) => {
    const ph = TM.photosOf(db(), sp.kind, sp.id).find((p) => p.id === sp.pid); if (!ph) return { title: '照片', body: '<p class="muted">找不到照片。</p>', foot: '' };
    return { title: '照片',
      body: '<img src="' + esc(ph.thumbnailUrl) + '" alt="" style="width:100%;max-height:240px;object-fit:contain;border-radius:8px;background:var(--surface-secondary)">' +
        '<div class="field" style="margin-top:10px"><label>說明</label><input class="inp" data-i="phCap" value="' + esc(sp.caption) + '" placeholder="例：入口的招牌"></div>' +
        '<p class="muted" style="font-size:12px">' + (ph.isCover ? '目前是封面' : '') + (ph.createdAt ? '　加入於 ' + esc(fmtDate(ph.createdAt)) : '') + '　儲存位置：' + (ph.storage === 'claude_assets' ? 'Claude 帳號的檔案儲存' : '外部網址') + '</p>',
      foot: '<button class="btn" data-a="phDel">刪除</button>' + (ph.isCover ? '' : '<button class="btn" data-a="phCover">設為封面</button>') + '<button class="btn pri" data-a="phSave">儲存說明</button>' };
  };
  A.i_phCap = (v) => { SP().caption = v; };
  A.phSave = async () => { const sp = SP(); if (await UI.async(() => R().setPhotoCaption(sp.kind, sp.id, sp.pid, sp.caption), '✓ 已儲存')) { UI.closeSheet(); UI.render(); } };
  A.phCover = async () => { const sp = SP(); if (await UI.async(() => R().setPhotoCover(sp.kind, sp.id, sp.pid), '✓ 已儲存：已設為封面')) { UI.closeSheet(); UI.render(); } };
  A.phDel = () => UI.dialog('刪除這張照片？', '<p>只會從這筆資料移除。</p>', [{ label: '取消', a: 'closeSheet' }, { label: '刪除', a: 'phDelGo', cls: 'pri' }]);
  A.phDelGo = async () => { const sp = S._phLast; if (!sp) return UI.closeSheet(); if (await UI.async(() => R().removePhoto(sp.kind, sp.id, sp.pid), '✓ 已刪除照片')) { UI.closeSheet(); UI.render(); } };
  const baseOpen = UI.openSheet;
  UI.openSheet = (name, params) => { if (name === 'photoMenu') S._phLast = params; return baseOpen(name, params); };
  /** 封面：有 isCover 就用它 */
  const basePh = UI.photoOfPlace;
  if (basePh) UI.photoOfPlace = (p) => { if (!p) return null; const c = (p.photos || []).find((x) => x && x.isCover); return c || basePh(p); };
  /** 地點頁的照片列表：每張可以點開（設封面、說明、刪除） */
  UI.placePhotoGrid = (pl) => {
    const list = TM.photosOf(db(), 'place', pl.id); if (!list.length) return '';
    return '<div class="photos" style="margin-top:8px" data-photo-grid>' + list.map((ph) => '<button class="ph" style="padding:0;border:0;display:block;width:100%" data-a="photoMenu" data-x="' + esc('place|' + pl.id + '|' + ph.id) + '"><img loading="lazy" src="' + esc(ph.thumbnailUrl) + '" alt="' + esc(ph.caption) + '">' + (ph.isCover ? '<small style="position:absolute;left:4px;bottom:4px;background:rgba(0,0,0,.55);color:#fff;font-size:10px;padding:1px 5px;border-radius:4px">封面</small>' : '') + '</button>').join('') + '</div>';
  };

  /* ═════════ 匯入：預覽 → 重複 → 衝突 → 確認 ═════════ */
  A.i_importFile = async (v, el) => {
    const f = el.files && el.files[0]; if (!f) return;
    const text = await f.text(); el.value = '';
    let data; try { data = TM.parseImportFile(S.cfg, text, f.name); } catch (e) { return UI.toast('⚠️ 檔案格式錯誤，無法讀取：' + e.message); }
    if (data.kind === 'json') { try { const j = JSON.parse(text); if (j && !Array.isArray(j)) data.businesses = j.businesses || []; } catch (e) { /* 已在上面處理 */ } }
    const plan = R().planImport(data);
    UI.openSheet('importPlan', { plan, filename: f.name, config: false, open: {} });
  };
  const ST = { add: '新增', same: '相同（略過）', conflict: '衝突', duplicate: '可能重複' };
  const nameOf = (e) => e.rec.name || e.rec.title || e.rec.visitDate || e.rec.date || e.rec.id || '';
  UI.sheets.importPlan = (sp) => {
    const plan = sp.plan; const cnt = plan.counts;
    const conflicts = plan.entries.filter((e) => e.status === 'conflict'), dups = plan.entries.filter((e) => e.status === 'duplicate');
    const row = (k) => { const c = cnt[k[0]]; const n = c.add + c.same + c.conflict + c.duplicate + c.error; return n ? '<div class="kv"><span class="k">' + esc(c.label) + '</span><span class="v">' + [c.add && '新增 ' + c.add, c.duplicate && '重複 ' + c.duplicate, c.conflict && '衝突 ' + c.conflict, c.same && '相同 ' + c.same, c.error && '錯誤 ' + c.error].filter(Boolean).join('・') + '</span></div>' : ''; };
    const diff = (e) => sp.open[e.key] ? '<div class="muted" style="font-size:12px;margin-top:6px">' + (e.fields || []).slice(0, 12).map((f) => '<div><b>' + esc(f) + '</b>：我的「' + esc(short(e.mine[f])) + '」→ 檔案「' + esc(short(e.rec[f])) + '」</div>').join('') + ((e.fields || []).length > 12 ? '<div>…還有 ' + (e.fields.length - 12) + ' 個欄位</div>' : '') + '</div>' : '';
    const item = (e, opts) => '<div class="card" style="margin-bottom:8px"><b style="font-size:14px">' + esc(nameOf(e)) + '</b> <small class="muted">' + esc(cnt[e.kind].label) + (e.reasons ? '・' + esc(e.reasons.join('、')) : '') + (e.status === 'duplicate' ? '・現有「' + esc(e.mine.name || '') + '」' : '') + '</small>' +
      '<div class="chips" style="margin-top:6px">' + opts.map(([v, l]) => chip(e.choice === v, 'impChoice', e.key + '|' + v, l)).join('') + chip(!!sp.open[e.key], 'impDiff', e.key, '查看差異') + '</div>' + diff(e) + '</div>';
    return { title: '匯入預覽',
      body: '<p class="muted" style="margin-top:0">' + esc(sp.filename) + (plan.exportedAt ? '・匯出於 ' + esc(fmtDate(plan.exportedAt)) : '') + '。確認前不會寫入任何資料；你的資料優先。</p>' +
        '<div class="card">' + TM.IMPORT_KINDS.map(row).join('') + '</div>' +
        (dups.length ? '<div class="sec"><h2>可能重複（' + dups.length + '）</h2></div><p class="muted" style="margin:0 0 6px;font-size:12px">預設「使用現有」：不建立新資料，檔案裡連到它的造訪、價格會改連到現有那筆。</p>' + dups.slice(0, 40).map((e) => item(e, [['existing', '使用現有'], ['new', '建立新'], ['skip', '略過']])).join('') : '') +
        (conflicts.length ? '<div class="sec"><h2>衝突（' + conflicts.length + '）</h2></div><p class="muted" style="margin:0 0 6px;font-size:12px">同一筆資料，兩邊內容不同。預設「保留我的」。</p>' + conflicts.slice(0, 40).map((e) => item(e, [['mine', '保留我的'], ['theirs', '採用檔案']])).join('') : '') +
        (plan.errors.length ? '<div class="sec"><h2>錯誤（不會匯入）</h2></div>' + plan.errors.slice(0, 30).map((x) => '<p class="muted" style="margin:2px 0">' + esc(x) + '</p>').join('') : '') +
        (plan.warnings.length ? '<div class="sec"><h2>提醒</h2></div>' + plan.warnings.slice(0, 30).map((x) => '<p class="muted" style="margin:2px 0">' + esc(x) + '</p>').join('') : '') +
        (plan.hasConfig ? '<label class="switch"><span>同時匯入分類、標籤、國家、同行者設定（會取代目前設定）</span><input type="checkbox" data-a="impCfg2" ' + (sp.config ? 'checked' : '') + '></label>' : ''),
      foot: '<button class="btn" data-a="closeSheet">取消</button><button class="btn pri" style="flex:2" data-a="impGo2">確認匯入</button>' };
  };
  const short = (v) => { if (v == null || v === '') return '（空）'; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return s.length > 40 ? s.slice(0, 40) + '…' : s; };
  A.impChoice = (x) => { const [key, v] = x.split('|'); const e = SP().plan.entries.find((y) => y.key === key); if (e) e.choice = v; UI.renderSheet(); };
  A.impDiff = (key) => { const o = SP().open; o[key] = !o[key]; UI.renderSheet(); };
  A.impCfg2 = () => { SP().config = !SP().config; };
  A.impGo2 = async () => {
    const sp = SP(); UI.closeSheet(); UI.toast('匯入中…');
    try {
      const r = await R().applyImport(sp.plan, { config: sp.config });
      UI.toast('✓ 已儲存：新增 ' + r.added + '、使用現有 ' + r.linked + '、採用檔案 ' + r.replaced + '、保留我的 ' + r.kept + '、略過 ' + (r.skipped + r.same) + (r.dropped.length ? '、無法連結 ' + r.dropped.length : ''));
    } catch (e) { UI.toast('⚠️ ' + (e.message || e)); }
    UI.render();
  };

  /* ═════════ 資料結構更新：預覽 → 備份 → 執行 → 摘要 ═════════ */
  UI.migrationBoot = async () => {
    const r = R(); const cfg0 = db().config || {};
    if ((cfg0.schemaVersion || 0) >= TM.SCHEMA_VERSION) { try { await r.migrateEntities(); await r.normalizePhotos(); } catch (e) { console.warn(e); } return null; }
    const hasData = Object.keys(db().places).length + Object.keys(db().items).length + Object.keys(db().visits).length > 0;
    const pv = hasData ? await r.migrationPreview() : { changes: 0 };
    if (!pv.changes) { try { await r.saveConfigPatch({ schemaVersion: TM.SCHEMA_VERSION }); } catch (e) { /* 下次開啟再試 */ } return null; }
    S.migrationPreview = pv;
    setTimeout(() => UI.openSheet('migrate', { pv, backedUp: false }), 400);
    return pv;
  };
  const sumHtml = (s) => '<div class="card"><div class="kv"><span class="k">新增</span><span class="v"><b>+' + s.added + '</b></span></div><div class="kv"><span class="k">更新</span><span class="v">' + s.updated + '</span></div>' +
    '<div class="kv"><span class="k">需人工確認</span><span class="v">' + s.review + '</span></div><div class="kv"><span class="k">重複略過（同品牌合併）</span><span class="v">' + s.merged + '</span></div><div class="kv"><span class="k">錯誤</span><span class="v">' + s.errors.length + '</span></div></div>' +
    (s.errors.length ? s.errors.map((e) => '<p class="muted">⚠️ ' + esc(e) + '</p>').join('') : '');
  UI.sheets.migrate = (sp) => ({ title: '資料結構需要更新',
    body: '<p style="margin-top:0">這一版調整了資料結構（商家／分店、商品分類、購買日期、照片欄位）。下面是在<b>複本</b>上試跑的結果，你的資料目前還沒有被改動。</p>' + sumHtml(sp.pv) +
      '<p class="muted">更新前建議先備份：</p><div class="btnrow" style="flex-wrap:wrap"><button class="btn sm" data-a="migBk" data-x="json">下載 JSON 備份</button><button class="btn sm" data-a="migBk" data-x="csv">下載 CSV</button>' + (S.mode === 'cloud' ? '<button class="btn sm" data-a="migBk" data-x="cloud">建立雲端備份</button>' : '') + '</div>' +
      (sp.backedUp ? '<div class="note" style="margin-top:8px">✓ 已備份：' + esc(sp.backedUp) + '</div>' : ''),
    foot: '<button class="btn" data-a="closeSheet">稍後再說</button><button class="btn pri" style="flex:2" data-a="migGo">' + (sp.backedUp ? '開始更新' : '不備份，直接更新') + '</button>' });
  A.migBk = async (k) => {
    const sp = SP(); S._migSp = sp;
    let ok;
    if (k === 'json') { ok = await A.exportJSON(); if (ok || S.dialog) sp.backedUp = S.dialog ? 'JSON（請複製內容另存）' : 'JSON 檔'; }
    else if (k === 'csv') { ok = await A.exportCSV(); if (ok || S.dialog) sp.backedUp = S.dialog ? 'CSV（請複製內容另存）' : 'CSV 檔'; }
    else { const before = S.sheet; try { await A.backupCreate(); sp.backedUp = '雲端備份'; } catch (e) { UI.toast('⚠️ 備份失敗：' + (e.message || e)); } S.sheet = before; }
    // 無法直接下載時會出現「複製資料」視窗：關閉後回到更新畫面，而不是整個關掉
    if (S.dialog) S.dialog.buttons = S.dialog.buttons.map((b) => (b.a === 'closeSheet' ? Object.assign({}, b, { a: 'migBack', label: '回到更新' }) : b));
    UI.renderSheet();
  };
  A.migBack = () => { S.dialog = null; UI.openSheet('migrate', S._migSp); };
  A.migGo = async () => {
    const r = R(); UI.closeSheet(); UI.toast('更新中…');
    let s;
    try { s = await r.runMigration(); } catch (e) { s = { added: 0, updated: 0, review: 0, merged: 0, errors: [e.message || String(e)] }; }
    if (!s.errors.length) { try { await r.saveConfigPatch({ schemaVersion: TM.SCHEMA_VERSION, migrationLog: ((db().config || {}).migrationLog || []).concat({ version: TM.SCHEMA_VERSION, at: new Date().toISOString(), added: s.added, updated: s.updated, review: s.review, merged: s.merged }) }); } catch (e) { s.errors.push('版本標記儲存失敗：' + (e.message || e)); } }
    UI.openSheet('migrateDone', { s }); UI.render();
  };
  UI.sheets.migrateDone = (sp) => ({ title: sp.s.errors.length ? '⚠️ 更新未完成' : '✓ 資料結構已更新', body: sumHtml(sp.s) + (sp.s.review ? '<p class="muted">需人工確認的資料，在「設定 → 資料檢查」或各地點頁可以處理。</p>' : ''),
    foot: (sp.s.review ? '<button class="btn" data-a="go" data-x="check">去確認</button>' : '') + '<button class="btn pri" style="flex:2" data-a="closeSheet">完成</button>' });

  /* ═════════ 資料檢查頁：待確認類型、系統更新、狀態說明 ═════════ */
  const baseCheck = UI.views.check;
  UI.views.check = (p) => {
    const r = baseCheck(p);
    const pend = TM.pendingTypes(db());
    const sys = Object.values(db().places).filter((x) => !x.deleted && TM.systemUpdates(S.cfg, x).length);
    const list = (arr, sub) => '<div class="list">' + arr.slice(0, 60).map((x) => '<button class="row" data-a="openPlace" data-x="' + esc(x.id) + '"><span class="body"><span class="nm">' + esc(x.name) + '</span><span class="meta">' + esc(sub(x)) + '</span></span></button>').join('') + '</div>';
    const extra = '<div data-integrity>' +
      (pend.length ? '<div class="sec"><h2>⚠️ 需要確認類型</h2><span class="muted">' + pend.length + '</span></div>' + list(pend, (x) => x.typeReview === 'maybe_product' ? '可能是商品' : '類型未確認') : '') +
      (sys.length ? '<div class="sec"><h2>系統資料有更新</h2><span class="muted">' + sys.length + '</span></div>' + list(sys, (x) => TM.systemUpdates(S.cfg, x).map((u) => u.label).join('、') + ' 有新版本') : '') +
      '<div class="sec"><h2>狀態說明</h2></div><div class="card" style="font-size:13px">' +
      '<p style="margin:0">資料結構版本：' + esc(String((db().config || {}).schemaVersion || '尚未標記')) + ' / ' + TM.SCHEMA_VERSION + '</p>' +
      '<p style="margin:6px 0 0">照片：' + TM.allPhotos(db()).length + ' 張（' + (S.assets ? '存在 Claude 帳號的檔案儲存' : '目前無法上傳：不在 Claude 中開啟') + '）</p>' +
      '<p style="margin:6px 0 0">Offline write queue 尚未完成：離線時的修改不會排隊等待上傳；寫入失敗會顯示「⚠️ 儲存失敗」並還原畫面。</p></div></div>';
    if (r && r.html) { const h = UI.header('資料檢查'); r.html = r.html.indexOf(h) === 0 ? h + extra + r.html.slice(h.length) : extra + r.html; }
    return r;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
