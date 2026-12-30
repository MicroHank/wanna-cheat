(function () {
  window.CheatGame = window.CheatGame || {};
  const { normalizeAngle } = window.CheatGame.Entities;

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  class CandyProp {
    constructor(startX, startY, targetClassmate, cfg) {
      this.startX = startX;
      this.startY = startY;
      this.targetClassmate = targetClassmate;
      this.cfg = cfg;
      this.t = 0;
      this.x = startX;
      this.y = startY;
      this.done = false;
    }

    update(dt) {
      if (this.done) return null;
      this.t += dt / this.cfg.flyDuration;
      if (this.t >= 1) {
        this.t = 1;
        this.x = this.targetClassmate.deskX;
        this.y = this.targetClassmate.deskY;
        this.done = true;
        return 'arrived';
      }
      const arc = Math.sin(this.t * Math.PI) * 52;
      this.x = this.startX + (this.targetClassmate.deskX - this.startX) * this.t;
      this.y = this.startY + (this.targetClassmate.deskY - this.startY) * this.t - arc;
      return null;
    }
  }

  class PaperBallProp {
    constructor(startX, startY, targetClassmate, cfg) {
      this.startX = startX;
      this.startY = startY;
      this.targetClassmate = targetClassmate;
      this.cfg = cfg;
      this.state = 'flyingOut'; // flyingOut | writing | flyingBack | done
      this.timer = 0;
      this.x = startX;
      this.y = startY;
      this.interceptedBy = null;
    }

    update(dt, teachers, effectiveRangeFn) {
      if (this.state === 'done') return null;

      if (this.state === 'flyingOut') {
        this.timer += dt;
        const u = Math.min(1, this.timer / this.cfg.flyOutTime);
        const arc = Math.sin(u * Math.PI) * 44;
        this.x = this.startX + (this.targetClassmate.deskX - this.startX) * u;
        this.y = this.startY + (this.targetClassmate.deskY - this.startY) * u - arc;

        const catcher = this._checkIntercept(teachers, effectiveRangeFn);
        if (catcher) {
          this.state = 'done';
          this.interceptedBy = catcher;
          return 'intercepted';
        }
        if (u >= 1) {
          this.state = 'writing';
          this.timer = 0;
          this.x = this.targetClassmate.deskX;
          this.y = this.targetClassmate.deskY;
          return 'reachedGenius';
        }
        return null;
      }

      if (this.state === 'writing') {
        this.timer += dt;
        this.x = this.targetClassmate.deskX;
        this.y = this.targetClassmate.deskY;
        if (this.timer >= this.cfg.writeTime) {
          this.state = 'flyingBack';
          this.timer = 0;
          return 'sentBack';
        }
        return null;
      }

      if (this.state === 'flyingBack') {
        this.timer += dt;
        const u = Math.min(1, this.timer / this.cfg.flyBackTime);
        const arc = Math.sin(u * Math.PI) * 44;
        this.x = this.targetClassmate.deskX + (this.startX - this.targetClassmate.deskX) * u;
        this.y = this.targetClassmate.deskY + (this.startY - this.targetClassmate.deskY) * u - arc;

        const catcher = this._checkIntercept(teachers, effectiveRangeFn);
        if (catcher) {
          this.state = 'done';
          this.interceptedBy = catcher;
          return 'intercepted';
        }
        if (u >= 1) {
          this.state = 'done';
          return 'returned';
        }
        return null;
      }

      return null;
    }

    _checkIntercept(teachers, effectiveRangeFn) {
      for (const t of teachers) {
        if (!t || !t.isVisionActive()) continue;
        const dx = this.x - t.x;
        const dy = this.y - t.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= this.cfg.interceptRadius) return t;
        const range = effectiveRangeFn ? effectiveRangeFn(t) : t.coneRange;
        if (dist <= range) {
          const ang = Math.atan2(dy, dx);
          const diff = Math.abs(normalizeAngle(ang - t.facingAngle));
          if (diff <= t.coneHalfAngle * 0.72) return t;
        }
      }
      return null;
    }
  }

  class EventManager {
    constructor() {
      this.reset();
    }

    reset() {
      this.nextEventTimer = randRange(13, 17);
      this.lastType = null;
      this.activeEvent = null; // { type, timer, duration, ... }
      this.dean = null;
      this.blackout = false;
      this.blackoutWarning = false;
      this.sneezeActive = false;
      this.sneezeTimer = 0;
      this.sneezeDuration = 2.6;
      this.finalRush = false;
    }

    suppressSneeze() {
      if (!this.sneezeActive) return false;
      this.sneezeActive = false;
      this.sneezeTimer = 0;
      this.activeEvent = null;
      return true;
    }

    startEvent(type) {
      this.lastType = type;
      if (type === 'dean') {
        this.activeEvent = { type: 'dean', timer: 5.5, duration: 5.5 };
        this.dean = {
          x: 592,
          y: 163,
          facingAngle: Math.PI * 0.78,
          coneRange: 440,
          coneHalfAngle: 0.34,
          sweepPhase: 0,
          suspicion: 0,
          baseDetectRate: 76,
          speechText: '「教官巡堂！都老實點！」',
          isVisionActive() {
            return true;
          }
        };
      } else if (type === 'broadcast') {
        this.activeEvent = { type: 'broadcast', timer: 4.5, duration: 4.5 };
      } else if (type === 'blackout') {
        this.blackout = true;
        this.blackoutWarning = false;
        this.activeEvent = { type: 'blackout', timer: 4.5, duration: 4.5 };
      } else if (type === 'sneeze') {
        this.sneezeActive = true;
        this.sneezeTimer = this.sneezeDuration;
        this.activeEvent = { type: 'sneeze', timer: this.sneezeDuration, duration: this.sneezeDuration };
      }
      return type;
    }

    update(dt, timeLeft) {
      const events = [];

      // Final 20s adrenaline rush
      if (!this.finalRush && timeLeft <= 20 && timeLeft > 0) {
        this.finalRush = true;
        events.push('finalRush');
      }

      // Active event tick
      if (this.activeEvent) {
        const ev = this.activeEvent;
        ev.timer -= dt;

        if (ev.type === 'dean' && this.dean) {
          this.dean.sweepPhase += dt * 1.35;
          // Sweep across center classroom from doorway
          this.dean.facingAngle = Math.PI * 0.72 + Math.sin(this.dean.sweepPhase) * 0.42;
        } else if (ev.type === 'blackout') {
          this.blackoutWarning = ev.timer <= 1.1;
        } else if (ev.type === 'sneeze') {
          this.sneezeTimer = Math.max(0, ev.timer);
        }

        if (ev.timer <= 0) {
          const endedType = ev.type;
          this.activeEvent = null;
          if (endedType === 'dean') {
            this.dean = null;
            events.push('deanEnded');
          } else if (endedType === 'blackout') {
            this.blackout = false;
            this.blackoutWarning = false;
            events.push('lightsBackOn');
          } else if (endedType === 'sneeze' && this.sneezeActive) {
            this.sneezeActive = false;
            this.sneezeTimer = 0;
            events.push('sneezed');
          } else if (endedType === 'broadcast') {
            events.push('broadcastEnded');
          }
        }
        return events;
      }

      // Schedule next random event if not already running one
      this.nextEventTimer -= dt;
      if (this.nextEventTimer <= 0 && timeLeft > 8) {
        this.nextEventTimer = randRange(16, 22);
        const pool = ['dean', 'broadcast', 'blackout', 'sneeze'].filter((t) => t !== this.lastType);
        const pick = pool[Math.floor(Math.random() * pool.length)];
        this.startEvent(pick);
        events.push('start_' + pick);
      }

      return events;
    }
  }

  const ACHIEVEMENTS_LIST = [
    { id: 'ninja', icon: '🥷', name: '考場忍者', desc: '0 次被抓、以 S 評價通關任一關' },
    { id: 'vip', icon: '🏫', name: '教官室 VIP', desc: '累計被老師抓包 10 次' },
    { id: 'goodguy', icon: '🙅', name: '好人卡收集者', desc: '單場觸發同學遮卷 4 次仍過關' },
    { id: 'bladder', icon: '💧', name: '憋尿大師', desc: '沒用「假裝上廁所」通關' },
    { id: 'dodger', icon: '⚡', name: '極限閃避王', desc: '單場完成 2 次極限閃避' },
    { id: 'gambler', icon: '📸', name: '賭神降臨', desc: '手機偷拍成功且沒響起快門聲' },
    { id: 'darkness', icon: '🌙', name: '暗夜抄王', desc: '停電期間成功偷抄到分數' },
    { id: 'master', icon: '👑', name: '考場傳說', desc: '通關第 5 關聯考魔鬼考場' }
  ];

  const ACH_STORAGE_KEY = 'cheat_game_achievements_v1';

  class AchievementManager {
    constructor() {
      this.list = ACHIEVEMENTS_LIST;
      this.data = this._load();
    }

    _load() {
      try {
        const raw = localStorage.getItem(ACH_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            unlocked: parsed.unlocked || {},
            totalCaught: parsed.totalCaught || 0,
            totalDodges: parsed.totalDodges || 0,
            totalWins: parsed.totalWins || 0
          };
        }
      } catch (e) {}
      return { unlocked: {}, totalCaught: 0, totalDodges: 0, totalWins: 0 };
    }

    _save() {
      try {
        localStorage.setItem(ACH_STORAGE_KEY, JSON.stringify(this.data));
      } catch (e) {}
    }

    isUnlocked(id) {
      return Boolean(this.data.unlocked[id]);
    }

    unlock(id) {
      if (this.data.unlocked[id]) return null;
      const item = this.list.find((a) => a.id === id);
      if (!item) return null;
      this.data.unlocked[id] = Date.now();
      this._save();
      return item;
    }

    recordCatch() {
      this.data.totalCaught++;
      this._save();
      if (this.data.totalCaught >= 10) {
        return this.unlock('vip');
      }
      return null;
    }

    recordDodge() {
      this.data.totalDodges++;
      this._save();
    }

    recordWin() {
      this.data.totalWins++;
      this._save();
    }

    getUnlockedCount() {
      return Object.keys(this.data.unlocked).length;
    }
  }

  window.CheatGame.Systems = {
    CandyProp,
    PaperBallProp,
    EventManager,
    AchievementManager,
    ACHIEVEMENTS_LIST
  };
})();
