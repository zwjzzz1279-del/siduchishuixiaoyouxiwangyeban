/* ===========================================================
   events.data.js —— 事件卡数据（纯数据，不含任何逻辑）
   负责人：成员 B（剧情组）

   字段说明：
     id        唯一标识
     title     事件标题
     text      事件描述（会显示在日志里）
     source    史料依据（供核对，不参与逻辑）
     at        限定只在该节点必定触发（可选，每节点至多一条；会独占本回合事件位）
     condition.nodeIn 限定该事件只在该节点进入随机池，可与通用事件竞争
     when      'crossing' 只在渡河时触发 | 'arrive' 到达时（默认 arrive）
     weight    触发权重（默认 10；0 表示仅由连续触发链兑现，不进随机池）
     once      是否只触发一次（默认 false）
     condition 触发条件（可选）：minTurn / maxTurn / minCrossings /
               supplyAtMost / supplyAtLeast / moraleBelow / nodeIn
     chain     连续触发（可选）：{ id: 后续事件 id, afterTurns: 间隔回合数 }
     effects   数值增减：troops / morale / supply
     log       日志类型：good | bad | info（默认 info）
     reveal    是否揭示敌军部署（供后续迷雾功能使用，不影响当前结算）
   =========================================================== */

(function (G) {
  'use strict';

  G.Data = G.Data || {};

  G.Data.events = [
    /* ===== 一、地点史实事件（关键节点必触发，其余按节点条件进入随机池） ===== */
    {
      id: 'zunyi_meeting',
      title: '遵义会议',
      at: 'zunyi',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年1月15—17日，中共中央在遵义召开政治局扩大会议',
      text: '中共中央在遵义召开扩大会议，确立毛泽东在党和红军中的领导地位。全军士气大振。',
      effects: { morale: 15, supply: 5 }
    },
    {
      id: 'chishui_city',
      title: '攻赤水未克',
      once: true,
      weight: 45,
      condition: { nodeIn: ['chishui'] },
      log: 'bad',
      source: '1935年1月，红一军团进抵赤水城郊，川军已抢先占城，攻城未克',
      text: '红一军团北上进抵赤水城郊，川军已抢先据城固守。红军攻城未克，随即转兵元厚、土城。',
      effects: { troops: -500, morale: -3 }
    },
    {
      id: 'yuanhou_ford',
      title: '猿猴场一渡',
      once: true,
      weight: 45,
      condition: { nodeIn: ['yuanhou'] },
      log: 'info',
      source: '1935年1月29日凌晨，中央红军由猿猴场（今元厚）、土城西渡赤水河',
      text: '红军由猿猴场（今元厚）架设浮桥西渡赤水，向川南古蔺、叙永方向转进，跳出合围。',
      effects: { morale: 4, supply: 3 }
    },
    {
      id: 'tucheng_battle',
      title: '青杠坡之战',
      at: 'tucheng',
      once: true,
      weight: 100,
      log: 'bad',
      source: '1935年1月28日，红军在土城青杠坡与川军郭勋祺部激战，伤亡较大',
      text: '红军在土城青杠坡与川军郭勋祺部激战，敌援兵源源增至。为保存实力，决定次日凌晨西渡赤水。',
      effects: { troops: -1200, morale: -4 }
    },
    {
      id: 'erlangtan_ford',
      title: '二郎滩东渡',
      once: true,
      weight: 45,
      condition: { nodeIn: ['erlangtan'] },
      log: 'good',
      source: '1935年2月18—21日二渡赤水、3月21—22日四渡赤水，均经二郎滩',
      text: '二郎滩是红军二渡、四渡赤水的渡口之一。主力两次由此东渡，回师赤水河以东，令追兵措手不及。',
      effects: { morale: 4, supply: 3 }
    },
    {
      id: 'taipingdu_ford',
      title: '太平渡东渡',
      once: true,
      weight: 45,
      condition: { nodeIn: ['taipingdu'] },
      log: 'good',
      source: '1935年2月18—21日二渡赤水、3月21—22日四渡赤水，均经太平渡',
      text: '红军两度由太平渡东渡赤水：二月回师黔北取遵义，三月再渡南下，把追兵甩在赤水河以北。',
      effects: { morale: 4, supply: 3 }
    },
    {
      id: 'maotai_crossing',
      title: '茅台渡口',
      at: 'maotai',
      once: true,
      weight: 100,
      log: 'info',
      source: '1935年3月16—17日，红军在茅台架设浮桥西渡赤水（三渡）',
      text: '红军在茅台渡口架设浮桥西渡赤水，故意摆出北渡长江的姿态，敌人误判并重兵北调。',
      effects: { morale: 5 }
    },
    {
      id: 'luban_chang',
      title: '鲁班场战斗',
      once: true,
      weight: 45,
      condition: { nodeIn: ['renhuai'] },
      log: 'bad',
      source: '1935年3月15日，红军进攻仁怀鲁班场周浑元部，未能攻克，随后三渡赤水',
      text: '红军在仁怀鲁班场向中央军周浑元部发起攻击，敌凭碉堡顽抗，久攻未下，随即转入三渡赤水。',
      effects: { troops: -1100, morale: -4 }
    },
    {
      id: 'loushan_pass',
      title: '娄山关大捷',
      at: 'loushanguan',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年2月25—26日，红军攻占娄山关，击溃黔军王家烈部',
      text: '红军仰攻娄山关，击溃黔军王家烈部，取得长征以来第一个大胜仗，随即再取遵义。',
      effects: { morale: 12, troops: 1500 }
    },
    {
      id: 'tongzi_retook',
      title: '再克桐梓',
      once: true,
      weight: 45,
      condition: { nodeIn: ['tongzi'] },
      log: 'good',
      source: '1935年2月24日，红军二渡赤水后攻克桐梓，揭开遵义战役序幕',
      text: '红军二渡赤水后再克黔北门户桐梓，守敌望风而逃，遵义战役的序幕由此拉开。',
      effects: { morale: 5, troops: 600 }
    },
    {
      id: 'wujiang_south',
      title: '南渡乌江',
      at: 'wujiang',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年3月31日，红军经江口、大塘、梯子岩等处南渡乌江',
      text: '红军四渡赤水后乘隙南渡乌江，把敌军主力甩在江北，战局遂为我方所主动。',
      effects: { morale: 8, supply: 5 }
    },
    {
      id: 'guiyang_feint',
      title: '佯攻贵阳',
      at: 'guiyang',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年4月初，红军兵逼贵阳，蒋介石急调滇军东援',
      text: '红军兵锋直逼贵阳，正在贵阳督战的蒋介石急调滇军东援。我军乘虚向云南西进。',
      effects: { morale: 8, supply: 6 }
    },
    {
      id: 'shixiangzi',
      title: '石厢子休整',
      once: true,
      weight: 45,
      condition: { nodeIn: ['xuyong'] },
      log: 'info',
      source: '1935年2月初，红军一渡赤水后围攻叙永未下，在石厢子等地休整',
      text: '红军围攻叙永县城未克，遂在石厢子一带短暂休整，补充粮食、整理部队，准备向扎西集结。',
      effects: { supply: 6, morale: 3 }
    },
    {
      id: 'gulin_maneuver',
      title: '川南机动',
      once: true,
      weight: 45,
      condition: { nodeIn: ['gulin'] },
      log: 'info',
      source: '1935年1月底至3月，红军在古蔺、叙永、扎西之间往返穿插',
      text: '古蔺是红军入川第一县，部队在此往返穿插、忽东忽西，令追兵疲于奔命。',
      effects: { morale: 3, supply: 3 }
    },
    {
      id: 'zhaxi_meeting',
      title: '扎西会议',
      at: 'zhaxi',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年2月上旬，中共中央在云南威信扎西等地开会并整编部队',
      text: '红军在云南威信扎西整编部队，精简机关、充实战斗连队，部队更加灵活。',
      effects: { morale: 8, supply: 8 }
    },
    {
      id: 'zhenxiong_feint',
      title: '镇雄佯动',
      once: true,
      weight: 45,
      condition: { nodeIn: ['zhenxiong'] },
      log: 'info',
      source: '1935年2月，红军在镇雄、威信一带佯动，甩开滇军后回师东进',
      text: '红军在乌蒙山区的镇雄、威信一带虚张声势，滇军不敢贸然逼近，主力得以回师东进。',
      effects: { morale: 4 }
    },
    {
      id: 'jiming_sansheng',
      title: '鸡鸣三省会议',
      once: true,
      weight: 45,
      condition: { nodeIn: ['bijie'] },
      log: 'good',
      source: '1935年2月5日，中共中央在川滇黔交界“鸡鸣三省”一带召开会议',
      text: '中央在川滇黔交界的“鸡鸣三省”一带研究分工与行动方针，统一了部队转战的思想。',
      effects: { morale: 5, supply: 3 }
    },
    {
      id: 'qujing_meeting',
      title: '三元宫会议',
      at: 'qujing',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年4月27日，中共中央、中革军委在曲靖西山三元宫召开联席会议，确定抢渡金沙江',
      text: '中共中央、中革军委在曲靖西山三元宫确定抢渡金沙江的方针，全军指向北渡要点皎平渡。',
      effects: { morale: 6, supply: 4 }
    },
    {
      id: 'kunming_feint',
      title: '佯攻昆明',
      at: 'kunming',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年4月底，红军前锋直抵昆明近郊杨林，滇军回援，红军乘虚西进',
      text: '红军前锋进抵昆明近郊杨林，摆出攻城姿态。滇军急回援省会，我军乘虚直奔金沙江。',
      effects: { morale: 6 }
    },
    {
      id: 'jinsha_crossing',
      title: '抢渡金沙江',
      at: 'jiaopingdu',
      once: true,
      weight: 100,
      log: 'good',
      source: '1935年5月3—9日，中央红军在皎平渡靠6只木船、37名船工，7天7夜渡过金沙江',
      text: '红军在皎平渡靠 6 只木船、37 名船工昼夜摆渡，7 天 7 夜全部渡过金沙江，从此摆脱数十万追兵。',
      effects: { morale: 20 }
    },

    /* ================= 二、通用随机事件 ================= */
    {
      id: 'rich_farm',
      title: '打土豪分田地',
      weight: 14,
      log: 'good',
      source: '红军沿途发动群众、没收土豪劣绅财物分给贫苦农民',
      text: '部队在沿途没收土豪劣绅财物分给贫苦农民，群众踊跃参军，补充了给养与兵员。',
      effects: { supply: 12, troops: 800, morale: 4 }
    },
    {
      id: 'cold_food',
      title: '群众送来军粮',
      weight: 12,
      log: 'good',
      source: '黔北、川南群众为红军送粮带路',
      text: '当地群众把仅有的粮食送给了红军，还主动为部队带路。',
      effects: { supply: 10, morale: 3 }
    },
    {
      id: 'scout_report',
      title: '侦察员报告',
      weight: 12,
      log: 'info',
      source: '红军侦察分队化装侦察，掌握敌军番号与部署',
      text: '侦察员摸清了附近敌军番号与部署，我军得以避开敌军主力。',
      effects: { morale: 3 },
      reveal: true
    },
    {
      id: 'night_march',
      title: '昼夜兼程',
      weight: 10,
      log: 'info',
      source: '四渡赤水期间红军多次连续急行军、夜行军',
      text: '部队冒雨急行军，甩开了尾追之敌，但战士极度疲惫。',
      effects: { morale: -5, supply: -6 }
    },
    {
      id: 'bad_weather',
      title: '大雨滂沱',
      weight: 10,
      log: 'bad',
      source: '1935年2月川黔滇边雨雪连绵、山道泥泞',
      text: '山道泥泞，行军速度大减，部分战士掉队。',
      effects: { morale: -4, supply: -8 }
    },
    {
      id: 'air_raid',
      title: '敌机轰炸',
      weight: 9,
      log: 'bad',
      source: '国民党空军沿川黔滇大道反复侦察、俯冲扫射',
      text: '国民党飞机发现红军行踪，俯冲扫射并投弹，部队出现伤亡。',
      effects: { troops: -1200, morale: -6 }
    },
    {
      id: 'illness',
      title: '疟疾流行',
      weight: 8,
      log: 'bad',
      source: '转战川黔滇湿热山区，加之连日疲劳，部队多发疾病',
      text: '水土不服加上连日行军，不少战士染上疟疾，减员明显。',
      effects: { troops: -900, morale: -3 }
    },
    {
      id: 'deserter',
      title: '逃兵事件',
      weight: 6,
      log: 'bad',
      source: '长途转战、给养困难时期个别人员离队',
      text: '少数意志薄弱者趁夜离队，部队情绪受到影响。',
      effects: { troops: -500, morale: -5 }
    },
    {
      id: 'capture_supply',
      title: '缴获敌军辎重',
      weight: 10,
      log: 'good',
      source: '遵义战役等战斗中缴获敌军粮食、弹药与辎重',
      text: '先头部队截获敌军一支运输队，获得弹药与粮食。',
      effects: { supply: 15, morale: 5 }
    },
    {
      id: 'red_slogans',
      title: '刷写宣传标语',
      weight: 9,
      log: 'info',
      source: '红军沿途在墙面、岩壁书写抗日反蒋标语，宣传群众',
      text: '宣传队在村镇岩壁刷写标语、向群众宣讲主张，沿途民心向我，士气略有提振。',
      effects: { morale: 3, supply: 2 }
    },
    {
      id: 'local_guide',
      title: '老乡带走小道',
      weight: 10,
      log: 'good',
      source: '当地群众与游击队为红军带路，绕开敌军封锁线',
      text: '熟悉山道的老乡自告奋勇带路，部队绕过敌军封锁线，少走了许多弯路。',
      effects: { supply: 4, morale: 2 }
    },
    {
      id: 'wounded_care',
      title: '安置伤病员',
      weight: 8,
      log: 'info',
      source: '红军卫生部与担架队转移伤员，群众掩护安置',
      text: '部队掩护担架队把伤员转移到安全村寨，行军因此放缓，但人心更齐。',
      effects: { troops: -300, morale: 3 }
    },
    {
      id: 'cold_bivouac',
      title: '山林露宿',
      weight: 9,
      log: 'bad',
      source: '1935年2月川南、黔北雨雪天气下部队常在山林野外宿营',
      text: '为避开敌机，部队在湿冷山林中露宿一夜，冻伤与病号增加。',
      effects: { morale: -4, supply: -5 }
    },
    {
      id: 'wumeng_mountain',
      title: '翻越乌蒙山',
      weight: 8,
      log: 'bad',
      source: '1935年2—3月红军转战乌蒙山区，山高路险、人烟稀少',
      text: '乌蒙山高谷深、路径崎岖，部队攀越一整天，给养消耗很大。',
      effects: { morale: -3, supply: -7 }
    },
    {
      id: 'enemy_recon',
      title: '敌机低空侦察',
      weight: 8,
      log: 'bad',
      source: '蒋介石调派飞机每日沿赤水河两岸侦察红军动向',
      text: '敌机低空盘旋侦察，部队被迫分散隐蔽，行军节奏被打乱。',
      effects: { morale: -3, supply: -4 }
    },
    {
      id: 'decode_telegram',
      title: '破译敌军密电',
      weight: 8,
      log: 'good',
      source: '红军情报人员破译国民党军往来密电，掌握追堵部署',
      text: '情报人员破译敌军密电，摸清了各路追兵的下一步动向，指挥从容许多。',
      effects: { morale: 4 },
      reveal: true
    },
    {
      id: 'local_recruits',
      title: '青年踊跃参军',
      weight: 8,
      log: 'good',
      source: '红军在遵义、桐梓等地扩红，穷苦青年报名参军',
      text: '当地穷苦青年听说红军主张，纷纷报名参军，部队补充了新鲜血液。',
      effects: { troops: 900, morale: 3 }
    },
    {
      id: 'militia_ambush',
      title: '地方民团袭扰',
      weight: 8,
      log: 'bad',
      source: '国民党地方保安团、民团在山区隘口袭扰红军',
      text: '地方民团凭借熟悉的地形在隘口袭扰，后卫部队花了不少气力才将其驱散。',
      effects: { troops: -600, morale: -3 }
    },
    {
      id: 'worn_straw_shoes',
      title: '草鞋磨穿',
      weight: 7,
      log: 'bad',
      source: '四渡赤水往返行军近千里，战士鞋袜严重磨损',
      text: '连日往返奔袭，草鞋磨穿，不少战士赤脚踩过碎石山路，非战斗减员增多。',
      effects: { troops: -200, morale: -3 }
    },
    {
      id: 'cook_gruel',
      title: '就地筹粮熬粥',
      weight: 10,
      log: 'good',
      source: '红军在驻地筹集杂粮、野菜，分食度荒',
      text: '供给部门就地筹来杂粮与蔬菜，全军喝上一顿热粥，体力有所恢复。',
      effects: { supply: 6, morale: 2 }
    },

    /* ================= 三、渡河专属事件 ================= */
    {
      id: 'ferry_success',
      title: '抢渡成功',
      weight: 18,
      when: 'crossing',
      log: 'good',
      source: '红军多次趁夜架设浮桥、征集船只迅速渡过赤水河',
      text: '红军趁夜色架起浮桥，主力迅速渡过赤水河，敌人扑了个空。',
      effects: { morale: 6 }
    },
    {
      id: 'ferry_pursued',
      title: '渡河中遭追击',
      weight: 12,
      when: 'crossing',
      log: 'bad',
      source: '一渡、四渡时后卫部队在渡口阻击追兵，掩护主力过河',
      text: '渡河时追兵赶到河边，后卫部队拼死阻击，掩护主力过河，损失较大。',
      effects: { troops: -1500, morale: -4 }
    },
    {
      id: 'ferry_fog',
      title: '大雾掩护',
      weight: 10,
      when: 'crossing',
      log: 'good',
      source: '赤水河谷冬季多晨雾，红军借夜暗与雾气隐蔽渡河',
      text: '河谷浓雾弥漫，红军借雾渡河，敌军竟未察觉。',
      effects: { morale: 5, supply: 3 }
    },
    {
      id: 'pontoon_bridge',
      title: '工兵架设浮桥',
      weight: 12,
      when: 'crossing',
      log: 'info',
      source: '红军工兵用木板、竹筏和绳索在赤水河架设浮桥',
      text: '工兵迅速搭起浮桥，人马辎重有序过河，但耗费了一批木料与绳索。',
      effects: { morale: 4, supply: -2 }
    },
    {
      id: 'boat_ferry',
      title: '征船昼夜摆渡',
      weight: 12,
      when: 'crossing',
      log: 'good',
      source: '红军向沿河群众征集木船，昼夜往返摆渡',
      text: '沿河船工撑来木船协助摆渡，渡口秩序井然，部队顺利抵达对岸。',
      effects: { morale: 3, supply: 3 }
    },
    {
      id: 'rear_guard',
      title: '后卫掩护渡河',
      weight: 10,
      when: 'crossing',
      log: 'bad',
      source: '渡河时红军留后卫分队阻击尾追之敌',
      text: '后卫依托河岸工事顶住追兵，为主力争取了宝贵的渡河时间，自身付出伤亡。',
      effects: { troops: -900, morale: -2 }
    },
    {
      id: 'enemy_misjudge',
      title: '敌军判断失误',
      weight: 10,
      when: 'crossing',
      log: 'good',
      source: '红军三渡赤水后示形于敌，蒋介石误判其将北渡长江，重兵北调',
      text: '红军故意留下北渡姿态，敌军果然误判并调兵北上，我军赢得了机动空间。',
      effects: { morale: 5 }
    },
    {
      id: 'ford_blocked',
      title: '渡口受阻改道',
      weight: 7,
      when: 'crossing',
      log: 'bad',
      source: '敌军抢占部分渡口时，红军改选上游浅滩或支流渡河',
      text: '预定渡口被敌军先占，部队改从上游浅滩涉渡，人马受寒、物资受损。',
      effects: { troops: -800, supply: -6, morale: -4 }
    },

    /* ================= 四、连续触发事件链 ================= */
    /* 链一：连续断粮（补给见底才可能起始，随后两回合按条件兑现） */
    {
      id: 'famine_start',
      title: '粮草告罄',
      weight: 8,
      once: true,
      log: 'bad',
      condition: { supplyAtMost: 25 },
      chain: { id: 'famine_second_day', afterTurns: 1 },
      source: '1935年转战途中给养困难，粮食时常接续不上',
      text: '兜里只剩少量杂粮，部队开始以野菜充饥。若下一回合仍筹不到粮，断粮将持续削弱战斗力。',
      effects: { supply: -10, morale: -3 }
    },
    {
      id: 'famine_second_day',
      title: '连续断粮·第二日',
      weight: 0,
      once: true,
      log: 'bad',
      condition: { supplyAtMost: 30 },
      chain: { id: 'famine_third_day', afterTurns: 1 },
      source: '连续急行军且无法就地筹粮时的非战斗减员',
      text: '连续第二日断粮，战士体力下降，病号与掉队者明显增多，士气持续走低。',
      effects: { troops: -700, morale: -5, supply: -5 }
    },
    {
      id: 'famine_third_day',
      title: '连续断粮·第三日',
      weight: 0,
      once: true,
      log: 'bad',
      condition: { supplyAtMost: 30 },
      source: '长时间缺乏粮食导致的严重非战斗减员',
      text: '连续第三日无粮，部队已靠草根树皮支撑，减员加剧，急需就地筹粮或缴获补给。',
      effects: { troops: -900, morale: -6, supply: -6 }
    },

    /* 链二：敌军连续紧逼 */
    {
      id: 'pursuit_alert',
      title: '敌军紧逼',
      weight: 7,
      once: true,
      log: 'bad',
      condition: { minTurn: 8 },
      chain: { id: 'pursuit_ambush', afterTurns: 1 },
      source: '中央军周浑元部等快速纵队昼夜尾追',
      text: '侦察哨发现追兵先锋距驻地不过半日路程，全军进入警戒，准备连夜转移。',
      effects: { morale: -2 }
    },
    {
      id: 'pursuit_ambush',
      title: '追兵夜袭',
      weight: 0,
      once: true,
      log: 'bad',
      source: '追兵趁夜向红军宿营地发起突袭',
      text: '次日凌晨，追兵果然袭来。警戒分队仓促应战，掩护主力撤离，部队略有损失。',
      effects: { troops: -600, morale: -4, supply: -4 }
    },

    /* 链三：乘胜扩大战果 */
    {
      id: 'victory_momentum',
      title: '士气如虹',
      weight: 7,
      once: true,
      log: 'good',
      condition: { minCrossings: 2 },
      chain: { id: 'victory_followup', afterTurns: 1 },
      source: '二渡赤水后连克桐梓、娄山关、遵义，全军士气高涨',
      text: '连日机动连连得手，指战员信心倍增，各纵队求战心切。',
      effects: { morale: 4 }
    },
    {
      id: 'victory_followup',
      title: '乘胜扩大战果',
      weight: 0,
      once: true,
      log: 'good',
      source: '遵义战役后乘胜追击、扩大缴获与扩红成果',
      text: '次日乘胜出击，当地青年纷纷入伍，还顺手收缴了一批敌军存粮。',
      effects: { troops: 500, morale: 3, supply: 4 }
    }
  ];

})(window.Game = window.Game || {});
