/* 我的旅行地圖 — 移除內建資料裡重複的精選地點（2026-11-19，使用者要求刪除重複）
 * 每組留下「上層比較精確」的那一筆（掛在商圈或行政區，而不是整個城市或國家），
 * 被刪那筆的別名、關鍵字併進留下的那筆；被刪的 ID 記在 mergedIds，之後還查得到是合併到哪裡。
 * 只動內建精選資料，不動使用者自己的地點、造訪、回憶。
 */
(function (root) {
  const D = root.TM_DEFAULTS; if (!D || !D.POIS) return;
  const PAIRS = [ // [留下, 刪除]
    ['poi-fk-dazaifu', 'poi-ks-dazaifu'], ['poi-km-castle', 'poi-ks-kumamoto-castle'], ['poi-tp-tpe', 'poi-tw-tp-tpe'],
    ['poi-tc-opera', 'poi-tw-tc-opera'], ['poi-tn-chihkan', 'poi-tw-tn-chihkan'], ['poi-tn-anping', 'poi-tw-tn-anping'],
    ['poi-sl-gwangjang', 'poi-kr-gwangjang'], ['poi-sl-icn', 'poi-kr-icn'], ['poi-jj-seongsan', 'poi-kr-seongsan'], ['poi-th-bkk-watarun', 'poi-bkk-watarun']];
  const byId = new Map(D.POIS.map((p) => [p.id, p])); const drop = new Set(); const log = [];
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  for (const [keep, gone] of PAIRS) {
    const k = byId.get(keep), g = byId.get(gone); if (!k || !g) continue;
    k.aliases = uniq([...(k.aliases || []), ...(g.aliases || [])]); k.keywords = uniq([...(k.keywords || []), ...(g.keywords || [])]);
    if (!k.desc && g.desc) k.desc = g.desc; if (!k.address && g.address) k.address = g.address;
    k.mergedIds = uniq([...(k.mergedIds || []), gone]); drop.add(gone); log.push(gone + ' → ' + keep);
  }
  if (drop.size) { const keep = D.POIS.filter((p) => !drop.has(p.id)); D.POIS.length = 0; D.POIS.push(...keep); }
  D.DEDUPED = log;
})(typeof globalThis !== 'undefined' ? globalThis : window);
