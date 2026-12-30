(function () {
  window.CheatGame = window.CheatGame || {};
  const {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    LAYOUT,
    DIRECTIONS,
    SKILLS,
    LEVELS,
    CAUGHT_QUOTES,
    TIMEOUT_QUOTES,
    REFUSE_QUOTES,
    TATTLE_QUOTES,
    VICTORY_QUOTES
  } = window.CheatGame.CONFIG;
  const { SoundFX } = window.CheatGame;
  const {
    Player,
    Classmate,
    PodiumTeacher,
    AisleTeacher,
    FloatingText,
    Particle,
    EraserProp,
    SoundWave,
    normalizeAngle
  } = window.CheatGame.Entities;
  const { GameRenderer } = window.CheatGame;

  const STORAGE_KEY = 'cheat_game_progress_v1';

  const KEY_TO_DIR = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'front',
    KeyW: 'front',
    ArrowDown: 'back',
    KeyS: 'back'
  };

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  class GameController {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.renderer = new GameRenderer(this.canvas);
      this.sound = new SoundFX();

      this.mode = 'menu'; // menu | playing | paused | victory | gameover
      this.levelIndex = 0;
      this.currentLevel = LEVELS[0];
      this.progress = this._loadProgress();

      this.player = new Player();
      this.classmates = [];
      this.podiumTeacher = null;
      this.aisleTeachers = [];
      this.floatingTexts = [];
      this.particles = [];
      this.soundWaves = [];
      this.eraserProp = null;

      this.timeLeft = 150;
      this.elapsedTime = 0;
      this.proactiveShieldTimer = 4.5;
      this.lastFrameTs = 0;
      this.rafId = null;

      this.heldDirStack = [];
      this.pointerDir = null;
      this.hoverDir = null;

      this.shakeTime = 0;
      this.shakeMagnitude = 0;
      this.hitFlash = 0;
      this.copyTextAccum = 0;
      this.skillTextAccum = 0;
      this.toastTimer = 0;

      this._cacheDom();
      this._bindEvents();
      this._loadLevelState(0);
      this._renderLevelGrid();
      this._updateHud();
      this.renderer.render(this._getRenderState());

      this.lastFrameTs = performance.now();
      this.rafId = requestAnimationFrame((ts) => this._loop(ts));
    }

    _cacheDom() {
      this.dom = {
        hudLevelNum: document.getElementById('hudLevelNum'),
        hudLevelName: document.getElementById('hudLevelName'),
        hpStatBox: document.getElementById('hpStatBox'),
        hudHpText: document.getElementById('hudHpText'),
        hudHpFill: document.getElementById('hudHpFill'),
        hudScoreText: document.getElementById('hudScoreText'),
        hudScoreFill: document.getElementById('hudScoreFill'),
        hudTimerBox: document.getElementById('hudTimerBox'),
        hudTimerText: document.getElementById('hudTimerText'),
        btnMute: document.getElementById('btnMute'),
        btnPause: document.getElementById('btnPause'),
        toastBanner: document.getElementById('toastBanner'),
        levelGrid: document.getElementById('levelGrid'),
        menuModal: document.getElementById('menuModal'),
        pauseModal: document.getElementById('pauseModal'),
        victoryModal: document.getElementById('victoryModal'),
        gameOverModal: document.getElementById('gameOverModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        btnPauseMenu: document.getElementById('btnPauseMenu'),
        btnNextLevel: document.getElementById('btnNextLevel'),
        btnVicReplay: document.getElementById('btnVicReplay'),
        btnVicMenu: document.getElementById('btnVicMenu'),
        btnRetry: document.getElementById('btnRetry'),
        btnFailMenu: document.getElementById('btnFailMenu'),
        victoryStamp: document.getElementById('victoryStamp'),
        victoryTitle: document.getElementById('victoryTitle'),
        victoryQuote: document.getElementById('victoryQuote'),
        vicHp: document.getElementById('vicHp'),
        vicTime: document.getElementById('vicTime'),
        vicCaught: document.getElementById('vicCaught'),
        vicRank: document.getElementById('vicRank'),
        failReasonTag: document.getElementById('failReasonTag'),
        failTitle: document.getElementById('failTitle'),
        failQuote: document.getElementById('failQuote'),
        failScore: document.getElementById('failScore'),
        failTime: document.getElementById('failTime'),
        failCaught: document.getElementById('failCaught'),
        dirBtns: {
          left: document.getElementById('btnDirLeft'),
          right: document.getElementById('btnDirRight'),
          front: document.getElementById('btnDirFront'),
          back: document.getElementById('btnDirBack')
        },
        dirMeters: {
          left: document.getElementById('meterLeft'),
          right: document.getElementById('meterRight'),
          front: document.getElementById('meterFront'),
          back: document.getElementById('meterBack')
        },
        skillCards: {
          cheatSheet: document.getElementById('skillCheatSheet'),
          binoculars: document.getElementById('skillBinoculars'),
          restroom: document.getElementById('skillRestroom'),
          eraser: document.getElementById('skillEraser'),
          decoy: document.getElementById('skillDecoy'),
          tapSignal: document.getElementById('skillTapSignal')
        },
        skillUses: {
          cheatSheet: document.getElementById('usesCheatSheet'),
          binoculars: document.getElementById('usesBinoculars'),
          restroom: document.getElementById('usesRestroom'),
          eraser: document.getElementById('usesEraser'),
          decoy: document.getElementById('usesDecoy'),
          tapSignal: document.getElementById('usesTapSignal')
        },
        skillCd: {
          cheatSheet: document.getElementById('cdCheatSheet'),
          binoculars: document.getElementById('cdBinoculars'),
          restroom: document.getElementById('cdRestroom'),
          eraser: document.getElementById('cdEraser'),
          decoy: document.getElementById('cdDecoy'),
          tapSignal: document.getElementById('cdTapSignal')
        },
        badgeCheatSheet: document.getElementById('badgeCheatSheet'),
        badgeBinoculars: document.getElementById('badgeBinoculars'),
        badgeRestroom: document.getElementById('badgeRestroom'),
        badgeEraser: document.getElementById('badgeEraser'),
        badgeTapSignal: document.getElementById('badgeTapSignal')
      };
    }

    _loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return {};
    }

    _saveProgress(levelId, rank) {
      const order = { B: 1, A: 2, S: 3 };
      const prev = this.progress[levelId];
      if (!prev || (order[rank] || 0) > (order[prev] || 0)) {
        this.progress[levelId] = rank;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
        } catch (e) {}
      }
    }

    _renderLevelGrid() {
      this.dom.levelGrid.innerHTML = '';
      LEVELS.forEach((lvl, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'level-card';
        const rank = this.progress[lvl.id];
        const stars = '★'.repeat(lvl.stars) + '☆'.repeat(5 - lvl.stars);
        btn.innerHTML = `
          ${rank ? `<span class="lvl-rank-badge">${rank}</span>` : ''}
          <span class="lvl-num">第 ${lvl.id} 關</span>
          <span class="lvl-name">${lvl.name}</span>
          <span class="lvl-stars">${stars}</span>
          <span class="lvl-hint">${lvl.hint}</span>
          <span class="lvl-start-pill">${rank ? '再次挑戰' : '開始考試'}</span>
        `;
        btn.addEventListener('click', () => {
          this.sound.playClick();
          this.startLevel(idx);
        });
        this.dom.levelGrid.appendChild(btn);
      });
    }

    _bindEvents() {
      window.addEventListener('resize', () => this.renderer.resize());
      window.addEventListener('blur', () => {
        this.heldDirStack = [];
        this.pointerDir = null;
        this._syncPeekAction();
      });

      // Keyboard input
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.repeat) return;

        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.mode === 'playing') this.pause();
          else if (this.mode === 'paused') this.resume();
          return;
        }

        if (this.mode !== 'playing') return;

        this.sound.init();

        // Directions
        const dir = KEY_TO_DIR[e.code];
        if (dir) {
          if (!this.heldDirStack.includes(dir)) {
            this.heldDirStack.push(dir);
          }
          this._syncPeekAction();
          return;
        }

        // Skills
        if (e.code === 'Digit1' || e.code === 'Numpad1') this.triggerSkill('cheatSheet');
        else if (e.code === 'Digit2' || e.code === 'Numpad2') this.triggerSkill('binoculars');
        else if (e.code === 'Digit3' || e.code === 'Numpad3') this.triggerSkill('restroom');
        else if (e.code === 'Digit4' || e.code === 'Numpad4') this.triggerSkill('eraser');
        else if (e.code === 'Digit5' || e.code === 'Numpad5') this.triggerSkill('decoy');
        else if (e.code === 'Digit6' || e.code === 'Numpad6') this.triggerSkill('tapSignal');
        else if (e.code === 'Space') this.cancelActiveTool();
      });

      window.addEventListener('keyup', (e) => {
        const dir = KEY_TO_DIR[e.code];
        if (dir) {
          this.heldDirStack = this.heldDirStack.filter((d) => d !== dir);
          this._syncPeekAction();
        }
      });

      // Prevent mobile long-press context menu / copy popup on game controls
      const blockMenu = (e) => e.preventDefault();
      this.canvas.addEventListener('contextmenu', blockMenu);
      Object.values(this.dom.dirBtns).forEach((btn) => btn.addEventListener('contextmenu', blockMenu));
      Object.values(this.dom.skillCards).forEach((card) => card.addEventListener('contextmenu', blockMenu));

      // Direction HUD buttons (pointer hold)
      Object.entries(this.dom.dirBtns).forEach(([dirKey, btn]) => {
        const startHold = (e) => {
          e.preventDefault();
          if (this.mode !== 'playing') return;
          this.sound.init();
          this.pointerDir = dirKey;
          this._syncPeekAction();
        };
        const endHold = () => {
          if (this.pointerDir === dirKey) {
            this.pointerDir = null;
            this._syncPeekAction();
          }
        };
        btn.addEventListener('pointerdown', startHold);
        btn.addEventListener('pointerup', endHold);
        btn.addEventListener('pointerleave', endHold);
        btn.addEventListener('pointercancel', endHold);
      });

      // Canvas direct press-and-hold on adjacent classmates
      this.canvas.addEventListener('pointermove', (e) => {
        if (this.mode !== 'playing') {
          this.hoverDir = null;
          return;
        }
        const pt = this._clientToCanvas(e.clientX, e.clientY);
        this.hoverDir = this._hitTestNeighbor(pt.x, pt.y);
        this.canvas.style.cursor = this.hoverDir ? 'pointer' : 'default';
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.mode !== 'playing') return;
        this.sound.init();
        const pt = this._clientToCanvas(e.clientX, e.clientY);
        const dir = this._hitTestNeighbor(pt.x, pt.y);
        if (dir) {
          if (
            this.eraserProp &&
            this.eraserProp.state === 'heldByClassmate' &&
            this.eraserProp.targetClassmate.dirKey === dir
          ) {
            this._startEraserRetrieve();
            return;
          }
          this.pointerDir = dir;
          this._syncPeekAction();
        }
      });

      const endCanvasHold = () => {
        if (this.pointerDir) {
          this.pointerDir = null;
          this._syncPeekAction();
        }
      };
      window.addEventListener('pointerup', endCanvasHold);
      window.addEventListener('pointercancel', endCanvasHold);

      // Skill buttons
      Object.entries(this.dom.skillCards).forEach(([skillKey, card]) => {
        card.addEventListener('click', () => {
          if (this.mode !== 'playing') return;
          this.sound.init();
          this.triggerSkill(skillKey);
        });
      });

      // HUD & modal buttons
      this.dom.btnMute.addEventListener('click', () => {
        const muted = this.sound.toggleMute();
        this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
        if (!muted) this.sound.playClick();
      });
      this.dom.btnPause.addEventListener('click', () => {
        this.sound.playClick();
        if (this.mode === 'playing') this.pause();
        else if (this.mode === 'paused') this.resume();
      });
      this.dom.btnResume.addEventListener('click', () => {
        this.sound.playClick();
        this.resume();
      });
      this.dom.btnPauseRestart.addEventListener('click', () => {
        this.sound.playClick();
        this.startLevel(this.levelIndex);
      });
      this.dom.btnPauseMenu.addEventListener('click', () => {
        this.sound.playClick();
        this.showMenu();
      });
      this.dom.btnNextLevel.addEventListener('click', () => {
        this.sound.playClick();
        if (this.levelIndex + 1 < LEVELS.length) {
          this.startLevel(this.levelIndex + 1);
        } else {
          this.showMenu();
        }
      });
      this.dom.btnVicReplay.addEventListener('click', () => {
        this.sound.playClick();
        this.startLevel(this.levelIndex);
      });
      this.dom.btnVicMenu.addEventListener('click', () => {
        this.sound.playClick();
        this.showMenu();
      });
      this.dom.btnRetry.addEventListener('click', () => {
        this.sound.playClick();
        this.startLevel(this.levelIndex);
      });
      this.dom.btnFailMenu.addEventListener('click', () => {
        this.sound.playClick();
        this.showMenu();
      });
    }

    _clientToCanvas(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * CANVAS_WIDTH,
        y: ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT
      };
    }

    _hitTestNeighbor(x, y) {
      for (const cm of this.classmates) {
        if (!cm.isAdjacent()) continue;
        if (Math.abs(x - cm.deskX) <= 58 && Math.abs(y - (cm.deskY + 14)) <= 76) {
          return cm.dirKey;
        }
      }
      return null;
    }

    _loadLevelState(index) {
      this.levelIndex = index;
      this.currentLevel = LEVELS[index];
      const lvl = this.currentLevel;

      this.player.reset();
      this.timeLeft = lvl.timeLimit;
      this.proactiveShieldTimer = lvl.classmateGuard.proactiveFirstDelay;
      this.floatingTexts = [];
      this.particles = [];
      this.soundWaves = [];
      this.eraserProp = null;
      this.heldDirStack = [];
      this.pointerDir = null;
      this.hoverDir = null;
      this.shakeTime = 0;
      this.hitFlash = 0;

      // Build 8 classmates around the player (center col=1, row=1 is player)
      const hairPalette = ['#2f241f', '#4a3525', '#1d1b1b', '#5c3c24', '#3d2c2e'];
      const shirtPalette = ['#5e81ac', '#689f77', '#8b72a8', '#528c99', '#9c835e', '#758fa6'];
      this.classmates = [];
      let colorIdx = 0;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          if (col === LAYOUT.playerCol && row === LAYOUT.playerRow) continue;
          let dirKey = null;
          if (col === 0 && row === 1) dirKey = 'left';
          else if (col === 2 && row === 1) dirKey = 'right';
          else if (col === 1 && row === 0) dirKey = 'front';
          else if (col === 1 && row === 2) dirKey = 'back';

          const points = dirKey ? lvl.neighbors[dirKey] : 0;
          const isGenius = dirKey && lvl.geniusDir === dirKey;
          this.classmates.push(
            new Classmate(col, row, {
              dirKey,
              points,
              isGenius,
              hairColor: hairPalette[colorIdx % hairPalette.length],
              shirtColor: isGenius ? '#b83227' : shirtPalette[colorIdx % shirtPalette.length]
            })
          );
          colorIdx++;
        }
      }

      // Teachers
      this.podiumTeacher = new PodiumTeacher(lvl.podium);
      this.aisleTeachers = lvl.aisleTeachers.map((cfg, i) => new AisleTeacher(cfg, i));
    }

    startLevel(index) {
      this._loadLevelState(index);
      this.mode = 'playing';
      this._setModalVisibility();
      this._updateHud();
      this.showToast(`第 ${this.currentLevel.id} 關「${this.currentLevel.name}」開始！${this.currentLevel.hint}`);
    }

    showMenu() {
      this.mode = 'menu';
      this._renderLevelGrid();
      this._setModalVisibility();
    }

    pause() {
      if (this.mode !== 'playing') return;
      this.mode = 'paused';
      this.heldDirStack = [];
      this.pointerDir = null;
      this._syncPeekAction();
      this._setModalVisibility();
    }

    resume() {
      if (this.mode !== 'paused') return;
      this.mode = 'playing';
      this.lastFrameTs = performance.now();
      this._setModalVisibility();
    }

    _setModalVisibility() {
      this.dom.menuModal.classList.toggle('hidden', this.mode !== 'menu');
      this.dom.pauseModal.classList.toggle('hidden', this.mode !== 'paused');
      this.dom.victoryModal.classList.toggle('hidden', this.mode !== 'victory');
      this.dom.gameOverModal.classList.toggle('hidden', this.mode !== 'gameover');
    }

    showToast(msg, isDanger = false, duration = 2.2) {
      this.dom.toastBanner.textContent = msg;
      this.dom.toastBanner.classList.toggle('danger', isDanger);
      this.dom.toastBanner.classList.add('visible');
      this.toastTimer = duration;
    }

    _syncPeekAction() {
      if (this.player.action === 'skill_restroom' || this.player.action === 'skill_eraserRetrieve') return;

      const wantedDir = this.pointerDir || (this.heldDirStack.length > 0 ? this.heldDirStack[this.heldDirStack.length - 1] : null);
      if (wantedDir) {
        // Holding a peek direction overrides active cheatSheet/binoculars
        if (this.player.action === 'skill_cheatSheet' || this.player.action === 'skill_binoculars') {
          this.player.skillStates.cheatSheet.activeTimer = 0;
          this.player.skillStates.binoculars.activeTimer = 0;
        }
        this.player.action = `peek_${wantedDir}`;
      } else if (this.player.action.startsWith('peek_')) {
        this.player.action = 'idle';
      }
    }

    cancelActiveTool() {
      if (this.player.action === 'skill_cheatSheet' || this.player.action === 'skill_binoculars') {
        this.player.skillStates.cheatSheet.activeTimer = 0;
        this.player.skillStates.binoculars.activeTimer = 0;
        this.player.action = 'idle';
        this.sound.playClick();
        this.showToast('已收起道具，裝作認真寫考卷中！', false, 1.3);
      }
    }

    triggerSkill(skillKey) {
      const p = this.player;
      const st = p.skillStates[skillKey];
      const cfg = SKILLS[skillKey];
      if (!st || !cfg) return;

      // Toggle off if already using cheatSheet / binoculars
      if (
        (skillKey === 'cheatSheet' && p.action === 'skill_cheatSheet') ||
        (skillKey === 'binoculars' && p.action === 'skill_binoculars')
      ) {
        this.cancelActiveTool();
        return;
      }

      if (p.action === 'skill_restroom') {
        this.showToast('正在上廁所偷看課本，等回到座位再說！', false, 1.3);
        return;
      }

      if (skillKey === 'eraser') {
        if (this.eraserProp) {
          if (this.eraserProp.state === 'heldByClassmate') {
            this._startEraserRetrieve();
            return;
          }
          if (this.eraserProp.state === 'flying' || this.eraserProp.state === 'onGround') {
            this.showToast('等同學把橡皮擦撿起來再要回來！', false, 1.5);
            return;
          }
          if (this.eraserProp.state === 'retrieving') {
            return;
          }
        }
        if (st.usesLeft <= 0) {
          this.showToast(`${cfg.name} 次數已用完！`, true, 1.3);
          return;
        }
        if (st.cooldown > 0) {
          this.showToast(`${cfg.name} 冷卻中（${Math.ceil(st.cooldown)} 秒）`, false, 1.2);
          return;
        }
        const adj = this.classmates.filter((c) => c.isAdjacent());
        const withPts = adj.filter((c) => c.remainingPoints > 0);
        const targetCm = pickRandom(withPts.length > 0 ? withPts : adj);
        if (!targetCm) return;

        st.usesLeft--;
        // Cooldown starts after retrieval/expiry/caught so player can immediately press [4] once picked up
        this.eraserProp = new EraserProp(p.seatX, p.seatY - 12, targetCm, cfg);
        this.sound.playSkill('eraser');
        this.showToast(`橡皮擦掉到${DIRECTIONS[targetCm.dirKey].label}旁邊了！等他撿起來…`, false, 2.2);
        this._spawnFloatingText(targetCm.deskX, targetCm.deskY - 18, '掉過去了！', '#e05b7b', 18, 1.2);
        return;
      }

      if (p.action === 'skill_eraserRetrieve') {
        this.showToast('正在要回橡皮擦中，別分心！', false, 1.2);
        return;
      }

      if (st.usesLeft <= 0) {
        this.showToast(`${cfg.name} 次數已用完！`, true, 1.3);
        return;
      }
      if (st.cooldown > 0) {
        this.showToast(`${cfg.name} 冷卻中（${Math.ceil(st.cooldown)} 秒）`, false, 1.2);
        return;
      }

      // Skill-specific rules
      if (skillKey === 'restroom') {
        const maxSusp = this._getMaxSuspicion();
        if (maxSusp >= cfg.maxSuspicionToStart) {
          this.showToast('老師正在盯著你！先低頭等懷疑度下降再去廁所！', true, 1.9);
          return;
        }
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        p.action = 'skill_restroom';
        p.restroomTimer = 0;
        p.restroomPhase = 'toDoor';
        p.restroomAwarded = 0;
        this.heldDirStack = [];
        this.pointerDir = null;
        this.sound.playSkill('restroom');
        this.podiumTeacher.say('「快去快回！」', 1.8);
        this.showToast('假裝上廁所成功！期間完全無敵並偷看課本', false, 2.2);
        return;
      }

      if (skillKey === 'cheatSheet') {
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        st.activeTimer = cfg.duration;
        p.skillStates.binoculars.activeTimer = 0;
        p.action = 'skill_cheatSheet';
        this.sound.playSkill('cheatSheet');
        this.showToast('拿出小抄！講台老師不易察覺，但小心走道老師！（空白鍵收起）', false, 2.4);
        return;
      }

      if (skillKey === 'binoculars') {
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        st.activeTimer = cfg.duration;
        p.skillStates.cheatSheet.activeTimer = 0;
        // Aim binoculars at top-left or top-right corner classmate
        const pickLeft = Math.random() < 0.5;
        p.binoTargetX = LAYOUT.deskCols[pickLeft ? 0 : 2];
        p.binoTargetY = LAYOUT.deskRows[0];
        p.action = 'skill_binoculars';
        this.sound.playSkill('binoculars');
        this.showToast('舉起望遠鏡偷看遠處學霸！超顯眼請小心！（空白鍵收起）', false, 2.4);
        return;
      }

      if (skillKey === 'decoy') {
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        // Distract ONLY ONE teacher: nearest active AisleTeacher within 380px, else PodiumTeacher
        const corners = this.classmates.filter((c) => !c.isAdjacent());
        let chosenTeacher = null;
        let bestDist = Infinity;
        this.aisleTeachers.forEach((t) => {
          if (t.state === 'walkToDecoy' || t.state === 'eraserDistracted') return;
          const d = Math.hypot(t.x - p.seatX, t.y - p.seatY);
          if (d < bestDist) {
            bestDist = d;
            chosenTeacher = t;
          }
        });
        const distractAisle = Boolean(chosenTeacher && bestDist <= 380);

        let targetCorner = pickRandom(corners);
        if (distractAisle && corners.length > 0) {
          targetCorner = corners.reduce((best, c) =>
            Math.hypot(c.deskX - chosenTeacher.x, c.deskY - chosenTeacher.y) <
            Math.hypot(best.deskX - chosenTeacher.x, best.deskY - chosenTeacher.y)
              ? c
              : best
          );
        }

        targetCorner.decoyTimer = (distractAisle ? cfg.aisleDistractTime : cfg.podiumDistractTime) + 1.1;
        targetCorner.decoyText = '🙋 老師！這題看不懂！';
        this.sound.playSkill('decoy');

        if (distractAisle) {
          const standX = targetCorner.col === 0 ? 56 : 582;
          const standY = targetCorner.deskY;
          chosenTeacher.distractWithDecoy(standX, standY, targetCorner.deskX, targetCorner.deskY, cfg.aisleDistractTime);
          this.showToast('角落同學引開了走道老師！但小心講台老師！', false, 2.5);
        } else {
          this.podiumTeacher.distractWithDecoy(targetCorner.deskX, targetCorner.deskY, cfg.podiumDistractTime);
          this.showToast('角落同學引開了講台老師！快趁機抄！', false, 2.5);
        }
        return;
      }

      if (skillKey === 'tapSignal') {
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        p.signalBuffTimer = cfg.duration;
        this.sound.playSkill('tapSignal');
        this.soundWaves.push(new SoundWave(p.seatX, p.seatY - 12, 220, 0.72));
        this.soundWaves.push(new SoundWave(p.seatX, p.seatY - 12, 340, 1.05));
        this._spawnFloatingText(p.seatX, p.seatY - 28, '叩！叩！(暗號)', '#d98212', 20, 1.2);

        const replies = ['👌 推近了！', '✌️ 快抄這題', '👍 幫你傾斜！', '😉 趁現在！'];
        this.classmates.forEach((cm) => {
          if (cm.isAdjacent() && cm.remainingPoints > 0) {
            const brokeShield = cm.isShielded();
            cm.clearShield();
            cm.paperTiltTimer = cfg.duration;
            cm.signalTextTimer = 2.1;
            cm.signalText = brokeShield ? '好啦好啦借你看！' : pickRandom(replies);
          }
        });

        // Nearby teachers hear the knock
        const allTeachers = [this.podiumTeacher, ...this.aisleTeachers];
        let heardCount = 0;
        allTeachers.forEach((t) => {
          if (!t || t.state === 'eraserDistracted' || t.state === 'walkToDecoy') return;
          const dist = Math.hypot(t.x - p.seatX, t.y - p.seatY);
          if (dist <= cfg.noiseRange && t.isVisionActive()) {
            t.suspicion = Math.min(88, t.suspicion + cfg.noiseSuspicionAdd);
            t.say('「誰在敲桌子？」', 1.7);
            heardCount++;
            if (t instanceof AisleTeacher && t.state === 'patrol') {
              t.state = 'pauseLook';
              t.stateTimer = 0.85;
              t.targetAngle = Math.atan2(p.seatY - t.y, p.seatX - t.x);
            }
          }
        });

        this.showToast(
          heardCount > 0
            ? '暗號發出！鄰座把考卷推近 (1.55x 速)，但老師好像聽到了！'
            : '暗號成功！鄰座把考卷推近，5 秒內抄寫 1.55 倍速！',
          heardCount > 0,
          2.6
        );
      }
    }

    _startEraserRetrieve() {
      const p = this.player;
      if (!this.eraserProp || this.eraserProp.state !== 'heldByClassmate') return;
      if (p.action === 'skill_restroom') return;
      this.eraserProp.startRetrieve();
      p.skillStates.cheatSheet.activeTimer = 0;
      p.skillStates.binoculars.activeTimer = 0;
      p.action = 'skill_eraserRetrieve';
      p.retrieveDir = this.eraserProp.targetClassmate.dirKey;
      this.heldDirStack = [];
      this.pointerDir = null;
      this.sound.playClick();
      this.showToast('伸手要回橡皮擦中…別被老師看到！', false, 1.8);
    }

    _getMaxSuspicion() {
      let m = this.podiumTeacher ? this.podiumTeacher.suspicion : 0;
      this.aisleTeachers.forEach((t) => {
        if (t.suspicion > m) m = t.suspicion;
      });
      return m;
    }

    _getCurrentExtraAngle() {
      const p = this.player;
      if (p.action.startsWith('peek_')) {
        return DIRECTIONS[p.action.slice(5)].extraConeAngle || 0;
      }
      if (p.action === 'skill_cheatSheet') return SKILLS.cheatSheet.extraConeAngle;
      if (p.action === 'skill_binoculars') return SKILLS.binoculars.extraConeAngle;
      if (p.action === 'skill_eraserRetrieve') return SKILLS.eraser.extraConeAngle;
      return 0;
    }

    _loop(ts) {
      const rawDt = (ts - this.lastFrameTs) / 1000;
      this.lastFrameTs = ts;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.elapsedTime += dt;

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) {
          this.dom.toastBanner.classList.remove('visible');
        }
      }

      if (this.mode === 'playing') {
        this._updatePlaying(dt);
        this._updateHud();
      } else {
        // Gentle idle animation on menu/paused background
        if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.5);
      }

      this.renderer.render(this._getRenderState());
      this.rafId = requestAnimationFrame((nextTs) => this._loop(nextTs));
    }

    _updatePlaying(dt) {
      const p = this.player;

      // Timer
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        if (p.score < 100) {
          this._triggerGameOver('timeout');
          return;
        }
      }

      // Effects timers
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.4);

      p.update(dt);
      const activePeekDir = p.getActivePeekDir();
      const guardCfg = this.currentLevel.classmateGuard;
      this.classmates.forEach((cm) => {
        cm.update(dt);
        if (cm.isAdjacent() && !cm.isShielded() && cm.dirKey !== activePeekDir) {
          cm.guardMeter = Math.max(0, cm.guardMeter - guardCfg.decay * dt);
        }
      });

      // Proactive classmate blocking so players visibly encounter & play around refusals
      this.proactiveShieldTimer -= dt;
      if (this.proactiveShieldTimer <= 0) {
        const [minI, maxI] = guardCfg.proactiveInterval;
        this.proactiveShieldTimer = minI + Math.random() * (maxI - minI);
        const candidates = this.classmates.filter(
          (c) => c.isAdjacent() && !c.isShielded() && c.remainingPoints > 0
        );
        // Keep at least 1 classmate open whenever possible so player isn't completely locked out
        if (candidates.length >= 2) {
          const picked = pickRandom(candidates);
          picked.activateShield(guardCfg.shieldDuration, pickRandom(REFUSE_QUOTES));
          this.sound.playRefuse();
          this._spawnFloatingText(picked.deskX, picked.deskY - 28, '不給抄！', '#dc2626', 20, 1.3);
          this.showToast(`${DIRECTIONS[picked.dirKey].label} 警覺地把考卷遮住了！快換方向或敲桌暗號`, true, 2.2);
        }
      }

      this.podiumTeacher.update(dt);
      this.aisleTeachers.forEach((t) => t.update(dt));

      if (this.eraserProp) {
        const cm = this.eraserProp.targetClassmate;
        const ev = this.eraserProp.update(dt, p.seatX, p.seatY);
        if (ev === 'pickedUp') {
          cm.clearShield();
          this.sound.playNeighborDone();
          this._spawnFloatingText(cm.deskX, cm.deskY - 26, '撿起來了！', '#1a9d57', 20, 1.5);
          this.showToast('同學撿起橡皮擦並偷寫了答案！快按 [4] 或點他要回來！', false, 3.0);
        } else if (ev === 'retrieved') {
          const pts = SKILLS.eraser.rewardPoints;
          p.score = Math.min(100, p.score + pts);
          p.action = 'idle';
          p.retrieveDir = null;
          p.skillStates.eraser.cooldown = SKILLS.eraser.cooldown;
          this.eraserProp = null;
          this.sound.playSkill('cheatSheet');
          this._spawnFloatingText(p.seatX, p.seatY - 30, `+${pts} 橡皮擦答案！`, '#1a8a4b', 22, 1.5);
          this._spawnSparkles(p.seatX, p.seatY - 12, '#34c77b', 6);
          this.showToast(`要回橡皮擦成功！獲得 +${pts} 分！`, false, 2.2);
        } else if (ev === 'expired') {
          p.skillStates.eraser.cooldown = SKILLS.eraser.cooldown;
          this.eraserProp = null;
          this._spawnFloatingText(cm.deskX, cm.deskY - 24, '沒要回來…', '#6b7280', 18, 1.2);
          this.showToast('太久沒要回橡皮擦，分數飛了！', true, 2.0);
        }
      }

      // Action scoring & skill updates
      this._updatePlayerAction(dt);

      // Check win immediately after scoring
      if (p.score >= 100) {
        p.score = 100;
        this._triggerVictory();
        return;
      }

      // Vision cone detection
      this._updateDetection(dt);

      // Particles, sound waves & floating texts
      this.particles = this.particles.filter((pt) => pt.update(dt));
      this.soundWaves = this.soundWaves.filter((sw) => sw.update(dt));
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.update(dt));
    }

    _updatePlayerAction(dt) {
      const p = this.player;
      const peekDir = p.getActivePeekDir();

      if (peekDir) {
        const cm = this.classmates.find((c) => c.dirKey === peekDir);
        const cfg = DIRECTIONS[peekDir];
        const guardCfg = this.currentLevel.classmateGuard;
        if (cm && cm.isShielded()) {
          // Classmate refuses to let player copy — zero points, and persistent peeking triggers tattling!
          cm.annoyedPeekTime += dt;
          this.copyTextAccum += dt;
          if (this.copyTextAccum > 0.7) {
            this.copyTextAccum = 0;
            this._spawnFloatingText(cm.deskX, cm.deskY - 20, '遮住了！抄不到！', '#c92a2a', 17, 0.75);
          }
          if (cm.annoyedPeekTime >= guardCfg.tattleDelay) {
            cm.annoyedPeekTime = 0;
            cm.refuseText = pickRandom(TATTLE_QUOTES);
            cm.refuseTextTimer = 2.4;
            this.sound.playTattle();

            // Alert nearest non-distracted teacher (or fallback to podiumTeacher)
            let targetTeacher = null;
            let bestDist = Infinity;
            [this.podiumTeacher, ...this.aisleTeachers].forEach((t) => {
              if (!t || t.state === 'eraserDistracted' || t.state === 'walkToDecoy') return;
              const d = Math.hypot(t.x - p.seatX, t.y - p.seatY);
              if (d < bestDist) {
                bestDist = d;
                targetTeacher = t;
              }
            });
            if (!targetTeacher) targetTeacher = this.podiumTeacher;
            targetTeacher.suspicion = Math.min(95, targetTeacher.suspicion + guardCfg.tattleSuspicion);
            targetTeacher.say('「嗯？誰在作弊？」', 2.0);
            if (targetTeacher instanceof AisleTeacher && targetTeacher.state === 'patrol') {
              targetTeacher.state = 'pauseLook';
              targetTeacher.stateTimer = 1.1;
              targetTeacher.targetAngle = Math.atan2(p.seatY - targetTeacher.y, p.seatX - targetTeacher.x);
            }
            this._spawnFloatingText(cm.deskX, cm.deskY - 34, '被打小報告！', '#dc2626', 20, 1.3);
            this.showToast('同學不爽打小報告了！老師警覺度大增！', true, 2.3);
          }
        } else if (cm && cm.remainingPoints > 0) {
          const boost = p.signalBuffTimer > 0 ? SKILLS.tapSignal.copyBoostMult : 1.0;
          const gain = Math.min(cm.remainingPoints, cfg.copyRate * boost * dt);
          cm.remainingPoints -= gain;
          p.score = Math.min(100, p.score + gain);
          // Build classmate annoyance while being stared at
          const gRate = (cm.isGenius ? guardCfg.geniusRate : guardCfg.rate) * (p.signalBuffTimer > 0 ? 0.35 : 1.0);
          cm.guardMeter = Math.min(100, cm.guardMeter + gRate * dt);
          this.copyTextAccum += gain;
          this.sound.playWriteTick();
          if (this.copyTextAccum >= 1) {
            const shown = Math.floor(this.copyTextAccum);
            this.copyTextAccum -= shown;
            this._spawnFloatingText(cm.deskX, cm.deskY - 12, `+${shown}`, '#1e8a4a', 18, 0.85);
            this._spawnSparkles(cm.deskX, cm.deskY, '#f5b942', 3);
          }
          if (cm.remainingPoints <= 0.05 && !cm.notifiedEmpty) {
            cm.remainingPoints = 0;
            cm.notifiedEmpty = true;
            this.sound.playNeighborDone();
            this._spawnFloatingText(cm.deskX, cm.deskY - 26, '抄完啦！', '#d97706', 20, 1.3);
            this.showToast(`${cfg.label}已經被抄乾了，快換方向！`, false, 1.8);
          } else if (cm.guardMeter >= 100) {
            cm.activateShield(guardCfg.shieldDuration, pickRandom(REFUSE_QUOTES));
            this.sound.playRefuse();
            this._spawnFloatingText(cm.deskX, cm.deskY - 30, '不給抄！', '#dc2626', 21, 1.35);
            this.showToast(`${cfg.label} 把考卷遮起來了！快換方向或用 [6] 敲桌暗號！`, true, 2.4);
          }
        } else if (cm && cm.remainingPoints <= 0) {
          // Small hint if player keeps holding depleted neighbor
          this.copyTextAccum += dt;
          if (this.copyTextAccum > 0.75) {
            this.copyTextAccum = 0;
            this._spawnFloatingText(cm.deskX, cm.deskY - 18, '已抄完!', '#6b7280', 17, 0.7);
          }
        }
        return;
      }

      if (p.action === 'skill_cheatSheet') {
        const st = p.skillStates.cheatSheet;
        const cfg = SKILLS.cheatSheet;
        st.activeTimer -= dt;
        const gain = cfg.pointsPerSec * dt;
        p.score = Math.min(100, p.score + gain);
        this.skillTextAccum += gain;
        this.sound.playWriteTick();
        if (this.skillTextAccum >= 1) {
          const shown = Math.floor(this.skillTextAccum);
          this.skillTextAccum -= shown;
          this._spawnFloatingText(p.seatX, p.seatY - 24, `+${shown}`, '#1f7a8c', 18, 0.85);
          this._spawnSparkles(p.seatX, p.seatY - 12, '#6ed3cf', 2);
        }
        if (st.activeTimer <= 0) {
          p.action = 'idle';
          this.showToast('小抄收起來了！', false, 1.2);
        }
        return;
      }

      if (p.action === 'skill_binoculars') {
        const st = p.skillStates.binoculars;
        const cfg = SKILLS.binoculars;
        st.activeTimer -= dt;
        const gain = cfg.pointsPerSec * dt;
        p.score = Math.min(100, p.score + gain);
        this.skillTextAccum += gain;
        this.sound.playWriteTick();
        if (this.skillTextAccum >= 1) {
          const shown = Math.floor(this.skillTextAccum);
          this.skillTextAccum -= shown;
          this._spawnFloatingText(p.binoTargetX, p.binoTargetY - 18, `+${shown}`, '#2b59c3', 19, 0.85);
          this._spawnSparkles(p.binoTargetX, p.binoTargetY, '#6ea8ff', 2);
        }
        if (st.activeTimer <= 0) {
          p.action = 'idle';
          this.showToast('收起望遠鏡了！', false, 1.2);
        }
        return;
      }

      if (p.action === 'skill_restroom') {
        const cfg = SKILLS.restroom;
        p.restroomTimer += dt;
        const path = LAYOUT.restroomPath;

        if (p.restroomTimer <= cfg.walkOutTime) {
          p.restroomPhase = 'toDoor';
          const u = p.restroomTimer / cfg.walkOutTime;
          const pos = this._samplePath(path, u);
          p.x = pos.x;
          p.y = pos.y;
        } else if (p.restroomTimer <= cfg.walkOutTime + cfg.studyTime) {
          p.restroomPhase = 'studying';
          const end = path[path.length - 1];
          p.x = end.x - 16;
          p.y = end.y;
          const u = (p.restroomTimer - cfg.walkOutTime) / cfg.studyTime;
          const targetPts = u * cfg.totalPoints;
          const delta = Math.max(0, targetPts - p.restroomAwarded);
          if (delta > 0) {
            p.restroomAwarded += delta;
            p.score = Math.min(100, p.score + delta);
            this.skillTextAccum += delta;
            if (this.skillTextAccum >= 1) {
              const shown = Math.floor(this.skillTextAccum);
              this.skillTextAccum -= shown;
              this._spawnFloatingText(end.x - 45, end.y - 24, `+${shown}`, '#2e9a62', 19, 0.9);
            }
          }
        } else if (p.restroomTimer <= cfg.walkOutTime + cfg.studyTime + cfg.walkBackTime) {
          p.restroomPhase = 'toSeat';
          const u = 1 - (p.restroomTimer - cfg.walkOutTime - cfg.studyTime) / cfg.walkBackTime;
          const pos = this._samplePath(path, u);
          p.x = pos.x;
          p.y = pos.y;
        } else {
          p.x = p.seatX;
          p.y = p.seatY;
          p.restroomPhase = 'none';
          p.action = 'idle';
          this.showToast('背完課本回到座位！繼續衝刺 100 分！', false, 1.8);
        }
      }
    }

    _samplePath(path, u) {
      const clamped = Math.max(0, Math.min(1, u));
      let totalLen = 0;
      const segs = [];
      for (let i = 0; i < path.length - 1; i++) {
        const len = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].y - path[i].y);
        segs.push(len);
        totalLen += len;
      }
      let dist = clamped * totalLen;
      for (let i = 0; i < segs.length; i++) {
        if (dist <= segs[i] || i === segs.length - 1) {
          const t = segs[i] > 0 ? dist / segs[i] : 0;
          return {
            x: path[i].x + (path[i + 1].x - path[i].x) * t,
            y: path[i].y + (path[i + 1].y - path[i].y) * t
          };
        }
        dist -= segs[i];
      }
      return path[0];
    }

    _updateDetection(dt) {
      const p = this.player;
      const isRisky = p.action !== 'idle' && p.action !== 'skill_restroom';
      const extraAngle = this._getCurrentExtraAngle();

      const checkTeacher = (teacher, isPodium) => {
        if (p.isInvulnerable() || !isRisky || !teacher.isVisionActive()) {
          const decayRate = teacher.isVisionActive() && !p.isInvulnerable() ? 14 : 22;
          teacher.suspicion = Math.max(0, teacher.suspicion - decayRate * dt);
          return false;
        }

        const dx = p.seatX - teacher.x;
        const dy = p.seatY - teacher.y;
        const dist = Math.hypot(dx, dy);
        const angleToPlayer = Math.atan2(dy, dx);
        const angleDiff = Math.abs(normalizeAngle(angleToPlayer - teacher.facingAngle));

        const inCone = dist <= teacher.coneRange && angleDiff <= teacher.coneHalfAngle + extraAngle;
        if (inCone) {
          let mult = 1.0;
          if (p.action.startsWith('peek_')) {
            mult = DIRECTIONS[p.action.slice(5)].suspicionMult;
            if (p.signalBuffTimer > 0) {
              mult *= SKILLS.tapSignal.suspicionReduceMult;
            }
          } else if (p.action === 'skill_cheatSheet') {
            mult = isPodium ? SKILLS.cheatSheet.podiumSuspMult : SKILLS.cheatSheet.aisleSuspMult;
          } else if (p.action === 'skill_binoculars') {
            mult = isPodium ? SKILLS.binoculars.podiumSuspMult : SKILLS.binoculars.aisleSuspMult;
          } else if (p.action === 'skill_eraserRetrieve') {
            mult = SKILLS.eraser.retrieveSuspMult;
          }

          const proxFactor = 1 + Math.max(0, (teacher.coneRange - dist) / teacher.coneRange) * 0.55;
          teacher.suspicion = Math.min(100, teacher.suspicion + teacher.baseDetectRate * mult * proxFactor * dt);
          this.sound.playAlertTick(teacher.suspicion / 100);

          if (teacher.suspicion >= 100) {
            this._handleCaught(teacher);
            return true;
          }
        } else {
          teacher.suspicion = Math.max(0, teacher.suspicion - 22 * dt);
        }
        return false;
      };

      if (checkTeacher(this.podiumTeacher, true)) return;
      for (const t of this.aisleTeachers) {
        if (checkTeacher(t, false)) return;
      }
    }

    _handleCaught(teacher) {
      const p = this.player;
      let damage = 25;
      if (p.action.startsWith('peek_')) {
        damage = DIRECTIONS[p.action.slice(5)].catchDamage;
      } else if (p.action === 'skill_cheatSheet') {
        damage = SKILLS.cheatSheet.catchDamage;
      } else if (p.action === 'skill_binoculars') {
        damage = SKILLS.binoculars.catchDamage;
      } else if (p.action === 'skill_eraserRetrieve') {
        damage = SKILLS.eraser.catchDamage;
        this.eraserProp = null;
        p.retrieveDir = null;
        p.skillStates.eraser.cooldown = SKILLS.eraser.cooldown;
      }

      p.hp = Math.max(0, p.hp - damage);
      p.caughtCount++;
      p.graceTimer = 1.15;
      p.action = 'idle';
      p.skillStates.cheatSheet.activeTimer = 0;
      p.skillStates.binoculars.activeTimer = 0;
      this.heldDirStack = [];
      this.pointerDir = null;

      // Reset all suspicion bars
      this.podiumTeacher.suspicion = 0;
      this.aisleTeachers.forEach((t) => {
        t.suspicion = 0;
      });

      const quote = pickRandom(CAUGHT_QUOTES);
      teacher.say(quote, 2.3);
      this.sound.playCaught();

      this.shakeTime = 0.35;
      this.shakeMagnitude = 9;
      this.hitFlash = 1.0;

      // Trigger HP bar shake
      this.dom.hpStatBox.classList.remove('hp-shake');
      void this.dom.hpStatBox.offsetWidth;
      this.dom.hpStatBox.classList.add('hp-shake');

      this._spawnFloatingText(p.seatX, p.seatY - 26, `-${damage} HP!`, '#dc2626', 26, 1.3);
      this.showToast(`被抓包了！扣除 ${damage} HP`, true, 2.0);

      if (p.hp <= 0) {
        this._triggerGameOver('hp');
      }
    }

    _triggerVictory() {
      this.mode = 'victory';
      this.heldDirStack = [];
      this.pointerDir = null;
      this.sound.playWin();

      const p = this.player;
      const rank = p.hp >= 100 ? 'S' : p.hp >= 60 ? 'A' : 'B';
      this._saveProgress(this.currentLevel.id, rank);

      this.dom.victoryStamp.textContent = rank;
      this.dom.victoryTitle.textContent = `第 ${this.currentLevel.id} 關：${this.currentLevel.name}`;
      this.dom.victoryQuote.textContent = VICTORY_QUOTES[rank];
      this.dom.vicHp.textContent = `${p.hp} / ${p.maxHp}`;
      this.dom.vicTime.textContent = formatTime(this.timeLeft);
      this.dom.vicCaught.textContent = `${p.caughtCount} 次`;
      this.dom.vicRank.textContent = `${rank} 級`;
      this.dom.btnNextLevel.textContent = this.levelIndex + 1 < LEVELS.length ? '挑戰下一關' : '回到關卡總覽';

      this._setModalVisibility();
    }

    _triggerGameOver(reason) {
      this.mode = 'gameover';
      this.heldDirStack = [];
      this.pointerDir = null;
      this.sound.playLose();

      const isTimeout = reason === 'timeout';
      this.dom.failReasonTag.textContent = isTimeout ? '考試時間到！' : 'HP 歸零！作弊被抓！';
      this.dom.failTitle.textContent = isTimeout ? '鐘聲響起，停止作答' : '當場人贓俱獲！';
      this.dom.failQuote.textContent = isTimeout ? pickRandom(TIMEOUT_QUOTES) : pickRandom(CAUGHT_QUOTES);
      this.dom.failScore.textContent = `${Math.floor(this.player.score)} / 100 分`;
      this.dom.failTime.textContent = formatTime(this.timeLeft);
      this.dom.failCaught.textContent = `${this.player.caughtCount} 次`;

      this._setModalVisibility();
    }

    _spawnFloatingText(x, y, text, color, size, life) {
      this.floatingTexts.push(new FloatingText(x, y, text, color, size, life));
    }

    _spawnSparkles(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        this.particles.push(new Particle(x, y, color, 0.45 + Math.random() * 0.25));
      }
    }

    _updateHud() {
      const p = this.player;
      const lvl = this.currentLevel;

      this.dom.hudLevelNum.textContent = `第 ${lvl.id} 關`;
      this.dom.hudLevelName.textContent = lvl.name;

      const hpPct = (p.hp / p.maxHp) * 100;
      this.dom.hudHpText.textContent = `${p.hp} / ${p.maxHp}`;
      this.dom.hudHpFill.style.width = `${hpPct}%`;
      this.dom.hudHpFill.classList.toggle('hp-low', hpPct <= 35);

      const scoreInt = Math.floor(p.score);
      this.dom.hudScoreText.textContent = `${scoreInt} / 100 分`;
      this.dom.hudScoreFill.style.width = `${Math.min(100, p.score)}%`;

      this.dom.hudTimerText.textContent = formatTime(this.timeLeft);
      this.dom.hudTimerBox.classList.toggle('urgent', this.timeLeft <= 15 && this.mode === 'playing');

      // Direction buttons (pure graphic SVG icons + remaining bar, zero text)
      const activeDir = p.getActivePeekDir();
      Object.keys(DIRECTIONS).forEach((dirKey) => {
        const cm = this.classmates.find((c) => c.dirKey === dirKey);
        const pts = cm ? Math.max(0, cm.remainingPoints) : 0;
        const maxPts = cm && cm.maxPoints > 0 ? cm.maxPoints : 1;
        const pct = Math.min(100, (pts / maxPts) * 100);
        const isShielded = Boolean(cm && cm.isShielded());
        const btn = this.dom.dirBtns[dirKey];
        const meterEl = this.dom.dirMeters[dirKey];
        if (meterEl) {
          meterEl.style.width = `${isShielded ? 100 : pct}%`;
        }
        btn.classList.toggle('active', activeDir === dirKey);
        btn.classList.toggle('depleted', pts <= 0.05);
        btn.classList.toggle('shielded', isShielded && pts > 0.05);
      });

      // Skill cards
      Object.keys(SKILLS).forEach((skillKey) => {
        const st = p.skillStates[skillKey];
        const cfg = SKILLS[skillKey];
        const card = this.dom.skillCards[skillKey];
        const usesEl = this.dom.skillUses[skillKey];
        const cdEl = this.dom.skillCd[skillKey];

        const isActive =
          (skillKey === 'cheatSheet' && p.action === 'skill_cheatSheet') ||
          (skillKey === 'binoculars' && p.action === 'skill_binoculars') ||
          (skillKey === 'restroom' && p.action === 'skill_restroom') ||
          (skillKey === 'tapSignal' && p.signalBuffTimer > 0);

        const isEraserReady =
          skillKey === 'eraser' && this.eraserProp && this.eraserProp.state === 'heldByClassmate';
        const isEraserWaiting =
          skillKey === 'eraser' &&
          this.eraserProp &&
          (this.eraserProp.state === 'flying' || this.eraserProp.state === 'onGround' || this.eraserProp.state === 'retrieving');

        usesEl.textContent = st.usesLeft;
        usesEl.classList.toggle('empty', st.usesLeft <= 0 && !isEraserReady);

        const cdPct = st.cooldown > 0 && !isActive && !isEraserReady ? (st.cooldown / cfg.cooldown) * 100 : 0;
        cdEl.style.height = `${cdPct}%`;

        card.classList.toggle('active-skill', isActive || isEraserWaiting);
        card.classList.toggle('ready-retrieve', Boolean(isEraserReady));
        if (skillKey === 'cheatSheet' && this.dom.badgeCheatSheet && p.action === 'skill_cheatSheet') {
          this.dom.badgeCheatSheet.textContent = `收起 ${Math.ceil(st.activeTimer)}s`;
        }
        if (skillKey === 'binoculars' && this.dom.badgeBinoculars && p.action === 'skill_binoculars') {
          this.dom.badgeBinoculars.textContent = `收起 ${Math.ceil(st.activeTimer)}s`;
        }
        if (skillKey === 'restroom' && this.dom.badgeRestroom && p.action === 'skill_restroom') {
          const total = SKILLS.restroom.walkOutTime + SKILLS.restroom.studyTime + SKILLS.restroom.walkBackTime;
          const rem = Math.max(1, Math.ceil(total - p.restroomTimer));
          this.dom.badgeRestroom.textContent = `背書 ${rem}s`;
        }
        if (skillKey === 'eraser' && this.dom.badgeEraser) {
          this.dom.badgeEraser.textContent = isEraserReady
            ? `要回 ${Math.ceil(this.eraserProp.holdRemaining)}s`
            : isEraserWaiting && this.eraserProp.state === 'retrieving'
            ? '要回中…'
            : '等同學撿起';
        }
        if (skillKey === 'tapSignal' && this.dom.badgeTapSignal && p.signalBuffTimer > 0) {
          this.dom.badgeTapSignal.textContent = `加速 ${Math.ceil(p.signalBuffTimer)}s`;
        }
        card.disabled =
          !isActive &&
          !isEraserReady &&
          (isEraserWaiting || st.usesLeft <= 0 || st.cooldown > 0 || p.action === 'skill_restroom');
      });
    }

    _getRenderState() {
      return {
        level: this.currentLevel,
        player: this.player,
        classmates: this.classmates,
        podiumTeacher: this.podiumTeacher,
        aisleTeachers: this.aisleTeachers,
        floatingTexts: this.floatingTexts,
        particles: this.particles,
        soundWaves: this.soundWaves,
        eraserProp: this.eraserProp,
        hoverDir: this.hoverDir,
        currentExtraAngle: this._getCurrentExtraAngle(),
        maxSuspicion: this._getMaxSuspicion(),
        shakeTime: this.shakeTime,
        shakeMagnitude: this.shakeMagnitude,
        hitFlash: this.hitFlash,
        time: this.elapsedTime
      };
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.CheatGame.instance = new GameController();
  });
})();
