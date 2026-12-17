/* 我的旅行地圖 — 舊色彩設定的讀取（UI.themeSel）＋ 地球效能設定
 * 2026-11-13 清理：舊的「版型 × 色彩」設定頁（已被 rt-settings.js 的 8 主題設定頁取代，且同名 view 被覆蓋、不會顯示）
 * 與它專用的預覽、動作已刪除。這裡只保留仍被引用的：UI.themeSel（app.js、regional-ui.js）、A.perfSet／UI.initPerf（rt-settings.js、app.js）。
 */
(function (root) {
  const TT = root.TMThemes, UI = root.UI, S = UI.S, A = UI.actions;
  const current = () => Object.assign({ id: TT.DEFAULT }, (S.repo && S.repo.db.config && S.repo.db.config.theme) || TT.saved() || {});
  UI.themeSel = current;
  /* ── 地球效能（每台裝置各自設定） ── */
  const perfNow = () => { try { return localStorage.getItem('tm.perf') || 'auto'; } catch (e) { return 'auto'; } };
  A.perfSet = (k) => { try { localStorage.setItem('tm.perf', k); } catch (e) { /* ignore */ } if (S.map && S.map.setPerformance) S.map.setPerformance(k); UI.render(); };
  UI.initPerf = () => { if (S.map && S.map.setPerformance) S.map.setPerformance(perfNow()); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
