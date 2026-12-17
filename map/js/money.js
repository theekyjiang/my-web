/* 我的旅行地圖 — 價格格式化＋匯率（2026-11-14）
 *
 * 規則（全站只用這一套）：
 *   ・沒有原始幣別，或原始幣別＝預設幣別 → 只顯示一個價格：$299
 *   ・原始幣別 ≠ 預設幣別 → 原價 ≈ 預設幣別換算：US$29.99 ≈ $960
 *   ・換算只是顯示層：原始價格與原始幣別永遠保存在購買紀錄裡，換算結果不寫回資料。
 *   ・預設幣別在「設定 → 預設幣別」，預設 TWD；改了之後所有外幣紀錄重新換算成新的預設幣別。
 *
 * 匯率（ExchangeRateProvider）依序：
 *   1. 線上：ExchangeRate-API Open Access（open.er-api.com，免 API Key、每日更新）。前端不放任何金鑰。
 *   2. 手動：使用者自己在「匯率」填過的匯率（選填，不填也能用）。
 *   3. 預設參考匯率（FALLBACK）：各幣別對 TWD 約略近 3 年平均，只在拿不到線上匯率時使用；
 *      這不是任何一天的實際交易匯率，畫面上會標示「預設參考匯率」。
 *   4. 連預設參考匯率都沒有的幣別 → 顯示「換算暫時無法取得」，原始價格照常顯示。
 *
 * 歷史購物紀錄固定匯率（2026-11-15）：
 *   新增購買紀錄時，把「當時用的匯率」存進紀錄（fxAtRecord：to、rate、source、date、provider）。
 *   之後線上匯率怎麼變，這筆紀錄都用當時的匯率顯示；只有改了這筆紀錄的幣別才重新取匯率。
 *   舊紀錄（這個功能之前建立、沒有存匯率的）沒有「當時匯率」可以用 → 以目前匯率換算，並標示出來。
 */
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, esc = UI.esc;

  const SYM = { TWD: 'NT$', JPY: '¥', KRW: '₩', CNY: 'CN¥', USD: 'US$', EUR: '€', GBP: '£', HKD: 'HK$', THB: '฿', SGD: 'S$', AUD: 'A$', CAD: 'C$', CHF: 'CHF ', MOP: 'MOP$', VND: '₫', MYR: 'RM', PHP: '₱', IDR: 'Rp' };
  const NO_DECIMALS = new Set(['TWD', 'JPY', 'KRW', 'VND', 'IDR']);
  // 預設幣別本身只顯示「$」（使用者知道預設是什麼）；非「元」系的幣別保留自己的符號（¥、₩、€…）
  const DEFAULT_SHORT = { TWD: '$', USD: '$', HKD: '$', SGD: '$', AUD: '$', CAD: '$', MOP: '$' };
  const NAMES = { TWD: '新台幣', JPY: '日圓', KRW: '韓元', CNY: '人民幣', USD: '美元', EUR: '歐元', GBP: '英鎊', HKD: '港幣', THB: '泰銖', SGD: '新加坡幣' };

  TM.defaultCurrency = (cfg) => (cfg && cfg.defaultCurrency) || 'TWD';
  TM.currencyName = (c) => NAMES[c] || c;
  const cfgNow = () => S.cfg || {};
  const symOf = (c, cfg) => SYM[c] || (((cfg || {}).currencies || []).find((x) => x.id === c) || {}).symbol || c + ' ';
  const num = (v, dg) => Number(v).toLocaleString('en-US', { maximumFractionDigits: dg, minimumFractionDigits: 0 });

  /** 單一價格（原始金額，不換算）：沒有幣別或＝預設幣別 → $299；其他 → US$29.99 */
  TM.fmtAmount = (v, cur, cfg, dg) => {
    if (v == null || isNaN(v)) return null;
    const d = TM.defaultCurrency(cfg), own = !cur || cur === d, c = cur || d;
    return (own ? DEFAULT_SHORT[d] || symOf(d, cfg) : symOf(c, cfg)) + num(v, dg != null ? dg : NO_DECIMALS.has(c) ? 0 : 2);
  };
  /** 換算結果四捨五入成好讀的金額 */
  const readable = (v, c) => { const a = Math.abs(v); const dg = NO_DECIMALS.has(c) || a >= 100 ? 0 : a >= 1 ? 1 : 2; return num(Math.round(v * 10 ** dg) / 10 ** dg, dg); };

  /* ───────── 預設參考匯率：1 單位外幣 ≈ 多少 TWD（約略近 3 年平均；不是即時、不是歷史當日匯率） ───────── */
  TM.FX_FALLBACK = Object.freeze({ USD: 31.64, JPY: 0.207, CNY: 4.50, KRW: 0.0231, EUR: 35.57, GBP: 41.62 });
  TM.FX_FALLBACK_LABEL = '預設參考匯率（約近 3 年平均）';

  /* ───────── ExchangeRateProvider ───────── */
  const KEY = 'tm.fx.live.v1';
  const FX = TM.ExchangeRateProvider = {
    name: 'ExchangeRate-API（open.er-api.com）',
    url: 'https://open.er-api.com/v6/latest/USD',
    live: null, status: 'idle', error: null,
    /** 讀快取；超過 6 小時或 force 才重新抓。失敗不影響任何購買紀錄。 */
    load(force) {
      if (this.status === 'loading') return;
      if (!this.live) { try { const c = JSON.parse(root.localStorage.getItem(KEY) || 'null'); if (c && c.rates) this.live = c; } catch (e) { /* 無法使用儲存空間就不快取 */ } }
      if (!force && this.live && Date.now() - Date.parse(this.live.fetchedAt) < 6 * 3600e3) { this.status = 'ok'; return; }
      if (typeof root.fetch !== 'function') { this.status = this.live ? 'ok' : 'failed'; return; }
      this.status = 'loading';
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = setTimeout(() => ctl && ctl.abort(), 8000);
      root.fetch(this.url, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' }).then((r) => r.json()).then((j) => {
        clearTimeout(timer);
        if (!j || j.result !== 'success' || !j.rates || !j.rates.TWD) throw new Error('匯率資料格式不正確');
        this.live = { base: j.base_code || 'USD', rates: j.rates, fetchedAt: new Date().toISOString(), sourceUpdated: j.time_last_update_utc || null, provider: this.name };
        this.status = 'ok'; this.error = null;
        try { root.localStorage.setItem(KEY, JSON.stringify(this.live)); } catch (e) { /* ignore */ }
        if (UI.renderSoon) UI.renderSoon();
      }).catch((e) => {
        clearTimeout(timer);
        this.status = this.live ? 'ok' : 'failed'; this.error = String((e && e.message) || e);
        if (UI.renderSoon) UI.renderSoon();
      });
    },
    /** from → to 的匯率：{ rate, base, quote, fetchedAt, provider } 或 null（沒有來源就是 null，不猜） */
    rate(from, to, cfg) {
      if (!from || !to) return null;
      if (from === to) return { rate: 1, base: from, quote: to, source: 'same' };
      const L = this.live;
      if (L && L.rates[from] && L.rates[to]) return { rate: L.rates[to] / L.rates[from], base: from, quote: to, fetchedAt: L.fetchedAt, provider: L.provider, source: 'live' };
      // 線上拿不到：手動（使用者填過的）→ 預設參考匯率；兩者都以 TWD 為中介，可以算交叉匯率（例：JPY → USD）
      const m = (cfg && cfg.fx) || {};
      const leg = (c) => (c === 'TWD' ? { rate: 1, src: 'same' } : m[c] && m[c].rate && (!m[c].to || m[c].to === 'TWD') ? { rate: m[c].rate, date: m[c].date, src: 'manual' } : TM.FX_FALLBACK[c] ? { rate: TM.FX_FALLBACK[c], src: 'fallback' } : null);
      const a = leg(from), b = leg(to);
      if (!a || !b) return null;
      const src = a.src === 'fallback' || b.src === 'fallback' ? 'fallback' : 'manual';
      return { rate: a.rate / b.rate, base: from, quote: to, fetchedAt: src === 'manual' ? [a.date, b.date].filter(Boolean).sort()[0] || null : null,
        provider: src === 'fallback' ? TM.FX_FALLBACK_LABEL : '手動輸入的匯率', source: src, manual: src === 'manual' };
    },
  };

  /** 建立購買紀錄時要存下的匯率快照（換成「當時的預設幣別」）；同幣別或拿不到匯率 → null */
  TM.fxSnapshot = (cur, cfg, date) => {
    cfg = cfg || cfgNow(); const to = TM.defaultCurrency(cfg);
    if (!cur || cur === to) return null;
    const r = FX.rate(cur, to, cfg); if (!r) return null;
    return { from: cur, to, rate: r.rate, source: r.source, provider: r.provider || null, date: date || new Date().toISOString().slice(0, 10), fetchedAt: r.fetchedAt || null };
  };
  /** 一筆金額要用的匯率：紀錄當時存下的 → 目前的（舊紀錄）。預設幣別改過時，當時匯率再接一段目前的交叉匯率。 */
  const rateFor = (cur, d, cfg, snap) => {
    if (snap && snap.rate && (!snap.from || snap.from === cur)) {
      const to = snap.to || 'TWD';
      if (to === d) return { rate: snap.rate, fetchedAt: snap.date || snap.fetchedAt || null, provider: snap.provider || (snap.source === 'fallback' ? TM.FX_FALLBACK_LABEL : null), source: snap.source || 'manual', fixed: true };
      const hop = FX.rate(to, d, cfg); if (hop) return { rate: snap.rate * hop.rate, fetchedAt: snap.date || null, provider: snap.provider, source: snap.source, fixed: true, hop: true };
    }
    const r = FX.rate(cur, d, cfg); return r ? Object.assign({}, r, { fixed: false }) : null;
  };
  /** 顯示用的價格資料（不寫回購買紀錄）：原價、原幣別、預設幣別、換算價格、匯率來源。snap＝紀錄的 fxAtRecord */
  TM.priceView = (v, cur, cfg, snap) => {
    cfg = cfg || cfgNow();
    const d = TM.defaultCurrency(cfg);
    const out = { originalPrice: v, originalCurrency: cur || null, displayCurrency: d, convertedPrice: null, rate: null, fetchedAt: null, provider: null, source: null, fixed: false, needsConversion: !!cur && cur !== d && v != null };
    if (out.needsConversion) { const r = rateFor(cur, d, cfg, snap); if (r) Object.assign(out, { convertedPrice: v * r.rate, rate: r.rate, fetchedAt: r.fetchedAt || null, provider: r.provider || null, source: r.source || null, fixed: !!r.fixed }); }
    return out;
  };
  /** 一筆購買紀錄換成預設幣別（帳本合計用）：用紀錄當時的匯率；null＝無法換算 */
  TM.recordInDefault = (v, r, cfg) => { cfg = cfg || cfgNow(); const d = TM.defaultCurrency(cfg); const cur = (r && r.currency) || d; if (cur === d) return v; const x = rateFor(cur, d, cfg, r && r.fxAtRecord); return x ? v * x.rate : null; };
  const srcLabel = (pv) => pv.fixed ? (pv.source === 'live' ? '購買時線上匯率' : pv.source === 'fallback' ? '購買時使用預設參考匯率' : '購買時手動匯率') : (pv.source === 'live' ? '以目前線上匯率換算（舊紀錄）' : pv.source === 'fallback' ? '以預設參考匯率換算（約近 3 年平均）' : '以手動匯率換算');

  /** 只顯示原始金額（原價、折扣等明細用） */
  UI.money = (v, cur, dg) => (v == null || isNaN(v) ? '<span class="unknown-txt">⚪ 未知</span>' : esc(TM.fmtAmount(v, cur, cfgNow(), dg)));
  /** 完整價格：$299／US$29.99 ≈ $960／¥1,280（換算暫時無法取得）。opt.meta：加上「以目前匯率換算 · 日期 · 來源」 */
  UI.price = (v, cur, opt) => {
    if (v == null || isNaN(v)) return '<span class="unknown-txt">⚪ 未知</span>';
    const cfg = cfgNow(), pv = TM.priceView(v, cur, cfg, opt && opt.fx);
    let h = '<span class="pr-o">' + esc(TM.fmtAmount(v, cur, cfg)) + '</span>';
    if (!pv.needsConversion) return h;
    if (FX.status === 'idle' && !pv.fixed) FX.load();
    if (pv.convertedPrice == null) return h + ' <small class="pr-na">' + esc(TM.currencyName(pv.displayCurrency)) + '換算暫時無法取得</small>';
    h += ' <span class="pr-x">≈ ' + esc((DEFAULT_SHORT[pv.displayCurrency] || symOf(pv.displayCurrency, cfg)) + readable(pv.convertedPrice, pv.displayCurrency)) + '</span>';
    if (opt && opt.meta) h += '<small class="pr-meta">' + esc(srcLabel(pv)) + ' · 1 ' + esc(cur) + ' ≈ ' + esc(String(+pv.rate.toPrecision(4))) + ' ' + esc(pv.displayCurrency) + (pv.fetchedAt ? ' · ' + esc(pv.fetchedAt.slice(0, 10).replace(/-/g, '/')) : '') + (pv.source === 'live' && pv.provider ? ' · ' + esc(pv.provider) : '') + '</small>';
    return h;
  };
  /** 純文字版（給 title、摘要） */
  TM.priceText = (v, cur, cfg, snap) => {
    cfg = cfg || cfgNow(); if (v == null || isNaN(v)) return '';
    const pv = TM.priceView(v, cur, cfg, snap); const o = TM.fmtAmount(v, cur, cfg);
    return pv.convertedPrice == null ? o : o + ' ≈ ' + (DEFAULT_SHORT[pv.displayCurrency] || symOf(pv.displayCurrency, cfg)) + readable(pv.convertedPrice, pv.displayCurrency);
  };
  /** 合計：多種幣別的金額換算成預設幣別；缺匯率的幣別另外列出（不硬算） */
})(typeof window !== 'undefined' ? window : globalThis);
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, esc = UI.esc;
  /** 新增／編輯購買紀錄：清楚分開「原始價格、原始幣別、預設幣別換算」，換算結果不會被當成原價存回去 */
  UI.priceOrigHtml = (v, cur, snap) => {
    if (v == null) return '';
    const pv = TM.priceView(v, cur, null, snap);
    const row = (k, x) => '<div class="pr-r"><span>' + k + '</span><b>' + x + '</b></div>';
    return '<div class="pr-orig">' + row('原始價格', esc(String(v))) + row('原始幣別', cur ? esc(cur + '｜' + TM.currencyName(cur)) : '<i>未設定（視為預設幣別）</i>') +
      row('預設顯示', esc(pv.displayCurrency + '｜' + TM.currencyName(pv.displayCurrency))) +
      (pv.needsConversion ? row('換算', pv.convertedPrice != null ? UI.price(v, cur, { meta: true, fx: snap }).replace(/^<span class="pr-o">[^<]*<\/span> /, '') : '<i>' + esc(TM.currencyName(pv.displayCurrency)) + '換算暫時無法取得</i>') : '') + '</div>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
(function (root) {
  const TM = root.TM, UI = root.UI, S = UI.S, A = UI.actions, esc = UI.esc;
  /* 設定 → 預設幣別：只改「≈ 換算」用的幣別；不會改任何購買紀錄的原始價格或原始幣別 */
  A.defCurSheet = () => UI.openSheet('defCur', {});
  UI.sheets.defCur = () => {
    const cur = TM.defaultCurrency(S.cfg);
    return { title: '預設幣別',
      body: '<p class="muted" style="margin-top:0">外幣購買紀錄會顯示「原價 ≈ 預設幣別」。改了之後所有外幣紀錄會用新的預設幣別重新換算；原始價格與原始幣別永遠不變。</p>' +
        '<div class="radio-l">' + S.cfg.currencies.map((c) => '<button class="rb' + (c.id === cur ? ' on' : '') + '" data-a="defCurPick" data-x="' + esc(c.id) + '"><i></i>' + esc(c.id + '｜' + TM.currencyName(c.id)) + '</button>').join('') + '</div>',
      foot: '<button class="btn block" data-a="closeSheet">完成</button>' };
  };
  A.defCurPick = async (c) => { await UI.async(() => S.repo.saveConfigPatch({ defaultCurrency: c }), '✓ 預設幣別：' + c); S.cfg = S.repo.config(); UI.renderSheet(); UI.render(); };
})(typeof window !== 'undefined' ? window : globalThis);
