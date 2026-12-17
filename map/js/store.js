/* 我的旅行地圖 — 儲存層＋外部資料提供者
 * CloudBackend：Claude 帳號下的私人資料庫（data/users/<你的id>/），只有你自己讀得到。
 * LocalBackend：雲端不可用時的暫存（只在這台瀏覽器），畫面會明確提示。
 */
(function (root) {
  const TM = root.TM;
  const KIND_PREFIX = { place: 'p_', visit: 'v_', trip: 't_', geo: 'g_', item: 'i_', price: 'r_', business: 'b_', avatar: 'a_', config: 'cfg_' };
  const PREFIX_KIND = Object.fromEntries(Object.entries(KIND_PREFIX).map(([k, v]) => [v, k]));
  const docId = (kind, id) => (kind === 'config' ? 'cfg_main' : KIND_PREFIX[kind] + String(id).replace(/[^A-Za-z0-9_\-.~:@+]/g, '_'));
  const kindOf = (docKey) => PREFIX_KIND[docKey.slice(0, docKey.indexOf('_') + 1)];

  /* ── 雲端 ── */
  function cloudBackend(db, uidStr) {
    const coll = db.collection('data/users/' + uidStr);
    const chains = {};
    const enqueue = (key, fn) => { const prev = chains[key] || Promise.resolve(); const next = prev.catch(() => {}).then(fn); chains[key] = next; return next; };
    const clean = (o) => JSON.parse(JSON.stringify(o));
    return {
      mode: 'cloud',
      put(kind, id, obj) { const key = docId(kind, id); return enqueue(key, () => coll.doc(key).set(clean(Object.assign({ _kind: kind }, obj)))); },
      del(kind, id) { const key = docId(kind, id); return enqueue(key, () => coll.doc(key).delete()); },
      subscribe(repo, onReady, onError) {
        let first = true;
        return coll.onSnapshot((snap) => {
          const changes = first ? snap.docs.map((d) => ({ type: 'added', doc: d })) : snap.docChanges();
          for (const ch of changes) {
            const kind = kindOf(ch.doc.id); if (!kind) continue;
            const data = ch.type === 'removed' ? null : Object.assign({}, ch.doc.data());
            if (data) delete data._kind;
            repo.applyRemote(kind, kind === 'config' ? 'config' : (data ? data.id : ch.doc.data().id), data);
          }
          if (first || changes.length) repo.emit();
          if (!snap.metadata.fromCache) { onReady && onReady(); onReady = null; }
          first = false;
        }, (e) => onError && onError(e));
      },
    };
  }

  /* ── 本機暫存 ── */
  function localBackend() {
    const KEY = 'my-travel-map.v1';
    let data = { places: {}, visits: {}, trips: {}, geo: {}, items: {}, prices: {}, businesses: {}, avatars: {}, config: null };
    try { const raw = localStorage.getItem(KEY); if (raw) data = Object.assign(data, JSON.parse(raw)); } catch (e) {}
    // 立即寫入：寫不進去（空間已滿、私密瀏覽）就讓呼叫端收到錯誤 → 畫面顯示「⚠️ 儲存失敗」，不再默默吞掉
    const flush = (repo) => {
      try { localStorage.setItem(KEY, JSON.stringify(repo.db)); }
      catch (e) { const err = new Error('這台裝置的瀏覽器儲存空間寫入失敗（' + (e && e.name || e) + '）'); err.code = /quota/i.test(String(e && e.name)) ? 'quota_exceeded' : 'local_write_failed'; throw err; }
    };
    let repoRef = null;
    return {
      mode: 'local', initial: data,
      bind(repo) { repoRef = repo; },
      async put() { flush(repoRef); }, async del() { flush(repoRef); },
    };
  }

  /* ── 照片：Claude 的檔案儲存（assets） ── */
  async function resizeImage(file, max = 1600, q = 0.82) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      // 優先 WebP（較小）；瀏覽器不支援時用 JPEG
      const webp = await new Promise((res) => c.toBlob(res, 'image/webp', q));
      if (webp && webp.type === 'image/webp') return webp;
      return await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
    } finally { URL.revokeObjectURL(url); }
  }
  const photoUrl = (ph) => (ph && ph.id ? '/_blob/' + ph.id : ph && ph.url) || '';
  /** 列表、首頁只用縮圖；進入詳細頁才載入大圖 */
  const thumbUrl = (ph) => (ph && ph.thumb ? '/_blob/' + ph.thumb : photoUrl(ph));
  /** 上傳一張照片：大圖（1600px）＋縮圖（360px） */
  async function uploadPhoto(assets, file, extra) {
    const big = await resizeImage(file); const r = await assets.upload(big);
    let thumb = null; try { const t = await resizeImage(file, 360, 0.78); thumb = (await assets.upload(t)).id; } catch (e) { /* 縮圖失敗就只用大圖 */ }
    return Object.assign({ id: r.id, thumb, at: new Date().toISOString() }, extra || {});
  }

  /* ── 外部資料提供者 ── */
  // 1) OpenStreetMap（Nominatim）：免金鑰、公開資料。可取得地址、座標，有時有營業時間／電話／網站。
  function parseOsmHours(s) {
    if (!s) return null;
    if (/^24\/7$/.test(s.trim())) return { weekly: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [{ open: '00:00', close: '24:00' }]])) };
    const map = { Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6, Su: 0 }, order = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const weekly = {};
    for (const part of s.split(';').map((x) => x.trim()).filter(Boolean)) {
      const m = part.match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?,?)+)\s+(.+)$/);
      if (!m) { if (/^\d/.test(part)) { m2(part, order); continue; } return null; }
      const days = [];
      for (const seg of m[1].split(',').filter(Boolean)) {
        const [a, b] = seg.split('-');
        if (!(a in map) || (b && !(b in map))) return null;
        if (!b) days.push(a); else { let i = order.indexOf(a); const j = order.indexOf(b); for (let k = 0; k < 7; k++) { days.push(order[i]); if (i === j) break; i = (i + 1) % 7; } }
      }
      const val = /^off|closed$/i.test(m[2]) ? [] : m[2].split(',').map((r) => r.trim().match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/));
      if (val.length && val.some((x) => !x)) return null;
      for (const d of days) weekly[map[d]] = val.length ? val.map((x) => ({ open: x[1], close: x[2] })) : [];
    }
    function m2(part, days) { const r = part.match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/); if (r) for (const d of days) weekly[map[d]] = [{ open: r[1], close: r[2] }]; }
    return Object.keys(weekly).length ? { weekly } : null;
  }
  const osmProvider = {
    id: 'osm', label: 'OpenStreetMap', sourceType: 'mapApi', priority: 3,
    async available() {
      try { await fetch('https://nominatim.openstreetmap.org/status?format=json', { mode: 'cors' }); return { ok: true }; }
      catch (e) { return { ok: false, reason: '連線被瀏覽器安全政策阻擋（這個網站在 Claude 的安全環境中執行，不能直接連到外部網站）。' }; }
    },
    async fetch(p, cfg) {
      const city = TM.placeGeoNames(cfg, p).slice(1, 3).join(' ');
      const q = encodeURIComponent((p.name + ' ' + city).trim());
      const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&limit=3&accept-language=zh-TW,ja&q=' + q);
      if (!res.ok) throw new Error('外部服務回應 ' + res.status);
      const list = await res.json();
      let hit = list[0];
      if (hit && TM.hasCoords(p)) { hit = list.find((x) => TM.distanceKm(p, { latitude: +x.lat, longitude: +x.lon }) < 1); }
      if (!hit) return null;
      const ex = hit.extratags || {};
      return { source: { type: 'mapApi', label: 'OpenStreetMap', url: 'https://www.openstreetmap.org/' + hit.osm_type + '/' + hit.osm_id, fetchedAt: new Date().toISOString() },
        address: hit.display_name, latitude: +hit.lat, longitude: +hit.lon, phone: ex.phone || ex['contact:phone'] || '', website: ex.website || ex['contact:website'] || '',
        openingHours: parseOsmHours(ex.opening_hours) || undefined };
    },
  };
  // 2) 自訂伺服器 API（例如你自己的 Google Places 代理）。API Key 只放在伺服器，網頁只呼叫你的端點。
  const serverProvider = {
    id: 'server', label: 'Google Places（伺服器端）', sourceType: 'mapApi', priority: 3,
    endpoint: null,
    async available() {
      if (!this.endpoint) return { ok: false, reason: '尚未設定伺服器端 API。API Key 不能放在網頁裡，需要一個你自己的伺服器代為查詢。' };
      try { await fetch(this.endpoint, { method: 'HEAD' }); return { ok: true }; }
      catch (e) { return { ok: false, reason: '無法連到 ' + this.endpoint + '（可能被瀏覽器安全政策阻擋）。' }; }
    },
    async fetch(p) {
      const u = this.endpoint + (this.endpoint.includes('?') ? '&' : '?') + 'name=' + encodeURIComponent(p.name) + (TM.hasCoords(p) ? '&lat=' + p.latitude + '&lng=' + p.longitude : '');
      const r = await fetch(u); if (!r.ok) throw new Error('伺服器回應 ' + r.status);
      const j = await r.json(); if (!j) return null;
      j.source = Object.assign({ type: 'mapApi', label: 'Google Places', fetchedAt: new Date().toISOString() }, j.source || {});
      return j;
    },
  };
  // 3) 官方網站：需要伺服器端抓取與解析，網頁本身不能直接讀別的網站。
  const officialProvider = {
    id: 'official', label: '官方網站自動讀取', sourceType: 'official', priority: 1,
    async available(p) { return { ok: false, reason: '網頁不能直接讀取其他網站的內容；請用「手動輸入官方資料」比對。' }; },
    async fetch() { return null; },
  };
  TM.registerProvider(officialProvider); TM.registerProvider(osmProvider); TM.registerProvider(serverProvider);
  /* ── 外部地點搜尋 Adapter（第三層）：本機找不到時才使用。API Key 只能放在伺服器 ── */
  if (TM.registerSearchAdapter) {
    TM.registerSearchAdapter({
      // GooglePlacesProvider：只透過伺服器端代理呼叫（API Key 放在伺服器環境變數，網頁不含任何金鑰）
      id: 'server', providerName: 'GooglePlacesProvider', label: 'Google Places（經伺服器）',
      async available() { return serverProvider.endpoint ? { ok: true } : { ok: false, reason: '尚未設定伺服器端 API（我的 → 外部資料來源）' }; },
      async search(q) {
        const u = serverProvider.endpoint + (serverProvider.endpoint.includes('?') ? '&' : '?') + 'mode=search&q=' + encodeURIComponent(q);
        const r = await fetch(u); if (!r.ok) throw new Error('伺服器回應 ' + r.status);
        const j = await r.json();
        return (Array.isArray(j) ? j : j.results || []).map((x) => ({ name: x.name, address: x.address || x.formatted_address || '', lat: +x.lat || (x.location && +x.location.lat), lng: +x.lng || (x.location && +x.location.lng), category: x.category || null, type: x.type || null, photo: x.photo || null, phone: x.phone || '', website: x.website || '', openingHours: x.openingHours || null, rating: x.rating != null ? +x.rating : null, sourceUrl: x.url || x.sourceUrl || null, sourceId: x.id || x.place_id || null, source: x.source || '外部地點服務（伺服器端）' }));
      },
    });
    TM.registerSearchAdapter({
      id: 'osm', providerName: 'OpenStreetMapProvider', label: 'OpenStreetMap',
      async available() { try { await fetch('https://nominatim.openstreetmap.org/status?format=json', { mode: 'cors' }); return { ok: true }; } catch (e) { return { ok: false, reason: '這個網頁不能直接連到外部網站（瀏覽器安全政策）' }; } },
      async search(q) {
        const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=zh-TW,ja,en&q=' + encodeURIComponent(q));
        if (!r.ok) throw new Error('外部服務回應 ' + r.status);
        return (await r.json()).map((x) => ({ name: (x.name || x.display_name.split(',')[0]), address: x.display_name, lat: +x.lat, lng: +x.lon, sourceUrl: 'https://www.openstreetmap.org/' + x.osm_type + '/' + x.osm_id, sourceId: 'osm:' + x.osm_type + '/' + x.osm_id, type: ({ restaurant: 'restaurant', cafe: 'restaurant', fast_food: 'restaurant', hotel: 'hotel', marketplace: 'market', mall: 'shopping_mall', department_store: 'shopping_mall', attraction: 'attraction', museum: 'attraction', station: 'transport' })[x.type] || (x.category === 'shop' ? 'business' : x.category === 'tourism' ? 'attraction' : null), source: 'OpenStreetMap' }));
      },
    });
  }

  if (TM.registerSearchAdapter) TM.registerSearchAdapter({
    // OfficialWebsiteProvider：讀取官方網站內容需要伺服器端抓取；目前沒有伺服器，所以誠實回報未接通，不產生任何結果
    id: 'official_website', providerName: 'OfficialWebsiteProvider', label: '官方網站讀取',
    async available() { return { ok: false, reason: '需要伺服器端讀取網頁（尚未設定）；可以用「從社群／網站連結建立」保存官網連結' }; },
    async search() { return []; },
  });
  /* 地圖連結匯入（不需要 API）：貼上 Google 地圖／Apple 地圖完整網址或「緯度, 經度」，名稱與座標直接從網址讀出 */
  function parseMapLink(text) {
    const t = String(text || '').trim(); if (!t) return null;
    const ll = t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (ll) return { name: '', lat: +ll[1], lng: +ll[2], sourceUrl: null, kind: 'coords' };
    if (!/^https?:\/\//i.test(t)) return null;
    let u = t; try { u = decodeURIComponent(t); } catch (e) {}
    if (/maps\.apple\.com/i.test(u)) {
      const m = u.match(/[?&](?:ll|sll|coordinate)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/); const q = u.match(/[?&]q=([^&]+)/); const a = u.match(/[?&]address=([^&]+)/);
      return m ? { name: q ? q[1].replace(/\+/g, ' ') : '', address: a ? a[1].replace(/\+/g, ' ') : '', lat: +m[1], lng: +m[2], sourceUrl: t, kind: 'apple' } : { error: '這個 Apple 地圖連結沒有座標' };
    }
    const g = TM.parseGoogleMapsUrl ? TM.parseGoogleMapsUrl(t) : null;
    if (g && g.isShortLink && g.latitude == null) return { error: '短網址（maps.app.goo.gl）需要先在瀏覽器打開，再複製網址列的完整網址' };
    if (g && g.latitude != null) { const cid = u.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i); return { name: g.nameHint || '', lat: g.latitude, lng: g.longitude, sourceUrl: t, sourceId: cid ? 'gmaps:' + cid[1] : null, kind: 'google' }; }
    return { error: '讀不到座標：請貼上完整的地圖網址' };
  }
  if (TM.registerSearchProvider) TM.registerSearchProvider({
    id: 'maplink', layer: 'external', label: '地圖連結匯入', sourceType: 'imported',
    async available() { return { ok: true }; },
    async search(q) {
      const r = parseMapLink(q); if (!r) return [];
      if (r.error) throw new Error(r.error);
      return [{ name: r.name || '', address: r.address || '', lat: r.lat, lng: r.lng, sourceUrl: r.sourceUrl, sourceId: r.sourceId || null, source: r.kind === 'google' ? 'Google 地圖連結' : r.kind === 'apple' ? 'Apple 地圖連結' : '座標輸入', sourceType: 'imported', needsName: !r.name }];
    },
  });
  root.TMStore = { cloudBackend, localBackend, resizeImage, photoUrl, thumbUrl, uploadPhoto, parseOsmHours, osmProvider, serverProvider, parseMapLink };
})(typeof globalThis !== 'undefined' ? globalThis : window);
