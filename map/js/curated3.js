/* 我的旅行地圖 — 精選地點 第三批（2026-11-19）：2028～2037 十年旅行規劃需要、而資料庫還沒有的部分
 * 原則：先查再建。id 或名稱已存在 → 跳過（不覆蓋）；已存在但缺「規劃資訊」→ 只補 guide 欄位，其他欄位一律不動。
 * 新增：澳洲（墨爾本、雪梨）、紐西蘭（北島、南島）、葡萄牙、義大利北部（湖區、多洛米蒂、維洛納與米蘭／威尼斯商圈）、
 *       華欣、新加坡 Mandai／Holland Village、西歸浦。、2031 MSC 的郵輪港（Port）與佐世保
 * 座標為區域中心或代表點（approx），confidence 標 medium／low；地址不確定一律不寫。
 * guide＝商圈的行程規劃資訊；port＝郵輪港資訊（Cruise Port Context）。兩者都是附加欄位，不改既有資料格式。
 */
(function (root) {
  const D = root.TM_DEFAULTS; if (!D || !D.POIS) return;
  const NOW = '2026-11-19';
  const CAT = { attraction: 'sight', temple: 'sight', street: 'sight', landmark: 'sight', park: 'sight', museum: 'sight', observation: 'sight', castle: 'sight', nature: 'sight',
    aquarium: 'exp', theme_park: 'exp', market: 'food', restaurant: 'food', mall: 'shop', shopping_street: 'shop', station: 'move', airport: 'move', pier: 'move', hotel: 'stay' };
  const SUB = { museum: '博物館', park: '公園', observation: '展望台', street: '街區', nature: '自然景觀', castle: '文化景點', landmark: '文化景點', market: '市場', mall: '商場', aquarium: '動物園／水族館', theme_park: '主題樂園', station: '車站', airport: '機場', pier: '碼頭', temple: '寺院' };
  const geo = new Map(D.geo.map((g) => [g.id, g]));
  const have = new Set(D.POIS.map((p) => p.id));
  const haveName = new Set(D.POIS.map((p) => p.parent + '|' + p.name));
  const base = { system: true, isBuiltIn: true, source: '內建基礎資料（十年旅行規劃補充）', sourceUrl: null, verifiedAt: null, verifyStatus: 'unverified', confidence: 'medium' };
  const node = (id, level, type, name, parent, lat, lng, x) => {
    if (geo.has(id) || !(geo.has(parent) || parent.length === 2)) return;
    const n = Object.assign({ id, level, type, name, parent, lat, lng, locationPrecision: level === 'tourism' ? 'area' : 'approximate' }, base, x || {});
    D.geo.push(n); geo.set(id, n);
  };
  const RG = (id, name, parent, lat, lng, x) => node(id, 'region', 'region', name, parent, lat, lng, x);
  const CT = (id, name, parent, lat, lng, x) => node(id, 'city', 'city', name, parent, lat, lng, x);
  const AR = (id, name, parent, lat, lng, cats, x) => node(id, 'tourism', 'business_district', name, parent, lat, lng, Object.assign({ categories: cats, isPreset: true }, x || {}));
  /** 只補缺：既有節點沒有 guide 才加上，其他欄位不動 */
  const guide = (id, g) => { const n = geo.get(id); if (n && !n.guide) n.guide = g; };
  /** G(類型, 特色, 適合誰, 最佳時段, 交通, 最近車站, 代表景點, 購物, 餐飲, 親子, 夜間, 停留, 下一站, 可跳過時, 雨天) */
  const G = (type, feature, suits, best, go, station, sights, shop, food, kids, night, stay, next, skip, rain) => ({ type, feature, suits, best, go, station, sights, shop, food, kids, night, stay, next, skip, rain });
  const out = [];
  const P = (id, name, type, parent, lat, lng, x) => {
    if (!geo.has(parent) && parent.length !== 2) return;
    const pid = 'poi-' + id; if (have.has(pid) || haveName.has(parent + '|' + name)) return;
    out.push(Object.assign({ id: pid, name, type, category: CAT[type] || 'sight', sub: SUB[type] || null, parent, lat, lng, address: '', addressLang: null, aliases: [], keywords: [], desc: '', recommended: false, popular: true,
      precision: 'exact', confidence: 'medium', source: '我的旅行地圖精選資料（知名地點公開資訊整理）', sourceDate: NOW, createdAt: NOW, updatedAt: NOW, isBuiltIn: true }, x || {}));
    have.add(pid); haveName.add(parent + '|' + name);
  };
  const e = (en, x) => Object.assign({ en }, x || {});
  const R = { precision: 'representative' }, LO = { confidence: 'low' };
  const port = (o) => ({ port: Object.assign({ kind: 'cruise' }, o), sub: '郵輪港', keywords: ['郵輪', 'cruise', 'port'] });

  /* ════════ 新加坡：既有商圈只補規劃資訊；新增 Mandai、Holland Village ════════ */
  guide('sg-orchard', G('購物大街', '整條路都是商場，地下通道相連，冷氣足', '購物、雨天、帶推車', '午後到晚上', 'MRT 北南線', 'Orchard／Somerset／Dhoby Ghaut', ['ION Orchard', 'Takashimaya（高島屋）'], 'ION、高島屋、Paragon、313@Somerset', '商場美食街（Food Opera、Food Republic）', '商場玩具店、親子遊戲區；推車好走', '商場開到 22:00 左右，聖誕燈飾季最熱鬧', '2–3 小時', 'Marina Bay（MRT 約 10 分）', '只想看景點、不買東西時', '最適合：全程室內'));
  guide('sg-marinabay', G('地標水岸', '金沙、魚尾獅、濱海灣花園集中在一起', '第一次來、拍照、看燈光秀', '傍晚到晚上', 'MRT 環線／濱海市區線', 'Bayfront／Raffles Place', ['濱海灣花園', '濱海灣金沙', '魚尾獅公園'], 'The Shoppes at Marina Bay Sands', 'Satay by the Bay、Lau Pa Sat（沙嗲街晚上）', '花園的兒童花園（Children’s Garden，有玩水區）', 'Garden Rhapsody 與 Spectra 燈光秀（時刻以官網為準）', '3–4 小時', 'Clarke Quay（步行／船）', '不建議跳過：新加坡最有代表性的一區', '雲霧林、花穹是室內溫室'));
  guide('sg-chinatown', G('老街區', '佛牙寺、熟食中心、伴手禮', '吃在地小吃、買伴手禮', '上午到午餐', 'MRT 東北線／濱海市區線', 'Chinatown／Maxwell', ['佛牙寺龍華院', 'Chinatown Complex'], '肉乾、香水、伴手禮小店', 'Maxwell 熟食中心（海南雞飯）', '人多，推車要繞路', '晚上安靜', '1.5–2 小時', 'Clarke Quay（步行 15 分）', '孩子太累時可以只吃 Maxwell 就走', '有騎樓，小雨可走'));
  guide('sg-clarkequay', G('河岸餐飲', '新加坡河兩岸的餐廳與酒吧', '大人晚餐、河上遊船', '傍晚', 'MRT 東北線', 'Clarke Quay', ['新加坡河遊船'], '少', '河岸餐廳、珍寶海鮮（辣椒螃蟹）', '遊船孩子喜歡；酒吧區晚上較吵', '夜晚最熱鬧', '1.5 小時', 'Marina Bay（遊船或步行）', '帶幼兒晚上可跳過酒吧段，只坐船', '遊船有頂棚'));
  guide('sg-bugis', G('平價購物', 'Bugis Street 小商品、Bugis Junction 商場', '小預算購物', '下午', 'MRT 東西線／濱海市區線', 'Bugis', ['Bugis Street'], '小商品、紀念品', '商場美食街', '普通', '到 22:00', '1–1.5 小時', 'Kampong Glam（步行 5 分）', '行程緊時可跳過', '商場室內'));
  guide('sg-littleindia', G('文化街區', '印度廟、花環店、香料', '文化體驗', '上午', 'MRT 東北線', 'Little India', ['維拉瑪卡里雅曼興都廟', 'Tekka Centre'], '慕斯達法（24 小時百貨）', 'Tekka 熟食中心', '人多車多，幼兒要牽好', '晚上燈飾（節慶期間）', '1–1.5 小時', 'Kampong Glam', '帶 2–3 歲孩子可略過', '有騎樓'));
  guide('sg-kampongglam', G('文化街區', '蘇丹回教堂、哈芝巷壁畫', '拍照、咖啡', '下午到傍晚', 'MRT', 'Bugis', ['蘇丹回教堂', '哈芝巷'], '香水、布料、設計小店', '中東餐廳、咖啡店', '街道窄，推車普通', '傍晚好拍', '1–1.5 小時', 'Bugis', '時間不夠可跳過', '多為戶外'));
  guide('sg-sentosa', G('度假島', '環球影城、水族館、海灘、纜車', '親子一整天', '一整天', 'Sentosa Express 單軌（VivoCity 搭）', 'HarbourFront', ['新加坡環球影城', 'Singapore Oceanarium（原 S.E.A. 海洋館）', '西樂索海灘'], '名勝世界商店', '名勝世界餐廳街', '全島都適合孩子；有沙灘、玩水', '晚上有聲光秀（以官網為準）', '一整天', 'VivoCity（單軌回本島）', '不建議跳過：親子旅行的主軸之一', '海洋館與商場室內'));
  guide('sg-jewel', G('機場商場', '星耀樟宜：室內瀑布、森林谷', '抵達或回程前', '回程前 3–4 小時', '機場內，第一航廈連通', '樟宜機場', ['雨漩渦（室內瀑布）', '天空樂園'], '品牌店、超市', '美食街、連鎖餐廳', '天空樂園有兒童網道、彈跳網（部分需購票）', '瀑布晚上有燈光秀', '2–3 小時', '登機', '班機太早可跳過', '全室內'));
  AR('sg-mandai', 'Mandai 野生動物園區', 'SG', 1.4043, 103.7930, ['tourist_district'], { en: 'Mandai Wildlife Reserve', aliases: ['Mandai', '新加坡動物園', '夜間動物園', '萬態'],
    guide: G('動物園區', '動物園、夜間動物園、河川生態園、飛禽公園集中在同一區', '親子（2 歲以上最開心）', '上午動物園；19:15 後夜間動物園', '計程車或 Grab 約 25–30 分；也有 Mandai Khatib 接駁巴士', 'Khatib（再轉接駁）', ['新加坡動物園', '夜間動物園', '河川生態園', '飛禽公園'], '園內紀念品店', '園區餐廳（可和紅毛猩猩吃早餐，需預約）', '整區都是親子內容；推車可租', '夜間動物園是新加坡獨有的晚上活動', '動物園半天；夜間動物園 2–3 小時', '回飯店（同日排兩園對幼兒太累，建議分兩天）', '孩子午睡時間到了就先回飯店，夜間動物園另外排', '有雨衣；大雨時動物會躲起來') });
  AR('sg-holland', 'Holland Village', 'SG', 1.3110, 103.7960, ['food', 'cafe'], { en: 'Holland Village', aliases: ['荷蘭村'],
    guide: G('住宅區餐飲', '當地人的餐廳、咖啡、早午餐', '想吃得輕鬆、避開觀光客', '早午餐、晚餐', 'MRT 環線', 'Holland Village', [], '小店、超市', '咖啡店、早午餐、熟食中心', '餐廳有兒童椅', '晚上餐廳與酒吧', '1–1.5 小時', 'Orchard（計程車 15 分）', '行程緊時可跳過', '多為室內餐廳') });
  P('sg-zoo', '新加坡動物園', 'aquarium', 'sg-mandai', 1.4043, 103.7930, e('Singapore Zoo', { desc: '開放式動物園，熱帶雨林裡看紅毛猩猩、白老虎；有兒童戲水區。', keywords: ['親子', '動物園'] }));
  P('sg-nightsafari', '夜間動物園', 'aquarium', 'sg-mandai', 1.4022, 103.7880, e('Night Safari', { desc: '晚上開放的動物園，坐遊園車看夜行動物；有夜間表演。開園時間以官網為準。', keywords: ['親子', '夜間'] }));
  P('sg-riverwonders', '河川生態園', 'aquarium', 'sg-mandai', 1.4040, 103.7900, e('River Wonders', { aliases: ['River Safari'], desc: '以河流為主題，有大貓熊館。', keywords: ['親子'] }));
  P('sg-birdparadise', '飛禽公園', 'aquarium', 'sg-mandai', 1.4050, 103.7860, e('Bird Paradise', { desc: '2023 年從裕廊搬到 Mandai 的鳥園。', keywords: ['親子'] }));
  P('sg-oceanarium', 'Singapore Oceanarium', 'aquarium', 'sg-sentosa', 1.2585, 103.8190, e('Singapore Oceanarium', { aliases: ['S.E.A. 海洋館', 'S.E.A. Aquarium', '新加坡海洋館'], desc: '名勝世界的海洋館，2025 年由 S.E.A. 海洋館擴建改名重新開幕。', keywords: ['親子', '水族館', '雨天'] }));

  /* ════════ 泰國：華欣（新城市）＋曼谷親子地點 ════════ */
  CT('th-huahin', '華欣', 'TH', 12.5684, 99.9577, { en: 'Hua Hin', local: 'หัวหิน', aliases: ['Hua Hin'] });
  AR('th-hh-center', '華欣市區・夜市', 'th-huahin', 12.5705, 99.9555, ['night_market', 'food'], { en: 'Hua Hin Town', aliases: ['華欣夜市', 'Hua Hin Night Market'],
    guide: G('海邊小鎮中心', '火車站、夜市、海邊步道都在步行範圍', '親子度假、慢步調', '傍晚到晚上', '曼谷包車約 3 小時；或火車', '華欣火車站', ['華欣火車站（皇家候車室）', '華欣海灘'], '夜市小物', '夜市海鮮、泰式小吃', '海灘、度假飯店泳池是主角', '夜市每天晚上', '2 小時', '回飯店泳池；隔天 Cicada 市集', '下雨或孩子累了就待在飯店', '飯店內活動') });
  AR('th-hh-cicada', 'Cicada 市集', 'th-huahin', 12.5390, 99.9640, ['market', 'culture'], { en: 'Cicada Market',
    guide: G('週末創意市集', '手作、藝術、表演，晚上才開', '逛市集、晚餐', '週五～週日傍晚（以現場為準）', '計程車或飯店接駁', '—', [], '手作、衣服', '市集美食區', '有表演，孩子喜歡', '只有晚上', '1.5–2 小時', '回飯店', '不在週末就跳過', '戶外') });
  P('th-hh-station', '華欣火車站', 'station', 'th-hh-center', 12.5680, 99.9530, e('Hua Hin Railway Station', { desc: '泰式木造車站與皇家候車室，拍照景點。' }));
  P('th-hh-beach', '華欣海灘', 'nature', 'th-hh-center', 12.5700, 99.9620, Object.assign(e('Hua Hin Beach', { keywords: ['海灘', '親子'] }), R));
  P('th-hh-vananava', 'Vana Nava 水上樂園', 'theme_park', 'th-huahin', 12.5410, 99.9610, e('Vana Nava Water Jungle', { keywords: ['親子', '玩水'] }));
  P('th-bkk-sealife', 'SEA LIFE 曼谷海洋世界', 'aquarium', 'th-bkk-siam', 13.7466, 100.5348, e('SEA LIFE Bangkok Ocean World', { desc: 'Siam Paragon 地下樓，雨天、太熱時的親子備案。', keywords: ['親子', '雨天'] }));
  P('th-bkk-safari', '曼谷野生動物園', 'aquarium', 'th-bangkok', 13.8610, 100.7020, Object.assign(e('Safari World Bangkok', { keywords: ['親子', '動物園'] }), LO));
  P('th-bkk-lumphini', '倫披尼公園', 'park', 'th-bkk-pathumwan', 13.7307, 100.5418, Object.assign(e('Lumphini Park'), R));

  /* ════════ 韓國：釜山、濟州已存在 → 只補親子地點與西歸浦市（濟州商圈需要） ════════ */
  CT('kr-seogwipo', '西歸浦市', 'kr-jeju', 33.2541, 126.5600, { en: 'Seogwipo', local: '서귀포시' });
  P('kr-bs-sealife', 'SEA LIFE 釜山水族館', 'aquarium', 'kr-bs-haeundae', 35.1595, 129.1610, e('SEA LIFE Busan Aquarium', { keywords: ['親子', '雨天'] }));


  /* ════════ 2031 MSC 郵輪港（Port；使用既有城市，不建立「郵輪版城市」） ════════ */
  P('kr-jj-cruise', '濟州港國際郵輪碼頭', 'pier', 'kr-jeju-city', 33.5220, 126.5430, Object.assign(e('Jeju Port International Cruise Terminal'), LO, port({ city: '濟州市', dist: '濟州市中心（東門市場一帶）約 3 km', airport: '濟州國際機場約 5 km', toCity: '計程車約 10 分；郵輪通常有接駁車（以船方公告為準）', taxi: '碼頭有排班計程車', transit: '市區公車可到，但帶孩子以計程車或岸上觀光較省事', near: ['東門市場', '七星路', '龍頭岩'], sights: ['城山日出峰（約 1 小時車程）', '咸德海邊（約 25 分）'], time: '停靠約 8 小時（09:00–17:00 為現行參考）', shore: '咸德海邊＋東門市場，或船方的半日遊；不要排漢拏山', rain: '濟州民俗自然史博物館、商場', kids: '★★★', context: '從濟州郵輪港出發，只有約 6～8 小時；回船時間前 1 小時回到碼頭，不安排城山以外的遠點' })));
  P('kr-jj-gangjeong', '江汀郵輪碼頭（西歸浦）', 'pier', 'kr-seogwipo', 33.2290, 126.4770, Object.assign(e('Gangjeong Cruise Terminal', { aliases: ['西歸浦郵輪碼頭'] }), LO, port({ city: '西歸浦市', dist: '西歸浦市區約 8 km', airport: '濟州國際機場約 50 km', toCity: '接駁車或計程車', taxi: '有排班計程車', transit: '公車班次少', near: ['中文旅遊區'], sights: ['天帝淵瀑布', '中文旅遊區'], time: '以船方公告為準', shore: '中文旅遊區、正房瀑布', rain: '中文的博物館群', kids: '★★', context: '部分郵輪停靠西歸浦而非濟州市，2031 實際停靠港待官方公布' })));
  P('kr-bs-cruise', '釜山港國際郵輪碼頭（影島）', 'pier', 'kr-busan', 35.0790, 129.0800, Object.assign(e('Busan Port International Cruise Terminal', { aliases: ['影島郵輪碼頭'] }), LO, port({ city: '釜山', dist: '南浦洞約 6 km', airport: '金海機場約 30 km', toCity: '計程車約 15 分；常有接駁車到南浦洞', taxi: '有排班計程車', transit: '公車可到南浦洞', near: ['南浦洞', '札嘎其市場', '太宗台'], sights: ['甘川文化村', '海東龍宮寺（較遠，約 50 分）'], time: '以船方公告為準', shore: '南浦洞＋札嘎其＋BIFF 廣場吃東西', rain: '樂天百貨光復店', kids: '★★★', context: '使用既有釜山商圈資料；停靠時間短就留在南浦洞一帶' })));
  CT('jp-sasebo', '佐世保', 'jp-nagasaki', 33.1797, 129.7150, { local: '佐世保市', kana: 'させぼ', en: 'Sasebo' });
  P('jp-tk-cruise', '東京國際郵輪碼頭', 'pier', 'jp-tokyo-koto', 35.6200, 139.7720, Object.assign(e('Tokyo International Cruise Terminal', { aliases: ['東京国際クルーズターミナル', '青海'] }), LO, port({ city: '東京', dist: '台場旁；東京站約 30 分', airport: '羽田機場約 25 分', toCity: '百合海鷗號「東京國際郵輪碼頭」站', taxi: '有計程車招呼站', transit: '百合海鷗號、臨海線', near: ['台場'], sights: ['台場、teamLab（需預約）'], time: '出發港／回程港', shore: '登船日上午在台場玩，避免拖行李', rain: '台場商場', kids: '★★★', context: 'MSC 從東京出發時常用的碼頭之一；2031 實際出發港待官方公布' })));
  P('jp-yk-osanbashi', '橫濱港大棧橋', 'pier', 'jp-yokohama', 35.4510, 139.6470, Object.assign(e('Osanbashi Yokohama International Passenger Terminal', { aliases: ['大さん橋'] }), LO, port({ city: '橫濱', dist: '元町・中華街站步行約 10 分', airport: '羽田機場約 30 分', toCity: '港未來線「日本大通り」站步行 7 分', taxi: '有計程車招呼站', transit: '港未來線', near: ['山下公園', '中華街', '紅磚倉庫'], sights: ['合味道紀念館', '麵包超人博物館'], time: '出發港／回程港', shore: '登船前一天住港未來', rain: '紅磚倉庫、港未來商場', kids: '★★★', context: '大型船有時改停大黑碼頭；2031 實際碼頭待官方公布' })));
  P('jp-sb-cruise', '佐世保港浦頭郵輪碼頭', 'pier', 'jp-sasebo', 33.2190, 129.6870, Object.assign(e('Sasebo Port Uragashira Cruise Terminal', { aliases: ['浦頭', '佐世保港'] }), LO, port({ city: '佐世保', dist: '佐世保站約 8 km', airport: '長崎機場約 1 小時', toCity: '接駁巴士（以船方公告為準）', taxi: '有計程車', transit: '班次少', near: ['佐世保站周邊'], sights: ['豪斯登堡（約 30–40 分）', '九十九島'], time: '停靠約 8 小時（現行參考）', shore: '豪斯登堡半天，或九十九島遊覽船', rain: '豪斯登堡室內館', kids: '★★★', context: '只有約 8 小時，豪斯登堡挑幾區玩就好；預留回船時間' })));
  P('jp-ks-cruise', '鹿兒島港 Marine Port', 'pier', 'jp-kagoshima-city', 31.5340, 130.5660, Object.assign(e('Marine Port Kagoshima', { aliases: ['マリンポートかごしま'] }), LO, port({ city: '鹿兒島', dist: '天文館約 6 km', airport: '鹿兒島機場約 1 小時', toCity: '接駁巴士到市區（以船方公告為準）', taxi: '有計程車', transit: '班次少', near: ['天文館', '鹿兒島中央站'], sights: ['櫻島（渡輪 15 分）', '仙巖園', '鹿兒島水族館'], time: '停靠約 8 小時（現行參考）', shore: '櫻島渡輪＋水族館，或仙巖園', rain: '鹿兒島水族館（io world）', kids: '★★★', context: '使用既有鹿兒島資料；櫻島火山灰多時改室內' })));

  /* ════════ 日本：尾道（2029 廣島＋岡山改成 6 天後新增的一天） ════════ */
  CT('jp-onomichi', '尾道', 'jp-hiroshima', 34.4089, 133.2050, { local: '尾道市', kana: 'おのみち', en: 'Onomichi' });

  /* ════════ 澳洲（新國家資料） ════════ */
  RG('au-vic', '維多利亞州', 'AU', -37.47, 144.79, { en: 'Victoria' }); RG('au-nsw', '新南威爾斯州', 'AU', -32.0, 147.0, { en: 'New South Wales' });
  CT('au-melbourne', '墨爾本', 'au-vic', -37.8136, 144.9631, { en: 'Melbourne' }); CT('au-sydney', '雪梨', 'au-nsw', -33.8688, 151.2093, { en: 'Sydney' });
  AR('au-mel-cbd', '墨爾本市中心', 'au-melbourne', -37.8136, 144.9631, ['commercial_district', 'food', 'culture'], { en: 'Melbourne CBD', aliases: ['Melbourne CBD', '巷弄咖啡'],
    guide: G('市中心', '巷弄咖啡、百貨、免費電車區', '城市散步、購物', '上午到下午', '免費電車區（Free Tram Zone）內坐電車不用錢', 'Flinders Street／Melbourne Central', ['Flinders Street 車站', 'Hosier Lane 塗鴉巷', '維多利亞女王市場'], 'Emporium、Melbourne Central', '巷弄咖啡、早午餐', '電車本身孩子就喜歡；推車上電車要注意低底盤車', '晚上餐廳多', '半天', 'Southbank（步行過河）', '孩子累了就坐電車繞一圈代替走路', '有拱廊商場') });
  AR('au-mel-southbank', 'Southbank', 'au-melbourne', -37.8226, 144.9646, ['food', 'tourist_district'], { en: 'Southbank',
    guide: G('河岸', '亞拉河南岸、水族館、觀景台', '親子、晚餐', '下午到晚上', '步行（Flinders St 過橋）', 'Flinders Street', ['SEA LIFE 墨爾本水族館', 'Melbourne Skydeck'], 'South Wharf DFO', '河岸餐廳', '水族館＋觀景台很適合孩子', 'Crown 前的火焰柱（冬季晚上）', '2–3 小時', 'CBD', '下雨時優先留這區', '水族館、觀景台室內') });
  AR('au-mel-stkilda', 'St Kilda', 'au-melbourne', -37.8676, 144.9809, ['food', 'tourist_district'], { en: 'St Kilda',
    guide: G('海邊', '海灘、Luna Park 遊樂園、棧橋看小企鵝', '親子、傍晚散步', '傍晚', '電車 96 號約 30 分', '—', ['St Kilda 海灘', 'Luna Park'], '週日手作市集', '蛋糕街 Acland St', 'Luna Park 小型遊樂設施', '日落後棧橋可能看到小企鵝（安靜觀察）', '2 小時', '回市區', '天氣差就跳過', '戶外為主') });
  AR('au-mel-fitzroy', 'Fitzroy', 'au-melbourne', -37.7987, 144.9784, ['cafe', 'fashion'], { en: 'Fitzroy',
    guide: G('文青街區', '設計小店、二手、咖啡', '大人逛街', '下午', '電車 86／11 號', '—', ['Brunswick Street'], '選物店、古著', '咖啡、早午餐', '普通', '酒吧', '1.5 小時', 'CBD', '親子行程可跳過', '多為戶外') });
  AR('au-greatocean', '大洋路', 'au-vic', -38.6655, 143.1046, ['tourist_district'], { en: 'Great Ocean Road', aliases: ['Great Ocean Road', '十二使徒岩'],
    guide: G('海岸公路', '十二使徒岩、海岸懸崖', '自然景觀', '一整天（一日團約 12 小時）', '一日團（有中文團可選）；不建議自己長途開車', '—', ['十二使徒岩', '洛克阿德峽谷'], '—', '途中小鎮', '車程長，幼兒要準備零食與安撫用品', '—', '一整天', '隔天安排輕鬆市區', '孩子暈車或天氣很差時改 Phillip Island 半日', '看海景受天氣影響大') });
  P('au-mel-zoo', '墨爾本動物園', 'aquarium', 'au-melbourne', -37.7841, 144.9515, e('Melbourne Zoo', { keywords: ['親子', '動物園'] }));
  P('au-mel-sealife', 'SEA LIFE 墨爾本水族館', 'aquarium', 'au-mel-southbank', -37.8209, 144.9584, e('SEA LIFE Melbourne Aquarium', { keywords: ['親子', '雨天'] }));
  P('au-mel-qvm', '維多利亞女王市場', 'market', 'au-mel-cbd', -37.8076, 144.9568, e('Queen Victoria Market', { desc: '百年市場；營業日以官網為準（週一、週三通常休）。' }));
  P('au-mel-flinders', 'Flinders Street 車站', 'station', 'au-mel-cbd', -37.8183, 144.9671, e('Flinders Street Station'));
  P('au-mel-sx', '南十字星車站', 'station', 'au-mel-cbd', -37.8184, 144.9525, e('Southern Cross Station', { desc: '機場巴士 SkyBus 的市區站。' }));
  P('au-12apostles', '十二使徒岩', 'nature', 'au-greatocean', -38.6655, 143.1046, Object.assign(e('Twelve Apostles'), R));
  P('au-penguin', '菲利普島企鵝遊行', 'nature', 'au-vic', -38.5106, 145.1497, Object.assign(e('Phillip Island Penguin Parade', { desc: '日落後看小企鵝上岸；通常參加半日團。', keywords: ['親子', '夜間'] }), R));
  P('au-puffing', '普芬比利蒸汽火車', 'attraction', 'au-vic', -37.9096, 145.3555, e('Puffing Billy Railway', { keywords: ['親子', '火車'] }));
  P('au-mel', '墨爾本機場', 'airport', 'au-melbourne', -37.6690, 144.8410, e('Melbourne Airport', { aliases: ['MEL', 'Tullamarine'] }));
  AR('au-syd-quay', '環形碼頭・岩石區', 'au-sydney', -33.8611, 151.2108, ['tourist_district', 'culture'], { en: 'Circular Quay / The Rocks', aliases: ['Circular Quay', 'The Rocks', '岩石區'],
    guide: G('地標水岸', '歌劇院、港灣大橋、渡輪總站', '第一次來、拍照、坐渡輪', '上午或傍晚', '火車／輕軌／渡輪', 'Circular Quay', ['雪梨歌劇院', '港灣大橋', '岩石區週末市集'], '岩石區市集（週末）', '碼頭邊餐廳', '渡輪就是孩子的遊樂設施', '歌劇院夜景', '半天', '坐渡輪去 Taronga 或 Manly', '不建議跳過', '歌劇院有導覽可室內') });
  AR('au-syd-darling', '達令港', 'au-sydney', -33.8748, 151.1987, ['tourist_district', 'food'], { en: 'Darling Harbour',
    guide: G('親子水岸', '水族館、野生動物園、兒童遊樂場', '親子、雨天', '下午', '輕軌或步行', 'Town Hall', ['SEA LIFE 雪梨水族館', 'WILD LIFE 雪梨動物園', 'Darling Quarter 兒童遊樂場'], '商場', '餐廳多', '大型免費兒童遊樂場（有玩水）', '週六晚上煙火（季節性，以官方為準）', '3–4 小時', 'CBD（步行）', '天氣好時可縮短改去海灘', '水族館、動物園室內') });
  AR('au-syd-bondi', '邦代海灘', 'au-sydney', -33.8915, 151.2767, ['tourist_district', 'food'], { en: 'Bondi Beach',
    guide: G('海灘', '雪梨最有名的海灘與海岸步道', '海邊、早午餐', '上午', '火車到 Bondi Junction 轉公車', 'Bondi Junction', ['邦代海灘', 'Bondi to Coogee 海岸步道'], 'Bondi Junction 商場', '早午餐咖啡', '沙灘玩沙；海浪大，下水只在旗幟之間', '—', '2–3 小時', '回市區', '浪大或陰雨就跳過', '戶外') });
  AR('au-syd-manly', 'Manly', 'au-sydney', -33.7969, 151.2873, ['tourist_district'], { en: 'Manly',
    guide: G('海邊小鎮', '坐渡輪 30 分就到的海灘鎮', '親子、輕鬆半天', '上午到下午', '渡輪（環形碼頭出發）', 'Manly Wharf', ['Manly 海灘', 'Shelly Beach'], '小鎮商店', '炸魚薯條', '海灘浪較平，Shelly Beach 適合孩子玩水', '—', '半天', '渡輪回環形碼頭', '天氣差就只坐渡輪來回', '戶外') });
  AR('au-syd-cbd', '雪梨市中心（Town Hall・QVB・Pitt Street）', 'au-sydney', -33.8718, 151.2067, ['shopping', 'mall_district', 'commercial_district'], { en: 'Sydney CBD — Town Hall / QVB / Pitt Street', aliases: ['Town Hall', 'QVB', 'Pitt Street Mall', 'Sydney CBD'] });
  P('au-syd-qvb', '維多利亞女王大廈（QVB）', 'mall', 'au-syd-cbd', -33.8718, 151.2067, e('Queen Victoria Building', { aliases: ['QVB'], keywords: ['購物', '雨天'] }));
  P('au-syd-pitt', 'Pitt Street Mall', 'shopping_street', 'au-syd-cbd', -33.8701, 151.2083, e('Pitt Street Mall', { keywords: ['購物'] }));
  P('au-syd-townhall', 'Town Hall 站', 'station', 'au-syd-cbd', -33.8732, 151.2066, e('Town Hall Station'));
  P('au-syd-darlingquarter', 'Darling Quarter 兒童遊樂場', 'park', 'au-syd-darling', -33.8752, 151.2005, e('Darling Quarter Playground', { desc: '大型免費兒童遊樂場，有玩水區。', keywords: ['親子', '玩水'] }));
  P('au-syd-opera', '雪梨歌劇院', 'landmark', 'au-syd-quay', -33.8568, 151.2153, e('Sydney Opera House'));
  P('au-syd-bridge', '雪梨港灣大橋', 'landmark', 'au-syd-quay', -33.8523, 151.2108, e('Sydney Harbour Bridge'));
  P('au-syd-taronga', '塔隆加動物園', 'aquarium', 'au-sydney', -33.8433, 151.2413, e('Taronga Zoo', { desc: '從環形碼頭坐渡輪 12 分；園內有纜車。', keywords: ['親子', '動物園'] }));
  P('au-syd-sealife', 'SEA LIFE 雪梨水族館', 'aquarium', 'au-syd-darling', -33.8697, 151.2022, e('SEA LIFE Sydney Aquarium', { keywords: ['親子', '雨天'] }));
  P('au-syd-featherdale', 'Featherdale 野生動物園', 'aquarium', 'au-nsw', -33.7710, 150.8870, e('Featherdale Sydney Wildlife Park', { desc: '可以近距離看無尾熊、餵袋鼠；常和藍山一日團一起。', keywords: ['親子'] }));
  P('au-bluemtn', '藍山・三姊妹岩', 'nature', 'au-nsw', -33.7320, 150.3120, Object.assign(e('Blue Mountains / Three Sisters'), R));
  P('au-syd-airport', '雪梨機場', 'airport', 'au-sydney', -33.9399, 151.1753, e('Sydney Airport', { aliases: ['SYD'] }));

  /* ════════ 紐西蘭（新國家資料） ════════ */
  RG('nz-north', '北島', 'NZ', -38.5, 175.5, { en: 'North Island' }); RG('nz-south', '南島', 'NZ', -44.0, 170.5, { en: 'South Island' });
  CT('nz-auckland', '奧克蘭', 'nz-north', -36.8485, 174.7633, { en: 'Auckland' }); CT('nz-rotorua', '羅托魯瓦', 'nz-north', -38.1368, 176.2497, { en: 'Rotorua' });
  CT('nz-matamata', '瑪塔瑪塔', 'nz-north', -37.8106, 175.7740, { en: 'Matamata' });
  CT('nz-queenstown', '皇后鎮', 'nz-south', -45.0312, 168.6626, { en: 'Queenstown' }); CT('nz-wanaka', '瓦納卡', 'nz-south', -44.7032, 169.1321, { en: 'Wanaka' });
  CT('nz-tekapo', '蒂卡波', 'nz-south', -44.0047, 170.4772, { en: 'Lake Tekapo' }); CT('nz-mtcook', '庫克山村', 'nz-south', -43.7340, 170.0960, { en: 'Aoraki / Mount Cook Village' });
  CT('nz-teanau', '蒂阿瑙', 'nz-south', -45.4145, 167.7180, { en: 'Te Anau' }); CT('nz-milford', '米佛峽灣', 'nz-south', -44.6414, 167.8974, { en: 'Milford Sound', local: 'Piopiotahi' });
  AR('nz-akl-viaduct', '奧克蘭市中心・高架港', 'nz-auckland', -36.8432, 174.7590, ['food', 'tourist_district'], { en: 'Auckland CBD / Viaduct Harbour', aliases: ['Viaduct Harbour', 'Wynyard Quarter'],
    guide: G('市中心水岸', '天空塔、港邊餐廳、渡輪碼頭', '抵達日、輕鬆散步', '下午到晚上', '機場巴士 SkyDrive／計程車', 'Britomart', ['天空塔', 'Wynyard Quarter 兒童遊樂場'], 'Commercial Bay', '港邊海鮮', 'Wynyard Quarter 有大型遊樂場', '天空塔夜景', '半天', '渡輪去 Devonport；或隔天往羅托魯瓦', '時差累就只在港邊吃飯', '天空塔室內') });
  AR('nz-rot-lake', '羅托魯瓦湖畔・地熱區', 'nz-rotorua', -38.1400, 176.2530, ['tourist_district', 'culture'], { en: 'Rotorua Lakefront & Geothermal', aliases: ['Te Puia', '地熱'],
    guide: G('地熱小鎮', '間歇泉、泥漿池、毛利文化、溫泉', '親子自然＋文化', '上午地熱、傍晚毛利晚宴', '奧克蘭自駕約 3 小時，或巴士／包車', '—', ['Te Puia', '紅木森林樹頂步道', '天際線纜車與斜坡滑車'], '小鎮商店', '毛利晚宴 Hāngī', 'Luge 斜坡滑車、地熱、森林步道都很適合孩子', '紅木森林夜間燈光步道', '1–2 晚', '隔天往 Hobbiton（約 1 小時）', '下雨時保留 Te Puia 與溫泉，跳過森林', '溫泉 Polynesian Spa') });
  AR('nz-qt-centre', '皇后鎮市中心', 'nz-queenstown', -45.0312, 168.6626, ['food', 'tourist_district'], { en: 'Queenstown Centre',
    guide: G('湖畔小鎮', '湖邊步道、纜車、蒸汽船、漢堡', '親子＋戶外活動基地', '全天', '機場計程車約 15 分', '—', ['天際線纜車', 'TSS Earnslaw 蒸汽船'], '戶外用品', 'Fergburger 漢堡、湖邊餐廳', '纜車上有 Luge 斜坡滑車', '湖邊夜晚安靜', '2–3 晚', '米佛峽灣一日團、瓦納卡（約 1 小時）', '—', '纜車、餐廳室內') });
  P('nz-skytower', '天空塔', 'observation', 'nz-akl-viaduct', -36.8485, 174.7622, e('Sky Tower'));
  P('nz-kellytarlton', 'Kelly Tarlton’s 海洋館', 'aquarium', 'nz-auckland', -36.8470, 174.8170, e('Kelly Tarlton’s SEA LIFE Aquarium', { keywords: ['親子', '雨天'] }));
  P('nz-akl', '奧克蘭機場', 'airport', 'nz-auckland', -37.0082, 174.7850, e('Auckland Airport', { aliases: ['AKL'] }));
  P('nz-tepuia', 'Te Puia 地熱與毛利文化中心', 'nature', 'nz-rot-lake', -38.1636, 176.2530, e('Te Puia', { keywords: ['地熱', '毛利', '親子'] }));
  P('nz-redwoods', '紅木森林樹頂步道', 'nature', 'nz-rotorua', -38.1580, 176.2740, e('Redwoods Treewalk', { keywords: ['親子', '夜間'] }));
  P('nz-rot-skyline', '羅托魯瓦天際線（Luge）', 'theme_park', 'nz-rotorua', -38.1110, 176.2240, e('Skyline Rotorua', { keywords: ['親子', 'Luge'] }));
  P('nz-polyspa', 'Polynesian Spa', 'attraction', 'nz-rot-lake', -38.1380, 176.2580, e('Polynesian Spa', { desc: '湖邊溫泉，有家庭池。', keywords: ['溫泉', '雨天'] }));
  P('nz-hobbiton', '哈比屯電影場景', 'attraction', 'nz-matamata', -37.8721, 175.6829, e('Hobbiton Movie Set', { desc: '只能參加導覽團入場，需預約。', keywords: ['電影', '親子'] }));
  P('nz-qt-skyline', '皇后鎮天際線纜車', 'observation', 'nz-qt-centre', -45.0331, 168.6476, e('Skyline Queenstown', { keywords: ['親子', 'Luge'] }));
  P('nz-earnslaw', 'TSS Earnslaw 蒸汽船', 'pier', 'nz-qt-centre', -45.0340, 168.6590, e('TSS Earnslaw'));
  P('nz-zqn', '皇后鎮機場', 'airport', 'nz-queenstown', -45.0211, 168.7392, e('Queenstown Airport', { aliases: ['ZQN'] }));
  P('nz-wanakatree', '瓦納卡孤樹', 'nature', 'nz-wanaka', -44.6960, 169.1170, e('That Wanaka Tree'));
  P('nz-puzzling', '迷幻世界', 'attraction', 'nz-wanaka', -44.6980, 169.1530, e('Puzzling World', { keywords: ['親子', '雨天'] }));
  P('nz-goodshepherd', '好牧羊人教堂', 'landmark', 'nz-tekapo', -44.0050, 170.4860, e('Church of the Good Shepherd'));
  P('nz-tekapo-springs', 'Tekapo Springs 溫泉', 'attraction', 'nz-tekapo', -44.0000, 170.4680, Object.assign(e('Tekapo Springs', { keywords: ['溫泉', '星空'] }), LO));
  P('nz-hooker', '胡克谷步道', 'nature', 'nz-mtcook', -43.7180, 170.0930, Object.assign(e('Hooker Valley Track', { desc: '來回約 3 小時的平緩步道，終點是冰河湖與庫克山。', keywords: ['步道', '自然'] }), R));
  P('nz-milford-cruise', '米佛峽灣遊船碼頭', 'pier', 'nz-milford', -44.6414, 167.8974, e('Milford Sound Cruise Terminal', { desc: '皇后鎮出發一日團單程約 4–5 小時，也有小飛機。', keywords: ['自然', '遊船'] }));

  /* ════════ 義大利北部（既有：米蘭、威尼斯城市節點；補商圈、湖區、多洛米蒂、維洛納） ════════ */
  RG('it-lombardia', '倫巴底', 'IT', 45.58, 9.77, { en: 'Lombardy', local: 'Lombardia' }); RG('it-veneto', '威尼托', 'IT', 45.44, 12.0, { en: 'Veneto' });
  RG('it-trentino', '特倫提諾－上阿迪傑', 'IT', 46.43, 11.17, { en: 'Trentino-South Tyrol', aliases: ['Dolomites', '多洛米蒂'] });
  CT('it-verona', '維洛納', 'it-veneto', 45.4384, 10.9916, { en: 'Verona' }); CT('it-como', '科莫', 'it-lombardia', 45.8081, 9.0852, { en: 'Como' });
  CT('it-bellagio', '貝拉吉奧', 'it-lombardia', 45.9870, 9.2610, { en: 'Bellagio' }); CT('it-varenna', '瓦倫納', 'it-lombardia', 46.0100, 9.2840, { en: 'Varenna' });
  CT('it-ortisei', '奧蒂塞伊（加爾代納谷）', 'it-trentino', 46.5747, 11.6713, { en: 'Ortisei / Val Gardena', local: 'Ortisei / St. Ulrich' }); CT('it-cortina', '科爾蒂納丹佩佐', 'it-veneto', 46.5405, 12.1357, { en: "Cortina d'Ampezzo" });
  AR('it-mi-duomo', '米蘭大教堂周邊', 'it-milan', 45.4642, 9.1900, ['shopping', 'culture', 'fashion'], { en: 'Duomo', aliases: ['Duomo di Milano', '艾曼紐二世迴廊'],
    guide: G('市中心', '大教堂、迴廊、精品街', '第一次來、購物', '上午（教堂屋頂）', '地鐵 M1／M3', 'Duomo', ['米蘭大教堂（屋頂）', '艾曼紐二世迴廊'], '精品街（四角區）', '迴廊咖啡、披薩', '屋頂露台孩子會喜歡（有電梯票）', '迴廊晚上很美', '半天', 'Brera（步行 10 分）', '不建議跳過', '教堂與迴廊室內') });
  AR('it-mi-brera', 'Brera', 'it-milan', 45.4720, 9.1880, ['culture', 'cafe'], { en: 'Brera',
    guide: G('藝術街區', '石板街、畫廊、小餐館', '大人散步', '下午到晚餐', '地鐵 M2 Lanza', 'Lanza', ['布雷拉美術館'], '設計小店', '小餐館、餐前酒', '普通', '晚餐最熱鬧', '1.5 小時', '斯福爾扎城堡（步行）', '孩子累可跳過', '多為戶外') });
  AR('it-mi-navigli', '運河區', 'it-milan', 45.4520, 9.1760, ['food', 'nightlife'], { en: 'Navigli',
    guide: G('運河', '運河兩岸餐廳與酒吧', '晚餐、日落', '傍晚', '地鐵 M2 Porta Genova', 'Porta Genova', [], '週日古董市集（以現場為準）', '餐前酒 Aperitivo', '普通', '夜生活', '1.5–2 小時', '回飯店', '帶孩子可只吃晚餐', '戶外') });
  AR('it-mi-centrale', '米蘭中央車站', 'it-milan', 45.4860, 9.2040, ['commercial_district'], { en: 'Milano Centrale',
    guide: G('交通節點', '高鐵、往湖區火車、機場巴士', '住宿（移動方便）', '—', '地鐵 M2／M3', 'Centrale', [], '車站商場', '車站美食街', '飯店多', '晚上車站周邊注意隨身物品', '—', '往科莫湖、維洛納、威尼斯', '—', '室內') });
  AR('it-ve-sanmarco', '聖馬可廣場', 'it-venice', 45.4342, 12.3388, ['culture', 'tourist_district'], { en: 'San Marco', aliases: ['Piazza San Marco'],
    guide: G('地標', '聖馬可大教堂、總督宮、鐘樓', '第一次來', '早上 9 點前或傍晚（避開人潮）', '水上巴士 1／2 號', 'San Marco', ['聖馬可大教堂', '總督宮'], '玻璃、面具', '咖啡館（價格高）', '餵鴿子禁止；推車在橋上要抬', '傍晚廣場有樂團', '2–3 小時', '里阿爾托（步行 15 分）', '不建議跳過', '高潮（acqua alta）時期以官方預報為準') });
  AR('it-ve-rialto', '里阿爾托', 'it-venice', 45.4380, 12.3359, ['market', 'food'], { en: 'Rialto',
    guide: G('市場與橋', '里阿爾托橋、魚市場', '散步、吃小食', '上午（市場）', '水上巴士', 'Rialto', ['里阿爾托橋'], '市場', 'Cicchetti 小點心酒館', '普通', '晚上安靜', '1.5 小時', '聖馬可', '—', '戶外') });
  AR('it-ve-burano', '布拉諾島', 'it-venice', 45.4853, 12.4170, ['tourist_district'], { en: 'Burano',
    guide: G('離島', '彩色房子、蕾絲', '拍照、半天', '上午', '水上巴士 12 號約 45 分', 'Burano', [], '蕾絲', '海鮮義大利麵', '孩子喜歡坐船', '—', '2–3 小時', '穆拉諾島（玻璃）', '時間不夠就跳過', '戶外') });
  AR('it-como-lake', '科莫湖', 'it-lombardia', 45.9870, 9.2610, ['tourist_district'], { en: 'Lake Como', aliases: ['Lago di Como'],
    guide: G('湖區', '湖邊小鎮之間坐船移動', '慢旅行、親子', '全天', '米蘭中央車站火車約 1 小時到瓦倫納或科莫', 'Varenna-Esino／Como S. Giovanni', ['貝拉吉奧', '瓦倫納', '科莫－布魯納特纜車'], '絲綢（科莫）', '湖邊餐廳', '坐船、纜車都很適合孩子', '晚上小鎮安靜', '1–2 晚', '多洛米蒂（自駕或包車約 4 小時）或米蘭', '下雨時改坐船看湖，不爬坡', '少') });
  AR('it-dolomiti-gardena', '加爾代納谷', 'it-ortisei', 46.5747, 11.6713, ['tourist_district'], { en: 'Val Gardena', aliases: ['Dolomites', '多洛米蒂', 'Seceda'],
    guide: G('山區', '纜車上高山草原，步道平緩', '親子自然', '夏季上午（下午常有雷陣雨）', '包車或當地團；鎮內有巴士', '—', ['Seceda 纜車', '阿爾卑斯高原（Alpe di Siusi）'], '木雕', '山屋午餐', '高山草原、牛羊、步道，孩子很喜歡', '小鎮安靜', '2–3 晚', '科爾蒂納（布拉耶斯湖）', '天氣差時只坐纜車到中站或改博物館', '天氣影響很大') });
  P('it-mi-duomo-c', '米蘭大教堂', 'landmark', 'it-mi-duomo', 45.4641, 9.1919, e('Duomo di Milano'));
  P('it-mi-galleria', '艾曼紐二世迴廊', 'shopping_street', 'it-mi-duomo', 45.4656, 9.1900, e('Galleria Vittorio Emanuele II'));
  P('it-mi-sforza', '斯福爾扎城堡', 'castle', 'it-mi-brera', 45.4705, 9.1793, e('Castello Sforzesco'));
  P('it-mi-cenacolo', '最後的晚餐（恩寵聖母教堂）', 'museum', 'it-milan', 45.4659, 9.1709, e('Il Cenacolo', { desc: '需提早預約時段。' }));
  P('it-mi-centrale-st', '米蘭中央車站', 'station', 'it-mi-centrale', 45.4860, 9.2040, e('Milano Centrale'));
  P('it-mxp', '米蘭馬爾彭薩機場', 'airport', 'it-milan', 45.6301, 8.7255, e('Milan Malpensa Airport', { aliases: ['MXP'] }));
  P('it-ve-basilica', '聖馬可大教堂', 'landmark', 'it-ve-sanmarco', 45.4345, 12.3397, e("Basilica di San Marco"));
  P('it-ve-doge', '總督宮', 'museum', 'it-ve-sanmarco', 45.4337, 12.3404, e("Palazzo Ducale"));
  P('it-ve-rialtobridge', '里阿爾托橋', 'landmark', 'it-ve-rialto', 45.4380, 12.3358, e('Ponte di Rialto'));
  P('it-ve-station', '威尼斯聖露西亞車站', 'station', 'it-venice', 45.4410, 12.3210, e('Venezia Santa Lucia'));
  P('it-vce', '威尼斯馬可波羅機場', 'airport', 'it-venice', 45.5053, 12.3519, e('Venice Marco Polo Airport', { aliases: ['VCE'] }));
  P('it-vr-arena', '維洛納圓形競技場', 'landmark', 'it-verona', 45.4390, 10.9944, e('Arena di Verona'));
  P('it-como-brunate', '科莫－布魯納特纜車', 'attraction', 'it-como', 45.8140, 9.0890, e('Funicolare Como–Brunate', { keywords: ['親子'] }));
  P('it-seceda', 'Seceda 纜車', 'nature', 'it-dolomiti-gardena', 46.5790, 11.6740, Object.assign(e('Seceda Cable Car', { keywords: ['自然', '纜車'] }), LO));
  P('it-braies', '布拉耶斯湖', 'nature', 'it-cortina', 46.6946, 12.0857, Object.assign(e('Lago di Braies', { desc: '夏季旺季開車進入需預約（以當地公告為準）。' }), R));

  /* ════════ 葡萄牙（新國家資料；2036 彈性） ════════ */
  CT('pt-lisbon', '里斯本', 'PT', 38.7223, -9.1393, { en: 'Lisbon', local: 'Lisboa' }); CT('pt-sintra', '辛特拉', 'PT', 38.8029, -9.3817, { en: 'Sintra' });
  CT('pt-porto', '波爾圖', 'PT', 41.1579, -8.6291, { en: 'Porto' });
  AR('pt-li-baixa', '下城・希亞多', 'pt-lisbon', 38.7110, -9.1400, ['shopping', 'food'], { en: 'Baixa / Chiado',
    guide: G('市中心', '商業廣場、購物街、老咖啡館', '住宿、購物', '全天', '地鐵藍／綠線', 'Baixa-Chiado', ['商業廣場', '聖胡斯塔升降機'], '購物街 Rua Augusta', '蛋塔、咖啡館', '坡道多，推車辛苦', '晚上餐廳', '半天', '阿爾法瑪（坐 28 號電車）', '—', '有商店可躲雨') });
  AR('pt-li-alfama', '阿爾法瑪', 'pt-lisbon', 38.7115, -9.1300, ['culture'], { en: 'Alfama',
    guide: G('老城', '小巷、觀景台、法朵', '散步、拍照', '上午或傍晚', '28 號電車', '—', ['聖喬治城堡', '觀景台'], '磁磚小物', '沙丁魚、法朵晚餐', '坡道與階梯多，幼兒要背', '法朵晚餐', '2 小時', '下城', '腿累就坐電車看就好', '戶外') });
  AR('pt-li-belem', '貝倫區', 'pt-lisbon', 38.6970, -9.2060, ['culture'], { en: 'Belém',
    guide: G('地標區', '貝倫塔、熱羅尼莫斯修道院、蛋塔老店', '文化、親子', '上午', '電車 15E 或火車', 'Belém', ['貝倫塔', '熱羅尼莫斯修道院'], '—', '貝倫蛋塔老店', '河岸草地', '—', '半天', '回下城', '—', '修道院室內') });
  AR('pt-li-oriente', '萬國博覽會園區', 'pt-lisbon', 38.7680, -9.0940, ['tourist_district', 'shopping'], { en: 'Parque das Nações',
    guide: G('現代水岸', '海洋館、纜車、商場', '親子、雨天', '全天', '地鐵紅線', 'Oriente', ['里斯本海洋館', '河岸纜車'], 'Vasco da Gama 商場', '商場餐廳', '海洋館是親子首選', '—', '半天', '回市區', '—', '海洋館、商場室內') });
  AR('pt-po-ribeira', '河岸區', 'pt-porto', 41.1406, -8.6131, ['food', 'culture'], { en: 'Ribeira',
    guide: G('河岸老城', '杜羅河、鐵橋、酒窖', '散步、晚餐', '傍晚', '步行或地鐵', 'São Bento', ['路易一世鐵橋', '加亞新城酒窖'], '—', '河岸餐廳', '河上遊船', '鐵橋夜景', '半天', '書店與聖本篤車站', '—', '戶外') });
  P('pt-oceanario', '里斯本海洋館', 'aquarium', 'pt-li-oriente', 38.7635, -9.0937, e('Oceanário de Lisboa', { keywords: ['親子', '雨天'] }));
  P('pt-belemtower', '貝倫塔', 'landmark', 'pt-li-belem', 38.6916, -9.2160, e('Torre de Belém'));
  P('pt-jeronimos', '熱羅尼莫斯修道院', 'landmark', 'pt-li-belem', 38.6979, -9.2068, e('Mosteiro dos Jerónimos'));
  P('pt-lis', '里斯本機場', 'airport', 'pt-lisbon', 38.7742, -9.1342, e('Lisbon Airport', { aliases: ['LIS'] }));
  P('pt-pena', '佩納宮', 'castle', 'pt-sintra', 38.7876, -9.3906, e('Palácio da Pena'));
  P('pt-lello', '萊羅書店', 'attraction', 'pt-porto', 41.1469, -8.6149, e('Livraria Lello', { desc: '需購票入場。' }));
  P('pt-luis', '路易一世鐵橋', 'landmark', 'pt-po-ribeira', 41.1400, -8.6094, e('Ponte Luís I'));
  P('pt-opo', '波爾圖機場', 'airport', 'pt-porto', 41.2481, -8.6814, e('Porto Airport', { aliases: ['OPO'] }));

  D.POIS.push(...out);
  const acc = (x) => (x === 'exact' ? 'exact' : x === 'representative' ? 'representative' : 'approximate');
  for (const p of out) p.coordinateAccuracy = acc(p.precision);
  for (const n of D.geo) if (!n.coordinateAccuracy) n.coordinateAccuracy = acc(n.locationPrecision);
  D.POIS_ADDED_3 = out.length;
})(typeof globalThis !== 'undefined' ? globalThis : window);
