/* 我的旅行地圖 — 精選地點 第二批（2026-11-09）
 * 1. 查證：以維基百科（英文版）資訊框座標逐筆比對，誤差 < 100 m 的改用該座標並標 confidence: 'high'。
 * 2. 擴充：北海道、九州、東北、四國、金澤／小松、米子、首爾、釜山、濟州、大邱、上海、北京、蘇州、雲南、四川、重慶、杭州、泉州、長沙、廣州、西安、成都、廈門、
 *    富國島、峇里島、香港、澳門、會安、胡志明市、河內、馬尼拉、雅加達、長灘島、薄荷島、清萊、曼谷、芭達雅、普吉島、清邁、宿霧、萬隆、關島、馬爾地夫、冰島，以及台灣夜市。
 *    座標：知名地標依公開資訊整理（medium，待逐筆查證）；範圍大的地點標代表位置；較不確定的標 low。地址不確定就不寫。
 */
(function (root) {
  const D = root.TM_DEFAULTS; if (!D || !D.POIS) return;
  const NOW = '2026-11-09';
  const CAT = { attraction: 'sight', temple: 'sight', shrine: 'sight', street: 'sight', landmark: 'sight', park: 'sight', museum: 'sight', observation: 'sight', castle: 'sight', nature: 'sight',
    aquarium: 'exp', theme_park: 'exp', market: 'food', restaurant: 'food', cafe: 'food', mall: 'shop', department_store: 'shop', shopping_street: 'shop', outlet: 'shop', station: 'move', airport: 'move', pier: 'move', hotel: 'stay', night_market: 'food' };
  const SUB = { temple: '神社／寺廟', shrine: '神社／寺廟', museum: '博物館', park: '公園', observation: '展望台', street: '街區', nature: '自然景觀', castle: '文化景點', landmark: '文化景點', market: '市場', restaurant: '餐廳', cafe: '咖啡', mall: '商場', department_store: '百貨', outlet: 'Outlet', station: '車站', airport: '機場', pier: '渡輪', aquarium: '動物園／水族館', theme_park: '遊樂園', night_market: '小吃' };
  const geoIds = new Set(D.geo.map((g) => g.id));
  const have = new Set(D.POIS.map((p) => p.id));
  const haveName = new Set(D.POIS.map((p) => p.parent + '|' + p.name));
  const geoNames = new Set(D.geo.filter((g) => g.level === 'tourism').flatMap((g) => [g.name, ...(g.aliases || [])]));
  const out = [];
  /** P(id, 名稱, 類型, 上層, 緯度, 經度, 其他)；上層不存在就略過（不建立孤兒） */
  const P = (id, name, type, parent, lat, lng, x) => {
    if (!geoIds.has(parent) && parent.length !== 2) return;
    const pid = 'poi-' + id; if (have.has(pid) || haveName.has(parent + '|' + name) || geoNames.has(name)) return;
    out.push(Object.assign({ id: pid, name, type, category: CAT[type] || 'sight', sub: SUB[type] || null, parent, lat, lng, address: '', addressLang: null, aliases: [], keywords: [], desc: '', recommended: false, popular: true,
      precision: 'exact', confidence: 'medium', source: '我的旅行地圖精選資料（知名地點公開資訊整理）', sourceDate: NOW, createdAt: NOW, updatedAt: NOW, isBuiltIn: true }, x || {}));
  };
  const R = { precision: 'representative' }, LO = { confidence: 'low' };
  const e = (en, x) => Object.assign({ en }, x || {});

  /* ── 夜市（台灣補齊） ── */
  const twAdmin = (city, name) => (D.geo.find((g) => g.level === 'admin' && g.parent === city && g.name === name) || {}).id;
  const NM = (id, name, parent, lat, lng, x) => { if (!parent || geoIds.has(id)) return; D.geo.push(Object.assign({ id, level: 'tourism', type: 'night_market', typeLabel: '夜市', name, parent, lat, lng, categories: ['night_market', 'food'], isPreset: true, system: true, isBuiltIn: true, locationPrecision: 'area', confidence: 'medium', source: '內建基礎資料', sourceUrl: null, verifiedAt: null, verifyStatus: 'unverified' }, x || {})); geoIds.add(id); };
  NM('tw-taipei-ningxia-nm', '寧夏夜市', twAdmin('tw-taipei', '大同區'), 25.0563, 121.5155, { aliases: ['寧夏路夜市'], en: 'Ningxia Night Market' });
  NM('tw-taipei-tonghua-nm', '臨江街觀光夜市', twAdmin('tw-taipei', '大安區'), 25.0303, 121.5543, { aliases: ['通化夜市', '臨江街夜市'], en: 'Linjiang Street Night Market' });
  NM('tw-taipei-nanjichang-nm', '南機場夜市', twAdmin('tw-taipei', '中正區'), 25.0291, 121.5059, { en: 'Nanjichang Night Market', confidence: 'low' });
  NM('tw-kl-miaokou-nm', '基隆廟口夜市', twAdmin('tw-keelung', '仁愛區'), 25.1283, 121.7434, { aliases: ['廟口夜市', '奠濟宮廟口'], en: 'Keelung Miaokou Night Market' });
  NM('tw-tn-dadong-nm', '大東夜市', twAdmin('tw-tainan', '東區'), 22.9810, 120.2240, { en: 'Dadong Night Market', confidence: 'low' });
  NM('tw-tc-zhonghua-nm', '中華路夜市', twAdmin('tw-taichung', '中區'), 24.1447, 120.6767, { en: 'Zhonghua Road Night Market', confidence: 'low' });
  NM('tw-kh-kaisyuan-nm', '凱旋夜市', twAdmin('tw-kaohsiung', '苓雅區'), 22.6170, 120.3170, { aliases: ['凱旋觀光夜市'], confidence: 'low' });

  /* ── 已查證（維基百科資訊框座標，2026-11-09） ── */
  const VERIFIED = { 'poi-ky-yasaka': [35.00361, 135.77861, 'Yasaka_Shrine'], 'poi-ky-kiyomizu': [34.995, 135.785, 'Kiyomizu-dera'], 'poi-ky-fushimi-inari': [34.96722, 135.77278, 'Fushimi_Inari-taisha'],
    'poi-ky-kinkakuji': [35.0395, 135.7285, 'Kinkaku-ji'], 'poi-tk-tower': [35.65861, 139.74556, 'Tokyo_Tower'], 'poi-tp-101': [25.0336417, 121.5648861, 'Taipei_101'], 'poi-os-castle': [34.68722, 135.52583, 'Osaka_Castle'] };
  for (const p of D.POIS) { const v = VERIFIED[p.id]; if (!v) continue; Object.assign(p, { lat: v[0], lng: v[1], confidence: 'high', verifySource: '維基百科（英文版）資訊框座標', verifyUrl: 'https://en.wikipedia.org/wiki/' + v[2], verifiedAt: NOW, prevCoord: [p.lat, p.lng] }); }
  // 範圍很大的地點（代表位置）不能說是精確：可信度降為 low
  for (const p of D.POIS) if (p.precision === 'representative' && p.confidence === 'medium') p.confidence = 'low';

  /* ── 日本 ── */
  P('hk-sapporo-tv', '札幌電視塔', 'observation', 'jp-sapporo-chuo', 43.0611, 141.3564, e('Sapporo TV Tower'));
  P('hk-odori', '大通公園', 'park', 'jp-sapporo-chuo', 43.0597, 141.3478, Object.assign(e('Odori Park'), R));
  P('hk-clock', '札幌市時計台', 'landmark', 'jp-sapporo-chuo', 43.0625, 141.3536, e('Sapporo Clock Tower', { aliases: ['時計台'] }));
  P('hk-nijo-mkt', '二條市場', 'market', 'jp-sapporo-chuo', 43.0580, 141.3580, e('Nijo Market'));
  P('hk-susukino', '薄野', 'street', 'jp-sapporo-chuo', 43.0556, 141.3533, Object.assign(e('Susukino', { aliases: ['すすきの'] }), R));
  P('hk-sapporo-stn', 'JR 札幌站', 'station', 'jp-sapporo-kita', 43.0687, 141.3508, e('Sapporo Station'));
  P('hk-otaru-canal', '小樽運河', 'street', 'jp-otaru', 43.1990, 141.0010, e('Otaru Canal'));
  P('hk-hakodate-mt', '函館山', 'observation', 'jp-hakodate', 41.7590, 140.7040, Object.assign(e('Mount Hakodate'), R));
  P('hk-hakodate-morning', '函館朝市', 'market', 'jp-hakodate', 41.7730, 140.7260, e('Hakodate Morning Market'));
  P('hk-goryokaku', '五稜郭公園', 'castle', 'jp-hakodate', 41.7970, 140.7570, Object.assign(e('Goryokaku'), R));
  P('hk-asahiyama', '旭山動物園', 'aquarium', 'jp-asahikawa', 43.7685, 142.4800, Object.assign(e('Asahiyama Zoo'), LO));
  P('hk-farm-tomita', '富田農場', 'nature', 'jp-furano', 43.4184, 142.4270, Object.assign(e('Farm Tomita'), LO));
  P('hk-blue-pond', '白金青池', 'nature', 'jp-biei', 43.4930, 142.6140, Object.assign(e('Shirogane Blue Pond', { aliases: ['青池'] }), LO));
  P('hk-jigokudani', '登別地獄谷', 'nature', 'jp-noboribetsu', 42.4970, 141.1480, Object.assign(e('Jigokudani'), LO));
  P('hk-cts', '新千歲機場', 'airport', 'jp-chitose', 42.7752, 141.6923, e('New Chitose Airport', { aliases: ['CTS'] }));
  P('ks-canal-city', '博多運河城', 'mall', 'jp-fukuoka-hakata', 33.5897, 130.4108, e('Canal City Hakata'));
  P('ks-dazaifu', '太宰府天滿宮', 'shrine', 'jp-fukuoka-city', 33.5215, 130.5349, Object.assign(e('Dazaifu Tenmangu'), LO));
  P('ks-ohori', '大濠公園', 'park', 'jp-fukuoka-chuo', 33.5862, 130.3764, Object.assign(e('Ohori Park'), R));
  P('ks-hakata-stn', 'JR 博多站', 'station', 'jp-fukuoka-hakata', 33.5897, 130.4207, e('Hakata Station'));
  P('ks-fuk', '福岡機場', 'airport', 'jp-fukuoka-city', 33.5859, 130.4511, e('Fukuoka Airport', { aliases: ['FUK'] }));
  P('ks-nakasu', '中洲屋台', 'street', 'jp-fukuoka-hakata', 33.5925, 130.4050, Object.assign(e('Nakasu Yatai', { aliases: ['屋台'] }), LO));
  P('ks-kumamoto-castle', '熊本城', 'castle', 'jp-kumamoto-city', 32.8063, 130.7058, e('Kumamoto Castle'));
  P('ks-sakurajima', '櫻島', 'nature', 'jp-kagoshima-city', 31.5850, 130.6570, Object.assign(e('Sakurajima'), R));
  P('ks-glover', '哥拉巴園', 'landmark', 'jp-nagasaki-city', 32.7340, 129.8690, Object.assign(e('Glover Garden'), LO));
  P('ks-inasa', '稻佐山', 'observation', 'jp-nagasaki-city', 32.7510, 129.8520, Object.assign(e('Mount Inasa'), R));
  P('ks-kinrinko', '金鱗湖', 'nature', 'jp-yufuin', 33.2665, 131.3690, Object.assign(e('Lake Kinrin'), LO));
  P('ks-jigoku', '別府地獄巡禮', 'nature', 'jp-beppu', 33.3160, 131.4760, Object.assign(e('Beppu Hells', { aliases: ['地獄めぐり'] }), R, LO));
  P('th-zuihoden', '瑞鳳殿', 'temple', 'jp-sendai', 38.2510, 140.8820, Object.assign(e('Zuihoden'), LO));
  P('th-sendai-stn', 'JR 仙台站', 'station', 'jp-sd-station', 38.2601, 140.8822, e('Sendai Station'));
  P('th-matsushima-bay', '松島灣', 'nature', 'jp-sd-matsushima', 38.3690, 141.0630, Object.assign(e('Matsushima Bay'), R));
  P('th-nebuta', '睡魔之家 WA RASSE', 'museum', 'jp-aomori', 40.8290, 140.7340, Object.assign(e('Nebuta Museum Wa Rasse'), LO));
  P('th-hirosaki-castle', '弘前城', 'castle', 'jp-hirosaki', 40.6080, 140.4640, Object.assign(e('Hirosaki Castle'), R));
  P('th-ginzan', '銀山溫泉', 'street', 'jp-yamagata', 38.5700, 140.5300, Object.assign(e('Ginzan Onsen'), LO));
  P('sk-ritsurin', '栗林公園', 'park', 'jp-takamatsu', 34.3290, 134.0440, Object.assign(e('Ritsurin Garden'), R));
  P('sk-dogo', '道後溫泉本館', 'landmark', 'jp-mt-dogo', 33.8520, 132.7860, e('Dogo Onsen Honkan'));
  P('sk-matsuyama-castle', '松山城', 'castle', 'jp-matsuyama', 33.8456, 132.7655, Object.assign(e('Matsuyama Castle'), R));
  P('sk-naruto', '鳴門漩渦', 'nature', 'jp-tokushima', 34.2380, 134.6500, Object.assign(e('Naruto Whirlpools'), R, LO));
  P('sk-hirome', '弘人市場', 'market', 'jp-kochi', 33.5610, 133.5370, Object.assign(e('Hirome Market'), LO));
  P('sk-chichu', '地中美術館', 'museum', 'jp-naoshima', 34.4400, 133.9930, Object.assign(e('Chichu Art Museum'), LO));
  P('kz-kenrokuen', '兼六園', 'park', 'jp-kz-kenrokuen', 36.5621, 136.6626, Object.assign(e('Kenrokuen'), R));
  P('kz-omicho', '近江町市場', 'market', 'jp-kz-omicho', 36.5715, 136.6566, e('Omicho Market'));
  P('kz-higashi', '東茶屋街', 'street', 'jp-kz-higashi', 36.5725, 136.6667, e('Higashi Chaya District', { aliases: ['ひがし茶屋街'] }));
  P('kz-21c', '金澤 21 世紀美術館', 'museum', 'jp-kanazawa', 36.5608, 136.6580, e('21st Century Museum of Contemporary Art'));
  P('kz-station', 'JR 金澤站（鼓門）', 'station', 'jp-kz-station', 36.5781, 136.6480, e('Kanazawa Station'));
  P('km-kmq', '小松機場', 'airport', 'jp-km-airport', 36.3946, 136.4067, e('Komatsu Airport', { aliases: ['KMQ'] }));
  P('yn-yonago-stn', 'JR 米子站', 'station', 'jp-yn-station', 35.4240, 133.3370, Object.assign(e('Yonago Station'), LO));
  P('yn-kaike', '皆生溫泉海灘', 'nature', 'jp-yn-kaike', 35.4520, 133.3700, Object.assign(e('Kaike Onsen'), R, LO));
  P('yn-yonago-airport', '米子鬼太郎機場', 'airport', 'jp-yonago', 35.4922, 133.2364, e('Yonago Kitaro Airport', { aliases: ['YGJ'] }));
  P('yn-daisen', '大山', 'nature', 'jp-yonago', 35.3710, 133.5460, Object.assign(e('Mount Daisen'), R, LO));

  /* ── 韓國 ── */
  P('kr-gyeongbok', '景福宮', 'castle', 'kr-seoul-jongno', 37.5796, 126.9770, e('Gyeongbokgung'));
  P('kr-bukchon', '北村韓屋村', 'street', 'kr-seoul-jongno', 37.5826, 126.9830, Object.assign(e('Bukchon Hanok Village'), R));
  P('kr-myeongdong-cath', '明洞聖堂', 'landmark', 'kr-seoul-jung', 37.5633, 126.9873, e('Myeongdong Cathedral'));
  P('kr-namsan', 'N 首爾塔', 'observation', 'kr-seoul-yongsan', 37.5512, 126.9882, e('N Seoul Tower', { aliases: ['南山塔'] }));
  P('kr-gwangjang', '廣藏市場', 'market', 'kr-seoul-jongno', 37.5700, 126.9996, e('Gwangjang Market'));
  P('kr-ddp', '東大門設計廣場 DDP', 'landmark', 'kr-seoul-jung', 37.5665, 127.0092, e('Dongdaemun Design Plaza'));
  P('kr-lotte-world-tower', '樂天世界塔', 'observation', 'kr-seoul-songpa', 37.5126, 127.1025, e('Lotte World Tower'));
  P('kr-coex', 'COEX 星空圖書館', 'mall', 'kr-seoul-gangnam', 37.5100, 127.0600, e('COEX Starfield Library'));
  P('kr-hongdae', '弘大商圈街道', 'street', 'kr-seoul-mapo', 37.5563, 126.9236, Object.assign(e('Hongdae'), R));
  P('kr-seoul-stn', '首爾站', 'station', 'kr-seoul-jung', 37.5547, 126.9707, e('Seoul Station'));
  P('kr-icn', '仁川國際機場', 'airport', 'KR', 37.4602, 126.4407, e('Incheon International Airport', { aliases: ['ICN'] }));
  P('kr-haeundae-beach', '海雲台海水浴場', 'nature', 'kr-busan-haeundae', 35.1587, 129.1604, Object.assign(e('Haeundae Beach'), R));
  P('kr-gamcheon', '甘川洞文化村', 'street', 'kr-busan-saha', 35.0975, 129.0106, Object.assign(e('Gamcheon Culture Village'), R));
  P('kr-jagalchi', '札嘎其市場', 'market', 'kr-busan-jung', 35.0966, 129.0306, e('Jagalchi Market'));
  P('kr-gwangan', '廣安大橋', 'landmark', 'kr-busan-suyeong', 35.1470, 129.1300, Object.assign(e('Gwangan Bridge'), R));
  P('kr-haedong', '海東龍宮寺', 'temple', 'kr-busan', 35.1883, 129.2233, Object.assign(e('Haedong Yonggungsa'), LO));
  P('kr-busan-stn', '釜山站', 'station', 'kr-busan-dong', 35.1151, 129.0422, e('Busan Station'));
  P('kr-seongsan', '城山日出峰', 'nature', 'kr-seogwipo', 33.4580, 126.9425, Object.assign(e('Seongsan Ilchulbong'), R));
  P('kr-hallasan', '漢拏山', 'nature', 'kr-jeju', 33.3617, 126.5292, Object.assign(e('Hallasan'), R));
  P('kr-dongmun', '東門市場', 'market', 'kr-jeju-city', 33.5120, 126.5280, Object.assign(e('Dongmun Market'), LO));
  P('kr-cju', '濟州國際機場', 'airport', 'kr-jeju-city', 33.5113, 126.4930, e('Jeju International Airport', { aliases: ['CJU'] }));
  P('kr-seomun', '西門市場', 'market', 'kr-dg-seomun', 35.8690, 128.5810, Object.assign(e('Seomun Market'), LO));
  P('kr-dg-83', '83 大邱塔', 'observation', 'kr-daegu', 35.8530, 128.5660, Object.assign(e('83 Tower'), LO));

  /* ── 中國 ── */
  P('sh-bund', '外灘', 'street', 'cn-sh-2', 31.2400, 121.4900, Object.assign(e('The Bund'), R));
  P('sh-oriental-pearl', '東方明珠', 'observation', 'cn-sh-3', 31.2397, 121.4998, e('Oriental Pearl Tower'));
  P('sh-yuyuan', '豫園', 'park', 'cn-sh-10', 31.2272, 121.4921, e('Yu Garden'));
  P('sh-tower', '上海中心大廈', 'observation', 'cn-sh-3', 31.2335, 121.5055, e('Shanghai Tower'));
  P('sh-pvg', '上海浦東國際機場', 'airport', 'cn-shanghai', 31.1443, 121.8083, e('Shanghai Pudong International Airport', { aliases: ['PVG'] }));
  P('bj-forbidden', '故宮博物院（紫禁城）', 'museum', 'cn-beijing', 39.9163, 116.3972, Object.assign(e('Forbidden City', { aliases: ['紫禁城', '北京故宮'] }), R));
  P('bj-tiananmen', '天安門廣場', 'landmark', 'cn-bj-3', 39.9055, 116.3976, Object.assign(e('Tiananmen Square'), R));
  P('bj-temple-heaven', '天壇', 'temple', 'cn-beijing', 39.8822, 116.4066, Object.assign(e('Temple of Heaven'), R));
  P('bj-summer', '頤和園', 'park', 'cn-beijing', 39.9999, 116.2755, Object.assign(e('Summer Palace'), R));
  P('sz-humble', '拙政園', 'park', 'cn-sz-1', 31.3253, 120.6280, e('Humble Administrator\'s Garden'));
  P('sz-tiger', '虎丘', 'landmark', 'cn-suzhou', 31.3370, 120.5810, Object.assign(e('Tiger Hill'), LO));
  P('yn-stone-forest', '石林', 'nature', 'cn-yn-kunming', 24.8140, 103.3240, Object.assign(e('Stone Forest'), R, LO));
  P('yn-erhai', '洱海', 'nature', 'cn-yn-dali', 25.7800, 100.2000, Object.assign(e('Erhai Lake'), R));
  P('yn-yulong', '玉龍雪山', 'nature', 'cn-yn-lijiang', 27.1000, 100.2000, Object.assign(e('Jade Dragon Snow Mountain'), R, LO));
  P('sc-jiuzhai-valley', '九寨溝風景區', 'nature', 'cn-sc-jiuzhai', 33.2600, 103.9200, Object.assign(e('Jiuzhaigou Valley'), R));
  P('sc-leshan', '樂山大佛', 'landmark', 'cn-sichuan', 29.5440, 103.7730, Object.assign(e('Leshan Giant Buddha'), LO));
  P('cd-panda', '成都大熊貓繁育研究基地', 'aquarium', 'cn-chengdu', 30.7330, 104.1460, Object.assign(e('Chengdu Research Base of Giant Panda Breeding'), R, LO));
  P('cd-kuanzhai', '寬窄巷子', 'street', 'cn-cd-2', 30.6640, 104.0560, e('Kuanzhai Alley'));
  P('cd-jinli', '錦里古街', 'street', 'cn-cd-4', 30.6460, 104.0490, e('Jinli Street'));
  P('cq-hongyadong', '洪崖洞', 'landmark', 'cn-cq-1', 29.5630, 106.5790, e('Hongyadong'));
  P('cq-ciqikou', '磁器口古鎮', 'street', 'cn-cq-4', 29.5780, 106.4510, Object.assign(e('Ciqikou'), R));
  P('cq-liziba', '李子壩輕軌站', 'station', 'cn-chongqing', 29.5530, 106.5330, Object.assign(e('Liziba Station'), LO));
  P('hz-westlake', '西湖斷橋', 'nature', 'cn-zj-hangzhou', 30.2590, 120.1520, Object.assign(e('Broken Bridge, West Lake'), LO));
  P('hz-lingyin', '靈隱寺', 'temple', 'cn-zj-hangzhou', 30.2410, 120.1010, Object.assign(e('Lingyin Temple'), LO));
  P('qz-kaiyuan', '開元寺', 'temple', 'cn-qz-west', 24.9140, 118.5880, Object.assign(e('Kaiyuan Temple, Quanzhou'), LO));
  P('cs-yuelu', '嶽麓山', 'nature', 'cn-changsha', 28.1830, 112.9370, Object.assign(e('Yuelu Mountain'), R, LO));
  P('cs-orange', '橘子洲頭', 'park', 'cn-changsha', 28.1900, 112.9600, Object.assign(e('Orange Isle'), R, LO));
  P('gz-tower', '廣州塔', 'observation', 'cn-gz-6', 23.1066, 113.3245, e('Canton Tower', { aliases: ['小蠻腰'] }));
  P('gz-shamian', '沙面島', 'street', 'cn-gz-4', 23.1080, 113.2420, Object.assign(e('Shamian Island'), R));
  P('gz-chenclan', '陳家祠', 'landmark', 'cn-guangzhou', 23.1260, 113.2450, Object.assign(e('Chen Clan Ancestral Hall'), LO));
  P('xa-wall', '西安城牆', 'castle', 'cn-xa-1', 34.2580, 108.9420, Object.assign(e('Xi\'an City Wall'), R));
  P('xa-bell', '鐘樓', 'landmark', 'cn-xa-1', 34.2610, 108.9420, e('Bell Tower of Xi\'an'));
  P('xa-goose', '大雁塔', 'temple', 'cn-xa-4', 34.2190, 108.9640, e('Giant Wild Goose Pagoda'));
  P('xa-terracotta', '兵馬俑', 'museum', 'cn-xian', 34.3850, 109.2730, Object.assign(e('Terracotta Army'), R));
  P('xa-muslim', '回民街', 'street', 'cn-xa-0', 34.2630, 108.9400, Object.assign(e('Muslim Quarter'), R));
  P('xm-gulangyu', '鼓浪嶼', 'nature', 'cn-xm-1', 24.4470, 118.0670, Object.assign(e('Gulangyu'), R));
  P('xm-nanputuo', '南普陀寺', 'temple', 'cn-xiamen', 24.4400, 118.0960, Object.assign(e('Nanputuo Temple'), LO));
  P('xm-zengcuoan', '曾厝垵', 'street', 'cn-xm-2', 24.4320, 118.1270, Object.assign(e('Zengcuo\'an'), R));

  /* ── 港澳 ── */
  P('hk-starferry', '天星小輪（尖沙咀碼頭）', 'pier', 'hk-tst', 22.2935, 114.1680, e('Star Ferry Pier, Tsim Sha Tsui'));
  P('hk-avenue', '星光大道', 'street', 'hk-tst', 22.2930, 114.1740, e('Avenue of Stars'));
  P('hk-ladies', '女人街', 'market', 'hk-mongkok', 22.3190, 114.1710, e('Ladies\' Market', { aliases: ['通菜街'] }));
  P('hk-temple-st', '廟街夜市', 'night_market', 'HK', 22.3060, 114.1700, Object.assign(e('Temple Street Night Market'), LO));
  P('hk-times', '時代廣場', 'mall', 'hk-cwb', 22.2780, 114.1820, e('Times Square'));
  P('hk-hkg', '香港國際機場', 'airport', 'HK', 22.3080, 113.9185, e('Hong Kong International Airport', { aliases: ['HKG'] }));
  P('hk-disney', '香港迪士尼樂園', 'theme_park', 'HK', 22.3130, 114.0410, Object.assign(e('Hong Kong Disneyland'), R));
  P('mo-senado-sq', '議事亭前地', 'street', 'mo-senado', 22.1935, 113.5397, e('Senado Square'));
  P('mo-a-ma', '媽閣廟', 'temple', 'MO', 22.1863, 113.5310, e('A-Ma Temple'));
  P('mo-venetian', '澳門威尼斯人', 'mall', 'MO', 22.1467, 113.5600, e('The Venetian Macao'));
  P('mo-tower', '澳門旅遊塔', 'observation', 'MO', 22.1800, 113.5370, e('Macau Tower'));

  /* ── 東南亞 ── */
  P('vn-hoian-bridge', '會安日本橋（來遠橋）', 'landmark', 'vn-ha-ancient', 15.8771, 108.3260, e('Japanese Covered Bridge', { aliases: ['來遠橋', 'Chùa Cầu'] }));
  P('vn-hoian-nm', '會安夜市', 'night_market', 'vn-ha-anhoi', 15.8760, 108.3270, Object.assign(e('Hoi An Night Market'), LO));
  P('vn-hcm-benthanh', '濱城市場', 'market', 'vn-hcm-benthanh', 10.7725, 106.6980, e('Ben Thanh Market', { aliases: ['Chợ Bến Thành'] }));
  P('vn-hcm-notre', '西貢聖母聖殿主教座堂', 'landmark', 'vn-hcm-q0', 10.7798, 106.6990, e('Notre-Dame Cathedral Basilica of Saigon', { aliases: ['紅教堂'] }));
  P('vn-hcm-post', '西貢中央郵局', 'landmark', 'vn-hcm-q0', 10.7800, 106.7000, e('Saigon Central Post Office'));
  P('vn-hcm-sgn', '新山一國際機場', 'airport', 'vn-hcmc', 10.8188, 106.6519, e('Tan Son Nhat International Airport', { aliases: ['SGN'] }));
  P('vn-hn-hoankiem-lake', '還劍湖', 'nature', 'vn-hn-hoankiem', 21.0287, 105.8524, Object.assign(e('Hoan Kiem Lake'), R));
  P('vn-hn-temple-lit', '文廟', 'temple', 'vn-hanoi', 21.0293, 105.8355, e('Temple of Literature'));
  P('vn-hn-train', '河內火車街', 'street', 'vn-hn-oldquarter', 21.0270, 105.8440, Object.assign(e('Hanoi Train Street'), LO));
  P('vn-pq-nm', '富國島夜市', 'night_market', 'vn-pq-duongdong', 10.2170, 103.9590, Object.assign(e('Phu Quoc Night Market'), LO));
  P('vn-pq-cablecar', '香島纜車', 'attraction', 'vn-phuquoc', 10.0270, 104.0080, Object.assign(e('Hon Thom Cable Car'), LO));
  P('vn-pq-pqc', '富國國際機場', 'airport', 'vn-phuquoc', 10.1698, 103.9931, e('Phu Quoc International Airport', { aliases: ['PQC'] }));
  P('id-bali-tanahlot', '海神廟', 'temple', 'id-bali', -8.6212, 115.0868, e('Tanah Lot'));
  P('id-bali-uluwatu', '烏魯瓦圖斷崖神廟', 'temple', 'id-bali-8', -8.8291, 115.0849, e('Uluwatu Temple'));
  P('id-bali-tegallalang', '德格拉朗梯田', 'nature', 'id-bali-3', -8.4340, 115.2790, Object.assign(e('Tegallalang Rice Terrace'), R, LO));
  P('id-bali-monkey', '烏布聖猴森林', 'nature', 'id-bali-3', -8.5188, 115.2585, e('Ubud Monkey Forest'));
  P('id-bali-dps', '峇里島國際機場', 'airport', 'id-bali', -8.7482, 115.1675, e('Ngurah Rai International Airport', { aliases: ['DPS'] }));
  P('ph-intramuros', '王城區', 'castle', 'ph-mnl-5', 14.5896, 120.9747, Object.assign(e('Intramuros'), R));
  P('ph-rizal', '黎剎公園', 'park', 'ph-mnl-3', 14.5826, 120.9787, Object.assign(e('Rizal Park'), R));
  P('ph-moa', 'SM Mall of Asia', 'mall', 'ph-mnl-6', 14.5352, 120.9822, e('SM Mall of Asia'));
  P('ph-mnl', '馬尼拉國際機場', 'airport', 'ph-mnl-6', 14.5086, 121.0198, e('Ninoy Aquino International Airport', { aliases: ['MNL'] }));
  P('id-jkt-monas', '印尼國家紀念塔', 'landmark', 'id-jkt-0', -6.1754, 106.8272, e('National Monument (Monas)'));
  P('id-jkt-kotatua', '法塔希拉廣場', 'street', 'id-jkt-5', -6.1352, 106.8133, Object.assign(e('Fatahillah Square'), LO));
  P('id-jkt-cgk', '蘇卡諾-哈達國際機場', 'airport', 'id-jakarta', -6.1256, 106.6558, e('Soekarno–Hatta International Airport', { aliases: ['CGK'] }));
  P('ph-bor-white', '白沙灘', 'nature', 'ph-bor-1', 11.9620, 121.9240, Object.assign(e('White Beach'), R));
  P('ph-bor-dmall', 'D\'Mall', 'mall', 'ph-bor-4', 11.9670, 121.9250, Object.assign(e('D\'Mall Boracay'), LO));
  P('ph-boh-chocolate', '巧克力山', 'nature', 'ph-bohol', 9.8297, 124.1397, Object.assign(e('Chocolate Hills'), R));
  P('ph-boh-tarsier', '眼鏡猴保護區', 'nature', 'ph-boh-3', 9.6800, 123.9500, Object.assign(e('Tarsier Sanctuary'), LO));
  P('ph-boh-alona', 'Alona 海灘', 'nature', 'ph-boh-1', 9.5490, 123.7740, Object.assign(e('Alona Beach'), R));
  P('ph-ceb-magellan', '麥哲倫十字架', 'landmark', 'ph-ceb-0', 10.2935, 123.9020, e('Magellan\'s Cross'));
  P('ph-ceb-ayala', 'Ayala Center Cebu', 'mall', 'ph-ceb-2', 10.3180, 123.9050, Object.assign(e('Ayala Center Cebu'), LO));
  P('ph-ceb-cebu-airport', '麥克坦宿霧國際機場', 'airport', 'ph-ceb-3', 10.3075, 123.9794, e('Mactan–Cebu International Airport', { aliases: ['CEB'] }));
  P('th-cr-white', '白廟（龍坤藝術廟）', 'temple', 'th-cr-2', 19.8244, 99.7632, e('Wat Rong Khun'));
  P('th-cr-blue', '藍廟', 'temple', 'th-cr-3', 19.9230, 99.8410, Object.assign(e('Wat Rong Suea Ten'), LO));
  P('th-cr-black', '黑廟（黑屋博物館）', 'museum', 'th-cr-4', 19.9920, 99.8600, Object.assign(e('Baan Dam Museum'), LO));
  P('th-cr-clock', '清萊鐘塔', 'landmark', 'th-cr-center', 19.9071, 99.8310, Object.assign(e('Chiang Rai Clock Tower'), LO));
  P('th-bkk-grand', '大皇宮', 'castle', 'th-bangkok', 13.7500, 100.4913, Object.assign(e('Grand Palace'), R));
  P('th-bkk-watarun', '鄭王廟', 'temple', 'th-bkk-x3', 13.7437, 100.4888, e('Wat Arun'));
  P('th-bkk-watpho', '臥佛寺', 'temple', 'th-bangkok', 13.7465, 100.4930, e('Wat Pho'));
  P('th-bkk-chatuchak', '恰圖恰週末市集', 'market', 'th-bkk-chatuchak', 13.7999, 100.5500, Object.assign(e('Chatuchak Weekend Market', { aliases: ['洽圖洽'] }), R));
  P('th-bkk-iconsiam', 'ICONSIAM', 'mall', 'th-bkk-khlongsan', 13.7266, 100.5101, e('ICONSIAM'));
  P('th-bkk-siamparagon', 'Siam Paragon', 'mall', 'th-bkk-pathumwan', 13.7462, 100.5347, e('Siam Paragon'));
  P('th-bkk-jodd', 'Jodd Fairs 夜市', 'night_market', 'th-bkk-ratchada', 13.7570, 100.5660, Object.assign(e('Jodd Fairs'), LO));
  P('th-bkk-bkk', '蘇凡納布機場', 'airport', 'th-bangkok', 13.6900, 100.7501, e('Suvarnabhumi Airport', { aliases: ['BKK'] }));
  P('th-pty-sanctuary', '真理寺', 'temple', 'th-pty-naklua', 12.9727, 100.8890, e('Sanctuary of Truth'));
  P('th-pty-walkingst', '芭達雅步行街', 'street', 'th-pty-walking', 12.9270, 100.8720, Object.assign(e('Walking Street Pattaya'), R));
  P('th-pk-bigbuddha', '普吉大佛', 'landmark', 'th-pk-chalong', 7.8278, 98.3127, e('Big Buddha Phuket'));
  P('th-pk-chalong-temple', '查龍寺', 'temple', 'th-pk-chalong', 7.8467, 98.3369, Object.assign(e('Wat Chalong'), LO));
  P('th-pk-patong-beach', '芭東海灘', 'nature', 'th-pk-patong', 7.8960, 98.2950, Object.assign(e('Patong Beach'), R));
  P('th-pk-hkt', '普吉國際機場', 'airport', 'th-phuket', 8.1132, 98.3169, e('Phuket International Airport', { aliases: ['HKT'] }));
  P('th-cm-doisuthep', '素帖寺', 'temple', 'th-chiangmai', 18.8050, 98.9216, e('Wat Phra That Doi Suthep', { aliases: ['雙龍寺'] }));
  P('th-cm-chedi', '契迪龍寺', 'temple', 'th-cm-oldcity', 18.7870, 98.9867, e('Wat Chedi Luang'));
  P('th-cm-nightbazaar-poi', '清邁夜市（Night Bazaar）', 'night_market', 'th-cm-nightbazaar', 18.7850, 99.0000, Object.assign(e('Chiang Mai Night Bazaar'), LO));
  P('th-cm-onenimman', 'One Nimman', 'mall', 'th-cm-nimman', 18.8000, 98.9680, Object.assign(e('One Nimman'), LO));
  P('id-bdg-tangkuban', '覆舟火山', 'nature', 'id-bdg-3', -6.7596, 107.6098, Object.assign(e('Tangkuban Perahu'), R, LO));
  P('id-bdg-gedungsate', '沙爹樓', 'landmark', 'id-bdg-center', -6.9025, 107.6188, Object.assign(e('Gedung Sate'), LO));
  P('id-bdg-braga', 'Braga 街', 'street', 'id-bdg-0', -6.9170, 107.6100, Object.assign(e('Jalan Braga'), LO));

  /* ── 其他 ── */
  P('gu-tumon-beach', '杜夢灣', 'nature', 'gu-tumon', 13.5140, 144.8040, Object.assign(e('Tumon Bay'), R));
  P('gu-gpo', 'Guam Premier Outlets', 'outlet', 'GU', 13.4880, 144.7810, Object.assign(e('Guam Premier Outlets'), LO));
  P('gu-gum', '關島國際機場', 'airport', 'GU', 13.4834, 144.7960, e('Antonio B. Won Pat International Airport', { aliases: ['GUM'] }));
  P('mv-male-mosque', '馬列星期五清真寺', 'temple', 'mv-male', 4.1790, 73.5110, Object.assign(e('Old Friday Mosque, Malé'), LO));
  P('mv-mle', '維拉納國際機場', 'airport', 'MV', 4.1918, 73.5291, e('Velana International Airport', { aliases: ['MLE'] }));
  P('is-blue-lagoon', '藍湖溫泉', 'nature', 'IS', 63.8804, -22.4495, e('Blue Lagoon'));
  P('is-gullfoss', '黃金瀑布', 'nature', 'IS', 64.3271, -20.1199, e('Gullfoss'));
  P('is-thingvellir', '辛格韋德利國家公園', 'nature', 'IS', 64.2559, -21.1295, Object.assign(e('Þingvellir National Park'), R));
  P('is-harpa', '哈帕音樂廳', 'landmark', 'is-reykjavik', 64.1502, -21.9326, e('Harpa'));
  P('is-kef', '凱夫拉維克國際機場', 'airport', 'IS', 63.9850, -22.6056, e('Keflavík International Airport', { aliases: ['KEF'] }));

  /* ── 台灣（市場、百貨、車站、知名景點補充） ── */
  const tw = (city, adm) => twAdmin(city, adm) || city;
  P('tw-tp-ximen', '西門町', 'street', tw('tw-taipei', '萬華區'), 25.0422, 121.5079, Object.assign(e('Ximending'), R));
  P('tw-tp-longshan', '艋舺龍山寺', 'temple', tw('tw-taipei', '萬華區'), 25.0372, 121.4999, e('Longshan Temple'));
  P('tw-tp-cks', '中正紀念堂', 'landmark', tw('tw-taipei', '中正區'), 25.0346, 121.5218, e('Chiang Kai-shek Memorial Hall'));
  P('tw-tp-dihua', '迪化街', 'street', tw('tw-taipei', '大同區'), 25.0570, 121.5100, Object.assign(e('Dihua Street'), R));
  P('tw-tp-main-stn', '台北車站', 'station', tw('tw-taipei', '中正區'), 25.0478, 121.5170, e('Taipei Main Station'));
  P('tw-tp-tpe', '桃園國際機場', 'airport', 'tw-taoyuan', 25.0797, 121.2342, e('Taoyuan International Airport', { aliases: ['TPE'] }));
  P('tw-tc-shenji', '審計新村', 'street', tw('tw-taichung', '西區'), 24.1440, 120.6620, Object.assign(e('Shenji New Village'), LO));
  P('tw-tc-miyahara', '宮原眼科', 'cafe', tw('tw-taichung', '中區'), 24.1375, 120.6835, e('Miyahara', { aliases: ['宮原'] }));
  P('tw-tc-opera', '臺中國家歌劇院', 'landmark', tw('tw-taichung', '西屯區'), 24.1627, 120.6403, e('National Taichung Theater'));
  P('tw-tc-stn', '台中車站', 'station', tw('tw-taichung', '中區'), 24.1372, 120.6870, e('Taichung Station'));
  P('tw-tc-hsr', '高鐵台中站', 'station', tw('tw-taichung', '烏日區'), 24.1121, 120.6157, e('THSR Taichung Station'));
  P('tw-tc-rainbow', '彩虹眷村', 'attraction', tw('tw-taichung', '南屯區'), 24.1340, 120.6100, Object.assign(e('Rainbow Village'), LO));
  P('tw-tc-dongdamen', '第二市場', 'market', tw('tw-taichung', '中區'), 24.1420, 120.6790, Object.assign(e('Taichung Second Market'), LO));
  P('tw-tn-anping', '安平古堡', 'castle', tw('tw-tainan', '安平區'), 23.0016, 120.1606, e('Anping Old Fort'));
  P('tw-tn-chihkan', '赤崁樓', 'landmark', tw('tw-tainan', '中西區'), 22.9975, 120.2025, e('Chihkan Tower'));
  P('tw-kh-pier2', '駁二藝術特區', 'attraction', tw('tw-kaohsiung', '鹽埕區'), 22.6200, 120.2820, Object.assign(e('Pier-2 Art Center'), R));
  P('tw-kh-lotus', '蓮池潭龍虎塔', 'temple', tw('tw-kaohsiung', '左營區'), 22.6806, 120.2950, e('Dragon and Tiger Pagodas'));
  P('tw-hl-taroko', '太魯閣國家公園', 'nature', 'tw-hualien', 24.1580, 121.6210, Object.assign(e('Taroko National Park'), R));
  P('tw-nt-jiufen', '九份老街', 'street', tw('tw-newtaipei', '瑞芳區'), 25.1100, 121.8450, Object.assign(e('Jiufen Old Street'), R));
  P('tw-nt-tamsui', '淡水老街', 'street', tw('tw-newtaipei', '淡水區'), 25.1700, 121.4400, Object.assign(e('Tamsui Old Street'), R));

  D.POIS.push(...out);
  // coordinateAccuracy：exact（點位）／representative（代表點，例如行政區內離邊界最遠的點）／approximate（概略）
  const acc = (x) => (x === 'exact' ? 'exact' : x === 'representative' ? 'representative' : 'approximate');
  for (const p of D.POIS) p.coordinateAccuracy = acc(p.precision);
  for (const n of D.geo) n.coordinateAccuracy = acc(n.locationPrecision);
  D.POIS_ADDED_2 = out.length;
})(typeof globalThis !== 'undefined' ? globalThis : window);
