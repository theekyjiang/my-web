/* 我的旅行地圖 — Form System：日期區間選擇器、新增旅行 5 步驟
 * 日期：第一次點＝開始日，第二次點＝結束日；點到比開始日早會自動交換；可以只選開始日；可以拖曳連續選取；跨月、跨年。
 * 旅行：STEP 01 去哪裡 → 02 什麼時候 → 03 誰一起去 → 04 想留下什麼 → 05 建立。
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc, $ = UI.$;
  const R = () => S.repo, db = () => S.repo.db;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(m + 1) + '-' + pad(d);
  const fmt = (s) => (s ? s.replace(/-/g, '/') : '');
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const nights = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  /* ── 日期區間 ── */
  /** st = { view: 'YYYY-MM', picking: 'start'|'end'|null }；日期存在 draft.startDate / draft.endDate */
  UI.dateRangeHtml = (d, st) => {
    const s = d.startDate || '', e = d.endDate || '';
    if (!st.view) st.view = (s || UI.today()).slice(0, 7);
    if (st.picking === undefined) st.picking = s ? (e ? null : 'end') : 'start';
    const [vy, vm] = st.view.split('-').map(Number);
    const months = [[vy, vm - 1], vm === 12 ? [vy + 1, 0] : [vy, vm]];
    const today = UI.today();
    const MON_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
    const cal = (y, m) => {
      const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
      // 月份標題：文字不變（2026 年 3 月），另外帶上英文月份（data-en），讓主題決定月份標題的版式
      let h = '<div class="dr-m"><div class="dr-mh" data-en="' + MON_EN[m] + '" data-mm="' + String(m + 1).padStart(2, '0') + '">' + y + ' 年 ' + (m + 1) + ' 月</div><div class="dr-g">' + WD.map((w, i) => '<span class="dr-w' + (i === 0 || i === 6 ? ' we' : '') + '">' + w + '</span>').join('');
      for (let i = 0; i < first; i++) h += '<span></span>';
      for (let k = 1; k <= days; k++) {
        const ds = iso(y, m, k);
        const cls = ['dr-d'];
        if (ds === s) cls.push('s');
        if (ds === e) cls.push('e');
        if (s && e && ds > s && ds < e) cls.push('in');
        if (s && e && s !== e) { if (ds === s) cls.push('rs'); if (ds === e) cls.push('re'); }
        if (ds === today) cls.push('today');
        if ((first + k - 1) % 7 === 0 || (first + k - 1) % 7 === 6) cls.push('we'); // 週末（主題可以整欄上色）
        h += '<button type="button" class="' + cls.join(' ') + '" data-a="drPick" data-x="' + ds + '">' + k + '</button>';
      }
      return h + '</div></div>';
    };
    const box = (k, label, val) => '<button type="button" class="dr-box' + (st.picking === k ? ' on' : '') + (val ? '' : ' empty') + '" data-a="drMode" data-x="' + k + '"><small>' + label + '</small><b>' + (val ? esc(fmt(val)) : '尚未設定') + '</b></button>';
    const hint = st.picking === 'start' ? '點選開始日期' : st.picking === 'end' ? (s ? '再點一下結束日期（也可以之後再選）' : '點選結束日期') : s && e ? (nights(s, e) + 1) + ' 天 ' + nights(s, e) + ' 夜' : '';
    return '<div class="dr">' +
      '<div class="dr-sum">' + box('start', '開始日期', s) + '<span class="dr-arrow">→</span>' + box('end', '結束日期', e) + '</div>' +
      '<div class="dr-bar"><span class="dr-hint">' + esc(hint) + '</span>' + (s || e ? '<button type="button" class="linkbtn" data-a="drClear">清除</button>' : '') + '</div>' +
      '<div class="dr-nav"><button type="button" class="roundbtn sm" data-a="drMonth" data-x="-1" aria-label="上個月">‹</button><button type="button" class="linkbtn" data-a="drToday">回到今天</button><button type="button" class="roundbtn sm" data-a="drMonth" data-x="1" aria-label="下個月">›</button></div>' +
      '<div class="dr-cal" data-dr>' + months.map(([y, m]) => cal(y, m)).join('') + '</div></div>';
  };
  /* ── 日期欄位（共用）：平常只顯示日期；點欄位才從底部開啟日曆（calendarOpen 只在點擊後為 true），按「完成」寫回並收起 ──
   * spec：'f:欄位'（目前頁面草稿）、'i:輸入處理名稱[:索引]'（呼叫 A.i_xxx）、'n:newTrip:欄位' */
  const fmtLong = (v) => { if (!v) return ''; const [y, m, d] = v.split('-').map(Number); return y + '年' + m + '月' + d + '日（' + WD[new Date(y, m - 1, d).getDay()] + '）'; };
  UI.fmtDateLong = fmtLong;
  UI.dateField = (value, spec, opt) => {
    opt = opt || {};
    return '<button type="button" class="df' + (value ? '' : ' empty') + '" data-a="dfOpen" data-x="' + esc(spec) + '" data-y="' + esc(value || '') + '"' + (opt.label ? ' aria-label="' + esc(opt.label) + '"' : '') + '>' + UI.icon('calendar') + '<b>' + esc(value ? fmtLong(value) : opt.placeholder || '選擇日期') + '</b></button>';
  };
  A.dfOpen = (spec, el) => {
    const v = (el && el.dataset.y) || '';
    UI.openSheet('datePick', { spec, value: v, orig: v, view: (v || UI.today()).slice(0, 7), prev: S.sheet });
  };
  UI.sheets.datePick = (sp) => {
    const [vy, vm] = sp.view.split('-').map(Number); const y = vy, m = vm - 1;
    const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), today = UI.today();
    let g = WD.map((w, i) => '<span class="dr-w' + (i === 0 || i === 6 ? ' we' : '') + '">' + w + '</span>').join('');
    for (let i = 0; i < first; i++) g += '<span></span>';
    for (let k = 1; k <= days; k++) { const ds = iso(y, m, k); g += '<button type="button" class="dr-d' + (ds === sp.value ? ' s' : '') + (ds === today ? ' today' : '') + '" data-a="dpDay" data-x="' + ds + '">' + k + '</button>'; }
    return { title: '選擇日期',
      body: '<div class="dp-now">' + (sp.value ? esc(fmtLong(sp.value)) : '尚未選擇') + '</div>' +
        '<div class="dr-nav"><button type="button" class="roundbtn sm" data-a="dpMonth" data-x="-1" aria-label="上個月">‹</button><b class="dp-mh">' + y + ' 年 ' + (m + 1) + ' 月</b><button type="button" class="roundbtn sm" data-a="dpMonth" data-x="1" aria-label="下個月">›</button></div>' +
        '<div class="dr-m"><div class="dr-g">' + g + '</div></div><div class="dp-tools"><button type="button" class="linkbtn" data-a="dpToday">今天</button>' + (sp.value ? '<button type="button" class="linkbtn" data-a="dpClear">清除</button>' : '') + '</div>',
      foot: '<div class="btnrow dp-foot"><button class="btn" data-a="dpCancel">取消</button>' + (sp.value ? '<button class="btn pri" data-a="dpDone">完成</button>' : '') + '</div>' };
  };
  A.dpDay = (ds) => { SP().value = ds; A.dpDone(); }; // 選完立即關閉
  A.dpMonth = (x) => { const sp = SP(); let [y, m] = sp.view.split('-').map(Number); m += +x; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } sp.view = y + '-' + pad(m); UI.renderSheet(); };
  A.dpToday = () => { const sp = SP(); sp.value = UI.today(); sp.view = sp.value.slice(0, 7); UI.renderSheet(); };
  A.dpClear = () => { SP().value = ''; UI.renderSheet(); };
  const backTo = (prev) => { S.sheet = prev || null; S.dialog = null; UI.renderSheet(); };
  const repaint = (prev) => { if (prev) { UI.renderSheet(); return; } const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  A.dpCancel = () => { const sp = SP(); backTo(sp.prev); if (!sp.prev) UI.closeSheet(); };
  A.dpDone = () => {
    const sp = SP(); const v = sp.value || ''; const parts = sp.spec.split(':');
    backTo(sp.prev); if (!sp.prev) UI.closeSheet();
    if (parts[0] === 'f') { const pp = UI.top().params; (pp.draft || pp)[parts[1]] = v; }
    else if (parts[0] === 'n') { UI.top().params[parts[1]][parts[2]] = v; }
    else if (parts[0] === 'i') { const fn = A['i_' + parts[1]]; if (fn) fn(v, { value: v, dataset: { idx: parts[2] || '' } }); }
    repaint(sp.prev);
  };
  /* 旅程的開始／結束：兩個欄位，點任一個才開日曆（底部面板，可以選區間），完成後收起 */
  UI.dateRangeFieldHtml = (d, target) => {
    const box = (k, label, val) => '<button type="button" class="dr-box' + (val ? '' : ' empty') + '" data-a="drOpen" data-x="' + k + '" data-y="' + esc(target || 'sheet') + '"><small>' + label + '</small><b>' + (val ? esc(fmt(val)) : '尚未設定') + '</b></button>';
    const s = d.startDate || '', e = d.endDate || '';
    return '<div class="dr"><div class="dr-sum">' + box('start', '開始日期', s) + '<span class="dr-arrow">→</span>' + box('end', '結束日期', e) + '</div>' + (s && e ? '<p class="dr-hint" style="margin:6px 2px 0">' + (nights(s, e) + 1) + ' 天 ' + nights(s, e) + ' 夜</p>' : '') + '</div>';
  };
  const rangeTarget = (target, prev) => (target === 'newTrip' ? UI.top().params.newTrip : target === 'page' ? UI.top().params.draft : prev && prev.params.draft);
  A.drOpen = (k, el) => {
    const target = (el && el.dataset.y) || 'sheet'; const prev = S.sheet; const t = rangeTarget(target, prev) || {};
    const draft = { startDate: t.startDate || '', endDate: t.endDate || '' };
    UI.openSheet('drSheet', { draft, dr: { picking: k, view: ((k === 'end' ? draft.endDate || draft.startDate : draft.startDate) || UI.today()).slice(0, 7) }, prev, target });
  };
  UI.sheets.drSheet = (sp) => ({ title: '選擇旅行日期', body: UI.dateRangeHtml(sp.draft, sp.dr), foot: '<div class="btnrow dp-foot"><button class="btn" data-a="drCancel">取消</button><button class="btn pri" data-a="drDone">完成</button></div>' });
  A.drCancel = () => { const sp = SP(); backTo(sp.prev); if (!sp.prev) UI.closeSheet(); };
  A.drDone = () => {
    const sp = SP(); backTo(sp.prev); if (!sp.prev) UI.closeSheet();
    const t = rangeTarget(sp.target, sp.prev); if (t) { t.startDate = sp.draft.startDate; t.endDate = sp.draft.endDate; }
    repaint(sp.prev);
  };
  const drCtx = () => { const sp = SP(); return sp && sp.dr ? { d: sp.draft, st: sp.dr } : null; };
  const drRedraw = () => { const sb = document.querySelector('.sheet .sb'); const y = sb ? sb.scrollTop : 0; UI.renderSheet(); const sb2 = document.querySelector('.sheet .sb'); if (sb2) sb2.scrollTop = y; };
  /** 點一天：開始 → 結束；比開始早就交換；同一天＝當日來回 */
  UI.drApply = (d, st, ds) => {
    const s = d.startDate || '', e = d.endDate || '';
    if (st.picking === 'start') {
      if (e && ds > e) { d.startDate = e; d.endDate = ds; } else d.startDate = ds;
      st.picking = d.endDate ? null : 'end';
    } else if (st.picking === 'end' && s) {
      if (ds < s) { d.startDate = ds; d.endDate = s; } else d.endDate = ds;
      st.picking = null;
    } else { d.startDate = ds; d.endDate = ''; st.picking = 'end'; }
  };
  A.drPick = (ds) => { const c = drCtx(); if (!c) return; if (c.st.dragged) { c.st.dragged = false; return; } UI.drApply(c.d, c.st, ds); drRedraw();
    // 選完結束日 → 自動關閉日曆、回到表單
    if (S.sheet && S.sheet.name === 'drSheet' && c.st.picking === null && c.d.startDate && c.d.endDate) setTimeout(() => { if (S.sheet && S.sheet.name === 'drSheet') A.drDone(); }, 220); };
  A.drMode = (k) => { const c = drCtx(); c.st.picking = c.st.picking === k ? null : k; drRedraw(); };
  A.drClear = () => { const c = drCtx(); c.d.startDate = ''; c.d.endDate = ''; c.st.picking = 'start'; drRedraw(); };
  A.drMonth = (n) => { const c = drCtx(); let [y, m] = c.st.view.split('-').map(Number); m += +n; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } c.st.view = y + '-' + pad(m); drRedraw(); };
  A.drToday = () => { const c = drCtx(); c.st.view = UI.today().slice(0, 7); drRedraw(); };
  /** 拖曳連續選取：按住第一天，滑到最後一天放開 */
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('.dr-cal .dr-d'); if (!b || !drCtx()) return;
    drag = { from: b.dataset.x, to: b.dataset.x, moved: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY); const b = el && el.closest && el.closest('.dr-cal .dr-d');
    if (!b || b.dataset.x === drag.to) return;
    drag.to = b.dataset.x; drag.moved = true;
    const [a, z] = [drag.from, drag.to].sort();
    document.querySelectorAll('.dr-cal .dr-d').forEach((x) => { const v = x.dataset.x; x.classList.toggle('drag', v >= a && v <= z); });
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return; const g = drag; drag = null;
    if (!g.moved) return;
    const c = drCtx(); if (!c) return;
    const [a, z] = [g.from, g.to].sort();
    c.d.startDate = a; c.d.endDate = z; c.st.picking = null; c.st.dragged = true;
    setTimeout(() => { c.st.dragged = false; }, 400);
    drRedraw();
  });

  /* ── 新增旅行：5 步驟 ── */
  const STEPS = [['01', '這趟旅行去哪裡？', '搜尋或選擇目的地，可以多個、可以跨國，順序就是路線。'], ['02', '什麼時候去？', '點開始日期，再點結束日期。只知道出發日也可以先存。'], ['03', '誰一起去？', '選擇同行者，之後也可以再改。'], ['04', '想留下什麼？', '幫這趟旅行取個名字，寫下期待或備註。'], ['05', '建立旅行', '確認一下，就可以出發了。']];
  /** 12 個主題的新增旅行流程：步驟順序與步驟名稱依主題的出版語言不同（step＝邏輯步驟 0 目的地／1 日期／2 同行者／3 名稱備註／4 確認） */
  const FLOW = { jp: [1, 0, 2, 3, 4], us: [3, 0, 1, 2, 4], kr: [3, 1, 0, 2, 4], fr: [0, 1, 3, 2, 4], ch: [0, 1, 2, 3, 4], uk: [1, 0, 3, 2, 4], th: [0, 2, 1, 3, 4], es: [3, 0, 1, 2, 4], au: [0, 1, 2, 3, 4], mx: [3, 2, 0, 1, 4] };
  const KICK = {
    tw: ['R1 目的地', 'R2 日期', 'R3 同行', 'R4 名稱', 'R5 出發'],
    jp: ['LOCATION 所在', 'DATE 日付', 'WITH 同行', 'TITLE 題名', 'RECORD 記録'],
    us: ['DESTINATION', 'DATES', 'CREW', 'THE TRIP', 'THE LEDGER'],
    kr: ['PLACES', 'DATES', 'WITH', 'TRIP NAME', 'REVIEW'],
    fr: ['Destination', 'Dates', 'Avec', 'Titre & note', 'Sommaire'],
    it: ['DESTINAZIONE', 'DATE', 'CON', 'TITOLO', 'RIEPILOGO'],
    ch: ['DEST.', 'DATE', 'WITH', 'FILE', 'REVIEW'],
    uk: ['DESTINATION', 'DATE', 'COMPANIONS', 'NOTES', 'THE GAZETTE ENTRY'],
    th: ['WHERE TO', 'WHEN', 'WHO\'S IN', 'TITLE', 'LET\'S GO'],
    es: ['DESTINO', 'FECHAS', 'CON', 'TÍTULO', 'RESUMEN'],
    au: ['ROUTE', 'DATES', 'CREW', 'NAME', 'TRAILHEAD'],
    mx: ['DESTINO', 'FECHAS', 'CON', 'NOMBRE', '¡VÁMONOS!'],
  };
  const flowOf = () => { const id = UI.rtxNow && UI.rtxNow(); return (id && FLOW[id]) || [0, 1, 2, 3, 4]; };
  UI.tripFlow = flowOf;
  const suggestName = (d) => {
    const names = (d.destinations || []).map((x) => TM.destName(S.cfg, x)).filter(Boolean);
    const y = (d.startDate || '').slice(0, 4);
    return names.length ? (y ? y + ' ' : '') + names.slice(0, 3).join('・') + (names.length > 3 ? '…' : '') : '';
  };
  UI.tripSuggestName = suggestName;
  A.newTrip = () => UI.openSheet('tripNew', { step: flowOf()[0], draft: { name: '', startDate: '', endDate: '', countryId: null, destinations: [], participants: [], notes: '' }, dest: UI.newDestState('trip'), dr: {} });
  UI.sheets.tripNew = (sp) => {
    const d = sp.draft, k = sp.step, F = flowOf(), pos = Math.max(0, F.indexOf(k)), rx = UI.rtxNow && UI.rtxNow();
    const [, title, sub] = STEPS[k]; const no = String(pos + 1).padStart(2, '0');
    const kick = rx && KICK[rx] ? KICK[rx][k] : 'STEP ' + no + ' / 05';
    const prog = '<div class="wiz-prog">' + F.map((x, i) => '<i class="' + (i < pos ? 'done' : i === pos ? 'on' : '') + '"><span>' + esc(rx && KICK[rx] ? KICK[rx][x] : '') + '</span></i>').join('') + '</div>';
    let body = '';
    if (k === 0) {
      if (!sp.dest) sp.dest = UI.newDestState('trip');
      body = UI.destListHtml((d.destinations || []).map((x) => TM.resolveNode(S.cfg, x)), 'tripDraft') + '<div class="dpanel wiz-dest">' + UI.destPickerHtml(sp.dest) + '</div>';
    } else if (k === 1) {
      body = UI.dateRangeFieldHtml(d, 'sheet');
    } else if (k === 2) {
      const people = (S.cfg.companions || []).filter((c) => !c.hidden && !c.removed);
      const n = (d.participants || []).length + (d.meAbsent ? 0 : 1);
      body = UI.mePickHtml(d) + '<div class="field" style="margin-top:12px"><label>同行者</label>' + UI.personPickHtml(d.participants) + '</div>' +
        '<p class="muted" style="margin-top:12px">' + (d.meAbsent ? '這趟旅行沒有我・' : '') + (n ? '共 ' + n + ' 位' : '還沒有選人') + ((d.participants || []).length ? '' : d.meAbsent ? '' : '・一個人的旅行也很好，可以直接下一步。') + '</p>';
    } else if (k === 3) {
      if (!d.name && !sp.nameTouched) d.name = suggestName(d);
      body = '<div class="field"><label>旅行名稱</label><input class="inp" data-i="tripName" value="' + esc(d.name) + '" placeholder="例：2027 京都＋大阪＋奈良"></div>' +
        '<div class="field"><label>期待／備註（選填）</label><textarea class="inp" data-f="notes" rows="4" placeholder="想吃的、想去的、想買的，或只是一句心情">' + esc(d.notes || '') + '</textarea></div>' +
        ((d.destinations || []).length ? UI.memoriesBox(TM.nodeCountry(S.cfg, TM.resolveNode(S.cfg, d.destinations[0])), { title: '上次旅行留下的提醒' }) : '');
    } else {
      const names = (d.destinations || []).map((x) => TM.destName(S.cfg, x));
      const people = (d.meAbsent ? [] : [UI.myName()]).concat((d.participants || []).map((id) => (S.cfg.companions || []).find((c) => c.id === id)).filter(Boolean).map((c) => c.label));
      const row = (l, v, step) => '<button type="button" class="wiz-row" data-a="wizGo" data-x="' + step + '"><small>' + l + '</small><b>' + (v ? esc(v) : '<i>尚未設定</i>') + '</b><span>修改</span></button>';
      body = '<div class="wiz-sum">' + row('DESTINATION', names.join(' → '), 0) + row('DATE', d.startDate ? fmt(d.startDate) + (d.endDate && d.endDate !== d.startDate ? ' → ' + fmt(d.endDate) : d.endDate ? '（當天）' : '（結束日之後再選）') : '', 1) +
        row('WITH', people.join('・') || '（沒有人）', 2) + row('NAME', d.name || suggestName(d), 3) + (d.notes ? row('NOTE', d.notes, 3) : '') + '</div>';
    }
    const last = pos === F.length - 1;
    // 主題有自己的內頁組成（韓國、瑞士）：步驟標題與內頁 DOM 由主題決定；動作、驗證、儲存仍是這裡同一套
    const comp = rx && UI.rtWizard && UI.rtWizard[rx];
    const inner = comp ? comp({ sp, d, k, pos, F }) : '<div class="wiz-h" data-no="' + no + '"><small>' + esc(kick) + '</small><h2>' + title + '</h2><p>' + sub + '</p></div>' + body;
    return { title: '新增旅行', cls: 'wiz' + (comp ? ' wiz-' + rx : ''),
      body: prog + inner,
      foot: (pos ? '<button type="button" class="btn" data-a="wizPrev">上一步</button>' : '<button type="button" class="btn" data-a="closeSheet">取消</button>') +
        (k === 1 && !d.startDate ? '<button type="button" class="btn" data-a="wizNext">之後再選</button>' : '') +
        '<button type="button" class="btn pri" style="flex:2" data-a="' + (last ? 'wizCreate' : 'wizNext') + '">' + (last ? '建立旅行' : '下一步') + '</button>',
      after: UI.destAfter };
  };
  A.i_tripName = (v) => { const sp = SP(); sp.draft.name = v; sp.nameTouched = true; };
  A.wizGo = (k) => { SP().step = +k; UI.renderSheet(); };
  A.wizPrev = () => { const sp = SP(); const F = flowOf(); sp.step = F[Math.max(0, F.indexOf(sp.step) - 1)]; if (sp.step === 0) sp.dest = UI.newDestState('trip'); UI.renderSheet(); };
  A.wizNext = () => {
    const sp = SP(); const d = sp.draft;
    if (sp.step === 0 && !(d.destinations || []).length) return UI.toast('先選一個目的地（之後也可以再加）');
    const F = flowOf(); sp.step = F[Math.min(F.length - 1, F.indexOf(sp.step) + 1)];
    if (sp.step === 0) sp.dest = UI.newDestState('trip');
    UI.renderSheet();
    const sb = document.querySelector('.sheet .sb'); if (sb) sb.scrollTop = 0;
  };
  A.wizCreate = async () => {
    const sp = SP(); const d = sp.draft;
    if (!d.name || !d.name.trim()) d.name = suggestName(d) || '我的旅行';
    d.destinations = (d.destinations || []).map((x) => TM.resolveNode(S.cfg, x));
    if (d.destinations.length) d.countryId = TM.nodeCountry(S.cfg, d.destinations[0]);
    const t = await UI.async(() => R().createTrip(d), '✓ 已建立旅行');
    if (t) { UI.closeSheet(); UI.go('trip', { id: t.id }); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
