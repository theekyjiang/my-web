/* 我的旅行地圖 — 實體類型（Entity Type）與商家／分店／商品關聯
 * 每個可搜尋的對象都有明確類型：國家、城市、行政區、地區、商圈、夜市、景點、商家、分店、餐廳、住宿、百貨／購物中心、市場、交通設施、商品、其他。
 * 類型不同就是不同的資料：可以互相關聯（位於、屬於、附近、販售），但不合併、不互相取代。
 *
 * 儲存方式：
 *   Business（商家／品牌）→ db.businesses
 *   Branch（分店＝實際店址）→ db.places，帶 businessId
 *   Product（商品）→ db.items，帶 businessId（brand 字串保留給舊資料）
 *   PriceRecord → db.prices（placeId＝在哪一間分店買的）
 *   Visit → db.visits（placeId＝分店或地點；businessId／branchId 自動帶入）
 * 外部來源：sourceType（builtin／external／user_created／imported／verified）、sourceName、sourceId、sourceUrl、lastVerifiedAt、
 *   sourceData（原始外部資料，永遠保留）＋ userOverrides（使用者改過的欄位，重新同步時不覆蓋）。
 */
(function (root) {
  const TM = root.TM || (typeof require !== 'undefined' ? require('./core.js') : null);

  const ENTITY_LABEL = { country: '國家', city: '城市', district: '行政區', area: '地區', shopping_district: '商圈', night_market: '夜市', attraction: '景點', business: '商家', branch: '分店',
    restaurant: '餐廳', hotel: '住宿', shopping_mall: '百貨／購物中心', market: '市場', transport: '交通設施', product: '商品', place: '其他' };
  const ENTITY_ORDER = Object.keys(ENTITY_LABEL);
  /** 使用者可以選的類型（建立／轉換時） */
  const PICKABLE = ['business', 'restaurant', 'attraction', 'hotel', 'shopping_mall', 'market', 'transport', 'shopping_district', 'night_market', 'place'];
  const SOURCE_TYPE_LABEL = { builtin: '內建資料', external: '外部搜尋', user_created: '我建立的', imported: '匯入（地圖連結／檔案）', verified: '已查證' };

  const POI_ENTITY = { temple: 'attraction', shrine: 'attraction', street: 'attraction', shopping_street: 'attraction', landmark: 'attraction', park: 'attraction', museum: 'attraction', observation: 'attraction',
    castle: 'attraction', nature: 'attraction', aquarium: 'attraction', theme_park: 'attraction', attraction: 'attraction', market: 'market', restaurant: 'restaurant', cafe: 'restaurant',
    mall: 'shopping_mall', department_store: 'shopping_mall', outlet: 'shopping_mall', station: 'transport', airport: 'transport', pier: 'transport', hotel: 'hotel', night_market: 'night_market', shop: 'business' };
  const CAT_ENTITY = { food: 'restaurant', shop: 'business', stay: 'hotel', sight: 'attraction', exp: 'attraction', move: 'transport', other: 'place' };
  const ENTITY_CAT = { business: 'shop', branch: 'shop', restaurant: 'food', hotel: 'stay', attraction: 'sight', transport: 'move', shopping_mall: 'shop', market: 'shop', shopping_district: 'shop', night_market: 'food', place: 'other' };

  function entityOfNode(n) {
    if (!n) return 'place';
    if (n.level === 'poi') return POI_ENTITY[n.type] || 'attraction';
    if (n.level === 'country') return 'country';
    if (n.level === 'region' || n.level === 'city') return 'city';
    if (n.level === 'admin') return 'district';
    if (n.type === 'night_market') return 'night_market';
    if (n.type === 'area') return 'area';
    return 'shopping_district';
  }
  function entityOfPlace(p) {
    if (!p) return 'place';
    if (p.entityType) return p.entityType;
    if (p.businessId) return 'branch';
    const sub = String(p.subcategory || '');
    if (/市場/.test(sub)) return 'market';
    if (/百貨|購物中心|outlet|mall/i.test(sub)) return 'shopping_mall';
    return CAT_ENTITY[p.category] || 'place';
  }
  const label = (t) => ENTITY_LABEL[t] || '其他';

  const norm = (s) => String(s == null ? '' : s).normalize('NFKC').toLowerCase().replace(/[\s　・·\-_'’.,，、()（）「」]/g, '');
  /** 「永德堂 台中店」「永德堂・公益店」→ 品牌名「永德堂」 */
  function brandFromName(name) {
    const s = String(name || '').trim();
    const m = s.match(/^(.+?)[\s　・·\-]*(?:[^\s　・·\-]{1,6}(?:店|分店|門市|本店|總店|旗艦店))$/);
    return m && m[1].length >= 2 ? m[1].trim() : s;
  }
  /** 名稱看起來像商品（「永德堂薏仁牛奶」）：已知商家名稱開頭＋商品字尾 */
  const PRODUCT_RX = /(牛奶|奶茶|鮮奶|豆花|豆漿|蛋糕|麵包|吐司|餅乾?|酥|糖|糕|冰淇淋|冰棒|雪花冰|剉冰|茶|咖啡|拿鐵|果汁|醬|禮盒|飲料|布丁|巧克力|饅頭|包子|便當|口味|罐|瓶|盒)$/;
  function productHint(name, businesses) {
    const n = norm(name);
    for (const b of businesses) {
      const bn = norm(b.name);
      if (bn.length >= 2 && n.startsWith(bn) && n.length > bn.length + 1 && PRODUCT_RX.test(String(name).trim())) return { business: b, productName: String(name).trim().slice(b.name.trim().length).replace(/^[\s　・·]+/, '') };
    }
    return null;
  }

  function km(a, b) { const r = Math.PI / 180; const x = (b.longitude - a.longitude) * r * Math.cos(((a.latitude + b.latitude) / 2) * r), y = (b.latitude - a.latitude) * r; return Math.sqrt(x * x + y * y) * 6371; }
  const hasLL = (p) => p && typeof p.latitude === 'number' && typeof p.longitude === 'number';

  /** 外部結果統一格式：外部服務拿得到什麼就帶什麼，拿不到就留空（不猜） */
  function normalizeExternal(x) {
    const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
    return { name: String(x.name || '').trim(), officialName: x.officialName || x.name || '', type: x.type || (x.category === 'food' ? 'restaurant' : x.category === 'shop' ? 'business' : x.category === 'stay' ? 'hotel' : x.category === 'sight' ? 'attraction' : 'place'),
      address: x.address || '', country: x.country || '', city: x.city || '', district: x.district || '', latitude: num(x.lat != null ? x.lat : x.latitude), longitude: num(x.lng != null ? x.lng : x.longitude),
      phone: x.phone || '', website: x.website || '', openingHours: x.openingHours || null, rating: num(x.rating), photo: x.photo || null, category: x.category || null,
      source: x.source || x.adapterLabel || '外部搜尋', sourceType: x.sourceType || 'external', sourceId: x.sourceId || null, sourceUrl: x.sourceUrl || null, lastVerifiedAt: x.lastVerifiedAt || x.searchedAt || new Date().toISOString().slice(0, 10) };
  }

  /** 重複偵測：sourceId → 座標＋名稱 → 名稱＋地址；也會比對內建景點 */
  function findExisting(cfg, db, x) {
    const n = norm(x.name);
    const out = [];
    const sim = (a, b) => (TM.similarity ? TM.similarity(a, b) : norm(a) === norm(b) ? 1 : 0);
    for (const p of Object.values(db.places || {})) {
      if (p.deleted) continue;
      if (x.sourceId && p.sourceId && p.sourceId === x.sourceId) { out.push({ kind: 'place', entity: p, reason: '同一個外部來源 ID', score: 100 }); continue; }
      const s = Math.max(sim(x.name, p.name), p.businessId && db.businesses[p.businessId] ? sim(x.name, db.businesses[p.businessId].name) : 0);
      if (s < 0.6) continue;
      if (hasLL(x) && hasLL(p) && km(x, p) < 0.08) out.push({ kind: 'place', entity: p, reason: '名稱相似、位置在 80 公尺內', score: 80 + s * 10 });
      else if (x.address && p.address && sim(x.address, p.address) > 0.7) out.push({ kind: 'place', entity: p, reason: '名稱與地址相同', score: 75 + s * 10 });
      else if (!hasLL(x) && !x.address && norm(p.name) === n) out.push({ kind: 'place', entity: p, reason: '名稱相同', score: 60 });
    }
    for (const b of Object.values(db.businesses || {})) {
      if (b.deleted) continue;
      if (x.sourceId && b.sourceId === x.sourceId) out.push({ kind: 'business', entity: b, reason: '同一個外部來源 ID', score: 100 });
    }
    for (const poi of Object.values((cfg && cfg.pois) || {})) {
      if (norm(poi.name) !== n && !(poi.aliases || []).some((a) => norm(a) === n) && norm(poi.en || '') !== n) continue;
      if (hasLL(x) && km(x, { latitude: poi.lat, longitude: poi.lng }) > 0.4) continue;
      out.push({ kind: 'poi', entity: poi, reason: '內建資料已有這個地點', score: 70 });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /* ── Repo 擴充 ── */
  const baseCreate = TM.createRepo;
  TM.createRepo = function (backend, initial) {
    const repo = baseCreate(backend, initial);
    const db = repo.db;
    if (!db.businesses) db.businesses = {};
    const now = () => new Date().toISOString();
    const uid = (p) => (TM.uid ? TM.uid(p) : p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));

    const baseUpdatePlace = repo.updatePlace;
    /** 使用者修改外部帶入的欄位 → 記在 userOverrides（sourceData 不動） */
    repo.updatePlace = async (id, patch) => {
      const cur = db.places[id];
      if (cur && cur.sourceData) {
        const ov = Object.assign({}, cur.userOverrides || {});
        for (const k of ['name', 'address', 'latitude', 'longitude', 'phone', 'website', 'openingHours', 'adminId', 'cityId', 'entityType', 'category']) if (k in patch && JSON.stringify(patch[k]) !== JSON.stringify(cur[k])) ov[k] = now().slice(0, 10);
        patch = Object.assign({}, patch, { userOverrides: ov });
      }
      return baseUpdatePlace(id, patch);
    };
    /** 外部資料只能更新／建議這些「客觀欄位」；名稱、我的評分、標籤、照片、筆記、造訪、收藏、想去、再訪、回憶、商品、價格一律不碰 */
    const SYNC_FIELDS = ['address', 'phone', 'website', 'openingHours', 'latitude', 'longitude', 'businessStatus'];
    TM.SYNC_FIELDS = SYNC_FIELDS;
    /** 比較：列出外部資料和目前資料不同的欄位（不寫入） */
    repo.compareWithSource = (id, fresh) => {
      const p = db.places[id]; if (!p) return [];
      const x = Object.assign(normalizeExternal(fresh), fresh.businessStatus ? { businessStatus: fresh.businessStatus } : {}); const ov = p.userOverrides || {};
      return SYNC_FIELDS.filter((k) => x[k] != null && x[k] !== '' && JSON.stringify(x[k]) !== JSON.stringify(p[k])).map((k) => ({ field: k, mine: p[k], source: x[k], overridden: !!ov[k] }));
    };
    /** 套用：只更新我沒改過的客觀欄位；我改過的只留在「建議」裡 */

    const baseAddVisit = repo.addVisit;
    repo.addVisit = async (placeId, input) => {
      const p = db.places[placeId];
      const extra = p && p.businessId ? { businessId: p.businessId, branchId: p.id } : {};
      return baseAddVisit(placeId, Object.assign({}, input || {}, extra));
    };

    /* 商家（品牌） */
    repo.findBusiness = (name) => { const n = norm(brandFromName(name)); return Object.values(db.businesses).find((b) => !b.deleted && (norm(b.name) === n || (b.aliases || []).some((a) => norm(a) === n))) || null; };
    repo.createBusiness = async (input) => {
      const name = String((input && input.name) || '').trim(); if (!name) throw new Error('需要名稱');
      const have = repo.findBusiness(name); if (have) return have;
      const b = Object.assign({ id: uid('b'), name, aliases: [], category: 'shop', description: '', website: '', photos: [], sourceType: 'user_created', sourceName: '', sourceId: null, sourceUrl: null, lastVerifiedAt: null, createdAt: now() }, input, { name });
      return repo.save('business', b);
    };
    repo.updateBusiness = async (id, patch) => repo.save('business', Object.assign({}, db.businesses[id], patch, { updatedAt: now() }));
    repo.branchesOf = (bid) => Object.values(db.places).filter((p) => !p.deleted && p.businessId === bid);
    repo.productsOf = (bid) => { const br = new Set(repo.branchesOf(bid).map((p) => p.id)); return Object.values(db.items).filter((it) => !it.deleted && (it.businessId === bid || (it.placeIds || []).some((x) => br.has(x)))); };
    /** 地點 → 成為某商家的分店（沒有商家就用名稱建立） */
    repo.attachToBusiness = async (placeId, businessId) => {
      const p = db.places[placeId]; if (!p) throw new Error('找不到地點');
      let bid = businessId;
      if (!bid) { const b = await repo.createBusiness({ name: p.brand || brandFromName(p.name), category: p.category || 'shop', sourceType: p.sourceType || 'user_created' }); bid = b.id; }
      await baseUpdatePlace(placeId, { businessId: bid, entityType: 'branch' });
      for (const v of Object.values(db.visits)) if (v.placeId === placeId && !v.businessId) await repo.save('visit', Object.assign({}, v, { businessId: bid, branchId: placeId }));
      for (const it of Object.values(db.items)) if ((it.placeIds || []).includes(placeId) && !it.businessId) await repo.save('item', Object.assign({}, it, { businessId: bid, brand: it.brand || db.businesses[bid].name }));
      return db.businesses[bid];
    };
    repo.addBranch = async (bid, input) => {
      const b = db.businesses[bid]; if (!b) throw new Error('找不到商家');
      return repo.createPlace(Object.assign({ name: b.name, category: b.category || 'shop', brand: b.name, sourceType: 'user_created' }, input, { businessId: bid, entityType: 'branch' }));
    };
    /** 從分店新增商品：商家、分店、購買地點自動帶入 */
    repo.addProductAt = async (placeId, name, extra) => {
      const p = db.places[placeId]; const bid = p && p.businessId;
      const brand = bid && db.businesses[bid] ? db.businesses[bid].name : (p && p.brand) || '';
      let nm2 = String(name || '').trim(); if (brand && nm2.startsWith(brand) && nm2.length > brand.length) nm2 = nm2.slice(brand.length).trim();
      const have = Object.values(db.items).find((it) => !it.deleted && norm(it.name) === norm(nm2) && ((bid && it.businessId === bid) || norm(it.brand) === norm(brand)));
      if (have) { if (placeId && !(have.placeIds || []).includes(placeId)) await repo.updateItem(have.id, { placeIds: (have.placeIds || []).concat(placeId) }); return db.items[have.id]; }
      return repo.createItem(Object.assign({ kind: 'product', name: nm2, brand, businessId: bid || null, placeIds: placeId ? [placeId] : [] }, extra || {}));
    };
    /** 商品的販售店：商家所有分店＋買過的店 */
    repo.storesOfItem = (itemId) => {
      const it = db.items[itemId]; if (!it) return [];
      const ids = new Set(it.placeIds || []);
      for (const r of Object.values(db.prices)) if (r.itemId === itemId && r.placeId) ids.add(r.placeId);
      if (it.businessId) for (const p of repo.branchesOf(it.businessId)) ids.add(p.id);
      return [...ids].map((id) => db.places[id]).filter((p) => p && !p.deleted);
    };

    /* 外部結果 → 我的資料（先預覽，使用者確認才寫入；重複就回傳已有的那筆） */
    repo.addFromExternal = async (raw, opt) => {
      opt = opt || {};
      const cfg = repo.config(); const x = normalizeExternal(raw);
      if (!x.name) throw new Error('外部結果沒有名稱');
      if (!opt.force) { const d = findExisting(cfg, db, x); if (d.length) return { existed: true, match: d[0] }; }
      const geo = TM.placeFromExternal ? TM.placeFromExternal(cfg, Object.assign({}, raw, { lat: x.latitude, lng: x.longitude, address: x.address })) : {};
      const type = opt.type || x.type || 'place';
      const base = Object.assign({}, geo, { name: x.name, category: ENTITY_CAT[type] || geo.category || 'other', address: x.address, latitude: x.latitude, longitude: x.longitude, phone: x.phone, website: x.website,
        openingHours: x.openingHours || null, photos: x.photo ? [typeof x.photo === 'string' ? { url: x.photo } : x.photo] : [], externalRating: x.rating, officialName: x.officialName,
        sourceType: x.sourceType, sourceName: x.source, sourceId: x.sourceId, sourceUrl: x.sourceUrl, lastVerifiedAt: x.lastVerifiedAt, sourceData: x, userOverrides: {}, source: x.source,
        entityType: type === 'business' || type === 'restaurant' ? 'branch' : type });
      let business = null;
      if (type === 'business' || type === 'restaurant') business = await repo.createBusiness({ name: brandFromName(x.name), category: ENTITY_CAT[type], kind: type, sourceType: x.sourceType, sourceName: x.source, website: x.website });
      const place = await repo.createPlace(Object.assign(base, business ? { businessId: business.id, brand: business.name } : {}));
      return { existed: false, place, business };
    };
    /** 手動建立（真的找不到時）：名稱、類型、位置就好 */
    repo.createManual = async (input) => {
      const type = input.type || 'place';
      const g = input.nodeId ? TM.geoFieldsFromNode(repo.config(), input.nodeId) : {};
      const base = Object.assign(g, { name: input.name, category: ENTITY_CAT[type] || 'other', entityType: type === 'business' || type === 'restaurant' ? 'branch' : type, sourceType: 'user_created', latitude: input.lat != null ? input.lat : null, longitude: input.lng != null ? input.lng : null });
      if (type === 'business' || type === 'restaurant') { const b = await repo.createBusiness({ name: brandFromName(input.name), category: ENTITY_CAT[type], kind: type }); return { place: await repo.createPlace(Object.assign(base, { businessId: b.id, brand: b.name })), business: b }; }
      return { place: await repo.createPlace(base) };
    };

    /* 資料類型轉換：原本的造訪／收藏／價格紀錄都保留 */
    repo.convertPlace = async (placeId, target, opt) => {
      opt = opt || {};
      const p = db.places[placeId]; if (!p) throw new Error('找不到地點');
      if (target !== 'product') {
        const patch = { entityType: target === 'business' || target === 'restaurant' ? 'branch' : target, category: ENTITY_CAT[target] || p.category, typeReview: null };
        await baseUpdatePlace(placeId, patch);
        if ((target === 'business' || target === 'restaurant') && !p.businessId) await repo.attachToBusiness(placeId, null);
        return { place: db.places[placeId] };
      }
      // → 商品：找出（或建立）所屬商家與一間分店，造訪與價格改連到那間分店，原地點保留為「已轉換」
      const hint = productHint(p.name, Object.values(db.businesses).filter((b) => !b.deleted)) || (opt.businessName ? { business: repo.findBusiness(opt.businessName), productName: p.name.replace(opt.businessName, '').trim() } : null);
      let b = hint && hint.business; if (!b && opt.businessName) b = await repo.createBusiness({ name: opt.businessName, category: p.category || 'shop' });
      let branch = b ? repo.branchesOf(b.id).filter((x) => x.id !== placeId).sort((x, y) => (x.cityId === p.cityId ? -1 : 0) - (y.cityId === p.cityId ? -1 : 0))[0] : null;
      if (b && !branch && (p.address || hasLL(p) || p.cityId)) branch = await repo.addBranch(b.id, { address: p.address, latitude: p.latitude, longitude: p.longitude, countryId: p.countryId, regionId: p.regionId, cityId: p.cityId, adminId: p.adminId, tourismId: p.tourismId });
      const item = await repo.createItem({ kind: 'product', name: (hint && hint.productName) || opt.productName || p.name, brand: b ? b.name : '', businessId: b ? b.id : null, placeIds: branch ? [branch.id] : [], favorite: !!p.favorite,
        wantAgain: !!(p.revisitWish || p.wishlist), note: [p.memoryLine, p.note].filter(Boolean).join('\n'), photos: (p.photos || []).slice(), convertedFrom: placeId });
      let moved = 0;
      if (branch) {
        for (const v of Object.values(db.visits)) if (v.placeId === placeId) { await repo.save('visit', Object.assign({}, v, { placeId: branch.id, businessId: b.id, branchId: branch.id, movedFrom: placeId })); moved++; }
        for (const r of Object.values(db.prices)) if (r.placeId === placeId) await repo.save('price', Object.assign({}, r, { placeId: branch.id }));
        for (const t of Object.values(db.trips)) if ((t.placeIds || []).includes(placeId)) await repo.save('trip', Object.assign({}, t, { placeIds: [...new Set(t.placeIds.map((x) => (x === placeId ? branch.id : x)))] }));
      }
      // 沒有分店可以接手造訪時，原地點不刪（造訪紀錄不能遺失），標示待確認
      await baseUpdatePlace(placeId, branch ? { deleted: true, convertedTo: { kind: 'item', id: item.id }, typeReview: null } : { typeReview: 'converted_keep', convertedTo: { kind: 'item', id: item.id } });
      return { item, business: b, branch, movedVisits: moved };
    };

    /** 遷移（每次開啟網站都會跑，已處理過的不會重做）：
     *  1. 商家／餐廳類地點 → 建立 Business（同品牌合併成一個商家、各地點成為分店）
     *  2. 商品依品牌、購買地點連到商家
     *  3. 造訪帶入 businessId／branchId
     *  4. 名稱看起來像商品的地點 → 標記「待確認資料類型」，不自動刪改 */
    repo.migrateEntities = async () => {
      const res = { businesses: 0, branches: 0, items: 0, visits: 0, review: 0, sourceTyped: 0 };
      for (const p of Object.values(db.places)) {
        if (p.deleted) continue;
        if (!p.sourceType) { await baseUpdatePlace(p.id, { sourceType: p.curatedId ? 'builtin' : p.sourceUrl || /外部|OpenStreetMap|Google/.test(p.source || '') ? 'external' : 'user_created' }); res.sourceTyped++; }
      }
      const all = Object.values(db.businesses).filter((b) => !b.deleted);
      for (const p of Object.values(db.places)) {
        if (p.deleted || p.businessId || p.typeReview === 'maybe_product' || p.entityType && !['branch', 'business', 'restaurant'].includes(p.entityType)) continue;
        const h = productHint(p.name, all.concat(Object.values(db.places).filter((x) => x.id !== p.id && !x.deleted && ['food', 'shop'].includes(x.category)).map((x) => ({ id: null, name: x.brand || brandFromName(x.name) }))));
        if (h) { await baseUpdatePlace(p.id, { typeReview: 'maybe_product', typeReviewHint: h.business.name }); res.review++; continue; }
        if (!['food', 'shop'].includes(p.category) && !p.brand) continue;
        if (p.entityType && !['branch', 'business', 'restaurant'].includes(p.entityType)) continue;
        const had = repo.findBusiness(p.brand || p.name);
        const b = await repo.attachToBusiness(p.id, had ? had.id : null);
        if (!had) { res.businesses++; all.push(b); }
        res.branches++;
      }
      for (const it of Object.values(db.items)) {
        if (it.deleted || it.businessId) continue;
        const pl = (it.placeIds || []).map((id) => db.places[id]).find((x) => x && x.businessId);
        const b = (it.brand && repo.findBusiness(it.brand)) || (pl && db.businesses[pl.businessId]);
        if (b) { await repo.save('item', Object.assign({}, it, { businessId: b.id })); res.items++; }
      }
      for (const v of Object.values(db.visits)) {
        const p = db.places[v.placeId];
        if (p && p.businessId && !v.businessId) { await repo.save('visit', Object.assign({}, v, { businessId: p.businessId, branchId: p.id })); res.visits++; }
      }
      return res;
    };
    return repo;
  };

  const ACCURACY_LABEL = { exact: '精確點位', representative: '代表點', approximate: '概略' };
  const ACCURACY_NOTE = { exact: '', representative: '這是範圍內選定的一個位置，不是實際中心', approximate: '只知道大概位置' };
  const CONFIDENCE_LABEL = { high: '高（已查證）', medium: '中（待逐筆查證）', low: '精度有限' };
  const accuracyOf = (x) => { const v = x && (x.coordinateAccuracy || x.precision || x.locationPrecision); return v === 'exact' ? 'exact' : v === 'representative' ? 'representative' : v ? 'approximate' : null; };
  Object.assign(TM, { ACCURACY_LABEL, ACCURACY_NOTE, CONFIDENCE_LABEL, accuracyOf, ENTITY_LABEL, ENTITY_ORDER, ENTITY_PICKABLE: PICKABLE, SOURCE_TYPE_LABEL, POI_ENTITY, entityOfNode, entityOfPlace, entityLabel: label, brandFromName, productHint, normalizeExternal, findExisting, entityNorm: norm });
  if (typeof module !== 'undefined') module.exports = TM;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ── 第二部分：外部連結（地圖／社群／官方網站）、購買紀錄與旅行的可選關聯 ── */
(function (root) {
  const TM = root.TM || (typeof require !== 'undefined' ? require('./core.js') : null);
  const D = root.TM_DEFAULTS || {};
  /** 來源類型：內建、我建立的、Google 地圖、Apple 地圖、Facebook、Instagram、官方網站、其他網址、外部搜尋 */
  Object.assign(TM.SOURCE_TYPE_LABEL, { manual: '我建立的', personal: '我建立的', user_created: '我建立的', google_maps: 'Google 地圖', apple_maps: 'Apple 地圖', facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', official_website: '官方網站', other_link: '其他網址' });
  TM.ENTITY_LABEL.event = '活動';
  const PLATFORM = { google_maps: 'Google 地圖', apple_maps: 'Apple 地圖', facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', official_website: '官方網站', other_link: '其他網址', line: 'LINE' };
  TM.LINK_PLATFORM_LABEL = PLATFORM;

  /**
   * 解析一個網址：只回傳「網址本身確定看得出來」的資訊，看不出來就留空（不猜）
   * 回傳 { url, platform, kind, handle, detectedName, lat, lng, sourceId, note }
   */
  function parseLink(text, hint) {
    const raw = String(text || '').trim(); if (!/^https?:\/\//i.test(raw)) return null;
    let u; try { u = new URL(raw); } catch (e) { return { url: raw, platform: 'other_link', kind: 'page', error: '網址格式不正確' }; }
    const host = u.hostname.replace(/^www\.|^m\.|^mobile\./, '').toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    const base = { url: raw, host, platform: 'other_link', kind: 'page', handle: '', detectedName: '', lat: null, lng: null, sourceId: null };
    if (/(^|\.)google\.[a-z.]+$|^maps\.app\.goo\.gl$|^goo\.gl$/.test(host) && (/maps/.test(u.pathname) || /maps\.app/.test(host) || host === 'goo.gl')) {
      const g = TM.parseGoogleMapsUrl ? TM.parseGoogleMapsUrl(raw) : null;
      const cid = raw.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i); const pid = raw.match(/[?&]query_place_id=([^&]+)/) || raw.match(/place_id:([A-Za-z0-9_-]+)/);
      return Object.assign(base, { platform: 'google_maps', kind: 'place', detectedName: (g && g.nameHint) || '', lat: g && g.latitude != null ? g.latitude : null, lng: g && g.longitude != null ? g.longitude : null,
        sourceId: pid ? 'gplace:' + pid[1] : cid ? 'gmaps:' + cid[1] : null, note: g && g.isShortLink && (g.latitude == null) ? '短網址看不到名稱與座標：可以先建立，之後在瀏覽器開啟後複製完整網址補上' : '' });
    }
    if (host === 'maps.apple.com') {
      const q = u.searchParams.get('q') || u.searchParams.get('name') || ''; const ll = (u.searchParams.get('ll') || u.searchParams.get('coordinate') || '').split(',');
      return Object.assign(base, { platform: 'apple_maps', kind: 'place', detectedName: q, lat: ll.length === 2 && !isNaN(+ll[0]) ? +ll[0] : null, lng: ll.length === 2 && !isNaN(+ll[1]) ? +ll[1] : null, address: u.searchParams.get('address') || '' });
    }
    if (host === 'instagram.com' || host === 'instagr.am') {
      const kind = ['p', 'reel', 'reels', 'tv'].includes(parts[0]) ? (parts[0] === 'p' ? 'post' : 'reel') : parts[0] === 'explore' && parts[1] === 'locations' ? 'location' : 'profile';
      const handle = kind === 'profile' ? (parts[0] || '') : '';
      return Object.assign(base, { platform: 'instagram', kind, handle, detectedName: kind === 'location' ? (parts[3] || '').replace(/-/g, ' ') : handle ? '@' + handle : '', sourceId: kind === 'profile' && handle ? 'ig:' + handle.toLowerCase() : kind === 'location' ? 'igloc:' + parts[2] : (kind === 'post' || kind === 'reel') && parts[1] ? 'igpost:' + parts[1] : null });
    }
    if (host === 'threads.net' || host === 'threads.com') { const h = (parts[0] || '').replace(/^@/, ''); return Object.assign(base, { platform: 'threads', kind: parts[1] === 'post' ? 'post' : 'profile', handle: h, detectedName: h ? '@' + h : '', sourceId: h ? 'threads:' + h.toLowerCase() : null }); }
    if (host === 'facebook.com' || host === 'fb.com' || host === 'fb.me' || host === 'web.facebook.com') {
      const id = u.searchParams.get('id');
      const isPost = parts.includes('posts') || parts.includes('videos') || parts.includes('photos') || parts[0] === 'share' || parts[0] === 'permalink.php' || parts[0] === 'story.php';
      const handle = id ? '' : parts[0] === 'pages' ? (parts[1] || '') : !['profile.php', 'share', 'groups', 'events', 'watch', 'permalink.php', 'story.php'].includes(parts[0]) ? (parts[0] || '') : '';
      return Object.assign(base, { platform: 'facebook', kind: parts[0] === 'events' ? 'event' : isPost ? 'post' : 'page', handle, detectedName: handle ? handle.replace(/[-_.]+/g, ' ').replace(/\s\d+$/, '') : '', sourceId: id ? 'fb:' + id : handle ? 'fb:' + handle.toLowerCase() : null });
    }
    if (host === 'line.me' || host === 'lin.ee') return Object.assign(base, { platform: 'line', kind: 'page' });
    // 其他網址：使用者說是官方網站就記為官方網站；網址本身看不出店名，所以不自動填名稱
    return Object.assign(base, { platform: hint === 'official_website' ? 'official_website' : hint === 'other_link' ? 'other_link' : 'other_link', kind: parts.length ? 'page' : 'home', detectedName: '', sourceId: null });
  }
  TM.parseLink = parseLink;
  TM.sourceTypeOfPlatform = (p) => (['google_maps', 'apple_maps', 'facebook', 'instagram', 'threads', 'official_website'].includes(p) ? p : 'other_link');
  const normUrl = (s) => String(s || '').trim().toLowerCase().replace(/^https?:\/\/(www\.|m\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  TM.normUrl = normUrl;

  /* 購買紀錄（PurchaseRecord＝db.prices）：purchaseDate（實際購買日，沒填就用舊欄位 date）、tripId 可為 null */
  const pDate = (r) => (r && (r.purchaseDate || r.date)) || '';
  TM.purchaseDate = pDate;
  /** 旅行頁是否顯示：tripId 指定這趟 且 購買日在旅行期間（不因為日期相同就自動加入） */
  TM.purchaseInTrip = (r, t) => !!(r && t && r.tripId === t.id && pDate(r) && t.startDate && t.endDate && pDate(r) >= t.startDate && pDate(r) <= t.endDate);
  /** 指定了旅行但日期不在期間 → 回傳問題描述（儲存前要使用者決定） */
  TM.purchaseTripProblem = (r, t) => { if (!r || !r.tripId || !t) return null; const d = pDate(r); if (!d) return '還沒有購買日期'; if (!t.startDate || !t.endDate) return null; if (d < t.startDate || d > t.endDate) return '購買日期 ' + d.replace(/-/g, '/') + ' 不在這趟旅行期間（' + t.startDate.replace(/-/g, '/') + '～' + t.endDate.replace(/-/g, '/') + '）'; return null; };
  /** 這趟旅行買到的東西，依購買日分配到 DAY（不用 createdAt） */
  TM.purchasesOfTrip = (db, t) => {
    if (!t || !t.startDate) return [];
    const days = []; for (let d = t.startDate, k = 0; d <= (t.endDate || t.startDate) && k < 60; d = TM.addDays(d, 1), k++) days.push(d);
    const recs = Object.values(db.prices || {}).filter((r) => !r.deleted && TM.purchaseInTrip(r, t));
    return days.map((d, i) => ({ day: i + 1, date: d, records: recs.filter((r) => pDate(r) === d).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')) })).filter((x) => x.records.length);
  };
  /** 建議（不自動加入）：日期落在某趟旅行期間、而且沒有指定旅行 */
  TM.suggestTripForPurchase = (cfg, db, r) => {
    if (!r || r.tripId || !pDate(r)) return null;
    const d = pDate(r); const pl = r.placeId && db.places[r.placeId];
    const ts = Object.values(db.trips).filter((t) => t.startDate && t.endDate && d >= t.startDate && d <= t.endDate);
    if (!ts.length) return null;
    if (pl && TM.matchTrips) { const m = TM.matchTrips(cfg, db, pl, d).filter((x) => x.geo !== 'no'); if (m.length) return m[0].trip; }
    return ts.length === 1 ? ts[0] : null;
  };

  const base = TM.createRepo;
  TM.createRepo = function (backend, initial) {
    const repo = base(backend, initial); const db = repo.db;
    const now = () => new Date().toISOString();
    const uid = (p) => (TM.uid ? TM.uid(p) : p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const coll = (kind) => (kind === 'business' ? db.businesses : kind === 'item' ? db.items : db.places);

    /** ExternalLink：同一個店家／分店／商品可以有很多個連結 */
    repo.addLink = async (kind, id, input) => {
      const e = coll(kind)[id]; if (!e) throw new Error('找不到資料');
      const info = parseLink(input.url, input.platform) || { platform: input.platform || 'other_link' };
      const links = (e.links || []).slice();
      if (links.some((l) => normUrl(l.url) === normUrl(input.url))) return e;
      links.push({ id: uid('l'), entityType: kind, entityId: id, platform: input.platform || info.platform, url: String(input.url).trim(), title: input.title || '', isOfficial: !!input.isOfficial || info.platform === 'official_website', sourceId: info.sourceId || null, createdAt: now(), updatedAt: now() });
      return repo.save(kind, Object.assign({}, e, { links, updatedAt: now() }));
    };
    repo.removeLink = async (kind, id, linkId) => { const e = coll(kind)[id]; return repo.save(kind, Object.assign({}, e, { links: (e.links || []).filter((l) => l.id !== linkId) })); };

    /** 重複檢查：sourceId → 原始網址 → 座標 → 正規化名稱／別名 → 地址 */
    repo.findEntityDuplicates = (input) => {
      const out = []; const n = TM.entityNorm(input.name || ''); const u = input.url ? normUrl(input.url) : '';
      const push = (kind, e, reason, score) => { if (!out.some((x) => x.entity.id === e.id)) out.push({ kind, entity: e, reason, score }); };
      const all = [].concat(Object.values(db.places).filter((p) => !p.deleted).map((e) => ['place', e]), Object.values(db.businesses).filter((b) => !b.deleted).map((e) => ['business', e]), Object.values(db.items).filter((x) => !x.deleted).map((e) => ['item', e]));
      for (const [kind, e] of all) {
        if (input.sourceId && (e.sourceId === input.sourceId || (e.links || []).some((l) => l.sourceId === input.sourceId))) { push(kind, e, '同一個來源 ID', 100); continue; }
        if (u && (normUrl(e.sourceUrl) === u || (e.links || []).some((l) => normUrl(l.url) === u))) { push(kind, e, '同一個網址', 98); continue; }
        const names = [e.name, e.officialName, ...(e.aliases || [])].filter(Boolean).map(TM.entityNorm);
        if (n && names.includes(n)) {
          if (kind === 'item' && input.type !== 'product') continue;
          if (kind !== 'item' && input.type === 'product') continue;
          if (input.address && e.address && TM.entityNorm(input.address) === TM.entityNorm(e.address)) push(kind, e, '名稱與地址相同', 90);
          else push(kind, e, kind === 'item' ? '同名商品' : '同名資料', 70);
        }
      }
      if (input.lat != null) for (const p of Object.values(db.places)) if (!p.deleted && TM.hasCoords(p) && Math.abs(p.latitude - input.lat) < 0.0008 && Math.abs(p.longitude - input.lng) < 0.0008 && TM.similarity && TM.similarity(input.name || '', p.name) > 0.5) push('place', p, '位置在 80 公尺內、名稱相似', 85);
      return out.sort((a, b) => b.score - a.score);
    };

    /**
     * 從連結（或完全手動）建立 → 一律成為「我的資料」（之後 PersonalProvider 搜得到）
     * input: { type: business|product|attraction|event|place|shopping_district|night_market|restaurant|hotel, name, aliases, keywords, url, platform, form, storeCategory,
     *          nodeId, address, note, lat, lng, businessId（商品屬於哪個店家）, category, subcategory }
     */
    repo.createFromLink = async (input) => {
      const name = String(input.name || '').trim(); if (!name) throw new Error('請輸入名稱');
      const info = input.url ? parseLink(input.url, input.platform) : null;
      const platform = (info && info.platform) || input.platform || null;
      const st = info ? TM.sourceTypeOfPlatform(platform) : 'manual';
      const src = { sourceType: st, sourceProvider: platform ? PLATFORM[platform] || platform : '手動建立', sourceName: platform ? PLATFORM[platform] : '', sourceUrl: info ? info.url : null, sourceId: (info && info.sourceId) || null,
        importedAt: info ? now() : null, lastVerifiedAt: null, sourceData: info ? { platform, kind: info.kind, handle: info.handle || '', detectedName: info.detectedName || '', lat: info.lat, lng: info.lng } : null, userOverrides: {} };
      const aliases = (input.aliases || []).filter(Boolean), keywords = (input.keywords || []).filter(Boolean);
      const link = info ? { url: info.url, platform, isOfficial: platform === 'official_website' || info.kind === 'profile' || info.kind === 'page' } : null;
      const g = input.nodeId ? TM.geoFieldsFromNode(repo.config(), input.nodeId) : {};
      const lat = input.lat != null ? input.lat : info && info.lat != null ? info.lat : null, lng = input.lng != null ? input.lng : info && info.lng != null ? info.lng : null;
      const type = input.type || 'business';
      if (type === 'product') {
        const b = input.businessId ? db.businesses[input.businessId] : null;
        const it = await repo.createItem(Object.assign({ kind: 'product', name, brand: b ? b.name : input.brand || '', businessId: b ? b.id : null, category: input.category || '', subcategory: input.subcategory || '', aliases, keywords, note: input.note || '', placeIds: input.placeId ? [input.placeId] : [] }, src));
        if (link) await repo.addLink('item', it.id, link);
        return { kind: 'item', entity: db.items[it.id] };
      }
      const placeBase = Object.assign(g, { name, aliases, keywords, address: input.address || (info && info.address) || '', latitude: lat, longitude: lng, memoryLine: '', note: input.note || '', locationPrecision: lat != null ? 'exact' : g.adminId ? 'district' : g.cityId ? 'city' : 'none' }, src);
      if (type === 'business' || type === 'restaurant') {
        const bname = TM.brandFromName(name);
        let b = repo.findBusiness(bname);
        if (!b) b = await repo.createBusiness(Object.assign({ name: bname, aliases, keywords, kind: type, category: type === 'restaurant' ? 'food' : 'shop', form: input.form || '店家', storeCategory: input.storeCategory || (type === 'restaurant' ? '餐廳' : ''), description: input.note || '' }, src));
        if (link) await repo.addLink('business', b.id, link);
        const pl = await repo.createPlace(Object.assign(placeBase, { category: b.category, subcategory: input.storeCategory || '', businessId: b.id, brand: b.name, entityType: 'branch', businessForm: input.form || '店家' }));
        if (link) await repo.addLink('place', pl.id, link);
        return { kind: 'place', entity: db.places[pl.id], business: db.businesses[b.id] };
      }
      const cat = { attraction: 'sight', event: 'exp', hotel: 'stay', transport: 'move', shopping_district: 'shop', night_market: 'food', market: 'shop', shopping_mall: 'shop' }[type] || 'other';
      const pl = await repo.createPlace(Object.assign(placeBase, { category: cat, entityType: type }));
      if (link) await repo.addLink('place', pl.id, link);
      return { kind: 'place', entity: db.places[pl.id] };
    };
    // 原本的手動建立也走同一條路（同一套 canonical 資料）
    repo.createManual = async (input) => { const r = await repo.createFromLink(Object.assign({}, input, { url: null })); return { place: r.kind === 'place' ? r.entity : null, item: r.kind === 'item' ? r.entity : null, business: r.business || null }; };

    /** 價格：purchaseDate 和 date 同步；tripId 只存在購買紀錄（商品沒有 tripId） */
    const baseAdd = repo.addPrice, baseUpd = repo.updatePrice;
    repo.addPrice = async (itemId, input) => { const d = Object.assign({}, input); d.purchaseDate = d.purchaseDate || d.date || null; d.date = d.purchaseDate; if (d.tripId === undefined) d.tripId = null; const pl = d.placeId && db.places[d.placeId]; if (pl && pl.businessId) { d.businessId = pl.businessId; d.branchId = pl.id; } return baseAdd(itemId, d); };
    repo.updatePrice = async (id, patch) => { const d = Object.assign({}, patch); if ('date' in d || 'purchaseDate' in d) { d.purchaseDate = d.purchaseDate || d.date || null; d.date = d.purchaseDate; } const pl = d.placeId && db.places[d.placeId]; if (pl && pl.businessId) { d.businessId = pl.businessId; d.branchId = pl.id; } return baseUpd(id, d); };

    /** 第二輪遷移（先檢查結構再補欄位；不刪任何資料） */
    const baseMig = repo.migrateEntities;
    repo.migrateEntities = async () => {
      const res = await baseMig();
      Object.assign(res, { purchaseDates: 0, itemCats: 0, needsProduct: 0, sourceRenamed: 0, itemTripMoved: 0 });
      const PCM = D.productCategoryMap || {};
      for (const p of Object.values(db.places)) if (p.sourceType === 'user_created') { await repo.save('place', Object.assign({}, p, { sourceType: 'manual', sourceProvider: p.sourceProvider || '手動建立' })); res.sourceRenamed++; }
      for (const b of Object.values(db.businesses)) if (b.sourceType === 'user_created') await repo.save('business', Object.assign({}, b, { sourceType: 'manual' }));
      for (const it of Object.values(db.items)) {
        if (it.deleted) continue; const patch = {};
        if (it.category && PCM[it.category] && !it.legacyCategory && (D.productCategories || []).every((c) => c.id !== it.category)) { patch.legacyCategory = it.category; patch.category = PCM[it.category][0]; if (PCM[it.category][1] && !it.subcategory) patch.subcategory = PCM[it.category][1]; res.itemCats++; }
        // 店名被誤當成商品名（商品名＝店家名）→ 不刪、不改名，標示「尚未填寫商品」讓使用者補
        const b = it.businessId && db.businesses[it.businessId];
        if (!it.needsProduct && it.name && ((b && TM.entityNorm(b.name) === TM.entityNorm(it.name)) || (it.brand && TM.entityNorm(it.brand) === TM.entityNorm(it.name)))) { patch.needsProduct = true; res.needsProduct++; }
        if (!it.name || !String(it.name).trim()) { if (!it.needsProduct) { patch.needsProduct = true; res.needsProduct++; } }
        // 舊版商品身上有 tripId：旅行改記在購買紀錄上（只搬到日期在旅行期間、而且還沒指定旅行的紀錄）
        if (it.tripId && db.trips[it.tripId]) {
          const t = db.trips[it.tripId];
          for (const r of Object.values(db.prices)) if (r.itemId === it.id && !r.tripId && pDate(r) && t.startDate && t.endDate && pDate(r) >= t.startDate && pDate(r) <= t.endDate) { await repo.save('price', Object.assign({}, r, { tripId: t.id })); res.itemTripMoved++; }
          patch.legacyTripId = it.tripId; patch.tripId = null;
        }
        if (Object.keys(patch).length) await repo.save('item', Object.assign({}, it, patch));
      }
      for (const r of Object.values(db.prices)) {
        if (r.purchaseDate || !r.date) continue;
        const pl = r.placeId && db.places[r.placeId];
        await repo.save('price', Object.assign({}, r, { purchaseDate: r.date, tripId: r.tripId || null }, pl && pl.businessId && !r.businessId ? { businessId: pl.businessId, branchId: pl.id } : {})); res.purchaseDates++;
      }
      return res;
    };
    return repo;
  };
  if (typeof module !== 'undefined') module.exports = TM;
})(typeof globalThis !== 'undefined' ? globalThis : window);
