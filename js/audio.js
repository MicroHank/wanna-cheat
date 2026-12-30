(function () {
  window.CheatGame = window.CheatGame || {};

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastWriteTick = 0;
      this.lastAlertTick = 0;
      this.lastHeartbeat = 0;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _playTone(freq, endFreq, duration, type = 'sine', volume = 0.12, delay = 0) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playClick() {
      this.init();
      this._playTone(540, 680, 0.06, 'triangle', 0.08);
    }

    playWriteTick() {
      if (this.muted || !this.ctx) return;
      const nowMs = performance.now();
      if (nowMs - this.lastWriteTick < 160) return;
      this.lastWriteTick = nowMs;
      const base = 900 + Math.random() * 450;
      this._playTone(base, base * 0.72, 0.035, 'triangle', 0.03);
    }

    playAlertTick(intensity) {
      if (this.muted || !this.ctx) return;
      const nowMs = performance.now();
      const interval = Math.max(95, 290 - intensity * 190);
      if (nowMs - this.lastAlertTick < interval) return;
      this.lastAlertTick = nowMs;
      const freq = 340 + intensity * 480;
      this._playTone(freq, freq * 1.12, 0.065, 'square', 0.045 + intensity * 0.035);
    }

    playCaught() {
      this.init();
      this._playTone(210, 95, 0.28, 'sawtooth', 0.16);
      this._playTone(145, 70, 0.34, 'square', 0.12, 0.05);
      this._playTone(620, 280, 0.12, 'triangle', 0.08, 0.02);
    }

    playSkill(skillKey) {
      this.init();
      if (skillKey === 'cheatSheet') {
        this._playTone(760, 1080, 0.08, 'triangle', 0.08);
        this._playTone(1120, 880, 0.09, 'sine', 0.06, 0.07);
      } else if (skillKey === 'binoculars') {
        this._playTone(420, 740, 0.12, 'sine', 0.09);
        this._playTone(740, 920, 0.14, 'triangle', 0.08, 0.1);
      } else if (skillKey === 'restroom') {
        this._playTone(280, 390, 0.12, 'sine', 0.09);
        this._playTone(460, 580, 0.12, 'sine', 0.08, 0.12);
        this._playTone(640, 520, 0.16, 'triangle', 0.07, 0.25);
      } else if (skillKey === 'eraser') {
        this._playTone(580, 220, 0.16, 'sine', 0.1);
        this._playTone(300, 170, 0.09, 'triangle', 0.09, 0.18);
        this._playTone(240, 150, 0.07, 'triangle', 0.06, 0.28);
      } else if (skillKey === 'decoy') {
        this._playTone(440, 660, 0.11, 'triangle', 0.09);
        this._playTone(660, 880, 0.15, 'sine', 0.09, 0.1);
      } else if (skillKey === 'tapSignal') {
        this._playTone(220, 110, 0.055, 'triangle', 0.13);
        this._playTone(240, 115, 0.055, 'triangle', 0.13, 0.12);
        this._playTone(260, 125, 0.06, 'triangle', 0.11, 0.26);
      } else if (skillKey === 'candy') {
        this._playTone(580, 920, 0.09, 'sine', 0.09);
        this._playTone(880, 1180, 0.12, 'triangle', 0.08, 0.08);
      } else if (skillKey === 'paperBall') {
        this._playTone(460, 720, 0.12, 'triangle', 0.07);
        this._playTone(680, 420, 0.1, 'sine', 0.06, 0.1);
      } else if (skillKey === 'phoneSnap') {
        this._playTone(1300, 620, 0.04, 'triangle', 0.07);
        this._playTone(900, 1150, 0.06, 'sine', 0.05, 0.06);
      } else if (skillKey === 'corrTape') {
        this._playTone(620, 520, 0.06, 'triangle', 0.08);
        this._playTone(760, 860, 0.07, 'sine', 0.07, 0.07);
      }
    }

    playShutterFail() {
      this.init();
      this._playTone(1850, 260, 0.09, 'sawtooth', 0.17);
      this._playTone(920, 140, 0.14, 'square', 0.14, 0.04);
      this._playTone(300, 110, 0.22, 'sawtooth', 0.12, 0.1);
    }

    playHeartbeat(intensity) {
      if (this.muted || !this.ctx) return;
      const nowMs = performance.now();
      const interval = Math.max(320, 760 - intensity * 420);
      if (nowMs - this.lastHeartbeat < interval) return;
      this.lastHeartbeat = nowMs;
      const vol = 0.07 + intensity * 0.09;
      this._playTone(88, 52, 0.1, 'sine', vol);
      this._playTone(78, 48, 0.11, 'sine', vol * 0.8, 0.14);
    }

    playDodge() {
      this.init();
      this._playTone(587.33, 783.99, 0.1, 'triangle', 0.1);
      this._playTone(880, 1174.66, 0.16, 'sine', 0.1, 0.08);
    }

    playChairKick() {
      this.init();
      this._playTone(165, 95, 0.07, 'triangle', 0.12);
      this._playTone(190, 110, 0.07, 'triangle', 0.1, 0.11);
    }

    playEvent(type) {
      this.init();
      if (type === 'broadcast') {
        // PA ding-dong chime
        this._playTone(659.25, 659.25, 0.28, 'sine', 0.11);
        this._playTone(523.25, 523.25, 0.36, 'sine', 0.11, 0.26);
      } else if (type === 'blackout') {
        this._playTone(280, 58, 0.45, 'sawtooth', 0.09);
      } else if (type === 'lightsBackOn') {
        this._playTone(220, 560, 0.2, 'triangle', 0.09);
      } else if (type === 'dean') {
        this._playTone(170, 120, 0.25, 'sawtooth', 0.1);
        this._playTone(140, 95, 0.32, 'square', 0.08, 0.15);
      } else if (type === 'sneeze') {
        this._playTone(520, 1150, 0.09, 'sawtooth', 0.09);
        this._playTone(900, 180, 0.18, 'sawtooth', 0.12, 0.08);
      }
    }

    playAchievement() {
      this.init();
      this._playTone(587.33, 587.33, 0.12, 'triangle', 0.1);
      this._playTone(739.99, 739.99, 0.14, 'triangle', 0.1, 0.1);
      this._playTone(1046.5, 1046.5, 0.26, 'sine', 0.12, 0.2);
    }

    playNeighborDone() {
      this.init();
      this._playTone(660, 880, 0.1, 'sine', 0.08);
      this._playTone(990, 1180, 0.14, 'sine', 0.07, 0.08);
    }

    playRefuse() {
      this.init();
      this._playTone(270, 210, 0.11, 'square', 0.075);
      this._playTone(215, 165, 0.14, 'square', 0.065, 0.09);
    }

    playTattle() {
      this.init();
      this._playTone(690, 980, 0.09, 'sawtooth', 0.075);
      this._playTone(760, 1120, 0.13, 'sawtooth', 0.08, 0.09);
    }

    playWin() {
      this.init();
      // Classic school chime motif
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this._playTone(n, n, 0.28, 'triangle', 0.11, idx * 0.11);
      });
    }

    playLose() {
      this.init();
      const notes = [392, 349.23, 311.13, 246.94];
      notes.forEach((n, idx) => {
        this._playTone(n, n * 0.96, 0.26, 'sawtooth', 0.08, idx * 0.13);
      });
    }
  }

  window.CheatGame.SoundFX = SoundFX;
})();
