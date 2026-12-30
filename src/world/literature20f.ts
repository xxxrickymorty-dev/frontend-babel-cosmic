import type { LiteraryBook, WorldPack } from './contracts';

const ACTS = [
  'Act I 古典史诗与神曲',
  'Act II 东亚俳句与人文',
  'Act III 都市现代与魔幻',
  'Act IV 科幻黄金与三体',
  'Act V 荒诞迷宫与巴别',
] as const;

type BookDraft = Omit<LiteraryBook, 'floorIndex' | 'slotIndex'>;

function bindBooks(floorIndex: number, drafts: BookDraft[]): LiteraryBook[] {
  return drafts.map((draft, slotIndex) => ({
    ...draft,
    floorIndex,
    slotIndex,
  }));
}

export const LITERATURE_20F_PACK: WorldPack = {
  id: 'world-literature-20f',
  name: 'BABEL · 20F',
  subtitle: '二十位作家螺旋文学图书馆',
  floors: [
    // ==================== ACT I: 古典史诗与神曲 (1F–4F) ====================
    {
      index: 0,
      id: '1F',
      actIndex: 0,
      actTitle: ACTS[0],
      title: '荷马 · 爱琴深海',
      subtitle: 'Homer · Odyssey & Iliad',
      region: '古希腊 · 约公元前8世纪',
      epigraph: '葡萄紫的海面起伏不息，每一道浪纹都记诵着归乡者的名字。',
      originalQuote: 'Ἄνδρα μοι ἔννεπε, Μοῦσα, πολύτροπον, ὃς μάλα πολλὰ πλάγχθη.',
      originalCitation: 'Ὅμηρος · Ὀδύσσεια',
      originalLang: 'grc',
      passages: [
        {
          lines: [
            'Ἄνδρα μοι ἔννεπε, Μοῦσα, πολύτροπον,',
            'ὃς μάλα πολλὰ πλάγχθη.',
          ],
          translation: '告诉我吧，缪斯，那位足智多谋、历经漂泊的人。',
          citation: 'Ὅμηρος · Ὀδύσσεια',
        },
        {
          lines: [
            'Οἵη περ φύλλων γενεή,',
            'τοίη δὲ καὶ ἀνδρῶν.',
          ],
          translation: '正如林间树叶的枯荣，世间人的世代亦复如此。',
          citation: 'Ὅμηρος · Ἰλιάς',
        },
        {
          lines: [
            'Τέτλαθι δή, κραδίη·',
            'καὶ κύντερον ἄλλο ποτ’ ἔτλης.',
          ],
          translation: '忍耐吧，我的心；你曾承受过更沉重的苦难。',
          citation: 'Ὅμηρος · Ὀδύσσεια XX',
        },
      ],
      artStyle: 'ink_blueprint',
      styleParams: { intensity: 0.78, outlineStrength: 0.36, painterlyRadius: 0.8, saturation: 0.98, warmShadowShift: 0.2, paperGrain: 0.42, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#0C3748', fog: '#144D5E', fogDensity: 0.0115,
        skyNadir: '#06212E', skyHorizon: '#1F6C7E', skyZenith: '#0A3B4F',
        hemiSky: '#68C2D2', hemiGround: '#1A4450', dirColor: '#C4F0FA', dirIntensity: 1.55,
        rimColor: '#58D6E6', rimIntensity: 0.95, envIntensity: 0.52,
        starOpacity: 0.0, stardustOpacity: 0.28, isLightBg: false, lanternColor: '#FFC060',
      },
      biomeId: 'homer_sea',
      hasActPortal: false,
      books: bindBooks(0, [
        { id: 'b01-odyssey', title: '奥德赛', author: '荷马 · Homer', region: '古希腊', era: '约公元前8世纪', work: 'Odyssey', excerpt: '告诉我吧，缪斯，那位足智多谋的漂泊者，在劫掠神圣的特洛伊城之后如何历经艰辛。', note: '以倒叙与海图意象构建了西方最早的归乡原型，口传韵律如潮汐般规整。', spineColor: '#1E3A5F' },
        { id: 'b01-iliad', title: '伊利亚特', author: '荷马 · Homer', region: '古希腊', era: '约公元前8世纪', work: 'Iliad', excerpt: '正如林间树叶的枯荣，世间人的世代亦复如此；秋风摇落旧叶，新春又催生新枝。', note: '在青铜刀剑与城墙长影之间，史诗凝视着人的有限性与荣誉的代价。', spineColor: '#7F2E28' },
        { id: 'b01-hymns', title: '荷马颂诗', author: '荷马 · Homer', region: '古希腊', era: '约公元前7世纪', work: 'Homeric Hymns', excerpt: '我歌唱波塞冬，震撼大地的神祇，深海与骏马的永恒主宰。', note: '三十三首献给诸神的短诗，保存了最古老的爱琴海航海祷词。', spineColor: '#3A5E7A' },
      ]),
    },
    {
      index: 1,
      id: '2F',
      actIndex: 0,
      actTitle: ACTS[0],
      title: '索福克勒斯 · 剧场',
      subtitle: 'Sophocles · Oedipus & Antigone',
      region: '古希腊 · 公元前5世纪',
      epigraph: '石阶围绕着空旷的舞台，凡人在命运的光束下辨认自己的倒影。',
      originalQuote: 'Πολλὰ τὰ δεινὰ κοὐδὲν ἀνθρώπου δεινότερον πέλει.',
      originalCitation: 'Σοφοκλῆς · Ἀντιγόνη',
      originalLang: 'grc',
      passages: [
        {
          lines: [
            'Πολλὰ τὰ δεινὰ κοὐδὲν',
            'ἀνθρώπου δεινότερον πέλει.',
          ],
          translation: '世间奇观无数，然再无一物比人更令人惊叹。',
          citation: 'Σοφοκλῆς · Ἀντιγόνη',
        },
        {
          lines: [
            'Μηδέν’ ὀλβίζειν, πρὶν ἂν',
            'τέρμα τοῦ βίου περάσῃ.',
          ],
          translation: '在生命尚未走到终点之前，切勿轻言谁真正幸福。',
          citation: 'Σοφοκλῆς · Οἰδίπους Τύραννος',
        },
        {
          lines: [
            'Οὔτοι συνέχθειν,',
            'ἀλλὰ συμφιλεῖν ἔφυν.',
          ],
          translation: '我生来是为了共爱，而非共恨。',
          citation: 'Σοφοκλῆς · Ἀντιγόνη',
        },
      ],
      artStyle: 'ink_blueprint',
      styleParams: { intensity: 0.8, outlineStrength: 0.42, painterlyRadius: 0.7, saturation: 0.96, warmShadowShift: 0.22, paperGrain: 0.36, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#DCE8F2', fog: '#EAE4D8', fogDensity: 0.0032,
        skyNadir: '#D8CEBA', skyHorizon: '#F3EDE0', skyZenith: '#7FAAD6',
        hemiSky: '#DCEAF8', hemiGround: '#92846E', dirColor: '#FFECD0', dirIntensity: 2.45,
        rimColor: '#D6E4F2', rimIntensity: 0.52, envIntensity: 0.64,
        starOpacity: 0, stardustOpacity: 0.03, isLightBg: true, lanternColor: '#E5A94C',
      },
      biomeId: 'sophocles_theater',
      hasActPortal: false,
      books: bindBooks(1, [
        { id: 'b02-oedipus', title: '俄狄浦斯王', author: '索福克勒斯 · Sophocles', region: '雅典', era: '公元前429年', work: 'Oedipus Rex', excerpt: '谁能在活着的每一天里，先于最后的日子，称自己真正幸福？', note: '亚里士多德推崇为悲剧结构典范：每一步追查真相都在收紧命运的圆环。', spineColor: '#9C8B74' },
        { id: 'b02-antigone', title: '安提戈涅', author: '索福克勒斯 · Sophocles', region: '雅典', era: '公元前441年', work: 'Antigone', excerpt: '世间奇观无数，但再没有比人更令人惊叹的存在。', note: '不成文的良知法与城邦成文法之间永恒的戏剧冲突。', spineColor: '#6D4C41' },
        { id: 'b02-electra', title: '厄勒克特拉', author: '索福克勒斯 · Sophocles', region: '雅典', era: '约公元前410年', work: 'Electra', excerpt: '沉默有时是另一种利刃，时间会替死者记下每一次回声。', note: '以极度克制的独白展示复仇与哀悼的心理张力。', spineColor: '#4A5568' },
      ]),
    },
    {
      index: 2,
      id: '3F',
      actIndex: 0,
      actTitle: ACTS[0],
      title: '李白 · 蜀道云山',
      subtitle: 'Li Bai · Tang Poetry & Mist',
      region: '中国唐代 · 8世纪',
      epigraph: '笔落惊风雨，飞瀑垂入万壑云烟，天地皆成一卷未干的长卷。',
      originalQuote: '飞流直下三千尺，疑是银河落九天。',
      originalCitation: '李白 · 望庐山瀑布',
      originalLang: 'zh',
      passages: [
        {
          lines: [
            '日照香炉生紫烟，遥看瀑布挂前川。',
            '飞流直下三千尺，疑是银河落九天。',
          ],
          citation: '李白 · 望庐山瀑布',
        },
        {
          lines: [
            '噫吁嚱，危乎高哉！',
            '蜀道之难，难于上青天。',
          ],
          citation: '李白 · 蜀道难',
        },
        {
          lines: [
            '君不见黄河之水天上来，',
            '奔流到海不复回。',
          ],
          citation: '李白 · 将进酒',
        },
      ],
      artStyle: 'ink_blueprint',
      styleParams: { intensity: 0.76, outlineStrength: 0.28, painterlyRadius: 0.9, saturation: 0.92, warmShadowShift: 0.22, paperGrain: 0.5, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#EFE7D6', fog: '#ECE4D4', fogDensity: 0.0052,
        skyNadir: '#DCD3C0', skyHorizon: '#F4EDE0', skyZenith: '#D8DEC8',
        hemiSky: '#F6F1E6', hemiGround: '#A09684', dirColor: '#FFF5E2', dirIntensity: 2.05,
        rimColor: '#A6B6BF', rimIntensity: 0.65, envIntensity: 0.64,
        starOpacity: 0, stardustOpacity: 0.06, isLightBg: true, lanternColor: '#DF9B46',
      },
      biomeId: 'libai_mountains',
      hasActPortal: false,
      books: bindBooks(2, [
        { id: 'b03-shudao', title: '蜀道难', author: '李白 · Li Bai', region: '盛唐', era: '约742年', work: 'Hard Roads in Shu', excerpt: '噫吁嚱，危乎高哉！蜀道之难，难于上青天。', note: '长短错落的乐府句式将山岚、飞瀑与奔腾想象熔铸为一幅立轴山水。', spineColor: '#2E3B46' },
        { id: 'b03-jiangjin', title: '将进酒', author: '李白 · Li Bai', region: '盛唐', era: '约752年', work: 'Bring in the Wine', excerpt: '君不见黄河之水天上来，奔流到海不复回。', note: '豪放与忧生并置，在时空浩瀚中举起杯中之月。', spineColor: '#5B4636' },
        { id: 'b03-lushan', title: '望庐山瀑布', author: '李白 · Li Bai', region: '盛唐', era: '约725年', work: 'Waterfall at Mount Lu', excerpt: '飞流直下三千尺，疑是银河落九天。', note: '二十八字间把水墨留白直接拉升至银河尺度。', spineColor: '#48606E' },
      ]),
    },
    {
      index: 3,
      id: '4F',
      actIndex: 0,
      actTitle: ACTS[0],
      title: '但丁 · 九重神曲',
      subtitle: 'Dante · Divine Comedy',
      region: '佛罗伦萨 · 14世纪',
      epigraph: '彩绘长窗漏下琥珀烛辉，九重金色天球在歌咏与星辉中缓缓旋转。',
      originalQuote: 'L’amor che move il sole e l’altre stelle.',
      originalCitation: 'Dante Alighieri · Paradiso',
      originalLang: 'it',
      passages: [
        {
          lines: [
            'L’amor che move il sole',
            'e l’altre stelle.',
          ],
          translation: '是那推动太阳与其他星辰的爱。',
          citation: 'Dante Alighieri · Paradiso XXXIII',
        },
        {
          lines: [
            'Nel mezzo del cammin di nostra vita',
            'mi ritrovai per una selva oscura.',
          ],
          translation: '在人生旅程的中途，我迷失在一片幽暗的森林。',
          citation: 'Dante Alighieri · Inferno I',
        },
        {
          lines: [
            'E quindi uscimmo',
            'a riveder le stelle.',
          ],
          translation: '于是我们走出幽暗，重新看见了群星。',
          citation: 'Dante Alighieri · Inferno XXXIV',
        },
      ],
      artStyle: 'ink_blueprint',
      styleParams: { intensity: 0.42, outlineStrength: 0.14, painterlyRadius: 0.4, saturation: 1.08, warmShadowShift: 0.35, paperGrain: 0.18, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#080B18', fog: '#101424', fogDensity: 0.0072,
        skyNadir: '#3E240E', skyHorizon: '#1E2238', skyZenith: '#050712',
        hemiSky: '#465B82', hemiGround: '#4A2C14', dirColor: '#8CA8D4', dirIntensity: 0.44,
        rimColor: '#E5AE58', rimIntensity: 0.68, envIntensity: 0.16,
        starOpacity: 0.96, stardustOpacity: 0.65, isLightBg: false, lanternColor: '#FFC468',
      },
      biomeId: 'dante_paradiso',
      hasActPortal: false,
      books: bindBooks(3, [
        { id: 'b04-inferno', title: '神曲 · 地狱篇', author: '但丁 · Dante Alighieri', region: '佛罗伦萨', era: '1320', work: 'Inferno', excerpt: '在人生旅程的中途，我迷失在一片幽暗的森林之中。', note: '三行韵脚严格如哥特肋拱，引领旅人自地底深渊走向群星。', spineColor: '#7C2D2D' },
        { id: 'b04-paradiso', title: '神曲 · 天堂篇', author: '但丁 · Dante Alighieri', region: '佛罗伦萨', era: '1320', work: 'Paradiso', excerpt: '是那推动太阳与其他星辰的爱。', note: '以几何光芒与九重同心天球，谱写出中世纪最宏伟的宇宙诗歌。', spineColor: '#B8893A' },
        { id: 'b04-vita', title: '新生', author: '但丁 · Dante Alighieri', region: '佛罗伦萨', era: '1294', work: 'La Vita Nuova', excerpt: '在我生命之书的记忆扉页上，写着一句标题：新的生活由此开始。', note: '散文与十四行诗交错，记录青年诗人与贝阿特丽切的精神初遇。', spineColor: '#4B384C' },
      ]),
    },

    // ==================== ACT II: 东亚俳句与人文 (5F–8F) ====================
    {
      index: 4,
      id: '5F',
      actIndex: 1,
      actTitle: ACTS[1],
      title: '松尾芭蕉 · 浮世道',
      subtitle: 'Basho · Narrow Road & Haiku',
      region: '日本江户 · 17世纪',
      epigraph: '朱红鸟居立于黛青浪涛，五七五音节之间落下一瓣樱雪。',
      originalQuote: '古池や 蛙飛びこむ 水の音',
      originalCitation: '松尾芭蕉 · 俳句',
      originalLang: 'ja',
      passages: [
        {
          lines: [
            '古池や',
            '蛙飛びこむ 水の音',
          ],
          translation: '古池静寂，青蛙跃入水声响。',
          citation: '松尾芭蕉 · 俳句',
        },
        {
          lines: [
            '月日は百代の過客にして、',
            '行かふ年も又旅人也。',
          ],
          translation: '日月乃百代之过客，逝去之年亦为旅人。',
          citation: '松尾芭蕉 · おくのほそ道',
        },
        {
          lines: [
            '旅に病んで',
            '夢は枯野を かけ廻る',
          ],
          translation: '羁旅染病，梦魂仍绕枯野驰。',
          citation: '松尾芭蕉 · 辞世句',
        },
      ],
      artStyle: 'ukiyoe',
      styleParams: { intensity: 0.94, outlineStrength: 0.78, painterlyRadius: 0.8, saturation: 1.12, warmShadowShift: 0.25, paperGrain: 0.58, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#DCE4EC', fog: '#DEE5EC', fogDensity: 0.0068,
        skyNadir: '#264666', skyHorizon: '#EFE8DA', skyZenith: '#5D88B0',
        hemiSky: '#F8F4EA', hemiGround: '#3E5E7A', dirColor: '#FFF3DA', dirIntensity: 2.25,
        rimColor: '#D65A48', rimIntensity: 0.65, envIntensity: 0.68,
        starOpacity: 0, stardustOpacity: 0.08, isLightBg: true, lanternColor: '#F07152',
      },
      biomeId: 'basho_ukiyoe',
      hasActPortal: true,
      books: bindBooks(4, [
        { id: 'b05-okuno', title: '奥州小道', author: '松尾芭蕉 · Matsuo Basho', region: '江户', era: '1694', work: 'The Narrow Road to the Deep North', excerpt: '日月乃百代之过客，逝去之年亦为旅人。', note: '以行脚日记串联俳句，将一瞬风景凝结为永恒的留白与余韵。', spineColor: '#C23528' },
        { id: 'b05-frog', title: '古池俳句集', author: '松尾芭蕉 · Matsuo Basho', region: '江户', era: '1686', work: 'Old Pond Haiku', excerpt: '古池塘呀，青蛙跃入水声响。', note: '极简的音节打破万籁俱寂，开启蕉风俳谐的禅意美学。', spineColor: '#2B4A68' },
        { id: 'b05-oi', title: '笈之小文', author: '松尾芭蕉 · Matsuo Basho', region: '江户', era: '1688', work: 'The Records of a Travel-Worn Satchel', excerpt: '观花则花，思月则月，凡不与造化合一者皆属夷狄。', note: '阐述“不易流行”的诗学纲领：在变化中守住不变的诗心。', spineColor: '#5C7062' },
      ]),
    },
    {
      index: 5,
      id: '6F',
      actIndex: 1,
      actTitle: ACTS[1],
      title: '莎士比亚 · 环球幕',
      subtitle: 'Shakespeare · The Globe',
      region: '英国伦敦 · 16世纪',
      epigraph: '世界是一座木构剧场，烛灯在绯红帷幕下映照着所有的悲喜独白。',
      originalQuote: 'We are such stuff as dreams are made on.',
      originalCitation: 'William Shakespeare · The Tempest',
      originalLang: 'en',
      passages: [
        {
          lines: [
            'We are such stuff',
            'as dreams are made on,',
            'and our little life is rounded with a sleep.',
          ],
          translation: '我们由梦的质料构成，短暂一生环绕在酣睡之中。',
          citation: 'William Shakespeare · The Tempest',
        },
        {
          lines: [
            'To be, or not to be,',
            'that is the question.',
          ],
          translation: '生存还是毁灭，这是一个值得考虑的问题。',
          citation: 'William Shakespeare · Hamlet',
        },
        {
          lines: [
            'Shall I compare thee to a summer’s day?',
            'Thou art more lovely and more temperate.',
          ],
          translation: '我怎能把你比作夏天？你比夏天更加可爱温存。',
          citation: 'William Shakespeare · Sonnet XVIII',
        },
      ],
      artStyle: 'impressionist',
      styleParams: { intensity: 0.85, outlineStrength: 0.25, painterlyRadius: 2.2, saturation: 1.08, warmShadowShift: 0.55, paperGrain: 0.35, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#161B2E', fog: '#1A2338', fogDensity: 0.011,
        skyNadir: '#0C0F1C', skyHorizon: '#353C5C', skyZenith: '#141A30',
        hemiSky: '#6282AC', hemiGround: '#192230', dirColor: '#96B8DC', dirIntensity: 0.66,
        rimColor: '#7A9AC8', rimIntensity: 0.48, envIntensity: 0.24,
        starOpacity: 0.85, stardustOpacity: 0.38, isLightBg: false, lanternColor: '#FFC064',
      },
      biomeId: 'shakespeare_globe',
      hasActPortal: false,
      books: bindBooks(5, [
        { id: 'b06-hamlet', title: '哈姆雷特', author: '莎士比亚 · Shakespeare', region: '伦敦', era: '1603', work: 'Hamlet', excerpt: '生存还是毁灭，这是一个值得考虑的问题。', note: '将文艺复兴时期的人文怀疑与自我审视镌刻在独白的呼吸之间。', spineColor: '#6B2A38' },
        { id: 'b06-tempest', title: '暴风雨', author: '莎士比亚 · Shakespeare', region: '伦敦', era: '1611', work: 'The Tempest', excerpt: '我们是用构成梦境的同样的料子做成的，我们这短暂的一生前后都环绕在酣睡之中。', note: '剧终的魔杖折断，既是告别舞台，也是对虚构力量的深情致敬。', spineColor: '#2D4866' },
        { id: 'b06-sonnets', title: '十四行诗', author: '莎士比亚 · Shakespeare', region: '伦敦', era: '1609', work: 'Sonnets', excerpt: '我怎能把你比作夏天？你比夏天更加可爱温存。', note: '一百五十四首诗篇以精确的格律抵抗时间的侵蚀。', spineColor: '#8B683E' },
      ]),
    },
    {
      index: 6,
      id: '7F',
      actIndex: 1,
      actTitle: ACTS[1],
      title: '普鲁斯特 · 花园',
      subtitle: 'Proust · Swann’s Way',
      region: '法国贡布雷 · 20世纪初',
      epigraph: '午后阳光穿过玫瑰花架，一盏茶香便把逝去的时光重新铺展眼前。',
      originalQuote: 'Les vrais paradis sont les paradis qu’on a perdus.',
      originalCitation: 'Marcel Proust · Le Temps retrouvé',
      originalLang: 'fr',
      passages: [
        {
          lines: [
            'Les vrais paradis sont les paradis',
            'qu’on a perdus.',
          ],
          translation: '唯一真实的乐园，是我们已经失去的乐园。',
          citation: 'Marcel Proust · Le Temps retrouvé',
        },
        {
          lines: [
            'Le véritable voyage de découverte ne consiste pas',
            'à chercher de nouveaux paysages,',
            'mais à avoir de nouveaux yeux.',
          ],
          translation: '真正的发现之旅，不在于寻找新风景，而在于拥有新的眼睛。',
          citation: 'Marcel Proust · La Prisonnière',
        },
        {
          lines: [
            'Tout Combray et ses environs',
            'sortit, ville et jardins, de ma tasse de thé.',
          ],
          translation: '整座贡布雷与它的花园，都从那盏茶杯里浮现。',
          citation: 'Marcel Proust · Du côté de chez Swann',
        },
      ],
      artStyle: 'impressionist',
      styleParams: { intensity: 0.9, outlineStrength: 0.2, painterlyRadius: 2.6, saturation: 1.15, warmShadowShift: 0.65, paperGrain: 0.42, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#E8E3D6', fog: '#ECE6D8', fogDensity: 0.0055,
        skyNadir: '#D2CCB8', skyHorizon: '#F7F0DF', skyZenith: '#7CA8D6',
        hemiSky: '#DCEAF8', hemiGround: '#8B8270', dirColor: '#FFE8BA', dirIntensity: 2.35,
        rimColor: '#B89BD0', rimIntensity: 0.58, envIntensity: 0.72,
        starOpacity: 0, stardustOpacity: 0.06, isLightBg: true, lanternColor: '#F5C169',
      },
      biomeId: 'proust_garden',
      hasActPortal: false,
      books: bindBooks(6, [
        { id: 'b07-swann', title: '追忆似水年华 · 斯万家', author: '普鲁斯特 · Marcel Proust', region: '贡布雷', era: '1913', work: 'In Search of Lost Time', excerpt: '当我把一块泡过椴花茶的玛德琳小点心送入口中，整座贡布雷便从茶杯里浮现。', note: '以无意识记忆与细腻如印象派笔触的长句重塑时间本身。', spineColor: '#7A5C88' },
        { id: 'b07-buds', title: '在少女们身旁', author: '普鲁斯特 · Marcel Proust', region: '巴尔贝克', era: '1919', work: 'In the Shadow of Young Girls in Flower', excerpt: '真正的发现之旅不在于寻找新风景，而在于拥有新的眼睛。', note: '将海滨日光、长廊与青春印象织成斑斓的色彩交响。', spineColor: '#4F7B64' },
        { id: 'b07-regained', title: '重现的时光', author: '普鲁斯特 · Marcel Proust', region: '巴黎', era: '1927', work: 'Time Regained', excerpt: '唯一真实的乐园，是我们已经失去的乐园。', note: '全书最终在图书馆的静默中闭合，唯有艺术能留住光阴。', spineColor: '#9C784E' },
      ]),
    },
    {
      index: 7,
      id: '8F',
      actIndex: 1,
      actTitle: ACTS[1],
      title: '雨果 · 暴风海岬',
      subtitle: 'Hugo · Les Misérables & Sea',
      region: '法国诺曼底 · 19世纪',
      epigraph: '黑云翻涌于玄武岩峭壁之上，灯塔旋转的金光刺穿每一个风暴长夜。',
      originalQuote: 'Il y a un spectacle plus grand que la mer, c’est le ciel.',
      originalCitation: 'Victor Hugo · Les Misérables',
      originalLang: 'fr',
      passages: [
        {
          lines: [
            'Il y a un spectacle plus grand que la mer,',
            'c’est le ciel ;',
            'plus grand que le ciel, l’intérieur de l’âme.',
          ],
          translation: '比大海更辽阔的是天空；比天空更辽阔的是灵魂深处。',
          citation: 'Victor Hugo · Les Misérables',
        },
        {
          lines: [
            'La nuit la plus sombre',
            'finira par céder au soleil.',
          ],
          translation: '哪怕最漆黑的夜晚，也终将在黎明前退却。',
          citation: 'Victor Hugo · Les Misérables',
        },
        {
          lines: [
            'L’architecture a été jusqu’au quinzième siècle',
            'le registre principal de l’humanité.',
          ],
          translation: '建筑曾是人类最伟大的石书。',
          citation: 'Victor Hugo · Notre-Dame de Paris',
        },
      ],
      artStyle: 'impressionist',
      styleParams: { intensity: 0.88, outlineStrength: 0.28, painterlyRadius: 2.3, saturation: 1.02, warmShadowShift: 0.45, paperGrain: 0.4, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#162130', fog: '#1D2A3C', fogDensity: 0.011,
        skyNadir: '#0D1520', skyHorizon: '#3C526B', skyZenith: '#121C2A',
        hemiSky: '#6082A8', hemiGround: '#18222E', dirColor: '#92B8DE', dirIntensity: 0.68,
        rimColor: '#7AA4CC', rimIntensity: 0.52, envIntensity: 0.24,
        starOpacity: 0.35, stardustOpacity: 0.18, isLightBg: false, lanternColor: '#FFBE64',
      },
      biomeId: 'hugo_storm',
      hasActPortal: false,
      books: bindBooks(7, [
        { id: 'b08-miserables', title: '悲惨世界', author: '雨果 · Victor Hugo', region: '法国', era: '1862', work: 'Les Misérables', excerpt: '哪怕在最漆黑的夜晚，也会有黎明破晓的时刻。', note: '以交响乐般的篇幅刻画风暴中的慈悲、救赎与不屈的尊严。', spineColor: '#2B3E54' },
        { id: 'b08-toilers', title: '海上劳工', author: '雨果 · Victor Hugo', region: '根西岛', era: '1866', work: 'Toilers of the Sea', excerpt: '大海是一座无垠的剧院，既孕育自由，也考验灵魂的重量。', note: '流亡根西岛期间写就的海洋史诗，精准再现风浪与礁石之力。', spineColor: '#485A6E' },
        { id: 'b08-notredame', title: '巴黎圣母院', author: '雨果 · Victor Hugo', region: '巴黎', era: '1831', work: 'The Hunchback of Notre-Dame', excerpt: '建筑曾经是人类最伟大的石书。', note: '将哥特石雕、钟声与命运交织，宣示书籍最终接续建筑的使命。', spineColor: '#6D4238' },
      ]),
    },

    // ==================== ACT III: 都市现代与魔幻 (9F–12F) ====================
    {
      index: 8,
      id: '9F',
      actIndex: 2,
      actTitle: ACTS[2],
      title: '狄更斯 · 雾都钟楼',
      subtitle: 'Dickens · London Fog & Bells',
      region: '英国伦敦 · 19世纪',
      epigraph: '琥珀表盘在浓雾深处敲响整点，铁桥与煤气灯串起整座城市的记忆。',
      originalQuote: 'It was the best of times, it was the worst of times.',
      originalCitation: 'Charles Dickens · A Tale of Two Cities',
      originalLang: 'en',
      passages: [
        {
          lines: [
            'It was the best of times,',
            'it was the worst of times,',
            'it was the age of wisdom, it was the age of foolishness.',
          ],
          translation: '这是最好的时代，也是最坏的时代。',
          citation: 'Charles Dickens · A Tale of Two Cities',
        },
        {
          lines: [
            'Fog everywhere.',
            'Fog up the river, where it flows among green aits and meadows.',
          ],
          translation: '雾无处不在，沿着泰晤士河向上弥漫。',
          citation: 'Charles Dickens · Bleak House',
        },
        {
          lines: [
            'Pause you who read this,',
            'and think for a moment of the long chain of iron or gold.',
          ],
          translation: '请驻足一瞬，思量那条由铁与金铸成的命运长链。',
          citation: 'Charles Dickens · Great Expectations',
        },
      ],
      artStyle: 'bauhaus_halftone',
      styleParams: { intensity: 0.85, outlineStrength: 0.35, painterlyRadius: 0.6, saturation: 1.0, warmShadowShift: 0.3, paperGrain: 0.35, halftoneScale: 1.1, prismStrength: 0.0 },
      atmosphere: {
        bg: '#232B36', fog: '#2C3642', fogDensity: 0.0112,
        skyNadir: '#181E26', skyHorizon: '#636D78', skyZenith: '#202834',
        hemiSky: '#6D86A4', hemiGround: '#1E2630', dirColor: '#9AB4D0', dirIntensity: 0.64,
        rimColor: '#86A2BE', rimIntensity: 0.48, envIntensity: 0.26,
        starOpacity: 0.15, stardustOpacity: 0.18, isLightBg: false, lanternColor: '#FFB352',
      },
      biomeId: 'dickens_london',
      hasActPortal: true,
      books: bindBooks(8, [
        { id: 'b09-bleak', title: '荒凉山庄', author: '狄更斯 · Charles Dickens', region: '伦敦', era: '1853', work: 'Bleak House', excerpt: '雾无处不在。雾沿着泰晤士河向上弥漫，漫过沼泽与草地。', note: '以浓雾隐喻工业时代的官僚迷宫与人间冷暖。', spineColor: '#48525E' },
        { id: 'b09-expectations', title: '远大前程', author: '狄更斯 · Charles Dickens', region: '伦敦', era: '1861', work: 'Great Expectations', excerpt: '想象一下，你生命中所有联系起来的日子里，抽掉其中某一天会怎样。', note: '在阶层跨越与幻想破灭之间，保留对善良最温柔的信仰。', spineColor: '#6D4C3D' },
        { id: 'b09-twocities', title: '双城记', author: '狄更斯 · Charles Dickens', region: '伦敦 · 巴黎', era: '1859', work: 'A Tale of Two Cities', excerpt: '这是最好的时代，也是最坏的时代。', note: '对称复调的开篇与终章，将大时代洪流铸入钟摆般的节奏。', spineColor: '#7C2F2F' },
      ]),
    },
    {
      index: 9,
      id: '10F',
      actIndex: 2,
      actTitle: ACTS[2],
      title: '托尔斯泰 · 冬铁道',
      subtitle: 'Tolstoy · Snow & Viaduct',
      region: '俄国 · 19世纪',
      epigraph: '汽笛穿过漫天大雪与白桦林，车窗暖光丈量着辽阔心灵的尺度。',
      originalQuote: 'Все счастливые семьи похожи друг на друга, каждая несчастливая семья несчастлива по-своему.',
      originalCitation: 'Лев Толстой · Анна Каренина',
      originalLang: 'ru',
      passages: [
        {
          lines: [
            'Все счастливые семьи похожи друг на друга,',
            'каждая несчастливая семья несчастлива по-своему.',
          ],
          translation: '幸福的家庭都是相似的，不幸的家庭各有各的不幸。',
          citation: 'Лев Толстой · Анна Каренина',
        },
        {
          lines: [
            'Как же я не видал прежде',
            'этого высокого неба?',
          ],
          translation: '我从前怎会从未看见这片高远而宁静的天空？',
          citation: 'Лев Толстой · Война и мир',
        },
        {
          lines: [
            'Всё пустое, всё обман,',
            'кроме этого бесконечного неба.',
          ],
          translation: '除了这无垠的天空，一切皆是虚妄。',
          citation: 'Лев Толстой · Война и мир',
        },
      ],
      artStyle: 'bauhaus_halftone',
      styleParams: { intensity: 0.84, outlineStrength: 0.3, painterlyRadius: 0.5, saturation: 0.96, warmShadowShift: 0.35, paperGrain: 0.32, halftoneScale: 1.05, prismStrength: 0.0 },
      atmosphere: {
        bg: '#0E1726', fog: '#172235', fogDensity: 0.0086,
        skyNadir: '#0A101C', skyHorizon: '#2D405A', skyZenith: '#0B1322',
        hemiSky: '#5C82B0', hemiGround: '#141B26', dirColor: '#A6CCF2', dirIntensity: 0.88,
        rimColor: '#86B2DE', rimIntensity: 0.56, envIntensity: 0.2,
        starOpacity: 0.72, stardustOpacity: 0.28, isLightBg: false, lanternColor: '#FFAE48',
      },
      biomeId: 'tolstoy_winter',
      hasActPortal: false,
      books: bindBooks(9, [
        { id: 'b10-anna', title: '安娜 · 卡列尼娜', author: '托尔斯泰 · Leo Tolstoy', region: '俄国', era: '1878', work: 'Anna Karenina', excerpt: '幸福的家庭都是相似的，不幸的家庭各有各的不幸。', note: '以铁道灯火贯穿全书，把热情与道德秩序的冲突推至极致。', spineColor: '#7A3038' },
        { id: 'b10-war', title: '战争与和平', author: '托尔斯泰 · Leo Tolstoy', region: '俄国', era: '1869', work: 'War and Peace', excerpt: '除了仰望那无垠、宁静而崇高的天空，一切都是虚妄。', note: '从奥斯特里茨的星空到庄园雪夜，描绘历史与个体的浩瀚合奏。', spineColor: '#364A5E' },
        { id: 'b10-death', title: '伊凡 · 伊里奇之死', author: '托尔斯泰 · Leo Tolstoy', region: '俄国', era: '1886', work: 'The Death of Ivan Ilyich', excerpt: '万一我的一生一直都不是“对的”，那该怎么办？', note: '以手术刀般的冷静剥离虚饰，在尽头揭示真实的光。', spineColor: '#5B626B' },
      ]),
    },
    {
      index: 10,
      id: '11F',
      actIndex: 2,
      actTitle: ACTS[2],
      title: '马尔克斯 · 马孔多',
      subtitle: 'Márquez · Macondo & Butterflies',
      region: '哥伦比亚 · 20世纪',
      epigraph: '黄蝴蝶与晶莹冰块飘浮在赤道云城，百年记忆如梦境般彼此折叠。',
      originalQuote: 'El mundo era tan reciente, que muchas cosas carecían de nombre.',
      originalCitation: 'Gabriel García Márquez · Cien años de soledad',
      originalLang: 'es',
      passages: [
        {
          lines: [
            'El mundo era tan reciente,',
            'que muchas cosas carecían de nombre.',
          ],
          translation: '世界新生伊始，许多事物还没有名字。',
          citation: 'Gabriel García Márquez · Cien años de soledad',
        },
        {
          lines: [
            'Muchos años después,',
            'frente al pelotón de fusilamiento,',
            'había de recordar aquella tarde remota.',
          ],
          translation: '多年以后，面对行刑队，他将回想起那个遥远的下午。',
          citation: 'Gabriel García Márquez · Cien años de soledad',
        },
        {
          lines: [
            'La vida no es la que uno vivió,',
            'sino la que uno recuerda y cómo la recuerda.',
          ],
          translation: '生活不是你活过的样子，而是你记住并诉说它的样子。',
          citation: 'Gabriel García Márquez · Vivir para contarla',
        },
      ],
      artStyle: 'bauhaus_halftone',
      styleParams: { intensity: 0.88, outlineStrength: 0.28, painterlyRadius: 0.6, saturation: 1.16, warmShadowShift: 0.4, paperGrain: 0.35, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#DFCFC0', fog: '#E6D6C8', fogDensity: 0.0056,
        skyNadir: '#CCAFA0', skyHorizon: '#FBE0B8', skyZenith: '#7CA4CE',
        hemiSky: '#FFEBD0', hemiGround: '#A0836E', dirColor: '#FFE0AE', dirIntensity: 2.25,
        rimColor: '#D68A6E', rimIntensity: 0.62, envIntensity: 0.68,
        starOpacity: 0, stardustOpacity: 0.14, isLightBg: true, lanternColor: '#F5A642',
      },
      biomeId: 'marquez_macondo',
      hasActPortal: false,
      books: bindBooks(10, [
        { id: 'b11-solitude', title: '百年孤独', author: '加西亚 · 马尔克斯', region: '哥伦比亚', era: '1967', work: 'One Hundred Years of Solitude', excerpt: '多年以后，面对行刑队，奥雷里亚诺·布恩迪亚上校将会回想起父亲带他去见识冰块的那个遥远的下午。', note: '以举重若轻的叙事语调将日常与奇迹无缝熔于马孔多的阳光中。', spineColor: '#C86A4B' },
        { id: 'b11-love', title: '霍乱时期的爱情', author: '加西亚 · 马尔克斯', region: '哥伦比亚', era: '1985', work: 'Love in the Time of Cholera', excerpt: '灵魂之爱在腰部以上，肉体之爱在腰部以下。', note: '用五十三年九个月零四天的等待，书写跨越生死的蒸汽船航行。', spineColor: '#D49A3E' },
        { id: 'b11-chronicle', title: '一桩事先张扬的凶杀案', author: '加西亚 · 马尔克斯', region: '哥伦比亚', era: '1981', work: 'Chronicle of a Death Foretold', excerpt: '在将要被杀害的那一天，圣地亚哥·纳萨尔五点半就起床了。', note: '倒悬的推理结构让整个小镇在日光下见证命运无法逆转。', spineColor: '#5D7060' },
      ]),
    },
    {
      index: 11,
      id: '12F',
      actIndex: 2,
      actTitle: ACTS[2],
      title: '菲茨杰拉德 · 绿光',
      subtitle: 'Fitzgerald · The Great Gatsby',
      region: '美国纽约 · 1925',
      epigraph: '对岸码头的绿光在潮汐间明灭，镀金塔楼与探照灯切开二十世纪的夜空。',
      originalQuote: 'So we beat on, boats against the current, borne back ceaselessly into the past.',
      originalCitation: 'F. Scott Fitzgerald · The Great Gatsby',
      originalLang: 'en',
      passages: [
        {
          lines: [
            'So we beat on, boats against the current,',
            'borne back ceaselessly into the past.',
          ],
          translation: '于是我们继续逆水行舟，不断地被浪潮推回到过去。',
          citation: 'F. Scott Fitzgerald · The Great Gatsby',
        },
        {
          lines: [
            'Gatsby believed in the green light,',
            'the orgastic future that year by year recedes before us.',
          ],
          translation: '盖茨比相信那盏绿光，那年复一年向后退去的未来。',
          citation: 'F. Scott Fitzgerald · The Great Gatsby',
        },
        {
          lines: [
            'And so with the sunshine and the great bursts of leaves',
            'I had that familiar conviction that life was beginning over again.',
          ],
          translation: '在阳光与繁叶涌动之间，生命仿佛又一次重新开始。',
          citation: 'F. Scott Fitzgerald · The Great Gatsby',
        },
      ],
      artStyle: 'bauhaus_halftone',
      styleParams: { intensity: 0.86, outlineStrength: 0.3, painterlyRadius: 0.5, saturation: 1.12, warmShadowShift: 0.32, paperGrain: 0.28, halftoneScale: 1.05, prismStrength: 0.0 },
      atmosphere: {
        bg: '#0A1322', fog: '#111E33', fogDensity: 0.0066,
        skyNadir: '#060B15', skyHorizon: '#1A2C44', skyZenith: '#080F1E',
        hemiSky: '#4E729E', hemiGround: '#111924', dirColor: '#98C0EC', dirIntensity: 0.82,
        rimColor: '#78A8D0', rimIntensity: 0.42, envIntensity: 0.19,
        starOpacity: 0.74, stardustOpacity: 0.34, isLightBg: false, lanternColor: '#FFB656',
      },
      biomeId: 'fitzgerald_deco',
      hasActPortal: false,
      books: bindBooks(11, [
        { id: 'b12-gatsby', title: '了不起的盖茨比', author: '菲茨杰拉德 · Fitzgerald', region: '纽约', era: '1925', work: 'The Great Gatsby', excerpt: '于是我们继续奋力前行，逆水行舟，不断地被浪潮推回到过去。', note: '以对岸那一盏遥远微弱的绿光，凝结整个爵士时代的梦与幻灭。', spineColor: '#1E6E4E' },
        { id: 'b12-tender', title: '夜色温柔', author: '菲茨杰拉德 · Fitzgerald', region: '蔚蓝海岸', era: '1934', work: 'Tender Is the Night', excerpt: '我把心留在了那片海湾的晚风与钢琴声里。', note: '优雅而苍凉的笔调，描绘灿烂外衣下的破碎与流逝。', spineColor: '#314B68' },
        { id: 'b12-paradise', title: '人间天堂', author: '菲茨杰拉德 · Fitzgerald', region: '新泽西', era: '1920', work: 'This Side of Paradise', excerpt: '他们发现所有的神明都已死去，所有的战争都已打完。', note: '二十年代青年一代的觉醒宣言，闪烁着锐利而迷惘的青春光芒。', spineColor: '#8B6D3B' },
      ]),
    },

    // ==================== ACT IV: 科幻黄金与三体 (13F–16F) ====================
    {
      index: 12,
      id: '13F',
      actIndex: 3,
      actTitle: ACTS[3],
      title: '圣埃克苏佩里 · 玫瑰',
      subtitle: 'Saint-Exupéry · B-612',
      region: '法国 · 1943',
      epigraph: '玻璃罩下那朵骄傲的玫瑰与三座小火山，在浩瀚星海里彼此驯养。',
      originalQuote: 'On ne voit bien qu’avec le cœur. L’essentiel est invisible pour les yeux.',
      originalCitation: 'Antoine de Saint-Exupéry · Le Petit Prince',
      originalLang: 'fr',
      passages: [
        {
          lines: [
            'On ne voit bien qu’avec le cœur.',
            'L’essentiel est invisible pour les yeux.',
          ],
          translation: '只有用心才能看清；真正重要的东西，眼睛是看不见的。',
          citation: 'Antoine de Saint-Exupéry · Le Petit Prince',
        },
        {
          lines: [
            'C’est le temps que tu as perdu pour ta rose',
            'qui fait ta rose si importante.',
          ],
          translation: '正是你在玫瑰身上耗费的时间，使你的玫瑰如此重要。',
          citation: 'Antoine de Saint-Exupéry · Le Petit Prince',
        },
        {
          lines: [
            'Aimer, ce n’est pas se regarder l’un l’autre,',
            'c’est regarder ensemble dans la même direction.',
          ],
          translation: '爱不是彼此凝视，而是一起朝同一个方向望去。',
          citation: 'Antoine de Saint-Exupéry · Terre des hommes',
        },
      ],
      artStyle: 'cinematic_pbr',
      styleParams: { intensity: 0.85, outlineStrength: 0.0, painterlyRadius: 0.0, saturation: 1.04, warmShadowShift: 0.0, paperGrain: 0.0, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#0E1526', fog: '#141D32', fogDensity: 0.006,
        skyNadir: '#070B16', skyHorizon: '#233252', skyZenith: '#090F1E',
        hemiSky: '#5D81AD', hemiGround: '#192230', dirColor: '#90B8E2', dirIntensity: 0.66,
        rimColor: '#76A4D4', rimIntensity: 0.5, envIntensity: 0.22,
        starOpacity: 0.92, stardustOpacity: 0.45, isLightBg: false, lanternColor: '#FFB85C',
      },
      biomeId: 'little_prince_b612',
      hasActPortal: true,
      books: bindBooks(12, [
        { id: 'b13-prince', title: '小王子', author: '圣埃克苏佩里', region: 'B-612', era: '1943', work: 'The Little Prince', excerpt: '真正重要的东西，用眼睛是看不见的，只有用心才能看清。', note: '以童话寓言折射成人世界的孤寂与爱之责任，每一颗星都在微笑。', spineColor: '#C43848' },
        { id: 'b13-nightflight', title: '夜航', author: '圣埃克苏佩里', region: '南美航线', era: '1931', work: 'Night Flight', excerpt: '星辰如同古老的灯塔，指引着穿越暴风夜的孤独机翼。', note: '源自真实夜邮航经历，赋予现代机械以庄严的古典悲剧感。', spineColor: '#2B4260' },
        { id: 'b13-sand', title: '风沙星辰', author: '圣埃克苏佩里', region: '撒哈拉', era: '1939', work: 'Wind, Sand and Stars', excerpt: '爱不是彼此凝视，而是一起朝同一个方向望去。', note: '在沙漠与高空之间凝练出飞行员哲学家对人类命运的深沉信赖。', spineColor: '#B89458' },
      ]),
    },
    {
      index: 13,
      id: '14F',
      actIndex: 3,
      actTitle: ACTS[3],
      title: '凡尔纳 · 飞向月球',
      subtitle: 'Jules Verne · From Earth to Moon',
      region: '法国南特 · 1865',
      epigraph: '黄铜炮弹静卧于静海环形山脊，地出蓝球悬挂在无垠的墨黑天幕。',
      originalQuote: 'Tout ce qu’un homme est capable d’imaginer, d’autres hommes seront capables de le réaliser.',
      originalCitation: 'Jules Verne · De la Terre à la Lune',
      originalLang: 'fr',
      passages: [
        {
          lines: [
            'Tout ce qu’un homme est capable d’imaginer,',
            'd’autres hommes seront capables de le réaliser.',
          ],
          translation: '凡人所能想象之事，必有人能将其化为现实。',
          citation: 'Jules Verne · De la Terre à la Lune',
        },
        {
          lines: [
            'La mer est tout. Elle couvre les sept dixièmes du globe.',
            'Son souffle est pur et sain.',
          ],
          translation: '大海是一切；它覆盖地球十分之七，呼吸纯净而辽阔。',
          citation: 'Jules Verne · Vingt mille lieues sous les mers',
        },
        {
          lines: [
            'La science, mon garçon,',
            'est faite d’erreurs qu’il est bon de commettre.',
          ],
          translation: '科学是由一次次值得去犯的错误铺就的阶梯。',
          citation: 'Jules Verne · Voyage au centre de la Terre',
        },
      ],
      artStyle: 'cinematic_pbr',
      styleParams: { intensity: 0.85, outlineStrength: 0.0, painterlyRadius: 0.0, saturation: 1.0, warmShadowShift: 0.0, paperGrain: 0.0, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#060910', fog: '#0A0E17', fogDensity: 0.0038,
        skyNadir: '#04060B', skyHorizon: '#121926', skyZenith: '#04070D',
        hemiSky: '#4B688C', hemiGround: '#0F141C', dirColor: '#BCD6F2', dirIntensity: 0.96,
        rimColor: '#7AAEE0', rimIntensity: 0.6, envIntensity: 0.17,
        starOpacity: 0.98, stardustOpacity: 0.28, isLightBg: false, lanternColor: '#FFB85A',
      },
      biomeId: 'verne_lunar',
      hasActPortal: false,
      books: bindBooks(13, [
        { id: 'b14-moon', title: '从地球到月球', author: '儒勒 · 凡尔纳', region: '法国', era: '1865', work: 'From the Earth to the Moon', excerpt: '凡人所能想象之事，必有人能将其化为现实。', note: '以十九世纪精密的弹道计算与机械浪漫，提前一百年预告登月壮举。', spineColor: '#7E8690' },
        { id: 'b14-nautilus', title: '海底两万里', author: '儒勒 · 凡尔纳', region: '法国', era: '1870', work: 'Twenty Thousand Leagues', excerpt: '大海是一切生命的源头，它在浩瀚的沉默里孕育无限奇观。', note: '鹦鹉螺号的黄铜舷窗，是人类向未知深渊投出的第一束科学浪漫之光。', spineColor: '#265468' },
        { id: 'b14-around', title: '环游地球八十天', author: '儒勒 · 凡尔纳', region: '英国 · 全球', era: '1872', work: 'Around the World in Eighty Days', excerpt: '精确是一种美德，但意外总在最后一天带来奇迹。', note: '将蒸汽时代的时间观念编织成一场精密而轻快的环球冒险。', spineColor: '#8B6842' },
      ]),
    },
    {
      index: 14,
      id: '15F',
      actIndex: 3,
      actTitle: ACTS[3],
      title: '阿西莫夫 · 银河基地',
      subtitle: 'Asimov · Foundation & Prime Radiant',
      region: '美国 · 1951',
      epigraph: '心理史学的金色光仪在土星环旁缓缓运转，以数学微光守护万年文明火种。',
      originalQuote: 'Violence is the last refuge of the incompetent.',
      originalCitation: 'Isaac Asimov · Foundation',
      originalLang: 'en',
      passages: [
        {
          lines: [
            'Violence is the last refuge',
            'of the incompetent.',
          ],
          translation: '暴力不过是无能者最后的避难所。',
          citation: 'Isaac Asimov · Foundation',
        },
        {
          lines: [
            'Never let your sense of morals prevent you',
            'from doing what is right.',
          ],
          translation: '切勿让僵化的成见阻碍你去做真正正确的事。',
          citation: 'Isaac Asimov · Foundation',
        },
        {
          lines: [
            'Against stupidity the gods themselves',
            'contend in vain.',
          ],
          translation: '面对愚昧，就连神们自己也无能为力。',
          citation: 'Isaac Asimov · The Gods Themselves',
        },
      ],
      artStyle: 'cinematic_pbr',
      styleParams: { intensity: 0.85, outlineStrength: 0.0, painterlyRadius: 0.0, saturation: 1.05, warmShadowShift: 0.0, paperGrain: 0.0, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#080C18', fog: '#0C1120', fogDensity: 0.0038,
        skyNadir: '#04060D', skyHorizon: '#182038', skyZenith: '#050812',
        hemiSky: '#6082AC', hemiGround: '#18212E', dirColor: '#96BAE2', dirIntensity: 0.7,
        rimColor: '#82A8D8', rimIntensity: 0.5, envIntensity: 0.22,
        starOpacity: 0.96, stardustOpacity: 0.42, isLightBg: false, lanternColor: '#FFBD60',
      },
      biomeId: 'asimov_foundation',
      hasActPortal: false,
      books: bindBooks(14, [
        { id: 'b15-foundation', title: '基地', author: '阿西莫夫 · Isaac Asimov', region: '川陀', era: '1951', work: 'Foundation', excerpt: '暴政不过是无能者最后的避难所，唯有理性与知识穿越漫长黑夜。', note: '以宏大的银河编年史与心理史学方程，构建科幻文学最庄严的文明寓言。', spineColor: '#B8893A' },
        { id: 'b15-irobot', title: '我，机器人', author: '阿西莫夫 · Isaac Asimov', region: '美国', era: '1950', work: 'I, Robot', excerpt: '机器人三大定律，不只是工程准则，更是人类对自身伦理的镜像测试。', note: '以逻辑严谨的九个短篇，奠定现代人工智能伦理叙事的基石。', spineColor: '#3E546E' },
        { id: 'b15-gods', title: '神们自己', author: '阿西莫夫 · Isaac Asimov', region: '美国', era: '1972', work: 'The Gods Themselves', excerpt: '面对愚昧，就连神们自己也缄口不言。', note: '横跨平行宇宙的三部曲结构，探索物理定律背后的孤独与共生。', spineColor: '#5B486E' },
      ]),
    },
    {
      index: 15,
      id: '16F',
      actIndex: 3,
      actTitle: ACTS[3],
      title: '刘慈欣 · 三体水滴',
      subtitle: 'Liu Cixin · Three-Body & Droplet',
      region: '中国 · 2008',
      epigraph: '三日凌空，一滴绝对光滑的镜面水滴划破星海，智子在维度之上展开沉默的秩序。',
      originalQuote: '给岁月以文明，而不是给文明以岁月。',
      originalCitation: '刘慈欣 · 三体',
      originalLang: 'zh',
      passages: [
        {
          lines: [
            '给岁月以文明，',
            '而不是给文明以岁月。',
          ],
          citation: '刘慈欣 · 黑暗森林',
        },
        {
          lines: [
            '弱小和无知不是生存的障碍，',
            '傲慢才是。',
          ],
          citation: '刘慈欣 · 死神永生',
        },
        {
          lines: [
            '宇宙就是一座黑暗森林，',
            '每个文明都是带枪的猎人。',
          ],
          citation: '刘慈欣 · 黑暗森林',
        },
      ],
      artStyle: 'cinematic_pbr',
      styleParams: { intensity: 0.88, outlineStrength: 0.0, painterlyRadius: 0.0, saturation: 1.08, warmShadowShift: 0.0, paperGrain: 0.0, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#060914', fog: '#090D1C', fogDensity: 0.0036,
        skyNadir: '#03050B', skyHorizon: '#161F36', skyZenith: '#04060F',
        hemiSky: '#5E88B8', hemiGround: '#17202C', dirColor: '#98C4F2', dirIntensity: 0.68,
        rimColor: '#74B4F5', rimIntensity: 0.55, envIntensity: 0.2,
        starOpacity: 1.0, stardustOpacity: 0.55, isLightBg: false, lanternColor: '#FFB65C',
      },
      biomeId: 'liucixin_threebody',
      hasActPortal: false,
      books: bindBooks(15, [
        { id: 'b16-threebody', title: '三体', author: '刘慈欣 · Liu Cixin', region: '中国', era: '2008', work: 'The Three-Body Problem', excerpt: '给岁月以文明，而不是给文明以岁月。', note: '以冷峻精密的物理尺度，展开宇宙社会学最震撼的思想实验。', spineColor: '#1E466E' },
        { id: 'b16-darkforest', title: '黑暗森林', author: '刘慈欣 · Liu Cixin', region: '中国', era: '2008', work: 'The Dark Forest', excerpt: '宇宙就是一座黑暗森林，每个文明都是带枪的猎人。', note: '强互作用力水滴的镜面寒光，将人类傲慢击碎为绝对敬畏。', spineColor: '#1A2434' },
        { id: 'b16-deathsend', title: '死神永生', author: '刘慈欣 · Liu Cixin', region: '中国', era: '2010', work: 'Death’s End', excerpt: '弱小和无知不是生存的障碍，傲慢才是。', note: '从四维碎片到二向箔降维，把文学想象推向宇宙终局的崇高。', spineColor: '#7A3238' },
      ]),
    },

    // ==================== ACT V: 荒诞迷宫与巴别 (17F–20F) ====================
    {
      index: 16,
      id: '17F',
      actIndex: 4,
      actTitle: ACTS[4],
      title: '卡夫卡 · 城堡迷宫',
      subtitle: 'Kafka · The Castle & Stairs',
      region: '布拉格 · 20世纪',
      epigraph: '倒悬石阶与尖顶高塔在棱镜折光中层层错位，抵达本身化作永恒的谜题。',
      originalQuote: 'Es war spät abends, als K. ankam. Das Dorf lag in tiefem Schnee.',
      originalCitation: 'Franz Kafka · Das Schloss',
      originalLang: 'de',
      passages: [
        {
          lines: [
            'Es war spät abends, als K. ankam.',
            'Das Dorf lag in tiefem Schnee.',
          ],
          translation: 'K.抵达时已是深夜，村庄沉浸在厚雪之中。',
          citation: 'Franz Kafka · Das Schloss',
        },
        {
          lines: [
            'Vor dem Gesetz steht ein Türhüter.',
            'Zu diesem Türhüter kommt ein Mann vom Lande.',
          ],
          translation: '法律门前站着一名守门人，一个乡下人走了过来。',
          citation: 'Franz Kafka · Der Process',
        },
        {
          lines: [
            'Ein Buch muss die Axt sein',
            'für das gefrorene Meer in uns.',
          ],
          translation: '一本书必须是一把斧头，劈开我们心中冰封的大海。',
          citation: 'Franz Kafka · Briefe',
        },
      ],
      artStyle: 'cubist_prism',
      styleParams: { intensity: 0.76, outlineStrength: 0.28, painterlyRadius: 0.0, saturation: 0.98, warmShadowShift: 0.14, paperGrain: 0.2, halftoneScale: 1.0, prismStrength: 0.42 },
      atmosphere: {
        bg: '#111620', fog: '#1A2130', fogDensity: 0.0082,
        skyNadir: '#0A0E16', skyHorizon: '#263246', skyZenith: '#0D121D',
        hemiSky: '#4B668A', hemiGround: '#121822', dirColor: '#98BCE6', dirIntensity: 0.84,
        rimColor: '#7EA4D0', rimIntensity: 0.56, envIntensity: 0.18,
        starOpacity: 0.66, stardustOpacity: 0.32, isLightBg: false, lanternColor: '#FFAA44',
      },
      biomeId: 'kafka_castle',
      hasActPortal: true,
      books: bindBooks(16, [
        { id: 'b17-castle', title: '城堡', author: '卡夫卡 · Franz Kafka', region: '布拉格', era: '1926', work: 'The Castle', excerpt: '我似乎永远也走不到城堡的门前，却又能清晰看见每一扇发亮的窄窗。', note: '以无尽延宕的走廊与阶梯，凝铸现代存在最真实的荒诞空间。', spineColor: '#4A4E5C' },
        { id: 'b17-trial', title: '审判', author: '卡夫卡 · Franz Kafka', region: '布拉格', era: '1925', work: 'The Trial', excerpt: '必有人诬陷了约瑟夫·K，因为一天早上他无缘无故地被捕了。', note: '法律之门始终为你敞开，却从未允诺一个明确答案。', spineColor: '#6B3438' },
        { id: 'b17-metamorphosis', title: '变形记', author: '卡夫卡 · Franz Kafka', region: '布拉格', era: '1915', work: 'The Metamorphosis', excerpt: '一天早晨，格里高尔·萨姆沙从不安的睡梦中醒来。', note: '以极端平静的日常语调，直视异化时代个体的绝对孤独。', spineColor: '#5B6258' },
      ]),
    },
    {
      index: 17,
      id: '18F',
      actIndex: 4,
      actTitle: ACTS[4],
      title: '加缪 · 荒诞灯塔',
      subtitle: 'Camus · Noon Sea & Sisyphus',
      region: '地中海 · 1942',
      epigraph: '正午的烈日毫无保留地照亮钴蓝海面与白色灯塔，推石之人正面向光明微笑。',
      originalQuote: 'Il faut imaginer Sisyphe heureux.',
      originalCitation: 'Albert Camus · Le Mythe de Sisyphe',
      originalLang: 'fr',
      passages: [
        {
          lines: [
            'Il faut imaginer',
            'Sisyphe heureux.',
          ],
          translation: '我们必须想象西西弗是幸福的。',
          citation: 'Albert Camus · Le Mythe de Sisyphe',
        },
        {
          lines: [
            'Au milieu de l’hiver, j’apprenais enfin',
            'qu’il y avait en moi un été invincible.',
          ],
          translation: '在深冬的中心，我终于发现我内心有一个不可战胜的夏天。',
          citation: 'Albert Camus · Retour à Tipasa',
        },
        {
          lines: [
            'Il y a dans les hommes plus de choses à admirer',
            'que de choses à mépriser.',
          ],
          translation: '在人类身上，值得赞赏的东西永远多于值得鄙视的东西。',
          citation: 'Albert Camus · La Peste',
        },
      ],
      artStyle: 'cubist_prism',
      styleParams: { intensity: 0.68, outlineStrength: 0.2, painterlyRadius: 0.0, saturation: 1.1, warmShadowShift: 0.1, paperGrain: 0.16, halftoneScale: 1.0, prismStrength: 0.34 },
      atmosphere: {
        bg: '#163B66', fog: '#24588C', fogDensity: 0.0046,
        skyNadir: '#0D2746', skyHorizon: '#8AB8E2', skyZenith: '#154078',
        hemiSky: '#CEE4F8', hemiGround: '#1E3C5C', dirColor: '#FFF5DA', dirIntensity: 2.65,
        rimColor: '#FFE09E', rimIntensity: 0.88, envIntensity: 0.74,
        starOpacity: 0.04, stardustOpacity: 0.12, isLightBg: false, lanternColor: '#FFE08A',
      },
      biomeId: 'camus_lighthouse',
      hasActPortal: false,
      books: bindBooks(17, [
        { id: 'b18-sisyphus', title: '西西弗神话', author: '加缪 · Albert Camus', region: '阿尔及尔', era: '1942', work: 'The Myth of Sisyphus', excerpt: '我们必须想象西西弗是幸福的。', note: '在认清世界沉默之后，依然选择用反抗、自由与激情填满每一个正午。', spineColor: '#2A5C92' },
        { id: 'b18-stranger', title: '局外人', author: '加缪 · Albert Camus', region: '阿尔及尔', era: '1942', work: 'The Stranger', excerpt: '在深冬的中心，我终于发现我内心有一个不可战胜的夏天。', note: '烈日、海水与极简短句剥除所有虚伪，只留下坦诚的生命感官。', spineColor: '#C8A86E' },
        { id: 'b18-plague', title: '鼠疫', author: '加缪 · Albert Camus', region: '奥兰', era: '1947', work: 'The Plague', excerpt: '在人类身上，值得赞赏的东西永远多于值得鄙视的东西。', note: '于封锁的海港城中记录普通人的克制、团结与清醒。', spineColor: '#5B6E7A' },
      ]),
    },
    {
      index: 18,
      id: '19F',
      actIndex: 4,
      actTitle: ACTS[4],
      title: '卡尔维诺 · 宇宙奇趣',
      subtitle: 'Calvino · Cosmicomics & Cities',
      region: '意大利 · 20世纪',
      epigraph: '晶莹微月与光带桥梁环绕着静谧奇点，每一座看不见的城市都悬于记忆之间。',
      originalQuote: 'Le città, come i sogni, sono costruite di desideri e di paure.',
      originalCitation: 'Italo Calvino · Le città invisibili',
      originalLang: 'it',
      passages: [
        {
          lines: [
            'Le città, come i sogni,',
            'sono costruite di desideri e di paure.',
          ],
          translation: '城市如同梦境，是由愿望与恐惧建成的。',
          citation: 'Italo Calvino · Le città invisibili',
        },
        {
          lines: [
            'La luna era allora così vicina alla terra',
            'che ci salivamo con una scala.',
          ],
          translation: '那时月亮离地球如此之近，只需一架梯子就能攀上去。',
          citation: 'Italo Calvino · Le cosmicomiche',
        },
        {
          lines: [
            'Stai per cominciare a leggere',
            'il nuovo romanzo di Italo Calvino.',
          ],
          translation: '你正要开始读伊塔洛·卡尔维诺的新小说。',
          citation: 'Italo Calvino · Se una notte d’inverno un viaggiatore',
        },
      ],
      artStyle: 'cubist_prism',
      styleParams: { intensity: 0.78, outlineStrength: 0.22, painterlyRadius: 0.0, saturation: 1.08, warmShadowShift: 0.1, paperGrain: 0.15, halftoneScale: 1.0, prismStrength: 0.45 },
      atmosphere: {
        bg: '#090D18', fog: '#0E1324', fogDensity: 0.0042,
        skyNadir: '#05070E', skyHorizon: '#242D4C', skyZenith: '#070A14',
        hemiSky: '#6082AE', hemiGround: '#18212E', dirColor: '#92B8E0', dirIntensity: 0.68,
        rimColor: '#7AA6D8', rimIntensity: 0.52, envIntensity: 0.24,
        starOpacity: 0.96, stardustOpacity: 0.55, isLightBg: false, lanternColor: '#FFB85C',
      },
      biomeId: 'calvino_cosmicomics',
      hasActPortal: false,
      books: bindBooks(18, [
        { id: 'b19-cities', title: '看不见的城市', author: '卡尔维诺 · Italo Calvino', region: '意大利', era: '1972', work: 'Invisible Cities', excerpt: '城市如同梦境，是由愿望与恐惧建成的。', note: '五十五座虚构之城以晶体般的几何诗意折射记忆、欲望与符号。', spineColor: '#785E8C' },
        { id: 'b19-cosmicomics', title: '宇宙奇趣', author: '卡尔维诺 · Italo Calvino', region: '意大利', era: '1965', work: 'Cosmicomics', excerpt: '那时候月亮离地球非常近，我们只需架起一架梯子就能攀上银白的弧面。', note: '把天体物理定律化作轻盈浪漫的寓言，重新发明现代神话。', spineColor: '#3E5A82' },
        { id: 'b19-winter', title: '如果在冬夜，一个旅人', author: '卡尔维诺 · Italo Calvino', region: '意大利', era: '1979', work: 'If on a winter’s night a traveler', excerpt: '你正要开始读伊塔洛·卡尔维诺的新小说。放松，集中精力。', note: '将“阅读”本身化作一座由十个开篇组成的精妙迷宫。', spineColor: '#B88D48' },
      ]),
    },
    {
      index: 19,
      id: '20F',
      actIndex: 4,
      actTitle: ACTS[4],
      title: '博尔赫斯 · 巴别穹顶',
      subtitle: 'Borges · Library of Babel',
      region: '阿根廷布宜诺斯艾利斯 · 1941',
      epigraph: '宇宙（别人管它叫图书馆）由无限延伸的回廊构成，所有的灯盏都朝向穹顶白光。',
      originalQuote: 'El universo (que otros llaman la Biblioteca) se compone de un número indefinido de galerías.',
      originalCitation: 'Jorge Luis Borges · La biblioteca de Babel',
      originalLang: 'es',
      passages: [
        {
          lines: [
            'El universo (que otros llaman la Biblioteca)',
            'se compone de un número indefinido de galerías.',
          ],
          translation: '宇宙（别人管它叫图书馆）由无限延伸的回廊构成。',
          citation: 'Jorge Luis Borges · La biblioteca de Babel',
        },
        {
          lines: [
            'Yo siempre me imaginé',
            'que el Paraíso sería algún tipo de biblioteca.',
          ],
          translation: '我一直想象着天堂将是图书馆的模样。',
          citation: 'Jorge Luis Borges · Poema de los dones',
        },
        {
          lines: [
            'El tiempo se bifurca perpetuamente',
            'hacia innumerables futuros.',
          ],
          translation: '时间永远分岔，通向无数个未来。',
          citation: 'Jorge Luis Borges · El jardín de senderos que se bifurcan',
        },
      ],
      artStyle: 'pure_sanctuary',
      styleParams: { intensity: 0.72, outlineStrength: 0.0, painterlyRadius: 0.0, saturation: 1.04, warmShadowShift: 0.0, paperGrain: 0.05, halftoneScale: 1.0, prismStrength: 0.0 },
      atmosphere: {
        bg: '#EAE2D2', fog: '#EAE1CF', fogDensity: 0.0014,
        skyNadir: '#D2C4AC', skyHorizon: '#FAF1DF', skyZenith: '#CFE0F2',
        hemiSky: '#DCE6F2', hemiGround: '#5E4F3D', dirColor: '#FFDFA4', dirIntensity: 2.65,
        rimColor: '#B8C4D4', rimIntensity: 0.36, envIntensity: 0.36,
        starOpacity: 0, stardustOpacity: 0.06, isLightBg: true, lanternColor: '#F5B956',
      },
      biomeId: 'borges_sanctuary',
      hasActPortal: false,
      books: bindBooks(19, [
        { id: 'b20-babel', title: '巴别图书馆', author: '博尔赫斯 · Jorge Luis Borges', region: '阿根廷', era: '1941', work: 'The Library of Babel', excerpt: '我一直想象着天堂将是图书馆的模样。', note: '六边形书廊、无限的字母组合与永恒的追寻，构成本塔的精神源点。', spineColor: '#C6A96C' },
        { id: 'b20-aleph', title: '阿莱夫', author: '博尔赫斯 · Jorge Luis Borges', region: '阿根廷', era: '1945', work: 'The Aleph', excerpt: '阿莱夫是宇宙空间中的一个点，其中包含着所有的点。', note: '以一寸见方的光芒容纳全部时间、海面、字母与梦境。', spineColor: '#7C6E58' },
        { id: 'b20-forking', title: '小径分岔的花园', author: '博尔赫斯 · Jorge Luis Borges', region: '阿根廷', era: '1941', work: 'The Garden of Forking Paths', excerpt: '时间永远分岔，通向无数个未来。', note: '提前预见超文本与平行宇宙叙事的二十世纪文学奇迹。', spineColor: '#4A6252' },
      ]),
    },
  ],
};

export function findBookById(id: string | null): LiteraryBook | undefined {
  if (!id) return undefined;
  for (const floor of LITERATURE_20F_PACK.floors) {
    const found = floor.books.find((b) => b.id === id);
    if (found) return found;
  }
  return undefined;
}

