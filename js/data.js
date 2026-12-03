(function () {
  'use strict';

  const C = {
    WIDTH: 600,
    HEIGHT: 960,
    START_GOLD: 10,
    DRAW_COST: 8,
    RECRUIT_STEP: 2,
    RECRUIT_STEP_WAVES: 5,
    HAND_SIZE: 5,
    RECRUIT_SIZE: 5,
    MAX_TIER: 5,
    START_LIFE: 20,
    MAX_WAVES: 10,
    FIRST_PREP: 20,
    PREP_TIME: 12,
    NEXT_WAVE_DELAY: 6,
    ULTIMATE_MAX: 100,
    ULTIMATE_NORMAL_CHARGE: 8,
    ULTIMATE_BOSS_CHARGE: 22,
    ULTIMATE_STUN: 2.4,
    GRID_COLS: 8,
    GRID_ROWS: 5,
    CELL: 64,
    GRID_X: 44,
    FOE_GRID_Y: 160,
    GRID_GAP: 48,
    PLAYER_GRID_Y: 528,
    SHOVEL_DROP_CHANCE: 0.4,
    SOLO_GLYPH_WEIGHT: 8,
    PAIR_GLYPH_WEIGHT: 1,
    NEAR_READY_LUCK: 0.3,
    AI_SHOVEL_EVERY: 7.5,
    AI_START_GOLD: 10,
    AI_DRAW_COST: 6,
    AI_DRAW_EVERY: 3.5,
    AI_PAIR_LUCK: 0.52,
    AI_MAX_CARDS: 7,
    AI_KILL_SHARE: 1,
    AI_POWER: 0.82,
    BOSS_FIRST_GOLD: 3,
    BOSS_GOLD_STEP: 2,
    BOSS_GOLD_MAX: 20,
    BOSS_EVERY_WAVES: 5,
    FEAR_RADIUS: 104,
    FEAR_TIME: 2.4,
    FEAR_INTERVAL: 4.2,
    FEAR_WARN: 0.6
  };

  // 每方 5 行 x 8 列：第 0 行贴中线，第 4 行在最外侧。
  // B = 已开辟可布阵，P = 未开辟（需铲子），R = 行进路线，G = 妖怪入口，T = 唐僧。
  // 参考图：红道自入口沿外圈蛇形绕行，中央 2x3 蓝格布阵，其余紫格待开辟。
  const SIDE_MAP = [
    'GPRRRRPT',
    'RPRBBRPR',
    'RPRBBRPR',
    'RRRBBRRR',
    'PPPPPPPP'
  ];
  C.SIDE_MAP = SIDE_MAP;

  function sideCellCenter(gridY, row, col) {
    return {
      x: C.GRID_X + col * C.CELL + C.CELL / 2,
      y: gridY + row * C.CELL + C.CELL / 2
    };
  }

  const TANG_CELL = { row: 0, col: SIDE_MAP[0].indexOf('T') };
  const GATE_CELL = { row: 0, col: SIDE_MAP[0].indexOf('G') };
  C.TANG = sideCellCenter(C.PLAYER_GRID_Y, TANG_CELL.row, TANG_CELL.col);
  C.GATE = sideCellCenter(C.PLAYER_GRID_Y, GATE_CELL.row, GATE_CELL.col);
  C.FOE = sideCellCenter(
    C.FOE_GRID_Y,
    C.GRID_ROWS - 1 - TANG_CELL.row,
    C.GRID_COLS - 1 - TANG_CELL.col
  );
  C.FOE_GATE = sideCellCenter(
    C.FOE_GRID_Y,
    C.GRID_ROWS - 1 - GATE_CELL.row,
    C.GRID_COLS - 1 - GATE_CELL.col
  );
  Object.freeze(C);

  const CLASSES = {
    archer: {
      id: 'archer',
      name: '射手',
      icon: '弓',
      color: '#5f7682',
      tag: '远程狙击',
      passive: '百步穿杨',
      desc: '射程最远，凝神狙击推进最深的妖怪，攻速与伤害均衡。'
    },
    staff: {
      id: 'staff',
      name: '棍棒',
      icon: '棍',
      color: '#8a6a3f',
      tag: '横扫群伤',
      passive: '横扫千军',
      desc: '近身横扫，普攻可同时扫中主目标周围的妖怪。'
    },
    spear: {
      id: 'spear',
      name: '长枪',
      icon: '枪',
      color: '#6d5a7e',
      tag: '直线贯穿',
      passive: '一枪贯日',
      desc: '枪势成线，普攻贯穿射程内一条直线上的所有妖怪。'
    },
    blade: {
      id: 'blade',
      name: '大刀',
      icon: '刀',
      color: '#8c4132',
      tag: '重劈群伤',
      passive: '裂地重劈',
      desc: '势大力沉，攻速最慢、单次伤害最高，劈中主目标时震伤周围敌人。'
    }
  };

  const HEROES = {
    wukong: {
      id: 'wukong',
      name: '孙悟空',
      short: '悟空',
      seal: '悟',
      glyphs: ['悟', '空'],
      color: '#a97f3f',
      light: '#eee1c4',
      dark: '#4a3418',
      title: '齐天护法',
      desc: '金箍棒横扫群妖，单体重击，越阶后棒风更疾。',
      ability: '当头一棒',
      cls: 'staff',
      skill: {
        name: '定海神针',
        desc: '金箍棒化作擎天巨柱砸下，重创主目标并震晕 0.9 秒，余波波及四周。',
        type: 'smash',
        cd: 7,
        power: 2.3,
        radius: 58,
        splashPower: 0.65,
        stun: 0.9
      },
      base: { damage: 26, interval: 1, range: 155, targets: 1, splash: 0, sweep: 44, slow: 0, slowTime: 0, heal: 0 }
    },
    bajie: {
      id: 'bajie',
      name: '猪八戒',
      short: '八戒',
      seal: '戒',
      glyphs: ['八', '戒'],
      color: '#8a6242',
      light: '#e8dac4',
      dark: '#3f2a18',
      title: '天蓬护法',
      desc: '九齿钉耙势大力沉，一击震伤落点周围的妖怪。',
      ability: '钉耙震地',
      cls: 'blade',
      skill: {
        name: '钉耙震地',
        desc: '九齿钉耙砸裂地面，震伤周围妖怪，并将其击退、迟滞 2 秒。',
        type: 'quake',
        cd: 9,
        power: 1.35,
        radius: 92,
        slow: 0.6,
        slowTime: 2,
        knockback: 16
      },
      base: { damage: 40, interval: 1.75, range: 138, targets: 1, splash: 66, sweep: 0, slow: 0, slowTime: 0, heal: 0 }
    },
    shaseng: {
      id: 'shaseng',
      name: '沙悟净',
      short: '悟净',
      seal: '净',
      glyphs: ['沙', '僧'],
      color: '#4f6b64',
      light: '#dde6df',
      dark: '#22332e',
      title: '流沙护法',
      desc: '流沙困足，令受击妖怪步履迟缓，为众护法争取时机。',
      ability: '流沙缚足',
      cls: 'staff',
      skill: {
        name: '流沙缚足',
        desc: '卷起流沙缠住主目标周围的群妖，使其大幅减速 3 秒。',
        type: 'bind',
        cd: 8,
        power: 1.05,
        radius: 86,
        slow: 0.3,
        slowTime: 3
      },
      base: { damage: 11, interval: 0.95, range: 150, targets: 1, splash: 0, sweep: 38, slow: 0.5, slowTime: 1.8, heal: 0 }
    },
    bailong: {
      id: 'bailong',
      name: '白龙马',
      short: '白龙',
      seal: '龙',
      glyphs: ['白', '龙'],
      color: '#6b7f88',
      light: '#e4eae8',
      dark: '#2b3a40',
      title: '西海护法',
      desc: '龙息迅疾，出手极快，能远距离连番袭扰来犯之敌。',
      ability: '龙息连击',
      cls: 'archer',
      skill: {
        name: '龙腾三叠',
        desc: '化作白龙三度腾跃，连续扑击最多三个目标。',
        type: 'triple',
        cd: 7,
        power: 1.05,
        hits: 3
      },
      base: { damage: 14, interval: 0.56, range: 210, targets: 1, splash: 0, sweep: 0, slow: 0, slowTime: 0, heal: 0 }
    },
    nezha: {
      id: 'nezha',
      name: '哪吒',
      short: '哪吒',
      seal: '吒',
      glyphs: ['哪', '吒'],
      color: '#a8452f',
      light: '#ecd0bb',
      dark: '#4d1d14',
      title: '莲火护法',
      desc: '三头六臂，同时祭出数道莲火，追击不同妖怪。',
      ability: '三昧莲火',
      cls: 'spear',
      skill: {
        name: '三昧莲火',
        desc: '祭出三昧真火，灼烧最多四名妖怪，火毒持续 3 秒。',
        type: 'lotus',
        cd: 9,
        power: 1.2,
        targets: 4,
        burnPower: 0.35,
        burnTime: 3
      },
      base: { damage: 15, interval: 0.86, range: 198, targets: 1, splash: 0, sweep: 0, lineWidth: 30, slow: 0, slowTime: 0, heal: 0 }
    },
    guanyin: {
      id: 'guanyin',
      name: '观音',
      short: '观音',
      seal: '慈',
      glyphs: ['观', '音'],
      color: '#6a7c58',
      light: '#e7e9d2',
      dark: '#33402a',
      title: '南海护法',
      desc: '净瓶甘露缓慢治愈唐僧，并以杨柳枝拂退近身妖怪。',
      ability: '净瓶甘露',
      cls: 'archer',
      skill: {
        name: '净瓶甘露',
        desc: '洒下甘露治愈唐僧，并以杨柳拂过四周妖怪，令其减速 2.5 秒。',
        type: 'dew',
        cd: 11,
        healBase: 4,
        healTier: 2,
        radius: 150,
        slow: 0.5,
        slowTime: 2.5
      },
      base: { damage: 9, interval: 1.15, range: 185, targets: 1, splash: 0, sweep: 0, slow: 0.68, slowTime: 1.4, heal: 0 }
    },
    hunter: {
      id: 'hunter',
      name: '猎户',
      short: '猎户',
      seal: '人',
      glyphs: ['人'],
      solo: true,
      color: '#6a6f4a',
      light: '#e9e8d5',
      dark: '#33361f',
      title: '山野猎户',
      desc: '凡人之躯，挽弓守阵，箭无虚发。',
      ability: '百步穿杨',
      cls: 'archer',
      base: { damage: 12, interval: 0.7, range: 202, targets: 1, splash: 0, sweep: 0, slow: 0, slowTime: 0, heal: 0 }
    },
    monkey: {
      id: 'monkey',
      name: '灵猴',
      short: '灵猴',
      seal: '猴',
      glyphs: ['猴'],
      solo: true,
      color: '#9c5d2f',
      light: '#f0dfc9',
      dark: '#43230f',
      title: '花果灵猴',
      desc: '花果山小猴，抡棍护阵，灵巧难缠。',
      ability: '横扫千军',
      cls: 'staff',
      base: { damage: 18, interval: 1.08, range: 146, targets: 1, splash: 0, sweep: 40, slow: 0, slowTime: 0, heal: 0 }
    },
    boar: {
      id: 'boar',
      name: '野猪',
      short: '野猪',
      seal: '猪',
      glyphs: ['猪'],
      solo: true,
      color: '#6d5a4c',
      light: '#e8ddd3',
      dark: '#33241c',
      title: '山林野豕',
      desc: '獠牙厚重，横冲直撞，专破成群小妖。',
      ability: '獠牙溅击',
      cls: 'blade',
      base: { damage: 30, interval: 1.62, range: 132, targets: 1, splash: 56, sweep: 0, slow: 0, slowTime: 0, heal: 0 }
    },
    rider: {
      id: 'rider',
      name: '铁骑',
      short: '铁骑',
      seal: '马',
      glyphs: ['马'],
      solo: true,
      color: '#4f6478',
      light: '#dfe7ec',
      dark: '#20303a',
      title: '关外铁骑',
      desc: '长枪匹马，踏阵贯穿，一往无前。',
      ability: '一枪贯穿',
      cls: 'spear',
      base: { damage: 20, interval: 1.02, range: 176, targets: 1, splash: 0, sweep: 0, lineWidth: 26, slow: 0, slowTime: 0, heal: 0 }
    }
  };

  const RECIPES = Object.keys(HEROES).map(function (key) {
    return HEROES[key];
  });

  const GLYPHS = [];
  const GLYPH_MAP = {};
  RECIPES.forEach(function (hero) {
    hero.glyphs.forEach(function (glyph) {
      if (!GLYPH_MAP[glyph]) {
        GLYPHS.push(glyph);
        GLYPH_MAP[glyph] = hero.id;
      }
    });
  });

  const ENEMIES = {
    imp: {
      id: 'imp',
      name: '小妖',
      glyph: '妖',
      hp: 40,
      speed: 46,
      damage: 1,
      gold: 1,
      radius: 16,
      color: '#5d6b5b'
    },
    wolf: {
      id: 'wolf',
      name: '狼妖',
      glyph: '狼',
      hp: 78,
      speed: 64,
      damage: 1,
      gold: 1,
      radius: 18,
      color: '#4a555c'
    },
    bear: {
      id: 'bear',
      name: '熊妖',
      glyph: '熊',
      hp: 186,
      speed: 31,
      damage: 2,
      gold: 1,
      radius: 23,
      color: '#6b5540'
    },
    spirit: {
      id: 'spirit',
      name: '山魈',
      glyph: '魈',
      hp: 64,
      speed: 55,
      damage: 1,
      gold: 1,
      radius: 17,
      color: '#5d5064'
    },
    boss: {
      id: 'boss',
      name: '妖王',
      glyph: '王',
      hp: 330,
      speed: 28,
      damage: 4,
      gold: 10,
      radius: 31,
      color: '#8a3a2c',
      boss: true
    }
  };

  const WAVES = [
    {
      title: '山雾初起',
      kicker: '第一难',
      scale: 1,
      reward: 0,
      groups: [{ type: 'imp', count: 6, gap: 1.15, delay: 0.3 }]
    },
    {
      title: '黑风卷石',
      kicker: '第二难',
      scale: 1.08,
      reward: 0,
      groups: [
        { type: 'imp', count: 6, gap: 1.05, delay: 0.4 },
        { type: 'wolf', count: 3, gap: 1.4, delay: 5 }
      ]
    },
    {
      title: '枯骨低语',
      kicker: '第三难',
      scale: 1.2,
      reward: 0,
      groups: [
        { type: 'wolf', count: 8, gap: 1.05, delay: 0.3 },
        { type: 'spirit', count: 5, gap: 1.25, delay: 6 }
      ]
    },
    {
      title: '黄风迷眼',
      kicker: '第四难',
      scale: 1.36,
      reward: 0,
      groups: [
        { type: 'wolf', count: 8, gap: 0.95, delay: 0.3 },
        { type: 'bear', count: 3, gap: 1.7, delay: 4 }
      ]
    },
    {
      title: '流沙暗涌',
      kicker: '第五难',
      scale: 1.54,
      reward: 0,
      groups: [
        { type: 'spirit', count: 9, gap: 0.9, delay: 0.3 },
        { type: 'wolf', count: 8, gap: 1, delay: 5 },
        { type: 'bear', count: 2, gap: 2, delay: 12 },
        { type: 'boss', count: 1, gap: 1, delay: 18 }
      ]
    },
    {
      title: '火云压境',
      kicker: '第六难',
      scale: 1.76,
      reward: 0,
      groups: [
        { type: 'bear', count: 3, gap: 1.7, delay: 0.5 },
        { type: 'wolf', count: 10, gap: 0.85, delay: 4 }
      ]
    },
    {
      title: '盘丝缠月',
      kicker: '第七难',
      scale: 2,
      reward: 0,
      groups: [
        { type: 'imp', count: 10, gap: 0.72, delay: 0.3 },
        { type: 'spirit', count: 8, gap: 0.9, delay: 5 },
        { type: 'bear', count: 3, gap: 1.8, delay: 12 }
      ]
    },
    {
      title: '雷音阻路',
      kicker: '第八难',
      scale: 2.3,
      reward: 0,
      groups: [
        { type: 'wolf', count: 12, gap: 0.78, delay: 0.3 },
        { type: 'bear', count: 4, gap: 1.55, delay: 5 }
      ]
    },
    {
      title: '狮驼蔽日',
      kicker: '第九难',
      scale: 2.64,
      reward: 0,
      groups: [
        { type: 'spirit', count: 10, gap: 0.72, delay: 0.3 },
        { type: 'wolf', count: 12, gap: 0.74, delay: 4 },
        { type: 'bear', count: 5, gap: 1.35, delay: 11 }
      ]
    },
    {
      title: '灵山问心',
      kicker: '第十难',
      scale: 3.1,
      reward: 0,
      groups: [
        { type: 'imp', count: 14, gap: 0.58, delay: 0.3 },
        { type: 'wolf', count: 12, gap: 0.68, delay: 5 },
        { type: 'bear', count: 5, gap: 1.2, delay: 12 },
        { type: 'boss', count: 1, gap: 1, delay: 18 }
      ]
    }
  ];

  window.TW = {
    C: C,
    CLASSES: CLASSES,
    HEROES: HEROES,
    RECIPES: RECIPES,
    GLYPHS: GLYPHS,
    GLYPH_MAP: GLYPH_MAP,
    ENEMIES: ENEMIES,
    WAVES: WAVES,
    SIDE_MAP: SIDE_MAP
  };
})();
