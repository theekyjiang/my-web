/* 我的旅行地圖 — 預設設定資料（資料層）
 * 這裡只有「設定」：國家、行政層級、分類、子分類、感想標籤、評價、再訪。
 * 沒有任何店家資料。使用者可以在「設定」新增／改名／隱藏，覆寫存在自己的資料庫。
 */
(function (root) {
  const LEVELS = ['country', 'region', 'city', 'admin', 'tourism'];

  // 我的國家（預設四國）。國旗、ISO、座標、層級名稱都來自內建 Country Metadata（countries.js），不在這裡設定。
  const myCountries = ['TW', 'JP', 'CN', 'KR'];

  // 地理節點：level + parent。不同國家可以跳過層級（例如台灣沒有 region、首爾的區直接掛在特別市下）。
  // 座標只用於地圖聚焦與分群，是區域中心的概略位置。
  const N = (id, level, name, parent, lat, lng) => ({ id, level, name, parent, lat, lng });
  const geo = [
    // 台灣
    N('tw-taipei', 'city', '台北市', 'TW', 25.0375, 121.5637),
    N('tw-taipei-zhongshan', 'admin', '中山區', 'tw-taipei', 25.0645, 121.5330),
    N('tw-taipei-zhongshan-sq', 'tourism', '中山商圈', 'tw-taipei-zhongshan', 25.0526, 121.5203),
    N('tw-taipei-daan', 'admin', '大安區', 'tw-taipei', 25.0264, 121.5435),
    N('tw-taipei-xinyi', 'admin', '信義區', 'tw-taipei', 25.0330, 121.5654),
    N('tw-newtaipei', 'city', '新北市', 'TW', 25.0120, 121.4650),
    N('tw-taichung', 'city', '台中市', 'TW', 24.1477, 120.6736),
    N('tw-taichung-west', 'admin', '西區', 'tw-taichung', 24.1414, 120.6652),
    N('tw-taichung-west-cmp', 'tourism', '勤美', 'tw-taichung-west', 24.1508, 120.6634),
    N('tw-tainan', 'city', '台南市', 'TW', 22.9997, 120.2270),
    N('tw-kaohsiung', 'city', '高雄市', 'TW', 22.6273, 120.3014),
    // 日本
    N('jp-tokyo', 'region', '東京都', 'JP', 35.6812, 139.7671),
    N('jp-tokyo-toshima', 'admin', '豐島區', 'jp-tokyo', 35.7263, 139.7166),
    N('jp-tokyo-ikebukuro', 'tourism', '池袋', 'jp-tokyo-toshima', 35.7295, 139.7109),
    N('jp-tokyo-chuo', 'admin', '中央區', 'jp-tokyo', 35.6707, 139.7720),
    N('jp-tokyo-ginza', 'tourism', '銀座', 'jp-tokyo-chuo', 35.6717, 139.7650),
    N('jp-tokyo-shinjuku', 'admin', '新宿區', 'jp-tokyo', 35.6938, 139.7034),
    N('jp-tokyo-shinjuku-t', 'tourism', '新宿', 'jp-tokyo-shinjuku', 35.6896, 139.7006),
    N('jp-tokyo-shibuya', 'admin', '澀谷區', 'jp-tokyo', 35.6640, 139.6982),
    N('jp-tokyo-shibuya-t', 'tourism', '澀谷', 'jp-tokyo-shibuya', 35.6580, 139.7016),
    N('jp-tokyo-taito', 'admin', '台東區', 'jp-tokyo', 35.7126, 139.7800),
    N('jp-tokyo-ueno', 'tourism', '上野', 'jp-tokyo-taito', 35.7138, 139.7770),
    N('jp-tokyo-asakusa', 'tourism', '淺草', 'jp-tokyo-taito', 35.7148, 139.7967),
    N('jp-osaka', 'region', '大阪府', 'JP', 34.6863, 135.5200),
    N('jp-osaka-city', 'city', '大阪市', 'jp-osaka', 34.6937, 135.5023),
    N('jp-kyoto', 'region', '京都府', 'JP', 35.0211, 135.7556),
    N('jp-kyoto-city', 'city', '京都市', 'jp-kyoto', 35.0116, 135.7681),
    N('jp-hokkaido', 'region', '北海道', 'JP', 43.0642, 141.3469),
    N('jp-sapporo', 'city', '札幌市', 'jp-hokkaido', 43.0618, 141.3545),
    N('jp-okinawa', 'region', '沖繩縣', 'JP', 26.2124, 127.6809),
    N('jp-naha', 'city', '那霸市', 'jp-okinawa', 26.2124, 127.6792),
    N('jp-naha-makishi', 'admin', '牧志', 'jp-naha', 26.2155, 127.6895),
    N('jp-naha-kokusai', 'tourism', '國際通', 'jp-naha-makishi', 26.2149, 127.6853),
    // 中國
    N('cn-shanghai', 'region', '上海市', 'CN', 31.2304, 121.4737),
    N('cn-shanghai-huangpu', 'admin', '黃浦區', 'cn-shanghai', 31.2317, 121.4846),
    N('cn-shanghai-njd', 'tourism', '南京東路', 'cn-shanghai-huangpu', 31.2376, 121.4800),
    N('cn-beijing', 'region', '北京市', 'CN', 39.9042, 116.4074),
    N('cn-beijing-chaoyang', 'admin', '朝陽區', 'cn-beijing', 39.9219, 116.4436),
    N('cn-beijing-sanlitun', 'tourism', '三里屯', 'cn-beijing-chaoyang', 39.9365, 116.4551),
    // 韓國（必須保留行政區）
    N('kr-seoul', 'region', '首爾特別市', 'KR', 37.5665, 126.9780),
    N('kr-seoul-gangnam', 'admin', '江南區', 'kr-seoul', 37.5172, 127.0473),
    N('kr-seoul-jung', 'admin', '中區', 'kr-seoul', 37.5641, 126.9979),
    N('kr-seoul-myeongdong', 'tourism', '明洞', 'kr-seoul-jung', 37.5636, 126.9869),
    N('kr-seoul-mapo', 'admin', '麻浦區', 'kr-seoul', 37.5663, 126.9019),
    N('kr-seoul-hongdae', 'tourism', '弘大', 'kr-seoul-mapo', 37.5563, 126.9220),
    N('kr-busan', 'region', '釜山廣域市', 'KR', 35.1796, 129.0756),
    N('kr-busan-haeundae', 'admin', '海雲台區', 'kr-busan', 35.1631, 129.1636),
  ];

  /* ── 系統內建熱門目的地（系統資料，與使用者資料分開；資料結構可持續增加） ──
   * 目的地就是地理節點（同一筆資料給新增、搜尋、地球、旅行、收藏共用）。
   * type：city 城市／island 島嶼／region 區域／town 小鎮／scenic 景區；area：顯示用的大區（例如關西），不是行政層級。 */
  const DP = (id, level, name, parent, lat, lng, type, area, extra) => Object.assign({ id, level, name, parent, lat, lng, type: type || 'city', area: area || null, popular: true, system: true }, extra || {});
  const DN = (id, level, name, parent, lat, lng) => ({ id, level, name, parent, lat, lng, system: true });
  const destinationNodes = [
    // 日本：上層（都道府縣）
    DN('jp-kanagawa', 'region', '神奈川縣', 'JP', 35.4478, 139.6425), DN('jp-nara', 'region', '奈良縣', 'JP', 34.6851, 135.8048),
    DN('jp-hyogo', 'region', '兵庫縣', 'JP', 34.6913, 135.1830), DN('jp-aichi', 'region', '愛知縣', 'JP', 35.1802, 136.9066),
    DN('jp-hiroshima', 'region', '廣島縣', 'JP', 34.3966, 132.4596), DN('jp-fukuoka', 'region', '福岡縣', 'JP', 33.6064, 130.4183),
    DN('jp-kumamoto', 'region', '熊本縣', 'JP', 32.7898, 130.7417), DN('jp-nagasaki', 'region', '長崎縣', 'JP', 32.7448, 129.8737),
    DN('jp-kagoshima', 'region', '鹿兒島縣', 'JP', 31.5602, 130.5581),
    // 日本：目的地
    DP('jp-yokohama', 'city', '橫濱', 'jp-kanagawa', 35.4437, 139.6380, 'city', '關東'), DP('jp-kamakura', 'city', '鎌倉', 'jp-kanagawa', 35.3192, 139.5467, 'town', '關東'),
    DP('jp-hakone', 'city', '箱根', 'jp-kanagawa', 35.2324, 139.1069, 'town', '關東'),
    DP('jp-nara-city', 'city', '奈良', 'jp-nara', 34.6851, 135.8048, 'city', '關西'), DP('jp-kobe', 'city', '神戶', 'jp-hyogo', 34.6901, 135.1955, 'city', '關西'),
    DP('jp-wakayama', 'region', '和歌山', 'JP', 34.2260, 135.1675, 'region', '關西'), DP('jp-shiga', 'region', '滋賀', 'JP', 35.0045, 135.8686, 'region', '關西'),
    DP('jp-nagoya', 'city', '名古屋', 'jp-aichi', 35.1815, 136.9066, 'city', '中部'), DP('jp-hiroshima-city', 'city', '廣島', 'jp-hiroshima', 34.3853, 132.4553, 'city', '中國・四國'),
    DP('jp-fukuoka-city', 'city', '福岡', 'jp-fukuoka', 33.5904, 130.4017, 'city', '九州'), DP('jp-kumamoto-city', 'city', '熊本', 'jp-kumamoto', 32.8032, 130.7079, 'city', '九州'),
    DP('jp-nagasaki-city', 'city', '長崎', 'jp-nagasaki', 32.7503, 129.8779, 'city', '九州'), DP('jp-kagoshima-city', 'city', '鹿兒島', 'jp-kagoshima', 31.5966, 130.5571, 'city', '九州'),
    DP('jp-chatan', 'city', '北谷', 'jp-okinawa', 26.3197, 127.7636, 'town', '沖繩'), DP('jp-nago', 'city', '名護', 'jp-okinawa', 26.5916, 127.9774, 'city', '沖繩'),
    DP('jp-onna', 'city', '恩納', 'jp-okinawa', 26.4974, 127.8536, 'town', '沖繩'), DP('jp-ishigaki', 'city', '石垣島', 'jp-okinawa', 24.4064, 124.1755, 'island', '沖繩'),
    DP('jp-miyako', 'city', '宮古島', 'jp-okinawa', 24.8055, 125.2811, 'island', '沖繩'), DP('jp-taketomi', 'city', '竹富島', 'jp-okinawa', 24.3288, 124.0883, 'island', '沖繩'),
    DP('jp-otaru', 'city', '小樽', 'jp-hokkaido', 43.1907, 140.9947, 'city', '北海道'), DP('jp-hakodate', 'city', '函館', 'jp-hokkaido', 41.7687, 140.7288, 'city', '北海道'),
    DP('jp-asahikawa', 'city', '旭川', 'jp-hokkaido', 43.7706, 142.3650, 'city', '北海道'), DP('jp-furano', 'city', '富良野', 'jp-hokkaido', 43.3420, 142.3832, 'town', '北海道'),
    // 韓國
    DP('kr-jeju', 'region', '濟州', 'KR', 33.4996, 126.5312, 'island'), DP('kr-incheon', 'region', '仁川', 'KR', 37.4563, 126.7052), DP('kr-daegu', 'region', '大邱', 'KR', 35.8714, 128.6014),
    // 台灣
    DP('tw-hualien', 'city', '花蓮', 'TW', 23.9871, 121.6015), DP('tw-yilan', 'city', '宜蘭', 'TW', 24.7021, 121.7378),
    // 東南亞
    DP('th-bangkok', 'city', '曼谷', 'TH', 13.7563, 100.5018), DP('th-chiangmai', 'city', '清邁', 'TH', 18.7883, 98.9853), DP('th-phuket', 'city', '普吉島', 'TH', 7.8804, 98.3923, 'island'),
    DP('my-kl', 'city', '吉隆坡', 'MY', 3.1390, 101.6869), DP('vn-hanoi', 'city', '河內', 'VN', 21.0278, 105.8342), DP('vn-hcmc', 'city', '胡志明市', 'VN', 10.8231, 106.6297),
    DP('vn-danang', 'city', '峴港', 'VN', 16.0544, 108.2022), DP('id-bali', 'region', '峇里島', 'ID', -8.4095, 115.1889, 'island'),
    // 歐洲
    DP('fr-paris', 'city', '巴黎', 'FR', 48.8566, 2.3522), DP('gb-london', 'city', '倫敦', 'GB', 51.5074, -0.1278), DP('it-rome', 'city', '羅馬', 'IT', 41.9028, 12.4964),
    DP('it-milan', 'city', '米蘭', 'IT', 45.4642, 9.1900), DP('it-venice', 'city', '威尼斯', 'IT', 45.4408, 12.3155), DP('it-florence', 'city', '佛羅倫斯', 'IT', 43.7696, 11.2558),
    DP('nl-amsterdam', 'city', '阿姆斯特丹', 'NL', 52.3676, 4.9041), DP('es-barcelona', 'city', '巴塞隆納', 'ES', 41.3874, 2.1686), DP('at-vienna', 'city', '維也納', 'AT', 48.2082, 16.3738),
    // 北美
    DP('us-nyc', 'city', '紐約', 'US', 40.7128, -74.0060), DP('us-la', 'city', '洛杉磯', 'US', 34.0522, -118.2437), DP('us-sf', 'city', '舊金山', 'US', 37.7749, -122.4194),
    DP('us-lv', 'city', '拉斯維加斯', 'US', 36.1699, -115.1398), DP('ca-toronto', 'city', '多倫多', 'CA', 43.6532, -79.3832), DP('ca-vancouver', 'city', '溫哥華', 'CA', 49.2827, -123.1207),
  ];
  // 既有節點也標成熱門目的地（不改 id，舊資料照常對應）
  const destinationMarks = {
    'jp-tokyo': { label: '東京', area: '關東', type: 'city' }, 'jp-kyoto-city': { label: '京都', area: '關西', type: 'city' }, 'jp-osaka-city': { label: '大阪', area: '關西', type: 'city' },
    'jp-naha': { label: '那霸', area: '沖繩', type: 'city' }, 'jp-okinawa': { label: '沖繩全區', area: '沖繩', type: 'region' }, 'jp-sapporo': { label: '札幌', area: '北海道', type: 'city' },
    'kr-seoul': { label: '首爾', type: 'city' }, 'kr-busan': { label: '釜山', type: 'city' }, 'tw-taipei': { label: '台北', type: 'city' }, 'tw-taichung': { label: '台中', type: 'city' },
    'tw-tainan': { label: '台南', type: 'city' }, 'tw-kaohsiung': { label: '高雄', type: 'city' }, 'cn-shanghai': { label: '上海', type: 'city' }, 'cn-beijing': { label: '北京', type: 'city' },
  };
  /** 選擇目的地的版面：洲 → 國家 → 大區 → 目的地（id 是地理節點；國家本身也可以是目的地，例如新加坡） */
  const destinationCatalog = [
    { label: '東北亞', countries: [
      { cc: 'JP', areas: [
        { label: '關東', ids: ['jp-tokyo', 'jp-yokohama', 'jp-kamakura', 'jp-hakone'] },
        { label: '關西', ids: ['jp-kyoto-city', 'jp-osaka-city', 'jp-nara-city', 'jp-kobe', 'jp-wakayama', 'jp-shiga'] },
        { label: '中部・中國', ids: ['jp-nagoya', 'jp-hiroshima-city'] },
        { label: '九州', ids: ['jp-fukuoka-city', 'jp-kumamoto-city', 'jp-nagasaki-city', 'jp-kagoshima-city'] },
        { label: '沖繩', ids: ['jp-naha', 'jp-chatan', 'jp-nago', 'jp-onna', 'jp-ishigaki', 'jp-miyako', 'jp-taketomi'], whole: 'jp-okinawa' },
        { label: '北海道', ids: ['jp-sapporo', 'jp-otaru', 'jp-hakodate', 'jp-asahikawa', 'jp-furano'], whole: 'jp-hokkaido' } ] },
      { cc: 'KR', areas: [{ label: null, ids: ['kr-seoul', 'kr-busan', 'kr-jeju', 'kr-incheon', 'kr-daegu'] }] },
      { cc: 'TW', areas: [{ label: null, ids: ['tw-taipei', 'tw-taichung', 'tw-tainan', 'tw-kaohsiung', 'tw-hualien', 'tw-yilan'] }] },
      { cc: 'HK', areas: [{ label: null, ids: ['HK'] }] }, { cc: 'MO', areas: [{ label: null, ids: ['MO'] }] },
      { cc: 'CN', areas: [{ label: null, ids: ['cn-shanghai', 'cn-beijing'] }] } ] },
    { label: '東南亞', countries: [
      { cc: 'TH', areas: [{ label: null, ids: ['th-bangkok', 'th-chiangmai', 'th-phuket'] }] }, { cc: 'SG', areas: [{ label: null, ids: ['SG'] }] },
      { cc: 'MY', areas: [{ label: null, ids: ['my-kl'] }] }, { cc: 'VN', areas: [{ label: null, ids: ['vn-hanoi', 'vn-hcmc', 'vn-danang'] }] },
      { cc: 'ID', areas: [{ label: null, ids: ['id-bali'] }] } ] },
    { label: '歐洲', countries: [
      { cc: 'FR', areas: [{ label: null, ids: ['fr-paris'] }] }, { cc: 'GB', areas: [{ label: null, ids: ['gb-london'] }] },
      { cc: 'IT', areas: [{ label: null, ids: ['it-rome', 'it-milan', 'it-venice', 'it-florence'] }] }, { cc: 'NL', areas: [{ label: null, ids: ['nl-amsterdam'] }] },
      { cc: 'ES', areas: [{ label: null, ids: ['es-barcelona'] }] }, { cc: 'AT', areas: [{ label: null, ids: ['at-vienna'] }] } ] },
    { label: '北美', countries: [
      { cc: 'US', areas: [{ label: null, ids: ['us-nyc', 'us-la', 'us-sf', 'us-lv'] }] }, { cc: 'CA', areas: [{ label: null, ids: ['ca-toronto', 'ca-vancouver'] }] } ] },
  ];
  const DEST_TYPES = [{ id: 'city', label: '城市' }, { id: 'island', label: '島嶼' }, { id: 'region', label: '區域' }, { id: 'town', label: '小鎮' }, { id: 'scenic', label: '景區' }, { id: 'custom', label: '自訂地點' }];
  for (const n of destinationNodes) geo.push(n);
  for (const g of geo) if (destinationMarks[g.id]) Object.assign(g, destinationMarks[g.id], { popular: true });

  // 6 個跨國通用的旅行分類（代表「我要找哪一種旅行資料」，不是某個國家的店型）＋其他
  // 藥妝、超市、伴手禮是「購物」的次分類；「親子」是標籤（情境），不是分類。
  const categories = [
    { id: 'food', label: '吃喝', icon: '🍽️', aliases: ['吃', '喝', '餐廳', '美食', '餐飲'], subs: ['餐廳', '小吃', '咖啡', '甜點', '飲料', '酒吧', '居酒屋', '拉麵', '燒肉', '早餐', '其他'] },
    { id: 'sight', label: '景點', icon: '🗺️', aliases: ['觀光'], subs: ['景點', '展望台', '公園', '博物館', '神社／寺廟', '街區', '自然景觀', '文化景點', '海灘', '其他'] },
    { id: 'shop', label: '購物', icon: '🛍️', aliases: ['買', '商店', '店家'], subs: ['百貨', '商場', '超市', '藥妝', '便利商店', '專門店', 'Outlet', '市場', '伴手禮', '免稅店', '服飾', '生活雜貨', '家電', '其他'] },
    { id: 'stay', label: '住宿', icon: '🏨', aliases: ['飯店', '住'], subs: ['飯店', '民宿', '旅館', '度假村', '溫泉旅館', '其他'] },
    { id: 'exp', label: '體驗', icon: '🚶', aliases: ['活動', '娛樂', '玩'], subs: ['活動', '親子體驗', '遊樂園', '展覽', 'DIY', '溫泉', '戶外活動', '動物園／水族館', '其他'] },
    { id: 'move', label: '交通', icon: '🚆', aliases: [], subs: ['機場', '車站', '租車', '巴士', '地鐵', '渡輪', '交通票券', '其他'] },
    { id: 'other', label: '服務／實用', icon: '📌', aliases: ['其他', '服務', '實用'], subs: ['換匯', '寄物', '洗衣', '廁所', '網路／SIM', '其他'] },
  ];
  // 舊版分類 → 新分類（自動轉換，舊資料不會遺失）
  const legacyCategories = {
    eat: { to: 'food' }, drink: { to: 'food', sub: '咖啡' }, dessert: { to: 'food', sub: '甜點' },
    drug: { to: 'shop', sub: '藥妝' }, super: { to: 'shop', sub: '超市' }, kids: { to: 'exp', sub: '親子體驗', tag: 'family' }, fun: { to: 'exp' },
  };

  // 標籤：系統標籤（可停用／改名，不能刪除）＋使用者自訂標籤。分類 ≠ 標籤。
  // 每個群組的文字是「emoji 名稱」，同名標籤只會建立一次（可屬於多個群組）。
  const tagGroups = [
    { id: 'price', label: '價格／CP值', items: '💰 價格便宜|💵 價格合理|💎 CP值高|🏷️ 折扣多|🛍️ 特價多|💸 偏貴|💰 價格不錯|🧾 適合一次買很多|🎁 贈品多' },
    { id: 'items', label: '商品／品項', items: '📦 品項多|🛒 品項齊全|🔎 好找|🆕 新品多|🇯🇵 日本限定|🌏 地區限定|🏷️ 限定商品多|🎁 禮品多|🧸 親子商品多|👶 嬰幼兒用品多|👩 媽媽用品多|👨 爸爸用品多|👵 長輩用品多|🧴 保養品多|💄 彩妝多|💊 藥品多|🍪 零食多|🥤 飲料多|🧺 日用品多' },
    { id: 'shopping', label: '購物體驗', items: '🛍️ 好逛|🧭 動線好|🔎 好找東西|🏬 店很大|🏪 店很小|🛒 適合一次買齊|🧺 適合補貨|🎁 適合買伴手禮|👨‍👩‍👧‍👦 適合全家一起逛|⏱️ 很快可以買完|🐢 適合慢慢逛|🧾 結帳方便|🚶 逛起來不累' },
    { id: 'food', label: '餐飲', items: '😋 好吃|😍 非常好吃|🙂 不錯|😐 普通|👎 不推薦|🍜 味道濃郁|🌿 味道清爽|🌶️ 辣|🍬 偏甜|🧂 偏鹹|🥛 奶味重|🍋 酸味明顯|⭐ 招牌明確|🍽️ 特色料理|📍 在地特色|🇯🇵 日本限定|🌴 沖繩限定|🏠 在地小店|👨‍🍳 老店|🆕 新店|📸 好拍|🍱 適合多人|👶 親子適合|👶 適合小孩|👵 適合長輩' },
    { id: 'drink', label: '飲料／咖啡', items: '☕ 咖啡好喝|🥤 飲料好喝|🍵 茶好喝|🍹 特調好喝|🍧 甜度剛好|🧊 冰飲好喝|☕ 適合休息|💻 適合久坐|📸 好拍|🪑 座位舒服|🤫 安靜|👶 親子友善' },
    { id: 'dessert', label: '甜點', items: '🍰 好吃|🍮 口感好|🍦 甜度剛好|🍫 巧克力好吃|🍓 水果好吃|🥐 麵包好吃|🎁 適合伴手禮|🇯🇵 日本限定|🌴 地區限定|📸 好拍|🛍️ 適合外帶' },
    { id: 'kids', label: '親子／嬰幼兒', items: '👶 嬰幼兒友善|👶 親子適合|🍼 嬰兒用品多|🧸 幼兒用品多|👕 童裝多|👟 童鞋多|🥣 嬰幼兒食品多|🧻 尿布好買|🍼 奶粉好買|🥛 寶寶飲品多|🍚 寶寶食品多|🧸 玩具多|🚼 有嬰兒車空間|🚻 有親子廁所|🍼 有哺乳／育嬰空間|🛗 有電梯|👨‍👩‍👦 適合帶幼兒|😴 適合小孩休息|🛒 適合推嬰兒車' },
    { id: 'elder', label: '長輩友善', items: '👵 適合長輩|🚶 不需要走很多|🪑 有座位|🛗 有電梯|🚻 廁所方便|🚗 停車方便|🚉 離車站近|🚌 大眾交通方便|🛍️ 不需要逛太久|🌳 環境舒服|🤫 安靜|🧭 動線簡單' },
    { id: 'transport', label: '交通／位置', items: '🚉 離車站近|🚇 交通方便|🚌 公車方便|🚗 停車方便|🅿️ 停車位多|🚶 步行方便|📍 地點好找|🏨 離飯店近|🛍️ 商圈中心|🏖️ 靠近景點|✈️ 靠近機場|⛴️ 靠近港口' },
    { id: 'env', label: '環境', items: '🪑 空間舒服|🌿 環境舒服|🤫 安靜|👥 人少|👥 人很多|🚶 空間寬敞|🏠 空間小|🌞 採光好|🌊 景色好|📸 好拍|🧼 乾淨|🚻 廁所乾淨|🌡️ 室內舒服' },
    { id: 'crowd', label: '人潮／排隊', items: '👥 人很多|🚶 人潮普通|🤫 人少|⏰ 排隊久|⏱️ 排隊普通|⚡ 不太需要等|📅 建議平日|🌙 晚上比較少人|🌅 早上比較少人|🕐 適合避開尖峰' },
    { id: 'service', label: '服務', items: '😊 服務好|🙋 店員親切|⚡ 出餐快|🧾 結帳快|🗣️ 溝通容易|🌏 英文友善|🇨🇳 中文友善|🇯🇵 日文需求較高|👍 整體體驗好|😐 普通|👎 服務普通|❌ 不推薦' },
    { id: 'stay', label: '住宿', items: '🛏️ 房間舒服|🛁 浴室舒服|🧹 乾淨|🌊 海景|🌆 景觀好|🛗 電梯方便|🅿️ 停車方便|🚉 交通方便|🛍️ 附近好逛|🍜 附近好吃|🛒 附近有超市|🏪 附近有便利商店|👶 親子友善|🍼 嬰幼兒友善|👵 長輩友善|🛏️ 床舒服|🔇 隔音好|🔊 隔音普通|🏨 房間偏小|💎 CP值高|🍳 早餐好' },
    { id: 'sight', label: '景點', items: '📸 很好拍|🌊 景色漂亮|🌿 自然景觀|🏛️ 人文景觀|🐠 海景|🌅 日落漂亮|🌄 適合白天|🌙 適合晚上|👶 適合小孩|👵 適合長輩|🚶 不太需要走|🥾 需要走很多|👥 人很多|🤫 人少|🎟️ 值得門票|🆓 免費|⭐ 值得特別去' },
    { id: 'fun', label: '娛樂', items: '🎮 好玩|🎢 刺激|👶 親子適合|👨‍👩‍👧‍👦 適合全家|🎯 適合大人|🧸 適合幼兒|📸 好拍|🌙 適合晚上|⏱️ 適合短時間|🕐 適合待久一點|💎 CP值高' },
    { id: 'feel', label: '個人感受', items: '❤️ 很喜歡|😍 超出預期|👍 比預期好|🙂 不錯|😐 普通|😕 比預期差|👎 不喜歡|🔁 值得再訪|🛍️ 下次還想買|🍜 下次還想吃|☕ 下次還想喝|📸 下次還想拍|👨‍👩‍👧‍👦 想帶家人再來|👶 想帶小孩再來|👵 想帶長輩再來|⭐ 值得推薦給別人' },
    { id: 'purpose', label: '旅行用途', items: '📌 網路看到|👩 朋友推薦|👨‍👩‍👧‍👦 家人推薦|⭐ 別人推薦|📱 社群看到|🗺️ 路過發現|🏨 飯店附近|🚉 車站附近|🛍️ 購物順便|🍜 吃飯順便|👶 親子行程|👵 長輩行程|🌧️ 雨天備案|☀️ 晴天適合|🌙 晚上備案' },
  ];
  // 常用標籤的固定 id（搜尋列快速篩選會用到）
  const TAG_IDS = { 'CP值高': 'cp', '親子適合': 'family', '嬰幼兒用品多': 'baby', '好吃': 'tasty', '品項多': 'variety', '值得再訪': 'worth', '好逛': 'browse', '價格便宜': 'cheap', '適合長輩': 'elder', '排隊久': 'queue', '人很多': 'crowd', '離車站近': 'station' };
  const tags = [];
  const byLabel = {};
  for (const g of tagGroups) for (const raw of g.items.split('|')) {
    const sp = raw.indexOf(' '); const icon = raw.slice(0, sp), label = raw.slice(sp + 1);
    if (byLabel[label]) { if (!byLabel[label].groups.includes(g.id)) byLabel[label].groups.push(g.id); continue; }
    const t = { id: TAG_IDS[label] || 't:' + label, label, icon, groups: [g.id], system: true };
    byLabel[label] = t; tags.push(t);
  }
  // 依分類：相關群組（決定「更多標籤」顯示哪些群組）＋建議標籤（系統預設，和使用者無關）
  const categoryTagProfile = {
    food: { groups: ['food', 'drink', 'dessert', 'price', 'kids', 'elder', 'crowd', 'service', 'env', 'transport', 'feel', 'purpose'], suggested: ['好吃', '排隊久', '在地特色', '親子適合', '適合長輩', 'CP值高', '人很多', '咖啡好喝'] },
    sight: { groups: ['sight', 'kids', 'elder', 'transport', 'crowd', 'env', 'feel', 'purpose'], suggested: ['很好拍', '景色漂亮', '親子適合', '適合長輩', '人很多', '值得特別去'] },
    shop: { groups: ['shopping', 'items', 'price', 'kids', 'elder', 'crowd', 'service', 'transport', 'feel'], suggested: ['好逛', '品項多', '嬰幼兒用品多', '價格便宜', '限定商品多', '適合買伴手禮', '藥品多', '親子適合'] },
    stay: { groups: ['stay', 'kids', 'elder', 'transport', 'env', 'feel', 'purpose'], suggested: ['房間舒服', '乾淨', '交通方便', '親子友善', '早餐好', 'CP值高'] },
    exp: { groups: ['fun', 'kids', 'sight', 'price', 'crowd', 'feel', 'purpose'], suggested: ['好玩', '親子適合', '適合全家', 'CP值高', '適合晚上'] },
    move: { groups: ['transport', 'env', 'crowd', 'service'], suggested: ['交通方便', '好找', '人很多', '乾淨'] },
    other: { groups: tagGroups.map((g) => g.id), suggested: ['很喜歡', '值得再訪', 'CP值高'] },
  };
  // 同行者（Person）：預設建立六位，可以新增第七位以後、編輯、停用。旅行用 participants: [personId…] 各自選。
  const companions = [
    { id: 'mom', label: '媽媽', nickname: '', relation: '家人', role: '' }, { id: 'dad', label: '爸爸', nickname: '', relation: '家人', role: '' },
    { id: 'grandma', label: '外婆', nickname: '', relation: '家人', role: '' }, { id: 'grandpa', label: '外公', nickname: '', relation: '家人', role: '' },
    { id: 'aunt', label: '妹妹／阿姨', nickname: '', relation: '家人', role: '' }, { id: 'mumu', label: '沐沐', nickname: '', relation: '小孩', role: '' },
  ];

  // 我的發現（商品記憶）
  const itemKinds = [
    { id: 'product', label: '商品', icon: '🛍️', priced: true, again: '想再買' },
    { id: 'food', label: '食物', icon: '🍜', priced: true, again: '想再吃' },
    { id: 'drink', label: '飲料', icon: '☕', priced: true, again: '想再喝' },
    { id: 'dessert', label: '甜點', icon: '🍰', priced: true, again: '想再吃' },
    { id: 'feature', label: '店家特色', icon: '✨', priced: false, again: '驚艷' },
    { id: 'experience', label: '體驗', icon: '🎡', priced: true, again: '想再體驗' },
    { id: 'reminder', label: '下次記得', icon: '📌', priced: false, again: '下次記得' },
    { id: 'missed', label: '上次沒做到', icon: '⏳', priced: false, again: '下次要做到' },
  ];
  // 折扣：mode = percent（百分比）／amount（減金額）／either（兩種都可）
  const discountTypes = [
    { id: 'none', label: '無折扣' },
    { id: 'p5', label: '5% OFF', mode: 'percent', value: 5 }, { id: 'p10', label: '10% OFF', mode: 'percent', value: 10 },
    { id: 'p15', label: '15% OFF', mode: 'percent', value: 15 }, { id: 'p20', label: '20% OFF', mode: 'percent', value: 20 },
    { id: 'p25', label: '25% OFF', mode: 'percent', value: 25 }, { id: 'p30', label: '30% OFF', mode: 'percent', value: 30 },
    { id: 'p40', label: '40% OFF', mode: 'percent', value: 40 }, { id: 'p50', label: '50% OFF', mode: 'percent', value: 50 },
    { id: 'pct', label: '其他折數', mode: 'percent', icon: '🏷️' },
    { id: 'amount', label: '減固定金額', mode: 'amount', icon: '➖' },
    { id: 'multi', label: '買 N 件折扣', mode: 'either', icon: '🛍️' }, { id: 'second', label: '第二件優惠', mode: 'either', icon: '🛍️' },
    { id: 'bulk', label: '買多件優惠', mode: 'either', icon: '🛍️' }, { id: 'threshold', label: '滿額折扣', mode: 'either', icon: '🧾' },
    { id: 'coupon', label: 'Coupon／優惠券', mode: 'either', icon: '🎟️' }, { id: 'member', label: '會員折扣', mode: 'either', icon: '🏷️' },
    { id: 'app', label: 'App 優惠', mode: 'either', icon: '📱' }, { id: 'card', label: '信用卡優惠', mode: 'either', icon: '💳' },
    { id: 'cashback', label: '現金回饋', mode: 'either', icon: '💰' }, { id: 'points', label: '點數折抵', mode: 'amount', icon: '⭐' },
    { id: 'limited', label: '期間限定優惠', mode: 'either', icon: '⏰' }, { id: 'event', label: '店家活動', mode: 'either', icon: '🎉' },
    { id: 'taxfree', label: '免稅', mode: 'either', icon: '🧾' },
    { id: 'custom', label: '自訂', mode: 'either', icon: '✏️' },
  ];
  const currencies = [
    { id: 'JPY', symbol: '¥', digits: 0 }, { id: 'TWD', symbol: 'NT$', digits: 0 }, { id: 'KRW', symbol: '₩', digits: 0 },
    { id: 'CNY', symbol: 'CN¥', digits: 2 }, { id: 'USD', symbol: 'US$', digits: 2 }, { id: 'EUR', symbol: '€', digits: 2 },
    { id: 'GBP', symbol: '£', digits: 2 }, { id: 'HKD', symbol: 'HK$', digits: 2 }, { id: 'THB', symbol: '฿', digits: 2 },
  ];
  const countryCurrency = { TW: 'TWD', JP: 'JPY', KR: 'KRW', CN: 'CNY', US: 'USD', GB: 'GBP', HK: 'HKD', TH: 'THB', FR: 'EUR', IT: 'EUR', DE: 'EUR', ES: 'EUR', CH: 'CHF' };
  const limitedTypes = ['無', '日本限定', '地區限定', '沖繩限定', '店家限定', '分店限定', '期間限定', '聯名限定', '自訂'];
  // 商品分類（「買什麼」；「去哪裡買」是地點的購物分類）
  /** 商品分類（大分類 → 子分類；之後可在設定擴充）。和店家分類完全分開。 */
  const productCategories = [
    { id: '飲品', subs: ['咖啡', '茶', '果汁', '牛奶', '其他飲品'] }, { id: '咖啡', subs: ['咖啡豆', '濾掛', '即溶', '咖啡飲料'] }, { id: '茶飲', subs: ['手搖飲', '茶葉', '茶包'] },
    { id: '甜點', subs: ['蛋糕', '和菓子', '冰品', '麵包', '其他甜點'] }, { id: '食品', subs: ['調味料', '泡麵', '熟食', '生鮮', '其他食品'] }, { id: '零食', subs: ['餅乾', '糖果', '巧克力', '洋芋片', '其他零食'] },
    { id: '伴手禮', subs: ['點心禮盒', '地方特產', '限定商品'] }, { id: '文具', subs: ['筆', '筆記本', '紙膠帶', '其他文具'] }, { id: '書籍', subs: [] }, { id: '生活雜貨', subs: ['清潔', '收納', '日用品'] },
    { id: '服飾', subs: ['上衣', '下著', '外套', '配件'] }, { id: '鞋包', subs: ['鞋', '包'] }, { id: '美妝', subs: ['底妝', '彩妝', '工具'] }, { id: '保養', subs: ['臉部', '身體', '防曬'] },
    { id: '藥品', subs: ['感冒', '腸胃', '止痛', '眼藥', '外用', '其他藥品'] }, { id: '嬰幼兒用品', subs: ['尿布', '奶粉', '副食品', '清潔'] }, { id: '玩具', subs: [] }, { id: '家電', subs: [] }, { id: '3C', subs: [] },
    { id: '居家用品', subs: [] }, { id: '餐具', subs: [] }, { id: '其他', subs: [] },
  ];
  /** 舊的商品分類 → 新分類（遷移用，原值保留在 legacyCategory） */
  const productCategoryMap = { 藥品: ['藥品', ''], 保養品: ['保養', ''], 彩妝: ['美妝', '彩妝'], 食品: ['食品', ''], 零食: ['零食', ''], 飲料: ['飲品', ''], 嬰兒用品: ['嬰幼兒用品', ''], 日用品: ['生活雜貨', '日用品'], 伴手禮: ['伴手禮', ''], 限定商品: ['伴手禮', '限定商品'], 服飾: ['服飾', ''], 玩具: ['玩具', ''], 其他: ['其他', ''] };
  /** 店家分類（這是什麼店）與營業型態（有沒有固定店面） */
  const storeCategories = ['餐廳', '咖啡廳', '甜點店', '飲料店', '文具店', '藥妝店', '服飾店', '百貨', '超市', '攤販', '複合式商店', '其他'];
  const businessForms = ['店家', '攤販', '餐車', '市集攤位', '個人工作室', '快閃店', '其他'];
  const itemCategories = ['藥品', '保養品', '彩妝', '食品', '零食', '飲料', '嬰兒用品', '日用品', '伴手禮', '限定商品', '服飾', '玩具', '其他'];
  const itemReasons = ['好吃', '好用', 'CP值高', '價格便宜', '限定', '品質好', '比台灣便宜', '比其他店便宜', '很難買到', '只有這裡看到', '很適合小孩', '很適合送人', '很適合自己用', '上次買了很喜歡', '下次一定會再買'];
  const itemStatuses = [
    { id: 'bought', label: '買了／吃了', icon: '✓' }, { id: 'notBought', label: '上次沒買', icon: '📌' }, { id: 'neverAgain', label: '不再購買', icon: '❌' },
  ];
  const notBoughtReasons = ['太貴', '缺貨', '想比較價格', '行李放不下', '忘記買', '當時不需要', '下次再買'];
  const neverAgainReasons = ['太甜', '不好吃', '不好用', 'CP值低', '台灣更便宜', '孩子不喜歡', '不值得佔行李空間'];
  const worthBack = [
    { id: 'great', label: '非常值得', icon: '⭐' }, { id: 'good', label: '值得', icon: '👍' }, { id: 'depends', label: '看情況', icon: '😐' },
    { id: 'meh', label: '不太值得', icon: '👎' }, { id: 'no', label: '不值得', icon: '❌' },
  ];
  const worthBackReasons = ['台灣難買', '台灣比較貴', '日本限定', '台灣沒有', '日本品質比較好', '行李太佔空間', '重量太重', '台灣容易買到', '差價不大'];
  const units = ['ml', 'L', 'g', 'kg', '片', '個', '入', '包', '支', '顆', '枚'];

  const ratings = [
    { id: 'S', label: '非常推薦', rank: 5 }, { id: 'A', label: '推薦', rank: 4 },
    { id: 'B', label: '不錯', rank: 3 }, { id: 'C', label: '普通', rank: 2 }, { id: 'D', label: '不推薦', rank: 1 },
  ];

  const revisits = [
    { id: 'love', label: '很想再去', icon: '❤️' }, { id: 'maybe', label: '有機會會去', icon: '🙂' },
    { id: 'nearby', label: '附近順便', icon: '📍' }, { id: 'no', label: '不會特別再去', icon: '➖' },
  ];

  const specialTypes = [
    { id: 'closed', label: '臨時休息' }, { id: 'holiday', label: '國定假日' }, { id: 'special', label: '特別營業' },
    { id: 'early', label: '提早關門' }, { id: 'late', label: '延後開門' },
  ];

  // 搜尋列的快速關鍵字（資料驅動，可在設定修改）
  const quickFilters = [
    { label: '晚上營業', hours: { start: '18:00', end: '21:30' } },
    { label: '午餐時段', hours: { start: '11:30', end: '13:30' } },
    { label: 'A以上', minRating: 'A' },
    { label: '親子', tag: 'family' },
    { label: '藥妝', category: 'shop', sub: '藥妝' },
    { label: 'CP值高', tag: 'cp' },
  ];

  root.TM_DEFAULTS = { LEVELS, myCountries, geo, destinationCatalog, DEST_TYPES, categories, legacyCategories, tags, tagGroups, categoryTagProfile, companions, itemKinds, discountTypes, currencies, countryCurrency, limitedTypes, itemCategories, productCategories, productCategoryMap, storeCategories, businessForms, itemReasons, units, itemStatuses, notBoughtReasons, neverAgainReasons, worthBack, worthBackReasons, ratings, revisits, specialTypes, quickFilters, version: 1 };
  if (typeof module !== 'undefined') module.exports = root.TM_DEFAULTS;
})(typeof globalThis !== 'undefined' ? globalThis : window);
