(function () {
  window.CheatGame = window.CheatGame || {};
  const { LAYOUT, SKILLS, PATROL_PATHS, PERSONALITIES } = window.CheatGame.CONFIG;

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  class Player {
    constructor() {
      this.seatX = LAYOUT.deskCols[LAYOUT.playerCol];
      this.seatY = LAYOUT.deskRows[LAYOUT.playerRow] + LAYOUT.studentOffsetY;
      this.reset();
    }

    reset() {
      this.x = this.seatX;
      this.y = this.seatY;
      this.hp = 100;
      this.maxHp = 100;
      this.score = 0;
      this.action = 'idle'; // idle | peek_left | peek_right | peek_front | peek_back | skill_cheatSheet | skill_binoculars | skill_restroom
      this.leanProgress = 0;
      this.leanDir = null;
      this.graceTimer = 0;
      this.caughtCount = 0;
      this.writePhase = 0;
      this.restroomTimer = 0;
      this.restroomPhase = 'none'; // toDoor | studying | toSeat
      this.restroomAwarded = 0;
      this.retrieveDir = null;
      this.signalBuffTimer = 0;
      this.corrTapeUsesThisLevel = 0;
      this.corrTapeDir = null;
      this.sighTimer = 0;
      this.sweatPhase = 0;
      this.sunglasses = false;
      this.crossChecked = false;
      this.nonClumsyCopied = 0;
      this.clumsyTrapAccum = 0;
      this.dodgeCooldown = 0;
      this.narrowDodges = 0;
      this.shieldsTriggeredThisLevel = 0;
      this.usedRestroomThisLevel = false;
      this.copiedInBlackout = false;
      this.skillStates = {};
      Object.keys(SKILLS).forEach((k) => {
        this.skillStates[k] = { usesLeft: SKILLS[k].maxUses, cooldown: 0, activeTimer: 0 };
      });
      this.binoTargetX = LAYOUT.deskCols[0];
      this.binoTargetY = LAYOUT.deskRows[0];
    }

    isInvulnerable() {
      return this.graceTimer > 0 || this.action === 'skill_restroom';
    }

    getActivePeekDir() {
      if (this.action.startsWith('peek_')) {
        return this.action.slice(5);
      }
      return null;
    }

    update(dt) {
      if (this.graceTimer > 0) {
        this.graceTimer = Math.max(0, this.graceTimer - dt);
      }
      if (this.signalBuffTimer > 0) {
        this.signalBuffTimer = Math.max(0, this.signalBuffTimer - dt);
      }
      if (this.sighTimer > 0) {
        this.sighTimer = Math.max(0, this.sighTimer - dt);
      }
      if (this.dodgeCooldown > 0) {
        this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
      }
      this.sweatPhase += dt * 7;

      // Skill cooldowns
      Object.keys(this.skillStates).forEach((key) => {
        const st = this.skillStates[key];
        if (st.cooldown > 0) {
          st.cooldown = Math.max(0, st.cooldown - dt);
        }
      });

      this.writePhase += dt * (this.action === 'idle' ? 6 : 12);

      // Lean animation
      const peekDir = this.getActivePeekDir();
      if (peekDir) {
        this.leanDir = peekDir;
        this.leanProgress = Math.min(1, this.leanProgress + dt * 7.5);
      } else if (this.action === 'skill_eraserRetrieve' && this.retrieveDir) {
        this.leanDir = this.retrieveDir;
        this.leanProgress = Math.min(1, this.leanProgress + dt * 7.5);
      } else if (this.action === 'skill_corrTape' && this.corrTapeDir) {
        this.leanDir = this.corrTapeDir;
        this.leanProgress = Math.min(1, this.leanProgress + dt * 7.5);
      } else {
        this.leanProgress = Math.max(0, this.leanProgress - dt * 8.5);
        if (this.leanProgress === 0) {
          this.leanDir = null;
        }
      }
    }
  }

  class Classmate {
    constructor(col, row, opts = {}) {
      this.col = col;
      this.row = row;
      this.deskX = LAYOUT.deskCols[col];
      this.deskY = LAYOUT.deskRows[row];
      this.x = this.deskX;
      this.y = this.deskY + LAYOUT.studentOffsetY;
      this.dirKey = opts.dirKey || null;
      this.maxPoints = opts.points || 0;
      this.remainingPoints = opts.points || 0;
      this.isGenius = Boolean(opts.isGenius);
      this.hairColor = opts.hairColor || '#322923';
      this.shirtColor = opts.shirtColor || '#5e81ac';
      this.writePhase = Math.random() * Math.PI * 2;
      this.notifiedEmpty = false;
      this.label = opts.label || '';
      this.decoyTimer = 0;
      this.decoyText = '';
      this.paperTiltTimer = 0;
      this.signalText = '';
      this.signalTextTimer = 0;
      this.guardMeter = 0;
      this.shieldTimer = 0;
      this.shieldMax = 4.0;
      this.annoyedPeekTime = 0;
      this.refuseText = '';
      this.refuseTextTimer = 0;
      this.personality = opts.personality || 'normal';
      this.isSleeping = false;
      this.sleepStateTimer =
        this.personality === 'sleepy'
          ? randRange(PERSONALITIES.sleepy.awakeRange[0], PERSONALITIES.sleepy.awakeRange[1])
          : 0;
      this.snoredThisNap = false;
      this.lookoutTimer = 0;
      this.lookoutWarnCooldown = 0;
      this.buddyWarnCooldown = 0;
    }

    isAdjacent() {
      return this.dirKey !== null;
    }

    isShielded() {
      return this.shieldTimer > 0;
    }

    activateShield(duration, text) {
      this.shieldTimer = duration;
      this.shieldMax = duration;
      this.guardMeter = 0;
      this.annoyedPeekTime = 0;
      this.paperTiltTimer = 0;
      this.refuseText = text || '';
      this.refuseTextTimer = 2.4;
    }

    clearShield() {
      this.shieldTimer = 0;
      this.guardMeter = 0;
      this.annoyedPeekTime = 0;
      this.refuseText = '';
      this.refuseTextTimer = 0;
    }

    update(dt) {
      this.writePhase += dt * (this.isGenius ? 9 : 4.8);
      if (this.decoyTimer > 0) {
        this.decoyTimer = Math.max(0, this.decoyTimer - dt);
        if (this.decoyTimer === 0) this.decoyText = '';
      }
      if (this.paperTiltTimer > 0) {
        this.paperTiltTimer = Math.max(0, this.paperTiltTimer - dt);
      }
      if (this.signalTextTimer > 0) {
        this.signalTextTimer = Math.max(0, this.signalTextTimer - dt);
        if (this.signalTextTimer === 0) this.signalText = '';
      }
      if (this.shieldTimer > 0) {
        this.shieldTimer = Math.max(0, this.shieldTimer - dt);
        if (this.shieldTimer === 0) {
          this.annoyedPeekTime = 0;
        }
      }
      if (this.refuseTextTimer > 0) {
        this.refuseTextTimer = Math.max(0, this.refuseTextTimer - dt);
        if (this.refuseTextTimer === 0) this.refuseText = '';
      }
      if (this.lookoutTimer > 0) {
        this.lookoutTimer = Math.max(0, this.lookoutTimer - dt);
      }
      if (this.lookoutWarnCooldown > 0) {
        this.lookoutWarnCooldown = Math.max(0, this.lookoutWarnCooldown - dt);
      }
      if (this.buddyWarnCooldown > 0) {
        this.buddyWarnCooldown = Math.max(0, this.buddyWarnCooldown - dt);
      }

      if (this.personality === 'sleepy' && this.remainingPoints > 0) {
        this.sleepStateTimer -= dt;
        if (!this.isSleeping && this.sleepStateTimer <= 0) {
          this.isSleeping = true;
          this.snoredThisNap = false;
          this.clearShield();
          this.sleepStateTimer = randRange(
            PERSONALITIES.sleepy.sleepRange[0],
            PERSONALITIES.sleepy.sleepRange[1]
          );
          return 'fellAsleep';
        } else if (this.isSleeping) {
          if (!this.snoredThisNap && this.sleepStateTimer < 2.8) {
            this.snoredThisNap = true;
            return 'snore';
          }
          if (this.sleepStateTimer <= 0) {
            this.isSleeping = false;
            this.sleepStateTimer = randRange(
              PERSONALITIES.sleepy.awakeRange[0],
              PERSONALITIES.sleepy.awakeRange[1]
            );
            return 'wokeUp';
          }
        }
      }
      return null;
    }
  }

  class PodiumTeacher {
    constructor(cfg) {
      this.cfg = cfg;
      this.x = LAYOUT.podium.cx;
      this.baseY = LAYOUT.podium.cy + 12;
      this.y = this.baseY;
      this.coneRange = cfg.coneRange;
      this.coneHalfAngle = cfg.coneHalfAngle;
      this.baseDetectRate = cfg.baseDetectRate;
      this.facingAngle = -Math.PI / 2; // Starts looking at chalkboard
      this.targetAngle = -Math.PI / 2;
      this.state = 'distracted'; // distracted | warning | scanning | staring | eraserDistracted
      this.stateTimer = randRange(cfg.distractedRange[0], cfg.distractedRange[1]);
      this.suspicion = 0;
      this.peakSuspicion = 0;
      this.speechText = '';
      this.speechTimer = 0;
      this.sweepPhase = Math.random() * Math.PI * 2;
      this.warningFlash = 0;
      this.prevState = 'distracted';
    }

    say(text, duration = 2.0) {
      this.speechText = text;
      this.speechTimer = duration;
    }

    distractWithEraser(eraserX, eraserY, duration) {
      this.prevState = this.state;
      this.state = 'eraserDistracted';
      this.stateTimer = duration;
      this.targetAngle = Math.atan2(eraserY - this.y, eraserX - this.x);
      this.suspicion = Math.max(0, this.suspicion - 35);
      this.say('「嗯？哪裡掉東西？」', 2.2);
    }

    distractWithDecoy(lookX, lookY, duration) {
      this.prevState = this.state;
      this.state = 'eraserDistracted';
      this.stateTimer = duration;
      this.targetAngle = Math.atan2(lookY - this.y, lookX - this.x);
      this.suspicion = Math.max(0, this.suspicion - 45);
      this.say('「這題印錯了？我確認一下…」', 2.4);
    }

    isVisionActive() {
      return this.state === 'scanning' || this.state === 'staring';
    }

    update(dt, finalRush = false) {
      if (this.speechTimer > 0) {
        this.speechTimer = Math.max(0, this.speechTimer - dt);
        if (this.speechTimer === 0) this.speechText = '';
      }

      // Final 20s rush: Podium Teacher steps down in front of desk and scans faster!
      const desiredY = finalRush ? 178 : this.baseY;
      this.y += (desiredY - this.y) * Math.min(1, dt * 2.6);

      this.stateTimer -= dt;

      if (this.state === 'eraserDistracted') {
        const diff = normalizeAngle(this.targetAngle - this.facingAngle);
        this.facingAngle += diff * Math.min(1, dt * 6);
        if (this.stateTimer <= 0) {
          this.state = 'distracted';
          this.stateTimer = randRange(1.4, 2.2);
        }
        return;
      }

      if (this.state === 'distracted') {
        // Slowly face chalkboard / look down at notes
        this.targetAngle = -Math.PI / 2 + Math.sin(performance.now() * 0.0012) * 0.28;
        const diff = normalizeAngle(this.targetAngle - this.facingAngle);
        this.facingAngle += diff * Math.min(1, dt * 4.5);
        if (this.stateTimer <= 0) {
          this.state = 'warning';
          this.stateTimer = this.cfg.warningTime;
          this.warningFlash = 0;
        }
      } else if (this.state === 'warning') {
        this.warningFlash += dt * 12;
        this.targetAngle = Math.PI / 2;
        const diff = normalizeAngle(this.targetAngle - this.facingAngle);
        this.facingAngle += diff * Math.min(1, dt * 3.8);
        if (this.stateTimer <= 0) {
          if (Math.random() < this.cfg.stareChance) {
            this.state = 'staring';
            this.stateTimer = randRange(1.8, 2.5);
            this.targetAngle = Math.PI / 2;
          } else {
            this.state = 'scanning';
            this.stateTimer = randRange(this.cfg.scanDuration[0], this.cfg.scanDuration[1]);
            this.sweepPhase = Math.random() * Math.PI * 2;
          }
        }
      } else if (this.state === 'scanning') {
        this.sweepPhase += dt * this.cfg.scanSpeed * (finalRush ? 1.22 : 1.0);
        // Sweep across classroom left to right
        this.targetAngle = Math.PI / 2 + Math.sin(this.sweepPhase) * 0.92;
        const diff = normalizeAngle(this.targetAngle - this.facingAngle);
        this.facingAngle += diff * Math.min(1, dt * 5.2);
        if (this.stateTimer <= 0) {
          this.state = 'distracted';
          this.stateTimer = randRange(this.cfg.distractedRange[0], this.cfg.distractedRange[1]);
        }
      } else if (this.state === 'staring') {
        // Focused center stare with subtle breathing
        this.targetAngle = Math.PI / 2 + Math.sin(performance.now() * 0.0025) * 0.09;
        const diff = normalizeAngle(this.targetAngle - this.facingAngle);
        this.facingAngle += diff * Math.min(1, dt * 6.5);
        if (this.stateTimer <= 0) {
          this.state = 'distracted';
          this.stateTimer = randRange(this.cfg.distractedRange[0], this.cfg.distractedRange[1]);
        }
      }
    }
  }

  class AisleTeacher {
    constructor(cfg, index = 0) {
      this.cfg = cfg;
      this.index = index;
      this.path = PATROL_PATHS[cfg.pathKey];
      this.dirSign = 1;
      this.waypointIdx = cfg.startIndex % this.path.length;
      const startPt = this.path[this.waypointIdx];
      this.x = startPt.x;
      this.y = startPt.y;
      this.nextIdx = (this.waypointIdx + this.dirSign + this.path.length) % this.path.length;
      this.speed = cfg.speed;
      this.coneRange = cfg.coneRange;
      this.coneHalfAngle = cfg.coneHalfAngle;
      this.baseDetectRate = cfg.baseDetectRate;
      const np = this.path[this.nextIdx];
      this.facingAngle = Math.atan2(np.y - this.y, np.x - this.x);
      this.targetAngle = this.facingAngle;
      this.state = 'patrol'; // patrol | pauseLook | eraserDistracted | walkToDecoy
      this.stateTimer = 0;
      this.suspicion = 0;
      this.peakSuspicion = 0;
      this.speechText = '';
      this.speechTimer = 0;
      this.walkPhase = Math.random() * Math.PI * 2;
      this.lastCheckY = -999;
      this.decoyRoute = [];
      this.decoyLookX = 0;
      this.decoyLookY = 0;
      this.decoyDuration = 0;
    }

    say(text, duration = 2.0) {
      this.speechText = text;
      this.speechTimer = duration;
    }

    distractWithEraser(eraserX, eraserY, duration) {
      this.state = 'eraserDistracted';
      this.stateTimer = duration;
      this.targetAngle = Math.atan2(eraserY - this.y, eraserX - this.x);
      this.suspicion = Math.max(0, this.suspicion - 40);
      this.say('「誰掉橡皮擦？」', 2.2);
    }

    distractWithDecoy(standX, standY, lookX, lookY, duration) {
      this.decoyLookX = lookX;
      this.decoyLookY = lookY;
      this.decoyDuration = duration;
      if (Math.abs(this.x - standX) < 15) {
        this.decoyRoute = [{ x: standX, y: standY }];
      } else {
        const corY = this.y < 465 ? 186 : 782;
        this.decoyRoute = [
          { x: this.x, y: corY },
          { x: standX, y: corY },
          { x: standX, y: standY }
        ];
      }
      this.state = 'walkToDecoy';
      this.suspicion = Math.max(0, this.suspicion - 50);
      this.say('「哪一題？我過去看看！」', 2.4);
    }

    isVisionActive() {
      return true;
    }

    update(dt) {
      if (this.speechTimer > 0) {
        this.speechTimer = Math.max(0, this.speechTimer - dt);
        if (this.speechTimer === 0) this.speechText = '';
      }

      if (this.state === 'walkToDecoy') {
        if (this.decoyRoute.length === 0) {
          this.state = 'eraserDistracted';
          this.stateTimer = this.decoyDuration;
          this.targetAngle = Math.atan2(this.decoyLookY - this.y, this.decoyLookX - this.x);
          this.say('「嗯～這題要看題意…」', 2.4);
          return;
        }
        const wp = this.decoyRoute[0];
        const dx = wp.x - this.x;
        const dy = wp.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 5) {
          this.x = wp.x;
          this.y = wp.y;
          this.decoyRoute.shift();
          if (this.decoyRoute.length === 0) {
            this.state = 'eraserDistracted';
            this.stateTimer = this.decoyDuration;
            this.targetAngle = Math.atan2(this.decoyLookY - this.y, this.decoyLookX - this.x);
            this.say('「嗯～這題要看題意…」', 2.4);
          }
        } else {
          const step = Math.min(dist, this.speed * 1.25 * dt);
          this.x += (dx / dist) * step;
          this.y += (dy / dist) * step;
          this.walkPhase += dt * 10;
          this.targetAngle = Math.atan2(dy, dx);
          const diff = normalizeAngle(this.targetAngle - this.facingAngle);
          this.facingAngle += diff * Math.min(1, dt * 8);
        }
        return;
      }

      if (this.state === 'eraserDistracted' || this.state === 'pauseLook') {
        const diff = normalizeAngle(this.targetAngle - this.facingAngle);
        this.facingAngle += diff * Math.min(1, dt * 6.5);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'patrol';
        }
        return;
      }

      // Patrol toward next waypoint
      const target = this.path[this.nextIdx];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 4) {
        this.x = target.x;
        this.y = target.y;
        this.waypointIdx = this.nextIdx;
        if (Math.random() < this.cfg.reverseChance) {
          this.dirSign *= -1;
        }
        this.nextIdx = (this.waypointIdx + this.dirSign + this.path.length) % this.path.length;
        this.lastCheckY = -999;

        // Slight chance to glance toward center of classroom at corners
        if (Math.random() < this.cfg.pauseChance * 0.7) {
          this.state = 'pauseLook';
          this.stateTimer = randRange(this.cfg.pauseDuration[0], this.cfg.pauseDuration[1]);
          this.targetAngle = Math.atan2(LAYOUT.deskRows[1] + 20 - this.y, LAYOUT.deskCols[1] - this.x);
        }
      } else {
        const step = Math.min(dist, this.speed * dt);
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
        this.walkPhase += dt * 8.5;
        this.targetAngle = Math.atan2(dy, dx);
        const diff = normalizeAngle(this.targetAngle - this.facingAngle);
        this.facingAngle += diff * Math.min(1, dt * 7);

        // When passing along inner aisles (y ~ 315, 480, 645), frequently turn & inspect!
        const inInnerAisle = Math.abs(this.x - 236) < 12 || Math.abs(this.x - 404) < 12;
        const atCheckSpot =
          Math.abs(this.y - 315) < 18 || Math.abs(this.y - 480) < 18 || Math.abs(this.y - 645) < 18;
        if (inInnerAisle && atCheckSpot && Math.abs(this.y - this.lastCheckY) > 120) {
          this.lastCheckY = this.y;
          if (Math.random() < this.cfg.pauseChance) {
            this.state = 'pauseLook';
            this.stateTimer = randRange(this.cfg.pauseDuration[0], this.cfg.pauseDuration[1]);
            this.targetAngle = Math.atan2(485 - this.y, 320 - this.x);
          }
        }
      }
    }
  }

  class FloatingText {
    constructor(x, y, text, color = '#1f8a4c', size = 16, life = 1.0) {
      this.x = x;
      this.y = y;
      this.text = text;
      this.color = color;
      this.size = size;
      this.life = life;
      this.maxLife = life;
      this.vy = -38;
    }

    update(dt) {
      this.y += this.vy * dt;
      this.vy *= 0.96;
      this.life -= dt;
      return this.life > 0;
    }
  }

  class Particle {
    constructor(x, y, color = '#f5b942', life = 0.55) {
      this.x = x;
      this.y = y;
      const a = Math.random() * Math.PI * 2;
      const sp = 28 + Math.random() * 55;
      this.vx = Math.cos(a) * sp;
      this.vy = Math.sin(a) * sp - 15;
      this.color = color;
      this.radius = 2.5 + Math.random() * 2.5;
      this.life = life;
      this.maxLife = life;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
      return this.life > 0;
    }
  }

  class EraserProp {
    constructor(startX, startY, targetClassmate, cfg) {
      this.cfg = cfg;
      this.targetClassmate = targetClassmate;
      this.startX = startX;
      this.startY = startY;
      // Land visibly beside the target classmate between player & classmate
      const dx = targetClassmate.deskX - startX;
      const dy = targetClassmate.deskY - startY;
      this.landX = startX + dx * 0.68;
      this.landY = startY + dy * 0.68;
      this.x = startX;
      this.y = startY;
      this.state = 'flying'; // flying | onGround | heldByClassmate | retrieving | done
      this.t = 0;
      this.timer = 0;
      this.holdRemaining = cfg.holdTimeout;
      this.retrieveProgress = 0;
      this.ripplePhase = 0;
    }

    startRetrieve() {
      if (this.state !== 'heldByClassmate') return false;
      this.state = 'retrieving';
      this.retrieveProgress = 0;
      return true;
    }

    update(dt, seatX, seatY) {
      if (this.state === 'flying') {
        this.t += dt / this.cfg.flyDuration;
        if (this.t >= 1) {
          this.t = 1;
          this.state = 'onGround';
          this.timer = 0;
          this.x = this.landX;
          this.y = this.landY;
          return 'landed';
        }
        const arc = Math.sin(this.t * Math.PI) * 58;
        this.x = this.startX + (this.landX - this.startX) * this.t;
        this.y = this.startY + (this.landY - this.startY) * this.t - arc;
        return null;
      }

      if (this.state === 'onGround') {
        this.ripplePhase += dt * 3.8;
        this.timer += dt;
        if (this.timer >= this.cfg.pickupDelay) {
          this.state = 'heldByClassmate';
          this.holdRemaining = this.cfg.holdTimeout;
          this.x = this.targetClassmate.deskX;
          this.y = this.targetClassmate.deskY + 4;
          return 'pickedUp';
        }
        return null;
      }

      if (this.state === 'heldByClassmate') {
        this.ripplePhase += dt * 3.2;
        this.x = this.targetClassmate.deskX;
        this.y = this.targetClassmate.deskY + 4;
        this.holdRemaining -= dt;
        if (this.holdRemaining <= 0) {
          this.holdRemaining = 0;
          this.state = 'done';
          return 'expired';
        }
        return null;
      }

      if (this.state === 'retrieving') {
        this.retrieveProgress += dt / this.cfg.retrieveDuration;
        if (this.retrieveProgress >= 1) {
          this.retrieveProgress = 1;
          this.x = seatX;
          this.y = seatY - 14;
          this.state = 'done';
          return 'retrieved';
        }
        const u = this.retrieveProgress;
        this.x = this.targetClassmate.deskX + (seatX - this.targetClassmate.deskX) * u;
        this.y = this.targetClassmate.deskY + 4 + (seatY - 14 - (this.targetClassmate.deskY + 4)) * u;
        return null;
      }

      return null;
    }
  }

  class SoundWave {
    constructor(x, y, maxR = 230, life = 0.75) {
      this.x = x;
      this.y = y;
      this.r = 12;
      this.maxR = maxR;
      this.life = life;
      this.maxLife = life;
    }

    update(dt) {
      this.life -= dt;
      const p = 1 - Math.max(0, this.life / this.maxLife);
      this.r = 12 + (this.maxR - 12) * p;
      return this.life > 0;
    }
  }

  window.CheatGame.Entities = {
    Player,
    Classmate,
    PodiumTeacher,
    AisleTeacher,
    FloatingText,
    Particle,
    EraserProp,
    SoundWave,
    normalizeAngle
  };
})();
