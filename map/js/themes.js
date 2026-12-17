/* 我的旅行地圖 — Theme System
 * 6 套內建主題共用同一套 Semantic Token；所有 UI 與地球儀的顏色都只引用這些 Token（CSS 變數）。
 * 主題只改「視覺」，不碰任何旅行資料。自訂主題會自動產生協調色並做對比檢查。
 */
(function (root) {
  const BASE_KEYS = ['background', 'surface', 'surfaceSecondary', 'surfaceTertiary', 'primary', 'primaryDark', 'primaryLight', 'accent', 'accentSecondary',
    'text', 'textSecondary', 'textMuted', 'border', 'borderStrong', 'favorite', 'success', 'warning', 'error', 'info', 'overlay', 'shadow'];
  const SEMANTIC = ['success', 'warning', 'error', 'info']; // 語意色：自訂時不開放改到失去辨識度
  const T = (id, name, en, mood, dark, v) => ({ id, name, en, mood, dark, tokens: Object.fromEntries(BASE_KEYS.map((k, i) => [k, v[i]])) });
  const THEMES = [
    T('indigo', '靛藍和紙', 'Japanese Indigo / Washi / Ink Blue', '藍染・和紙・墨色・安靜成熟', false,
      ['#F3F5F4', '#FAFBF9', '#E5EBEC', '#D9E2E4', '#315A73', '#203E52', '#C9D9E0', '#B98554', '#708B91', '#253239', '#657278', '#909A9D', '#D6DEE0', '#B9C8CD', '#B86568', '#66836F', '#B98A4E', '#A85E5B', '#557C99', 'rgba(32, 62, 82, 0.12)', 'rgba(37, 50, 57, 0.10)']),
    T('paper', '暖陽紙頁', 'Warm Paper / Caramel / Coffee', '暖紙張・咖啡・車票・旅行筆記', false,
      ['#F4F0E8', '#FBF8F2', '#EAE2D5', '#DED2C2', '#9A704C', '#745037', '#DCC6AD', '#C58A4E', '#A68C72', '#342E28', '#71685F', '#9A9289', '#DED5C9', '#C8BAA9', '#B86A68', '#77866F', '#B98A4D', '#A85F58', '#71869A', 'rgba(114, 80, 57, 0.12)', 'rgba(52, 47, 42, 0.10)']),
    T('sage', '草木灰綠', 'Muted Botanical Green / Gray Beige', '灰綠・米色・自然・成熟', false,
      ['#F1F3ED', '#FAFBF7', '#E4E8DE', '#D6DCCF', '#6E806F', '#526254', '#CBD4C8', '#A3835D', '#87927D', '#2F3730', '#697168', '#959C94', '#D7DDD3', '#BBC5B9', '#B66D70', '#66816B', '#AE8650', '#A65F5C', '#70899A', 'rgba(82, 98, 84, 0.12)', 'rgba(48, 54, 47, 0.10)']),
    T('postal', '復古郵章', 'Postcard / Stamp / Old Map', '明信片・郵戳・舊地圖・旅行章', false,
      ['#F2EEE6', '#FBF8F1', '#E7DED2', '#D9CDC0', '#8A6B58', '#654D40', '#D6C3B4', '#B45F4E', '#8A7B69', '#352F2B', '#716861', '#989088', '#DCD2C7', '#C4B6A8', '#B95F69', '#74816D', '#AF814D', '#A85C55', '#6F8290', 'rgba(103, 76, 67, 0.12)', 'rgba(56, 47, 43, 0.11)']),
    T('night', '夜行墨色', 'Dark Ink / Night Travel / Gray Blue', '深夜旅行・墨黑・灰藍・低亮度暖色', true,
      ['#15191D', '#1D2328', '#252D33', '#303941', '#6D9AAF', '#9DB9C5', '#344B57', '#C28B5C', '#8D7896', '#F1F0EC', '#B9BEC0', '#7E878B', '#353E43', '#465158', '#D07A78', '#7D9B83', '#C39A5A', '#C26E69', '#739BB7', 'rgba(0, 0, 0, 0.32)', 'rgba(0, 0, 0, 0.30)']),
    T('wisteria', '紫藤暮色', 'Muted Purple / Lavender / Dusk', '灰紫・葡萄紫・淡紫・暖米色', false,
      ['#F2EFF4', '#FBF9FC', '#E7E0EB', '#DCD3E1', '#74627F', '#554660', '#D8CCDE', '#B07A83', '#8D8A9E', '#302C35', '#6F6873', '#958F98', '#DCD5DF', '#C8BECC', '#B85F76', '#748A78', '#B18A55', '#B56568', '#71879B', 'rgba(85, 70, 96, 0.12)', 'rgba(48, 44, 53, 0.10)']),
  ];
  const BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));
  const DEFAULT = 'indigo';

  /* ── 色彩運算 ── */
  const hex = (h) => { h = String(h || '').trim().replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return isNaN(n) || h.length !== 6 ? null : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); if (!A || !B) return a; return toHex(A.map((x, i) => x * t + B[i] * (1 - t))); };
  const rgba = (a, alpha) => { const A = hex(a); return A ? 'rgba(' + A.join(', ') + ', ' + alpha + ')' : a; };
  const lum = (c) => { const A = hex(c); if (!A) return 0; const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(A[0]) + 0.7152 * f(A[1]) + 0.0722 * f(A[2]); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  /** 把 color 往黑或白推，直到對 bg 的對比度達到 min（自訂主題自動修正，不讓使用者做出看不清楚的配色） */
  function ensure(color, bg, min) {
    if (contrast(color, bg) >= min) return color;
    const toward = lum(bg) > 0.4 ? '#000000' : '#FFFFFF';
    for (let t = 0.95; t >= 0; t -= 0.05) { const c = mix(color, toward, t); if (contrast(c, bg) >= min) return c; }
    return toward;
  }
  const isDark = (tk) => lum(tk.background) < 0.2;

  /** 由基本 Token 推出完整 Token（地圖、導覽、輸入框、分類色……） */
  function derive(base) {
    const t = Object.assign({}, base);
    const dark = isDark(t);
    const pick = (bg) => (contrast(t.surface, bg) >= contrast(t.text, bg) ? t.surface : t.text);
    t.onPrimary = pick(t.primary);
    t.onPrimaryDark = pick(t.primaryDark);
    t.tag = mix(t.primaryLight, t.surface, 0.55);
    t.tagText = ensure(t.primaryDark, t.tag, 4.5);
    t.input = dark ? t.surfaceSecondary : t.surface;
    t.inputFocus = t.primary;
    t.navigation = t.surface;
    t.navigationActive = t.primary;
    // 地球：海洋、陸地、旅行次數固定色階（0 / 1 / 2–3 / 4–6 / 7–9 / 10+）
    t.mapLand = dark ? t.surfaceTertiary : t.surface;
    t.map = dark ? mix(t.info, t.background, 0.14) : mix(t.textMuted, t.surfaceSecondary, 0.14);
    t.mapSeaHi = dark ? mix(t.info, t.surfaceSecondary, 0.22) : mix(t.surface, t.map, 0.5);
    t.mapBorder = dark ? mix(t.textMuted, t.surfaceTertiary, 0.35) : t.borderStrong;
    t.mapVisited = t.primary;
    t.mapVisited0 = t.mapLand;
    t.mapVisited1 = dark ? mix(t.primary, t.primaryLight, 0.35) : mix(t.primary, t.mapLand, 0.4);
    t.mapVisited2 = mix(t.primary, t.mapLand, 0.55);
    t.mapVisited3 = mix(t.primary, t.mapLand, 0.7);
    t.mapVisited4 = mix(t.primary, t.mapLand, 0.85);
    t.mapVisited5 = t.primaryDark;
    t.mapShadow = dark ? 'rgba(0, 0, 0, 0.55)' : rgba(t.text, 0.26);
    t.mapGraticule = dark ? rgba(t.text, 0.07) : rgba(t.surface, 0.45);
    t.decorative = mix(t.accent, t.surface, 0.35);
    t.scrim = dark ? 'rgba(0, 0, 0, 0.55)' : rgba(t.text, 0.34);
    // 狀態色（符合／不符合／未知）的淡底
    t.successSoft = mix(t.success, t.surface, 0.16);
    t.warningSoft = mix(t.warning, t.surface, 0.16);
    t.errorSoft = mix(t.error, t.surface, 0.14);
    t.infoSoft = mix(t.info, t.surface, 0.14);
    t.unknown = t.textMuted;
    t.unknownSoft = mix(t.textMuted, t.surface, 0.14);
    t.primarySoft = mix(t.primary, t.surface, 0.12);
    t.accentSoft = mix(t.accent, t.surface, 0.16);
    t.favoriteSoft = mix(t.favorite, t.surface, 0.14);
    // 分類色：從主題色票產生，不各自寫死
    const cats = { food: t.accent, sight: t.primary, shop: t.info, stay: t.accentSecondary, exp: t.success, move: t.textSecondary, other: t.textMuted };
    for (const [k, c] of Object.entries(cats)) { t['cat-' + k] = ensure(c, t.surface, 3); t['cat-' + k + '-soft'] = mix(c, t.surface, 0.15); }
    return t;
  }

  /** 自訂主題：使用者調整主色、背景、卡片、文字、強調色、收藏色；其餘自動產生，並自動修正對比 */
  function fromCustom(c) {
    const base = Object.assign({}, (BY_ID[c.base] || BY_ID[DEFAULT]).tokens);
    if (c.advanced && c.tokens) { for (const k of BASE_KEYS) if (c.tokens[k] && !SEMANTIC.includes(k)) base[k] = c.tokens[k]; }
    else {
      const set = (k, v) => { if (hex(v)) base[k] = toHex(hex(v)); };
      set('background', c.background); set('surface', c.surface); set('text', c.text);
      set('primary', c.primary); set('accent', c.accent); set('favorite', c.favorite);
      const dark = lum(base.background) < 0.2;
      if (c.background || c.text) {
        base.surfaceSecondary = mix(base.text, base.background, dark ? 0.08 : 0.06);
        base.surfaceTertiary = mix(base.text, base.background, dark ? 0.13 : 0.1);
        base.border = mix(base.text, base.background, dark ? 0.16 : 0.12);
        base.borderStrong = mix(base.text, base.background, dark ? 0.26 : 0.22);
        base.textSecondary = mix(base.text, base.background, 0.66);
        base.textMuted = mix(base.text, base.background, 0.45);
      }
      if (c.primary) {
        base.primaryDark = dark ? mix(base.primary, '#FFFFFF', 0.7) : mix(base.primary, '#000000', 0.68);
        base.primaryLight = mix(base.primary, base.surface, 0.28);
      }
    }
    // 對比檢查與自動修正
    const bgs = [base.background, base.surface];
    base.text = bgs.reduce((c2, bg) => ensure(c2, bg, 7), base.text);
    base.textSecondary = bgs.reduce((c2, bg) => ensure(c2, bg, 4.5), base.textSecondary);
    base.textMuted = bgs.reduce((c2, bg) => ensure(c2, bg, 2.8), base.textMuted);
    base.primary = bgs.reduce((c2, bg) => ensure(c2, bg, 3), base.primary);
    base.primaryDark = ensure(base.primaryDark, base.surface, 4.5);
    base.favorite = ensure(base.favorite, base.surface, 3);
    base.accent = ensure(base.accent, base.surface, 2.6);
    for (const k of SEMANTIC) base[k] = ensure(base[k], base.surface, 3); // 語意色維持可辨識
    return base;
  }
  /** 對比報告（給主題頁顯示） */
  function contrastReport(t) {
    const rows = [['文字／背景', t.text, t.background, 4.5], ['文字／卡片', t.text, t.surface, 4.5], ['次要文字／背景', t.textSecondary, t.background, 4.5],
      ['主色／卡片', t.primary, t.surface, 3], ['主色／背景', t.primary, t.background, 3], ['按鈕文字／主色', t.onPrimary, t.primary, 4.5], ['按鈕文字／深主色', t.onPrimaryDark, t.primaryDark, 4.5]];
    return rows.map(([label, a, b, min]) => ({ label, ratio: contrast(a, b), min, ok: contrast(a, b) >= min }));
  }
  const kebab = (k) => '--' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
  /** 深色夜行版型：把任何色彩主題轉成同色系的深色紙張（不是黑色科技感；保留主題的色相） */
  function nightOf(b) {
    if (lum(b.background) < 0.2) return b;
    const ink = '#14171B';
    const t = Object.assign({}, b);
    t.background = mix(b.primaryDark, ink, 0.16); t.surface = mix(b.primaryDark, '#1B1F24', 0.2); t.surfaceSecondary = mix(b.primary, '#22282E', 0.2); t.surfaceTertiary = mix(b.primary, '#2C343B', 0.24);
    t.primary = mix(b.primaryLight, b.primary, 0.55); t.primaryDark = mix(b.primaryLight, '#FFFFFF', 0.7); t.primaryLight = mix(b.primary, '#1B1F24', 0.4);
    t.accent = mix(b.accent, '#FFFFFF', 0.82); t.accentSecondary = mix(b.accentSecondary, '#FFFFFF', 0.8);
    t.text = '#F1F0EC'; t.textSecondary = mix(b.primaryLight, '#B9BEC0', 0.25); t.textMuted = mix(b.primaryLight, '#7E878B', 0.2);
    t.border = mix(b.primary, '#353E43', 0.18); t.borderStrong = mix(b.primary, '#465158', 0.22);
    t.favorite = mix(b.favorite, '#FFFFFF', 0.85); t.info = mix(b.info, '#FFFFFF', 0.85);
    t.overlay = 'rgba(0, 0, 0, 0.32)'; t.shadow = 'rgba(0, 0, 0, 0.30)';
    return t;
  }
  function tokensFor(sel) {
    sel = sel || {};
    let base = sel.id === 'custom' && sel.custom ? fromCustom(sel.custom) : Object.assign({}, (BY_ID[sel.id] || BY_ID[DEFAULT]).tokens);
    if (sel.style && sel.style.layout === 'night') base = nightOf(base);
    return derive(base);
  }
  function apply(sel, el) {
    const t = tokensFor(sel);
    const st = (el || document.documentElement).style;
    for (const [k, v] of Object.entries(t)) { st.setProperty(kebab(k), v); st.setProperty('--color-' + kebab(k).slice(2), v); }
    (el || document.documentElement).dataset.theme = (sel && sel.style && sel.style.layout === 'night' && !isDark(BY_ID[sel.id] ? derive(BY_ID[sel.id].tokens) : t)) ? 'night' : sel && sel.id ? sel.id : DEFAULT;
    (el || document.documentElement).dataset.dark = isDark(t) ? '1' : '0';
    if (!el) { const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t.background); try { localStorage.setItem('tm.theme', JSON.stringify(sel || { id: DEFAULT })); } catch (e) { /* ignore */ } }
    return t;
  }
  function saved() { try { return JSON.parse(localStorage.getItem('tm.theme') || 'null'); } catch (e) { return null; } }
  root.TMThemes = { THEMES, BY_ID, DEFAULT, BASE_KEYS, SEMANTIC, apply, tokensFor, derive, fromCustom, contrast, contrastReport, mix, hex, ensure, saved, kebab };
  // 開啟網站時先套用上次的主題，避免閃爍
  if (typeof document !== 'undefined') apply(saved() || { id: DEFAULT });
})(typeof globalThis !== 'undefined' ? globalThis : window);
