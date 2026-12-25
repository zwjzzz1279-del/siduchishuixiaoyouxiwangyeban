/* ===========================================================
   events.data.js —— 事件卡数据（纯数据）
   负责人：成员 C（剧情与事件组）

   字段说明：
     id       唯一标识
     title    事件标题
     text     事件描述（会显示在日志里）
     at       限定只在该节点触发（可选，省略表示任意地点都可能触发）
     when     'crossing' 只在渡河时触发 | 'arrive' 到达时 | 'turn' 回合开始（默认 arrive）
     weight   触发权重（默认 10）
     once     是否只触发一次（默认 false）
     effects  数值增减：troops / morale / supply
     log      日志类型：good | bad | info（默认 info）
   =========================================================== */

(function (G) {
  'use strict';

  G.Data = G.Data || {};

  G.Data.events = [
    /* ---------- 历史节点事件 ---------- */
    {
      id: 'zunyi_meeting',
      title: '遵义会议',
      at: 'zunyi',
      once: true,
      weight: 100,
      log: 'good',
      text: '中共中央在遵义召开扩大会议，确立毛泽东在党和红军中的领导地位。全军士气大振。',
      effects: { morale: 15, supply: 5 }
    },
    {
      id: 'loushan_pass',
      title: '娄山关大捷',
      at: 'loushanguan',
      once: true,
      weight: 100,
      log: 'good',
      text: '红军仰攻娄山关，击溃黔军王家烈部，取得长征以来第一个大胜仗。',
      effects: { morale: 12, troops: 1500 }
    },
    {
      id: 'zhaxi_meeting',
      title: '扎西会议',
      at: 'zhaxi',
      once: true,
      weight: 100,
      log: 'good',
      text: '红军在云南威信扎西整编部队，精简机关、充实战斗连队，部队更加灵活。',
      effects: { morale: 8, supply: 8 }
    },
    {
      id: 'maotai_crossing',
      title: '茅台渡口',
      at: 'maotai',
      once: true,
      weight: 100,
      log: 'info',
      text: '红军在茅台渡口架设浮桥西渡赤水，敌人误判红军将北渡长江，重兵北调。',
      effects: { morale: 5 }
    },
    {
      id: 'jinsha_crossing',
      title: '抢渡金沙江',
      at: 'jiaopingdu',
      once: true,
      weight: 100,
      log: 'good',
      text: '红军在皎平渡用七条小船昼夜摆渡，九昼夜渡过金沙江，从此摆脱数十万追兵。',
      effects: { morale: 20 }
    },

    /* ---------- 通用随机事件 ---------- */
    {
      id: 'rich_farm',
      title: '打土豪分田地',
      weight: 14,
      log: 'good',
      text: '部队在沿途没收土豪劣绅财物分给贫苦农民，群众踊跃参军，补充了给养与兵员。',
      effects: { supply: 12, troops: 800, morale: 4 }
    },
    {
      id: 'cold_food',
      title: '群众送来军粮',
      weight: 12,
      log: 'good',
      text: '当地群众把仅有的粮食送给了红军，还主动为部队带路。',
      effects: { supply: 10, morale: 3 }
    },
    {
      id: 'scout_report',
      title: '侦察员报告',
      weight: 12,
      log: 'info',
      text: '侦察员摸清了附近敌军番号与部署，我军得以避开敌军主力。',
      effects: { morale: 3 },
      reveal: true
    },
    {
      id: 'night_march',
      title: '昼夜兼程',
      weight: 10,
      log: 'info',
      text: '部队冒雨急行军，甩开了尾追之敌，但战士极度疲惫。',
      effects: { morale: -5, supply: -6 }
    },
    {
      id: 'bad_weather',
      title: '大雨滂沱',
      weight: 10,
      log: 'bad',
      text: '山道泥泞，行军速度大减，部分战士掉队。',
      effects: { morale: -4, supply: -8 }
    },
    {
      id: 'air_raid',
      title: '敌机轰炸',
      weight: 9,
      log: 'bad',
      text: '国民党飞机发现红军行踪，俯冲扫射并投弹，部队出现伤亡。',
      effects: { troops: -1200, morale: -6 }
    },
    {
      id: 'illness',
      title: '疟疾流行',
      weight: 8,
      log: 'bad',
      text: '水土不服加上连日行军，不少战士染上疟疾，减员明显。',
      effects: { troops: -900, morale: -3 }
    },
    {
      id: 'deserter',
      title: '逃兵事件',
      weight: 6,
      log: 'bad',
      text: '少数意志薄弱者趁夜离队，部队情绪受到影响。',
      effects: { troops: -500, morale: -5 }
    },
    {
      id: 'capture_supply',
      title: '缴获敌军辎重',
      weight: 10,
      log: 'good',
      text: '先头部队截获敌军一支运输队，获得弹药与粮食。',
      effects: { supply: 15, morale: 5 }
    },

    /* ---------- 渡河专属事件 ---------- */
    {
      id: 'ferry_success',
      title: '抢渡成功',
      weight: 18,
      when: 'crossing',
      log: 'good',
      text: '红军趁夜色架起浮桥，主力迅速渡过赤水河，敌人扑了个空。',
      effects: { morale: 6 }
    },
    {
      id: 'ferry_pursued',
      title: '渡河中遭追击',
      weight: 12,
      when: 'crossing',
      log: 'bad',
      text: '渡河时追兵赶到河边，后卫部队拼死阻击，掩护主力过河，损失较大。',
      effects: { troops: -1500, morale: -4 }
    },
    {
      id: 'ferry_fog',
      title: '大雾掩护',
      weight: 10,
      when: 'crossing',
      log: 'good',
      text: '河谷浓雾弥漫，红军借雾渡河，敌军竟未察觉。',
      effects: { morale: 5, supply: 3 }
    }
  ];

})(window.Game = window.Game || {});
