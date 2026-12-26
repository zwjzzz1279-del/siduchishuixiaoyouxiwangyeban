/* ===========================================================
   map.data.js —— 地图数据（纯数据，不含任何逻辑）
   负责人：成员 A（地图组）
   改动约定：
     · 只增删数据，不要在这里写函数
     · 节点 id 一旦发布不要改名（存档与日志依赖它）
     · 坐标基于 760x520 的画布坐标系，x 向东、y 向南
     · note 会作为鼠标悬停提示显示，可用 \n 分行
   =========================================================== */

(function (G) {
  'use strict';

  G.Data = G.Data || {};

  /* ---------- 节点 ----------
     bank: 'east' | 'west'   赤水河东岸 / 西岸，用于判定"渡河方向"
     supply: 进入该地可获得的补给点数
     type:   city 城市 | town 城镇 | ford 渡口 | pass 关隘
  --------------------------------- */
  G.Data.nodes = [
    /* —— 赤水河沿岸渡口（自北向南） —— */
    { id: 'chishui',    name: '赤水',   x: 486, y: 30,  type: 'town', bank: 'east', supply: 6, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '赤水县城（今赤水市），赤水河下游的川黔边境重镇。\n1935年1月，红一军团北上进抵城郊，因川军已抢先占领县城而攻城未克；红军随即转兵元厚、土城，西渡赤水河。' },
    { id: 'yuanhou',    name: '元厚',   x: 550, y: 30, type: 'ford', bank: 'east', supply: 4, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '旧称猿猴场，赤水河东岸渡口。\n1935年1月29日凌晨，中央红军分路从猿猴场（今元厚）、土城地区一渡赤水河，向川南古蔺、叙永方向转进。' },
    { id: 'tucheng',    name: '土城',   x: 582, y: 85,  type: 'ford', bank: 'east', supply: 5, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '赤水河畔古镇，一渡赤水主渡口。\n1935年1月28日，红军在土城青杠坡与川军郭勋祺部激战；因敌援兵不断，次日凌晨从土城、元厚地区西渡赤水河，向川南转进。' },
    { id: 'erlangtan',  name: '二郎滩', x: 518, y: 86, type: 'ford', bank: 'east', supply: 5, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '赤水河重要渡口。\n1935年2月18日至21日，红军在太平渡、二郎滩二渡赤水，回师黔北；3月21日至22日，又由太平渡、二郎滩等渡口东渡赤水（四渡）。' },
    { id: 'taipingdu',  name: '太平渡', x: 550, y: 141, type: 'ford', bank: 'east', supply: 6, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '赤水河主要渡口之一。\n1935年2月18日至21日、3月21日至22日，红军两度从太平渡、二郎滩等渡口东渡赤水河，分别完成二渡和四渡。' },
    { id: 'maotai',     name: '茅台',   x: 616, y: 140, type: 'ford', bank: 'east', supply: 5, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '赤水河畔名镇，三渡赤水主要渡口。\n1935年3月16日至17日，红军从茅台铁索浮桥及附近浮桥西渡赤水河，并有意摆出北渡长江的姿态，将敌军主力诱向川南。' },

    /* —— 赤水河以东 —— */
    /* 坐标由 (558,366) 微调至 (568,380)：避开茅台标签与红军五角星的重叠 */
    { id: 'renhuai',    name: '仁怀',   x: 613, y: 204, type: 'town', bank: 'east', supply: 4, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '黔北重镇，遵义与茅台之间的要地。\n1935年3月，红军在仁怀鲁班场与敌激战，随后进占仁怀县城；3月16日起，红军由茅台三渡赤水。' },
    { id: 'zunyi',      name: '遵义',   x: 674, y: 166, type: 'city', bank: 'east', supply: 10, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '黔北重镇。\n1935年1月15日至17日，中共中央在此召开政治局扩大会议（遵义会议）。2月28日，红军二渡赤水后重占遵义，取得长征以来最大胜利。' },
    { id: 'loushanguan',name: '娄山关', x: 667, y: 100, type: 'pass', bank: 'east', supply: 3, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '大娄山主峰，遵义北大门。\n1935年2月25日至26日，红军二渡赤水后猛攻娄山关，击溃黔军，史称“娄山关大捷”，随后再占遵义。' },
    { id: 'tongzi',     name: '桐梓',   x: 646, y: 40,  type: 'town', bank: 'east', supply: 4, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '黔北门户，川黔大道要冲。\n1935年1月红军进占桐梓；2月24日，红军二渡赤水后再次攻克桐梓，揭开遵义战役的序幕。' },
    { id: 'wujiang',    name: '乌江',   x: 668, y: 237, type: 'pass', bank: 'east', supply: 3, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '天险乌江。\n1935年1月初，红军强渡乌江，进占遵义；四渡赤水后，又于3月31日经江口、大塘、梯子岩等处南渡乌江，把敌军主力甩在江北。' },
    { id: 'guiyang',    name: '贵阳',   x: 622, y: 290, type: 'city', bank: 'east', supply: 9, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '贵州省城。\n1935年4月初，红军南渡乌江后兵锋直逼贵阳；正在贵阳督战的蒋介石急调滇军东援，红军乘虚西进云南。' },

    /* —— 赤水河以西 —— */
    { id: 'xuyong',     name: '叙永',   x: 454, y: 85,  type: 'town', bank: 'west', supply: 5, label: { dx: 0, dy: 18, anchor: 'middle' },
      note: '川南要地。\n1935年2月初，红军一渡赤水后进入川南，围攻叙永县城，并在石厢子等地休整，随后向扎西集结。' },
    { id: 'gulin',      name: '古蔺',   x: 486, y: 141, type: 'town', bank: 'west', supply: 5, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '川南重镇，中央红军入川第一县。\n1935年1月29日，红军从土城、元厚一渡赤水进入古蔺县境；此后在古蔺、叙永、扎西之间往返穿插，古蔺成为四渡赤水的重要机动区域。' },
    { id: 'zhaxi',      name: '扎西',   x: 412, y: 133, type: 'town', bank: 'west', supply: 5, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '云南威信县扎西镇，一渡赤水后的红军集结地。\n1935年2月上旬，中共中央在威信水田寨、大河滩、扎西镇等地连续召开会议，统称“扎西会议”；红军在此进行整编。' },
    { id: 'zhenxiong',  name: '镇雄',   x: 404, y: 197, type: 'town', bank: 'west', supply: 4, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '滇东北门户，地处乌蒙山区。\n1935年2月，中央红军一渡赤水后集结扎西，并在镇雄、威信一带佯动，甩开尾追的滇军，随后回师东进。' },
    { id: 'bijie',      name: '毕节',   x: 469, y: 203, type: 'town', bank: 'west', supply: 5, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '黔西北重镇。\n1935年2月初，中央红军到达川滇黔交界的毕节林口“鸡鸣三省”一带，中共中央在此召开会议；4月，红九军团留在黔西北伪装主力，掩护中央红军南渡乌江。' },

    /* —— 南线：西进云南、北渡金沙江 —— */
    { id: 'qujing',     name: '曲靖',   x: 292, y: 434, type: 'town', bank: 'south', supply: 4, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '入滇锁钥、滇东重镇。\n1935年4月下旬，中央红军进入云南，包围曲靖县城但围而不打；4月27日，中共中央、中革军委在曲靖西山三元宫召开联席会议，确定抢渡金沙江。' },
    { id: 'kunming',    name: '昆明',   x: 166, y: 490, type: 'city', bank: 'south', supply: 7, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '云南省城。\n1935年4月底，中央红军进占嵩明、寻甸，前锋直抵昆明近郊杨林，摆出佯攻昆明之势；滇军回援，红军乘虚西进，直奔金沙江。' },
    { id: 'jiaopingdu', name: '皎平渡', x: 105, y: 355, type: 'ford', bank: 'south', supply: 3, label: { dx: 5, dy: 18, anchor: 'start' },
      note: '金沙江川滇交界处的重要渡口。\n1935年5月3日至9日，中央红军主力靠6只木船，在37名船工昼夜摆渡下，用7天7夜全部渡过金沙江，摆脱了数十万敌军的追堵。本关终点。' }
  ];

  /* ---------- 连线 ----------
     river: true 表示该条连线跨越赤水河（渡河）
  --------------------------------- */
  G.Data.edges = [
    /* 东岸沿河陆路 */
    ['chishui', 'yuanhou'],
    ['yuanhou', 'tucheng'],
    ['tucheng', 'erlangtan'],
    ['erlangtan', 'taipingdu'],
    ['taipingdu', 'maotai'],
    ['maotai', 'renhuai'],

    /* 东侧内陆 */
    ['renhuai', 'zunyi'],
    ['zunyi', 'loushanguan'],
    ['loushanguan', 'tongzi'],
    ['tongzi', 'yuanhou'],
    ['zunyi', 'wujiang'],
    ['wujiang', 'guiyang'],

    /* 西岸陆路 */
    ['xuyong', 'gulin'],
    ['gulin', 'zhaxi'],
    ['zhaxi', 'zhenxiong'],
    ['zhenxiong', 'bijie'],
    ['gulin', 'bijie'],

    /* 南线 */
    ['bijie', 'qujing'],
    ['qujing', 'kunming'],
    ['bijie', 'kunming'],
    ['kunming', 'jiaopingdu'],
    ['qujing', 'guiyang'],

    /* —— 跨越赤水河（渡河连线） —— */
    { a: 'tucheng',   b: 'gulin', river: true },
    { a: 'yuanhou',   b: 'gulin', river: true },
    { a: 'erlangtan', b: 'gulin', river: true },
    { a: 'taipingdu', b: 'gulin', river: true },
    { a: 'maotai',    b: 'gulin', river: true },
    { a: 'chishui',   b: 'xuyong', river: true }
  ];

  /* ---------- 河流走向（仅用于绘制，不参与逻辑） ---------- */
  G.Data.rivers = [
    {
      id: 'chishui-river',
      name: '赤水河',
      labelAt: { x: 581, y: 62, rotate: -58 },
      points: [
        [613, 159], [601, 143], [592, 126], [563, 111],
        [537, 98], [532, 89], [543, 80], [551, 69],
        [549, 58], [546, 50], [530, 37], [514, 28],
        [523, 11]
      ]
    },
    {
      id: 'jinsha-river',
      name: '金沙江',
      labelAt: { x: 84, y: 339, rotate: -42 },
      points: [
        [146, 394], [123, 374], [105, 355], [84, 332],
        [73, 309]
      ]
    }
  ];

  /* ---------- 初始态势 ---------- */
  G.Data.startNode = 'zunyi';
  G.Data.goalNode  = 'jiaopingdu';

  G.Data.initial = {
    troops: 30000,
    morale: 70,
    supply: 150,
    maxTurn: 30
  };

  /* speed：每回合可移动的步数。中央军为快速纵队，追得最快 */
  G.Data.enemies = [
    { id: 'guo',    name: '川军·郭勋祺部',   node: 'xuyong',  troops: 12000, speed: 1 },
    { id: 'sun',    name: '滇军·孙渡部',     node: 'zhaxi',   troops: 10000, speed: 1 },
    { id: 'zhou',   name: '中央军·周浑元部', node: 'tongzi',  troops: 14000, speed: 2 },
    { id: 'wang',   name: '黔军·王家烈部',   node: 'bijie',   troops: 8000,  speed: 1 }
  ];

})(window.Game = window.Game || {});
