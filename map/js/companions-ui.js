/* 我的旅行地圖 — 同行者畫面（2026-11-12）
 * 列表：「我」（個人 Profile，不需要關係）＋同行者（頭像、姓名、關係）；點人物 → 同行者資料 → 編輯（頭像、姓名、關係、備註、停用／刪除）。
 * 2026-11-14：「我」不是一般同行者 → 關係選項沒有「自己」；刪除改用 App 內對話框（手機 App 會擋掉瀏覽器的 confirm，之前按了沒反應）。
 * 關係用選項面板；只有「其他」才出現輸入框。頭像：一律從頭像庫選（含「自訂」上傳）。 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc;
  const R = () => S.repo, db = () => S.repo.db;
  const SP = () => (S.sheet ? S.sheet.params : null);
  const people = (all) => (S.cfg.companions || []).filter((c) => !c.removed && !c.legacySelf && c.relationship !== 'self' && (all || !c.hidden));
  const person = (id) => (S.cfg.companions || []).find((c) => c.id === id) || null;

  /** 任何頁面引用同行者頭像都用這一個（讀同一份 Companion 資料） */
  UI.personAvatar = (c, size) => {
    size = size || 40;
    const st = 'width:' + size + 'px;height:' + size + 'px';
    if (!c) return '<span class="pav" style="' + st + '"></span>';
    const a = c.avatar;
    if (a && a.type === 'photo' && a.dataUrl) return '<span class="pav" style="' + st + '"><img src="' + esc(a.dataUrl) + '" alt=""></span>';
    if ((a && a.type === 'photo' && a.photo) || c.photo) return '<span class="pav" style="' + st + '"><img loading="lazy" src="' + esc(root.TMS.thumbUrl((a && a.photo) || c.photo)) + '" alt=""></span>';
    return '<span class="pav init" style="' + st + ';font-size:' + Math.round(size * 0.4) + 'px">' + esc((c.label || c.name || '?').slice(0, 1)) + '</span>';
  };
  UI.personRel = (c) => TM.relText(c) || '';

  /* ── 列表 ── */
  UI.views.people = () => {
    const on = people(false), off = people(true).filter((c) => c.hidden);
    const card = (c) => { const st = R().companionStats(c.id);
      return '<button class="pc' + (c.hidden ? ' off' : '') + '" data-a="personOpen" data-x="' + esc(c.id) + '">' + UI.personAvatar(c, 56) + '<b>' + esc(c.label) + '</b><small>' + esc(UI.personRel(c) || '關係未設定') + '</small>' + (st.trips.length ? '<i>' + st.trips.length + ' 趟</i>' : '') + '</button>'; };
    return { live: true, html: UI.ds.pageHeader({ eyebrow: 'FELLOW TRAVELERS', title: '同行者', sub: on.length + ' 位旅伴・在每一趟旅行裡選擇', back: true, right: '<button class="ds-pill" data-a="personEdit" data-x="">＋ 新增同行者</button>' }) +
      '<div class="pc-grid"><button class="pc me" data-a="profileEdit">' + (UI.userAvatar ? UI.userAvatar(56) : '') + '<b>' + esc(UI.myName()) + '</b><small>我（旅行手冊的主人）</small></button>' + on.map(card).join('') + '</div>' + (on.length ? '' : UI.ds.empty('還沒有同行者', '一起旅行的人建立一次，之後每趟旅行都能直接選。', '<button class="ds-cta" data-a="personEdit" data-x="">＋ 新增同行者</button>')) +
      (off.length ? UI.ds.section('已停用', { count: off.length }) + '<div class="pc-grid">' + off.map(card).join('') + '</div>' : '') };
  };
  A.personOpen = (id) => UI.go('person', { id });
  UI.views.person = ({ id }) => {
    const c = person(id); if (!c) return { html: UI.header('找不到同行者') };
    const st = R().companionStats(id);
    const cities = [...new Set(st.places.map((pid) => db().places[pid]).filter(Boolean).map((p) => (UI.node(p.cityId || p.regionId) || {}).name).filter(Boolean))];
    const mates = Object.entries(st.withWhom).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([o, n]) => { const x = person(o); return x ? '<span class="pc-mate">' + UI.personAvatar(x, 24) + esc(x.label) + '<small>' + n + '</small></span>' : ''; }).join('');
    return { live: true, html: '<div class="tbar"><button class="back" data-a="back" aria-label="返回">' + UI.icon('back') + '</button><span></span><button class="ds-pill" data-a="personEdit" data-x="' + esc(id) + '">編輯</button></div>' +
      '<header class="pd-h"><button type="button" class="pd-av" data-a="personAvatarPick" data-x="' + esc(id) + '" aria-label="更換「' + esc(c.label) + '」的頭像">' + UI.personAvatar(c, 96) + '<span class="pd-cam" aria-hidden="true">' + UI.icon('camera') + '</span></button><h1>' + esc(c.label) + '</h1><p>' + esc(UI.personRel(c) || '關係未設定') + (c.hidden ? '・已停用' : '') + '</p></header>' +
      (c.note || c.notes ? '<p class="pd-note">' + esc(c.note || c.notes) + '</p>' : '') +
      UI.ds.section('一起的旅行', { count: st.trips.length }) + (st.trips.length ? '<div class="list">' + st.trips.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')).map((t) => '<button class="row" data-a="openTrip" data-x="' + t.id + '"><span class="body"><span class="nm">' + esc(t.name) + '</span><span class="meta">' + esc((t.startDate || '').replace(/-/g, '/')) + '</span></span></button>').join('') + '</div>' : '<p class="muted">還沒有一起的旅行。</p>') +
      UI.ds.section('一起去過') + '<p>' + (cities.length ? esc(cities.join('・')) + '<span class="muted">（' + st.places.length + ' 個地點）</span>' : '<span class="muted">—</span>') + '</p>' +
      (mates ? UI.ds.section('常和誰一起') + '<div class="pc-mates">' + mates + '</div>' : '') };
  };

  /* ── 編輯（姓名 → 關係 → 頭像 → 備註） ── */
  A.personEdit = (id, el, ret) => {
    const c = id ? person(id) : null;
    const d = c ? Object.assign({}, TM.normalizeCompanion(c)) : { name: '', relationship: null, customRelationship: '', avatar: null, note: '', hidden: false };
    S._pe = { id: id || null, draft: d, ret: ret && ret.name && ret.params ? ret : null }; // ret：從旅行來時要回去的那個面板（點擊事件傳進來的其他參數不算）
    UI.openSheet('personEdit', S._pe);
  };
  const reopen = () => { S.dialog = null; UI.openSheet('personEdit', S._pe); };
  UI.reopenPersonEdit = reopen; // 從頭像選擇頁選好後回到同行者編輯
  UI.sheets.personEdit = (sp) => {
    const d = sp.draft;
    return { title: sp.id ? '編輯同行者' : '新增同行者',
      body: '<div class="pe-av">' + UI.personAvatar(d, 84) + '<div><button class="btn sm" data-a="peAvatar">更換頭像</button>' + (d.avatar ? '<button class="linkbtn" style="margin-left:8px" data-a="peAvatarClear">移除</button>' : '') + '</div></div>' +
        '<div class="field"><label>姓名／暱稱</label><input class="inp" data-i="peName" value="' + esc(d.name || '') + '" placeholder="例：媽媽、沐沐"></div>' +

        '<div class="field"><label>關係</label><button class="btn block pe-sel" data-a="peRel"><span>' + (d.relationship && d.relationship !== 'self' ? esc(TM.REL_LABEL[d.relationship]) : '<span class="muted">選擇關係（選填）</span>') + '</span><span class="muted">▾</span></button></div>' +
        (d.relationship === 'other' ? '<div class="field"><label>自訂關係</label><input class="inp" data-i="peCustom" value="' + esc(d.customRelationship || '') + '" placeholder="請輸入關係，例：表弟、姪女、岳母"></div>' : '') +
        '<div class="field"><label>備註（選填）</label><textarea class="inp" data-i="peNote" rows="2" placeholder="例：怕辣、喜歡逛藥妝">' + esc(d.note || '') + '</textarea></div>' +
        (sp.id ? '<div class="pe-danger"><button class="btn sm" data-a="peToggle">' + (d.hidden ? '重新啟用' : '停用（歷史紀錄保留）') + '</button><button class="btn sm danger" data-a="peDelete">刪除同行者</button></div>' : ''),
      foot: '<button class="btn" data-a="peCancel">取消</button><button class="btn pri" style="flex:2" data-a="peSave">儲存</button>' };
  };
  A.i_peName = (v) => { S._pe.draft.name = v; };
  A.i_peCustom = (v) => { S._pe.draft.customRelationship = v; };
  A.i_peNote = (v) => { S._pe.draft.note = v; };
  A.peToggle = () => { S._pe.draft.hidden = !S._pe.draft.hidden; UI.renderSheet(); };
  /** 刪除同行者：確認後刪除；已在旅行紀錄裡的只從名單移除，旅行紀錄不受影響 */
  A.peDelete = () => {
    const pe = S._pe; if (!pe || !pe.id) return;
    const used = R().personInUse(pe.id);
    UI.dialog('刪除「' + (pe.draft.name || '這位同行者') + '」？', used ? '<p>已經一起去過的旅行紀錄會保留（旅行裡仍看得到這個人），只是不再出現在同行者名單。</p>' : '<p>這位同行者還沒有任何旅行紀錄，會直接刪除。</p>',
      [{ label: '取消', a: 'peDlgCancel' }, { label: '刪除', a: 'peDeleteDo', cls: 'danger' }]);
  };
  A.peDlgCancel = () => { S.dialog = null; UI.renderSheet(); };
  A.peDeleteDo = async () => {
    const pe = S._pe; if (!pe || !pe.id) return;
    const ok = await UI.async(() => R().removeCompanion(pe.id).then(() => true), '✓ 已刪除');
    if (!ok) return;
    S.cfg = R().config(); S._pe = null; UI.closeSheet();
    if (UI.top().view === 'person') A.back(); else UI.render();
  };
  A.peAvatarClear = () => { S._pe.draft.avatar = null; UI.renderSheet(); };
  A.peCancel = () => { const ret = S._pe && S._pe.ret; S._pe = null; if (ret) { S.sheet = ret; UI.renderSheet(); } else UI.closeSheet(); };
  A.peSave = async () => {
    const pe = S._pe; if (!pe) return; const d = pe.draft;
    if (!String(d.name || '').trim()) return UI.toast('請輸入姓名或暱稱');
    if (d.relationship === 'self') d.relationship = null;
    if (d.relationship === 'other' && !String(d.customRelationship || '').trim()) return UI.toast('請輸入關係');
    const saved = await UI.async(() => R().saveCompanion(Object.assign({}, d, { id: pe.id || undefined })), '✓ 已儲存');
    if (!saved) return;
    S.cfg = R().config();
    const ret = pe.ret; S._pe = null;
    if (ret) { // 從旅行來 → 新增後直接選取並回到原本的旅行
      const dr = ret.params.draft; if (dr && !pe.id) dr.participants = [...new Set((dr.participants || []).concat(saved.id))];
      S.sheet = ret; UI.renderSheet();
    } else { UI.closeSheet(); UI.render(); }
  };
  // 關係：選項面板，選了立即關閉
  A.peRel = () => { S.dialog = null; UI.openSheet('peRel', {}); };
  UI.sheets.peRel = () => ({ title: '關係', body: '<div class="pe-rels">' + TM.REL_OPTIONS.map(([k, l]) => '<button class="' + (S._pe.draft.relationship === k ? 'on' : '') + '" data-a="peRelPick" data-x="' + k + '">' + esc(l) + '</button>').join('') + '</div>', foot: '<button class="btn block" data-a="peBack">返回</button>' });
  A.peRelPick = (k) => {
    if (k === 'self' && R().selfCompanion(S._pe.id)) return UI.toast('已經有一位同行者設定為自己');
    S._pe.draft.relationship = k; if (k !== 'other') S._pe.draft.customRelationship = '';
    reopen(); if (k === 'other') setTimeout(() => { const i = document.querySelector('[data-i="peCustom"]'); i && i.focus(); }, 60);
  };
  A.peBack = reopen;

  // 頭像選擇：性別／年齡篩選 → 點選立即預覽 → 「使用這個頭像」
  /** 同行者頭像：直接進頭像庫（系統插畫＋「自訂」分頁可上傳照片並裁切），與「我的頭像」同一個選擇頁。
   *  2026-11-13：拿掉上一層的「上傳照片」— 頭像庫的「自訂」已經是同一個功能。舊資料裡 type:'photo' 的同行者頭像仍照常顯示。 */
  A.peLibrary = () => { UI.closeSheet(); UI.go('avatars', { cat: 'all', target: 'companion' }); };
  A.peAvatar = A.peLibrary;
  /** 從同行者頁直接點頭像：進頭像庫，選好就直接儲存並回到同行者頁（不用再進編輯、按儲存） */
  A.personAvatarPick = (id) => { const p = person(id); if (!p) return; S._pe = { id, draft: Object.assign({}, TM.normalizeCompanion(p)), ret: null, quick: true }; UI.go('avatars', { cat: 'all', target: 'companion' }); };
  UI.peQuickSave = async (avatar) => {
    const pe = S._pe; if (!pe) return;
    pe.draft.avatar = avatar;
    const ok = await UI.async(() => R().saveCompanion(Object.assign({}, pe.draft, { id: pe.id })), '✓ 已換好「' + (pe.draft.name || '同行者') + '」的頭像');
    if (!ok) return;
    S.cfg = R().config(); S._pe = null; A.back();
  };

  /* ── 旅行裡選同行者：頭像、複選、＋新增同行者（新增後回到原本的旅行） ── */
  UI.personPickHtml = (sel) => '<div class="pc-pick">' + people(false).map((c) => '<button type="button" class="' + ((sel || []).includes(c.id) ? 'on' : '') + '" data-a="tripPerson" data-x="' + esc(c.id) + '">' + UI.personAvatar(c, 44) + '<b>' + esc(c.label) + '</b><small>' + esc(UI.personRel(c)) + '</small></button>').join('') +
    '<button type="button" class="add" data-a="tripPersonNew"><span class="pav init" style="width:44px;height:44px">＋</span><b>新增同行者</b></button></div>';
  A.tripPerson = (x) => {
    const d = SP().draft; const next = (d.participants || []).includes(x) ? d.participants.filter((y) => y !== x) : (d.participants || []).concat(x);
    const err = R().checkParticipants(next); if (err) return UI.toast(err);
    d.participants = next; UI.renderSheet();
  };
  /** 我的名字：個人 Profile 的暱稱，沒填就叫「我」 */
  UI.myName = () => ((S.repo && S.repo.db.config && S.repo.db.config.profile) || {}).nickname || '我';
  /** 旅行參與：我預設參與；勾「本次旅行我沒有參與」→ 這趟不顯示我、人數不算我（不會刪除我的 Profile） */
  UI.mePickHtml = (d, trip) => '<div class="pc-pick me-pick"><button type="button" class="' + (d.meAbsent ? '' : 'on') + '" data-a="tripMe">' + (UI.userAvatar ? UI.userAvatar(44, trip ? { trip } : undefined) : '') + '<b>' + esc(UI.myName()) + '</b><small>我</small></button></div>' +
    '<label class="me-absent"><input type="checkbox" data-a="tripMe"' + (d.meAbsent ? ' checked' : '') + '> 本次旅行我沒有參與</label>';
  A.tripMe = () => { const d = SP().draft; d.meAbsent = !d.meAbsent; UI.renderSheet(); };
  A.tripPersonNew = () => { const ret = S.sheet; A.personEdit(null, null, ret); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
(function (root) {
  const UI = root.UI;
  // 舊的「管理 → 同行者」改到同一個同行者頁（不再用自由文字的關係欄位）
  const baseManage = UI.views.manage;
  UI.views.manage = (p) => (p && p.arg === 'companions' ? UI.views.people(p) : baseManage(p));
})(typeof globalThis !== 'undefined' ? globalThis : window);
