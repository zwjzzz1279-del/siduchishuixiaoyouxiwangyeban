/* ===========================================================
   map.data.js —— 地图数据（纯数据，不含任何逻辑）
   负责人：成员 B（地图组）
   改动约定：
     · 只增删数据，不要在这里写函数
     · 节点 id 一旦发布不要改名（存档与日志依赖它）
     · 坐标基于 760x520 的画布坐标系，x 向东、y 向南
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
    { id: 'chishui',    name: '赤水',   x: 562, y: 76,  type: 'town', bank: 'east', supply: 6,
      note: '赤水县城，赤水河在此附近汇入长江水系' },
    { id: 'yuanhou',    name: '元厚',   x: 536, y: 126, type: 'ford', bank: 'east', supply: 4,
      note: '一渡赤水渡口之一，1935 年 1 月 29 日红军由此西渡' },
    { id: 'tucheng',    name: '土城',   x: 520, y: 172, type: 'ford', bank: 'east', supply: 5,
      note: '一渡赤水主渡口，土城战役后红军西渡赤水转入川南' },
    { id: 'erlangtan',  name: '二郎滩', x: 500, y: 222, type: 'ford', bank: 'east', supply: 5,
      note: '二渡、四渡赤水的渡口之一' },
    { id: 'taipingdu',  name: '太平渡', x: 488, y: 262, type: 'ford', bank: 'east', supply: 6,
      note: '二渡、四渡赤水的主要渡口' },
    { id: 'maotai',     name: '茅台',   x: 524, y: 338, type: 'ford', bank: 'east', supply: 5,
      note: '三渡赤水渡口，1935 年 3 月红军由此西渡' },

    /* —— 赤水河以东 —— */
    { id: 'renhuai',    name: '仁怀',   x: 558, y: 366, type: 'town', bank: 'east', supply: 4,
      note: '黔北重镇，遵义与茅台之间的必经之地' },
    { id: 'zunyi',      name: '遵义',   x: 620, y: 244, type: 'city', bank: 'east', supply: 10,
      note: '遵义会议召开地，红军长征中的转折点' },
    { id: 'loushanguan',name: '娄山关', x: 636, y: 186, type: 'pass', bank: 'east', supply: 3,
      note: '黔北天险，娄山关大捷发生地' },
    { id: 'tongzi',     name: '桐梓',   x: 644, y: 130, type: 'town', bank: 'east', supply: 4,
      note: '黔北门户，扼守川黔大道' },
    { id: 'wujiang',    name: '乌江',   x: 600, y: 338, type: 'pass', bank: 'east', supply: 3,
      note: '天险乌江，四渡赤水后红军南渡乌江' },
    { id: 'guiyang',    name: '贵阳',   x: 568, y: 440, type: 'city', bank: 'east', supply: 9,
      note: '贵州省城，红军佯攻贵阳以调出滇军' },

    /* —— 赤水河以西 —— */
    { id: 'xuyong',     name: '叙永',   x: 300, y: 110, type: 'town', bank: 'west', supply: 5,
      note: '川南要地，一渡赤水后红军曾攻打此地' },
    { id: 'gulin',      name: '古蔺',   x: 370, y: 152, type: 'town', bank: 'west', supply: 5,
      note: '川南古蔺，四次渡河的主要机动区域' },
    { id: 'zhaxi',      name: '扎西',   x: 254, y: 232, type: 'town', bank: 'west', supply: 5,
      note: '云南威信扎西，扎西会议召开地' },
    { id: 'zhenxiong',  name: '镇雄',   x: 210, y: 322, type: 'town', bank: 'west', supply: 4,
      note: '滇东北门户' },
    { id: 'bijie',      name: '毕节',   x: 304, y: 366, type: 'town', bank: 'west', supply: 5,
      note: '黔西北重镇' },

    /* —— 南线：西进云南、北渡金沙江 —— */
    { id: 'qujing',     name: '曲靖',   x: 400, y: 468, type: 'town', bank: 'south', supply: 4,
      note: '滇东要道，红军由此西进云南' },
    { id: 'kunming',    name: '昆明',   x: 246, y: 480, type: 'city', bank: 'south', supply: 7,
      note: '云南省城，红军兵临城下佯攻，实为北上金沙江争取时间' },
    { id: 'jiaopingdu', name: '皎平渡', x: 104, y: 402, type: 'ford', bank: 'south', supply: 3,
      note: '金沙江渡口，1935 年 5 月红军由此北渡金沙江，摆脱数十万追兵 —— 本关终点' }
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
      labelAt: { x: 600, y: 240, rotate: -72 },
      points: [
        [524, 340], [505, 300], [492, 268], [500, 222],
        [518, 176], [536, 126], [552, 100], [562, 76], [572, 44]
      ]
    },
    {
      id: 'jinsha-river',
      name: '金沙江',
      labelAt: { x: 70, y: 360, rotate: -20 },
      points: [
        [40, 470], [90, 430], [104, 402], [150, 350], [210, 316], [270, 300]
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
