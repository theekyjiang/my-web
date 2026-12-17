/* 我的旅行地圖 — 商圈「行程規劃」資訊（附加顯示；不改既有畫面，只在商圈頁後面多一段） */
(function (root) {
  const UI = root.UI; if (!UI) return;
  const S = UI.S, esc = UI.esc;
  const kv = (rows) => { const r = rows.filter((x) => x[1] && (!Array.isArray(x[1]) || x[1].length)); return r.length ? '<dl class="poi-kv">' + r.map((x) => '<dt>' + esc(x[0]) + '</dt><dd>' + esc(Array.isArray(x[1]) ? x[1].join('、') : x[1]) + '</dd>').join('') + '</dl>' : ''; };
  const sec = (t, en) => (UI.ds && UI.ds.section ? UI.ds.section(t, { en }) : '<h3>' + esc(t) + '</h3>');
  const grp = (t, en, rows) => { const b = kv(rows); return b ? sec(t, en) + b : ''; };
  UI.guideHtml = (g) => {
    if (!g) return '';
    if (g.v !== 2) return sec('今天要去這裡嗎？', 'PLAN') + kv([['區域類型', g.type], ['特色', g.feature], ['適合', g.suits], ['最佳時段', g.best], ['怎麼去', g.go], ['最近車站', g.station], ['代表景點', g.sights], ['購物', g.shop], ['吃', g.food], ['親子', g.kids], ['晚上', g.night], ['建議停留', g.stay], ['下一站', g.next], ['可以跳過的情況', g.skip], ['雨天', g.rain]]);
    return grp('今天要去這裡嗎？', 'PLAN', [['必去程度', g.must], ['適合', g.types], ['以什麼為主', g.focus], ['時間不夠時保留', g.keep], ['累了可以跳過', g.skipT]]) +
      grp('商圈', 'AREA', [['類型', g.type], ['定位', g.pos], ['主要特色', g.feat]]) +
      grp('時間', 'TIME', [['最適合', g.best], ['時段', g.slots], ['建議停留', g.stay], ['半日行程', g.half], ['一日行程', g.full]]) +
      grp('交通', 'ACCESS', [['最近車站', g.st], ['路線', g.lines], ['步行', g.walk], ['方便程度', g.ease], ['轉乘', g.xfer], ['需要租車', g.car], ['公車', g.bus], ['自駕', g.drive]]) +
      grp('景點', 'SIGHTS', [['代表景點', g.sights], ['地標', g.land], ['親子景點', g.kidsp], ['季節', g.season], ['海岸', g.coast], ['觀景', g.view]]) +
      grp('購物', 'SHOP', [['百貨', g.dept], ['超市', g.superm], ['藥妝', g.drug], ['雜貨', g.goods], ['服飾', g.cloth], ['鞋', g.shoes], ['美妝', g.beauty], ['地區限定', g.local], ['親子用品', g.kidsgoods]]) +
      grp('吃', 'FOOD', [['代表美食', g.eat], ['家庭餐', g.fam], ['快速', g.fast], ['晚餐', g.dinner], ['咖啡', g.cafe], ['甜點', g.sweet]]) +
      grp('親子', 'KIDS', [['推車', g.stroller], ['育嬰室', g.nursing], ['室內備案', g.indoor], ['幼兒適合', g.toddler], ['雨天適合', g.rain], ['天候影響', g.weather]]) +
      grp('動線', 'ROUTE', [['鄰近商圈', g.near], ['可接續', g.chain], ['下一站', g.next], ['建議方向', g.dir], ['不要硬串', g.avoid]]);
  };
  UI.portHtml = (p) => !p ? '' : sec('郵輪港資訊', 'PORT') + kv([['所在城市', p.city], ['離市中心', p.dist], ['離機場', p.airport], ['到市中心', p.toCity], ['計程車', p.taxi], ['大眾交通', p.transit], ['附近商圈', p.near], ['附近景點', p.sights], ['停靠時間', p.time], ['建議岸上行程', p.shore], ['雨天', p.rain], ['親子適合度', p.kids], ['郵輪注意', p.context]]);
  const bd = UI.bdToolsHtml;
  if (bd) UI.bdToolsHtml = (id) => { const n = S.cfg.nodes[id]; return bd(id) + (n && n.guide ? UI.guideHtml(n.guide) : ''); };

  const poi = UI.views && UI.views.poi;
  if (poi) UI.views.poi = (a) => { const r = poi(a); const p = S.cfg.pois[a.id]; if (r && r.html && p && p.port) r.html = r.html.replace('<div class="poi-acts">', UI.portHtml(p.port) + '<div class="poi-acts">'); return r; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
