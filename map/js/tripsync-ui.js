/* 旅行規劃同步：畫面
 * - 每個分頁第一層頁面上方：「‹ 我的旅行」（回到我的旅行入口）＋「待補充 N」
 * - 待補充清單（tsPending）：從旅行建立、但還沒有我的造訪紀錄的地點，逐筆補充
 * - 旅行詳情：這趟旅行的地點（Trip Place），我的參與狀態；旅行完成後只問「這次有哪些地方想留下心得？」
 * - 地點詳情：這個地點來自哪些旅行（來源追蹤）＋ 目前狀態（旅行規劃中／待補充）
 */
(function (root) {
  const UI = root.UI, A = UI.actions, S = root.S, TM = root.TM;
  const ENTRY = '../index.html';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const db = () => S.repo.db, R = () => S.repo;
  const WHY = { absent: '這趟旅行我沒有參與', cancelled: '旅行已取消', novisit: '旅行已結束，還沒有我的造訪紀錄' };
  const md = (d) => (d ? d.slice(5).replace('-', '/') : '');
  const range = (t) => (t.startDate ? t.startDate.replace(/-/g, '.') + (t.endDate && t.endDate !== t.startDate ? '–' + t.endDate.slice(5).replace('-', '.') : '') : '日期未定');

  /* ── 開啟時同步（只有擁有者；不擋畫面） ── */
  /* 效能：先讀很小的索引（每趟旅行一行＋指紋），只下載「新的或有變動」的旅行檔；沒有變動就完全不做事 */
  async function changedFeed() {
    if (root.TM_TRIP_FEED) return root.TM_TRIP_FEED;                 // 舊格式（整包）仍可用
    const idx = root.TM_TRIP_FEED_INDEX; if (!idx || !Array.isArray(idx.trips)) return null;
    const trips = Object.values(db().trips).filter((t) => !t.deleted);
    const dismissed = ((db().config || {}).tripSyncDismissed) || [];
    const need = idx.trips.filter((e) => !dismissed.includes(e.ref)).filter((e) => { const t = trips.find((x) => x.syncRef === e.ref); return !t || t.syncHash !== e.hash || !Array.isArray(t.syncPlaceIds); });
    S.tripSyncIdle = !need.length;
    if (!need.length) return { trips: [] };
    const got = await Promise.all(need.map((e) => fetch(e.file, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    return { trips: got.filter(Boolean) };
  }
  UI.tripSyncBoot = async () => {
    if (!S.isOwner || !TM.syncTrips || (!root.TM_TRIP_FEED && !root.TM_TRIP_FEED_INDEX)) return;
    if (S.tripSyncing) return;
    const feed = await changedFeed();
    if (!feed || !feed.trips.length) { S.tripSync = { at: new Date().toISOString(), tripsSkipped: (root.TM_TRIP_FEED_INDEX || { trips: [] }).trips.length }; return; }
    S.tripSyncing = true; S.batchWrite = true; UI.renderSoon && UI.renderSoon();
    try {
      let shown = false;
      const st = await TM.syncTrips(R(), feed, { progress: (n, total) => { if ((n > 60 || shown) && n % 100 === 0) { shown = true; UI.toast('正在從旅行同步地點… ' + n + '／' + total); } } });
      S.tripSync = Object.assign({ at: new Date().toISOString() }, st);
      if (st.placesNew || st.tripsNew || st.placesLinked || st.unlinked) {
        const bits = []; if (st.tripsNew) bits.push(st.tripsNew + ' 趟旅行'); if (st.placesNew) bits.push('新增 ' + st.placesNew + ' 個地點'); if (st.placesLinked) bits.push('關聯 ' + st.placesLinked + ' 個既有地點'); if (st.unlinked) bits.push('解除 ' + st.unlinked + ' 個行程已拿掉的地點');
        UI.toast('✓ 已從旅行同步：' + bits.join('・'));
      }
    } catch (e) { console.warn('tripsync', e); UI.toast('⚠️ 旅行地點同步沒有完成：' + (e && e.message || e) + '（下次開啟會再試）'); }
    S.tripSyncing = false; if (UI.endBatch) UI.endBatch(); else S.batchWrite = false; UI.render();
  };

  /* ── 第一層頁面上方：‹ 我的旅行 ＋ 待補充 ── */
  UI.tsTopBar = () => {
    if (!S.isOwner) return '';
    const n = TM.pendingPlaces ? TM.pendingPlaces(db(), UI.today()).length : 0;
    return '<div class="ts-bar"><a class="ts-back" href="' + ENTRY + '" aria-label="回到我的旅行">‹ 我的旅行</a>' + (S.tripSyncing ? '<span class="ts-sync" style="font-size:12px;opacity:.7;margin-left:8px">正在整理旅行地圖資料…</span>' : '') +
      (n ? '<button class="ts-pend" data-a="tsPending">待補充 <b>' + n + '</b> ›</button>' : '') + '</div>';
  };

  /* ── 待補充清單 ── */
  A.tsPending = () => UI.go('tsPending', {});
  UI.views.tsPending = () => {
    const list = TM.pendingPlaces(db(), UI.today());
    const by = new Map();
    for (const x of list) { const t = x.s.trips[0]; const k = t ? t.id : ''; if (!by.has(k)) by.set(k, { t, rows: [] }); by.get(k).rows.push(x); }
    const groups = [...by.values()].sort((a, b) => ((b.t && b.t.startDate) || '').localeCompare((a.t && a.t.startDate) || ''));
    return { html: UI.header('待補充', { right: '<span class="sub">' + list.length + ' 筆</span>' }) +
      '<p class="ts-lead">這些地點是從旅行資料建立的，<b>不代表你沒去過</b>，只是還沒有你自己的造訪紀錄。真的去過時補一筆造訪；沒去過就留著當資料。</p>' +
      (list.length ? groups.map((g) => '<section class="ts-grp"><h2>' + esc(g.t ? g.t.name : '其他') + '<small>' + esc(g.t ? range(g.t) + '・' + (WHY[g.rows[0].s.why] || '') : '') + '</small></h2>' +
        g.rows.map((x) => row(x.p, g.t)).join('') + '</section>').join('') : '<p class="ts-empty">目前沒有待補充的地點。</p>') };
  };
  function row(p, t, opt) {
    const c = UI.cat(p.category); const inf = t && p.tripInfo && p.tripInfo[t.id];
    return '<div class="ts-row"><button class="ts-main" data-a="openPlace" data-x="' + p.id + '"><span class="ts-ic">' + UI.catIcon(p.category) + '</span><span class="ts-tx"><b>' + esc(p.name) + '</b><small>' +
      esc([c && c.label, p.subcategory, inf && inf.day].filter(Boolean).join('・')) + '</small></span></button>' +
      (opt && opt.state ? '<span class="ts-st ' + opt.state.k + '">' + opt.state.label + '</span>' : '') +
      '<button class="ts-go" data-a="tsVisit" data-x="' + p.id + '" data-y="' + (t ? t.id : '') + '">＋ 去過</button></div>';
  }
  /** 補一筆造訪：只在使用者按下時才建立 Visit；有參與的旅行就預先歸入這趟旅行 */
  A.tsVisit = (placeId, el) => {
    const tid = el && el.dataset && el.dataset.y; const t = tid && db().trips[tid];
    const useTrip = t && !t.meAbsent && TM.tripStatus(t, UI.today()) !== 'cancelled' ? t : null;
    const date = useTrip && useTrip.startDate && useTrip.startDate <= UI.today() ? useTrip.startDate : UI.today();
    UI.go('visit', { placeId, visitId: null, draft: { createdFrom: 'trip-sync', visitDate: date, tripId: useTrip ? useTrip.id : null, tripAuto: false, tripChoice: useTrip ? undefined : 'none', rating: null, revisit: null, feelingTags: [], negTags: [], companions: [], personalNote: '', photos: [] }, tagUI: {} });
  };
  A.tsAbsent = async (id) => { const t = db().trips[id]; if (!t) return; await UI.async(() => R().save('trip', Object.assign({}, t, { meAbsent: !t.meAbsent })), t.meAbsent ? '已改成：我有參與' : '已改成：我沒有參與（地點標為待補充）'); };
  A.tsTripMore = (id) => { S.tsOpen = S.tsOpen === id ? null : id; UI.render(); };

  /* ── 旅行詳情：加上「旅行規劃的地點」 ── */
  const baseTrip = UI.views.trip;
  UI.views.trip = (p) => {
    const out = baseTrip(p); const t = db().trips[p.id];
    if (!t || !out || !out.html || p.edit) return out;
    const ids = (t.placeIds || []).filter((id) => db().places[id] && !db().places[id].deleted);
    if (!t.syncRef && !ids.length) return out;
    const today = UI.today(), st = TM.tripStatus(t, today);
    const visited = new Set(Object.values(db().visits).filter((v) => v.tripId === t.id).map((v) => v.placeId));
    const places = ids.map((id) => db().places[id]);
    const notYet = places.filter((pl) => !visited.has(pl.id));
    const stateOf = (pl) => visited.has(pl.id) ? { k: 'visited', label: '這次去過' } : t.meAbsent ? { k: 'pending', label: '待補充' } : st === 'cancelled' ? { k: 'pending', label: '待補充' } : st === 'completed' ? { k: 'pending', label: '待補充' } : { k: 'planned', label: '規劃中' };
    const cats = {}; places.forEach((pl) => { const c = UI.cat(pl.category); const k = c ? c.label : '其他'; cats[k] = (cats[k] || 0) + 1; });
    const open = S.tsOpen === t.id;
    const ask = st === 'completed' && !t.meAbsent && notYet.length ? '<div class="ts-ask"><b>這次有哪些地方你想留下心得？</b><p>行程裡還有 ' + notYet.length + ' 個地點沒有造訪紀錄。去過的按「＋ 去過」補一筆就好，不用重新建立地點。</p></div>' : '';
    const sec = '<section class="ts-trip"><div class="ts-h"><h2>這趟旅行的地點<small>' + places.length + ' 個・' + Object.entries(cats).map(([k, n]) => k + ' ' + n).join('・') + '</small></h2>' +
      (t.entryUrl ? '<a class="ts-link" href="' + esc(t.entryUrl) + '">旅行頁 ›</a>' : '') + '</div>' +
      '<div class="ts-me"><span>我的參與：<b>' + (t.meAbsent ? '沒有參與' : '有參與') + '</b></span><button class="ts-sw" data-a="tsAbsent" data-x="' + t.id + '">改成' + (t.meAbsent ? '有參與' : '沒有參與') + '</button></div>' +
      '<p class="ts-lead">' + (t.meAbsent ? '我沒有參與這趟旅行：地點會保留在地圖裡，但不算我的造訪，標為「待補充」。' : st === 'cancelled' ? '旅行已取消：地點都保留，不算造訪。' : st === 'completed' ? '旅行已完成：只有你按「去過」的地點才會成為造訪紀錄。' : '這些是安排要去的地點，出發前不會算成「去過」。') + '</p>' + ask +
      '<button class="ts-more" data-a="tsTripMore" data-x="' + t.id + '" aria-expanded="' + open + '">' + (open ? '收起地點清單' : '展開 ' + places.length + ' 個地點') + '</button>' +
      (open ? '<div class="ts-list">' + (st === 'completed' && !t.meAbsent ? notYet.concat(places.filter((pl) => visited.has(pl.id))) : places).map((pl) => row(pl, t, { state: stateOf(pl) })).join('') + '</div>' : '') + '</section>';
    const at = out.html.indexOf('<section'); out.html = at > 0 ? out.html.slice(0, at) + sec + out.html.slice(at) : out.html + sec;
    return out;
  };

  /* ── 地點詳情：來源旅行＋狀態 ── */
  const basePlace = UI.views.place;
  UI.views.place = (p) => {
    const out = basePlace(p); const pl = db().places[p.id];
    if (!pl || !out || !out.html || !(pl.tripRefs && pl.tripRefs.length || pl.origin)) return out;
    const s = TM.placeTripState(db(), pl, UI.today());
    const refs = (pl.tripRefs || []).map((id) => db().trips[id]).filter(Boolean);
    const org = pl.origin && db().trips[pl.origin.tripId];
    const all = refs.slice(); if (org && !all.includes(org)) all.push(org);
    all.sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
    const badge = s && s.k === 'pending' ? '<span class="ts-st pending">待補充</span><small>' + esc(WHY[s.why] || '') + '</small>' : s && s.k === 'planned' ? '<span class="ts-st planned">旅行規劃中</span><small>' + esc(s.trip.name) + '・還沒出發，不算去過</small>' : '';
    const sec = '<section class="ts-src"><h2>來源旅行</h2>' + (badge ? '<div class="ts-state">' + badge + '</div>' : '') + '<ul>' + all.map((t) => { const inf = pl.tripInfo && pl.tripInfo[t.id];
      const dm = inf && inf.day && /Day\s*(\d+)/i.exec(inf.day);
      return '<li><button data-a="openTrip" data-x="' + t.id + '"><b>' + esc(t.name) + '</b><small>' + esc(range(t) + (t.meAbsent ? '・我沒有參與' : '') + (inf && inf.day ? '・' + inf.day : '') + (refs.includes(t) ? '' : '・行程已拿掉')) + '</small></button>' +
        (t.entryUrl && refs.includes(t) ? '<a class="ts-link" href="' + esc(t.entryUrl + (dm ? '#day' + dm[1] : '')) + '">' + (dm ? '看 Day ' + dm[1] + ' 行程 ›' : '旅行頁 ›') + '</a>' : '') + '</li>'; }).join('') + '</ul>' +
      (s && s.k !== 'visited' ? '<button class="ts-go wide" data-a="tsVisit" data-x="' + pl.id + '" data-y="' + ((s.trip || all[all.length - 1] || {}).id || '') + '">＋ 我去過這裡（補一筆造訪）</button>' : '') + '</section>';
    const at = out.html.indexOf('<section class="dsec'); out.html = at > 0 ? out.html.slice(0, at) + sec + out.html.slice(at) : out.html + sec;
    return out;
  };

  /* ── 刪除由旅行頁同步來的旅行：記住，之後不再自動建立回來（地點照樣保留） ── */
  const baseDel = A.tripDeleteDo;
  A.tripDeleteDo = async (id) => {
    const t = db().trips[id];
    if (t && t.syncRef) { const c = db().config || {}; const d = (c.tripSyncDismissed || []).concat(t.syncRef); try { await R().save('config', Object.assign({}, c, { tripSyncDismissed: [...new Set(d)] })); } catch (e) {} }
    return baseDel(id);
  };
})(window);
