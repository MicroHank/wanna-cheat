(function () {
  window.CheatGame = window.CheatGame || {};

  const CANVAS_WIDTH = 640;
  const CANVAS_HEIGHT = 840;

  // Portrait classroom layout (logical 640 x 840) — ideal for mobile & desktop
  const LAYOUT = {
    chalkboard: { x: 70, y: 12, w: 500, h: 56 },
    podium: { x: 252, y: 86, w: 136, h: 48, cx: 320, cy: 110 },
    door: { x: 600, y: 118, w: 34, h: 90, entryX: 582, entryY: 163, outX: 618, outY: 163 },
    deskCols: [152, 320, 488],
    deskRows: [265, 465, 665],
    deskW: 96,
    deskH: 56,
    studentOffsetY: 37, // seated below desk facing chalkboard
    playerCol: 1,
    playerRow: 1,
    restroomPath: [
      { x: 320, y: 502 },
      { x: 320, y: 576 },
      { x: 582, y: 576 },
      { x: 582, y: 163 },
      { x: 616, y: 163 }
    ]
    // Aisles: outer left x=56, inner left x=236, inner right x=404, outer right x=582
    // Horizontal corridors: top y=186, bottom y=782
  };

  const DIRECTIONS = {
    left: {
      key: 'left',
      label: '左邊同學',
      shortLabel: '左',
      motionLabel: '小動作',
      col: 0,
      row: 1,
      suspicionMult: 1.15,
      copyRate: 5.2,
      catchDamage: 30,
      extraConeAngle: 0.03,
      hotkey: 'A'
    },
    right: {
      key: 'right',
      label: '右邊同學',
      shortLabel: '右',
      motionLabel: '小動作',
      col: 2,
      row: 1,
      suspicionMult: 1.15,
      copyRate: 5.2,
      catchDamage: 30,
      extraConeAngle: 0.03,
      hotkey: 'D'
    },
    front: {
      key: 'front',
      label: '前面同學',
      shortLabel: '前',
      motionLabel: '大動作',
      col: 1,
      row: 0,
      suspicionMult: 1.85,
      copyRate: 6.8,
      catchDamage: 35,
      extraConeAngle: 0.18,
      hotkey: 'W'
    },
    back: {
      key: 'back',
      label: '後面同學',
      shortLabel: '後',
      motionLabel: '超大動作',
      col: 1,
      row: 2,
      suspicionMult: 2.4,
      copyRate: 8.2,
      catchDamage: 45,
      extraConeAngle: 0.26,
      hotkey: 'S'
    }
  };

  const PERSONALITIES = {
    normal: { key: 'normal', icon: '', name: '普通', guardMult: 1.0, shieldAdd: 0, tattleMult: 1.0 },
    buddy: { key: 'buddy', icon: '🤝', name: '好麻吉', guardMult: 0.35, shieldAdd: -1.5, tattleMult: 1.5 },
    snitch: { key: 'snitch', icon: '🚨', name: '風紀', guardMult: 1.6, shieldAdd: 1.5, tattleMult: 0.65 },
    clumsy: { key: 'clumsy', icon: '🤪', name: '豬隊友', guardMult: 0.8, shieldAdd: 0, tattleMult: 1.1, trapChance: 0.22 },
    sleepy: {
      key: 'sleepy',
      icon: '💤',
      name: '睡神',
      guardMult: 0.9,
      shieldAdd: 0,
      tattleMult: 1.2,
      awakeRange: [7.5, 11.5],
      sleepRange: [5.5, 7.5],
      snoreSuspicion: 14
    }
  };

  const SKILLS = {
    cheatSheet: {
      key: 'cheatSheet',
      hotkey: '1',
      icon: '📄',
      name: '拿出小抄',
      shortDesc: '怕走道老師',
      longDesc: '藏在桌緣偷抄，講台老師不易發現，但怕走道老師。',
      duration: 4.0,
      pointsPerSec: 2.3,
      maxUses: 1,
      cooldown: 12.0,
      podiumSuspMult: 0.7,
      aisleSuspMult: 2.4,
      catchDamage: 30,
      extraConeAngle: 0.08
    },
    binoculars: {
      key: 'binoculars',
      hotkey: '2',
      icon: '🔭',
      name: '望遠鏡',
      shortDesc: '偷看遠處學霸',
      longDesc: '遠距偷看前排角落學霸，加分快但超級顯眼。',
      duration: 4.0,
      pointsPerSec: 3.1,
      maxUses: 1,
      cooldown: 14.0,
      podiumSuspMult: 2.15,
      aisleSuspMult: 2.15,
      catchDamage: 40,
      extraConeAngle: 0.18
    },
    restroom: {
      key: 'restroom',
      hotkey: '3',
      icon: '🚻',
      name: '假裝上廁所',
      shortDesc: '無敵偷看課本',
      longDesc: '懷疑度低時可溜出教室背課本，期間完全無敵。',
      walkOutTime: 1.2,
      studyTime: 3.4,
      walkBackTime: 1.2,
      totalPoints: 11,
      maxUses: 1,
      cooldown: 15.0,
      maxSuspicionToStart: 30
    },
    eraser: {
      key: 'eraser',
      hotkey: '4',
      icon: '🧽',
      name: '掉橡皮擦',
      shortDesc: '撿起後要回得分',
      longDesc: '掉給同學撿起寫答案，再按一次要回來才得分。',
      maxUses: 2,
      cooldown: 15.0,
      flyDuration: 0.42,
      pickupDelay: 1.6,
      holdTimeout: 7.5,
      retrieveDuration: 1.25,
      rewardPoints: 9,
      retrieveSuspMult: 1.75,
      catchDamage: 35,
      extraConeAngle: 0.1
    },
    decoy: {
      key: 'decoy',
      hotkey: '5',
      icon: '🙋',
      name: '同學打掩護',
      shortDesc: '引開一位老師',
      longDesc: '請角落同學舉手問問題，引開一位監考老師。',
      maxUses: 1,
      cooldown: 18.0,
      aisleDistractTime: 4.2,
      podiumDistractTime: 3.0
    },
    tapSignal: {
      key: 'tapSignal',
      hotkey: '6',
      icon: '✊',
      name: '敲桌暗號',
      shortDesc: '推近考卷1.55x',
      longDesc: '解除同學遮卷並加速抄寫，但老師會聽到聲響。',
      duration: 5.0,
      copyBoostMult: 1.55,
      suspicionReduceMult: 0.85,
      noiseSuspicionAdd: 30,
      noiseRange: 420,
      maxUses: 2,
      cooldown: 16.0
    },
    candy: {
      key: 'candy',
      hotkey: '',
      icon: '🍬',
      name: '糖果賄賂',
      shortDesc: '解遮卷＋幫把風',
      longDesc: '丟給鄰座解除遮卷，8.5秒內不遮並幫你把風降懷疑！',
      maxUses: 2,
      cooldown: 14.0,
      lookoutDuration: 8.5,
      suspicionReduce: 0.7,
      flyDuration: 0.38
    },
    paperBall: {
      key: 'paperBall',
      hotkey: '',
      icon: '✈️',
      name: '丟紙團',
      shortDesc: '高分但會攔截',
      longDesc: '傳紙條給遠處學霸換 +16 分，經過老師會被空中沒收！',
      maxUses: 2,
      cooldown: 15.0,
      flyOutTime: 1.25,
      writeTime: 1.5,
      flyBackTime: 1.25,
      rewardPoints: 16,
      interceptDamage: 35,
      interceptRadius: 50
    },
    phoneSnap: {
      key: 'phoneSnap',
      hotkey: '',
      icon: '📱',
      name: '手機偷拍',
      shortDesc: '瞬+16怕快門聲',
      longDesc: '一鍵瞬拿 +16 分，但 25% 機率忘關快門聲驚動全場！',
      maxUses: 1,
      cooldown: 18.0,
      rewardPoints: 16,
      shutterFailChance: 0.25,
      shutterSuspicion: 45
    },
    corrTape: {
      key: 'corrTape',
      hotkey: '',
      icon: '🖊️',
      name: '借立可帶',
      shortDesc: '首用合法偷瞄',
      longDesc: '第1次合法借立可帶順便偷抄零懷疑，第2次會被起疑！',
      maxUses: 2,
      cooldown: 15.0,
      duration: 4.0,
      pointsPerSec: 3.6,
      firstSuspMult: 0.0,
      secondSuspMult: 1.25,
      secondInstantSusp: 20,
      catchDamage: 30
    }
  };

  const DEFAULT_LOADOUT = ['cheatSheet', 'eraser', 'decoy', 'tapSignal', 'candy', 'phoneSnap'];

  const LOADOUT_PRESETS = {
    balanced: { label: '⚖️ 均衡推薦', skills: ['cheatSheet', 'restroom', 'eraser', 'decoy', 'tapSignal', 'candy'] },
    social: { label: '🤝 社交賄賂流', skills: ['eraser', 'decoy', 'tapSignal', 'candy', 'corrTape', 'paperBall'] },
    gambler: { label: '🎰 高風險賭徒流', skills: ['binoculars', 'restroom', 'paperBall', 'phoneSnap', 'corrTape', 'decoy'] }
  };

  // Pre-built clean aisle patrol paths for portrait 640x840 classroom
  const PATROL_PATHS = {
    outerLoop: [
      { x: 56, y: 186 },
      { x: 582, y: 186 },
      { x: 582, y: 782 },
      { x: 56, y: 782 }
    ],
    innerRightLoop: [
      { x: 404, y: 186 },
      { x: 582, y: 186 },
      { x: 582, y: 782 },
      { x: 404, y: 782 }
    ],
    innerLeftLoop: [
      { x: 236, y: 782 },
      { x: 56, y: 782 },
      { x: 56, y: 186 },
      { x: 236, y: 186 }
    ],
    centerFigureLeft: [
      { x: 236, y: 186 },
      { x: 236, y: 782 },
      { x: 56, y: 782 },
      { x: 56, y: 186 }
    ],
    centerFigureRight: [
      { x: 404, y: 782 },
      { x: 404, y: 186 },
      { x: 582, y: 186 },
      { x: 582, y: 782 }
    ],
    innerCenterLoop: [
      { x: 236, y: 186 },
      { x: 404, y: 186 },
      { x: 404, y: 782 },
      { x: 236, y: 782 }
    ]
  };

  const LEVELS = [
    {
      id: 1,
      name: '隨堂小考',
      stars: 1,
      hint: '抄左右就夠過關',
      timeLimit: 150,
      neighbors: { left: 55, right: 55, front: 30, back: 30 },
      geniusDir: null,
      personalities: { left: 'buddy', right: 'normal', front: 'sleepy', back: 'normal' },
      classmateGuard: {
        rate: 32,
        geniusRate: 40,
        decay: 4.5,
        shieldDuration: 5.0,
        tattleDelay: 1.1,
        tattleSuspicion: 26,
        proactiveFirstDelay: 4.5,
        proactiveInterval: [9.0, 13.0]
      },
      podium: {
        baseDetectRate: 68,
        coneRange: 445,
        coneHalfAngle: 0.4,
        distractedRange: [2.4, 3.6],
        warningTime: 0.72,
        scanDuration: [3.2, 4.2],
        scanSpeed: 0.82,
        stareChance: 0.15
      },
      aisleTeachers: [
        {
          pathKey: 'innerRightLoop',
          startIndex: 0,
          speed: 88,
          coneRange: 255,
          coneHalfAngle: 0.4,
          baseDetectRate: 72,
          pauseChance: 0.6,
          pauseDuration: [1.3, 2.0],
          reverseChance: 0.08
        }
      ]
    },
    {
      id: 2,
      name: '週考數學',
      stars: 2,
      hint: '必須偷看前面學霸',
      timeLimit: 145,
      neighbors: { left: 32, right: 32, front: 48, back: 28 },
      geniusDir: 'front',
      personalities: { left: 'buddy', right: 'clumsy', front: 'snitch', back: 'sleepy' },
      classmateGuard: {
        rate: 38,
        geniusRate: 48,
        decay: 4.0,
        shieldDuration: 5.5,
        tattleDelay: 1.05,
        tattleSuspicion: 28,
        proactiveFirstDelay: 3.5,
        proactiveInterval: [7.5, 11.0]
      },
      podium: {
        baseDetectRate: 82,
        coneRange: 465,
        coneHalfAngle: 0.42,
        distractedRange: [1.9, 3.0],
        warningTime: 0.62,
        scanDuration: [3.6, 4.8],
        scanSpeed: 0.98,
        stareChance: 0.25
      },
      aisleTeachers: [
        {
          pathKey: 'innerCenterLoop',
          startIndex: 0,
          speed: 104,
          coneRange: 270,
          coneHalfAngle: 0.42,
          baseDetectRate: 85,
          pauseChance: 0.78,
          pauseDuration: [1.2, 1.9],
          reverseChance: 0.22
        }
      ]
    },
    {
      id: 3,
      name: '期中考試',
      stars: 3,
      hint: '後面藏著真學霸',
      timeLimit: 140,
      neighbors: { left: 24, right: 24, front: 28, back: 52 },
      geniusDir: 'back',
      personalities: { left: 'clumsy', right: 'sleepy', front: 'snitch', back: 'buddy' },
      classmateGuard: {
        rate: 44,
        geniusRate: 54,
        decay: 3.5,
        shieldDuration: 6.0,
        tattleDelay: 1.0,
        tattleSuspicion: 30,
        proactiveFirstDelay: 3.0,
        proactiveInterval: [6.5, 9.5]
      },
      podium: {
        baseDetectRate: 95,
        coneRange: 480,
        coneHalfAngle: 0.44,
        distractedRange: [1.5, 2.5],
        warningTime: 0.55,
        scanDuration: [4.0, 5.2],
        scanSpeed: 1.15,
        stareChance: 0.35
      },
      aisleTeachers: [
        {
          pathKey: 'innerCenterLoop',
          startIndex: 2,
          speed: 118,
          coneRange: 285,
          coneHalfAngle: 0.44,
          baseDetectRate: 98,
          pauseChance: 0.85,
          pauseDuration: [1.1, 1.8],
          reverseChance: 0.35
        }
      ]
    },
    {
      id: 4,
      name: '期末大考',
      stars: 4,
      hint: '雙老師＋四面都得抄',
      timeLimit: 135,
      neighbors: { left: 20, right: 20, front: 28, back: 32 },
      geniusDir: null,
      personalities: { left: 'snitch', right: 'clumsy', front: 'sleepy', back: 'snitch' },
      classmateGuard: {
        rate: 48,
        geniusRate: 58,
        decay: 3.0,
        shieldDuration: 6.5,
        tattleDelay: 0.95,
        tattleSuspicion: 32,
        proactiveFirstDelay: 2.5,
        proactiveInterval: [5.5, 8.5]
      },
      podium: {
        baseDetectRate: 108,
        coneRange: 495,
        coneHalfAngle: 0.46,
        distractedRange: [1.2, 2.1],
        warningTime: 0.48,
        scanDuration: [4.4, 5.6],
        scanSpeed: 1.28,
        stareChance: 0.42
      },
      aisleTeachers: [
        {
          pathKey: 'centerFigureLeft',
          startIndex: 0,
          speed: 106,
          coneRange: 280,
          coneHalfAngle: 0.44,
          baseDetectRate: 95,
          pauseChance: 0.75,
          pauseDuration: [1.1, 1.7],
          reverseChance: 0.3
        },
        {
          pathKey: 'centerFigureRight',
          startIndex: 2,
          speed: 106,
          coneRange: 280,
          coneHalfAngle: 0.44,
          baseDetectRate: 95,
          pauseChance: 0.75,
          pauseDuration: [1.1, 1.7],
          reverseChance: 0.3
        }
      ]
    },
    {
      id: 5,
      name: '聯考魔鬼考場',
      stars: 5,
      hint: '雙快巡＋必配技能破百！',
      timeLimit: 140,
      neighbors: { left: 18, right: 18, front: 28, back: 28 },
      geniusDir: null,
      personalities: { left: 'snitch', right: 'clumsy', front: 'snitch', back: 'sleepy' },
      classmateGuard: {
        rate: 52,
        geniusRate: 62,
        decay: 2.5,
        shieldDuration: 7.0,
        tattleDelay: 0.9,
        tattleSuspicion: 35,
        proactiveFirstDelay: 2.0,
        proactiveInterval: [5.0, 7.5]
      },
      podium: {
        baseDetectRate: 118,
        coneRange: 510,
        coneHalfAngle: 0.48,
        distractedRange: [1.0, 1.8],
        warningTime: 0.44,
        scanDuration: [4.6, 6.0],
        scanSpeed: 1.38,
        stareChance: 0.48
      },
      aisleTeachers: [
        {
          pathKey: 'innerCenterLoop',
          startIndex: 0,
          speed: 120,
          coneRange: 300,
          coneHalfAngle: 0.46,
          baseDetectRate: 112,
          pauseChance: 0.85,
          pauseDuration: [1.0, 1.6],
          reverseChance: 0.4
        },
        {
          pathKey: 'centerFigureRight',
          startIndex: 2,
          speed: 120,
          coneRange: 300,
          coneHalfAngle: 0.46,
          baseDetectRate: 112,
          pauseChance: 0.85,
          pauseDuration: [1.0, 1.6],
          reverseChance: 0.4
        }
      ]
    }
  ];

  const CAUGHT_QUOTES = [
    '「你在看哪裡？！考卷長在別人桌上嗎？」',
    '「脖子扭到了是不是？轉回來寫考卷！」',
    '「同學，眼睛再飄我就直接請你去教官室！」',
    '「這隻手是在拿筆還是拿小抄啊？」',
    '「監視器都沒你轉得這麼勤快！」',
    '「再被我抓到一次，這科準備重修！」'
  ];

  const TIMEOUT_QUOTES = [
    '「鐘聲響了，停筆！沒寫完算你倒楣！」',
    '「時間到！交卷交卷，不要再偷瞄了！」'
  ];

  const REFUSE_QUOTES = [
    '「喂！不要抄我的！」',
    '「自己寫啦！（遮住）」',
    '「別偷看！不給抄！」',
    '「再看我要跟老師說喔！」'
  ];

  const TATTLE_QUOTES = [
    '「老師！他一直偷看我！」',
    '「老師！旁邊有人作弊！」'
  ];

  const VICTORY_QUOTES = {
    S: '「神不知鬼不覺，零失誤滿分！根本是考場忍者！」',
    A: '「雖然被懷疑了幾次，但成功拿到 100 分，好險！」',
    B: '「渾身是汗、驚險過關！下次動作記得小一點！」'
  };

  window.CheatGame.CONFIG = {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    LAYOUT,
    DIRECTIONS,
    PERSONALITIES,
    SKILLS,
    DEFAULT_LOADOUT,
    LOADOUT_PRESETS,
    PATROL_PATHS,
    LEVELS,
    CAUGHT_QUOTES,
    TIMEOUT_QUOTES,
    REFUSE_QUOTES,
    TATTLE_QUOTES,
    VICTORY_QUOTES
  };
})();
