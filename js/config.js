(function () {
  window.CheatGame = window.CheatGame || {};

  const CANVAS_WIDTH = 960;
  const CANVAS_HEIGHT = 640;

  // Classroom layout (logical 960 x 640)
  const LAYOUT = {
    chalkboard: { x: 180, y: 10, w: 600, h: 52 },
    podium: { x: 408, y: 76, w: 144, h: 48, cx: 480, cy: 100 },
    door: { x: 918, y: 120, w: 38, h: 86, entryX: 855, entryY: 163, outX: 936, outY: 163 },
    deskCols: [230, 480, 730],
    deskRows: [225, 375, 525],
    deskW: 116,
    deskH: 58,
    studentOffsetY: 36, // seated below desk facing chalkboard
    playerCol: 1,
    playerRow: 1,
    restroomPath: [
      { x: 480, y: 411 },
      { x: 480, y: 462 },
      { x: 855, y: 462 },
      { x: 855, y: 163 },
      { x: 934, y: 163 }
    ],
    // Aisles: outer left x=100, inner left x=355, inner right x=605, outer right x=855
    // Horizontal corridors: top y=156, bottom y=602
  };

  const DIRECTIONS = {
    left: {
      key: 'left',
      label: '左邊同學',
      shortLabel: '左',
      motionLabel: '小動作',
      col: 0,
      row: 1,
      suspicionMult: 1.0,
      copyRate: 5.5,
      catchDamage: 25,
      extraConeAngle: 0.0,
      hotkey: 'A'
    },
    right: {
      key: 'right',
      label: '右邊同學',
      shortLabel: '右',
      motionLabel: '小動作',
      col: 2,
      row: 1,
      suspicionMult: 1.0,
      copyRate: 5.5,
      catchDamage: 25,
      extraConeAngle: 0.0,
      hotkey: 'D'
    },
    front: {
      key: 'front',
      label: '前面同學',
      shortLabel: '前',
      motionLabel: '大動作',
      col: 1,
      row: 0,
      suspicionMult: 1.65,
      copyRate: 7.0,
      catchDamage: 30,
      extraConeAngle: 0.14,
      hotkey: 'W'
    },
    back: {
      key: 'back',
      label: '後面同學',
      shortLabel: '後',
      motionLabel: '超大動作',
      col: 1,
      row: 2,
      suspicionMult: 2.15,
      copyRate: 8.5,
      catchDamage: 35,
      extraConeAngle: 0.22,
      hotkey: 'S'
    }
  };

  const SKILLS = {
    cheatSheet: {
      key: 'cheatSheet',
      hotkey: '1',
      name: '拿出小抄',
      duration: 4.5,
      pointsPerSec: 2.8,
      maxUses: 2,
      cooldown: 10.0,
      podiumSuspMult: 0.45,
      aisleSuspMult: 2.1,
      catchDamage: 25,
      extraConeAngle: 0.08
    },
    binoculars: {
      key: 'binoculars',
      hotkey: '2',
      name: '望遠鏡',
      duration: 4.5,
      pointsPerSec: 3.6,
      maxUses: 2,
      cooldown: 12.0,
      podiumSuspMult: 1.85,
      aisleSuspMult: 1.85,
      catchDamage: 35,
      extraConeAngle: 0.18
    },
    restroom: {
      key: 'restroom',
      hotkey: '3',
      name: '假裝上廁所',
      walkOutTime: 1.1,
      studyTime: 3.2,
      walkBackTime: 1.1,
      totalPoints: 16,
      maxUses: 1,
      cooldown: 15.0,
      maxSuspicionToStart: 45
    },
    eraser: {
      key: 'eraser',
      hotkey: '4',
      name: '掉橡皮擦',
      maxUses: 2,
      cooldown: 14.0,
      flyDuration: 0.42,
      pickupDelay: 1.25,
      holdTimeout: 10.0,
      retrieveDuration: 1.0,
      rewardPoints: 14,
      retrieveSuspMult: 1.45,
      catchDamage: 25,
      extraConeAngle: 0.1
    },
    decoy: {
      key: 'decoy',
      hotkey: '5',
      name: '同學打掩護',
      maxUses: 2,
      cooldown: 16.0,
      aisleDistractTime: 5.0,
      podiumDistractTime: 3.5
    },
    tapSignal: {
      key: 'tapSignal',
      hotkey: '6',
      name: '敲桌暗號',
      duration: 6.0,
      copyBoostMult: 1.75,
      suspicionReduceMult: 0.7,
      noiseSuspicionAdd: 22,
      noiseRange: 360,
      maxUses: 2,
      cooldown: 15.0
    }
  };

  // Pre-built clean aisle patrol paths that never cross desks
  const PATROL_PATHS = {
    outerLoop: [
      { x: 100, y: 156 },
      { x: 855, y: 156 },
      { x: 855, y: 602 },
      { x: 100, y: 602 }
    ],
    innerRightLoop: [
      { x: 605, y: 156 },
      { x: 855, y: 156 },
      { x: 855, y: 602 },
      { x: 605, y: 602 }
    ],
    innerLeftLoop: [
      { x: 355, y: 602 },
      { x: 100, y: 602 },
      { x: 100, y: 156 },
      { x: 355, y: 156 }
    ],
    centerFigureLeft: [
      { x: 355, y: 156 },
      { x: 355, y: 602 },
      { x: 100, y: 602 },
      { x: 100, y: 156 }
    ],
    centerFigureRight: [
      { x: 605, y: 602 },
      { x: 605, y: 156 },
      { x: 855, y: 156 },
      { x: 855, y: 602 }
    ]
  };

  const LEVELS = [
    {
      id: 1,
      name: '隨堂小考',
      stars: 1,
      hint: '抄左右就夠過關',
      timeLimit: 120,
      neighbors: { left: 55, right: 55, front: 30, back: 30 },
      geniusDir: null,
      podium: {
        baseDetectRate: 52,
        coneRange: 345,
        coneHalfAngle: 0.34,
        distractedRange: [3.4, 5.0],
        warningTime: 0.9,
        scanDuration: [2.8, 3.8],
        scanSpeed: 0.72,
        stareChance: 0.08
      },
      aisleTeachers: [
        {
          pathKey: 'innerRightLoop',
          startIndex: 0,
          speed: 74,
          coneRange: 235,
          coneHalfAngle: 0.36,
          baseDetectRate: 58,
          pauseChance: 0.45,
          pauseDuration: [1.3, 2.0],
          reverseChance: 0.0
        }
      ]
    },
    {
      id: 2,
      name: '週考數學',
      stars: 2,
      hint: '必須偷看前面學霸',
      timeLimit: 115,
      neighbors: { left: 35, right: 35, front: 50, back: 30 },
      geniusDir: 'front',
      podium: {
        baseDetectRate: 62,
        coneRange: 365,
        coneHalfAngle: 0.37,
        distractedRange: [2.6, 4.0],
        warningTime: 0.8,
        scanDuration: [3.2, 4.2],
        scanSpeed: 0.9,
        stareChance: 0.18
      },
      aisleTeachers: [
        {
          pathKey: 'centerFigureLeft',
          startIndex: 0,
          speed: 90,
          coneRange: 250,
          coneHalfAngle: 0.39,
          baseDetectRate: 68,
          pauseChance: 0.65,
          pauseDuration: [1.2, 1.9],
          reverseChance: 0.12
        }
      ]
    },
    {
      id: 3,
      name: '期中考試',
      stars: 3,
      hint: '後面藏著真學霸',
      timeLimit: 110,
      neighbors: { left: 25, right: 25, front: 30, back: 55 },
      geniusDir: 'back',
      podium: {
        baseDetectRate: 70,
        coneRange: 380,
        coneHalfAngle: 0.39,
        distractedRange: [2.1, 3.3],
        warningTime: 0.72,
        scanDuration: [3.5, 4.6],
        scanSpeed: 1.05,
        stareChance: 0.28
      },
      aisleTeachers: [
        {
          pathKey: 'innerRightLoop',
          startIndex: 2,
          speed: 105,
          coneRange: 265,
          coneHalfAngle: 0.41,
          baseDetectRate: 75,
          pauseChance: 0.7,
          pauseDuration: [1.1, 1.8],
          reverseChance: 0.28
        }
      ]
    },
    {
      id: 4,
      name: '期末大考',
      stars: 4,
      hint: '四面八方都要抄',
      timeLimit: 110,
      neighbors: { left: 22, right: 22, front: 30, back: 32 },
      geniusDir: null,
      podium: {
        baseDetectRate: 78,
        coneRange: 390,
        coneHalfAngle: 0.41,
        distractedRange: [1.8, 2.9],
        warningTime: 0.65,
        scanDuration: [3.8, 5.0],
        scanSpeed: 1.18,
        stareChance: 0.34
      },
      aisleTeachers: [
        {
          pathKey: 'centerFigureLeft',
          startIndex: 1,
          speed: 118,
          coneRange: 275,
          coneHalfAngle: 0.42,
          baseDetectRate: 82,
          pauseChance: 0.8,
          pauseDuration: [1.1, 1.7],
          reverseChance: 0.35
        }
      ]
    },
    {
      id: 5,
      name: '聯考魔鬼考場',
      stars: 5,
      hint: '雙走道老師包夾！',
      timeLimit: 115,
      neighbors: { left: 20, right: 20, front: 30, back: 30 },
      geniusDir: null,
      podium: {
        baseDetectRate: 80,
        coneRange: 395,
        coneHalfAngle: 0.42,
        distractedRange: [1.7, 2.7],
        warningTime: 0.62,
        scanDuration: [3.8, 5.2],
        scanSpeed: 1.25,
        stareChance: 0.38
      },
      aisleTeachers: [
        {
          pathKey: 'centerFigureLeft',
          startIndex: 0,
          speed: 98,
          coneRange: 255,
          coneHalfAngle: 0.39,
          baseDetectRate: 72,
          pauseChance: 0.65,
          pauseDuration: [1.0, 1.6],
          reverseChance: 0.25
        },
        {
          pathKey: 'centerFigureRight',
          startIndex: 2,
          speed: 102,
          coneRange: 255,
          coneHalfAngle: 0.39,
          baseDetectRate: 72,
          pauseChance: 0.65,
          pauseDuration: [1.0, 1.6],
          reverseChance: 0.25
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
    SKILLS,
    PATROL_PATHS,
    LEVELS,
    CAUGHT_QUOTES,
    TIMEOUT_QUOTES,
    VICTORY_QUOTES
  };
})();
