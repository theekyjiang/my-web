/* 我的旅行地圖 — 頭像選擇器（2026-11-13）
 * 我的 → 個人資料 → 頭像 → 選擇頭像：
 *   目前頭像 → 分類列（像 Emoji 選擇器：圖示＋短名稱，橫向捲動）→ 頭像 Grid（縮圖、lazy）→ 點一下立即選取
 *   最後一個分類固定是「＋ 自訂」：上傳 → 預覽 → 裁切（圓形／正方形預覽，不變形）→ 確認 → 自動加入自訂並立即選為目前頭像
 * 全站顯示使用者頭像都用 UI.userAvatar（只讀 config.profile.avatarId）；同行者「自己」也用同一個。
 * Theme 只改頁面、分類列、選取框、按鈕；頭像圖片本身不套任何濾鏡。 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc;
  const R = () => S.repo, db = () => S.repo.db;
  let LIB = null, loading = null;

  /** 頭像庫：只載入一次（JSON 很小）；圖片由各自的 <img loading=lazy> 依需要載入，瀏覽器快取 */
  UI.avatarLib = () => LIB;
  UI.loadAvatarLib = () => {
    if (LIB || loading) return loading || Promise.resolve(LIB);
    loading = fetch('avatars/library.json', { cache: 'force-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((j) => { LIB = TM.normalizeAvatarLibrary(j || {}); loading = null; if (S.repo) UI.renderSoon(); if (S.sheet) UI.renderSheet(); return LIB; });
    return loading;
  };
  const lib = () => LIB || TM.normalizeAvatarLibrary({});
  const customs = () => (S.repo ? TM.customAvatarsOf(db(), null) : []);
  const resolve = (id) => (S.repo ? TM.resolveAvatar(id, lib(), db()) : null);

  /** 一個頭像圖片：小尺寸用縮圖，大尺寸才用大圖 */
  UI.avatarImg = (av, size, cls) => {
    const sp = av.sprite; // 系統頭像：多張合成一張圖（減少檔案數），用背景位置顯示其中一格
    if (sp && sp.u) {
      const n = +sp.n || 1, pos = (v) => (n > 1 ? (v / (n - 1)) * 100 : 0);
      return '<span class="uav' + (cls ? ' ' + cls : '') + '" role="img" aria-label="' + esc(av.name || '頭像') + '" style="width:' + size + 'px;height:' + size + 'px;background:url(' + esc(sp.u) + ') ' + pos(+sp.c || 0) + '% ' + pos(+sp.r || 0) + '% / ' + n * 100 + '% auto no-repeat"></span>';
    }
    const src = size > 76 ? av.imageUrl : av.thumbnailUrl || av.imageUrl; // 縮圖 160px：2 倍螢幕上最多顯示到 76px 還是清楚
    return '<span class="uav' + (cls ? ' ' + cls : '') + '" style="width:' + size + 'px;height:' + size + 'px"><img src="' + esc(src) + '" alt="' + esc(av.name || '頭像') + '" width="' + size + '" height="' + size + '" loading="lazy" decoding="async"></span>';
  };
  /** 使用者頭像（全站共用）：沒有設定或找不到 → 暱稱第一個字（不會出現壞掉的圖片） */
  /** ctx＝{ trip } 或 { place }：先看那個地方自己的頭像，沒有才用預設頭像 */
  UI.userAvatar = (size, ctx) => {
    size = size || 40;
    if (!LIB) UI.loadAvatarLib();
    const prof = (S.repo && S.repo.db.config && S.repo.db.config.profile) || {};
    const ent = ctx && (ctx.trip || ctx.place);
    const av = resolve(S.repo ? TM.effectiveAvatarId(ent, db(), lib()) : prof.avatarId);
    if (av) return UI.avatarImg(av, size, 'me');
    return '<span class="uav init me" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.42) + 'px">' + esc((prof.nickname || '我').slice(0, 1)) + '</span>';
  };
  UI.userAvatarName = () => { const av = resolve(R().currentAvatarId()); return av ? av.name || (av.type === 'custom' ? '自訂頭像' : '') : ''; };

  /* 同行者：「自己」用使用者頭像；頭像庫頭像（type=library）也能給同行者用 */
  const basePerson = UI.personAvatar;
  UI.personAvatar = (c, size, ctx) => {
    size = size || 40;
    // 「自己」：在旅行／地點裡顯示那個地方的頭像（有設定的話），否則預設頭像
    // 2026-11-14：同行者一律顯示自己選的頭像，不再因為舊的「自己」關係被換成個人頭像
    if (c && c.avatar && c.avatar.type === 'library') { if (!LIB) UI.loadAvatarLib(); const av = resolve(c.avatar.avatarId); if (av) return UI.avatarImg(av, size, 'pav'); }
    return basePerson(c, size);
  };

  /* ───────── 選擇頭像頁 ───────── */
  /** 目標：me（預設頭像）／companion（同行者）／trip:<id>、place:<id>（那個地方自己的頭像，彼此獨立、不同步） */
  A.avatarOpen = (target) => { if (S.sheet) UI.closeSheet(); UI.go('avatars', { cat: 'all', target: (typeof target === 'string' && target) || 'me' }); };
  A.avatarFor = (kind, el) => A.avatarOpen(kind + ':' + (el && el.dataset ? el.dataset.y : el));
  const P = () => UI.top().params;
  const forCompanion = () => P().target === 'companion' && S._pe;
  const entTarget = () => { const m = /^(trip|place):(.+)$/.exec(P().target || ''); if (!m) return null; const coll = m[1] === 'trip' ? 'trips' : 'places'; const e = db()[coll][m[2]]; return e ? { kind: m[1], id: m[2], ent: e } : null; };
  const currentId = () => { if (forCompanion()) return S._pe.draft.avatar && S._pe.draft.avatar.type === 'library' ? S._pe.draft.avatar.avatarId : null; const et = entTarget(); if (et) return et.ent.avatarId || null; return R().currentAvatarId(); };

  UI.views.avatars = (p) => {
    UI.loadAvatarLib();
    const L = lib(); const cs = customs();
    const tabs = TM.avatarCategoryTabs(L);
    const cat = tabs.some((t) => t.id === p.cat) ? p.cat : 'all';
    const cur = currentId(); const curAv = resolve(cur); const et = entTarget();
    const who = forCompanion() ? (S._pe.draft.name || '同行者') : et ? (et.kind === 'trip' ? '旅行「' + (et.ent.name || '未命名') + '」的頭像' : '地點「' + et.ent.name + '」的頭像') : '預設頭像';
    const defAv = resolve(R().currentAvatarId());
    const st = et ? (curAv ? '✓ 這個地方自己的頭像・' + esc(curAv.name || '自訂頭像') : '使用預設頭像' + (defAv ? '・' + esc(defAv.name || '自訂頭像') : '（尚未設定，顯示文字頭像）'))
      : curAv ? '✓ 已選擇・' + esc(curAv.name || (curAv.type === 'custom' ? '自訂頭像' : '')) : '尚未選擇（顯示文字頭像）';
    const img = forCompanion() ? UI.personAvatar(S._pe.draft, 88) : et ? UI.userAvatar(88, { [et.kind]: et.ent }) : UI.userAvatar(88);
    const now = '<section class="avp-now"><div class="avp-now-img">' + img + '</div><div><small>' + (et ? '這裡顯示的頭像' : '目前頭像') + '</small><b>' + esc(who) + '</b>' +
      '<span class="avp-st">' + st + '</span>' + (et && et.ent.avatarId ? '<button class="btn sm avp-def" data-a="avUseDefault">使用預設頭像</button>' : '') +
      (et ? '<small class="avp-hint">只會改這裡；預設頭像和其他旅行／地點都不會跟著變。</small>' : P().target === 'me' ? '<small class="avp-hint">預設頭像：沒有另外指定頭像的地方都會顯示它。</small>' : '') + '</div></section>';
    const bar = '<nav class="avp-cats" role="tablist" aria-label="頭像分類">' + tabs.map((t) => '<button role="tab" aria-selected="' + (t.id === cat) + '" class="' + (t.id === cat ? 'on' : '') + '" data-a="avCat" data-x="' + esc(t.id) + '"><span class="ic" aria-hidden="true">' + esc(t.icon) + '</span><small>' + esc(t.name) + '</small></button>').join('') + '</nav>';
    const list = TM.avatarsIn(L, cs, cat);
    const tile = (a) => '<div class="avp-t' + (a.id === cur ? ' on' : '') + '"><button class="avp-pick" data-a="avPick" data-x="' + esc(a.id) + '" aria-label="' + esc(a.name || '頭像') + (a.id === cur ? '（使用中）' : '') + '" aria-pressed="' + (a.id === cur) + '">' + UI.avatarImg(a, 72) + (a.id === cur ? '<i class="avp-ck" aria-hidden="true">✓</i>' : '') + '</button>' +
      (a.type === 'custom' ? '<button class="avp-del" data-a="avDel" data-x="' + esc(a.id) + '" aria-label="刪除這個自訂頭像">✕</button>' : '') + '</div>';
    let grid;
    if (cat === 'custom') {
      const up = '<label class="avp-t avp-up"><span class="avp-plus" aria-hidden="true">＋</span><small>上傳圖片</small><input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" hidden data-i="avFile"></label>';
      grid = '<div class="avp-grid">' + up + cs.map(tile).join('') + '</div>' +
        '<p class="ds-note">' + (cs.length ? '自訂頭像只有你看得到；點右上角 ✕ 就能刪除；正在使用的也能刪，刪除後那些地方會改回預設頭像。' : '從相簿或檔案選一張圖片（JPG、PNG、WebP），裁切後就會加入這裡並立即使用。') +
        (S.assets ? '' : '<br>⚠️ 目前未連線雲端：自訂頭像只存在這台瀏覽器。') + '</p>';
    } else grid = list.length ? '<div class="avp-grid">' + list.map(tile).join('') + '</div>' : (LIB ? '<p class="ds-note">這個分類還沒有頭像，之後新增到頭像庫就會出現在這裡。</p>' : '<p class="ds-note">載入頭像庫中…</p>');
    const pend = S.avPendingDelete ? '<div class="avp-warn">要刪除的是目前使用中的頭像：請先點一個新頭像，選好後會自動刪除原本那一張。<button class="linkbtn" data-a="avPendCancel">取消刪除</button></div>' : '';
    return { live: true, html: UI.ds.pageHeader({ eyebrow: 'AVATAR', title: '選擇頭像', back: true, sub: forCompanion() ? '幫「' + esc(who) + '」選一個頭像' : et ? '只設定這個' + (et.kind === 'trip' ? '旅行' : '地點') + '的頭像' : '點一下就換成預設頭像' }) + now + pend + bar + '<div class="avp-body" data-cat="' + esc(cat) + '">' + grid + '</div>' };
  };
  /** 恢復預設：avatarOverride = null（不是把預設頭像複製一份） */
  A.avUseDefault = async () => { const et = entTarget(); if (!et) return; try { await R().setEntityAvatar(et.kind, et.id, null, lib()); } catch (e) { return UI.toast('⚠️ ' + e.message); } UI.toast('✓ 已恢復使用預設頭像'); UI.render(); };
  A.avCat = (id) => { P().cat = id; const y = window.scrollY; UI.render(); window.scrollTo(0, y); };
  A.avPendCancel = () => { S.avPendingDelete = null; UI.render(); };
  /** 點一下就選取（不需要再按確認） */
  A.avPick = async (id) => {
    if (forCompanion() && S._pe.quick) { UI.peQuickSave({ type: 'library', avatarId: id }); return; }
    if (forCompanion()) { S._pe.draft.avatar = { type: 'library', avatarId: id }; UI.toast('✓ 已選擇'); A.back(); setTimeout(() => UI.reopenPersonEdit && UI.reopenPersonEdit(), 50); return; }
    const et = entTarget();
    if (et) { const y0 = window.scrollY; try { await R().setEntityAvatar(et.kind, et.id, id, lib()); } catch (e) { return UI.toast('⚠️ ' + e.message); } UI.toast('✓ 只改了這個' + (et.kind === 'trip' ? '旅行' : '地點') + '的頭像'); UI.render(); window.scrollTo(0, y0); return; }
    const y = window.scrollY;
    try { await R().setAvatar(id, lib()); } catch (e) { return UI.toast('⚠️ ' + e.message); }
    const pend = S.avPendingDelete; S.avPendingDelete = null;
    if (pend && pend !== id) { try { await R().deleteCustomAvatar(pend); UI.toast('✓ 已換成新頭像，並刪除原本的自訂頭像'); } catch (e) { UI.toast('⚠️ ' + e.message); } }
    else UI.toast('✓ 已選擇');
    UI.render(); window.scrollTo(0, y);
  };
  /** 刪除自訂頭像：一律可以刪；有地方正在用時先列出來（App 內對話框，不用瀏覽器 confirm），刪除後那些地方改回預設，不會有壞圖或空白 */
  A.avDel = (id) => {
    const used = R().avatarUsage(id);
    UI.dialog('刪除這個自訂頭像？', used.length ? '<p>此頭像目前使用於：</p><ul class="av-used">' + used.map((u) => '<li>' + esc(u.label === '預設頭像' ? '我的預設頭像' : u.label) + '</li>').join('') + '</ul><p>刪除後，這些地方會改回預設頭像（預設頭像本身會改成文字頭像）。</p>' : '<p>這個頭像沒有被使用，會直接刪除。</p>',
      [{ label: '取消', a: 'closeSheet' }, { label: '刪除', a: 'avDelDo', x: id, cls: 'danger' }]);
  };
  A.avDelDo = async (id) => {
    UI.closeSheet(); const y = window.scrollY;
    try { await R().deleteCustomAvatar(id, { force: true }); S.cfg = R().config(); UI.toast('✓ 已刪除'); } catch (e) { UI.toast('⚠️ ' + e.message); }
    UI.render(); window.scrollTo(0, y);
  };

  /* ───────── 自訂頭像：選圖 → 預覽 → 裁切 → 確認使用 ───────── */
  A.i_avFile = (v, el) => {
    const f = el.files && el.files[0]; if (!f) return;
    const bad = TM.validateAvatarUpload(f); if (bad) { el.value = ''; return UI.toast('⚠️ ' + bad); }
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => UI.openSheet('avCrop', { url, w: im.naturalWidth, h: im.naturalHeight, z: 1, x: 50, y: 50, shape: 'circle', name: (f.name || '').replace(/\.[^.]+$/, '') });
    im.onerror = () => { URL.revokeObjectURL(url); UI.toast('⚠️ 無法讀取這張圖片'); };
    im.src = url; el.value = '';
  };
  /** 預覽：正方形取景框，圖片保持比例（cover＋縮放＋位置），不會被拉伸變形 */
  const cropStyle = (sp) => { const k = Math.max(1 / sp.w, 1 / sp.h); const bw = sp.w * k * 100 * sp.z, bh = sp.h * k * 100 * sp.z;
    return 'background-image:url(' + sp.url + ');background-size:' + bw.toFixed(2) + '% ' + bh.toFixed(2) + '%;background-position:' + sp.x + '% ' + sp.y + '%'; };
  UI.sheets.avCrop = (sp) => ({ title: '裁切頭像',
    body: '<div class="avc-wrap"><div class="avc ' + (sp.shape === 'square' ? 'sq' : '') + '" style="' + cropStyle(sp) + '" role="img" aria-label="頭像預覽"></div>' +
      '<div class="avc-mini"><span class="avc-s c" style="' + cropStyle(sp) + '"></span><span class="avc-s q" style="' + cropStyle(sp) + '"></span></div></div>' +
      '<div class="seg avc-shape"><button class="' + (sp.shape !== 'square' ? 'on' : '') + '" data-a="avShape" data-x="circle">圓形預覽</button><button class="' + (sp.shape === 'square' ? 'on' : '') + '" data-a="avShape" data-x="square">正方形預覽</button></div>' +
      '<div class="field"><label>縮放</label><input type="range" min="1" max="4" step="0.05" value="' + sp.z + '" data-i="avZ"></div>' +
      '<div class="field"><label>左右</label><input type="range" min="0" max="100" value="' + sp.x + '" data-i="avX"></div>' +
      '<div class="field"><label>上下</label><input type="range" min="0" max="100" value="' + sp.y + '" data-i="avY"></div>' +
      '<p class="muted" style="font-size:12px">原圖 ' + sp.w + '×' + sp.h + '：取景是正方形，圖片保持原本比例，不會被拉伸。</p>',
    foot: '<button class="btn" data-a="avCropCancel">取消</button><button class="btn pri" style="flex:2" data-a="avCropUse">確認使用</button>' });
  const SPc = () => S.sheet && S.sheet.params;
  const updCrop = () => { const sp = SPc(); document.querySelectorAll('.avc,.avc-s').forEach((e) => { e.setAttribute('style', cropStyle(sp)); }); };
  A.i_avZ = (v) => { SPc().z = +v; updCrop(); }; A.i_avX = (v) => { SPc().x = +v; updCrop(); }; A.i_avY = (v) => { SPc().y = +v; updCrop(); };
  A.avShape = (x) => { SPc().shape = x; UI.renderSheet(); };
  A.avCropCancel = () => { const sp = SPc(); if (sp && sp.url) URL.revokeObjectURL(sp.url); UI.closeSheet(); };
  /** 依取景框畫出正方形（大圖 512、縮圖 160），上傳到 Claude 檔案儲存；沒有雲端時存在這台瀏覽器 */
  function renderSquare(sp, N) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => {
        const s = Math.min(sp.w, sp.h) / sp.z; const sx = (sp.w - s) * (sp.x / 100), sy = (sp.h - s) * (sp.y / 100);
        const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high'; g.drawImage(im, sx, sy, s, s, 0, 0, N, N); res(c);
      };
      im.onerror = rej; im.src = sp.url;
    });
  }
  const toBlob = (c, q) => new Promise((res) => c.toBlob((b) => (b && b.type === 'image/webp' ? res(b) : c.toBlob(res, 'image/jpeg', q)), 'image/webp', q));
  A.avCropUse = async () => {
    const sp = SPc(); if (!sp || sp.busy) return; sp.busy = true;
    const tg = UI.top().view === 'avatars' ? UI.top().params.target || 'me' : 'me';
    const target = tg === 'companion' && S._pe ? 'companion' : /^(trip|place):/.test(tg) ? 'entity' : 'me';
    try {
      const big = await renderSquare(sp, 512), th = await renderSquare(sp, 160);
      let input;
      if (S.assets) {
        const [b1, b2] = await Promise.all([toBlob(big, 0.86), toBlob(th, 0.8)]);
        const r1 = await S.assets.upload(b1); const r2 = await S.assets.upload(b2);
        input = { imageUrl: '/_blob/' + r1.id, thumbnailUrl: '/_blob/' + r2.id, blobId: r1.id, thumbBlobId: r2.id, name: sp.name || '自訂頭像' };
      } else {
        // 未連線雲端：小一點的 data URL，避免塞爆瀏覽器儲存空間
        const small = await renderSquare(sp, 256);
        input = { imageUrl: small.toDataURL('image/jpeg', 0.84), thumbnailUrl: th.toDataURL('image/jpeg', 0.8), name: sp.name || '自訂頭像' };
      }
      const a = await R().createCustomAvatar(input, S.userId || 'local');
      URL.revokeObjectURL(sp.url); UI.closeSheet();
      if (target === 'companion' && S._pe.quick) { UI.peQuickSave({ type: 'library', avatarId: a.id }); return; }
      if (target === 'companion') { S._pe.draft.avatar = { type: 'library', avatarId: a.id }; UI.toast('✓ 已加入自訂頭像並選取'); A.back(); setTimeout(() => UI.reopenPersonEdit && UI.reopenPersonEdit(), 50); return; }
      if (target === 'entity') { const et = entTarget(); await R().setEntityAvatar(et.kind, et.id, a.id, lib()); UI.top().params.cat = 'custom'; UI.toast('✓ 已加入「自訂」並設為這個' + (et.kind === 'trip' ? '旅行' : '地點') + '的頭像'); UI.render(); return; }
      await R().setAvatar(a.id, lib());
      if (UI.top().view === 'avatars') UI.top().params.cat = 'custom';
      UI.toast('✓ 已加入「自訂」並設為預設頭像'); UI.render();
    } catch (e) { sp.busy = false; UI.toast('⚠️ 頭像儲存失敗：' + (e && e.message || e)); }
  };

  // 開啟時先載入頭像庫（只有一個小 JSON；圖片等真的要顯示才載入）
  setTimeout(() => UI.loadAvatarLib(), 0);
})(window);
