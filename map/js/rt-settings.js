/* 我的旅行地圖 — 旅行風格設定（2026-11-12 改版）
 * 只有兩件事：主題（Theme＝視覺骨架）、色彩（Color Variant＝配色）。兩者分開、可以自由組合。
 * 沒有「完整預設」「推薦組合」。旅行資料完全不受影響。 */
(function (root) {
  const UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const RG = root.TMRegional, TT = root.TMThemes;
  const P = () => UI.top().params;
  const ORDER = RG.RT.ORDER, NAME_ZH = RG.RT.NAME_ZH;
  const CFIELDS = [['primary', '主色'], ['secondary', '輔色'], ['background', '背景色'], ['text', '文字色'], ['accent', 'Accent']];
  const st = () => UI.rt.settings();
  const vName = (id) => (RG.VARIANTS.find((v) => v[0] === id) || ['', '主題原色'])[1];
  UI.themeName = () => { const s = st(); return '主題：' + (s.mode === 'auto' ? '依國家自動' : NAME_ZH[s.mode] + '｜' + RG.THEMES[s.mode].nameEn) + '　色彩：' + vName(s.color); };

  UI.views.theme = (p) => {
    const s = st();
    if (!p.draft) p.draft = Object.assign({}, s.custom || defaultsFor(s));
    const sw = (v) => { const r = RG.resolveWith(s.mode === 'auto' ? 'global' : s.mode, Object.assign({}, s, { color: v[0] })); return '<button class="rt-sw' + (s.color === v[0] && !(p.customOpen && v[0] !== 'custom') ? ' on' : '') + '" data-a="' + (v[0] === 'custom' ? 'rtCustomOpen' : 'rtColor') + '" data-x="' + v[0] + '"><i style="background:' + (v[0] === 'custom' ? 'conic-gradient(#A8322A,#C49A33,#2F5D45,#1F4E79,#A8322A)' : r.colors.primary) + '"></i><span>' + esc(v[1]) + '</span></button>'; };
    const custom = p.customOpen ? '<section class="rt-custom" data-rt-custom><h3>自訂色彩</h3><p class="muted" style="margin:0 0 8px;font-size:13px">選色後下面的預覽會立即更新；按「套用到網站」才會生效。語意色（錯誤、警告、成功）固定，避免看不清楚。</p>' +
      '<div class="cgrid">' + CFIELDS.map(([k, l]) => '<label class="cfield"><input type="color" data-i="rtC" data-k="' + k + '" value="' + esc(p.draft[k] || '#888888') + '"><span>' + esc(l) + '</span></label>').join('') + '</div>' +
      '<div class="rt-custom-pv" id="rtCustomPv">' + UI.rtPreview(s.mode === 'auto' || s.mode === 'global' ? 'jp' : s.mode, { st: Object.assign({}, s, { color: 'custom' }), draft: p.draft }) + '</div>' +
      '<div class="btnrow" style="margin-top:10px"><button class="btn" data-a="rtCustomCancel">取消</button><button class="btn" data-a="rtCustomReset">恢復主題預設色</button><button class="btn pri" style="flex:2" data-a="rtCustomApply">套用到網站</button></div></section>' : '';
    return { live: true,
      html: UI.ds.pageHeader({ eyebrow: 'MY STYLE', title: '我的旅行風格', back: true, sub: '同一份旅行資料，在 ' + RG.RT.ORDER.length + ' 種國家設計語言下的樣子。點卡片看完整預覽，在預覽裡套用。' }) +
        '<div class="rt-now">目前：<b>' + esc(s.mode === 'auto' ? '依國家自動' : NAME_ZH[s.mode] || '全站') + '</b> × <b>' + esc(vName(s.color)) + '</b>' +
        '<button class="chip sm' + (s.mode === 'auto' ? ' on' : '') + '" style="margin-left:auto" data-a="rtMode" data-x="auto">依國家自動</button></div>' +
        UI.rtThemeGrid() +
        UI.ds.section('色彩', { kicker: 'COLOR · 第二層' }) + '<p class="muted" style="margin:-4px 0 8px;font-size:12.5px">色彩只改配色（主色、強調、背景與文字搭配、色塊、地圖重點、按鈕、邊框）；版面、字體、圖片比例、地圖處理由主題決定。</p>' +
        '<div class="rt-sws">' + RG.VARIANTS.map(sw).join('') + '</div>' + custom +
        UI.ds.section('主題怎麼繼承', { kicker: 'INHERITANCE' }) + inherit() +
        UI.ds.section('地球效能') + perfHtml(),
      after: () => { UI.rtPreviewFit(); UI.rtPreviewMaps && UI.rtPreviewMaps(); } };
  };
  function defaultsFor(s) { const r = RG.resolve(s.mode === 'auto' ? 'global' : s.mode); const c = r.colors; return { primary: c.primary, secondary: c.secondary, background: c.background, text: c.textPrimary, accent: c.accent }; }
  function inherit() {
    const rows = [['global', '首頁、搜尋、收藏等全站頁面'], ['jp', '日本的國家／城市／地點頁：覆寫色彩、字體、版面骨架'], ['jp-okinawa', '沖繩：只覆寫色彩，字體與版面繼承日本']];
    return '<ol class="rt-chain">' + rows.map(([id, d]) => { const r = RG.resolve(id); return '<li><b>' + esc(r.chain.join(' → ')) + '</b><span>' + esc(d) + '</span><i style="background:' + r.colors.primary + '"></i></li>'; }).join('') + '</ol>' +
      '<p class="muted" style="font-size:12px">旅行也可以指定自己的主題（Trip Theme）；沒有指定就繼承國家。沒有設定的值一律往上一層找。</p>';
  }
  const PERF = [['auto', '自動', '舊手機或畫面變慢時自動降低'], ['standard', '標準', '較細的國界、平滑動畫'], ['performance', '省電／效能', '較粗的國界；拖曳、縮放、點擊都保留']];
  const perfNow = () => { try { return localStorage.getItem('tm.perf') || 'auto'; } catch (e) { return 'auto'; } };
  function perfHtml() { const cur = perfNow(); return '<div class="list">' + PERF.map(([k, l, d]) => '<button class="row" data-a="perfSet" data-x="' + k + '"><span class="ic">' + UI.icon(cur === k ? 'check' : 'globe') + '</span><span class="body"><span class="nm">' + l + '</span><span class="meta">' + d + '</span></span></button>').join('') + '</div>'; }

  // 單一主題的完整預覽（原本的大型章節預覽）
  A.rtMode = async (id) => { await UI.rt.save({ mode: id }); UI.toast('✓ 已儲存：主題 ' + (id === 'auto' ? '依國家自動' : NAME_ZH[id])); };
  A.rtColor = async (id) => { P().customOpen = false; await UI.rt.save({ color: id }); UI.toast('✓ 已儲存：色彩 ' + vName(id)); };
  A.rtCustomOpen = () => { const p = P(); p.customOpen = true; p.draft = Object.assign({}, st().custom || defaultsFor(st())); UI.render(); setTimeout(() => { const el = $('[data-rt-custom]'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); };
  A.rtCustomCancel = () => { P().customOpen = false; UI.render(); };
  // 恢復主題預設色：色彩層回到「主題原色」；自訂色彩的值保留，之後按「自訂」還能再套用
  A.rtCustomReset = async () => { const p = P(); p.customOpen = false; await UI.rt.save({ color: 'theme' }); UI.toast('✓ 已儲存：已恢復主題預設色（自訂色彩保留）'); };
  A.rtCustomApply = async () => { const p = P(); const custom = Object.assign({}, p.draft); p.customOpen = false; await UI.rt.save({ color: 'custom', custom }); UI.toast('✓ 已儲存：自訂色彩已套用'); };
  let tmr = null;
  A.i_rtC = (v, el) => {
    const p = P(); p.draft[el.dataset.k] = v;
    // 只更新預覽區，不重畫整頁（輸入不中斷）
    clearTimeout(tmr); tmr = setTimeout(() => {
      const s = st(); const box = $('#rtCustomPv'); if (box) { box.innerHTML = UI.rtPreview(s.mode === 'auto' || s.mode === 'global' ? 'jp' : s.mode, { st: Object.assign({}, s, { color: 'custom' }), draft: p.draft }); UI.rtPreviewFit(); }
    }, 60);
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
