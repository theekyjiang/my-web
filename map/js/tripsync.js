/* 旅行規劃 → 我的旅行地圖：自動同步
 *
 * 資料關係：Trip ─(placeIds＝Trip Place／Planned Visit)→ Place ─→ Visit → Memory／Product／PriceHistory／NextTime
 * - 不另建第二套地點資料：旅行用到的地點就是地圖裡同一筆 Place。
 * - 旅行頁的地點只會「建立或關聯 Place」並記在 Trip.placeIds；不會自動產生 Visit（安排去 ≠ 去過）。
 * - 我沒有參與的旅行、已取消的旅行：地點照樣保留，標成「待補充」，不算我的造訪。
 * - 行程拿掉某個地點：只解除這趟旅行與它的關聯，Place 和它的造訪、心得、商品、價格紀錄都不動。
 * - 旅行頁改了地址、座標、分類：只更新「仍是當初同步值」的欄位，使用者自己改過的不覆蓋。
 * 來源：window.TM_TRIP_FEED（js/trip-feed.js，由各旅行頁的資料產生）。只有擁有者開啟時才同步。
 */
(function (root) {
  const TM = root.TM;
  const BASIC = ['address', 'latitude', 'longitude', 'category', 'subcategory', 'googleMapsUrl', 'countryId', 'regionId', 'cityId', 'adminId', 'tourismId'];
  const eq = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const live = (x) => x && !x.deleted;

  function pickNode(cfg, ids) { for (const id of ids || []) { const r = TM.resolveNode(cfg, id); if (cfg.nodes[r]) return r; } return null; }
  function geoFor(cfg, fp, ft) {
    const n = fp.geo && fp.geo.length ? pickNode(cfg, fp.geo) : (fp.geo && !fp.geo.length ? null : pickNode(cfg, ft.region));
    const g = n ? TM.geoFieldsFromNode(cfg, n) : {};
    return Object.assign({ countryId: ft.country, regionId: null, cityId: null, adminId: null, tourismId: null }, g, { countryId: (g && g.countryId) || ft.country });
  }
  function fields(cfg, fp, ft) {
    return Object.assign(geoFor(cfg, fp, ft), {
      address: fp.addr || '', latitude: typeof fp.lat === 'number' ? fp.lat : null, longitude: typeof fp.lng === 'number' ? fp.lng : null,
      category: fp.cat || 'other', subcategory: fp.sub || null, googleMapsUrl: fp.url || '' });
  }
  const keyOf = (ft, fp) => ft.country + '|' + ((fp.geo && fp.geo.length ? fp.geo[fp.geo.length - 1] : (ft.region || [])[0]) || '') + '|' + fp.k;

  /* 效能：同步時不再每個地點都掃描全部 Place。建立一次索引（同步 key、正規化名稱、約 1 公里的座標格），之後只比對候選。
   * 比對規則與原本完全相同：名稱完全相同（距離 2 公里內、城市不衝突）或名稱很像且 300 公尺內。 */
  const normName = (x) => (x || '').toLowerCase().replace(/[\s・·\-_'’.,，。()（）「」]/g, '');
  const cell = (lat, lng) => Math.floor(lat * 100) + ',' + Math.floor(lng * 100);
  function buildIndex(db) {
    const ix = { key: new Map(), name: new Map(), grid: new Map(), order: new Map() };
    let i = 0; for (const p of Object.values(db.places)) { ix.order.set(p.id, i++); addToIndex(ix, p); }
    return ix;
  }
  function addToIndex(ix, p) {
    if (!ix.order.has(p.id)) ix.order.set(p.id, ix.order.size);
    for (const k of p.syncKeys || []) if (!ix.key.has(k)) ix.key.set(k, p.id);
    for (const n of [p.name].concat(p.previousNames || [], p.altNames || [])) { const k = normName(n); if (!k) continue; const a = ix.name.get(k) || []; if (!a.includes(p.id)) { a.push(p.id); ix.name.set(k, a); } }
    if (typeof p.latitude === 'number' && typeof p.longitude === 'number') { const c = cell(p.latitude, p.longitude); const a = ix.grid.get(c) || []; if (!a.includes(p.id)) { a.push(p.id); ix.grid.set(c, a); } }
  }
  function candidates(ix, names, f) {
    const ids = new Set();
    for (const n of names) for (const id of ix.name.get(normName(n)) || []) ids.add(id);
    if (typeof f.latitude === 'number' && typeof f.longitude === 'number') {
      const la = Math.floor(f.latitude * 100), lo = Math.floor(f.longitude * 100);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const id of ix.grid.get((la + a) + ',' + (lo + b)) || []) ids.add(id);
    }
    return [...ids].sort((x, y) => ix.order.get(x) - ix.order.get(y));
  }
  /** 找既有 Place：① 之前同步過的同一個 key ② 同國家、名稱相同（有座標時距離要近；城市不同就不合併）③ 名稱很像且座標很近 */
  function findPlace(db, cfg, ft, fp, f, ix) {
    const key = keyOf(ft, fp);
    ix = ix || buildIndex(db);
    const kid = ix.key.get(key); if (kid && db.places[kid]) return db.places[kid];
    const names = [fp.name].concat(fp.alt || []);
    let best = null, bestS = 0;
    for (const p of candidates(ix, names, f).map((id) => db.places[id]).filter(Boolean)) {
      if (!live(p) || (p.countryId && p.countryId !== f.countryId)) continue;
      const alts = (p.previousNames || []).concat(p.altNames || []);
      let s = 0; for (const n of names) s = Math.max(s, TM.similarity(n, p.name, alts));
      if (s < 0.8) continue;
      const both = TM.hasCoords(p) && typeof f.latitude === 'number';
      const km = both ? TM.distanceKm(p, f) : null;
      if (s === 1) { if (km != null && km > 2) continue; if (km == null && p.cityId && f.cityId && p.cityId !== f.cityId) continue; }
      else if (km == null || km > 0.3) continue;
      if (s > bestS) { best = p; bestS = s; }
    }
    return best;
  }
  function findTrip(db, cfg, ft, dismissed) {
    const trips = Object.values(db.trips).filter(live);
    return trips.find((t) => t.syncRef === ft.ref) ||
      trips.find((t) => !t.syncRef && t.name && t.name.trim() === ft.name) ||
      trips.find((t) => !t.syncRef && t.startDate && t.startDate === ft.start && TM.tripCountries(cfg, db, t).includes(ft.country)) || null;
  }

  /** 同步一次。回傳統計；沒有任何變化就不寫入任何資料。 */
  /** 旅行內容的指紋：沒變就整趟跳過（不比對、不寫入） */
  function hashOf(ft) { if (ft.hash) return ft.hash; const s = JSON.stringify(ft); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '-' + s.length; }
  async function syncTrips(repo, feed, opt) {
    opt = opt || {};
    const db = repo.db; let cfg = repo.config();
    const st = { tripsNew: 0, tripsLinked: 0, tripsSkipped: 0, placesNew: 0, placesLinked: 0, placesUpdated: 0, unlinked: 0, writes: 0 };
    let ix = null;
    if (!feed || !Array.isArray(feed.trips)) return st;
    const dismissed = ((db.config && db.config.tripSyncDismissed) || []);
    const total = feed.trips.reduce((n, t) => n + t.places.length, 0); let done = 0;
    for (let ft of feed.trips) {
      if (dismissed.includes(ft.ref)) { done += ft.places.length; continue; }
      cfg = repo.config();
      // ── Trip ──
      let tr = findTrip(db, cfg, ft, dismissed);
      if (ft.retract) {                                         // 旅行頁已撤回的計畫：從沒同步過就什麼都不建；同步過就標成取消、解除地點關聯（地點與歷史保留）
        if (!tr || tr.syncRef !== ft.ref) { done += ft.places.length; continue; }
        ft = Object.assign({}, ft, { places: [], status: 'cancelled' });
      }
      const hash = hashOf(ft);
      if (tr && !opt.force && tr.syncRef === ft.ref && tr.syncHash === hash && Array.isArray(tr.syncPlaceIds)) { st.tripsSkipped++; done += ft.places.length; continue; }
      ix = ix || buildIndex(db);
      const snapT = { name: ft.name, startDate: ft.start || '', endDate: ft.end || '' };
      if (!tr) {
        const region = pickNode(cfg, ft.region);
        tr = await repo.createTrip({ name: ft.name, countryId: ft.country, regionId: null, startDate: ft.start || '', endDate: ft.end || '', destinations: region ? [region] : [], placeIds: [], participants: [], notes: '',
          status: ft.planning ? 'planning' : undefined, syncRef: ft.ref, entryUrl: ft.entry || '', source: 'trip-page', syncSnap: snapT, syncPlaceIds: [] });
        if (tr.status === undefined) { delete tr.status; }
        st.tripsNew++; st.writes++;
      } else {
        const patch = {};
        if (tr.syncRef !== ft.ref) { patch.syncRef = ft.ref; patch.source = tr.source || 'trip-page'; st.tripsLinked++; }
        if (ft.entry && tr.entryUrl !== ft.entry) patch.entryUrl = ft.entry;
        const prev = tr.syncSnap || {};
        for (const k of ['name', 'startDate', 'endDate']) if (snapT[k] && tr[k] !== snapT[k] && (!tr[k] || tr[k] === prev[k])) patch[k] = snapT[k];
        if (!eq(prev, snapT)) patch.syncSnap = snapT;
        if (ft.status === 'cancelled' && tr.status !== 'cancelled' && prev.status !== 'cancelled') { patch.status = 'cancelled'; patch.syncSnap = Object.assign({}, snapT, { status: 'cancelled' }); }
        // 旅行頁又把撤回的計畫加回來：只還原「由同步造成」的取消（使用者自己取消的不動）
        let unc = false;
        if (ft.status !== 'cancelled' && tr.status === 'cancelled' && prev.status === 'cancelled') { unc = true; patch.syncSnap = snapT; }
        if (Object.keys(patch).length || unc) { const nt = Object.assign({}, tr, patch); if (unc) delete nt.status; tr = await repo.save('trip', nt); st.writes++; }
      }
      // ── Places ──
      const cur = [];
      for (const fp of ft.places) {
        done++; if (opt.progress && done % 20 === 0) opt.progress(done, total);
        if (done % 25 === 0) await new Promise((r) => setTimeout(r, 0));
        const f = fields(cfg, fp, ft);
        const key = keyOf(ft, fp);
        let p = findPlace(db, cfg, ft, fp, f, ix);
        if (p && !live(p)) continue;                       // 使用者刪掉的地點：不復活、也不重建
        if (p && cur.includes(p.id)) continue;               // 同一趟旅行裡兩個名稱指到同一個地點：只算一次
        const info = { day: fp.day || '', note: fp.note || '' };
        if (!p) {
          const snap = {}; for (const k of BASIC) snap[k] = f[k];
          p = await repo.createPlace(Object.assign({}, f, { name: fp.name, altNames: uniq((fp.alt || []).filter((x) => x !== fp.name)), source: 'trip', origin: { tripId: tr.id, at: new Date().toISOString() },
            tripRefs: [tr.id], syncKeys: [key], syncSnap: snap, tripInfo: { [tr.id]: info } }));
          addToIndex(ix, p);
          st.placesNew++; st.writes++;
        } else {
          const patch = {}; const snap = Object.assign({}, p.syncSnap || {});
          for (const k of BASIC) {
            const v = f[k]; if (v == null || v === '') continue;
            const owner = !p.origin || p.origin.tripId === tr.id;                                    // 由哪趟旅行建立，就由那趟旅行維護基本資料；其他旅行只補空欄位
            const mine = p[k] == null || p[k] === '' || (owner && p.syncSnap && eq(p[k], p.syncSnap[k]));   // 空的，或仍是上次同步的值 → 可以更新
            if (mine && !eq(p[k], v)) patch[k] = v;
            if (mine) snap[k] = v;
          }
          if (Object.keys(patch).length && p.syncSnap) st.placesUpdated++;
          if (!(p.tripRefs || []).includes(tr.id)) { patch.tripRefs = uniq((p.tripRefs || []).concat(tr.id)); st.placesLinked++; }
          if (!(p.syncKeys || []).includes(key)) patch.syncKeys = uniq((p.syncKeys || []).concat(key));
          const alts = uniq((p.altNames || []).concat(fp.alt || []).filter((x) => x !== p.name)); if (!eq(alts, p.altNames || [])) patch.altNames = alts;
          if (!eq((p.tripInfo || {})[tr.id], info)) patch.tripInfo = Object.assign({}, p.tripInfo || {}, { [tr.id]: info });
          if (!p.origin) patch.origin = { tripId: tr.id, at: new Date().toISOString() };
          if (Object.keys(patch).length) { if (!eq(snap, p.syncSnap || {})) patch.syncSnap = snap; p = await repo.save('place', Object.assign({}, p, patch)); st.writes++; addToIndex(ix, p); }
        }
        cur.push(p.id);
      }
      // ── Trip.placeIds：保留使用者自己加的；只拿掉「之前由旅行頁同步、現在行程已經沒有」的關聯 ──
      tr = db.trips[tr.id];
      const was = tr.syncPlaceIds || [];
      const removed = was.filter((id) => !cur.includes(id));
      const hasVisit = (pid) => Object.values(db.visits).some((v) => v.placeId === pid && v.tripId === tr.id);
      const placeIds = uniq((tr.placeIds || []).filter((id) => !removed.includes(id) || hasVisit(id)).concat(cur));
      if (!eq(placeIds, tr.placeIds || []) || !eq(cur, was) || tr.syncHash !== hash) { await repo.save('trip', Object.assign({}, tr, { placeIds, syncPlaceIds: uniq(cur), syncHash: hash, syncedAt: new Date().toISOString() })); st.writes++; }
      for (const id of removed) {                              // 解除關聯，但地點本身與其歷史都保留
        const p = db.places[id]; if (!p || !(p.tripRefs || []).includes(tr.id) || hasVisit(id)) continue;
        await repo.save('place', Object.assign({}, p, { tripRefs: p.tripRefs.filter((x) => x !== tr.id) })); st.unlinked++; st.writes++;
      }
    }
    return st;
  }

  /** 地點目前的「我的狀態」：visited（有我的造訪）／planned（我有參與、還沒出發的旅行）／pending（待補充）／null（和旅行無關） */
  function placeTripState(db, p, today) {
    if (!p) return null;
    const refs = (p.tripRefs || []).map((id) => db.trips[id]).filter(live);
    const mine = Object.values(db.visits).some((v) => v.placeId === p.id);
    if (mine) return { k: 'visited', trips: refs };
    if (!refs.length) return null;
    const planned = refs.find((t) => !t.meAbsent && ['planning', 'scheduled', 'ongoing'].includes(TM.tripStatus(t, today)));
    if (planned) return { k: 'planned', trips: refs, trip: planned };
    const why = refs.every((t) => t.meAbsent) ? 'absent' : refs.every((t) => TM.tripStatus(t, today) === 'cancelled') ? 'cancelled' : 'novisit';
    return { k: 'pending', trips: refs, why };
  }
  function pendingPlaces(db, today) { return Object.values(db.places).filter((p) => live(p) && !p.archived).map((p) => ({ p, s: placeTripState(db, p, today) })).filter((x) => x.s && x.s.k === 'pending'); }

  TM.syncTrips = syncTrips; TM.tripFeedHash = hashOf; TM.placeTripState = placeTripState; TM.pendingPlaces = pendingPlaces;
  if (typeof module !== 'undefined') module.exports = { syncTrips, placeTripState, pendingPlaces };
})(typeof window !== 'undefined' ? window : globalThis);
