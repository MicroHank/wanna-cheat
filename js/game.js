(function () {
  window.CheatGame = window.CheatGame || {};
  const {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    LAYOUT,
    DIRECTIONS,
    PERSONALITIES,
    SKILLS,
    DEFAULT_LOADOUT,
    LOADOUT_PRESETS,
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
  const {
    CandyProp,
    PaperBallProp,
    EventManager,
    AchievementManager
  } = window.CheatGame.Systems;
  const { GameRenderer } = window.CheatGame;

  const STORAGE_KEY = 'cheat_game_progress_v1';
  const LOADOUT_KEY = 'cheat_game_loadout_v1';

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
      this.events = new EventManager();
      this.achievements = new AchievementManager();

      this.mode = 'menu'; // menu | playing | paused | victory | gameover | loadout | achievements
      this.gameOverReason = '';
      this.levelIndex = 0;
      this.currentLevel = LEVELS[0];
      this.progress = this._loadProgress();
      this.loadout = this._loadLoadout();
      this.draftLoadout = [...this.loadout];

      this.player = new Player();
      this.classmates = [];
      this.podiumTeacher = null;
      this.aisleTeachers = [];
      this.floatingTexts = [];
      this.particles = [];
      this.soundWaves = [];
      this.eraserProp = null;
      this.candyProp = null;
      this.paperBallProp = null;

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
      this.cameraFlash = 0;
      this.copyTextAccum = 0;
      this.skillTextAccum = 0;
      this.toastTimer = 0;
      this.eventBannerText = '';

      this._cacheDom();
      this._renderSkillBar();
      this._bindEvents();
      this._loadLevelState(0);
      this._renderLevelGrid();
      this._updateMenuToolButtons();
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
        eventBanner: document.getElementById('eventBanner'),
        sneezeQteBtn: document.getElementById('sneezeQteBtn'),
        sneezeQteFill: document.getElementById('sneezeQteFill'),
        levelGrid: document.getElementById('levelGrid'),
        skillGrid: document.getElementById('skillGrid'),
        btnOpenLoadout: document.getElementById('btnOpenLoadout'),
        btnOpenAchievements: document.getElementById('btnOpenAchievements'),
        menuModal: document.getElementById('menuModal'),
        loadoutModal: document.getElementById('loadoutModal'),
        loadoutGrid: document.getElementById('loadoutGrid'),
        loadoutCounter: document.getElementById('loadoutCounter'),
        btnSaveLoadout: document.getElementById('btnSaveLoadout'),
        btnCancelLoadout: document.getElementById('btnCancelLoadout'),
        achievementsModal: document.getElementById('achievementsModal'),
        achCounter: document.getElementById('achCounter'),
        achStatsStrip: document.getElementById('achStatsStrip'),
        achGrid: document.getElementById('achGrid'),
        btnCloseAchievements: document.getElementById('btnCloseAchievements'),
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
        skillCards: {},
        skillUses: {},
        skillCd: {},
        skillBadges: {}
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

    _loadLoadout() {
      try {
        const raw = localStorage.getItem(LOADOUT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length === 6 && parsed.every((k) => Boolean(SKILLS[k]))) {
            return parsed;
          }
        }
      } catch (e) {}
      return [...DEFAULT_LOADOUT];
    }

    _saveLoadout() {
      try {
        localStorage.setItem(LOADOUT_KEY, JSON.stringify(this.loadout));
      } catch (e) {}
    }

    _renderSkillBar() {
      this.dom.skillGrid.innerHTML = '';
      this.dom.skillCards = {};
      this.dom.skillUses = {};
      this.dom.skillCd = {};
      this.dom.skillBadges = {};

      const blockMenu = (e) => e.preventDefault();
      this.loadout.forEach((skillKey, idx) => {
        const cfg = SKILLS[skillKey];
        if (!cfg) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skill-card';
        btn.dataset.skill = skillKey;
        btn.innerHTML = `
          <div class="skill-cd-mask"></div>
          <span class="skill-key">${idx + 1}</span>
          <span class="skill-uses">${cfg.maxUses}</span>
          <span class="skill-icon">${cfg.icon}</span>
          <span class="skill-name">${cfg.name}</span>
          <span class="skill-desc">${cfg.shortDesc}</span>
          <span class="skill-active-badge">使用中</span>
        `;
        btn.addEventListener('contextmenu', blockMenu);
        btn.addEventListener('click', () => {
          if (this.mode !== 'playing') return;
          this.sound.init();
          this.triggerSkill(skillKey);
        });
        this.dom.skillGrid.appendChild(btn);
        this.dom.skillCards[skillKey] = btn;
        this.dom.skillCd[skillKey] = btn.querySelector('.skill-cd-mask');
        this.dom.skillUses[skillKey] = btn.querySelector('.skill-uses');
        this.dom.skillBadges[skillKey] = btn.querySelector('.skill-active-badge');
      });
    }

    _updateMenuToolButtons() {
      this.dom.btnOpenLoadout.textContent = `🎒 考前塞道具 (${this.loadout.length}/6)`;
      this.dom.btnOpenAchievements.textContent = `🏆 成就圖鑑 (${this.achievements.getUnlockedCount()}/${this.achievements.list.length})`;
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

    _renderLoadoutModal() {
      this.dom.loadoutCounter.textContent = `已選 ${this.draftLoadout.length} / 6`;
      this.dom.btnSaveLoadout.disabled = this.draftLoadout.length !== 6;
      this.dom.loadoutGrid.innerHTML = '';

      Object.values(SKILLS).forEach((cfg) => {
        const selected = this.draftLoadout.includes(cfg.key);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `loadout-item${selected ? ' selected' : ''}`;
        btn.innerHTML = `
          <span class="li-icon">${cfg.icon}</span>
          <span class="li-body">
            <div class="li-name">${cfg.name}（${cfg.maxUses}次）</div>
            <div class="li-desc">${cfg.longDesc}</div>
          </span>
          <span class="li-check">${selected ? '✅' : '＋'}</span>
        `;
        btn.addEventListener('click', () => {
          this.sound.playClick();
          if (selected) {
            this.draftLoadout = this.draftLoadout.filter((k) => k !== cfg.key);
          } else if (this.draftLoadout.length < 6) {
            this.draftLoadout.push(cfg.key);
          } else {
            this.showToast('最多只能帶 6 個道具！先取消一個再選', true, 1.6);
          }
          this._renderLoadoutModal();
        });
        this.dom.loadoutGrid.appendChild(btn);
      });
    }

    _renderAchievementsModal() {
      const cnt = this.achievements.getUnlockedCount();
      this.dom.achCounter.textContent = `${cnt} / ${this.achievements.list.length}`;
      const d = this.achievements.data;
      this.dom.achStatsStrip.innerHTML = `
        <span>🏆 通關次數：${d.totalWins}</span>
        <span>⚡ 極限閃避：${d.totalDodges}</span>
        <span>💥 累計被抓：${d.totalCaught}</span>
      `;
      this.dom.achGrid.innerHTML = '';
      this.achievements.list.forEach((a) => {
        const unlocked = this.achievements.isUnlocked(a.id);
        const card = document.createElement('div');
        card.className = `ach-card${unlocked ? ' unlocked' : ''}`;
        card.innerHTML = `
          <span class="ach-icon">${unlocked ? a.icon : '🔒'}</span>
          <div>
            <div class="ach-name">${a.name}</div>
            <div class="ach-desc">${a.desc}</div>
          </div>
        `;
        this.dom.achGrid.appendChild(card);
      });
    }

    _bindEvents() {
      window.addEventListener('resize', () => this.renderer.resize());
      window.addEventListener('blur', () => {
        this.heldDirStack = [];
        this.pointerDir = null;
        this._syncPeekAction();
      });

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

        if (e.code === 'KeyE' && this.events.sneezeActive) {
          this._handleSuppressSneeze();
          return;
        }

        const dir = KEY_TO_DIR[e.code];
        if (dir) {
          if (!this.heldDirStack.includes(dir)) {
            this.heldDirStack.push(dir);
          }
          this._syncPeekAction();
          return;
        }

        // Dynamic skill slots 1..6
        const numMatch = e.code.match(/^(?:Digit|Numpad)([1-6])$/);
        if (numMatch) {
          const slotIdx = parseInt(numMatch[1], 10) - 1;
          const skillKey = this.loadout[slotIdx];
          if (skillKey) this.triggerSkill(skillKey);
        } else if (e.code === 'Space') {
          this.cancelActiveTool();
        }
      });

      window.addEventListener('keyup', (e) => {
        const dir = KEY_TO_DIR[e.code];
        if (dir) {
          this.heldDirStack = this.heldDirStack.filter((d) => d !== dir);
          this._syncPeekAction();
        }
      });

      const blockMenu = (e) => e.preventDefault();
      this.canvas.addEventListener('contextmenu', blockMenu);
      Object.values(this.dom.dirBtns).forEach((btn) => btn.addEventListener('contextmenu', blockMenu));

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

      // Sneeze QTE button
      this.dom.sneezeQteBtn.addEventListener('click', () => {
        if (this.mode !== 'playing') return;
        this._handleSuppressSneeze();
      });

      // Loadout & Achievements buttons
      this.dom.btnOpenLoadout.addEventListener('click', () => {
        this.sound.playClick();
        this.draftLoadout = [...this.loadout];
        this._renderLoadoutModal();
        this.mode = 'loadout';
        this._setModalVisibility();
      });
      this.dom.loadoutModal.querySelectorAll('.preset-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sound.playClick();
          const preset = LOADOUT_PRESETS[btn.dataset.preset];
          if (preset) {
            this.draftLoadout = [...preset.skills];
            this._renderLoadoutModal();
          }
        });
      });
      this.dom.btnSaveLoadout.addEventListener('click', () => {
        if (this.draftLoadout.length !== 6) return;
        this.sound.playClick();
        this.loadout = [...this.draftLoadout];
        this._saveLoadout();
        this._renderSkillBar();
        this._updateMenuToolButtons();
        this.mode = 'menu';
        this._setModalVisibility();
        this.showToast('考前配裝已儲存！', false, 1.5);
      });
      this.dom.btnCancelLoadout.addEventListener('click', () => {
        this.sound.playClick();
        this.mode = 'menu';
        this._setModalVisibility();
      });

      this.dom.btnOpenAchievements.addEventListener('click', () => {
        this.sound.playClick();
        this._renderAchievementsModal();
        this.mode = 'achievements';
        this._setModalVisibility();
      });
      this.dom.btnCloseAchievements.addEventListener('click', () => {
        this.sound.playClick();
        this.mode = 'menu';
        this._setModalVisibility();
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

    _handleSuppressSneeze() {
      if (!this.events.suppressSneeze()) return;
      this.sound.playDodge();
      this.dom.sneezeQteBtn.classList.add('hidden');
      this._spawnFloatingText(this.player.seatX, this.player.seatY - 30, '憋住了！呼～', '#16a34a', 20, 1.2);
      this.showToast('成功憋住噴嚏！沒被老師發現！', false, 1.8);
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
      this.events.reset();
      this.timeLeft = lvl.timeLimit;
      this.proactiveShieldTimer = lvl.classmateGuard.proactiveFirstDelay;
      this.floatingTexts = [];
      this.particles = [];
      this.soundWaves = [];
      this.eraserProp = null;
      this.candyProp = null;
      this.paperBallProp = null;
      this.heldDirStack = [];
      this.pointerDir = null;
      this.hoverDir = null;
      this.shakeTime = 0;
      this.hitFlash = 0;
      this.cameraFlash = 0;
      this.gameOverReason = '';
      this.dom.sneezeQteBtn.classList.add('hidden');
      this.dom.eventBanner.classList.remove('visible');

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
          const personality = dirKey && lvl.personalities ? lvl.personalities[dirKey] || 'normal' : 'normal';
          this.classmates.push(
            new Classmate(col, row, {
              dirKey,
              points,
              isGenius,
              personality,
              hairColor: hairPalette[colorIdx % hairPalette.length],
              shirtColor: isGenius ? '#b83227' : shirtPalette[colorIdx % shirtPalette.length]
            })
          );
          colorIdx++;
        }
      }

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
      this._updateMenuToolButtons();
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
      this.dom.loadoutModal.classList.toggle('hidden', this.mode !== 'loadout');
      this.dom.achievementsModal.classList.toggle('hidden', this.mode !== 'achievements');
      this.dom.pauseModal.classList.toggle('hidden', this.mode !== 'paused');
      this.dom.victoryModal.classList.toggle('hidden', this.mode !== 'victory');
      this.dom.gameOverModal.classList.toggle('hidden', this.mode !== 'gameover');
    }

    showToast(msg, tone = false, duration = 2.2) {
      this.dom.toastBanner.textContent = msg;
      this.dom.toastBanner.classList.toggle('danger', tone === true || tone === 'danger');
      this.dom.toastBanner.classList.toggle('achievement', tone === 'achievement');
      this.dom.toastBanner.classList.add('visible');
      this.toastTimer = duration;
    }

    _unlockAchievement(id) {
      const ach = this.achievements.unlock(id);
      if (ach) {
        this.sound.playAchievement();
        this.showToast(`🏆 成就解鎖：${ach.icon} ${ach.name}！`, 'achievement', 3.0);
        this._updateMenuToolButtons();
      }
    }

    _syncPeekAction() {
      const p = this.player;
      if (p.action === 'skill_restroom' || p.action === 'skill_eraserRetrieve') return;

      const wantedDir =
        this.pointerDir ||
        (this.heldDirStack.length > 0 ? this.heldDirStack[this.heldDirStack.length - 1] : null);
      if (wantedDir) {
        if (
          p.action === 'skill_cheatSheet' ||
          p.action === 'skill_binoculars' ||
          p.action === 'skill_corrTape'
        ) {
          p.skillStates.cheatSheet.activeTimer = 0;
          p.skillStates.binoculars.activeTimer = 0;
          p.skillStates.corrTape.activeTimer = 0;
          p.corrTapeDir = null;
        }
        p.action = `peek_${wantedDir}`;
      } else if (p.action.startsWith('peek_')) {
        p.action = 'idle';
      }
    }

    cancelActiveTool() {
      const p = this.player;
      if (
        p.action === 'skill_cheatSheet' ||
        p.action === 'skill_binoculars' ||
        p.action === 'skill_corrTape'
      ) {
        p.skillStates.cheatSheet.activeTimer = 0;
        p.skillStates.binoculars.activeTimer = 0;
        p.skillStates.corrTape.activeTimer = 0;
        p.corrTapeDir = null;
        p.action = 'idle';
        this.sound.playClick();
        this.showToast('已收起道具，裝作認真寫考卷中！', false, 1.3);
      }
    }

    triggerSkill(skillKey) {
      const p = this.player;
      const st = p.skillStates[skillKey];
      const cfg = SKILLS[skillKey];
      if (!st || !cfg) return;

      if (
        (skillKey === 'cheatSheet' && p.action === 'skill_cheatSheet') ||
        (skillKey === 'binoculars' && p.action === 'skill_binoculars') ||
        (skillKey === 'corrTape' && p.action === 'skill_corrTape')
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
          if (this.eraserProp.state === 'retrieving') return;
        }
        if (st.usesLeft <= 0) return this.showToast(`${cfg.name} 次數已用完！`, true, 1.3);
        if (st.cooldown > 0) return this.showToast(`${cfg.name} 冷卻中（${Math.ceil(st.cooldown)} 秒）`, false, 1.2);
        const adj = this.classmates.filter((c) => c.isAdjacent());
        const withPts = adj.filter((c) => c.remainingPoints > 0);
        const targetCm = pickRandom(withPts.length > 0 ? withPts : adj);
        if (!targetCm) return;

        st.usesLeft--;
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

      if (st.usesLeft <= 0) return this.showToast(`${cfg.name} 次數已用完！`, true, 1.3);
      if (st.cooldown > 0) return this.showToast(`${cfg.name} 冷卻中（${Math.ceil(st.cooldown)} 秒）`, false, 1.2);

      if (skillKey === 'restroom') {
        if (this._getMaxSuspicion() >= cfg.maxSuspicionToStart) {
          this.showToast('老師正在盯著你！先低頭等懷疑度下降再去廁所！', true, 1.9);
          return;
        }
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        p.usedRestroomThisLevel = true;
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
        p.skillStates.corrTape.activeTimer = 0;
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
        p.skillStates.corrTape.activeTimer = 0;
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
          chosenTeacher.distractWithDecoy(
            targetCorner.col === 0 ? 56 : 582,
            targetCorner.deskY,
            targetCorner.deskX,
            targetCorner.deskY,
            cfg.aisleDistractTime
          );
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
        p.crossChecked = true;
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

        const allTeachers = this._getAllTeachers();
        let heardCount = 0;
        allTeachers.forEach((t) => {
          if (t.state === 'eraserDistracted' || t.state === 'walkToDecoy') return;
          const dist = Math.hypot(t.x - p.seatX, t.y - p.seatY);
          if (dist <= cfg.noiseRange && t.isVisionActive()) {
            t.suspicion = Math.min(88, t.suspicion + cfg.noiseSuspicionAdd);
            t.say && t.say('「誰在敲桌子？」', 1.7);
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
            ? '暗號發出！鄰座推近並完成核對 (1.55x)，但老師聽到了！'
            : '暗號成功！解除遮卷、核對豬隊友答案並加速 1.55x！',
          heardCount > 0,
          2.6
        );
        return;
      }

      if (skillKey === 'candy') {
        const adj = this.classmates.filter((c) => c.isAdjacent() && c.remainingPoints > 0);
        if (adj.length === 0) return this.showToast('附近同學都抄完了！', false, 1.3);
        const shielded = adj.filter((c) => c.isShielded());
        const snitches = adj.filter((c) => c.personality === 'snitch');
        const target = pickRandom(shielded.length > 0 ? shielded : snitches.length > 0 ? snitches : adj);

        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        this.candyProp = new CandyProp(p.seatX, p.seatY - 10, target, cfg);
        this.sound.playSkill('candy');
        this.showToast(`丟糖果賄賂${DIRECTIONS[target.dirKey].label}！`, false, 1.8);
        return;
      }

      if (skillKey === 'paperBall') {
        if (this.paperBallProp) {
          this.showToast('紙團還在路上，等傳回來再丟！', false, 1.3);
          return;
        }
        const topCorners = this.classmates.filter((c) => !c.isAdjacent() && c.row === 0);
        const target = pickRandom(topCorners);
        if (!target) return;
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        this.paperBallProp = new PaperBallProp(p.seatX, p.seatY - 12, target, cfg);
        this.sound.playSkill('paperBall');
        this.showToast('丟出求救紙團！別經過老師視線喔！', false, 2.0);
        return;
      }

      if (skillKey === 'phoneSnap') {
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        p.score = Math.min(100, p.score + cfg.rewardPoints);
        const failed = Math.random() < cfg.shutterFailChance;
        if (failed) {
          this.cameraFlash = 1.0;
          this.sound.playShutterFail();
          this.shakeTime = 0.3;
          this.shakeMagnitude = 7;
          this._getAllTeachers().forEach((t) => {
            t.suspicion = Math.min(95, t.suspicion + cfg.shutterSuspicion);
            t.say && t.say('「哪裡來的快門聲？！」', 2.2);
          });
          this._spawnFloatingText(p.seatX, p.seatY - 30, `📸 喀擦!! +${cfg.rewardPoints}`, '#dc2626', 22, 1.5);
          this.showToast('糟糕！忘記關靜音！快門聲驚動全場老師！', true, 2.8);
        } else {
          this.sound.playSkill('phoneSnap');
          this._spawnFloatingText(p.seatX, p.seatY - 30, `📱 無聲偷拍 +${cfg.rewardPoints}`, '#2563eb', 21, 1.4);
          this._spawnSparkles(p.seatX, p.seatY - 14, '#60a5fa', 6);
          this.showToast(`神不知鬼不覺無聲偷拍成功！+${cfg.rewardPoints} 分！`, false, 2.2);
          this._unlockAchievement('gambler');
        }
        return;
      }

      if (skillKey === 'corrTape') {
        const adj = this.classmates.filter((c) => c.isAdjacent() && c.remainingPoints > 0 && !c.isShielded());
        if (adj.length === 0) return this.showToast('沒有沒遮卷的同學可以借立可帶！', true, 1.5);
        const target = pickRandom(adj);
        st.usesLeft--;
        st.cooldown = cfg.cooldown;
        st.activeTimer = cfg.duration;
        p.corrTapeUsesThisLevel++;
        p.corrTapeDir = target.dirKey;
        p.skillStates.cheatSheet.activeTimer = 0;
        p.skillStates.binoculars.activeTimer = 0;
        p.action = 'skill_corrTape';
        this.sound.playSkill('corrTape');
        if (p.corrTapeUsesThisLevel >= 2) {
          this._getAllTeachers().forEach((t) => {
            if (t.isVisionActive()) {
              t.suspicion = Math.min(85, t.suspicion + cfg.secondInstantSusp);
            }
          });
          this.showToast('第2次借立可帶！老師開始懷疑你囉！', true, 2.2);
        } else {
          this.showToast(`合法跟${DIRECTIONS[target.dirKey].label}借立可帶掩護！順便偷瞄零懷疑！`, false, 2.4);
        }
      }
    }

    _startEraserRetrieve() {
      const p = this.player;
      if (!this.eraserProp || this.eraserProp.state !== 'heldByClassmate') return;
      if (p.action === 'skill_restroom') return;
      this.eraserProp.startRetrieve();
      p.skillStates.cheatSheet.activeTimer = 0;
      p.skillStates.binoculars.activeTimer = 0;
      p.skillStates.corrTape.activeTimer = 0;
      p.action = 'skill_eraserRetrieve';
      p.retrieveDir = this.eraserProp.targetClassmate.dirKey;
      this.heldDirStack = [];
      this.pointerDir = null;
      this.sound.playClick();
      this.showToast('伸手要回橡皮擦中…別被老師看到！', false, 1.8);
    }

    _getAllTeachers() {
      const list = [];
      if (this.podiumTeacher) list.push(this.podiumTeacher);
      this.aisleTeachers.forEach((t) => list.push(t));
      if (this.events.dean) list.push(this.events.dean);
      return list;
    }

    _getMaxSuspicion() {
      let m = 0;
      this._getAllTeachers().forEach((t) => {
        if (t.suspicion > m) m = t.suspicion;
      });
      return m;
    }

    _getCurrentExtraAngle() {
      const p = this.player;
      if (p.action.startsWith('peek_')) return DIRECTIONS[p.action.slice(5)].extraConeAngle || 0;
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
        if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.5);
        if (this.cameraFlash > 0) this.cameraFlash = Math.max(0, this.cameraFlash - dt * 3.0);
      }

      this.renderer.render(this._getRenderState());
      this.rafId = requestAnimationFrame((nextTs) => this._loop(nextTs));
    }

    _updatePlaying(dt) {
      const p = this.player;

      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        if (p.score < 100) {
          this._triggerGameOver('timeout');
          return;
        }
      }

      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.4);
      if (this.cameraFlash > 0) this.cameraFlash = Math.max(0, this.cameraFlash - dt * 2.6);

      // Update random考場 events & final rush
      this._updateEvents(dt);

      p.update(dt);
      const activePeekDir = p.getActivePeekDir();
      const guardCfg = this.currentLevel.classmateGuard;
      const maxSusp = this._getMaxSuspicion();

      this.classmates.forEach((cm) => {
        const cEv = cm.update(dt);
        if (cEv === 'fellAsleep' && cm.isAdjacent()) {
          this.showToast(`💤 ${DIRECTIONS[cm.dirKey].label} 趴下睡著了！現在不會遮考卷！`, false, 2.0);
        } else if (cEv === 'snore' && cm.isAdjacent()) {
          this._spawnFloatingText(cm.deskX, cm.deskY - 26, '呼嚕～', '#3477c6', 17, 1.1);
          const nearest = this.aisleTeachers[0] || this.podiumTeacher;
          if (nearest && nearest.isVisionActive()) {
            nearest.suspicion = Math.min(82, nearest.suspicion + PERSONALITIES.sleepy.snoreSuspicion);
            nearest.say && nearest.say('「誰在打呼？」', 1.4);
          }
        }
        if (cm.isAdjacent() && !cm.isShielded() && cm.dirKey !== activePeekDir) {
          cm.guardMeter = Math.max(0, cm.guardMeter - guardCfg.decay * dt);
        }

        // Good buddy or candy-bribed lookout warns player when teacher suspicion rises!
        if (
          cm.isAdjacent() &&
          (cm.lookoutTimer > 0 || cm.personality === 'buddy') &&
          maxSusp > 36 &&
          p.action !== 'idle' &&
          p.action !== 'skill_restroom'
        ) {
          const cdKey = cm.lookoutTimer > 0 ? 'lookoutWarnCooldown' : 'buddyWarnCooldown';
          if (cm[cdKey] <= 0) {
            cm[cdKey] = 4.2;
            cm.signalText = cm.lookoutTimer > 0 ? '🍬 老師來了快低頭！' : '🤝 喂！快裝寫字！';
            cm.signalTextTimer = 1.6;
            this.sound.playChairKick();
            this._spawnFloatingText(p.seatX, p.seatY + 26, '⚠️ 踢椅子警告!', '#0284c7', 16, 1.0);
          }
        }
      });

      // Proactive classmate blocking (respects sleepy & candy lookout)
      this.proactiveShieldTimer -= dt;
      if (this.proactiveShieldTimer <= 0) {
        const [minI, maxI] = guardCfg.proactiveInterval;
        this.proactiveShieldTimer = minI + Math.random() * (maxI - minI);
        const candidates = this.classmates.filter(
          (c) =>
            c.isAdjacent() &&
            !c.isShielded() &&
            !c.isSleeping &&
            c.lookoutTimer <= 0 &&
            c.remainingPoints > 0
        );
        const totalOpen = this.classmates.filter((c) => c.isAdjacent() && !c.isShielded() && c.remainingPoints > 0).length;
        if (candidates.length >= 1 && totalOpen >= 2) {
          const picked = pickRandom(candidates);
          const pCfg = PERSONALITIES[picked.personality] || PERSONALITIES.normal;
          picked.activateShield(Math.max(2.5, guardCfg.shieldDuration + pCfg.shieldAdd), pickRandom(REFUSE_QUOTES));
          p.shieldsTriggeredThisLevel++;
          this.sound.playRefuse();
          this._spawnFloatingText(picked.deskX, picked.deskY - 28, '不給抄！', '#dc2626', 20, 1.3);
          this.showToast(`${DIRECTIONS[picked.dirKey].label} 警覺地把考卷遮住了！`, true, 2.0);
        }
      }

      this.podiumTeacher.update(dt, this.events.finalRush);
      this.aisleTeachers.forEach((t) => t.update(dt));

      // Eraser prop lifecycle
      if (this.eraserProp) {
        const cm = this.eraserProp.targetClassmate;
        const ev = this.eraserProp.update(dt, p.seatX, p.seatY);
        if (ev === 'pickedUp') {
          cm.clearShield();
          this.sound.playNeighborDone();
          this._spawnFloatingText(cm.deskX, cm.deskY - 26, '撿起來了！', '#1a9d57', 20, 1.5);
          this.showToast('同學撿起橡皮擦並偷寫了答案！快按要回來！', false, 2.8);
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
          this.showToast(`要回橡皮擦成功！獲得 +${pts} 分！`, false, 2.0);
        } else if (ev === 'expired') {
          p.skillStates.eraser.cooldown = SKILLS.eraser.cooldown;
          this.eraserProp = null;
          this._spawnFloatingText(cm.deskX, cm.deskY - 24, '沒要回來…', '#6b7280', 18, 1.2);
          this.showToast('太久沒要回橡皮擦，分數飛了！', true, 2.0);
        }
      }

      // Candy prop lifecycle
      if (this.candyProp) {
        const ev = this.candyProp.update(dt);
        if (ev === 'arrived') {
          const cm = this.candyProp.targetClassmate;
          cm.clearShield();
          cm.lookoutTimer = SKILLS.candy.lookoutDuration;
          cm.signalText = '🍬 謝啦！幫你把風！';
          cm.signalTextTimer = 2.4;
          this._spawnFloatingText(cm.deskX, cm.deskY - 26, '已賄賂！把風中', '#0284c7', 18, 1.3);
          this.showToast(`${DIRECTIONS[cm.dirKey].label} 收下糖果，8.5 秒內幫你把風！`, false, 2.2);
          this.candyProp = null;
        }
      }

      // Paper ball prop lifecycle
      if (this.paperBallProp) {
        const rangeMult = this.events.blackout ? 0.55 : 1.0;
        const ev = this.paperBallProp.update(dt, this._getAllTeachers(), (t) => t.coneRange * rangeMult);
        if (ev === 'intercepted') {
          const catcher = this.paperBallProp.interceptedBy;
          this.paperBallProp = null;
          this._applyDirectDamage(catcher, SKILLS.paperBall.interceptDamage, '「紙條沒收！寫得不錯嘛！」');
          this.showToast('紙團被老師空中攔截沒收！扣除 35 HP！', true, 2.4);
          if (this.mode !== 'playing') return;
        } else if (ev === 'returned') {
          const pts = SKILLS.paperBall.rewardPoints;
          p.score = Math.min(100, p.score + pts);
          this.paperBallProp = null;
          this.sound.playNeighborDone();
          this._spawnFloatingText(p.seatX, p.seatY - 30, `✈️ +${pts} 紙條答案！`, '#2563eb', 22, 1.4);
          this._spawnSparkles(p.seatX, p.seatY - 12, '#60a5fa', 6);
          this.showToast(`紙團安全傳回！獲得 +${pts} 分！`, false, 2.0);
        }
      }

      this._updatePlayerAction(dt);

      if (p.score >= 100) {
        p.score = 100;
        this._triggerVictory();
        return;
      }

      this._updateDetection(dt);

      // Heartbeat SFX when danger high
      if (this._getMaxSuspicion() > 55) {
        this.sound.playHeartbeat((this._getMaxSuspicion() - 55) / 45);
      }

      this.particles = this.particles.filter((pt) => pt.update(dt));
      this.soundWaves = this.soundWaves.filter((sw) => sw.update(dt));
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.update(dt));
    }

    _updateEvents(dt) {
      const msgs = this.events.update(dt, this.timeLeft);
      msgs.forEach((m) => {
        if (m === 'finalRush') {
          this.sound.playEvent('dean');
          this.podiumTeacher.say('「剩 20 秒！我要走下來盯人了！」', 2.6);
          this.showToast('🔥 最後 20 秒衝刺！抄速 +25%，講台老師走近盯場！', true, 3.0);
        } else if (m === 'start_dean') {
          this.sound.playEvent('dean');
          this.showToast('🕶️ 突發事件：教官從門口巡堂！', true, 2.6);
        } else if (m === 'start_broadcast') {
          this.sound.playEvent('broadcast');
          this.podiumTeacher.distractWithDecoy(90, 40, 4.5);
          this.podiumTeacher.say('「（聽學務處廣播中…）」', 2.8);
          this.showToast('📢 學務處廣播！講台老師分心 4.5 秒！', false, 2.6);
        } else if (m === 'start_blackout') {
          this.sound.playEvent('blackout');
          this.showToast('💡 停電了！老師視線減半，但來電前記得低頭！', false, 2.8);
        } else if (m === 'lightsBackOn') {
          this.sound.playEvent('lightsBackOn');
          if (this.player.action !== 'idle' && this.player.action !== 'skill_restroom') {
            this.podiumTeacher.suspicion = Math.min(92, this.podiumTeacher.suspicion + 35);
            this.podiumTeacher.say('「燈亮了還敢偷看？！」', 2.2);
            this.showToast('電來了沒低頭！講台老師懷疑度 +35%！', true, 2.4);
          } else {
            this.showToast('電來了！幸好你已低頭裝乖！', false, 1.8);
          }
        } else if (m === 'start_sneeze') {
          this.dom.sneezeQteBtn.classList.remove('hidden');
          this.showToast('🤧 快憋住噴嚏！(按 E 或點擊紅色按鈕)', true, 2.4);
        } else if (m === 'sneezed') {
          this.dom.sneezeQteBtn.classList.add('hidden');
          this.sound.playEvent('sneeze');
          this.soundWaves.push(new SoundWave(this.player.seatX, this.player.seatY, 260, 0.85));
          this._spawnFloatingText(this.player.seatX, this.player.seatY - 28, '哈啾！！', '#dc2626', 24, 1.3);
          this._getAllTeachers().forEach((t) => {
            if (t.isVisionActive()) {
              t.suspicion = Math.min(92, t.suspicion + 32);
              t.say && t.say('「同學你感冒嗎？」', 1.8);
            }
          });
          this.showToast('沒憋住噴嚏！超大聲「哈啾！」吸引老師注意！', true, 2.2);
        }
      });

      // Update event banner
      const ev = this.events.activeEvent;
      if (ev) {
        const labels = {
          dean: `🕶️ 教官巡堂中 ${Math.ceil(ev.timer)}s`,
          broadcast: `📢 廣播分心中 ${Math.ceil(ev.timer)}s`,
          blackout: `💡 停電暗黑中 ${Math.ceil(ev.timer)}s`,
          sneeze: `🤧 快憋住噴嚏！`
        };
        this.dom.eventBanner.textContent = labels[ev.type] || '';
        this.dom.eventBanner.classList.add('visible');
        if (ev.type === 'sneeze') {
          this.dom.sneezeQteFill.style.width = `${(this.events.sneezeTimer / this.events.sneezeDuration) * 100}%`;
        }
      } else if (this.events.finalRush) {
        this.dom.eventBanner.textContent = '🔥 最後衝刺！抄速 +25%';
        this.dom.eventBanner.classList.add('visible');
      } else {
        this.dom.eventBanner.classList.remove('visible');
      }
    }

    _updatePlayerAction(dt) {
      const p = this.player;
      const peekDir = p.getActivePeekDir();
      const rushMult = this.events.finalRush ? 1.25 : 1.0;

      if (peekDir) {
        const cm = this.classmates.find((c) => c.dirKey === peekDir);
        const cfg = DIRECTIONS[peekDir];
        const guardCfg = this.currentLevel.classmateGuard;
        const pCfg = cm ? PERSONALITIES[cm.personality] || PERSONALITIES.normal : PERSONALITIES.normal;

        if (cm && cm.isShielded()) {
          cm.annoyedPeekTime += dt;
          this.copyTextAccum += dt;
          if (this.copyTextAccum > 0.7) {
            this.copyTextAccum = 0;
            this._spawnFloatingText(cm.deskX, cm.deskY - 20, '遮住了！抄不到！', '#c92a2a', 17, 0.75);
          }
          if (cm.annoyedPeekTime >= guardCfg.tattleDelay * pCfg.tattleMult) {
            cm.annoyedPeekTime = 0;
            cm.refuseText = pickRandom(TATTLE_QUOTES);
            cm.refuseTextTimer = 2.4;
            this.sound.playTattle();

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
          const boost = (p.signalBuffTimer > 0 ? SKILLS.tapSignal.copyBoostMult : 1.0) * rushMult;
          const sleepMult = cm.isSleeping ? 0.75 : 1.0;
          const gain = Math.min(cm.remainingPoints, cfg.copyRate * boost * sleepMult * dt);
          cm.remainingPoints -= gain;
          p.score = Math.min(100, p.score + gain);

          if (this.events.blackout && gain > 0) {
            p.copiedInBlackout = true;
          }

          // Cross-checking clumsy classmate's traps!
          if (cm.personality === 'clumsy' && !p.crossChecked) {
            p.clumsyTrapAccum += gain;
            if (p.clumsyTrapAccum >= 5) {
              p.clumsyTrapAccum = 0;
              if (Math.random() < PERSONALITIES.clumsy.trapChance) {
                p.score = Math.max(0, p.score - 3);
                this._spawnFloatingText(cm.deskX, cm.deskY - 26, '🤪 抄錯 -3分!', '#d97706', 18, 1.2);
                this.showToast('豬隊友寫錯啦！-3 分（去抄別位或按敲桌核對）', true, 2.0);
              }
            }
          } else if (cm.personality !== 'clumsy') {
            p.nonClumsyCopied += gain;
            if (!p.crossChecked && p.nonClumsyCopied >= 8) {
              p.crossChecked = true;
              this.showToast('✓ 已交叉核對答案，豬隊友不會再害你扣分！', false, 1.8);
            }
          }

          // Sleeping or candy-bribed classmates do NOT build guard meter
          if (!cm.isSleeping && cm.lookoutTimer <= 0) {
            const gRate =
              (cm.isGenius ? guardCfg.geniusRate : guardCfg.rate) *
              pCfg.guardMult *
              (p.signalBuffTimer > 0 ? 0.35 : 1.0);
            cm.guardMeter = Math.min(100, cm.guardMeter + gRate * dt);
          }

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
            cm.activateShield(Math.max(2.5, guardCfg.shieldDuration + pCfg.shieldAdd), pickRandom(REFUSE_QUOTES));
            p.shieldsTriggeredThisLevel++;
            this.sound.playRefuse();
            this._spawnFloatingText(cm.deskX, cm.deskY - 30, '不給抄！', '#dc2626', 21, 1.35);
            this.showToast(`${cfg.label} 把考卷遮起來了！快換方向或賄賂/敲桌！`, true, 2.4);
          }
        } else if (cm && cm.remainingPoints <= 0) {
          this.copyTextAccum += dt;
          if (this.copyTextAccum > 0.75) {
            this.copyTextAccum = 0;
            this._spawnFloatingText(cm.deskX, cm.deskY - 18, '已抄完!', '#6b7280', 17, 0.7);
          }
        }
        return;
      }

      if (p.action === 'skill_cheatSheet' || p.action === 'skill_binoculars' || p.action === 'skill_corrTape') {
        const key = p.action.slice(6);
        const st = p.skillStates[key];
        const cfg = SKILLS[key];
        st.activeTimer -= dt;
        const gain = cfg.pointsPerSec * rushMult * dt;
        p.score = Math.min(100, p.score + gain);
        this.skillTextAccum += gain;
        this.sound.playWriteTick();
        if (this.skillTextAccum >= 1) {
          const shown = Math.floor(this.skillTextAccum);
          this.skillTextAccum -= shown;
          const fx = key === 'binoculars' ? p.binoTargetX : p.seatX;
          const fy = key === 'binoculars' ? p.binoTargetY - 18 : p.seatY - 24;
          const col = key === 'binoculars' ? '#2b59c3' : key === 'corrTape' ? '#0f766e' : '#1f7a8c';
          this._spawnFloatingText(fx, fy, `+${shown}`, col, 18, 0.85);
          this._spawnSparkles(fx, fy + 8, '#6ed3cf', 2);
        }
        if (st.activeTimer <= 0) {
          p.action = 'idle';
          p.corrTapeDir = null;
          this.showToast(`${cfg.name}收起來了！`, false, 1.2);
        }
        return;
      }

      if (p.action === 'skill_restroom') {
        const cfg = SKILLS.restroom;
        p.restroomTimer += dt;
        const path = LAYOUT.restroomPath;

        if (p.restroomTimer <= cfg.walkOutTime) {
          p.restroomPhase = 'toDoor';
          const pos = this._samplePath(path, p.restroomTimer / cfg.walkOutTime);
          p.x = pos.x;
          p.y = pos.y;
        } else if (p.restroomTimer <= cfg.walkOutTime + cfg.studyTime) {
          p.restroomPhase = 'studying';
          const end = path[path.length - 1];
          p.x = end.x - 16;
          p.y = end.y;
          const u = (p.restroomTimer - cfg.walkOutTime) / cfg.studyTime;
          const delta = Math.max(0, u * cfg.totalPoints - p.restroomAwarded);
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
      const rangeMult = this.events.blackout ? 0.55 : 1.0;
      const hasLookout = this.classmates.some((c) => c.lookoutTimer > 0);
      const lookoutMult = hasLookout ? SKILLS.candy.suspicionReduce : 1.0;

      const checkTeacher = (teacher, isPodium) => {
        if (p.isInvulnerable() || !isRisky || !teacher.isVisionActive()) {
          const decayRate = teacher.isVisionActive() && !p.isInvulnerable() ? 14 : 22;
          teacher.suspicion = Math.max(0, teacher.suspicion - decayRate * dt);
          // Narrow Escape check!
          if (
            p.action === 'idle' &&
            teacher.peakSuspicion >= 80 &&
            teacher.suspicion <= 25 &&
            p.dodgeCooldown <= 0
          ) {
            teacher.peakSuspicion = 0;
            p.dodgeCooldown = 6.0;
            p.narrowDodges++;
            p.hp = Math.min(p.maxHp, p.hp + 8);
            p.score = Math.min(100, p.score + 3);
            p.sighTimer = 1.6;
            this.achievements.recordDodge();
            this.sound.playDodge();
            this._spawnFloatingText(p.seatX, p.seatY - 34, '⚡ 極限閃避 +8HP +3分!', '#0284c7', 19, 1.5);
            this.showToast('⚡ 極限閃避！千鈞一髮躲過抓包 +8 HP / +3 分！', false, 2.0);
            if (p.narrowDodges >= 2) this._unlockAchievement('dodger');
          }
          return false;
        }

        const dx = p.seatX - teacher.x;
        const dy = p.seatY - teacher.y;
        const dist = Math.hypot(dx, dy);
        const effRange = teacher.coneRange * rangeMult;
        const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - teacher.facingAngle));

        if (dist <= effRange && angleDiff <= teacher.coneHalfAngle + extraAngle) {
          let mult = 1.0;
          if (p.action.startsWith('peek_')) {
            mult = DIRECTIONS[p.action.slice(5)].suspicionMult;
            if (p.signalBuffTimer > 0) mult *= SKILLS.tapSignal.suspicionReduceMult;
          } else if (p.action === 'skill_cheatSheet') {
            mult = isPodium ? SKILLS.cheatSheet.podiumSuspMult : SKILLS.cheatSheet.aisleSuspMult;
          } else if (p.action === 'skill_binoculars') {
            mult = isPodium ? SKILLS.binoculars.podiumSuspMult : SKILLS.binoculars.aisleSuspMult;
          } else if (p.action === 'skill_eraserRetrieve') {
            mult = SKILLS.eraser.retrieveSuspMult;
          } else if (p.action === 'skill_corrTape') {
            mult = p.corrTapeUsesThisLevel <= 1 ? SKILLS.corrTape.firstSuspMult : SKILLS.corrTape.secondSuspMult;
          }

          if (mult > 0) {
            const proxFactor = 1 + Math.max(0, (effRange - dist) / effRange) * 0.55;
            teacher.suspicion = Math.min(
              100,
              teacher.suspicion + teacher.baseDetectRate * mult * lookoutMult * proxFactor * dt
            );
            teacher.peakSuspicion = Math.max(teacher.peakSuspicion || 0, teacher.suspicion);
            this.sound.playAlertTick(teacher.suspicion / 100);
          }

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
      if (this.events.dean && checkTeacher(this.events.dean, false)) return;
    }

    _applyDirectDamage(teacher, damage, customQuote) {
      const p = this.player;
      p.hp = Math.max(0, p.hp - damage);
      p.caughtCount++;
      p.graceTimer = 1.15;
      this.achievements.recordCatch();
      if (teacher && teacher.say) teacher.say(customQuote || pickRandom(CAUGHT_QUOTES), 2.3);
      this.sound.playCaught();
      this.shakeTime = 0.35;
      this.shakeMagnitude = 9;
      this.hitFlash = 1.0;
      this.dom.hpStatBox.classList.remove('hp-shake');
      void this.dom.hpStatBox.offsetWidth;
      this.dom.hpStatBox.classList.add('hp-shake');
      this._spawnFloatingText(p.seatX, p.seatY - 26, `-${damage} HP!`, '#dc2626', 26, 1.3);
      if (p.hp <= 0) this._triggerGameOver('hp');
    }

    _handleCaught(teacher) {
      const p = this.player;
      let damage = 30;
      if (p.action.startsWith('peek_')) damage = DIRECTIONS[p.action.slice(5)].catchDamage;
      else if (p.action === 'skill_cheatSheet') damage = SKILLS.cheatSheet.catchDamage;
      else if (p.action === 'skill_binoculars') damage = SKILLS.binoculars.catchDamage;
      else if (p.action === 'skill_corrTape') damage = SKILLS.corrTape.catchDamage;
      else if (p.action === 'skill_eraserRetrieve') {
        damage = SKILLS.eraser.catchDamage;
        this.eraserProp = null;
        p.retrieveDir = null;
        p.skillStates.eraser.cooldown = SKILLS.eraser.cooldown;
      }

      p.action = 'idle';
      p.corrTapeDir = null;
      p.skillStates.cheatSheet.activeTimer = 0;
      p.skillStates.binoculars.activeTimer = 0;
      p.skillStates.corrTape.activeTimer = 0;
      this.heldDirStack = [];
      this.pointerDir = null;

      this._getAllTeachers().forEach((t) => {
        t.suspicion = 0;
        t.peakSuspicion = 0;
      });

      this._applyDirectDamage(teacher, damage);
      if (p.hp > 0) this.showToast(`被抓包了！扣除 ${damage} HP`, true, 2.0);
    }

    _triggerVictory() {
      this.mode = 'victory';
      this.player.sunglasses = true;
      this.heldDirStack = [];
      this.pointerDir = null;
      this.dom.sneezeQteBtn.classList.add('hidden');
      this.sound.playWin();

      const p = this.player;
      const rank = p.hp >= 100 && p.caughtCount === 0 ? 'S' : p.hp >= 60 ? 'A' : 'B';
      this._saveProgress(this.currentLevel.id, rank);
      this.achievements.recordWin();

      if (rank === 'S' && p.caughtCount === 0) this._unlockAchievement('ninja');
      if (p.shieldsTriggeredThisLevel >= 4) this._unlockAchievement('goodguy');
      if (!p.usedRestroomThisLevel) this._unlockAchievement('bladder');
      if (p.copiedInBlackout) this._unlockAchievement('darkness');
      if (this.currentLevel.id === 5) this._unlockAchievement('master');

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
      this.gameOverReason = reason;
      this.heldDirStack = [];
      this.pointerDir = null;
      this.dom.sneezeQteBtn.classList.add('hidden');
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
      this.dom.hudTimerBox.classList.toggle('urgent', this.timeLeft <= 20 && this.mode === 'playing');

      // Direction buttons (pure graphic SVG icons + remaining bar)
      const activeDir = p.getActivePeekDir();
      Object.keys(DIRECTIONS).forEach((dirKey) => {
        const cm = this.classmates.find((c) => c.dirKey === dirKey);
        const pts = cm ? Math.max(0, cm.remainingPoints) : 0;
        const maxPts = cm && cm.maxPoints > 0 ? cm.maxPoints : 1;
        const pct = Math.min(100, (pts / maxPts) * 100);
        const isShielded = Boolean(cm && cm.isShielded());
        const btn = this.dom.dirBtns[dirKey];
        const meterEl = this.dom.dirMeters[dirKey];
        if (meterEl) meterEl.style.width = `${isShielded ? 100 : pct}%`;
        btn.classList.toggle('active', activeDir === dirKey);
        btn.classList.toggle('depleted', pts <= 0.05);
        btn.classList.toggle('shielded', isShielded && pts > 0.05);
      });

      // Dynamic skill cards from current loadout
      this.loadout.forEach((skillKey) => {
        const st = p.skillStates[skillKey];
        const cfg = SKILLS[skillKey];
        const card = this.dom.skillCards[skillKey];
        const usesEl = this.dom.skillUses[skillKey];
        const cdEl = this.dom.skillCd[skillKey];
        const badgeEl = this.dom.skillBadges[skillKey];
        if (!card || !st || !cfg) return;

        const isActive =
          (skillKey === 'cheatSheet' && p.action === 'skill_cheatSheet') ||
          (skillKey === 'binoculars' && p.action === 'skill_binoculars') ||
          (skillKey === 'restroom' && p.action === 'skill_restroom') ||
          (skillKey === 'corrTape' && p.action === 'skill_corrTape') ||
          (skillKey === 'tapSignal' && p.signalBuffTimer > 0) ||
          (skillKey === 'paperBall' && Boolean(this.paperBallProp));

        const isEraserReady =
          skillKey === 'eraser' && this.eraserProp && this.eraserProp.state === 'heldByClassmate';
        const isEraserWaiting =
          skillKey === 'eraser' &&
          this.eraserProp &&
          (this.eraserProp.state === 'flying' ||
            this.eraserProp.state === 'onGround' ||
            this.eraserProp.state === 'retrieving');

        usesEl.textContent = st.usesLeft;
        usesEl.classList.toggle('empty', st.usesLeft <= 0 && !isEraserReady);
        cdEl.style.height = `${st.cooldown > 0 && !isActive && !isEraserReady ? (st.cooldown / cfg.cooldown) * 100 : 0}%`;

        card.classList.toggle('active-skill', isActive || isEraserWaiting);
        card.classList.toggle('ready-retrieve', Boolean(isEraserReady));

        if (badgeEl) {
          if (skillKey === 'cheatSheet' && p.action === 'skill_cheatSheet') badgeEl.textContent = `收起 ${Math.ceil(st.activeTimer)}s`;
          else if (skillKey === 'binoculars' && p.action === 'skill_binoculars') badgeEl.textContent = `收起 ${Math.ceil(st.activeTimer)}s`;
          else if (skillKey === 'corrTape' && p.action === 'skill_corrTape') badgeEl.textContent = `掩護 ${Math.ceil(st.activeTimer)}s`;
          else if (skillKey === 'restroom' && p.action === 'skill_restroom') {
            const total = SKILLS.restroom.walkOutTime + SKILLS.restroom.studyTime + SKILLS.restroom.walkBackTime;
            badgeEl.textContent = `背書 ${Math.max(1, Math.ceil(total - p.restroomTimer))}s`;
          } else if (skillKey === 'eraser') {
            badgeEl.textContent = isEraserReady
              ? `要回 ${Math.ceil(this.eraserProp.holdRemaining)}s`
              : isEraserWaiting && this.eraserProp.state === 'retrieving'
              ? '要回中…'
              : '等同學撿起';
          } else if (skillKey === 'tapSignal' && p.signalBuffTimer > 0) {
            badgeEl.textContent = `加速 ${Math.ceil(p.signalBuffTimer)}s`;
          } else if (skillKey === 'paperBall' && this.paperBallProp) {
            badgeEl.textContent = '傳遞中…';
          }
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
        dean: this.events.dean,
        blackout: this.events.blackout,
        blackoutWarning: this.events.blackoutWarning,
        finalRush: this.events.finalRush,
        floatingTexts: this.floatingTexts,
        particles: this.particles,
        soundWaves: this.soundWaves,
        eraserProp: this.eraserProp,
        candyProp: this.candyProp,
        paperBallProp: this.paperBallProp,
        hoverDir: this.hoverDir,
        currentExtraAngle: this._getCurrentExtraAngle(),
        maxSuspicion: this._getMaxSuspicion(),
        shakeTime: this.shakeTime,
        shakeMagnitude: this.shakeMagnitude,
        hitFlash: this.hitFlash,
        cameraFlash: this.cameraFlash,
        isGameOverByHp: this.mode === 'gameover' && this.gameOverReason === 'hp',
        time: this.elapsedTime
      };
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.CheatGame.instance = new GameController();
  });
})();
