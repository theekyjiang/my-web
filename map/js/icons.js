/* 我的旅行地圖 — 線條 Icon System
 * 全部 24×24、線寬 1.7、圓角端點，顏色使用 currentColor（跟著 Theme Token 變色）。
 * Emoji 只出現在使用者自己的內容資料，不作為介面 icon。
 */
(function (root) {
  const P = {
    map: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z"/><path d="M9 4v14M15 6v14"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 3.7 5.3 3.7 8.5s-1.1 5.9-3.7 8.5c-2.6-2.6-3.7-5.3-3.7-8.5s1.1-5.9 3.7-8.5Z"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
    route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8"/>',
    trip: '<rect x="4" y="7.5" width="16" height="12" rx="2.2"/><path d="M9 7.5V5.8A1.8 1.8 0 0 1 10.8 4h2.4A1.8 1.8 0 0 1 15 5.8v1.7M8 7.5v12M16 7.5v12"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.5 15.5 4.5 4.5"/>',
    heart: '<path d="M12 19.5S4 14.8 4 9.3A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 8 1.7c0 5.5-8 10.2-8 10.2Z"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    food: '<path d="M7 3.5v7a2.2 2.2 0 0 0 2.2 2.2V20.5M11.4 3.5v7a2.2 2.2 0 0 1-2.2 2.2M9.2 3.5v5"/><path d="M17 20.5V3.5c-1.8.9-3 3.2-3 6.2V14h3"/>',
    sight: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><path d="m12 7 .9 1.9 2.1.3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2L9 9.2l2.1-.3L12 7Z"/>',
    shop: '<path d="M5 8h14l-1.1 11.2a1.5 1.5 0 0 1-1.5 1.3H7.6a1.5 1.5 0 0 1-1.5-1.3L5 8Z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/>',
    stay: '<path d="M4 11 12 4.5 20 11"/><path d="M6 9.5v10h12v-10"/><path d="M10 19.5v-5h4v5"/>',
    exp: '<path d="M12 3.5 14.3 9l5.7.4-4.4 3.7 1.4 5.6L12 15.7l-5 3 1.4-5.6L4 9.4 9.7 9 12 3.5Z"/>',
    move: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 10.5h12M9 13.6h.01M15 13.6h.01M8.5 20.5l1.6-4M15.5 20.5l-1.6-4"/>',
    other: '<circle cx="6.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="17.5" cy="12" r="1.2"/>',
    item: '<path d="M3.8 12.6V5.3a1.5 1.5 0 0 1 1.5-1.5h7.3l7.6 7.6a1.5 1.5 0 0 1 0 2.1l-7.2 7.2a1.5 1.5 0 0 1-2.1 0l-7.1-8.1Z"/><circle cx="8.3" cy="8.3" r="1.4"/>',
    camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3l1.5-2.2h5.4L16.2 7h2.3A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="12.8" r="3.3"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    foot: '<path d="M8.5 13c-2 0-3.2-1.8-3.2-4.3S6.4 4 8.3 4s2.6 2.3 2.4 4.5c-.2 2-.6 4.5-2.2 4.5ZM7.6 16.2c.2 2.3 1 3.8 2.2 3.8 1.2 0 1.5-1.4 1.2-3.4M15.5 10c2 0 3.2 1.8 3.2 4.3s-1.1 4.7-3 4.7-2.6-2.3-2.4-4.5c.2-2 .6-4.5 2.2-4.5Z"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    back: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
    chev: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    star: '<path d="M12 4.2 14.3 9l5.2.6-3.9 3.6 1 5.2L12 15.8l-4.6 2.6 1-5.2-3.9-3.6L9.7 9 12 4.2Z"/>',
    flag: '<path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
    zin: '<path d="M12 6v12M6 12h12"/>',
    zout: '<path d="M6 12h12"/>',
    recenter: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.8"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
    settings: '<circle cx="12" cy="12" r="2.8"/><path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/>',
    palette: '<path d="M12 3.8a8.2 8.2 0 0 0 0 16.4c1.3 0 1.8-1 1.4-2-.5-1.2.2-2.4 1.6-2.4h2a3.3 3.3 0 0 0 3.3-3.3c0-4.8-3.7-8.7-8.3-8.7Z"/><circle cx="8" cy="11" r="1"/><circle cx="10.5" cy="7.6" r="1"/><circle cx="14.6" cy="7.8" r="1"/>',
    data: '<ellipse cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6"/>',
    archive: '<rect x="3.8" y="4.5" width="16.4" height="4" rx="1"/><path d="M5.5 8.5V18a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5M10 12.5h4"/>',
    trash: '<path d="M4.5 7h15M10 7V4.8h4V7M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7"/>',
    people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.7-3.1 2.8-4.8 5.5-4.8s4.8 1.7 5.5 4.8"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.2 14.9c1.8.5 3 2 3.3 4.6"/>',
    family: '<circle cx="8" cy="6.5" r="2.5"/><circle cx="16.5" cy="10" r="2"/><path d="M4 20v-5a4 4 0 0 1 8 0v5M13.5 20v-3a3 3 0 0 1 6 0v3"/>',
    note: '<path d="M6 3.8h8.5L19 8.3V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5.3A1.5 1.5 0 0 1 6.5 3.8Z"/><path d="M14 4v4.5h4.5M8.5 13h7M8.5 16.5h5"/>',
    clock: '<circle cx="12" cy="12" r="8.3"/><path d="M12 7.5V12l3 2"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    edit: '<path d="M4.5 19.5h4L19 9a2.1 2.1 0 0 0-3-3L5.5 16.5l-1 3Z"/><path d="m14.5 7.5 3 3"/>',
    download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
    bookmark: '<path d="M7 4h10v16.5l-5-3.6-5 3.6V4Z"/>',
    spark: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.7 6.7l2.2 2.2M15.1 15.1l2.2 2.2M6.7 17.3l2.2-2.2M15.1 8.9l2.2-2.2"/>',
    repeat: '<path d="M4.5 11V9.5a3 3 0 0 1 3-3h11l-3-3M19.5 13v1.5a3 3 0 0 1-3 3h-11l3 3"/>',
    drag: '<circle cx="9" cy="6.5" r="1"/><circle cx="15" cy="6.5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="17.5" r="1"/><circle cx="15" cy="17.5" r="1"/>',
    up: '<path d="m6 14.5 6-6 6 6"/>',
    down: '<path d="m6 9.5 6 6 6-6"/>',
    island: '<path d="M3.5 18.5c2 1.2 4 1.2 6 0s4-1.2 6 0 3.2 1 5 .2"/><path d="M12 16.5V9.5M12 9.5c-1.6-2.7-4.4-3.2-6.5-2 2.6.2 4.3.9 6.5 2Zm0 0c1.4-2.8 4-3.6 6.3-2.6-2.5.3-4.2 1.1-6.3 2.6Z"/>',
    stamp: '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="2.2 2"/><circle cx="12" cy="11" r="3.4"/><path d="M8 17h8"/>',
    wish: '<path d="M7 4h10v16.5l-5-3.6-5 3.6V4Z"/><path d="M12 8v5M9.5 10.5h5"/>',
    info: '<circle cx="12" cy="12" r="8.3"/><path d="M12 11v5M12 8h.01"/>',
    warn: '<path d="M12 4 20.5 19h-17L12 4Z"/><path d="M12 10v4M12 16.8h.01"/>',
    cloud: '<path d="M7.5 18.5h9.5a3.8 3.8 0 0 0 .5-7.6 5.5 5.5 0 0 0-10.6 1.4A3.1 3.1 0 0 0 7.5 18.5Z"/>',
    money: '<rect x="3.5" y="6.5" width="17" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v.01M17.5 14.5v.01"/>',
    layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>',
    bolt: '<path d="M13 3.5 5.5 13.5H12l-1 7 7.5-10H12l1-7Z"/>',
  };
  const ALIAS = { eat: 'food', drink: 'food', dessert: 'food', super: 'shop', drug: 'shop', kids: 'family', fun: 'exp', products: 'item', favs: 'heart', me: 'user', trips: 'route', home: 'globe' };
  function icon(name, cls) {
    const d = P[name] || P[ALIAS[name]] || P.other;
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  }
  root.TMIcons = { icon, names: Object.keys(P) };
})(typeof globalThis !== 'undefined' ? globalThis : window);
