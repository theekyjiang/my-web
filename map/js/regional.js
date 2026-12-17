/* 我的旅行地圖 — Regional Theme Engine（資料化的地域主題）
 *
 * 架構：Global Brand System → Country Theme → Region Theme → Trip Theme → Place / Content
 *   下一層沒有設定的值，一律繼承上一層（deep merge）。
 *
 * 每個 Theme 控制：
 *   colors      色彩角色（Color Role，全部 Theme 同一組角色名稱）
 *   typography  標題／內文／資訊字體、字重、字距、標題比例、大小寫
 *   visual      grid、spacing、density、radius、border、shadow、photo ratio、cover／heading／label／button／card／divider／row 的骨架樣式、裝飾程度
 *   map         地圖色彩與線條
 *
 * 文化骨架（typography＋visual＋map）和色票（colors）分開：palette 可以單獨替換（Japan + Blue、USA + Green），骨架不變。
 * UI 元件只讀 Theme Token（CSS 變數與 data-rt-* 屬性），不寫死任何國家的顏色。
 * 主題只改視覺，不碰任何旅行資料；互動、導覽、資訊架構全部一樣。
 */
(function (root) {
  const FONT = {
    sansTC: '"Noto Sans TC","PingFang TC","Hiragino Sans","Microsoft JhengHei",sans-serif',
    serifTC: '"Noto Serif TC","Songti TC","PMingLiU",serif',
    minchoJP: '"Noto Serif TC","Hiragino Mincho ProN","Yu Mincho","Songti TC",serif',
    slab: '"Roboto Slab","Rockwell","Noto Serif TC","Songti TC",serif',
    condensed: '"Oswald","Avenir Next Condensed","Arial Narrow","Noto Sans TC",sans-serif',
    geometric: '"Montserrat","Avenir Next","Futura","Noto Sans TC","PingFang TC",sans-serif',
    playfair: '"Playfair Display","Baskerville","Hoefler Text","Noto Serif TC","Songti TC",serif',
    bodoni: '"Bodoni Moda","Bodoni 72","Didot","Noto Serif TC","Songti TC",serif',
    swiss: '"Inter","Helvetica Neue","Helvetica","Arial","Noto Sans TC","PingFang TC",sans-serif',
    fell: '"IM Fell English","Baskerville","Noto Serif TC","Songti TC",serif',
    oldstd: '"Old Standard TT","Georgia","Noto Serif TC","Songti TC",serif',
    grotesk: '"Space Grotesk","Noto Sans TC","PingFang TC",sans-serif',
    narrow: '"Barlow Condensed","Oswald","Arial Narrow","Noto Sans TC",sans-serif',
    dmserif: '"DM Serif Display","Noto Serif TC","Songti TC",serif',
    archivo: '"Archivo","Helvetica Neue","Noto Sans TC","PingFang TC",sans-serif',
    mono: '"IBM Plex Mono","SFMono-Regular","Menlo","Noto Sans TC",monospace',
    syne: '"Syne","Noto Sans TC","PingFang TC",sans-serif',
  };

  /** 色票（palette）：只有顏色。地域骨架可以搭配不同色票。 */
  const PALETTES = {
    'global-ink': { background: '#F4F0E8', surface: '#FBF8F2', surfaceElevated: '#ECE5D9', textPrimary: '#26231F', textSecondary: '#655C52', textMuted: '#968C80', border: '#DDD4C6',
      primary: '#24495A', primaryDark: '#163240', secondary: '#8A6A4C', accent: '#C27A38', mapLand: '#E8E0D1', mapWater: '#C7D6D8', mapBoundary: '#B3A791', mapHighlight: '#C27A38',
      visited: '#2F6A60', wantToVisit: '#C27A38', favorite: '#B4524A', revisit: '#7A5A8C', success: '#5C7F58', warning: '#B5822F', error: '#A6402F', info: '#386A8C' },
    'tw-brick': { background: '#EEEBE5', surface: '#F9F7F3', surfaceElevated: '#E2DDD4', textPrimary: '#1E2226', textSecondary: '#4C5257', textMuted: '#848A8F', border: '#D9CDBA', primary: '#B23A26', primaryDark: '#7A2416', secondary: '#1E5A5A', accent: '#C9962F', mapLand: '#FBF7F0', mapWater: '#C9DCD9', mapBoundary: '#2B2F33', mapHighlight: '#B23A26', visited: '#1E5A5A', wantToVisit: '#C9962F', favorite: '#B23A26', revisit: '#2B2F33', success: '#3E7A52', warning: '#B5822A', error: '#B3261E', info: '#1E5A7A' },
    'jp-sumi': { background: '#F8F5EE', surface: '#FDFBF6', surfaceElevated: '#ECE5D6', textPrimary: '#1A1A1A', textSecondary: '#4F4C46', textMuted: '#8C877E', border: '#D9D1C1', primary: '#1F3A5F', primaryDark: '#112440', secondary: '#2E5A43', accent: '#C9402A', mapLand: '#FCF9F2', mapWater: '#E3DCCB', mapBoundary: '#2A2622', mapHighlight: '#C9402A', visited: '#1F3A5F', wantToVisit: '#C9402A', favorite: '#C9402A', revisit: '#2E5A43', success: '#3F6E4E', warning: '#A47A2C', error: '#A3301F', info: '#1F3A5F' },
    'us-heritage': { background: '#F3EAD6', surface: '#FAF4E6', surfaceElevated: '#E6DABF', textPrimary: '#16181D', textSecondary: '#46433D', textMuted: '#7E776B', border: '#D6C6A6', primary: '#A8231A', primaryDark: '#6E140E', secondary: '#1B2A4A', accent: '#C49A33', mapLand: '#FAF4E6', mapWater: '#C9D2D8', mapBoundary: '#16181D', mapHighlight: '#A8231A', visited: '#1B2A4A', wantToVisit: '#C49A33', favorite: '#A8231A', revisit: '#4D6A3A', success: '#3F6E3D', warning: '#B07D17', error: '#B11F1F', info: '#1B2A4A' },
    // 韓國（2026-11-15 重新定義）Seoul Contemporary Magazine：暖白底、炭黑字；首爾櫻桃紅只當 Accent，現代藍與珊瑚為輔
    'kr-seoul': { background: '#F3F4F7', surface: '#FFFFFF', surfaceElevated: '#E6E9F0', textPrimary: '#1E1E22', textSecondary: '#4A4A52', textMuted: '#8A8A93', border: '#E3DFD7', primary: '#D2405E', primaryDark: '#8E2340', secondary: '#2F5BD3', accent: '#EE8A6A', mapLand: '#F1EDE6', mapWater: '#DCE5F3', mapBoundary: '#1E1E22', mapHighlight: '#D2405E', visited: '#2F5BD3', wantToVisit: '#EE8A6A', favorite: '#D2405E', revisit: '#2F5BD3', success: '#2E7D5B', warning: '#B97A12', error: '#B4233F', info: '#2F5BD3' },
    'fr-burgundy': { background: '#F7F1E6', surface: '#FCF8F1', surfaceElevated: '#EDE4D3', textPrimary: '#2B2A2C', textSecondary: '#55524F', textMuted: '#8E8880', border: '#DCD1BF', primary: '#6E1E2E', primaryDark: '#47121D', secondary: '#1F2E52', accent: '#7A7A45', mapLand: '#FCF8F1', mapWater: '#C8CFD9', mapBoundary: '#2B2A2C', mapHighlight: '#6E1E2E', visited: '#1F2E52', wantToVisit: '#7A7A45', favorite: '#6E1E2E', revisit: '#7A7A45', success: '#56704F', warning: '#A07A35', error: '#A1282B', info: '#1F2E52' },
    'it-terracotta': { background: '#EED9B8', _bg0: '#F2E2C6', surface: '#F7E9D2', surfaceElevated: '#E2C69C', textPrimary: '#2C1A12', textSecondary: '#5B4130', textMuted: '#8F7258', border: '#D9BE95', primary: '#B4532E', primaryDark: '#6E2230', secondary: '#3A2318', accent: '#6B6A2E', mapLand: '#F3E2C4', mapWater: '#C78F6E', mapBoundary: '#6E2230', mapHighlight: '#B4532E', visited: '#6E2230', wantToVisit: '#6B6A2E', favorite: '#B4532E', revisit: '#6B6A2E', success: '#58723F', warning: '#B27C22', error: '#A52A1F', info: '#3F6070' },
    // 瑞士（2026-11-15 重新定義）Swiss Modern Alpine Editorial：紙白底、炭黑字、瑞士紅；高山藍、松綠、石灰為輔
    'ch-alpine': { background: '#F6F5F1', surface: '#FFFFFF', surfaceElevated: '#E7E5DF', textPrimary: '#1B1C1E', textSecondary: '#45474B', textMuted: '#85878B', border: '#D4D2CB', primary: '#E2231A', primaryDark: '#A8160F', secondary: '#2E5E8C', accent: '#3E6B55', mapLand: '#EDECE7', mapWater: '#D2E2EE', mapBoundary: '#1B1C1E', mapHighlight: '#E2231A', visited: '#2E5E8C', wantToVisit: '#3E6B55', favorite: '#E2231A', revisit: '#2E5E8C', success: '#3E6B55', warning: '#B37A12', error: '#B3170F', info: '#2E5E8C' },
    'uk-gazette': { background: '#EFE3C6', surface: '#F8F1DF', surfaceElevated: '#E6D8B6', textPrimary: '#221B14', textSecondary: '#55463A', textMuted: '#8A7860', border: '#CDB990', primary: '#1F4A33', primaryDark: '#12301F', secondary: '#1E2A44', accent: '#6E1F1F', mapLand: '#F6EEDA', mapWater: '#C9D0C2', mapBoundary: '#4A3A2A', mapHighlight: '#6E1F1F', visited: '#1F4A33', wantToVisit: '#C9A03A', favorite: '#6E1F1F', revisit: '#1E2A44', success: '#2F6B3E', warning: '#C9A03A', error: '#9E2A22', info: '#1E2A44' },
    // 2026-11-15 新增 4 國：每個都有明確主色、輔色、Accent，背景不是同一種米白
    'th-mango': { background: '#FFF7E6', surface: '#FFFFFF', surfaceElevated: '#FFE6A8', textPrimary: '#17150F', textSecondary: '#46413A', textMuted: '#7F7766', border: '#EBD9AE', primary: '#E2432B', primaryDark: '#A52814', secondary: '#0E7A57', accent: '#F5B21B', mapLand: '#FFF0CC', mapWater: '#A6D8EE', mapBoundary: '#17150F', mapHighlight: '#E2432B', visited: '#0E7A57', wantToVisit: '#F5B21B', favorite: '#E2432B', revisit: '#2C8FCB', success: '#16794F', warning: '#B57B05', error: '#C0261A', info: '#2C8FCB' },
    'es-sol': { background: '#FAF1E2', surface: '#FFF9F0', surfaceElevated: '#F2DCBC', textPrimary: '#1D1915', textSecondary: '#4D4034', textMuted: '#8A7863', border: '#E0C9A8', primary: '#B4442A', primaryDark: '#7A2A16', secondary: '#1E3A70', accent: '#E89F1C', mapLand: '#F6E3C4', mapWater: '#B9CDE6', mapBoundary: '#1D1915', mapHighlight: '#B4442A', visited: '#1E3A70', wantToVisit: '#E89F1C', favorite: '#B4442A', revisit: '#6E7A2D', success: '#5C7A2D', warning: '#B37812', error: '#A8281B', info: '#1E3A70' },
    'au-coast': { background: '#F7F5F0', surface: '#FFFFFF', surfaceElevated: '#EBDDC2', textPrimary: '#1C2124', textSecondary: '#454D52', textMuted: '#7D8589', border: '#DCD3C2', primary: '#0B6E8E', primaryDark: '#064A61', secondary: '#4F8466', accent: '#EF6F4A', mapLand: '#EEDFC1', mapWater: '#86C7DC', mapBoundary: '#1C2124', mapHighlight: '#EF6F4A', visited: '#0B6E8E', wantToVisit: '#EF6F4A', favorite: '#EF6F4A', revisit: '#4F8466', success: '#3F7A55', warning: '#B87A1A', error: '#B8341E', info: '#0B6E8E' },
    'mx-color': { background: '#FFF4EA', surface: '#FFFFFF', surfaceElevated: '#FFD7C2', textPrimary: '#161320', textSecondary: '#463F52', textMuted: '#7E7688', border: '#F0D2BE', primary: '#E0414B', primaryDark: '#A1212A', secondary: '#12857A', accent: '#E5A818', mapLand: '#FFE6C6', mapWater: '#8FD1C6', mapBoundary: '#1E2F78', mapHighlight: '#E0414B', visited: '#1E2F78', wantToVisit: '#E5A818', favorite: '#E0414B', revisit: '#12857A', success: '#12857A', warning: '#B9850A', error: '#B71C25', info: '#1E2F78' },
    // 骨架不變、換色的示範（Japan + Blue / Japan + Green / USA + Green …）
    'alt-blue': { primary: '#1F4E79', primaryDark: '#11304D', accent: '#3C7CB0', mapHighlight: '#1F4E79', visited: '#1F4E79', favorite: '#9C3B44' },
    'alt-green': { primary: '#2F5D45', primaryDark: '#1A3A2A', accent: '#7A8F3C', mapHighlight: '#2F5D45', visited: '#2F5D45', favorite: '#9C3B44' },
    'okinawa-coral': { primary: '#C4553F', primaryDark: '#7E2F22', accent: '#2E7F8C', mapWater: '#B9D9DB', mapHighlight: '#C4553F', wantToVisit: '#2E7F8C' },
  };

  /** 主題（骨架＋預設色票）。scope：global／country／region／trip。parent 為繼承來源（預設上一層）。 */
  const THEMES = {
    global: { id: 'global', scope: 'global', name: '我的旅行地圖', nameEn: 'Modern Editorial × Cartographic × Personal Archive', palette: 'global-ink',
      typography: { headingFont: FONT.serifTC, bodyFont: FONT.sansTC, metadataFont: FONT.swiss, headingWeight: 900, letterSpacing: '0.01em', headingScale: 1, headingCase: 'none', kickerCase: 'uppercase', kickerTracking: '0.18em', numeralFont: FONT.serifTC },
      visual: { grid: 'editorial', spacing: 1, density: 'balanced', radius: '8px', borderWidth: '1px', shadow: 'none', photoRatio: '3/2', imageTreatment: 'natural', coverStyle: 'atlas', headingStyle: 'kicker', labelStyle: 'outline', buttonStyle: 'soft', cardStyle: 'quiet', dividerStyle: 'hairline', rowStyle: 'hairline', decorativeLevel: 1 },
      map: { style: 'atlas', boundaryWidth: 0.6, labelCase: 'none' } },
    tw: { id: 'tw', scope: 'country', country: 'TW', name: '台灣現代城市', nameEn: 'Taiwanese Modern Urban / Neo-Typography', palette: 'tw-brick',
      typography: { headingFont: FONT.serifTC, bodyFont: FONT.sansTC, metadataFont: FONT.sansTC, headingWeight: 900, letterSpacing: '0.02em', headingScale: 1.12, kickerCase: 'none', kickerTracking: '0.06em' },
      visual: { grid: 'fields', spacing: 0.95, density: 'balanced', radius: '3px', photoRatio: '3/2', imageTreatment: 'documentary', coverStyle: 'wayfinding', headingStyle: 'bar', labelStyle: 'block', buttonStyle: 'square', cardStyle: 'fields', dividerStyle: 'bar', rowStyle: 'wayfinding', decorativeLevel: 1 },
      map: { style: 'wayfinding', boundaryWidth: 0.8 } },
    jp: { id: 'jp', scope: 'country', country: 'JP', name: '日本極簡檔案', nameEn: 'Japanese Minimalist / Archival', palette: 'jp-sumi',
      typography: { headingFont: FONT.minchoJP, metadataFont: FONT.swiss, headingWeight: 400, letterSpacing: '0.14em', headingScale: 0.92, kickerCase: 'uppercase', kickerTracking: '0.32em' },
      visual: { grid: 'archive', spacing: 1.35, density: 'airy', radius: '0px', borderWidth: '0.5px', photoRatio: '3/2', imageTreatment: 'photobook', coverStyle: 'archival', headingStyle: 'catalogue', labelStyle: 'hairline', buttonStyle: 'hairline', cardStyle: 'none', dividerStyle: 'hairline', rowStyle: 'catalogue', decorativeLevel: 0 },
      map: { style: 'hairline', boundaryWidth: 0.4 } },
    us: { id: 'us', scope: 'country', country: 'US', name: '美國公路旅行誌', nameEn: 'American Editorial / Utilitarian', palette: 'us-heritage',
      typography: { headingFont: FONT.slab, metadataFont: FONT.condensed, headingWeight: 800, letterSpacing: '0', headingScale: 1.3, headingCase: 'uppercase', kickerCase: 'uppercase', kickerTracking: '0.12em', numeralFont: FONT.slab },
      visual: { grid: 'asymmetric', spacing: 1, density: 'bold', radius: '0px', borderWidth: '3px', photoRatio: '16/9', imageTreatment: 'fullbleed', coverStyle: 'poster', headingStyle: 'thickrule', labelStyle: 'caps', buttonStyle: 'block', cardStyle: 'ruled', dividerStyle: 'thick', rowStyle: 'milemarker', decorativeLevel: 2 },
      map: { style: 'route', boundaryWidth: 1.4, labelCase: 'uppercase' } },
    kr: { id: 'kr', scope: 'country', country: 'KR', name: '首爾當代生活誌', nameEn: 'Seoul Contemporary Magazine', palette: 'kr-seoul',
      typography: { headingFont: FONT.swiss, bodyFont: FONT.sansTC, metadataFont: FONT.swiss, headingWeight: 800, letterSpacing: '-0.035em', headingScale: 1.4, headingCase: 'none', kickerCase: 'uppercase', kickerTracking: '0.14em', numeralFont: FONT.swiss },
      visual: { grid: 'seoul', spacing: 1.1, density: 'balanced', radius: '2px', borderWidth: '1px', photoRatio: '4/5', imageTreatment: 'seoul', coverStyle: 'seoul', headingStyle: 'seoul', labelStyle: 'seoul', buttonStyle: 'seoul', cardStyle: 'none', dividerStyle: 'hairline', rowStyle: 'seoul', decorativeLevel: 1 },
      map: { style: 'seoul', boundaryWidth: 0.6 } },
    fr: { id: 'fr', scope: 'country', country: 'FR', name: '法國當代藝文誌', nameEn: 'French Contemporary Editorial', palette: 'fr-burgundy',
      typography: { headingFont: FONT.playfair, metadataFont: FONT.playfair, headingWeight: 400, letterSpacing: '0', headingScale: 1.2, headingStyleItalic: true, kickerCase: 'none', kickerTracking: '0.02em' },
      visual: { grid: 'gallery', spacing: 1.3, density: 'airy', radius: '0px', borderWidth: '0.5px', photoRatio: '4/5', imageTreatment: 'gallery', coverStyle: 'gallery', headingStyle: 'caption', labelStyle: 'italic', buttonStyle: 'underline', cardStyle: 'none', dividerStyle: 'short', rowStyle: 'caption', decorativeLevel: 0 },
      map: { style: 'editorial', boundaryWidth: 0.5 } },
    it: { id: 'it', scope: 'country', country: 'IT', name: '義大利時尚生活誌', nameEn: 'Italian Fashion & Lifestyle Editorial', palette: 'it-terracotta',
      typography: { headingFont: FONT.bodoni, metadataFont: FONT.bodoni, headingWeight: 700, letterSpacing: '-0.01em', headingScale: 1.75, kickerCase: 'uppercase', kickerTracking: '0.22em', numeralFont: FONT.bodoni },
      visual: { grid: 'dramatic', spacing: 1.15, density: 'balanced', radius: '0px', borderWidth: '1px', photoRatio: '2/3', imageTreatment: 'fashion', coverStyle: 'fashion', headingStyle: 'serifcaps', labelStyle: 'smallcaps', buttonStyle: 'underline', cardStyle: 'none', dividerStyle: 'hairline', rowStyle: 'alternating', decorativeLevel: 1 },
      map: { style: 'editorial', boundaryWidth: 0.7 } },
    ch: { id: 'ch', scope: 'country', country: 'CH', name: '瑞士現代高山誌', nameEn: 'Swiss Modern Alpine Editorial', palette: 'ch-alpine',
      typography: { headingFont: FONT.swiss, bodyFont: FONT.swiss, metadataFont: FONT.mono, headingWeight: 700, letterSpacing: '-0.025em', headingScale: 1.3, headingCase: 'none', kickerCase: 'uppercase', kickerTracking: '0.08em', numeralFont: FONT.swiss },
      visual: { grid: 'alpine', spacing: 1, density: 'balanced', radius: '0px', borderWidth: '1px', photoRatio: '3/2', imageTreatment: 'alpine', coverStyle: 'alpine', headingStyle: 'alpine', labelStyle: 'alpine', buttonStyle: 'alpine', cardStyle: 'none', dividerStyle: 'hairline', rowStyle: 'alpine', decorativeLevel: 1 },
      map: { style: 'alpine', boundaryWidth: 0.8 } },
    uk: { id: 'uk', scope: 'country', country: 'GB', name: '英國復古旅行指南', nameEn: 'British Vintage / Editorial', palette: 'uk-gazette',
      typography: { headingFont: FONT.fell, bodyFont: FONT.sansTC, metadataFont: FONT.oldstd, headingWeight: 400, letterSpacing: '0.01em', headingScale: 1.2, headingCase: 'none', kickerCase: 'uppercase', kickerTracking: '0.2em', numeralFont: FONT.oldstd },
      visual: { grid: 'gazette', spacing: 1.05, density: 'balanced', radius: '0px', borderWidth: '1px', photoRatio: '4/3', imageTreatment: 'engraving', coverStyle: 'gazette', headingStyle: 'ornament', labelStyle: 'smallcaps', buttonStyle: 'hairline', cardStyle: 'ruled', dividerStyle: 'ornament', rowStyle: 'timetable', decorativeLevel: 4 },
      map: { style: 'antique', boundaryWidth: 0.6 } },
    // ── 2026-11-15 新增：09 泰國、10 西班牙、11 澳洲、12 墨西哥（骨架、字體、地圖處理都是新的，不是既有主題換色） ──
    th: { id: 'th', scope: 'country', country: 'TH', name: '泰國當代熱帶誌', nameEn: 'Thai Contemporary / Tropical Editorial', palette: 'th-mango',
      typography: { headingFont: FONT.grotesk, bodyFont: FONT.sansTC, metadataFont: FONT.narrow, headingWeight: 700, letterSpacing: '-0.02em', headingScale: 1.3, headingCase: 'none', kickerCase: 'uppercase', kickerTracking: '0.1em', numeralFont: FONT.grotesk },
      visual: { grid: 'tropical', spacing: 1.05, density: 'bold', radius: '14px', borderWidth: '0px', photoRatio: '4/5', imageTreatment: 'tropical', coverStyle: 'tropical', headingStyle: 'tab', labelStyle: 'pill', buttonStyle: 'pill', cardStyle: 'block', dividerStyle: 'space', rowStyle: 'market', decorativeLevel: 2 },
      map: { style: 'tropical', boundaryWidth: 0.7 } },
    es: { id: 'es', scope: 'country', country: 'ES', name: '西班牙地中海誌', nameEn: 'Spanish Modern Editorial / Mediterranean', palette: 'es-sol',
      typography: { headingFont: FONT.dmserif, bodyFont: FONT.sansTC, metadataFont: FONT.swiss, headingWeight: 400, letterSpacing: '-0.01em', headingScale: 1.45, headingCase: 'none', kickerCase: 'uppercase', kickerTracking: '0.24em', numeralFont: FONT.dmserif },
      visual: { grid: 'plaza', spacing: 1.15, density: 'balanced', radius: '0px', borderWidth: '1px', photoRatio: '3/4', imageTreatment: 'architecture', coverStyle: 'plaza', headingStyle: 'number', labelStyle: 'caps', buttonStyle: 'solid', cardStyle: 'tile', dividerStyle: 'thickthin', rowStyle: 'plaza', decorativeLevel: 2 },
      map: { style: 'mediterranean', boundaryWidth: 0.8 } },
    au: { id: 'au', scope: 'country', country: 'AU', name: '澳洲海岸戶外誌', nameEn: 'Australian Contemporary / Coastal Editorial', palette: 'au-coast',
      typography: { headingFont: FONT.archivo, bodyFont: FONT.sansTC, metadataFont: FONT.mono, headingWeight: 800, letterSpacing: '-0.025em', headingScale: 1.2, headingCase: 'none', kickerCase: 'uppercase', kickerTracking: '0.06em', numeralFont: FONT.archivo },
      visual: { grid: 'coastal', spacing: 1.1, density: 'open', radius: '6px', borderWidth: '1px', photoRatio: '21/9', imageTreatment: 'wide', coverStyle: 'coastal', headingStyle: 'trail', labelStyle: 'tag', buttonStyle: 'outline', cardStyle: 'field', dividerStyle: 'contour', rowStyle: 'trail', decorativeLevel: 1 },
      map: { style: 'coastal', boundaryWidth: 1.3 } },
    mx: { id: 'mx', scope: 'country', country: 'MX', name: '墨西哥色彩當代誌', nameEn: 'Mexican Contemporary / Color Editorial', palette: 'mx-color',
      typography: { headingFont: FONT.syne, bodyFont: FONT.sansTC, metadataFont: FONT.grotesk, headingWeight: 800, letterSpacing: '-0.02em', headingScale: 1.5, headingCase: 'uppercase', kickerCase: 'uppercase', kickerTracking: '0.08em', numeralFont: FONT.syne },
      visual: { grid: 'colorblock', spacing: 1, density: 'bold', radius: '0px', borderWidth: '0px', photoRatio: '1/1', imageTreatment: 'colorblock', coverStyle: 'colorblock', headingStyle: 'block', labelStyle: 'block', buttonStyle: 'block', cardStyle: 'mixed', dividerStyle: 'color', rowStyle: 'color', decorativeLevel: 2 },
      map: { style: 'color', boundaryWidth: 0.9 } },
    // Region：沒有指定的值繼承 Japan（字體、骨架），只改色彩
    'jp-okinawa': { id: 'jp-okinawa', scope: 'region', country: 'JP', region: 'jp-okinawa', parent: 'jp', name: '沖繩（繼承日本骨架）', nameEn: 'Okinawa — inherits Japan', palette: 'okinawa-coral' },
  };
  /** 哪些國家先用哪個骨架（未來新增國家只要加一行設定，或加一個新 Theme） */
  const COUNTRY_THEME = { TW: 'tw', JP: 'jp', US: 'us', KR: 'kr', FR: 'fr', IT: 'it', CH: 'ch', GB: 'uk', IE: 'uk', TH: 'th', ES: 'es', AU: 'au', NZ: 'au', MX: 'mx' };
  const REGION_THEME = { 'jp-okinawa': 'jp-okinawa' };

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const merge = (a, b) => { const o = Object.assign({}, a); for (const [k, v] of Object.entries(b || {})) o[k] = isObj(v) && isObj(o[k]) ? merge(o[k], v) : v; return o; };
  /** 這個主題的完整繼承鏈：Global → Country → Region → Trip */
  function chainOf(id) {
    const out = []; let t = THEMES[id]; const seen = new Set();
    while (t && !seen.has(t.id)) { out.unshift(t); seen.add(t.id); t = THEMES[t.parent || (t.scope === 'region' || t.scope === 'trip' ? (COUNTRY_THEME[t.country] || 'global') : t.scope === 'country' ? 'global' : null)]; }
    if (out[0] && out[0].id !== 'global') out.unshift(THEMES.global);
    return out;
  }
  /** 解析：每一層只寫自己要改的值；色票先依各層 palette 疊上，再疊各層 colors 覆寫 */
  function resolve(id, extra) {
    const chain = chainOf(id); if (extra) chain.push(extra);
    let r = { colors: {}, typography: {}, visual: {}, map: {}, chain: chain.map((t) => t.id) };
    for (const t of chain) {
      if (t.palette) r.colors = merge(r.colors, PALETTES[t.palette] || {});
      r = merge(r, { colors: t.colors || {}, typography: t.typography || {}, visual: t.visual || {}, map: t.map || {} });
      for (const k of ['id', 'scope', 'country', 'region', 'tripId', 'name', 'nameEn']) if (t[k] != null) r[k] = t[k];
    }
    return r;
  }
  /** 依內容脈絡挑主題：Trip（有指定）→ Region → Country → Global */
  function themeIdFor(ctx) {
    ctx = ctx || {};
    if (ctx.tripThemeId && THEMES[ctx.tripThemeId]) return ctx.tripThemeId;
    if (ctx.regionId && REGION_THEME[ctx.regionId]) return REGION_THEME[ctx.regionId];
    if (ctx.countryId && COUNTRY_THEME[ctx.countryId]) return COUNTRY_THEME[ctx.countryId];
    return 'global';
  }

  /** Theme → CSS 變數（顏色走既有 Token 系統；結構走 --rt-* 變數；骨架走 data-rt-* 屬性） */
  function cssVars(r) {
    const TT = root.TMThemes, c = r.colors;
    const base = { background: c.background, surface: c.surface, surfaceSecondary: c.surfaceElevated, surfaceTertiary: TT.mix(c.surfaceElevated, c.border, 0.5), primary: c.primary, primaryDark: c.primaryDark,
      primaryLight: TT.mix(c.primary, c.surface, 0.28), accent: c.accent, accentSecondary: c.secondary, text: c.textPrimary, textSecondary: c.textSecondary, textMuted: c.textMuted,
      border: c.border, borderStrong: TT.mix(c.textPrimary, c.background, 0.22), favorite: c.favorite, success: c.success, warning: c.warning, error: c.error, info: c.info,
      overlay: 'rgba(0,0,0,.32)', shadow: 'rgba(0,0,0,.14)' };
    const t = TT.derive(base);
    // 可讀性：文字對背景至少 7:1、次要 4.5:1；語意色（錯誤、警告、成功）維持可辨識，不被主題吃掉
    for (const bg of [t.background, t.surface]) { t.text = TT.ensure(t.text, bg, 7); t.textSecondary = TT.ensure(t.textSecondary, bg, 4.5); t.textMuted = TT.ensure(t.textMuted, bg, 2.8); }
    for (const k of ['success', 'warning', 'error', 'info']) t[k] = TT.ensure(t[k], t.surface, 3);
    // 地圖：色彩跟著 Theme，但仍以辨識度為優先
    t.mapLand = c.mapLand; t.map = c.mapWater; t.mapBorder = c.mapBoundary; t.mapSeaHi = TT.mix(c.surface, c.mapWater, 0.5);
    t.mapVisited0 = c.mapLand; t.mapVisited1 = TT.mix(c.visited, c.mapLand, 0.3); t.mapVisited2 = TT.mix(c.visited, c.mapLand, 0.48); t.mapVisited3 = TT.mix(c.visited, c.mapLand, 0.66); t.mapVisited4 = TT.mix(c.visited, c.mapLand, 0.84); t.mapVisited5 = c.visited;
    t.mapHighlight = c.mapHighlight; t.visited = c.visited; t.want = c.wantToVisit; t.revisit = c.revisit;
    const vars = {};
    for (const [k, v] of Object.entries(t)) { vars[TT.kebab(k)] = v; vars['--color-' + TT.kebab(k).slice(2)] = v; }
    const ty = r.typography, vi = r.visual;
    Object.assign(vars, {
      '--rt-head-font': ty.headingFont, '--rt-body-font': ty.bodyFont, '--rt-meta-font': ty.metadataFont, '--rt-num-font': ty.numeralFont || ty.headingFont,
      '--rt-head-weight': String(ty.headingWeight), '--rt-head-tracking': ty.letterSpacing, '--rt-head-scale': String(ty.headingScale), '--rt-head-case': ty.headingCase || 'none',
      '--rt-head-style': ty.headingStyleItalic ? 'italic' : 'normal', '--rt-kicker-case': ty.kickerCase || 'uppercase', '--rt-kicker-tracking': ty.kickerTracking || '0.16em',
      '--rt-radius': vi.radius, '--rt-border': vi.borderWidth, '--rt-shadow': vi.shadow || 'none', '--rt-photo-ratio': vi.photoRatio, '--rt-space': String(vi.spacing),
      '--font': ty.bodyFont, '--r-card': vi.radius, '--r-ctl': vi.radius, '--r-chip': vi.radius === '0px' ? '0px' : vi.radius,
      '--map-style': (r.map && r.map.style) || 'atlas', '--map-boundary-w': String((r.map && r.map.boundaryWidth) || 0.6),
    });
    return vars;
  }
  function attrs(r) {
    const v = r.visual;
    return { rt: r.id, rtScope: r.scope, rtCover: v.coverStyle, rtGrid: v.grid, rtHeading: v.headingStyle, rtLabel: v.labelStyle, rtButton: v.buttonStyle, rtCard: v.cardStyle, rtDivider: v.dividerStyle, rtRow: v.rowStyle, rtDensity: v.density, rtImage: v.imageTreatment, rtDeco: String(v.decorativeLevel) };
  }
  /** 套用在元素上（整頁＝<html>；比較頁＝每一個 section） */
  function applyTo(el, r) {
    const st = el.style;
    for (const [k, v] of Object.entries(cssVars(r))) st.setProperty(k, v);
    Object.assign(el.dataset, attrs(r));
    return r;
  }
  /** 只輸出 inline style 字串（比較頁用） */
  function inlineStyle(r) { return Object.entries(cssVars(r)).map(([k, v]) => k + ':' + v).join(';'); }
  function dataAttrs(r) { return Object.entries(attrs(r)).map(([k, v]) => 'data-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + '="' + String(v).replace(/"/g, '&quot;') + '"').join(' '); }

  /** 國家主題清單（唯一來源）：順序、編號、中文名、一句話特色。其他檔案都讀這裡，新增國家只改這一處＋主題本身。 */
  const RT = {
    ORDER: ['tw', 'jp', 'us', 'kr', 'fr', 'it', 'ch', 'uk', 'th', 'es', 'au', 'mx'],
    NAME_ZH: { tw: '台灣', jp: '日本', us: '美國', kr: '韓國', fr: '法國', it: '義大利', ch: '瑞士', uk: '英國', th: '泰國', es: '西班牙', au: '澳洲', mx: '墨西哥' },
    LINE: { tw: '城市出版物：黑體明體對比、路線編號、公共指標', jp: '檔案出版物：直橫混排、編號、細框、精準留白', us: '報紙與公路帳本：粗標題、大數字、粗橫線',
      kr: '首爾生活誌：英韓中三層標題、不對稱 7／5 欄、頁碼與編輯註記', fr: '當代藝文雜誌：不對稱、跨欄大標、頁碼與註腳', it: '時尚生活誌：戲劇化構圖、超大襯線、陶土色',
      ch: '高山旅行出版：嚴格網格、座標與等高線、大幅風景、精準編號', uk: '復古旅行指南：雙線框、章節花飾、時刻表點線',
      th: '熱帶城市雜誌：芒果黃色塊、圓角標籤、粗無襯線、市場價目感', es: '地中海雜誌：大型襯線、拱形、粗細對比、雜誌編號',
      au: '海岸戶外誌：寬幅圖、等高線、步道標籤、座標與距離', mx: '色彩當代誌：大色塊分區、超大數字、不同尺寸卡片' },
  };
  RT.NO = Object.fromEntries(RT.ORDER.map((id, i) => [id, String(i + 1).padStart(2, '0')]));
  RT.has = (id) => RT.ORDER.includes(id);

  root.TMRegional = { RT, FONT, PALETTES, THEMES, COUNTRY_THEME, REGION_THEME, chainOf, resolve, themeIdFor, cssVars, attrs, applyTo, inlineStyle, dataAttrs, merge,
    /** 未來新增國家：TMRegional.register({ id:'gb', scope:'country', country:'GB', palette:'…', typography:{…}, visual:{…} }) */
    register(t) { THEMES[t.id] = t; if (t.scope === 'country' && t.country) COUNTRY_THEME[t.country] = t.id; if (t.scope === 'region' && t.region) REGION_THEME[t.region] = t.id; },
    registerPalette(id, p) { PALETTES[id] = p; } };
})(typeof globalThis !== 'undefined' ? globalThis : window);
