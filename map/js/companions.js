/* 我的旅行地圖 — 同行者（Companion）資料與預設頭像（2026-11-12）
 * Companion：id、name（＝label）、avatar {type: library|photo|generated, avatarId（頭像庫或自訂頭像）, photo}、relationship、customRelationship、note、createdAt、updatedAt
 * 同行者是全站共用人物：旅行（participants）、造訪（companions）、花費都只存 companionId，讀同一份資料。 */
(function (root) {
  const TM = root.TM || (typeof require !== 'undefined' ? require('./core.js') : null);
  const now = () => new Date().toISOString();

  /* ── 關係（固定選項） ── */
  const RELATIONSHIPS = [['self', '自己'], ['spouse', '配偶／伴侶'], ['father', '爸爸'], ['mother', '媽媽'], ['grandpa_p', '爺爺'], ['grandma_p', '奶奶'], ['grandpa_m', '外公'], ['grandma_m', '外婆'],
    ['brother_o', '哥哥'], ['sister_o', '姐姐'], ['brother_y', '弟弟'], ['sister_y', '妹妹'], ['son', '兒子'], ['daughter', '女兒'], ['grandson', '孫子'], ['granddaughter', '孫女'],
    ['relative', '親戚'], ['family', '家人'], ['child', '小孩'], ['kin', '親友'], ['friend', '朋友'], ['colleague', '同事'], ['classmate', '同學'], ['other', '其他']];
  const REL_LABEL = Object.fromEntries(RELATIONSHIPS);
  /** 2026-11-14：同行者可選的關係（沒有「自己」— 我是旅行手冊的主人，用「我的 Profile」，不是一般同行者） */
  const REL_OPTIONS = RELATIONSHIPS.filter(([k]) => k !== 'self');
  // 舊的自由文字 → 選項（無法判斷 → 其他＋原文字）
  const REL_MAP = { '自己': 'self', '我': 'self', '本人': 'self',
    '老公': 'spouse', '老婆': 'spouse', '先生': 'spouse', '太太': 'spouse', '丈夫': 'spouse', '妻子': 'spouse', '配偶': 'spouse', '伴侶': 'spouse', '男友': 'spouse', '女友': 'spouse', '男朋友': 'spouse', '女朋友': 'spouse', '另一半': 'spouse', '配偶／伴侶': 'spouse',
    '爸': 'father', '爸爸': 'father', '父親': 'father', '爹': 'father', '把拔': 'father', '媽': 'mother', '媽媽': 'mother', '母親': 'mother', '馬麻': 'mother',
    '爺爺': 'grandpa_p', '祖父': 'grandpa_p', '阿公': 'grandpa_p', '奶奶': 'grandma_p', '祖母': 'grandma_p', '阿嬤': 'grandma_p', '外公': 'grandpa_m', '外婆': 'grandma_m',
    '哥': 'brother_o', '哥哥': 'brother_o', '姐': 'sister_o', '姐姐': 'sister_o', '姊': 'sister_o', '姊姊': 'sister_o', '弟': 'brother_y', '弟弟': 'brother_y', '妹': 'sister_y', '妹妹': 'sister_y',
    '兒子': 'son', '女兒': 'daughter', '孫子': 'grandson', '孫女': 'granddaughter', '親戚': 'relative', '朋友': 'friend', '好友': 'friend', '同事': 'colleague', '同學': 'classmate' };
  const GENERIC = new Set(['', '家人', '家庭', '小孩', '孩子', '親人']);
  /** 從舊資料推得關係：先看「關係」文字，若是籠統的（家人、小孩）再看名字 */
  function inferRelationship(c) {
    const rel = String(c.relation || c.role || '').trim(), label = String(c.label || c.name || '').trim();
    if (REL_MAP[rel]) return { relationship: REL_MAP[rel], customRelationship: '' };
    if (GENERIC.has(rel) && REL_MAP[label]) return { relationship: REL_MAP[label], customRelationship: '' };
    if (rel) return { relationship: 'other', customRelationship: rel };
    return { relationship: null, customRelationship: '' };
  }
  const relText = (c) => (!c || !c.relationship ? '' : c.relationship === 'other' ? (c.customRelationship || '其他') : REL_LABEL[c.relationship] || '');

  /* 2026-11-13：程式自己畫的 48 個 SVG 預設頭像已刪除（使用者要求）。同行者頭像改用頭像庫（type=library）或照片（type=photo）。 */

  /** 一位同行者正規化：補欄位、不刪任何舊欄位（label、relation、notes 都保留） */
  function normalizeCompanion(c) {
    const out = Object.assign({}, c);
    out.name = out.name || out.label || '';
    if (!out.label) out.label = out.name;
    if (!('relationship' in c) || c.relationship === undefined) Object.assign(out, inferRelationship(c));
    if (out.customRelationship == null) out.customRelationship = '';
    if (!out.avatar) out.avatar = c.photo ? { type: 'photo', photo: c.photo } : null;
    if (out.avatar && out.avatar.type === 'preset') out.avatar = null; // 舊的自繪預設頭像已移除 → 改顯示名字第一個字，請重新從頭像庫選
    if (out.note == null) out.note = c.notes || '';
    if (!out.createdAt) out.createdAt = now();
    if (!out.updatedAt) out.updatedAt = out.createdAt;
    return out;
  }
  const needsNormalize = (c) => (c.avatar && c.avatar.type === 'preset') || !c.name || !('relationship' in c) || c.customRelationship == null || !('avatar' in c) || c.note == null || !c.createdAt || !c.updatedAt;

  /* ── Repo ── */
  const base = TM.createRepo;
  TM.createRepo = function (backend, initial) {
    const repo = base(backend, initial);
    const db = repo.db;
    const list = () => repo.config().companions || [];
    /** 舊資料第一次載入：關係文字對應成選項、補欄位。只新增欄位，不刪任何同行者。 */
    repo.normalizeCompanions = async () => {
      const raw = (db.config || {}).companions || [];
      if (raw.some((c) => c && !c.id)) await repo.saveConfigPatch({ companions: raw.map((c) => (c && !c.id ? Object.assign({}, c, { id: 'per_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }) : c)) });
      const selfs = list().filter((c) => c.relationship === 'self' && !c.legacySelf);
      if (selfs.length) {
        const prof = (db.config || {}).profile || {};
        if (!prof.nickname && selfs[0].name) await repo.saveConfigPatch({ profile: Object.assign({}, prof, { nickname: selfs[0].name }) });
        for (const c of selfs) await repo.upsertConfigItem('companions', { id: c.id, legacySelf: true, removed: true, hidden: true });
      }
      const todo = list().filter((c) => !c.removed && needsNormalize(c));
      for (const c of todo) await repo.upsertConfigItem('companions', normalizeCompanion(c));
      return todo.length;
    };
    repo.selfCompanion = (exceptId) => list().find((c) => !c.removed && !c.hidden && c.relationship === 'self' && c.id !== exceptId) || null;
    /** 新增／更新同行者（同一份 Companion 資料） */
    repo.saveCompanion = async (input) => {
      const name = String(input.name || input.label || '').trim(); if (!name) throw new Error('請輸入姓名或暱稱');
      if (input.relationship && !REL_LABEL[input.relationship]) throw new Error('未知的關係');
      if (input.relationship === 'self') throw new Error('「我」不是同行者：請在「我的」設定個人資料');
      if (input.relationship === 'self' && repo.selfCompanion(input.id)) { const e = new Error('已經有一位同行者設定為自己'); e.code = 'self_exists'; throw e; }
      if (input.relationship === 'other' && !String(input.customRelationship || '').trim()) throw new Error('請輸入關係');
      if (input.avatar && !['photo', 'generated', 'library'].includes(input.avatar.type)) throw new Error('未知的頭像類型');
      if (input.avatar && input.avatar.type === 'library' && !input.avatar.avatarId) throw new Error('沒有選擇頭像');
      const prev = input.id ? list().find((c) => c.id === input.id) : null;
      const rec = Object.assign({}, prev || {}, input, { name, label: name, customRelationship: input.relationship === 'other' ? String(input.customRelationship || '').trim() : '', updatedAt: now() });
      if (!rec.createdAt) rec.createdAt = rec.updatedAt;
      if ('note' in input) rec.notes = input.note; // 舊欄位同步，其他頁面仍讀得到
      if (rec.relationship) rec.relation = relText(rec);
      if (!prev) { const p = await repo.addPerson(rec); return p; }
      await repo.upsertConfigItem('companions', rec); return rec;
    };
    /** 刪除同行者：沒有任何紀錄 → 真的刪掉；已出現在旅行／造訪紀錄 → 從名單移除（removed），歷史紀錄裡的名字保留 */
    repo.removeCompanion = async (id) => {
      const c = list().find((x) => x.id === id); if (!c) throw new Error('找不到同行者');
      if (repo.personInUse(id)) return repo.upsertConfigItem('companions', { id, removed: true, hidden: true });
      return repo.saveConfigPatch({ companions: ((db.config || {}).companions || []).filter((x) => x.id !== id) });
    };
    /** 旅行的人：我（除非這趟標記「本次未參與」）＋同行者（不含舊的「自己」資料） */
    repo.tripPeople = (t) => {
      const all = list();
      const comps = ((t && t.participants) || []).map((id) => all.find((c) => c.id === id)).filter((c) => c && !c.legacySelf && c.relationship !== 'self');
      return { me: !(t && t.meAbsent), companions: comps, count: comps.length + (t && t.meAbsent ? 0 : 1) };
    };
    /** 一趟旅行的同行者：最多一位「自己」 */
    repo.checkParticipants = (ids) => { const selfs = (ids || []).map((id) => list().find((c) => c.id === id)).filter((c) => c && c.relationship === 'self'); return selfs.length > 1 ? '已經有一位同行者設定為自己' : null; };
    repo.companionStats = (id) => {
      const trips = Object.values(db.trips).filter((t) => !t.deleted && (t.participants || []).includes(id));
      const visits = Object.values(db.visits).filter((v) => (v.companions || []).includes(id) && db.places[v.placeId] && !db.places[v.placeId].deleted);
      const places = [...new Set(visits.map((v) => v.placeId))];
      const withWhom = {}; for (const t of trips) for (const o of t.participants || []) if (o !== id) withWhom[o] = (withWhom[o] || 0) + 1;
      return { trips, visits, places, withWhom };
    };
    return repo;
  };

  Object.assign(TM, { RELATIONSHIPS, REL_OPTIONS, REL_LABEL, inferRelationship, relText, normalizeCompanion });
  if (typeof module !== 'undefined') module.exports = TM;
})(typeof globalThis !== 'undefined' ? globalThis : window);
