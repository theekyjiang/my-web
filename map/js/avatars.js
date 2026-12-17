/* 我的旅行地圖 — 頭像資料層（2026-11-13）
 *
 *   User（config.profile.avatarId）→ Avatar → AvatarCategory
 *
 * Avatar（同一個結構，兩種來源）
 *   id, type: 'system' | 'custom', categoryId, categoryIds[], name, imageUrl, thumbnailUrl, sortOrder, isActive, ownerId, createdAt, updatedAt
 *   ・system：系統頭像庫（avatars/library.json ＋ avatars/sys/*.webp），全部使用者共用、唯讀、不能刪除。
 *             新增頭像＝新增圖片＋在 library.json 加一筆資料，不需要改程式。
 *   ・custom：使用者自己上傳的頭像，存在自己的私人資料庫（data/users/<id>/a_*），圖片在 Claude 檔案儲存（/_blob/）；別的使用者讀不到。
 * AvatarCategory：id, name, icon, sortOrder, active（也在 library.json；新增分類不需要改程式）
 *   「全部」與「自訂」是固定的虛擬分類：全部＝所有啟用中的系統頭像；自訂＝自己上傳的頭像，永遠在最後。
 *   沒有任何頭像的分類自動不顯示；alwaysShow:true 的分類（例如「其他」，等之後補圖）即使是空的也會顯示。
 */
(function (root) {
  const TM = root.TM || (root.TM = {});
  const ALL = { id: 'all', name: '全部', icon: '✦', virtual: true };
  const CUSTOM = { id: 'custom', name: '自訂', icon: '＋', virtual: true };
  const ACCEPT = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

  /** 讀進來的 library.json → 乾淨的結構（缺欄位補預設、停用的排除、依 sortOrder 排序） */
  function normalizeLibrary(lib) {
    lib = lib || {};
    const cats = (lib.categories || []).filter((c) => c && c.id && c.active !== false && c.id !== 'all' && c.id !== 'custom')
      .map((c) => ({ id: String(c.id), name: c.name || c.id, icon: c.icon || '•', sortOrder: +c.sortOrder || 0, alwaysShow: !!c.alwaysShow }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const avatars = (lib.avatars || []).filter((a) => a && a.id && a.isActive !== false && a.active !== false && (a.imageUrl || a.image))
      .map((a) => {
        const ids = (a.categoryIds && a.categoryIds.length ? a.categoryIds : [a.categoryId || a.category || 'other']).map(String);
        return { id: String(a.id), type: 'system', name: a.name || '', categoryId: ids[0], categoryIds: ids, imageUrl: a.imageUrl || a.image, thumbnailUrl: a.thumbnailUrl || a.thumbnail || a.imageUrl || a.image,
          sprite: a.sprite || null, sortOrder: +a.sortOrder || 0, isActive: true, ownerId: null, createdAt: a.createdAt || null, updatedAt: a.updatedAt || null };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return { version: lib.version || 1, categories: cats, avatars, byId: Object.fromEntries(avatars.map((a) => [a.id, a])) };
  }
  const customsOf = (db, ownerId) => Object.values((db && db.avatars) || {}).filter((a) => a && a.type === 'custom' && a.isActive !== false && (!ownerId || a.ownerId === ownerId))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  /** 分類列：全部 → 有頭像的分類（依 sortOrder）→ 自訂 */
  function categoryTabs(lib) {
    const used = new Set(lib.avatars.flatMap((a) => a.categoryIds));
    return [ALL].concat(lib.categories.filter((c) => used.has(c.id) || c.alwaysShow), [CUSTOM]);
  }
  function avatarsIn(lib, customs, catId) {
    if (catId === 'custom') return customs;
    if (!catId || catId === 'all') return lib.avatars;
    return lib.avatars.filter((a) => a.categoryIds.includes(catId));
  }
  /** avatarId → Avatar（系統或自訂）；找不到回 null（呼叫端顯示文字頭像，不會出現壞掉的圖片） */
  function resolve(id, lib, db) {
    if (!id) return null;
    if (lib && lib.byId[id]) return lib.byId[id];
    const c = db && db.avatars && db.avatars[id];
    return c && c.type === 'custom' && c.isActive !== false ? c : null;
  }
  /** 實際要顯示的頭像：這個地方自己的 avatarId（Override）→ 沒有或找不到才用預設頭像（config.profile.avatarId）。
   *  不複製、不同步：Override 只存在那一筆資料上；恢復預設＝把 avatarId 設回 null。 */
  function effectiveAvatarId(entity, db, lib) {
    if (entity && entity.avatarId && resolve(entity.avatarId, lib, db)) return entity.avatarId;
    return ((db && db.config) || {}).profile ? (db.config.profile.avatarId || null) : null;
  }
  const OVERRIDE_KINDS = { trip: 'trips', place: 'places' };
  function validateUpload(file) {
    if (!file) return '沒有選擇圖片';
    const t = String(file.type || '').toLowerCase();
    const ext = String(file.name || '').toLowerCase().split('.').pop();
    if (!ACCEPT.includes(t) && !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return '只支援 JPG、JPEG、PNG、WebP 圖片';
    if (file.size > 25 * 1024 * 1024) return '圖片太大（超過 25 MB）';
    return null;
  }

  /** 資料庫操作（掛在 repo 上；頭像選擇只改 config.profile.avatarId，不在別處另存一份） */
  function attach(repo) {
    const db = repo.db; const now = () => new Date().toISOString();
    repo.currentAvatarId = () => ((db.config || {}).profile || {}).avatarId || null;
    repo.setAvatar = async (avatarId, lib) => {
      if (avatarId && !resolve(avatarId, lib, db)) { const e = new Error('找不到這個頭像'); e.code = 'avatar_missing'; throw e; }
      const prev = (db.config || {}).profile || {};
      return repo.saveConfigPatch({ profile: Object.assign({}, prev, { avatarId: avatarId || null }) });
    };
    repo.createCustomAvatar = async (input, ownerId) => {
      if (!input || !input.imageUrl) throw new Error('沒有頭像圖片');
      const t = now();
      const a = { id: 'av' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'custom', categoryId: 'custom', categoryIds: ['custom'], name: input.name || '自訂頭像',
        imageUrl: input.imageUrl, thumbnailUrl: input.thumbnailUrl || input.imageUrl, blobId: input.blobId || null, thumbBlobId: input.thumbBlobId || null,
        sortOrder: 0, isActive: true, ownerId: ownerId || 'local', createdAt: t, updatedAt: t };
      await repo.save('avatar', a); return a;
    };
    /** 各個地方自己的頭像（Override）：只改這一筆資料的 avatarId；null＝恢復使用預設頭像。不會改到預設頭像或其他地方。 */
    repo.setEntityAvatar = async (kind, id, avatarId, lib) => {
      const coll = OVERRIDE_KINDS[kind]; if (!coll) throw new Error('這裡不能設定頭像');
      const cur = db[coll][id]; if (!cur) throw new Error('找不到資料');
      if (avatarId && !resolve(avatarId, lib, db)) { const e = new Error('找不到這個頭像'); e.code = 'avatar_missing'; throw e; }
      return repo.save(kind, Object.assign({}, cur, { avatarId: avatarId || null }));
    };
    /** 有哪些地方正在用這個頭像（預設、旅行、地點、同行者） */
    repo.avatarUsage = (id) => {
      const out = [];
      if (repo.currentAvatarId() === id) out.push({ kind: 'default', label: '預設頭像' });
      for (const t of Object.values(db.trips || {})) if (t.avatarId === id) out.push({ kind: 'trip', id: t.id, label: '旅行「' + (t.name || '未命名') + '」' });
      for (const p of Object.values(db.places || {})) if (p.avatarId === id && !p.deleted) out.push({ kind: 'place', id: p.id, label: '地點「' + p.name + '」' });
      for (const c of ((db.config || {}).companions || [])) if (c.avatar && c.avatar.type === 'library' && c.avatar.avatarId === id) out.push({ kind: 'companion', id: c.id, label: '同行者「' + (c.label || c.name) + '」' });
      return out;
    };
    /** 刪除自訂頭像：系統頭像不能刪。
     *  2026-11-14：使用者要求自訂頭像都能刪 → opts.force 時先把用到它的地方清掉（預設頭像→文字頭像、旅行／地點→恢復預設、同行者→移除頭像），再刪除，不會留下壞掉的圖片。
     *  沒有 force 時維持原本的保護（回傳正在使用的地方）。 */
    repo.deleteCustomAvatar = async (id, opts) => {
      const a = db.avatars[id];
      if (!a || a.type !== 'custom') { const e = new Error('系統頭像不能刪除'); e.code = 'avatar_system'; throw e; }
      if (opts && opts.force) {
        for (const u of repo.avatarUsage(id)) {
          if (u.kind === 'default') await repo.setAvatar(null);
          else if (u.kind === 'trip' || u.kind === 'place') await repo.save(u.kind, Object.assign({}, db[OVERRIDE_KINDS[u.kind]][u.id], { avatarId: null }));
          else if (u.kind === 'companion') await repo.upsertConfigItem('companions', { id: u.id, avatar: null });
        }
        return repo.remove('avatar', id);
      }
      if (repo.currentAvatarId() === id) { const e = new Error('這是目前使用中的頭像，請先選擇另一個頭像'); e.code = 'avatar_in_use'; throw e; }
      const used = repo.avatarUsage(id).filter((u) => u.kind !== 'default');
      if (used.length) { const e = new Error(used.map((u) => u.label).join('、') + ' 正在使用這個頭像，請先幫它換一個或恢復預設'); e.code = used[0].kind === 'companion' ? 'avatar_in_use_companion' : 'avatar_in_use_entity'; e.usage = used; throw e; }
      await repo.remove('avatar', id);
    };
    return repo;
  }

  if (TM.createRepo) { const base = TM.createRepo; TM.createRepo = function (backend, initial) { return attach(base(backend, initial)); }; }

  Object.assign(TM, { AVATAR_ALL: ALL, AVATAR_CUSTOM: CUSTOM, AVATAR_ACCEPT: ACCEPT, normalizeAvatarLibrary: normalizeLibrary, avatarCategoryTabs: categoryTabs, avatarsIn, resolveAvatar: resolve, effectiveAvatarId, customAvatarsOf: customsOf, validateAvatarUpload: validateUpload, attachAvatars: attach });
  if (typeof module !== 'undefined') module.exports = TM;
})(typeof window !== 'undefined' ? window : globalThis);
