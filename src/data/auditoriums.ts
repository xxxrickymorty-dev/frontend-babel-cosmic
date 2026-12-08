import type { AuditoriumSchema } from './types';

export const AUDITORIUMS: AuditoriumSchema[] = [
  {
    id: '1F-AUD',
    floor: '1F',
    angleDeg: -125,
    title: '骨架优先：消灭套娃与玩具 Demo 态',
    coreThesis:
      'AI 最容易在表面装饰上过度用力，却把底层信息架构写得支离破碎。P0 阶段先拆掉 Card-in-Card 套娃、选对非阻塞容器，再补齐真实生产态的 Loading / Empty / Error / Overflow，界面立刻脱离玩具感。',
    triptychMistakes: [
      {
        aiMyth: '每个属性字段都套一层带阴影的小白卡（Card-in-Card）',
        directorFix: '平嵌为语义化 <dl> 与 1px divide-y 细分割线',
      },
      {
        aiMyth: '点任何条目详情都弹出居中黑遮罩 Modal 打断上下文',
        directorFix: '查阅与轻量编辑改用右侧非阻塞 Drawer 或局部 Popover',
      },
      {
        aiMyth: '只写理想满数据态，无数据时一片死白或全屏转圈',
        directorFix: '默认补齐结构骨架屏、带主动作的 Empty State 与 Inline 报错',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了让这个用户资料页更有层次感，我把每一组信息都包进了独立的圆角阴影卡片，并给编辑资料做了一个全屏居中大弹窗。',
      options: [
        '挺好的，多加几层毛玻璃和霓虹边框会更有高级感',
        '过度嵌套卡片制造视觉噪点——请拆平为 <dl> + divide-y，轻量资料编辑改用右侧非阻塞 Drawer',
        '把弹窗改成 3 秒自动关闭的 Toast 就可以了',
      ],
      correctIndex: 1,
      rationale:
        '平嵌语义列表能大幅降低容器噪声；右侧非阻塞抽屉保留了左侧主画布上下文，比居中 Modal 更契合高频编辑。',
    },
  },
  {
    id: '2F-AUD',
    floor: '2F',
    angleDeg: -125,
    title: '视觉秩序：字阶、墨水与 8px 呼吸感',
    coreThesis:
      '高级感不靠花哨配色，而靠克制的秩序。锁住 65ch 阅读行宽、拉出清晰的三级中性墨水阶梯、把强调色压在 5% 以内，并用“外距大于内距”的 8px 模数替代多余分割线，页面就能通过眯眼测试。',
    triptychMistakes: [
      {
        aiMyth: '正文横跨整屏 1400px 形成密不透风的 AI 文本墙',
        directorFix: '锁定 max-w-prose（45–75 字符）与 1.5–1.65 行高',
      },
      {
        aiMyth: '满屏五彩徽章与高饱和按钮，所有元素都在抢焦点',
        directorFix: '三级中性墨水（#18181B / #52525B / #A1A1AA）+ 单一强调色 <5%',
      },
      {
        aiMyth: '随手写 p-[13px] / mt-[19px]，组内和组间距离一样宽',
        directorFix: '严格 8px 模数步进，确保组间距至少为组内距的 2 倍',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了充分利用宽屏空间，我让文章正文 100% 铺满屏幕，把所有标签都配了不同亮色，并且去掉了输入框的 focus 边框让界面更干净。',
      options: [
        '宽行极易串行，多亮色毁掉层级，裸删 focus 破坏无障碍——请限宽 max-w-prose、收敛至三级中性墨水，并补齐 focus-visible 焦点环',
        '只需要把字体放大到 24px 就能解决宽屏阅读问题',
        '去掉 focus 边框很专业，但标签可以换成五彩 Emoji 图标',
      ],
      correctIndex: 0,
      rationale:
        '45–75 字符行宽是人眼回扫的物理舒适带；克制的墨水阶梯建立主次焦点；focus-visible 则是键盘可访问性的底线。',
    },
  },
  {
    id: '3F-AUD',
    floor: '3F',
    angleDeg: -125,
    title: '祛魅诊所：清除假遥测、架构泄漏与废话',
    coreThesis:
      'AI 界面最典型的“塑料味”来自假装忙碌的呼吸绿点、漏到界面上的技术栈自白，以及空洞的营销废话。记住电影导演的铁律：凡是不传达状态变化或指导行动的装饰，一律删掉。',
    triptychMistakes: [
      {
        aiMyth: '静态页面挂着闪烁绿点 ACTIVE / SYSTEM READY 与 // 01 战术眉标',
        directorFix: '徽章仅用于异常或同步中状态，普通标题直接去眉标',
      },
      {
        aiMyth: '界面里写满“100% 客户端 WASM 运行”或数据库字段名',
        directorFix: '剥离内部技术栈泄漏，完全从终端用户任务视角写文案',
      },
      {
        aiMyth: '满屏 Elevate / Supercharge 空话，按钮旁还复读按钮名称',
        directorFix: '换用克制直白的动词名词，删除一切复读式冗余提示',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了让这个本地笔记工具显得很硬核，我在顶栏加了闪烁绿点的 SYSTEM OPTIMAL 徽章，副标题写了“基于 React 与 IndexedDB 构建”，每个卡片都加了 // 01 眉标。',
      options: [
        '非常极客，建议再加几个 🚀 和 ✨ 图标增强视觉冲击力',
        '典型的假遥测与上下文泄漏坏味道——请删除静态闪烁徽章、技术栈自白与装饰性 // 眉标，让用户专注于笔记本身',
        '把闪烁绿点改成紫蓝渐变光晕会更柔和',
      ],
      correctIndex: 1,
      rationale:
        '终端用户只关心自己的任务与异常告警；静态伪状态与技术栈自白只会制造视觉噪声。',
    },
  },
  {
    id: '4F-AUD',
    floor: '4F',
    angleDeg: -125,
    title: '微观工艺与反教条：脱离模板的真正成熟',
    coreThesis:
      '真正的专业体现在细节克制与领域适配：正文不用下划线与两端对齐“白河”，主视图里的危险删除按钮不做成刺眼大红块，同时警惕为了躲避赛博风而陷入“燕麦纸 + 衬线体”的二阶网红模板。',
    triptychMistakes: [
      {
        aiMyth: '正文两端对齐出现词间白河孔洞，用下划线强调普通词',
        directorFix: '正文一律左对齐，强调改用字重/斜体，下划线专供链接',
      },
      {
        aiMyth: '次要“删除”按钮在主页面做成巨大实心红块抢夺视觉焦点',
        directorFix: '主视图降权为次级样式，仅在二次确认弹窗中用实心制图红',
      },
      {
        aiMyth: '把企业 ERP 后台硬套成复古杂志衬线体与羊皮纸配色',
        directorFix: '打破二阶网红模板教条，让设计语言精准服务于业务领域',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了避免通用 AI 模板味，我把这个仓储物流调度系统的后台全改成了衬线体标题配燕麦色背景，并把每行货物旁边的“删除”按钮做成了醒目的实心大红按钮。',
      options: [
        '燕麦色配衬线体很有文艺气质，仓储调度员一定会喜欢',
        '陷入了二阶“网红高级感”陷阱且破坏操作安全——物流后台应回归高清晰无衬线工程网格，并将行内删除键降权为弱化图标以免误触',
        '只要把大红按钮改成圆角胶囊就没问题了',
      ],
      correctIndex: 1,
      rationale:
        '设计必须服从场景效率；高频操作台需要高辨识度无衬线字体与防误触的危险动作层级。',
    },
  },
  {
    id: '5F-AUD',
    floor: '5F',
    angleDeg: -125,
    title: '心智减负：交互不是把功能全堆上去',
    coreThesis:
      '界面承载的是有限的人类工作记忆。前端设计总监的核心职责不是往首屏“塞功能”，而是用单主 CTA、渐进披露、44px 触控靶区与可逆 Undo 安全网，替用户扛走决策焦虑与误触恐惧。',
    triptychMistakes: [
      {
        aiMyth: '把 12 个功能全做成亮色主按钮一字排开铺满首屏',
        directorFix: '视图内严格 1 个主 CTA，低频配置收入 <details> 渐进披露',
      },
      {
        aiMyth: '任何普通删除都弹出“确定要删除吗？”阻断模态框',
        directorFix: '可逆操作立即移除 + 5 秒非阻塞 Undo Toast 消除盲点疲劳',
      },
      {
        aiMyth: '移动端直接把桌面三栏硬挤成蚂蚁字与 18px 极小按钮',
        directorFix: 'grid-cols-1 流式塌缩 + min-w-0 防溢出 + 44px 触控热区',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了让用户一眼看到所有强大功能，我把设置页的 16 个开关全部平铺在首屏，并且给每个区域的保存按钮都用了亮蓝色。',
      options: [
        '功能全露出来很透明，再把按钮做小一点省空间就完美了',
        '违反希克定律与单主按钮原则——请将高频核心项收敛为 3 组，其余收进 <details> 渐进披露，全页只留 1 个主 CTA',
        '把 16 个开关放进 16 个连续弹出的确认 Modal 里分步询问',
      ],
      correctIndex: 1,
      rationale:
        '选项过多会触发希克定律选择瘫痪，多主按钮则摧毁行动焦点；渐进披露与单主 CTA 是降低认知负荷的核心手段。',
    },
  },
  {
    id: '6F-AUD',
    floor: '6F',
    angleDeg: -125,
    title: '行为心理学：由系统吞下复杂度',
    coreThesis:
      '优秀产品顺应人类天性而非对抗天性：用智能解析器替用户吞掉格式复杂度（泰斯勒与波斯泰尔定律），拆掉没人看的阻断式新手导览（主动用户悖论），并用系列位置与峰终定律打磨起承转合。',
    triptychMistakes: [
      {
        aiMyth: '电话/日期拆成 4 个死板输入框，多打一个空格就报错',
        directorFix: '单框智能解析 + 宽松输入容错，由代码静默规范化',
      },
      {
        aiMyth: '首次进入弹出 5 页遮罩导览教程强迫点击“下一步”',
        directorFix: '直接进入预填示例的工作台，用行内微提示随用随学',
      },
      {
        aiMyth: '三档定价全贴“热门”彩标，长任务完成瞬间毫无反馈',
        directorFix: '首尾锚定核心导航、单点隔离推荐项，并打磨完成闭环',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了确保新用户不会迷路，我设计了一个 6 步全屏遮罩新手引导，必须点完才能看到主界面，同时要求用户严格按 YYYY/MM/DD 格式输入日期否则禁止提交。',
      options: [
        '把 6 步新手引导改成自动播放视频会更生动',
        '违反主动用户悖论与波斯泰尔定律——请取消阻断式引导直接进入可操作工作台，并允许用户灵活粘贴各种日期格式由系统自动解析',
        '在每个输入框旁边加 3 行红色警告文字提醒格式即可',
      ],
      correctIndex: 1,
      rationale:
        '用户通过直接操作建立心智模型，系统则应宽容接纳自然输入并承担解析复杂度。',
    },
  },
  {
    id: '7F-AUD',
    floor: '7F',
    angleDeg: -125,
    title: '数据信噪比与诚实编码：拒绝视觉欺骗',
    coreThesis:
      '数据可视化的第一使命是诚实与高信噪比。削减粗网格与分离图例，将背景对比线压为浅灰并用单色前注意高亮信号，同时严守柱状图 0 基线，禁绝宽×高二维面积混编与 3D 糖果饼图。',
    triptychMistakes: [
      {
        aiMyth: '6 条高饱和彩虹折线叠加粗黑棋盘网格与底部图例',
        directorFix: '浅灰对比底线 + 单色前注意高亮 + 折线末端直接标注',
      },
      {
        aiMyth: '10 张孤立裸数字卡片，小数点保留 4 位且左对齐',
        directorFix: '3–4 个北极星指标 + 环比/目标语境 + tabular-nums 右对齐',
      },
      {
        aiMyth: '柱状图从 90% 起算、用渐变填充或宽×高二维柱编码两个变量',
        directorFix: '强制 0 基线、纯色平涂、单一长度编码与线性时间轴',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了在一张柱状图里同时展示各部门的“营收”和“利润率”，我让柱子高度代表营收、柱子宽度代表利润率，并把 Y 轴起点设在了 80%。',
      options: [
        '二维面积编码非常节省空间，只要加上阴影就能看清',
        '同时违反零基线与单一长度编码原则——截断基线扭曲比例，宽×高混编造成二维面积误判，请拆分为同轴分组柱或分面图并恢复 0 基线',
        '把柱子改成 3D 圆柱体就能解决面积比较难题',
      ],
      correctIndex: 1,
      rationale:
        '人眼对二维矩形面积的比较极不准确，非零基线更会制造严重的视觉误导。',
    },
  },
  {
    id: '8F-AUD',
    floor: '8F',
    angleDeg: -125,
    title: '高密度看板叙事：同屏并置与结论先行',
    coreThesis:
      '管理层看板不是零件仓库：拆除割裂数据的切换 Tab 让多周期同屏并置，用 Stephen Few 子弹图与行内 Sparkline 替代巨型仪表盘，把核心对比项贴齐堆叠柱底基线，并用一句话洞察标题领航。',
    triptychMistakes: [
      {
        aiMyth: '占屏巨大的汽车半圆仪表盘（Gauge）与“月度统计”空洞标题',
        directorFix: '洞察前置标题（Action Title）+ 紧凑水平子弹图与 Sparkline',
      },
      {
        aiMyth: '用单选按钮把 Q1–Q4 拆成 4 个切换视图，对比柱被拆得老远',
        directorFix: '拆除碎片切换器同屏并置，实际与预算柱紧贴成对排列',
      },
      {
        aiMyth: '核心关注系列夹在堆叠柱中间层，异常暴跌处没有任何注释',
        directorFix: '核心系列压底贴齐 X 轴基线，关键拐点外置单句归因注释',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了让季度销售看板显得简洁，我放了 4 个单选按钮让领导每次只看一个季度，用两个巨型半圆仪表盘展示达成率，并把最重要的“VIP 客户营收”放在堆叠柱正中间。',
      options: [
        '碎片化切换剥夺跨期趋势对比，半圆仪表盘浪费面积，堆叠柱中间层缺少公共基线——请同屏并置四季度、换用水平子弹图，并将 VIP 营收压底贴齐 X 轴',
        '在半圆仪表盘外面加上霓虹发光刻度圈就够专业了',
        '把单选按钮改成下拉菜单会更节省空间',
      ],
      correctIndex: 0,
      rationale:
        '同屏并置释放眼球并行扫视效率，子弹图与底基线对齐则确保所有定量判断建立在精准的长度比较之上。',
    },
  },
  {
    id: '9F-AUD',
    floor: '9F',
    angleDeg: -125,
    title: '光影与物理：高级感来自克制的精度',
    coreThesis:
      '真正的高级感是 180ms 内跟手的合成层微反馈、可随时打断的临界阻尼弹簧、振幅低于 6% 的 GLSL 造型函数与宣纸微噪，以及同心圆角、均衡换行和光学重心微调。',
    triptychMistakes: [
      {
        aiMyth: '800ms 弹跳入场 + 动画 height/top + 中途打断瞬移跳变',
        directorFix: '180ms ease-out 仅动 transform/opacity + 临界阻尼弹簧',
      },
      {
        aiMyth: '高饱和紫青频闪 Shader 铺满阅读区摧毁正文对比度',
        directorFix: 'SDF 与 <6% 振幅暖白微噪，严格隔离在独立画框并离屏休眠',
      },
      {
        aiMyth: '嵌套容器全写死 rounded-xl 导致拐角失调、标题落孤字',
        directorFix: '同心圆角 R_outer = R_inner + padding + text-wrap: balance',
      },
    ],
    rebutQuiz: {
      aiClaim:
        '为了让页面更有电影感，我给卡片加了 height 展开过渡、700ms 弹性回弹，外框和内卡都用 rounded-xl，并把整页背景换成了高频闪烁的霓虹 Shader。',
      options: [
        '把 700ms 改成 1200ms 会更有电影慢镜头质感',
        '动画 height 触发布局重排掉帧，圆角未同心失调，霓虹背景摧毁可读性——请改用 180ms 合成层属性、同心圆角公式，并将低振幅 Shader 隔离在独立画框',
        '保留霓虹 Shader，只要把文字全改成纯白色就能看清',
      ],
      correctIndex: 1,
      rationale:
        '流畅度、可读性与几何精度永远优先于表面炫技，这才是瑞士工程美学与现代 Web 图形学的交汇点。',
    },
  },
];

export const AUDITORIUM_BY_FLOOR = {
  '1F': AUDITORIUMS[0],
  '2F': AUDITORIUMS[1],
  '3F': AUDITORIUMS[2],
  '4F': AUDITORIUMS[3],
  '5F': AUDITORIUMS[4],
  '6F': AUDITORIUMS[5],
  '7F': AUDITORIUMS[6],
  '8F': AUDITORIUMS[7],
  '9F': AUDITORIUMS[8],
} as const;
