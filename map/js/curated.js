/* 我的旅行地圖 — 精選地點資料庫（curated places）
 * 景點、市場、街道、百貨、車站、機場、餐廳……每一筆都是獨立地點，有自己的座標，不再是「商圈的別名」。
 * 商圈（type: business_district）≠ 景點（attraction）≠ 街道（street）≠ 市場（market）≠ 餐廳（restaurant）。
 * 座標與地址：由公開的知名地點資訊整理（建置時人工整理，非即時 API），confidence 一律標 medium（待以官方資料逐筆查證）；
 *   大範圍地點（皇居、長城、公園）用代表位置（precision: representative），不寫成精確門牌。
 *   不確定的地址留空，不虛構。
 */
(function (root) {
  const D = root.TM_DEFAULTS; if (!D) return;
  const NOW = '2026-11-08';
  const CAT = { attraction: 'sight', temple: 'sight', shrine: 'sight', street: 'sight', landmark: 'sight', park: 'sight', museum: 'sight', observation: 'sight', castle: 'sight', nature: 'sight',
    aquarium: 'exp', theme_park: 'exp', market: 'food', restaurant: 'food', cafe: 'food', mall: 'shop', department_store: 'shop', shopping_street: 'shop', outlet: 'shop', station: 'move', airport: 'move', pier: 'move', hotel: 'stay' };
  const SUB = { temple: '神社／寺廟', shrine: '神社／寺廟', museum: '博物館', park: '公園', observation: '展望台', street: '街區', nature: '自然景觀', castle: '文化景點', landmark: '文化景點', market: '市場', restaurant: '餐廳', cafe: '咖啡', mall: '商場', department_store: '百貨', shopping_street: '其他', outlet: 'Outlet', station: '車站', airport: '機場', pier: '渡輪', aquarium: '動物園／水族館', theme_park: '遊樂園' };
  const TYPE_LABEL = { attraction: '景點', temple: '寺院', shrine: '神社', street: '街道', landmark: '地標', park: '公園', museum: '博物館', observation: '展望台', castle: '城郭／古蹟', nature: '自然景觀', aquarium: '水族館', theme_park: '主題樂園', market: '市場', restaurant: '餐廳', cafe: '咖啡', mall: '購物中心', department_store: '百貨', shopping_street: '商店街', outlet: 'Outlet', station: '車站', airport: '機場', pier: '碼頭', hotel: '住宿' };
  /** P(id, 名稱, 類型, 上層地區 id, 緯度, 經度, 其他) */
  const P = (id, name, type, parent, lat, lng, x) => Object.assign({ id: 'poi-' + id, name, type, category: CAT[type] || 'sight', sub: SUB[type] || null, parent, lat, lng, address: '', addressLang: null,
    aliases: [], keywords: [], desc: '', recommended: false, popular: true, precision: 'exact', confidence: 'medium',
    source: '我的旅行地圖精選資料（知名地點公開資訊整理）', sourceDate: NOW, createdAt: NOW, updatedAt: NOW, isBuiltIn: true }, x || {});
  const ja = (local, kana, en, address) => ({ local, kana, en, address: address || '', addressLang: address ? 'ja' : null });
  const zh = (en, address) => ({ en, address: address || '', addressLang: address ? 'zh-TW' : null });
  const L = (local, en, address, lang) => ({ local, en, address: address || '', addressLang: address ? lang : null });
  const R = { precision: 'representative' };

  /* 補上精選資料需要的商圈／區域（spec：麻布、築地、押上、福島、鶴橋、二條城周邊、岡崎、七期、市政、正興街、愛河、凹子底……） */
  const AREA = (id, name, parent, lat, lng, cats, x) => Object.assign({ id, level: 'tourism', name, parent, lat, lng, type: 'business_district', categories: cats, isPreset: true, system: true, isBuiltIn: true, locationPrecision: 'area', confidence: 'medium', source: '內建基礎資料', sourceUrl: null, verifiedAt: null, verifyStatus: 'unverified' }, x || {});
  const ADM = (id, name, parent, lat, lng, x) => Object.assign({ id, level: 'admin', name, parent, lat, lng, type: 'district', system: true, isBuiltIn: true, locationPrecision: 'approximate', confidence: 'medium', source: '內建基礎資料', sourceUrl: null, verifiedAt: null, verifyStatus: 'unverified' }, x || {});
  const areas = [
    ADM('jp-tokyo-sumida', '墨田區', 'jp-tokyo', 35.7107, 139.8015, { local: '墨田区' }),
    ADM('jp-kyoto-sakyo', '左京區', 'jp-kyoto-city', 35.0490, 135.7900, { local: '左京区' }), ADM('jp-kyoto-kita', '北區', 'jp-kyoto-city', 35.0500, 135.7480, { local: '北区' }),
    ADM('jp-kyoto-kamigyo', '上京區', 'jp-kyoto-city', 35.0290, 135.7560, { local: '上京区' }), ADM('jp-kyoto-minami', '南區', 'jp-kyoto-city', 34.9830, 135.7480, { local: '南区' }),
    ADM('jp-kyoto-ukyo', '右京區', 'jp-kyoto-city', 35.0170, 135.7000, { local: '右京区' }), ADM('jp-kyoto-fushimi', '伏見區', 'jp-kyoto-city', 34.9360, 135.7610, { local: '伏見区' }),
    ADM('jp-osaka-konohana', '此花區', 'jp-osaka-city', 34.6830, 135.4520, { local: '此花区' }), ADM('jp-osaka-minato', '港區', 'jp-osaka-city', 34.6640, 135.4610, { local: '港区' }),
    ADM('jp-osaka-sumiyoshi', '住吉區', 'jp-osaka-city', 34.6040, 135.5000, { local: '住吉区' }), ADM('jp-osaka-fukushima', '福島區', 'jp-osaka-city', 34.6930, 135.4810, { local: '福島区' }), ADM('jp-osaka-ikuno', '生野區', 'jp-osaka-city', 34.6540, 135.5340, { local: '生野区' }),
    AREA('jp-tk-azabu', '麻布', 'jp-tokyo-minato', 35.6560, 139.7360, ['food', 'culture'], { local: '麻布', aliases: ['麻布十番', '麻布台'] }),
    AREA('jp-tk-tsukiji', '築地', 'jp-tokyo-chuo', 35.6654, 139.7707, ['market', 'food'], { local: '築地' }),
    AREA('jp-tk-oshiage', '押上／晴空塔', 'jp-tokyo-sumida', 35.7101, 139.8107, ['mall_district', 'tourist_district'], { local: '押上', aliases: ['押上', '晴空塔', 'スカイツリー', 'Tokyo Solamachi'] }),
    AREA('jp-os-fukushima', '福島', 'jp-osaka-fukushima', 34.6970, 135.4860, ['food', 'nightlife'], { local: '福島' }),
    AREA('jp-os-tsuruhashi', '鶴橋', 'jp-osaka-ikuno', 34.6650, 135.5310, ['food', 'market'], { local: '鶴橋', aliases: ['鶴橋コリアタウン', '燒肉'] }),
    AREA('jp-ky-nijo', '二條城周邊', 'jp-kyoto-nakagyo', 35.0140, 135.7480, ['culture'], { local: '二条城' }),
    AREA('jp-ky-okazaki', '岡崎', 'jp-kyoto-sakyo', 35.0150, 135.7830, ['culture'], { local: '岡崎', aliases: ['平安神宮周邊', '京都市京瓷美術館'] }),
    AREA('jp-oki-airport', '那霸機場周邊', 'jp-naha', 26.2010, 127.6500, ['commercial_district'], { local: '那覇空港' }),
    AREA('jp-oki-ishigaki-c', '石垣市中心', 'jp-ishigaki', 24.3400, 124.1560, ['shopping', 'food'], { aliases: ['石垣公設市場', 'ユーグレナモール'] }),
    AREA('jp-oki-miyako-c', '宮古島市中心', 'jp-miyako', 24.8050, 125.2810, ['shopping', 'food'], { aliases: ['平良', '西里大通'] }),
    AREA('tw-tc-7th', '七期', 'tw-taichung-xitun', 24.1630, 120.6390, ['commercial_district', 'mall_district'], { aliases: ['七期重劃區', '新光三越'] }),
    AREA('tw-tc-civic', '市政商圈', 'tw-taichung-xitun', 24.1620, 120.6460, ['commercial_district'], { aliases: ['市政路', '台中市政府'] }),
    AREA('tw-tn-zhengxing', '正興街', 'tw-tn-wc', 22.9930, 120.1970, ['shopping_street', 'food', 'cafe'], { aliases: ['正興街貓'] }),
    AREA('tw-kh-loveriver', '愛河', 'tw-kh-qianjin', 22.6250, 120.2900, ['tourist_district'], { aliases: ['愛河之心', '真愛碼頭'] }),
    AREA('tw-kh-aozidi', '凹子底', 'tw-kh-zuoying', 22.6560, 120.3030, ['commercial_district'], { aliases: ['凹仔底', '凹子底森林公園'] }),
    AREA('tw-taipei-shida', '師大商圈', 'tw-taipei-daan', 25.0250, 121.5290, ['food', 'nightlife'], { aliases: ['師大夜市', '師大路'] }),
  ];
  const ids = new Set(D.geo.map((g) => g.id));
  for (const a of areas) if (!ids.has(a.id) && (ids.has(a.parent) || a.parent.length === 2)) { D.geo.push(a); ids.add(a.id); }

  const pois = [
    /* ── 京都 ── */
    P('ky-kiyomizu', '清水寺', 'temple', 'jp-ky-kiyomizu', 34.99485, 135.78504, Object.assign(ja('清水寺', 'きよみずでら', 'Kiyomizu-dera', '京都府京都市東山区清水1丁目294'), { aliases: ['清水舞台'], keywords: ['世界遺產', '紅葉', '櫻花'], desc: '懸空的「清水舞台」與音羽之瀧，京都代表性古寺。', recommended: true })),
    P('ky-yasaka', '八坂神社', 'shrine', 'jp-ky-gion', 35.00366, 135.77854, Object.assign(ja('八坂神社', 'やさかじんじゃ', 'Yasaka Shrine', '京都府京都市東山区祇園町北側625'), { aliases: ['祇園さん'], keywords: ['祇園祭'], desc: '祇園的守護神社，四條通盡頭的朱紅樓門。', recommended: true })),
    P('ky-hanamikoji', '花見小路', 'street', 'jp-ky-gion', 35.00252, 135.77513, Object.assign(ja('花見小路通', 'はなみこうじ', 'Hanamikoji Street'), { keywords: ['藝妓', '町家'], desc: '祇園石板路與町家茶屋。', precision: 'representative' })),
    P('ky-ninenzaka', '二年坂・三年坂', 'street', 'jp-ky-yasaka', 34.99815, 135.78095, Object.assign(ja('二寧坂・産寧坂', 'にねんざか・さんねんざか', 'Ninenzaka & Sannenzaka'), { aliases: ['二寧坂', '產寧坂', '二年坂', '三年坂', '清水坂'], precision: 'representative' })),
    P('ky-fushimi-inari', '伏見稻荷大社', 'shrine', 'jp-ky-fushimi', 34.96714, 135.77267, Object.assign(ja('伏見稲荷大社', 'ふしみいなりたいしゃ', 'Fushimi Inari Taisha', '京都府京都市伏見区深草藪之内町68'), { aliases: ['千本鳥居', '伏見稲荷'], recommended: true })),
    P('ky-kinkakuji', '金閣寺', 'temple', 'jp-kyoto-kita', 35.03937, 135.72924, Object.assign(ja('金閣寺（鹿苑寺）', 'きんかくじ', 'Kinkaku-ji', '京都府京都市北区金閣寺町1'), { aliases: ['鹿苑寺'], recommended: true })),
    P('ky-ginkakuji', '銀閣寺', 'temple', 'jp-kyoto-sakyo', 35.02701, 135.79822, Object.assign(ja('銀閣寺（慈照寺）', 'ぎんかくじ', 'Ginkaku-ji', '京都府京都市左京区銀閣寺町2'), { aliases: ['慈照寺'] })),
    P('ky-bamboo', '竹林小徑', 'street', 'jp-ky-arashiyama', 35.01703, 135.67133, Object.assign(ja('竹林の小径', 'ちくりんのこみち', 'Arashiyama Bamboo Grove'), { aliases: ['嵐山竹林'], precision: 'representative' })),
    P('ky-togetsukyo', '渡月橋', 'landmark', 'jp-ky-arashiyama', 35.01283, 135.67768, ja('渡月橋', 'とげつきょう', 'Togetsukyo Bridge')),
    P('ky-nijojo', '二條城', 'castle', 'jp-ky-nijo', 35.01420, 135.74817, Object.assign(ja('元離宮二条城', 'にじょうじょう', 'Nijo Castle', '京都府京都市中京区二条通堀川西入二条城町541'), { aliases: ['二条城'] })),
    P('ky-gosho', '京都御所', 'landmark', 'jp-ky-gosho', 35.02536, 135.76211, Object.assign(ja('京都御所', 'きょうとごしょ', 'Kyoto Imperial Palace'), R)),
    P('ky-heian', '平安神宮', 'shrine', 'jp-ky-okazaki', 35.01597, 135.78243, ja('平安神宮', 'へいあんじんぐう', 'Heian Shrine', '京都府京都市左京区岡崎西天王町97')),
    P('ky-nishiki', '錦市場', 'market', 'jp-ky-nishiki', 35.00500, 135.76470, Object.assign(ja('錦市場', 'にしきいちば', 'Nishiki Market'), { aliases: ['京の台所'], precision: 'representative', recommended: true })),
    P('ky-kamogawa', '鴨川', 'nature', 'jp-kyoto-city', 35.00445, 135.77150, Object.assign(ja('鴨川', 'かもがわ', 'Kamo River'), R)),
    P('ky-tetsugaku', '哲學之道', 'street', 'jp-kyoto-sakyo', 35.02200, 135.79470, Object.assign(ja('哲学の道', 'てつがくのみち', "Philosopher's Path"), R)),
    P('ky-nanzenji', '南禪寺', 'temple', 'jp-kyoto-sakyo', 35.01117, 135.79416, Object.assign(ja('南禅寺', 'なんぜんじ', 'Nanzen-ji'), { aliases: ['水路閣'] })),
    P('ky-sanjusangendo', '三十三間堂', 'temple', 'jp-kyoto-higashiyama', 34.98799, 135.77173, ja('三十三間堂', 'さんじゅうさんげんどう', 'Sanjusangen-do')),
    P('ky-toji', '東寺', 'temple', 'jp-kyoto-minami', 34.98058, 135.74779, Object.assign(ja('東寺（教王護国寺）', 'とうじ', 'To-ji', '京都府京都市南区九条町1'), { aliases: ['教王護國寺', '五重塔'] })),
    P('ky-sakagura', '伏見酒藏區', 'street', 'jp-kyoto-fushimi', 34.93225, 135.76126, Object.assign(ja('伏見の酒蔵', 'ふしみのさかぐら', 'Fushimi Sake District'), { aliases: ['月桂冠大倉記念館', '黃櫻'], precision: 'representative' })),
    P('ky-station', '京都車站', 'station', 'jp-ky-station', 34.98580, 135.75880, Object.assign(ja('京都駅', 'きょうとえき', 'Kyoto Station'), { aliases: ['京都站', 'JR京都'] })),
    P('ky-tower', '京都塔', 'observation', 'jp-ky-station', 34.98754, 135.75925, ja('京都タワー', 'きょうとたわー', 'Kyoto Tower')),
    /* ── 大阪 ── */
    P('os-castle', '大阪城', 'castle', 'jp-os-castle', 34.68731, 135.52620, Object.assign(ja('大阪城天守閣', 'おおさかじょう', 'Osaka Castle', '大阪府大阪市中央区大阪城1-1'), { aliases: ['大阪城天守閣'], recommended: true })),
    P('os-glico', '道頓堀固力果看板', 'landmark', 'jp-os-dotonbori', 34.66867, 135.50128, Object.assign(ja('グリコサイン', 'ぐりこ', 'Glico Running Man Sign'), { aliases: ['固力果跑跑人', 'Glico', '戎橋'] })),
    P('os-tsutenkaku', '通天閣', 'observation', 'jp-os-shinsekai', 34.65249, 135.50633, ja('通天閣', 'つうてんかく', 'Tsutenkaku', '大阪府大阪市浪速区恵美須東1-18-6')),
    P('os-kuromon', '黑門市場', 'market', 'jp-os-kuromon', 34.66576, 135.50638, Object.assign(ja('黒門市場', 'くろもんいちば', 'Kuromon Market'), R)),
    P('os-harukas', '阿倍野HARUKAS', 'observation', 'jp-os-abeno', 34.64594, 135.51357, Object.assign(ja('あべのハルカス', 'あべのはるかす', 'Abeno Harukas', '大阪府大阪市阿倍野区阿倍野筋1-1-43'), { aliases: ['Abeno Harukas', 'HARUKAS 300', '阿倍野 HARUKAS'] })),
    P('os-kaiyukan', '海遊館', 'aquarium', 'jp-osaka-minato', 34.65454, 135.42898, Object.assign(ja('海遊館', 'かいゆうかん', 'Osaka Aquarium Kaiyukan', '大阪府大阪市港区海岸通1-1-10'), { recommended: true })),
    P('os-usj', '日本環球影城', 'theme_park', 'jp-osaka-konohana', 34.66563, 135.43238, Object.assign(ja('ユニバーサル・スタジオ・ジャパン', 'ゆにばーさる', 'Universal Studios Japan', '大阪府大阪市此花区桜島2-1-33'), { aliases: ['USJ', '環球影城'], recommended: true })),
    P('os-shitennoji', '四天王寺', 'temple', 'jp-osaka-tennoji', 34.65410, 135.51630, ja('四天王寺', 'してんのうじ', 'Shitenno-ji')),
    P('os-sumiyoshi', '住吉大社', 'shrine', 'jp-osaka-sumiyoshi', 34.61252, 135.49329, ja('住吉大社', 'すみよしたいしゃ', 'Sumiyoshi Taisha')),
    P('os-station', '大阪車站', 'station', 'jp-os-umeda', 34.70250, 135.49590, Object.assign(ja('大阪駅', 'おおさかえき', 'Osaka Station'), { aliases: ['大阪站', 'JR大阪'] })),
    P('os-sky', '梅田藍天大廈', 'observation', 'jp-os-umeda', 34.70530, 135.49050, Object.assign(ja('梅田スカイビル', 'うめだすかいびる', 'Umeda Sky Building'), { aliases: ['空中庭園展望台'] })),
    P('os-nakanoshima', '中之島公園', 'park', 'jp-os-nakanoshima', 34.69220, 135.50660, Object.assign(ja('中之島公園', 'なかのしまこうえん', 'Nakanoshima Park'), R)),
    P('os-551', '551蓬萊 本店', 'restaurant', 'jp-os-namba', 34.66570, 135.50190, Object.assign(ja('551蓬莱 本店', 'ごーごーいちほうらい', '551 Horai Main Store', '大阪府大阪市中央区難波3-6-3'), { aliases: ['551', '蓬萊肉包'], keywords: ['豚まん', '肉包'], sub: '小吃', popular: true })),
    P('os-kix', '關西國際機場', 'airport', 'jp-osaka', 34.43200, 135.23040, Object.assign(ja('関西国際空港', 'かんさいこくさいくうこう', 'Kansai International Airport'), { aliases: ['KIX', '關西機場'] })),
    /* ── 奈良 ── */
    P('nr-todaiji', '東大寺', 'temple', 'jp-nara-city', 34.68900, 135.83980, Object.assign(ja('東大寺', 'とうだいじ', 'Todai-ji'), { aliases: ['奈良大佛'], recommended: true })),
    P('nr-park', '奈良公園', 'park', 'jp-nara-city', 34.68500, 135.84300, Object.assign(ja('奈良公園', 'ならこうえん', 'Nara Park'), { aliases: ['奈良鹿'], precision: 'representative' })),
    /* ── 東京 ── */
    P('tk-tower', '東京鐵塔', 'observation', 'jp-tokyo-minato', 35.65858, 139.74543, Object.assign(ja('東京タワー', 'とうきょうたわー', 'Tokyo Tower', '東京都港区芝公園4-2-8'), { recommended: true })),
    P('tk-skytree', '東京晴空塔', 'observation', 'jp-tk-oshiage', 35.71006, 139.81070, Object.assign(ja('東京スカイツリー', 'とうきょうすかいつりー', 'Tokyo Skytree', '東京都墨田区押上1-1-2'), { aliases: ['晴空塔', 'Skytree'], recommended: true })),
    P('tk-sensoji', '淺草寺', 'temple', 'jp-tokyo-asakusa', 35.71476, 139.79664, Object.assign(ja('浅草寺', 'せんそうじ', 'Senso-ji', '東京都台東区浅草2-3-1'), { recommended: true })),
    P('tk-kaminarimon', '雷門', 'landmark', 'jp-tokyo-asakusa', 35.71110, 139.79630, ja('雷門', 'かみなりもん', 'Kaminarimon')),
    P('tk-meiji', '明治神宮', 'shrine', 'jp-tokyo-shibuya', 35.67640, 139.69933, Object.assign(ja('明治神宮', 'めいじじんぐう', 'Meiji Jingu', '東京都渋谷区代々木神園町1-1'), { recommended: true })),
    P('tk-scramble', '澀谷十字路口', 'landmark', 'jp-tokyo-shibuya-t', 35.65950, 139.70050, Object.assign(ja('渋谷スクランブル交差点', 'しぶやすくらんぶる', 'Shibuya Scramble Crossing'), { aliases: ['八公', '忠犬八公'] })),
    P('tk-shibuya-sky', 'SHIBUYA SKY', 'observation', 'jp-tokyo-shibuya-t', 35.65840, 139.70220, Object.assign(ja('SHIBUYA SKY', 'しぶやすかい', 'Shibuya Sky'), { aliases: ['澀谷SKY', 'Shibuya Scramble Square'] })),
    P('tk-takeshita', '竹下通', 'shopping_street', 'jp-tk-takeshita', 35.67160, 139.70460, Object.assign(ja('竹下通り', 'たけしたどおり', 'Takeshita Street'), R)),
    P('tk-gyoen', '新宿御苑', 'park', 'jp-tokyo-shinjuku', 35.68518, 139.71005, Object.assign(ja('新宿御苑', 'しんじゅくぎょえん', 'Shinjuku Gyoen'), R)),
    P('tk-kokyo', '皇居', 'landmark', 'jp-tokyo-chiyoda', 35.68518, 139.75280, Object.assign(ja('皇居', 'こうきょ', 'Imperial Palace'), { aliases: ['二重橋', '皇居東御苑'], precision: 'representative' })),
    P('tk-tsukiji', '築地場外市場', 'market', 'jp-tk-tsukiji', 35.66541, 139.77060, Object.assign(ja('築地場外市場', 'つきじじょうがいしじょう', 'Tsukiji Outer Market'), R)),
    P('tk-ueno-park', '上野公園', 'park', 'jp-tokyo-ueno', 35.71480, 139.77340, Object.assign(ja('上野恩賜公園', 'うえのこうえん', 'Ueno Park'), { aliases: ['上野恩賜公園'], precision: 'representative' })),
    P('tk-teamlab', 'teamLab Planets', 'museum', 'jp-tk-toyosu', 35.64910, 139.78970, Object.assign(ja('チームラボプラネッツ', 'ちーむらぼ', 'teamLab Planets TOKYO', '東京都江東区豊洲6-1-16'), { aliases: ['teamLab', 'チームラボ'] })),
    P('tk-station', '東京車站', 'station', 'jp-tk-station', 35.68124, 139.76712, Object.assign(ja('東京駅', 'とうきょうえき', 'Tokyo Station'), { aliases: ['東京站', '丸之內駅舍'] })),
    P('tk-roppongi-hills', '六本木Hills', 'mall', 'jp-tk-roppongi', 35.66050, 139.72920, Object.assign(ja('六本木ヒルズ', 'ろっぽんぎひるず', 'Roppongi Hills'), { aliases: ['森美術館', 'Tokyo City View'] })),
    P('tk-azabudai', '麻布台Hills', 'mall', 'jp-tk-azabu', 35.66030, 139.74030, Object.assign(ja('麻布台ヒルズ', 'あざぶだいひるず', 'Azabudai Hills'), { aliases: ['麻布台 Hills', 'teamLab Borderless'] })),
    P('tk-disneyland', '東京迪士尼樂園', 'theme_park', 'jp-tk-disney', 35.63291, 139.88039, Object.assign(ja('東京ディズニーランド', 'とうきょうでぃずにーらんど', 'Tokyo Disneyland', '千葉県浦安市舞浜1-1'), { aliases: ['Tokyo Disneyland', '東京ディズニーランド', 'TDL', '迪士尼樂園'], desc: '位於千葉縣浦安市（行政上不屬於東京都）。', recommended: true })),
    P('tk-disneysea', '東京迪士尼海洋', 'theme_park', 'jp-tk-disney', 35.62670, 139.88500, Object.assign(ja('東京ディズニーシー', 'とうきょうでぃずにーしー', 'Tokyo DisneySea'), { aliases: ['TDS', 'DisneySea'] })),
    P('tk-haneda', '羽田機場', 'airport', 'jp-tokyo', 35.54940, 139.77980, Object.assign(ja('羽田空港', 'はねだくうこう', 'Haneda Airport'), { aliases: ['HND', '東京國際機場'] })),
    P('tk-narita', '成田機場', 'airport', 'jp-tokyo', 35.77200, 140.39290, Object.assign(ja('成田国際空港', 'なりたくうこう', 'Narita Airport'), { aliases: ['NRT'], desc: '位於千葉縣成田市。' })),
    /* ── 沖繩 ── */
    P('oki-shuri', '首里城', 'castle', 'jp-oki-shuri', 26.21700, 127.71940, Object.assign(ja('首里城公園', 'しゅりじょう', 'Shuri Castle', '沖縄県那覇市首里金城町1-2'), { recommended: true })),
    P('oki-kokusai', '國際通', 'shopping_street', 'jp-naha-kokusai', 26.21510, 127.68950, Object.assign(ja('国際通り', 'こくさいどおり', 'Kokusai-dori'), R)),
    P('oki-makishi-market', '第一牧志公設市場', 'market', 'jp-naha-makishi', 26.21460, 127.69050, Object.assign(ja('第一牧志公設市場', 'まきしこうせついちば', 'Makishi Public Market'), { aliases: ['牧志公設市場', '牧志市場'] })),
    P('oki-umikaji', '瀨長島 Umikaji Terrace', 'mall', 'jp-oki-senaga', 26.17580, 127.64200, Object.assign(ja('瀬長島ウミカジテラス', 'うみかじてらす', 'Senagajima Umikaji Terrace'), { aliases: ['瀨長島', 'ウミカジテラス'] })),
    P('oki-kouri-bridge', '古宇利大橋', 'landmark', 'jp-oki-kouri', 26.69510, 128.00740, ja('古宇利大橋', 'こうりおおはし', 'Kouri Bridge')),
    P('oki-churaumi', '沖繩美麗海水族館', 'aquarium', 'jp-motobu', 26.69440, 127.87800, Object.assign(ja('沖縄美ら海水族館', 'ちゅらうみ', 'Okinawa Churaumi Aquarium', '沖縄県国頭郡本部町石川424'), { aliases: ['美麗海水族館', '美ら海', 'Churaumi'], recommended: true })),
    P('oki-world', '沖繩世界・玉泉洞', 'theme_park', 'jp-okinawa', 26.14090, 127.75000, Object.assign(ja('おきなわワールド 玉泉洞', 'ぎょくせんどう', 'Okinawa World / Gyokusendo Cave'), { aliases: ['沖繩世界', '玉泉洞', 'おきなわワールド'], desc: '位於南城市。' })),
    P('oki-manzamo', '萬座毛', 'nature', 'jp-onna', 26.50480, 127.85030, Object.assign(ja('万座毛', 'まんざもう', 'Cape Manzamo'), { aliases: ['万座毛', '象鼻岩'] })),
    P('oki-blue-cave', '青之洞窟', 'nature', 'jp-onna', 26.44140, 127.77320, Object.assign(ja('青の洞窟（真栄田岬）', 'あおのどうくつ', 'Blue Cave (Cape Maeda)'), { aliases: ['真榮田岬', '青の洞窟'] })),
    P('oki-pineapple', '名護鳳梨園', 'theme_park', 'jp-nago', 26.61870, 127.97260, Object.assign(ja('ナゴパイナップルパーク', 'なごぱいなっぷるぱーく', 'Nago Pineapple Park'), { aliases: ['鳳梨公園', 'Pineapple Park'] })),
    P('oki-kids', '沖繩兒童王國', 'theme_park', 'jp-okinawa-city', 26.33540, 127.80390, Object.assign(ja('沖縄こどもの国', 'おきなわこどものくに', 'Okinawa Zoo & Museum', '沖縄県沖縄市胡屋5-7-1'), { aliases: ['沖縄こどもの国', '沖繩動物園'] })),
    P('oki-dmm', 'DMM Kariyushi 水族館', 'aquarium', 'jp-tomigusuku', 26.15910, 127.65880, Object.assign(ja('DMMかりゆし水族館', 'かりゆしすいぞくかん', 'DMM Kariyushi Aquarium'), { aliases: ['かりゆし水族館', 'iias 水族館'] })),
    P('oki-oka', '那霸機場', 'airport', 'jp-oki-airport', 26.20640, 127.64650, Object.assign(ja('那覇空港', 'なはくうこう', 'Naha Airport'), { aliases: ['OKA', '那覇空港'] })),
    /* ── 北海道・九州 ── */
    P('hk-otaru-canal', '小樽運河', 'landmark', 'jp-otaru-sakaimachi', 43.19920, 141.00230, ja('小樽運河', 'おたるうんが', 'Otaru Canal')),
    P('hk-goryokaku', '五稜郭', 'castle', 'jp-hakodate', 41.79690, 140.75700, ja('五稜郭公園', 'ごりょうかく', 'Goryokaku')),
    P('hk-hakodateyama', '函館山', 'observation', 'jp-hakodate', 41.75940, 140.70440, Object.assign(ja('函館山', 'はこだてやま', 'Mount Hakodate'), { aliases: ['函館夜景'] })),
    P('hk-cts', '新千歲機場', 'airport', 'jp-cts', 42.77520, 141.69230, ja('新千歳空港', 'しんちとせくうこう', 'New Chitose Airport')),
    P('fk-dazaifu', '太宰府天滿宮', 'shrine', 'jp-fk-dazaifu', 33.52140, 130.53490, ja('太宰府天満宮', 'だざいふてんまんぐう', 'Dazaifu Tenmangu')),
    P('km-castle', '熊本城', 'castle', 'jp-km-center', 32.80620, 130.70580, ja('熊本城', 'くまもとじょう', 'Kumamoto Castle')),
    /* ── 台灣 ── */
    P('tp-101', '台北101', 'observation', 'tw-taipei-xinyi-sq', 25.03396, 121.56447, Object.assign(zh('Taipei 101', '台北市信義區信義路五段7號'), { aliases: ['101', '台北101觀景台'], recommended: true })),
    P('tp-cks', '中正紀念堂', 'landmark', 'tw-taipei-zhongzheng', 25.03465, 121.52176, zh('Chiang Kai-shek Memorial Hall', '台北市中正區中山南路21號')),
    P('tp-npm', '國立故宮博物院', 'museum', 'tw-taipei-shilin', 25.10236, 121.54849, Object.assign(zh('National Palace Museum', '台北市士林區至善路二段221號'), { aliases: ['故宮', '故宮博物院'], recommended: true })),
    P('tp-longshan', '艋舺龍山寺', 'temple', 'tw-taipei-wanhua', 25.03716, 121.49992, Object.assign(zh('Longshan Temple', '台北市萬華區廣州街211號'), { aliases: ['龍山寺'] })),
    P('tp-redhouse', '西門紅樓', 'landmark', 'tw-taipei-ximending', 25.04214, 121.50686, zh('The Red House', '台北市萬華區成都路10號')),
    P('tp-elephant', '象山', 'nature', 'tw-taipei-xinyi', 25.02715, 121.57650, Object.assign(zh('Elephant Mountain'), { aliases: ['象山步道'] })),
    P('tp-huashan', '華山1914文化創意產業園區', 'museum', 'tw-taipei-zhongzheng', 25.04412, 121.52941, Object.assign(zh('Huashan 1914 Creative Park', '台北市中正區八德路一段1號'), { aliases: ['華山文創', '華山'] })),
    P('tp-songshan-cp', '松山文創園區', 'museum', 'tw-taipei-songshan-sq', 25.04387, 121.56060, Object.assign(zh('Songshan Cultural and Creative Park', '台北市信義區光復南路133號'), { aliases: ['松菸'] })),
    P('tp-ningxia', '寧夏夜市', 'market', 'tw-taipei-datong', 25.05605, 121.51540, zh('Ningxia Night Market')),
    P('tp-dintaifung', '鼎泰豐 信義店', 'restaurant', 'tw-taipei-yongkang', 25.03340, 121.53000, Object.assign(zh("Din Tai Fung Xinyi", '台北市大安區信義路二段194號'), { aliases: ['鼎泰豐', 'Din Tai Fung'], keywords: ['小籠包'], sub: '餐廳' })),
    P('tp-ahzong', '阿宗麵線 西門店', 'restaurant', 'tw-taipei-ximending', 25.04330, 121.50760, Object.assign(zh('Ay-Chung Flour-Rice Noodle', '台北市萬華區峨眉街8-1號'), { aliases: ['阿宗麵線'], sub: '小吃' })),
    P('tp-tpe', '桃園國際機場', 'airport', 'tw-taoyuan~大園區', 25.07970, 121.23420, Object.assign(zh('Taoyuan International Airport'), { aliases: ['TPE', '桃機'] })),
    P('nt-shifen', '十分老街', 'shopping_street', 'tw-newtaipei~平溪區', 25.04140, 121.77450, Object.assign(zh('Shifen Old Street'), { aliases: ['十分', '放天燈'] })),
    P('nt-yehliu', '野柳地質公園', 'nature', 'tw-newtaipei~萬里區', 25.20640, 121.69050, Object.assign(zh('Yehliu Geopark'), { aliases: ['女王頭'] })),
    P('nt-fisherman', '淡水漁人碼頭', 'pier', 'tw-nt-tamsui', 25.18310, 121.41090, Object.assign(zh("Fisherman's Wharf"), { aliases: ['情人橋', '漁人碼頭'] })),
    P('tc-miyahara', '宮原眼科', 'shop', 'tw-taichung-central', 24.13790, 120.68350, Object.assign(zh('Miyahara', '台中市中區中山路20號'), { type: 'cafe', category: 'food', sub: '甜點', aliases: ['宮原'] })),
    P('tc-opera', '臺中國家歌劇院', 'landmark', 'tw-tc-7th', 24.16270, 120.64000, Object.assign(zh('National Taichung Theater', '台中市西屯區惠來路二段101號'), { aliases: ['台中歌劇院', '國家歌劇院'] })),
    P('tc-rainbow', '彩虹眷村', 'attraction', 'tw-taichung-nantun', 24.13370, 120.60950, zh('Rainbow Village')),
    P('tc-gaomei', '高美濕地', 'nature', 'tw-taichung-qingshui', 24.31190, 120.54980, zh('Gaomei Wetlands')),
    P('tc-chunshuitang', '春水堂 四維創始店', 'cafe', 'tw-taichung-west', 24.14670, 120.66470, Object.assign(zh('Chun Shui Tang', '台中市西區四維街30號'), { aliases: ['春水堂'], keywords: ['珍珠奶茶'], sub: '飲料' })),
    P('tc-market2', '台中第二市場', 'market', 'tw-taichung-central', 24.14230, 120.67960, Object.assign(zh('Taichung Second Market', '台中市中區三民路二段87號'), { aliases: ['第二市場'] })),
    P('tc-park', '台中公園', 'park', 'tw-taichung-north', 24.14470, 120.68410, Object.assign(zh('Taichung Park'), { aliases: ['湖心亭'] })),
    P('tc-luce', '東海大學路思義教堂', 'landmark', 'tw-tc-tunghai', 24.17950, 120.60110, Object.assign(zh('Luce Memorial Chapel'), { aliases: ['路思義教堂'] })),
    P('tn-chihkan', '赤崁樓', 'landmark', 'tw-tn-chihkan', 22.99750, 120.20260, zh('Chihkan Tower', '台南市中西區民族路二段212號')),
    P('tn-anping', '安平古堡', 'castle', 'tw-tn-anping-sq', 23.00150, 120.16060, Object.assign(zh('Anping Old Fort', '台南市安平區國勝路82號'), { aliases: ['熱蘭遮城'] })),
    P('tn-hayashi', '林百貨', 'department_store', 'tw-tn-zhongzheng', 22.99210, 120.20290, zh('Hayashi Department Store', '台南市中西區忠義路二段63號')),
    P('tn-confucius', '台南孔廟', 'temple', 'tw-tn-confucius', 22.99060, 120.20420, Object.assign(zh('Tainan Confucius Temple', '台南市中西區南門路2號'), { aliases: ['孔廟', '全臺首學'] })),
    P('tn-chimei', '奇美博物館', 'museum', 'tw-tainan~仁德區', 22.93470, 120.22610, zh('Chimei Museum', '台南市仁德區文華路二段66號')),
    P('kh-lotus', '蓮池潭', 'nature', 'tw-kh-zuoying', 22.68160, 120.29470, Object.assign(zh('Lotus Pond'), { aliases: ['龍虎塔'] })),
    P('kh-fgs', '佛光山佛陀紀念館', 'temple', 'tw-kh-dashu', 22.75930, 120.44010, Object.assign(zh('Fo Guang Shan Buddha Museum'), { aliases: ['佛陀紀念館', '佛光山'] })),
    P('kh-formosa', '美麗島站', 'station', 'tw-kh-formosa', 22.63130, 120.30200, Object.assign(zh('Formosa Boulevard Station'), { aliases: ['光之穹頂'] })),
    P('kh-85', '高雄85大樓', 'landmark', 'tw-kh-lingya', 22.61190, 120.30000, Object.assign(zh('Tuntex Sky Tower'), { aliases: ['85大樓'] })),
    P('hl-qingshui', '清水斷崖', 'nature', 'tw-hualien~秀林鄉', 24.21390, 121.68870, zh('Qingshui Cliff')),
    P('cy-alishan', '阿里山國家森林遊樂區', 'nature', 'tw-chiayi-county~阿里山鄉', 23.51040, 120.80410, Object.assign(zh('Alishan National Forest Recreation Area'), { aliases: ['阿里山'], precision: 'representative' })),
    /* ── 韓國 ── */
    P('sl-ntower', 'N首爾塔', 'observation', 'kr-seoul-yongsan', 37.55117, 126.98823, Object.assign(L('N서울타워', 'N Seoul Tower'), { aliases: ['南山塔', '首爾塔'] })),
    P('sl-gyeongbok', '景福宮', 'castle', 'kr-sl-gyeongbok', 37.57960, 126.97700, Object.assign(L('경복궁', 'Gyeongbokgung Palace'), { recommended: true })),
    P('sl-lotteworld', '樂天世界', 'theme_park', 'kr-sl-jamsil', 37.51110, 127.09810, Object.assign(L('롯데월드', 'Lotte World'), { aliases: ['Lotte World'] })),
    P('sl-ddp', '東大門設計廣場', 'landmark', 'kr-sl-dongdaemun', 37.56680, 127.00900, Object.assign(L('동대문디자인플라자', 'Dongdaemun Design Plaza'), { aliases: ['DDP'] })),
    P('sl-gwangjang', '廣藏市場', 'market', 'kr-sl-jongno', 37.57000, 126.99950, Object.assign(L('광장시장', 'Gwangjang Market'), { aliases: ['廣藏'] })),
    P('sl-icn', '仁川國際機場', 'airport', 'kr-incheon', 37.46020, 126.44070, Object.assign(L('인천국제공항', 'Incheon International Airport'), { aliases: ['ICN'] })),
    P('bs-yonggungsa', '海東龍宮寺', 'temple', 'kr-busan', 35.18830, 129.22330, L('해동용궁사', 'Haedong Yonggungsa')),
    P('jj-seongsan', '城山日出峰', 'nature', 'kr-jj-seongsan', 33.45890, 126.94250, L('성산일출봉', 'Seongsan Ilchulbong')),
    /* ── 港澳・新加坡・東南亞 ── */
    P('hk-harbour', '維多利亞港', 'nature', 'hk-tst', 22.29350, 114.16920, Object.assign(zh('Victoria Harbour'), { aliases: ['幻彩詠香江', '星光大道'], precision: 'representative' })),
    P('hk-peak', '太平山頂', 'observation', 'hk-central', 22.27140, 114.15000, Object.assign(zh('Victoria Peak'), { aliases: ['山頂', '凌霄閣', '山頂纜車'] })),
    P('mo-ruins-poi', '大三巴牌坊', 'landmark', 'mo-ruins', 22.19740, 113.54090, zh('Ruins of St. Paul’s')),
    P('sg-mbs', '濱海灣金沙', 'landmark', 'sg-marinabay', 1.28340, 103.86070, Object.assign(L('Marina Bay Sands', 'Marina Bay Sands'), { aliases: ['金沙酒店', 'MBS'] })),
    P('sg-gardens', '濱海灣花園', 'park', 'sg-marinabay', 1.28160, 103.86360, Object.assign(L('Gardens by the Bay', 'Gardens by the Bay'), { aliases: ['超級樹'] })),
    P('sg-merlion', '魚尾獅公園', 'landmark', 'sg-marinabay', 1.28680, 103.85450, L('Merlion Park', 'Merlion Park')),
    P('sg-uss', '新加坡環球影城', 'theme_park', 'sg-sentosa', 1.25400, 103.82380, Object.assign(L('Universal Studios Singapore', 'Universal Studios Singapore'), { aliases: ['USS'] })),
    P('sg-changi', '新加坡樟宜機場', 'airport', 'sg-jewel', 1.36440, 103.99150, Object.assign(L('Changi Airport', 'Singapore Changi Airport'), { aliases: ['SIN', '樟宜'] })),
    P('bkk-palace', '大皇宮', 'landmark', 'th-bangkok', 13.75000, 100.49130, Object.assign(L('พระบรมมหาราชวัง', 'Grand Palace'), { aliases: ['玉佛寺', 'Wat Phra Kaew'] })),
    P('bkk-watpho', '臥佛寺', 'temple', 'th-bangkok', 13.74650, 100.49330, L('วัดโพธิ์', 'Wat Pho')),
    P('bkk-watarun', '鄭王廟', 'temple', 'th-bangkok', 13.74370, 100.48880, Object.assign(L('วัดอรุณ', 'Wat Arun'), { aliases: ['黎明寺'] })),
    P('cm-doi', '雙龍寺', 'temple', 'th-chiangmai', 18.80490, 98.92160, Object.assign(L('วัดพระธาตุดอยสุเทพ', 'Wat Phra That Doi Suthep'), { aliases: ['素帖寺', 'Doi Suthep'] })),
    P('dn-bana', '巴拿山', 'theme_park', 'vn-danang', 15.99500, 107.99640, Object.assign(L('Bà Nà Hills', 'Ba Na Hills'), { aliases: ['佛手橋', 'Golden Bridge', 'Cầu Vàng'] })),
    P('hcm-cathedral', '西貢紅教堂', 'landmark', 'vn-hcm-q0', 10.77980, 106.69900, Object.assign(L('Nhà thờ Đức Bà Sài Gòn', 'Saigon Notre-Dame Cathedral'), { aliases: ['紅教堂', '聖母大教堂'] })),
    P('kl-petronas', '雙子塔', 'landmark', 'my-kl-klcc', 3.15790, 101.71160, Object.assign(L('Menara Berkembar Petronas', 'Petronas Twin Towers'), { aliases: ['國油雙峰塔'] })),
    P('kl-batu', '黑風洞', 'temple', 'my-kl', 3.23790, 101.68400, L('Batu Caves', 'Batu Caves')),
    P('bali-tanahlot', '海神廟', 'temple', 'id-bali', -8.62120, 115.08680, L('Pura Tanah Lot', 'Tanah Lot Temple')),
    P('bali-ubud-market', '烏布市場', 'market', 'id-bali-3', -8.50690, 115.26260, L('Pasar Ubud', 'Ubud Art Market')),
    P('gu-twolovers', '情人崖', 'observation', 'gu-tumon', 13.52790, 144.80250, Object.assign(L("Two Lovers Point", "Two Lovers Point"), { aliases: ['戀人岬'] })),
    P('is-bluelagoon', '藍湖', 'nature', 'IS', 63.88040, -22.44950, L('Bláa lónið', 'Blue Lagoon')),
    P('is-hallgrims', '哈爾格林姆教堂', 'landmark', 'is-reykjavik', 64.14170, -21.92660, L('Hallgrímskirkja', 'Hallgrímskirkja')),
    P('sh-pearl', '東方明珠', 'observation', 'cn-sh-3', 31.23970, 121.49980, Object.assign(L('东方明珠', 'Oriental Pearl Tower'), { aliases: ['東方明珠塔'] })),
    P('bj-palace', '故宮', 'museum', 'cn-beijing', 39.91630, 116.39720, Object.assign(L('故宫博物院', 'The Palace Museum'), { aliases: ['紫禁城'], precision: 'representative' })),
    P('bj-greatwall', '八達嶺長城', 'nature', 'cn-beijing', 40.35930, 116.01980, Object.assign(L('八达岭长城', 'Badaling Great Wall'), { aliases: ['長城', '萬里長城'], precision: 'representative' })),
  ];
  /* ── 類型拆分（migration）：地區 ≠ 商圈 ≠ 夜市 ≠ 景點；原資料不刪，只拆出新的獨立項目 ── */
  const byId = Object.fromEntries(D.geo.map((g) => [g.id, g]));
  const AREA_IDS = ['jp-ky-gion', 'jp-ky-arashiyama', 'jp-ky-higashiyama', 'jp-ky-yasaka', 'jp-ky-fushimi', 'jp-ky-okazaki', 'jp-ky-nijo', 'jp-ky-gosho', 'jp-tokyo-asakusa', 'jp-tk-odaiba', 'jp-tk-azabu', 'jp-oki-shuri', 'jp-oki-kouri', 'jp-oki-sesoko', 'jp-oki-senaga', 'kr-sl-bukchon', 'kr-sl-gyeongbok', 'kr-bs-gamcheon', 'jp-hakodate-motomachi', 'tw-nt-jiufen', 'tw-nt-tamsui-st', 'tw-hl-taroko', 'tw-nt-sunmoon'];
  for (const id of AREA_IDS) if (byId[id]) Object.assign(byId[id], { type: 'area', typeLabel: '地區' });
  for (const g of D.geo) if (g.level === 'tourism' && /夜市$/.test(g.name)) Object.assign(g, { type: 'night_market', typeLabel: '夜市', categories: [...new Set(['night_market', 'food'].concat(g.categories || []))] });
  // 祇園（地區）與祇園商圈（商圈）分開
  if (byId['jp-ky-gion'] && !byId['jp-ky-gion-bd']) {
    byId['jp-ky-gion'].aliases = (byId['jp-ky-gion'].aliases || []).filter((a) => !/商圈/.test(a));
    const bd = AREA('jp-ky-gion-bd', '祇園商圈', 'jp-kyoto-higashiyama', 35.00370, 135.77380, ['shopping', 'food', 'culture'], { local: '祇園商店街', aliases: ['祇園四條', '四條通祇園', '祇園商店街'], relatedTo: ['jp-ky-gion'] });
    D.geo.push(bd); byId[bd.id] = bd; ids.add(bd.id);
  }
  // 一中商圈（商圈）與一中街夜市（夜市）分開
  if (byId['tw-tc-yizhong'] && !byId['tw-tc-yizhong-nm']) {
    Object.assign(byId['tw-tc-yizhong'], { name: '一中商圈', type: 'business_district', categories: ['shopping', 'food', 'fashion'], aliases: ['一中街商圈', '一中', '一中街'] });
    const nmk = AREA('tw-tc-yizhong-nm', '一中街夜市', 'tw-taichung-north', 24.1497, 120.6855, ['night_market', 'food'], { type: 'night_market', typeLabel: '夜市', aliases: ['一中夜市'], relatedTo: ['tw-tc-yizhong'] });
    D.geo.push(nmk); byId[nmk.id] = nmk; ids.add(nmk.id);
  }
  // 士林：士林商圈（商圈）另外存在
  if (byId['tw-taipei-shilin-nm'] && !byId['tw-taipei-shilin-bd']) { const b = AREA('tw-taipei-shilin-bd', '士林商圈', 'tw-taipei-shilin', 25.0880, 121.5250, ['shopping', 'food'], { aliases: ['劍潭', '大南路'], relatedTo: ['tw-taipei-shilin-nm'] }); D.geo.push(b); byId[b.id] = b; ids.add(b.id); }
  // 只保留上層地區存在的資料（避免孤兒）
  const ok = pois.filter((p) => ids.has(p.parent) || (p.parent.length === 2));
  // 夜市在精選地點裡也是「夜市」，不是一般市場
  for (const p of ok) if (/夜市$/.test(p.name)) { p.type = 'night_market'; p.sub = '小吃'; }
  TYPE_LABEL.night_market = '夜市'; CAT.night_market = 'food';
  // 景點不再是商圈的別名：商圈別名裡如果是獨立景點，就從別名移出（景點仍可在商圈頁的「景點與地點」找到）
  const poiNames = new Set(ok.map((p) => p.name).concat(ok.flatMap((p) => p.aliases || [])));
  for (const g of D.geo) if (g.level === 'tourism' && (g.aliases || []).length) { const keep = g.aliases.filter((a) => !poiNames.has(a)); if (keep.length !== g.aliases.length) { g.aliasesMoved = g.aliases.filter((a) => poiNames.has(a)); g.aliases = keep; } }
  D.POIS = ok; D.POI_TYPE_LABEL = TYPE_LABEL;
})(typeof globalThis !== 'undefined' ? globalThis : window);
