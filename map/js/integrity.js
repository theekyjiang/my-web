/* 我的旅行地圖 — 資料完整性（2026-11-12）
 * 1. 系統資料更新提示：內建資料（精選地點）有新版本時，只提示「我的資料 vs 系統資料」，由使用者決定；永遠不靜默覆蓋。
 * 2. 資料類型確認：待確認（pending）→ 使用者選 餐廳／商店／景點／住宿／商品／地區／其他 → confirmed。
 * 3. 地區 → 景點更正：建立獨立景點（地區保留、兩者並存）。
 * 4. 資料結構更新（遷移）：先在複本上試跑得到摘要 → 提示備份 → 使用者確認後才真的寫入。
 * 5. Photo entity：照片仍存在所屬資料中，但每張都有完整欄位（id、entityType、entityId、url、thumbnailUrl、caption、isCover、createdAt、updatedAt）。
 * 6. 匯入：預覽 → 重複偵測 → 衝突處理 → 確認；個人資料優先；任何一筆寫入失敗就整批還原（不留下一半的資料）。
 * 7. 記憶分類：下次要買／吃／喝／吃甜點、特別發現、下次記得、下次不要、上次沒做到。
 */
(function (root) {
  const TM = root.TM || (typeof require !== 'undefined' ? require('./core.js') : null);
  const now = () => new Date().toISOString();
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ═════════ 1. 系統資料更新 ═════════ */
  const SYS_FIELDS = [['address', '地址'], ['website', '網站'], ['phone', '電話'], ['coords', '座標'], ['openingHours', '營業時間'], ['businessStatus', '營業狀態']];
  const blank = (v) => v === undefined || v === null || v === '';
  const sysVal = (poi, f) => (f === 'coords' ? (typeof poi.lat === 'number' && typeof poi.lng === 'number' ? [poi.lat, poi.lng] : null) : blank(poi[f]) ? null : poi[f]);
  const myVal = (p, f) => (f === 'coords' ? (TM.hasCoords(p) ? [+p.latitude, +p.longitude] : null) : blank(p[f]) ? null : p[f]);
  const same = (a, b, f) => {
    if (f === 'coords') { if (!a || !b) return a === b; return Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5; }
    return JSON.stringify(a) === JSON.stringify(b);
  };
  function systemSnapshot(poi) { const o = {}; for (const [f] of SYS_FIELDS) { const v = sysVal(poi, f); if (v != null) o[f] = v; } return o; }
  /** 這筆「我的地點」對應的系統資料有沒有更新（只比客觀欄位；系統沒有資料＝未知，不算更新） */
  function systemUpdates(cfg, p) {
    if (!p || !p.curatedId || p.deleted) return [];
    const poi = cfg.pois && cfg.pois[p.curatedId]; if (!poi) return [];
    const ack = p.systemAck || {}; const out = [];
    for (const [f, label] of SYS_FIELDS) {
      const s = sysVal(poi, f); if (s == null) continue;
      const m = myVal(p, f); if (same(s, m, f)) continue;
      if (f in ack && same(ack[f], s, f)) continue; // 這一版系統資料已經處理過（保留我的資料）
      out.push({ field: f, label, mine: m, system: s, systemDate: (f === 'coords' && poi.verifiedAt) || poi.updatedAt || poi.sourceDate || null,
        systemSource: (f === 'coords' && poi.verifySource) || poi.source || '內建資料', previousSystem: f in ack ? ack[f] : f === 'coords' && poi.prevCoord ? poi.prevCoord : undefined });
    }
    return out;
  }
  function fmtValue(f, v) {
    if (v == null) return '（沒有資料）';
    if (f === 'coords') return (+v[0]).toFixed(5) + ', ' + (+v[1]).toFixed(5);
    if (f === 'openingHours') return TM.hoursText ? (TM.hoursText(v) || JSON.stringify(v)) : JSON.stringify(v);
    return String(v);
  }

  /* ═════════ 2. 資料類型確認 ═════════ */
  const TYPE_CHOICES = [['restaurant', '餐廳'], ['shop', '商店'], ['attraction', '景點'], ['hotel', '住宿'], ['product', '商品'], ['area', '地區'], ['other', '其他']];
  const TYPE_TARGET = { restaurant: 'restaurant', shop: 'business', attraction: 'attraction', hotel: 'hotel', area: 'area', other: 'place' };
  const isTypePending = (p) => !!p && !p.deleted && (p.typeReview === 'maybe_product' || p.typeStatus === 'pending');
  const pendingTypes = (db) => Object.values(db.places).filter(isTypePending);

  /* ═════════ 5. Photo entity ═════════ */
  const PHOTO_OWNERS = [['place', 'places'], ['visit', 'visits'], ['item', 'items'], ['business', 'businesses'], ['price', 'prices']];
  function photoEntity(ph, entityType, entityId, i) {
    const blob = (x) => '/_blob/' + x;
    const url = ph.id && !ph.url ? blob(ph.id) : ph.url || (ph.id ? blob(ph.id) : '');
    return { id: ph.id || ph.photoId || entityId + '_ph' + i, entityType, entityId, url, thumbnailUrl: ph.thumb ? blob(ph.thumb) : ph.thumbnailUrl || url, caption: ph.caption || '',
      isCover: ph.isCover != null ? !!ph.isCover : i === 0, createdAt: ph.createdAt || ph.at || null, updatedAt: ph.updatedAt || ph.createdAt || ph.at || null,
      storage: ph.id && !ph.url ? 'claude_assets' : 'url' };
  }
  function photosOf(db, entityType, entityId) {
    const coll = (PHOTO_OWNERS.find(([k]) => k === entityType) || [])[1];
    const o = coll && db[coll] && db[coll][entityId]; if (!o) return [];
    const list = (o.photos || []).map((ph, i) => photoEntity(ph, entityType, entityId, i));
    if (list.length && !list.some((x) => x.isCover)) list[0].isCover = true;
    if (list.filter((x) => x.isCover).length > 1) { let seen = false; for (const x of list) { if (x.isCover && !seen) seen = true; else x.isCover = false; } }
    return list;
  }
  function allPhotos(db) { const out = []; for (const [k, coll] of PHOTO_OWNERS) for (const o of Object.values(db[coll] || {})) if (!o.deleted && (o.photos || []).length) out.push(...photosOf(db, k, o.id)); return out; }
  const coverOf = (photos) => (photos || []).find((x) => x && x.isCover) || (photos || [])[0] || null;

  /* ═════════ 7. 記憶分類 ═════════ */
  const MEMORY_CATS = [['buy', '下次要買', '🛍️'], ['eat', '下次要吃', '🍜'], ['drink', '下次要喝', '🧋'], ['dessert', '下次要吃甜點', '🍰'], ['wow', '特別發現', '✨'], ['remind', '下次記得', '📌'], ['never', '下次不要', '❌'], ['missed', '上次沒做到', '⏳']];
  /** 一筆 item 屬於哪些記憶分類（「下次不要」和收藏是兩件事：收藏不會出現在這裡） */
  function memoryCatsOf(it) {
    const c = [];
    if (it.status === 'neverAgain') c.push('never');
    else if (it.wantAgain) c.push({ product: 'buy', food: 'eat', drink: 'drink', dessert: 'dessert', experience: 'wow' }[it.kind] || 'buy');
    if (it.kind === 'feature' || it.wow) c.push('wow');
    if (it.kind === 'reminder' || it.remind) c.push('remind');
    if (it.kind === 'missed' || it.status === 'notBought') c.push('missed');
    return [...new Set(c)];
  }
  function memoryGroups(items) {
    const g = Object.fromEntries(MEMORY_CATS.map(([k]) => [k, []]));
    for (const it of items) for (const k of memoryCatsOf(it)) g[k].push(it);
    return g;
  }
  /** 進入一個地區時的記憶：只回傳數量與分組，畫面先顯示數字，點開才看內容 */
  function memoriesIn(cfg, db, nodeId) {
    const placeIn = (pid) => { const p = db.places[pid]; return p && !p.deleted && (!nodeId || TM.evalGeoNode(cfg, p, nodeId) === TM.MATCH); };
    const items = Object.values(db.items || {}).filter((it) => !it.deleted && !it.archived && (it.placeIds || []).some(placeIn) && memoryCatsOf(it).length);
    const groups = memoryGroups(items);
    // 依 城市／地區／地點 分組（建立旅行時回顧用）
    const tree = {};
    for (const it of items) for (const pid of (it.placeIds || []).filter(placeIn)) {
      const p = db.places[pid];
      const city = (p.cityId && cfg.nodes[p.cityId]) || (p.regionId && cfg.nodes[p.regionId]) || null;
      const area = (p.tourismId && cfg.nodes[p.tourismId]) || (p.adminId && cfg.nodes[p.adminId]) || null;
      const ck = city ? city.id : '_', ak = area ? area.id : '_';
      tree[ck] = tree[ck] || { node: city, areas: {} };
      tree[ck].areas[ak] = tree[ck].areas[ak] || { node: area, places: {} };
      const pl = tree[ck].areas[ak].places[pid] = tree[ck].areas[ak].places[pid] || { place: p, items: [] };
      if (!pl.items.includes(it)) pl.items.push(it);
    }
    return { items, groups, counts: Object.fromEntries(MEMORY_CATS.map(([k]) => [k, groups[k].length])), total: items.length, tree };
  }

  /* ═════════ 6. 匯入計畫 ═════════ */
  const IMPORT_KINDS = [['business', 'businesses', '商家'], ['place', 'places', '地點'], ['trip', 'trips', '旅行'], ['visit', 'visits', '造訪'], ['item', 'items', '商品／記憶'], ['price', 'prices', '價格紀錄'], ['geo', 'geo', '地區']];
  const IGNORE = new Set(['updatedAt']);
  const diffFields = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !IGNORE.has(k) && JSON.stringify(a[k] === undefined ? null : a[k]) !== JSON.stringify(b[k] === undefined ? null : b[k]));
  const nrm = (s) => String(s || '').toLowerCase().replace(/[\s・·\-_.()（）「」]/g, '');
  /** 匯入預覽：每一筆是 新增／相同（略過）／衝突（同 id 內容不同）／可能重複（不同 id 但像同一筆）／錯誤 */
  function planImport(cfg, db, data) {
    const plan = { entries: [], errors: (data.errors || []).slice(), warnings: (data.warnings || []).slice(), counts: {}, kind: data.kind || 'json', exportedAt: data.exportedAt || null, hasConfig: !!data.config, config: data.config || null };
    const fileIds = {}; for (const [k, coll] of IMPORT_KINDS) fileIds[k] = new Set((data[coll] || []).filter((x) => x && x.id).map((x) => x.id));
    const fake = TM.createRepo(TM.memoryBackend(), { places: Object.assign({}, db.places), visits: {}, trips: {}, geo: {}, items: {}, prices: {}, businesses: {}, config: db.config });
    for (const [k, coll, label] of IMPORT_KINDS) {
      const c = plan.counts[k] = { label, add: 0, same: 0, conflict: 0, duplicate: 0, error: 0 };
      (data[coll] || []).forEach((rec, i) => {
        const err = (m) => { plan.errors.push(label + ' 第 ' + (i + 1) + ' 筆：' + m); c.error++; };
        if (!rec || typeof rec !== 'object') return err('格式錯誤');
        const name = rec.name || rec.title || '';
        if (['business', 'place', 'item'].includes(k) && !String(name).trim()) return err('缺少名稱');
        if (k === 'visit' && !rec.placeId) return err('造訪沒有對應的地點');
        if (k === 'price' && !rec.itemId) return err('價格紀錄沒有對應的商品');
        if (k === 'visit' && !fileIds.place.has(rec.placeId) && !db.places[rec.placeId]) return err('找不到造訪的地點（' + rec.placeId + '）');
        if (k === 'price' && !fileIds.item.has(rec.itemId) && !(db.items || {})[rec.itemId]) return err('找不到價格紀錄的商品（' + rec.itemId + '）');
        if (k === 'place' && rec.latitude != null && rec.latitude !== '' && (isNaN(+rec.latitude) || Math.abs(+rec.latitude) > 90)) plan.warnings.push(name + '：緯度格式錯誤，將略過座標');
        const mine = rec.id && (db[coll] || {})[rec.id];
        const key = k + ':' + (rec.id || 'n' + i);
        if (mine && !mine.deleted) {
          const fields = diffFields(mine, rec);
          if (!fields.length) { c.same++; plan.entries.push({ key, kind: k, status: 'same', rec, mine }); return; }
          c.conflict++; plan.entries.push({ key, kind: k, status: 'conflict', rec, mine, fields, choice: 'mine' }); return;
        }
        let match = null, reasons = [];
        if (k === 'place') { const d = fake.findDuplicates(rec); if (d.length && d[0].score >= 1.2) { match = d[0].place; reasons = d[0].reasons; } }
        if (k === 'business') { match = Object.values(db.businesses || {}).find((b) => !b.deleted && nrm(b.name) === nrm(rec.name)) || null; if (match) reasons = ['同名商家']; }
        if (k === 'item') { match = Object.values(db.items || {}).find((it) => !it.deleted && nrm(it.name) === nrm(rec.name) && nrm(it.brand) === nrm(rec.brand) && nrm(it.variant) === nrm(rec.variant) && (it.kind || 'product') === (rec.kind || 'product')) || null; if (match) reasons = ['同名同品牌']; }
        if (match) { c.duplicate++; plan.entries.push({ key, kind: k, status: 'duplicate', rec, mine: match, reasons, fields: diffFields(match, rec).filter((f) => f !== 'id' && f !== 'createdAt'), choice: 'existing' }); return; }
        c.add++; plan.entries.push({ key, kind: k, status: 'add', rec });
      });
    }
    return plan;
  }

  /* ═════════ Repo 擴充 ═════════ */
  const base = TM.createRepo;
  TM.createRepo = function (backend, initial) {
    const repo = base(backend, initial);
    const db = repo.db;
    for (const k of ['items', 'prices', 'businesses']) if (!db[k]) db[k] = {};

    /* 座標來源：使用者自己改座標 → 記成「使用者選擇」 */
    const baseUpd = repo.updatePlace;
    repo.updatePlace = async (id, patch) => {
      const cur = db.places[id];
      if (cur && patch && !('coordinateSource' in patch) && (('latitude' in patch && +patch.latitude !== +cur.latitude) || ('longitude' in patch && +patch.longitude !== +cur.longitude)))
        patch = Object.assign({}, patch, { coordinateSource: patch.latitude == null || patch.latitude === '' ? null : 'user' });
      return baseUpd(id, patch);
    };
    const baseConvert = repo.convertPlace;
    if (baseConvert) repo.convertPlace = async (placeId, target, opt) => {
      const r = await baseConvert(placeId, target, opt);
      const p = db.places[placeId];
      if (p && !p.deleted && p.typeStatus !== 'confirmed') await repo.save('place', Object.assign({}, p, { typeStatus: 'confirmed', typeConfirmedAs: target, typeConfirmedAt: now() }));
      return r;
    };

    /* 購買紀錄編輯：一律 UPDATE 原本那一筆（id 不變），日期以使用者這次改的為準，換店家時重算商家／分店關聯 */
    const baseUpdPrice = repo.updatePrice;
    repo.updatePrice = async (id, patch) => {
      const cur = db.prices[id];
      if (!cur) throw new Error('找不到這筆購買紀錄（' + id + '），沒有寫入任何資料');
      const d = Object.assign({}, patch || {}); delete d.id; delete d.createdAt;
      if ('itemId' in d && d.itemId !== cur.itemId && !db.items[d.itemId]) throw new Error('找不到要改成的商品');
      const curDate = cur.purchaseDate || cur.date || null;
      if ('date' in d || 'purchaseDate' in d) {
        const changedDate = 'date' in d && (d.date || null) !== (cur.date || null) ? d.date : 'purchaseDate' in d && (d.purchaseDate || null) !== (cur.purchaseDate || null) ? d.purchaseDate : (d.date || d.purchaseDate || curDate);
        d.date = d.purchaseDate = changedDate || null;
      }
      if ('placeId' in d && (d.placeId || null) !== (cur.placeId || null)) {
        const pl = d.placeId && db.places[d.placeId];
        d.businessId = pl && pl.businessId ? pl.businessId : null; d.branchId = pl && pl.businessId ? pl.id : null;
      }
      await baseUpdPrice(id, d);
      return db.prices[id];
    };

    /* 1. 系統資料更新 */
    const basePoi = repo.placeFromPoi;
    repo.placeFromPoi = async (poiId) => {
      const had = Object.values(db.places).find((x) => x.curatedId === poiId && !x.deleted);
      const p = await basePoi(poiId); if (had) return p;
      const poi = repo.config().pois[poiId];
      return repo.save('place', Object.assign({}, db.places[p.id], { systemAck: systemSnapshot(poi), coordinateSource: 'system' }));
    };
    repo.systemUpdates = (placeId) => systemUpdates(repo.config(), db.places[placeId]);
    /** choice：'system' 採用系統資料／'mine' 保留我的資料。兩者都記錄在 systemUpdateLog，之後同一版系統資料不再提示 */
    repo.resolveSystemUpdate = async (placeId, field, choice) => {
      const p = db.places[placeId]; if (!p) throw new Error('找不到地點');
      const u = systemUpdates(repo.config(), p).find((x) => x.field === field); if (!u) return p;
      if (!['system', 'mine'].includes(choice)) throw new Error('未知的選擇');
      const patch = { systemAck: Object.assign({}, p.systemAck || {}, { [field]: u.system }),
        systemUpdateLog: (p.systemUpdateLog || []).concat({ field, mine: u.mine, system: u.system, choice, systemDate: u.systemDate, at: now() }) };
      if (choice === 'system') {
        if (field === 'coords') Object.assign(patch, { latitude: u.system[0], longitude: u.system[1], coordinateSource: 'system' });
        else patch[field] = u.system;
      }
      return repo.save('place', Object.assign({}, p, patch));
    };

    /* 2. 資料類型確認 */
    repo.confirmType = async (placeId, choice) => {
      const p = db.places[placeId]; if (!p) throw new Error('找不到地點');
      if (!TYPE_CHOICES.some(([k]) => k === choice)) throw new Error('未知的類型');
      if (choice === 'product') return { needsConvert: true };
      if (choice === 'area') await repo.updatePlace(placeId, { entityType: 'area', typeReview: null });
      else await repo.convertPlace(placeId, TYPE_TARGET[choice]);
      return { place: await repo.markTypeConfirmed(placeId, choice) };
    };
    repo.markTypeConfirmed = async (placeId, choice) => {
      const p = db.places[placeId]; if (!p) return null;
      return repo.save('place', Object.assign({}, p, { typeStatus: 'confirmed', typeConfirmedAs: choice, typeConfirmedAt: now(), typeReview: p.typeReview === 'converted_keep' ? p.typeReview : null }));
    };

    /* 3. 地區 → 景點（地區保留，兩者並存） */
    repo.areaCorrections = (nodeId) => Object.values(db.places).filter((p) => !p.deleted && p.relatedAreaId === nodeId);
    repo.attractionFromArea = async (nodeId, opt) => {
      opt = opt || {};
      const cfg = repo.config(); const n = cfg.nodes[nodeId]; if (!n) throw new Error('找不到地區');
      const name = String(opt.name || n.name).trim(); if (!name) throw new Error('需要名稱');
      const have = repo.areaCorrections(nodeId).find((p) => TM.placeNameKey ? TM.placeNameKey(p.name) === TM.placeNameKey(name) : p.name === name);
      if (have) return { place: have, existed: true };
      const g = TM.geoFieldsFromNode(cfg, nodeId);
      const hasC = typeof n.lat === 'number' && typeof n.lng === 'number';
      const place = await repo.createPlace(Object.assign(g, { name, category: 'sight', entityType: 'attraction', relatedAreaId: nodeId, areaCorrection: opt.mode === 'convert' ? 'convert' : 'create',
        latitude: hasC ? n.lat : null, longitude: hasC ? n.lng : null, locationPrecision: hasC ? 'approximate' : 'district', coordinateSource: hasC ? 'area_representative' : null,
        sourceType: 'manual', sourceProvider: '由地區「' + n.name + '」更正建立', typeStatus: 'confirmed', typeConfirmedAs: 'attraction', typeConfirmedAt: now() }));
      return { place };
    };

    /* 4. 資料結構更新：先在複本試跑 */
    repo.migrationPreview = async () => {
      const copy = clone(Object.assign({}, db));
      const r2 = TM.createRepo(TM.memoryBackend(), copy);
      let res = {}, error = null;
      try { res = r2.migrateEntities ? await r2.migrateEntities() : {}; await r2.normalizePhotos(); } catch (e) { error = e.message || String(e); }
      return summarizeMigration(db, r2.db, res, error);
    };
    repo.runMigration = async () => {
      let res = {}, error = null; const before = clone(Object.assign({}, db, { config: db.config }));
      try { res = repo.migrateEntities ? await repo.migrateEntities() : {}; await repo.normalizePhotos(); } catch (e) { error = e.message || String(e); }
      return summarizeMigration(before, db, res, error);
    };
    function summarizeMigration(a, b, res, error) {
      const s = { added: 0, updated: 0, review: (res.review || 0) + (res.needsProduct || 0), merged: Math.max(0, (res.branches || 0) - (res.businesses || 0)), errors: error ? [error] : [], detail: res, byKind: {} };
      for (const [k, coll] of IMPORT_KINDS) {
        const A0 = a[coll] || {}, B0 = b[coll] || {}; let add = 0, upd = 0;
        for (const id of Object.keys(B0)) { if (!A0[id]) add++; else if (diffFields(A0[id], B0[id]).length) upd++; }
        s.added += add; s.updated += upd; if (add || upd) s.byKind[k] = { add, upd };
      }
      s.changes = s.added + s.updated;
      return s;
    }

    /* 5. 照片：補齊 Photo 欄位（不搬家、不改網址） */
    repo.normalizePhotos = async () => {
      let n = 0;
      for (const [k, coll] of PHOTO_OWNERS) for (const o of Object.values(db[coll] || {})) {
        if (!(o.photos || []).length) continue;
        const ents = photosOf(db, k, o.id);
        const need = o.photos.some((ph, i) => ph.entityType !== k || ph.entityId !== o.id || ph.createdAt === undefined || ph.isCover === undefined || ph.caption === undefined || (ph.isCover !== ents[i].isCover));
        if (!need) continue;
        const photos = o.photos.map((ph, i) => Object.assign({}, ph, { entityType: k, entityId: o.id, caption: ents[i].caption, isCover: ents[i].isCover, createdAt: ents[i].createdAt, updatedAt: ents[i].updatedAt }));
        await repo.save(k, Object.assign({}, o, { photos })); n++;
      }
      return n;
    };
    const photoOwner = (kind, id) => { const coll = (PHOTO_OWNERS.find(([k]) => k === kind) || [])[1]; const o = coll && db[coll][id]; if (!o) throw new Error('找不到照片所屬的資料'); return o; };
    repo.setPhotoCover = async (kind, id, photoId) => {
      const o = photoOwner(kind, id); const ents = photosOf(db, kind, id);
      if (!ents.some((x) => x.id === photoId)) throw new Error('找不到照片');
      return repo.save(kind, Object.assign({}, o, { photos: o.photos.map((ph, i) => Object.assign({}, ph, { isCover: ents[i].id === photoId, updatedAt: ents[i].id === photoId ? now() : ph.updatedAt || ents[i].updatedAt })) }));
    };
    repo.setPhotoCaption = async (kind, id, photoId, caption) => {
      const o = photoOwner(kind, id); const ents = photosOf(db, kind, id);
      const i = ents.findIndex((x) => x.id === photoId); if (i < 0) throw new Error('找不到照片');
      const photos = o.photos.slice(); photos[i] = Object.assign({}, photos[i], { caption: String(caption || '').trim(), updatedAt: now() });
      return repo.save(kind, Object.assign({}, o, { photos }));
    };
    repo.removePhoto = async (kind, id, photoId) => {
      const o = photoOwner(kind, id); const ents = photosOf(db, kind, id);
      const i = ents.findIndex((x) => x.id === photoId); if (i < 0) throw new Error('找不到照片');
      const wasCover = ents[i].isCover; const photos = o.photos.filter((_, j) => j !== i);
      if (wasCover && photos.length) photos[0] = Object.assign({}, photos[0], { isCover: true });
      return repo.save(kind, Object.assign({}, o, { photos }));
    };

    /* 6. 匯入：全部成功才算數；中途失敗 → 還原成匯入前 */
    repo.planImport = (data) => planImport(repo.config(), db, data);
    repo.applyImport = async (plan, opt) => {
      opt = opt || {};
      const idMap = {}; const res = { added: 0, kept: 0, replaced: 0, linked: 0, skipped: 0, same: 0, dropped: [] };
      for (const e of plan.entries) {
        if (e.status === 'duplicate') {
          if (e.choice === 'existing') { idMap[e.kind + ':' + e.rec.id] = e.mine.id; res.linked++; }
          else if (e.choice === 'skip') { idMap[e.kind + ':' + e.rec.id] = null; res.skipped++; }
        }
      }
      const coll = Object.fromEntries(IMPORT_KINDS.map(([k, c]) => [k, c]));
      const mapId = (kind, id) => { if (!id) return id; const k = kind + ':' + id; return k in idMap ? idMap[k] : id; };
      const writes = [];
      for (const e of plan.entries) {
        if (e.status === 'same') { res.same++; continue; }
        if (e.status === 'conflict' && e.choice !== 'theirs') { res.kept++; continue; }
        if (e.status === 'duplicate' && e.choice !== 'new') continue;
        const r = clone(e.rec);
        if (e.status === 'duplicate' && e.choice === 'new' && r.id && db[coll[e.kind]][r.id]) r.id = TM.uid(e.kind[0]);
        // 關聯：指到「使用現有」的資料
        if (r.placeId) r.placeId = mapId('place', r.placeId);
        if (r.branchId) r.branchId = mapId('place', r.branchId);
        if (r.businessId) r.businessId = mapId('business', r.businessId);
        if (r.itemId) r.itemId = mapId('item', r.itemId);
        if (r.tripId) r.tripId = mapId('trip', r.tripId);
        if (Array.isArray(r.placeIds)) r.placeIds = [...new Set(r.placeIds.map((x) => mapId('place', x)).filter(Boolean))];
        if ((e.kind === 'visit' && !r.placeId) || (e.kind === 'price' && !r.itemId)) { res.dropped.push((e.kind === 'visit' ? '造訪' : '價格') + '：對應的資料被略過'); continue; }
        if (e.kind === 'place' && r.latitude != null && r.latitude !== '' && (isNaN(+r.latitude) || Math.abs(+r.latitude) > 90)) { r.latitude = null; r.longitude = null; }
        if (!r.id) r.id = TM.uid(e.kind[0]);
        if (e.status === 'conflict') { Object.assign(r, { importedFrom: { at: now(), replaced: e.fields } }); res.replaced++; } else res.added++;
        if (!r.createdAt) r.createdAt = now();
        writes.push([e.kind, r]);
      }
      // 寫入前備份目前狀態；任何一筆失敗就整批還原
      const before = {}; for (const [k, r] of writes) before[k + ':' + r.id] = db[coll[k]][r.id] ? clone(db[coll[k]][r.id]) : null;
      const done = [];
      try {
        if (opt.config && plan.config) { before['config'] = clone(db.config || {}); await repo.save('config', Object.assign({}, plan.config, { id: 'config' })); done.push(['config', 'config']); }
        for (const [k, r] of writes) { if (opt.failAt === done.length) throw new Error('模擬寫入失敗'); await repo.save(k, r); done.push([k, r.id]); }
      } catch (e) {
        const rollbackErrors = [];
        for (const [k, id] of done.reverse()) {
          try {
            if (k === 'config') await repo.save('config', before.config);
            else if (before[k + ':' + id]) await repo.save(k, before[k + ':' + id]); else await repo.remove(k, id);
          } catch (e2) { rollbackErrors.push(k + ':' + id); }
        }
        const err = new Error('匯入失敗（' + (e.message || e) + '）。' + (rollbackErrors.length ? '有 ' + rollbackErrors.length + ' 筆無法還原，請用備份還原。' : '已還原，沒有留下任何一半的資料。'));
        err.rolledBack = !rollbackErrors.length; throw err;
      }
      return res;
    };
    return repo;
  };

  Object.assign(TM, { SYS_FIELDS, systemSnapshot, systemUpdates, fmtSysValue: fmtValue, TYPE_CHOICES, isTypePending, pendingTypes, photoEntity, photosOf, allPhotos, coverOf,
    MEMORY_CATS, memoryCatsOf, memoryGroups, memoriesIn, IMPORT_KINDS, planImport, SCHEMA_VERSION: 3 });
  if (typeof module !== 'undefined') module.exports = TM;
})(typeof globalThis !== 'undefined' ? globalThis : window);
