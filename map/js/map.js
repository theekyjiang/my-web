/* 我的旅行地圖 — 地圖層（Leaflet）
 * 國界／海岸線來自 Natural Earth（內含於網站，不需外部圖磚）。
 * 依縮放層級分層：世界＝國家、國家＝城市、城市＝區域群組、高倍率＝地點圖釘。
 */
(function (root) {
  const TM = root.TM;
  let world = null, worldHi = null, worldPromise = null;
  function loadWorld() {
    if (worldPromise) return worldPromise;
    worldPromise = Promise.all([fetch('data/world-50m.json').then((r) => r.json()), fetch('data/hi-10m.json').then((r) => r.json())])
      .then(([topo, hi]) => {
        const all = root.topojson.feature(topo, topo.objects.countries);
        const hiIds = new Set(hi.features.map((f) => f.id));
        all.features = all.features.filter((f) => !hiIds.has(f.id) && f.id !== '010').map(fixAntimeridian);
        hi.features = hi.features.map(fixAntimeridian);
        world = all; worldHi = hi; return { world, worldHi };
      });
    return worldPromise;
  }
  /** 跨越 180° 經線的多邊形（例如俄羅斯東端、斐濟）：把那一圈的西經點移到 +360，避免畫成橫跨整張地圖的色帶 */
  function fixRing(ring) {
    let min = 180, max = -180, jump = false;
    for (let i = 0; i < ring.length; i++) { const x = ring[i][0]; if (x < min) min = x; if (x > max) max = x; if (i && Math.abs(x - ring[i - 1][0]) > 180) jump = true; }
    if (!jump && max - min <= 180) return ring;
    return ring.map(([x, y]) => [x < 0 ? x + 360 : x, y]);
  }
  function fixAntimeridian(f) {
    const g = f.geometry; if (!g) return f;
    if (g.type === 'Polygon') g.coordinates = g.coordinates.map(fixRing);
    else if (g.type === 'MultiPolygon') g.coordinates = g.coordinates.map((poly) => poly.map(fixRing));
    return f;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 旅行次數色階（0 未去過 → 5 十次以上）：同一套低飽和青綠，深淺清楚分級
  const LEVEL_COLORS = ['#DDD8CB', '#CFE1D8', '#A4C7B8', '#76A595', '#497C6D', '#2A5448'];
  const SEA = '#D3DFE2', BORDER = '#B4AC9B';
  const tok = (n, d) => { try { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; } catch (e) { return d; } };
  function baseStyle(level) {
    return { color: tok('--map-border', BORDER), weight: 0.7, opacity: 0.9, fillColor: tok('--map-visited' + (level || 0), LEVEL_COLORS[level || 0]), fillOpacity: 1 };
  }

  /* 2026-11-13 清理：Leaflet 全螢幕地圖 createMap（約 220 行）已被 globe.js 的地球取代、沒有任何引用，已刪除。 */

  /* 小地圖（選點、路線、景點位置）。畫面重繪會把舊的容器丟掉 → 每次建立新的之前，先把已經不在畫面上的地圖 remove()，
   * 釋放 Leaflet 綁在 window 的 resize 監聽、圖層與記憶體（之前會一直累積，用越久越慢）。 */
  const live = new Set();
  function sweep() { for (const m of live) { const el = m.getContainer && m.getContainer(); if (!el || !document.body.contains(el)) { try { m.stop(); m.off(); m.remove(); } catch (e) { /* 已移除 */ } live.delete(m); } } }
  function createPicker(el, initial, cfg, onPick) {
    sweep();
    const map = L.map(el, { zoomControl: true, attributionControl: false, preferCanvas: true, minZoom: 2, maxZoom: 18, tap: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }); // 小地圖不需要縮放動畫；也避免畫面切換時動畫還沒結束就被移除而出錯
    const start = initial && initial.lat != null ? [initial.lat, initial.lng] : [30, 125];
    map.setView(start, initial && initial.zoom ? initial.zoom : (initial && initial.lat != null ? 15 : 3));
    loadWorld().then(() => {
      L.geoJSON(world, { style: baseStyle(0), interactive: false }).addTo(map).bringToBack();
      L.geoJSON(worldHi, { style: baseStyle(0), interactive: false }).addTo(map);
    });
    const labels = L.layerGroup().addTo(map);
    const drawLabels = () => {
      labels.clearLayers(); if (map.getZoom() < 9) return;
      const b = map.getBounds();
      for (const n of Object.values(cfg.nodes)) if (typeof n.lat === 'number' && n.level !== 'country' && b.contains([n.lat, n.lng]))
        labels.addLayer(L.marker([n.lat, n.lng], { interactive: false, icon: L.divIcon({ className: 'badge-ico', html: '<div class="arealabel">' + esc(n.name) + '</div>', iconSize: [0, 0] }) }));
    };
    map.on('moveend zoomend', drawLabels); drawLabels();
    let marker = null;
    const set = (ll) => {
      if (!marker) marker = L.marker(ll, { draggable: true, icon: L.divIcon({ className: 'badge-ico', html: '<div class="pin sel"><div class="h"><span>' + (root.TMIcons ? root.TMIcons.icon('pin') : '') + '</span></div></div>', iconSize: [0, 0] }) }).addTo(map);
      else marker.setLatLng(ll);
      marker.off('dragend').on('dragend', () => { const p = marker.getLatLng(); onPick(+p.lat.toFixed(6), +p.lng.toFixed(6)); });
    };
    if (initial && initial.lat != null && initial.exact) set(start);
    map.on('click', (e) => { set(e.latlng); onPick(+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)); });
    setTimeout(() => map.invalidateSize(), 60);
    live.add(map);
    return { map, destroy: () => { live.delete(map); map.remove(); } };
  }

  root.TMMap = { LEVEL_COLORS, SEA, createPicker, loadWorld, sweep, liveCount: () => live.size, getWorld: () => ({ world, worldHi }) };
})(typeof globalThis !== 'undefined' ? globalThis : window);
