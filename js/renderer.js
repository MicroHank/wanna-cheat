(function () {
  window.CheatGame = window.CheatGame || {};
  const { CANVAS_WIDTH, CANVAS_HEIGHT, LAYOUT, DIRECTIONS } = window.CheatGame.CONFIG;

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.resize();
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      this.canvas.width = CANVAS_WIDTH * dpr;
      this.canvas.height = CANVAS_HEIGHT * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    render(state) {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Screen shake on damage
      if (state.shakeTime > 0) {
        const mag = state.shakeMagnitude * (state.shakeTime / 0.35);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Classroom base floor & walls
      this._drawClassroom(ctx, state.level);

      // 2. Teacher vision cones (under desks/characters slightly so UI stays legible, or soft overlay)
      this._drawVisionCones(ctx, state);

      // 3. Desks & classmates
      state.classmates.forEach((cm) => {
        const isTarget = state.player.getActivePeekDir() === cm.dirKey && cm.dirKey !== null;
        const isHover = state.hoverDir === cm.dirKey && cm.dirKey !== null;
        this._drawDesk(ctx, cm.deskX, cm.deskY, false, isTarget, isHover, cm);
        this._drawClassmate(ctx, cm, isTarget, state.time);
      });

      // 4. Player desk (center)
      const pDeskX = LAYOUT.deskCols[LAYOUT.playerCol];
      const pDeskY = LAYOUT.deskRows[LAYOUT.playerRow];
      this._drawDesk(ctx, pDeskX, pDeskY, true, false, false, null);

      // 4.5. Desk-knock sound waves
      if (state.soundWaves && state.soundWaves.length > 0) {
        this._drawSoundWaves(ctx, state.soundWaves);
      }

      // 5. Eraser, candy, and paper-ball props (if active)
      if (state.eraserProp) {
        this._drawEraserProp(ctx, state.eraserProp, state.time, state.player);
      }
      if (state.candyProp) {
        this._drawCandyProp(ctx, state.candyProp);
      }
      if (state.paperBallProp) {
        this._drawPaperBallProp(ctx, state.paperBallProp, state.time);
      }

      // 6. Gaze lines for peeking / binoculars
      this._drawGazeGuides(ctx, state);

      // 7. Player character (at seat or walking to restroom)
      this._drawPlayer(ctx, state);

      // 8. Classmate adjacent badges (draw above desks so always crisp)
      state.classmates.forEach((cm) => {
        if (cm.isAdjacent()) {
          const isTarget = state.player.getActivePeekDir() === cm.dirKey;
          const isHover = state.hoverDir === cm.dirKey;
          this._drawNeighborBadge(ctx, cm, isTarget, isHover, state.player.crossChecked);
        } else if (cm.row === 0 && (state.player.action === 'skill_binoculars' || state.paperBallProp)) {
          this._drawDistantTargetRing(ctx, cm, state.time);
        }
      });

      // 9. Teachers (above cones & desks)
      if (state.podiumTeacher) {
        this._drawPodiumTeacher(ctx, state.podiumTeacher, state.time);
      }
      state.aisleTeachers.forEach((t) => {
        this._drawAisleTeacher(ctx, t, state.time);
      });
      if (state.dean) {
        this._drawDean(ctx, state.dean, state.time);
      }

      // 10. Particles & floating texts
      this._drawParticles(ctx, state.particles);
      this._drawFloatingTexts(ctx, state.floatingTexts);

      // 11. Blackout / final rush / camera flash / alert vignette / game over stamp
      this._drawScreenEffects(ctx, state);

      ctx.restore();
    }

    _drawClassroom(ctx, level) {
      // Base cream tile floor
      ctx.fillStyle = '#efe5cf';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Subtle floor grid tiles
      ctx.strokeStyle = 'rgba(130, 110, 82, 0.14)';
      ctx.lineWidth = 1;
      const tile = 48;
      for (let x = 0; x <= CANVAS_WIDTH; x += tile) {
        ctx.beginPath();
        ctx.moveTo(x, 68);
        ctx.lineTo(x, CANVAS_HEIGHT);
        ctx.stroke();
      }
      for (let y = 68; y <= CANVAS_HEIGHT; y += tile) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
      }

      // Subtle sunlit diagonal tint from left windows
      const sunGrad = ctx.createLinearGradient(0, 80, 460, 520);
      sunGrad.addColorStop(0, 'rgba(255, 248, 210, 0.25)');
      sunGrad.addColorStop(1, 'rgba(255, 248, 210, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 68, CANVAS_WIDTH, CANVAS_HEIGHT - 68);

      // Subtle aisle lane markings (portrait aisles x=236 and x=404)
      ctx.fillStyle = 'rgba(120, 102, 74, 0.06)';
      [236, 404].forEach((ax) => {
        ctx.fillRect(ax - 29, 145, 58, 670);
      });

      // Top wall strip
      ctx.fillStyle = '#d7ccb2';
      ctx.fillRect(0, 0, CANVAS_WIDTH, 76);
      ctx.fillStyle = '#b49f78';
      ctx.fillRect(0, 72, CANVAS_WIDTH, 5);

      // Side walls border
      ctx.fillStyle = '#a0875d';
      ctx.fillRect(0, 0, 10, CANVAS_HEIGHT);
      ctx.fillRect(CANVAS_WIDTH - 10, 0, 10, CANVAS_HEIGHT);
      ctx.fillRect(0, CANVAS_HEIGHT - 10, CANVAS_WIDTH, 10);

      // Left windows
      [210, 420, 630].forEach((wy) => {
        ctx.fillStyle = '#9cd0ee';
        ctx.fillRect(1, wy, 9, 106);
        ctx.fillStyle = '#f8f4e8';
        ctx.fillRect(0, wy - 3, 12, 4);
        ctx.fillRect(0, wy + 105, 12, 4);
      });

      // Chalkboard
      const cb = LAYOUT.chalkboard;
      ctx.fillStyle = '#735330';
      roundRect(ctx, cb.x - 6, cb.y - 4, cb.w + 12, cb.h + 10, 6);
      ctx.fill();

      const cbGrad = ctx.createLinearGradient(cb.x, cb.y, cb.x, cb.y + cb.h);
      cbGrad.addColorStop(0, '#2a5644');
      cbGrad.addColorStop(1, '#1e3f32');
      ctx.fillStyle = cbGrad;
      roundRect(ctx, cb.x, cb.y, cb.w, cb.h, 3);
      ctx.fill();

      // Chalk tray
      ctx.fillStyle = '#8b663d';
      ctx.fillRect(cb.x + 8, cb.y + cb.h + 1, cb.w - 16, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cb.x + 80, cb.y + cb.h - 2, 18, 4);
      ctx.fillStyle = '#f6d468';
      ctx.fillRect(cb.x + 104, cb.y + cb.h - 2, 14, 4);

      // Chalkboard text
      ctx.fillStyle = 'rgba(255, 255, 245, 0.94)';
      ctx.font = 'bold 20px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const titleText = level ? `第 ${level.id} 關：${level.name} ｜ 嚴禁作弊` : '考場大作戰 ｜ 嚴禁作弊';
      ctx.fillText(titleText, cb.x + cb.w / 2, cb.y + cb.h / 2 - 1);

      // Door on right wall (廁所 / 走廊)
      const door = LAYOUT.door;
      ctx.fillStyle = '#6f5130';
      roundRect(ctx, door.x - 4, door.y - 4, door.w + 8, door.h + 8, 4);
      ctx.fill();
      ctx.fillStyle = '#b98b55';
      roundRect(ctx, door.x, door.y, door.w, door.h, 3);
      ctx.fill();
      ctx.fillStyle = '#75532c';
      ctx.fillRect(door.x + 6, door.y + 8, door.w - 12, door.h - 16);
      // Doorknob
      ctx.fillStyle = '#f0cb63';
      ctx.beginPath();
      ctx.arc(door.x + 9, door.y + door.h / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Door sign
      ctx.save();
      ctx.fillStyle = '#2e6f56';
      roundRect(ctx, door.x - 70, door.y + 22, 64, 44, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🚻 廁所', door.x - 38, door.y + 37);
      ctx.fillText('走廊', door.x - 38, door.y + 54);
      ctx.restore();

      // Teacher Podium
      const p = LAYOUT.podium;
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      roundRect(ctx, p.x + 4, p.y + 5, p.w, p.h, 8);
      ctx.fill();
      // wooden body
      const podGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      podGrad.addColorStop(0, '#9e6f3f');
      podGrad.addColorStop(1, '#7c532b');
      ctx.fillStyle = podGrad;
      roundRect(ctx, p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#5a3a1b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // exam stack & book on podium
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(p.x + 18, p.y + 11, 26, 22);
      ctx.strokeStyle = '#cfc5b0';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x + 18, p.y + 11, 26, 22);
      ctx.fillStyle = '#3b6d5a';
      ctx.fillRect(p.x + 98, p.y + 14, 24, 18);
      ctx.fillStyle = '#e7b54a';
      ctx.fillRect(p.x + 98, p.y + 29, 24, 3);
    }

    _drawVisionCones(ctx, state) {
      const teachers = [];
      if (state.podiumTeacher) teachers.push(state.podiumTeacher);
      state.aisleTeachers.forEach((t) => teachers.push(t));
      if (state.dean) teachers.push(state.dean);

      const playerExtraAngle = state.currentExtraAngle || 0;
      const rangeMult = state.blackout ? 0.55 : 1.0;

      teachers.forEach((t) => {
        if (!t.isVisionActive()) return;
        const suspRatio = Math.min(1, t.suspicion / 100);
        const halfAngle = t.coneHalfAngle + playerExtraAngle * 0.3;
        const coneRange = t.coneRange * rangeMult;

        const grad = ctx.createRadialGradient(t.x, t.y, 12, t.x, t.y, coneRange);
        if (t === state.dean) {
          grad.addColorStop(0, 'rgba(185, 28, 28, 0.52)');
          grad.addColorStop(0.7, 'rgba(220, 38, 38, 0.25)');
          grad.addColorStop(1, 'rgba(220, 38, 38, 0.03)');
        } else if (suspRatio > 0.55) {
          grad.addColorStop(0, `rgba(235, 58, 48, ${0.42 + suspRatio * 0.16})`);
          grad.addColorStop(0.7, `rgba(240, 92, 54, ${0.22 + suspRatio * 0.1})`);
          grad.addColorStop(1, 'rgba(240, 92, 54, 0.02)');
        } else if (suspRatio > 0.12) {
          grad.addColorStop(0, 'rgba(245, 162, 39, 0.38)');
          grad.addColorStop(0.7, 'rgba(245, 178, 56, 0.18)');
          grad.addColorStop(1, 'rgba(245, 178, 56, 0.02)');
        } else {
          grad.addColorStop(0, 'rgba(255, 212, 82, 0.28)');
          grad.addColorStop(0.7, 'rgba(255, 218, 96, 0.12)');
          grad.addColorStop(1, 'rgba(255, 218, 96, 0.01)');
        }

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.arc(t.x, t.y, coneRange, t.facingAngle - halfAngle, t.facingAngle + halfAngle);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp cone edge lines
        ctx.strokeStyle =
          suspRatio > 0.55
            ? 'rgba(220, 48, 40, 0.55)'
            : suspRatio > 0.12
            ? 'rgba(230, 140, 20, 0.45)'
            : 'rgba(218, 170, 35, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });
    }

    _drawDesk(ctx, cx, cy, isPlayerDesk, isTarget, isHover, cm) {
      const w = LAYOUT.deskW;
      const h = LAYOUT.deskH;
      const x = cx - w / 2;
      const y = cy - h / 2;

      // Shielding desk glow outline
      if (cm && cm.isShielded()) {
        ctx.save();
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([7, 4]);
        roundRect(ctx, x - 5, y - 5, w + 10, h + 44, 13);
        ctx.stroke();
        ctx.restore();
      }

      // Target / hover glow ring
      if (isTarget || isHover) {
        ctx.save();
        ctx.strokeStyle = isTarget ? '#f59e0b' : 'rgba(245, 158, 11, 0.65)';
        ctx.lineWidth = isTarget ? 4 : 2.5;
        roundRect(ctx, x - 6, y - 6, w + 12, h + 46, 14);
        ctx.stroke();
        ctx.restore();
      }

      // Chair
      ctx.fillStyle = '#5f4931';
      roundRect(ctx, cx - 22, cy + 28, 44, 18, 6);
      ctx.fill();

      // Desk shadow
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      roundRect(ctx, x + 4, y + 5, w, h, 8);
      ctx.fill();

      // Desk surface
      const deskGrad = ctx.createLinearGradient(x, y, x, y + h);
      if (isPlayerDesk) {
        deskGrad.addColorStop(0, '#d9b583');
        deskGrad.addColorStop(1, '#c49b63');
      } else {
        deskGrad.addColorStop(0, '#cca46e');
        deskGrad.addColorStop(1, '#b68c54');
      }
      ctx.fillStyle = deskGrad;
      roundRect(ctx, x, y, w, h, 8);
      ctx.fill();

      ctx.strokeStyle = isPlayerDesk ? '#7c5525' : '#856032';
      ctx.lineWidth = isPlayerDesk ? 2.5 : 1.8;
      ctx.stroke();

      // Exam paper on desk (shifts/tilts toward center player when tapSignal is active)
      let shiftX = 0;
      let shiftY = 0;
      let tiltAngle = 0;
      const isTilted = Boolean(cm && cm.paperTiltTimer > 0);
      if (isTilted) {
        if (cm.dirKey === 'left') {
          shiftX = 16;
          tiltAngle = 0.2;
        } else if (cm.dirKey === 'right') {
          shiftX = -16;
          tiltAngle = -0.2;
        } else if (cm.dirKey === 'front') {
          shiftY = 9;
          tiltAngle = 0.08;
        } else if (cm.dirKey === 'back') {
          shiftY = -9;
          tiltAngle = -0.08;
        }
      }

      ctx.save();
      ctx.translate(cx + shiftX, cy + shiftY);
      ctx.rotate(tiltAngle);
      const px = -22;
      const py = -17;
      ctx.fillStyle = cm && cm.isAdjacent() && cm.remainingPoints <= 0 ? '#e3dfd6' : '#fffdf8';
      ctx.fillRect(px, py, 44, 34);
      ctx.strokeStyle = isTilted ? '#d98212' : '#c9bfae';
      ctx.lineWidth = isTilted ? 2.4 : 1;
      ctx.strokeRect(px, py, 44, 34);

      // Tiny ruled lines on paper
      ctx.strokeStyle = isTilted ? '#a97932' : '#bdb39e';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(px + 6, py + 8 + i * 6);
        ctx.lineTo(px + 38, py + 8 + i * 6);
        ctx.stroke();
      }
      // Red grade/star if genius
      if (cm && cm.isGenius) {
        ctx.fillStyle = '#d9463e';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('A+', px + 40, py + 11);
      }

      // Shielding forearm / cover folder when classmate refuses to let player copy
      if (cm && cm.isShielded()) {
        // Red folder covering the entire exam paper
        ctx.fillStyle = '#fee2e2';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2.6;
        roundRect(ctx, px - 6, py - 5, 56, 44, 6);
        ctx.fill();
        ctx.stroke();

        // Forearm crossing over the folder
        ctx.fillStyle = 'rgba(246, 207, 169, 0.98)';
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 2;
        roundRect(ctx, px - 10, py + 8, 64, 18, 8);
        ctx.fill();
        ctx.stroke();

        // Crisp red "不給抄" banner
        ctx.fillStyle = '#dc2626';
        roundRect(ctx, -28, -11, 56, 22, 6);
        ctx.fill();
        ctx.font = 'bold 13px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('不給抄', 0, 0.5);
      }
      ctx.restore();

      // Small eraser / pencil prop on desk corner
      ctx.fillStyle = '#f2d34c';
      ctx.fillRect(cx + 30, cy - 8, 18, 4);
      ctx.fillStyle = '#e06c75';
      ctx.fillRect(cx + 46, cy - 8, 4, 4);
    }

    _drawClassmate(ctx, cm, isTarget, time) {
      const wobble = Math.sin(cm.writePhase) * 2;
      const x = cm.x;
      const y = cm.y;

      ctx.save();
      ctx.translate(x, y);

      // Shoulders / shirt
      ctx.fillStyle = cm.shirtColor;
      roundRect(ctx, -21, -7, 42, 22, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Writing hand (or raised hand when acting as decoy)
      ctx.fillStyle = '#f6cfa9';
      if (cm.decoyTimer > 0) {
        const wave = Math.sin(time * 14) * 3;
        ctx.strokeStyle = '#f6cfa9';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(15, -4);
        ctx.lineTo(22 + wave, -28);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(22 + wave, -29, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(16 + wobble, -17, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Head (resting forward on desk if sleeping)
      const headY = cm.isSleeping ? -18 : -1;
      ctx.fillStyle = '#f6cfa9';
      ctx.beginPath();
      ctx.arc(0, headY, 13.5, 0, Math.PI * 2);
      ctx.fill();

      // Hair cap covering back of head, leaving forehead/eyes facing desk (-y)
      ctx.fillStyle = cm.hairColor;
      ctx.beginPath();
      ctx.arc(0, headY + 2.5, 13.5, -0.08 * Math.PI, 1.08 * Math.PI, false);
      ctx.quadraticCurveTo(0, headY, 13.5, headY + 1);
      ctx.closePath();
      ctx.fill();

      if (cm.isSleeping) {
        const zOff = (time * 18) % 14;
        ctx.fillStyle = '#3477c6';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Zzz', 18, -28 - zOff * 0.5);
      } else {
        // Subtle desk-facing eyes
        ctx.fillStyle = '#2b211a';
        ctx.beginPath();
        ctx.arc(-4.5, headY - 6.5, 1.5, 0, Math.PI * 2);
        ctx.arc(4.5, headY - 6.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bribed candy lookout aura
      if (cm.lookoutTimer > 0) {
        ctx.strokeStyle = `rgba(14, 165, 233, ${0.65 + 0.3 * Math.sin(time * 8)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -1, 21 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Glasses glint on genius
      if (cm.isGenius) {
        ctx.strokeStyle = '#f6c445';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, -1, 17, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        const sparkle = 0.6 + 0.4 * Math.sin(time * 5);
        ctx.fillStyle = `rgba(255, 215, 70, ${sparkle})`;
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★', 0, -21);
      }

      // Highlight pulse if being copied
      if (isTarget) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -1, 19 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Highlight pulse if distracting teacher (decoy)
      if (cm.decoyTimer > 0) {
        ctx.strokeStyle = `rgba(52, 119, 198, ${0.65 + 0.35 * Math.sin(time * 10)})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, -1, 22 + Math.sin(time * 8) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      // Decoy callout, refusal bubble, or tap-signal reply bubble
      if (cm.decoyTimer > 0 && cm.decoyText) {
        this._drawBubble(ctx, cm.x, cm.y - 54, cm.decoyText, '#eef6ff', '#2b6cb0', null);
      } else if (cm.refuseTextTimer > 0 && cm.refuseText) {
        this._drawBubble(ctx, cm.x, cm.y - 58, cm.refuseText, '#fff0f0', '#dc2626', null);
      } else if (cm.signalTextTimer > 0 && cm.signalText) {
        this._drawBubble(ctx, cm.x, cm.y - 58, cm.signalText, '#fff8d6', '#d98212', null);
      }

      // Annoyance / guard gauge before classmate covers paper
      if (cm.isAdjacent() && !cm.isShielded() && cm.guardMeter > 22 && cm.remainingPoints > 0) {
        const gp = Math.min(1, cm.guardMeter / 100);
        const bw = 44;
        const bh = 7;
        const gx = cm.x - bw / 2;
        const gy = cm.y - 26;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.58)';
        roundRect(ctx, gx, gy, bw, bh, 3.5);
        ctx.fill();
        ctx.fillStyle = gp > 0.7 ? '#dc2626' : '#f59e0b';
        roundRect(ctx, gx + 1, gy + 1, (bw - 2) * gp, bh - 2, 3);
        ctx.fill();
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('😠', cm.x, gy - 1);
        ctx.restore();
      }
    }

    _drawNeighborBadge(ctx, cm, isTarget, isHover, crossChecked) {
      const cfg = DIRECTIONS[cm.dirKey];
      const pts = Math.ceil(Math.max(0, cm.remainingPoints));
      const isDone = pts <= 0;

      // Badge position slightly above desk so never blocks student
      let bx = cm.deskX;
      let by = cm.deskY - 44;
      if (cm.dirKey === 'front') by = cm.deskY - 46;
      if (cm.dirKey === 'back') by = cm.deskY + 72;

      const isShielded = cm.isShielded();
      const pIcon =
        cm.personality === 'buddy'
          ? '🤝'
          : cm.personality === 'snitch'
          ? '🚨'
          : cm.personality === 'clumsy'
          ? crossChecked
            ? '✓'
            : '🤪'
          : cm.personality === 'sleepy'
          ? cm.isSleeping
            ? '💤'
            : '😪'
          : '';
      const text = isDone
        ? `${cfg.shortLabel} · 已抄完`
        : isShielded
        ? `🚫 遮住 ${Math.ceil(cm.shieldTimer)}s`
        : cm.lookoutTimer > 0
        ? `🍬 把風 ${pts}分`
        : cm.isGenius
        ? `⭐ ${pIcon}${pts}分`
        : `${pIcon}${cfg.shortLabel} ${pts}分`;

      ctx.save();
      ctx.font = 'bold 14px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      const tw = ctx.measureText(text).width;
      const bw = tw + 18;
      const bh = 26;

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      roundRect(ctx, bx - bw / 2 + 1, by - bh / 2 + 2, bw, bh, 13);
      ctx.fill();

      // Pill body
      if (isDone) {
        ctx.fillStyle = '#8b8579';
      } else if (isShielded) {
        ctx.fillStyle = '#c92a2a';
      } else if (cm.lookoutTimer > 0) {
        ctx.fillStyle = '#0284c7';
      } else if (isTarget) {
        ctx.fillStyle = '#d97706';
      } else if (cm.isGenius) {
        ctx.fillStyle = '#b83227';
      } else if (isHover) {
        ctx.fillStyle = '#2b6cb0';
      } else {
        ctx.fillStyle = '#23493a';
      }
      roundRect(ctx, bx - bw / 2, by - bh / 2, bw, bh, 13.5);
      ctx.fill();

      ctx.strokeStyle = isTarget ? '#fff3c4' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = isTarget ? 2 : 1.2;
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx, by + 0.5);
      ctx.restore();
    }

    _drawDistantTargetRing(ctx, cm, time) {
      ctx.save();
      ctx.strokeStyle = `rgba(52, 119, 198, ${0.55 + Math.sin(time * 8) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(cm.deskX, cm.deskY, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawGazeGuides(ctx, state) {
      const p = state.player;
      const peekDir = p.getActivePeekDir();

      if (peekDir) {
        const cm = state.classmates.find((c) => c.dirKey === peekDir);
        if (cm) {
          ctx.save();
          ctx.strokeStyle =
            peekDir === 'back'
              ? 'rgba(220, 50, 42, 0.8)'
              : peekDir === 'front'
              ? 'rgba(235, 130, 15, 0.8)'
              : 'rgba(24, 150, 90, 0.78)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = -state.time * 40;
          ctx.beginPath();
          ctx.moveTo(p.seatX, p.seatY - 4);
          ctx.lineTo(cm.deskX, cm.deskY);
          ctx.stroke();
          ctx.restore();
        }
      } else if (p.action === 'skill_binoculars') {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 119, 198, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -state.time * 55;
        ctx.beginPath();
        ctx.moveTo(p.seatX, p.seatY - 14);
        ctx.lineTo(p.binoTargetX, p.binoTargetY);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawPlayer(ctx, state) {
      const p = state.player;
      const t = state.time;

      // Blink during invulnerability grace period
      if (p.graceTimer > 0 && Math.floor(t * 14) % 2 === 0 && p.action !== 'skill_restroom') {
        ctx.save();
        ctx.globalAlpha = 0.45;
      } else {
        ctx.save();
      }

      // If restroom active, draw player walking out & studying thought bubble
      if (p.action === 'skill_restroom') {
        ctx.translate(p.x, p.y);
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 15, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        const bob = Math.sin(t * 12) * 2;
        ctx.fillStyle = '#e06c3a';
        roundRect(ctx, -18, -6 + bob, 36, 20, 9);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#f8d2ae';
        ctx.beginPath();
        ctx.arc(0, -1 + bob, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#201a16';
        ctx.beginPath();
        ctx.arc(0, -3 + bob, 13, Math.PI, Math.PI * 2);
        ctx.fill();

        if (p.restroomPhase === 'studying') {
          this._drawBubble(ctx, -78, -42, '📖 廁所偷看課本中…', '#fff8d6', '#d98212', p.x);
        } else if (p.restroomPhase === 'toDoor') {
          this._drawBubble(ctx, -56, -34, '🙋 報告老師上廁所！', '#eef6ff', '#3477c6', p.x);
        }
        ctx.restore();
        return;
      }

      // Normal seated / leaning player
      let ox = 0;
      let oy = 0;
      let rot = 0;
      const lp = p.leanProgress;

      if (p.leanDir === 'left') {
        ox = -16 * lp;
        rot = -0.35 * lp;
      } else if (p.leanDir === 'right') {
        ox = 16 * lp;
        rot = 0.35 * lp;
      } else if (p.leanDir === 'front') {
        oy = -22 * lp;
      } else if (p.leanDir === 'back') {
        oy = 12 * lp;
        rot = Math.PI * lp;
      }

      ctx.translate(p.seatX + ox, p.seatY + oy);

      // Motion warning ring around player if making a big movement
      if (p.leanDir === 'front' || p.leanDir === 'back') {
        const isBack = p.leanDir === 'back';
        ctx.save();
        ctx.strokeStyle = isBack ? 'rgba(220, 48, 40, 0.72)' : 'rgba(235, 138, 18, 0.68)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, -2, 26 + Math.sin(t * 14) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // "ME" subtle indicator arrow beneath chair
      if (p.action === 'idle') {
        ctx.fillStyle = 'rgba(224, 108, 58, 0.95)';
        ctx.font = 'bold 13px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▲ 你', 0, 29);
      }

      ctx.rotate(rot);

      // Shoulders (distinct bright orange-red sweater so player stands out immediately)
      ctx.fillStyle = '#e06c3a';
      roundRect(ctx, -23, -8, 46, 23, 10);
      ctx.fill();
      ctx.strokeStyle = '#fff9eb';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Hands
      const wobble = Math.sin(p.writePhase) * 2;
      ctx.fillStyle = '#f8d2ae';
      if (p.action === 'skill_cheatSheet') {
        // Holding white cheat sheet under desk edge
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-14, -27, 28, 15);
        ctx.strokeStyle = '#c88c19';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-14, -27, 28, 15);
        ctx.fillStyle = '#333';
        ctx.fillRect(-10, -23, 20, 2);
        ctx.fillRect(-10, -19, 15, 2);
        ctx.fillStyle = '#f8d2ae';
        ctx.beginPath();
        ctx.arc(-15, -19, 4.5, 0, Math.PI * 2);
        ctx.arc(15, -19, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.action === 'skill_binoculars') {
        // Twin binoculars lenses extended
        ctx.fillStyle = '#2c353d';
        roundRect(ctx, -12, -31, 9, 17, 3);
        ctx.fill();
        roundRect(ctx, 3, -31, 9, 17, 3);
        ctx.fill();
        ctx.fillStyle = '#6ec1ff';
        ctx.fillRect(-10, -30, 5, 4);
        ctx.fillRect(5, -30, 5, 4);
        ctx.fillStyle = '#f8d2ae';
        ctx.beginPath();
        ctx.arc(-13, -18, 4.5, 0, Math.PI * 2);
        ctx.arc(13, -18, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(17 + wobble, -18, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Head
      ctx.fillStyle = '#f8d2ae';
      ctx.beginPath();
      ctx.arc(0, -1, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#734424';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Hair cap covering back of head, leaving forehead/eyes visible on desk side (-y)
      ctx.fillStyle = '#1f1a17';
      ctx.beginPath();
      ctx.arc(0, 1.5, 14.5, -0.08 * Math.PI, 1.08 * Math.PI, false);
      ctx.quadraticCurveTo(0, -1.5, 14.5, 0);
      ctx.closePath();
      ctx.fill();

      // Subtle bangs accent
      ctx.fillStyle = '#2d2520';
      ctx.beginPath();
      ctx.ellipse(-5, -3.5, 4.5, 2.2, -0.25, 0, Math.PI * 2);
      ctx.ellipse(5, -3.5, 4.5, 2.2, 0.25, 0, Math.PI * 2);
      ctx.fill();

      // Expressive eyes that shift sharply left/right when peeking
      const eyeShiftX = p.leanDir === 'left' ? -3.2 * lp : p.leanDir === 'right' ? 3.2 * lp : 0;
      const eyeShiftY = p.leanDir === 'front' ? -1.4 * lp : 0;
      ctx.fillStyle = '#1f1a17';
      ctx.beginPath();
      ctx.arc(-5 + eyeShiftX, -8.5 + eyeShiftY, 1.85, 0, Math.PI * 2);
      ctx.arc(5 + eyeShiftX, -8.5 + eyeShiftY, 1.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4.4 + eyeShiftX, -9.1 + eyeShiftY, 0.65, 0, Math.PI * 2);
      ctx.arc(5.6 + eyeShiftX, -9.1 + eyeShiftY, 0.65, 0, Math.PI * 2);
      ctx.fill();

      // Little headband / hair accent to identify player unmistakably
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 1.5, 14.2, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();

      // Cool victory sunglasses when hitting 100 pts!
      if (p.sunglasses) {
        ctx.fillStyle = '#111827';
        roundRect(ctx, -11, -11.5, 9.5, 6.5, 2);
        ctx.fill();
        roundRect(ctx, 1.5, -11.5, 9.5, 6.5, 2);
        ctx.fill();
        ctx.fillRect(-1.5, -9.5, 3, 2);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-9, -10.5, 3, 2);
        ctx.fillRect(3.5, -10.5, 3, 2);
      }

      ctx.restore();

      // Nervous blue sweat drops when teacher suspicion is high
      if (state.maxSuspicion > 55 && p.action !== 'skill_restroom') {
        const dropY = (p.sweatPhase % 1) * 14;
        ctx.save();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(p.seatX + ox + 19, p.seatY + oy - 14 + dropY, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Relief sigh puff after narrow escape
      if (p.sighTimer > 0) {
        this._drawBubble(ctx, p.seatX, p.seatY - 40, '😮‍💨 呼～好險！', '#eff6ff', '#0284c7', null);
      }

      // Draw upright label above player for active risky actions
      if (p.action === 'skill_eraserRetrieve') {
        this._drawFloatingLabel(ctx, p.seatX + ox, p.seatY + oy - 36, '🧽 伸手要回橡皮擦…', '#1a8a4b');
      } else if (p.action === 'skill_corrTape') {
        this._drawFloatingLabel(ctx, p.seatX + ox, p.seatY + oy - 36, '🖊️ 借立可帶掩護中', '#0f766e');
      } else if (p.leanDir) {
        const label =
          p.leanDir === 'back'
            ? '超大動作！'
            : p.leanDir === 'front'
            ? '大動作！'
            : '偷瞄中...';
        const color = p.leanDir === 'back' ? '#c92a2a' : p.leanDir === 'front' ? '#d97706' : '#1f8a4c';
        ctx.save();
        ctx.font = 'bold 15px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.strokeText(label, p.seatX + ox, p.seatY + oy - 32);
        ctx.fillText(label, p.seatX + ox, p.seatY + oy - 32);
        ctx.restore();
      } else if (p.action === 'skill_cheatSheet') {
        this._drawFloatingLabel(ctx, p.seatX, p.seatY - 38, '📄 看小抄中', '#1f7a8c');
      } else if (p.action === 'skill_binoculars') {
        this._drawFloatingLabel(ctx, p.seatX, p.seatY - 38, '🔭 遠距偷看', '#2b59c3');
      }
    }

    _drawFloatingLabel(ctx, x, y, text, color) {
      ctx.save();
      ctx.font = 'bold 14px "Noto Sans TC", sans-serif';
      const w = ctx.measureText(text).width + 18;
      ctx.fillStyle = color;
      roundRect(ctx, x - w / 2, y - 12.5, w, 25, 12.5);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    _drawPodiumTeacher(ctx, teacher, time) {
      this._drawTeacherAvatar(ctx, teacher.x, teacher.y, teacher.facingAngle, '#3a4f7a', '講台老師', teacher, time);

      // Warning cue right before sweeping
      if (teacher.state === 'warning') {
        const blink = Math.sin(time * 24) > 0;
        if (blink) {
          this._drawBubble(ctx, teacher.x, teacher.y - 42, '👀 要轉頭了！', '#fff2c2', '#d97706');
        }
      } else if (teacher.state === 'distracted' && !teacher.speechText) {
        ctx.save();
        ctx.font = 'bold 14px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.94)';
        ctx.fillText('寫板書中…', teacher.x, teacher.y - 28);
        ctx.restore();
      }
    }

    _drawAisleTeacher(ctx, teacher, time) {
      this._drawTeacherAvatar(ctx, teacher.x, teacher.y, teacher.facingAngle, '#6c3448', '走道老師', teacher, time);
    }

    _drawDean(ctx, dean, time) {
      this._drawTeacherAvatar(ctx, dean.x, dean.y, dean.facingAngle, '#111827', '教官巡堂', dean, time);
    }

    _drawTeacherAvatar(ctx, x, y, angle, coatColor, roleLabel, teacher, time) {
      ctx.save();
      ctx.translate(x, y);

      // Floor shadow
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 10, 17, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotate torso/head in facing direction
      ctx.save();
      ctx.rotate(angle);

      // Coat shoulders
      ctx.fillStyle = coatColor;
      roundRect(ctx, -14, -22, 26, 44, 11);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Head
      ctx.fillStyle = '#f2c8a2';
      ctx.beginPath();
      ctx.arc(4, 0, 13, 0, Math.PI * 2);
      ctx.fill();

      // Hair / stern bun
      ctx.fillStyle = '#2d2424';
      ctx.beginPath();
      ctx.arc(1, 0, 12.5, Math.PI * 0.45, Math.PI * 1.55);
      ctx.closePath();
      ctx.fill();

      // Glasses
      ctx.fillStyle = '#1f2933';
      ctx.fillRect(11, -8, 4, 6);
      ctx.fillRect(11, 2, 4, 6);
      ctx.fillRect(12, -2, 2, 4);

      ctx.restore();

      // Suspicion bar above teacher
      if (teacher.suspicion > 1) {
        const pct = Math.min(1, teacher.suspicion / 100);
        const barW = 46;
        const barH = 8;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        roundRect(ctx, -barW / 2, -36, barW, barH, 4);
        ctx.fill();
        ctx.fillStyle = pct > 0.6 ? '#ef4444' : '#f59e0b';
        roundRect(ctx, -barW / 2 + 1, -35, (barW - 2) * pct, barH - 2, 3);
        ctx.fill();

        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pct > 0.6 ? '#dc2626' : '#d97706';
        const icon = pct > 0.65 ? '!' : '?';
        ctx.fillText(icon, 0, -45 + Math.sin(time * 16) * 2);
      }

      // Speech bubble
      if (teacher.speechText) {
        this._drawBubble(ctx, 0, -56, teacher.speechText, '#ffffff', teacher.suspicion > 50 ? '#dc2626' : '#334155', x);
      } else {
        // Tiny role tag beneath
        ctx.font = 'bold 13px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(30, 26, 20, 0.85)';
        ctx.fillText(roleLabel, 0, 31);
      }

      ctx.restore();
    }

    _drawBubble(ctx, x, y, text, bg, border, worldRefX = null) {
      ctx.save();
      ctx.font = 'bold 15px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      const w = ctx.measureText(text).width + 22;
      const h = 32;
      const minCenterX = w / 2 + 14;
      const maxCenterX = CANVAS_WIDTH - w / 2 - 14;

      let bx = x;
      if (worldRefX !== null) {
        const clampedWorldX = Math.max(minCenterX, Math.min(maxCenterX, worldRefX + x));
        bx = clampedWorldX - worldRefX;
      } else {
        bx = Math.max(minCenterX, Math.min(maxCenterX, x));
      }

      // Keep speech bubble cleanly inside canvas width
      ctx.fillStyle = bg;
      roundRect(ctx, bx - w / 2, y - h / 2, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.fillStyle = '#1f1d18';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx, y + 0.5);
      ctx.restore();
    }

    _drawEraserProp(ctx, prop, time, player) {
      const cm = prop.targetClassmate;
      ctx.save();

      if (prop.state === 'heldByClassmate') {
        // Pulsing green/gold ring around the classmate holding the eraser
        ctx.strokeStyle = `rgba(26, 157, 87, ${0.65 + 0.35 * Math.sin(time * 8)})`;
        ctx.lineWidth = 4;
        roundRect(ctx, cm.deskX - 64, cm.deskY - 35, 128, 104, 16);
        ctx.stroke();

        // Callout bubble with countdown bar
        const txt = `🧽 撿到了！按4要回 (+${prop.cfg.rewardPoints}分)`;
        this._drawBubble(ctx, cm.deskX, cm.deskY - 68, txt, '#e6faee', '#1a9d57', null);

        // Countdown bar right under bubble
        const pct = Math.max(0, prop.holdRemaining / prop.cfg.holdTimeout);
        const barW = 120;
        const barX = Math.max(14, Math.min(CANVAS_WIDTH - barW - 14, cm.deskX - barW / 2));
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        roundRect(ctx, barX, cm.deskY - 49, barW, 6, 3);
        ctx.fill();
        ctx.fillStyle = pct > 0.35 ? '#1a9d57' : '#e03131';
        roundRect(ctx, barX, cm.deskY - 49, barW * pct, 6, 3);
        ctx.fill();
      } else if (prop.state === 'onGround') {
        const r = 10 + (prop.ripplePhase % 1) * 32;
        const alpha = 1 - (prop.ripplePhase % 1);
        ctx.strokeStyle = `rgba(220, 90, 120, ${alpha * 0.8})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, r, 0, Math.PI * 2);
        ctx.stroke();
        this._drawFloatingLabel(ctx, prop.x, prop.y - 22, '等同學撿起…', '#b85d75');
      } else if (prop.state === 'retrieving') {
        // Transfer line back to player
        ctx.strokeStyle = 'rgba(26, 157, 87, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = -time * 48;
        ctx.beginPath();
        ctx.moveTo(cm.deskX, cm.deskY + 4);
        ctx.lineTo(player.seatX, player.seatY - 12);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw pink eraser with blue sleeve
      ctx.translate(prop.x, prop.y);
      ctx.rotate(prop.state === 'flying' ? prop.t * 14 : prop.state === 'heldByClassmate' ? Math.sin(time * 6) * 0.12 : 0.25);
      ctx.fillStyle = '#f28ca6';
      roundRect(ctx, -11, -7, 22, 14, 3);
      ctx.fill();
      ctx.fillStyle = '#4f86c6';
      ctx.fillRect(-4, -7, 10, 14);
      ctx.strokeStyle = '#6b3e4b';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-11, -7, 22, 14);
      ctx.restore();
    }

    _drawCandyProp(ctx, prop) {
      ctx.save();
      ctx.translate(prop.x, prop.y);
      ctx.rotate(prop.t * 10);
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🍬', 0, 0);
      ctx.restore();
    }

    _drawPaperBallProp(ctx, prop, time) {
      ctx.save();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(prop.startX, prop.startY);
      ctx.lineTo(prop.targetClassmate.deskX, prop.targetClassmate.deskY);
      ctx.stroke();
      ctx.setLineDash([]);

      if (prop.state === 'writing') {
        this._drawFloatingLabel(ctx, prop.x, prop.y - 28, '✍️ 學霸寫紙條中…', '#2563eb');
      }
      ctx.translate(prop.x, prop.y);
      ctx.rotate(time * 9);
      ctx.fillStyle = '#fffdf8';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✈️', 0, 0);
      ctx.restore();
    }

    _drawSoundWaves(ctx, soundWaves) {
      soundWaves.forEach((sw) => {
        const alpha = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = '#d98212';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
    }

    _drawParticles(ctx, particles) {
      particles.forEach((pt) => {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    _drawFloatingTexts(ctx, texts) {
      texts.forEach((ft) => {
        const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${ft.size}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      });
    }

    _drawScreenEffects(ctx, state) {
      // Blackout darkness overlay with soft warning flash in final 1s
      if (state.blackout) {
        const flicker = state.blackoutWarning && Math.floor(state.time * 12) % 2 === 0 ? 0.35 : 0.72;
        ctx.fillStyle = `rgba(12, 18, 28, ${flicker})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      // Final 20s adrenaline rush warm crimson pulse
      if (state.finalRush) {
        const pulse = 0.08 + 0.07 * Math.sin(state.time * 10);
        ctx.strokeStyle = `rgba(234, 88, 12, ${pulse * 3})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, CANVAS_WIDTH - 10, CANVAS_HEIGHT - 10);
      }

      // Alert border vignette when any teacher suspicion is high
      if (state.maxSuspicion > 30) {
        const strength = Math.min(0.45, ((state.maxSuspicion - 30) / 70) * 0.45);
        const pulse = 0.8 + 0.2 * Math.sin(state.time * 12);
        const grad = ctx.createRadialGradient(
          CANVAS_WIDTH / 2,
          CANVAS_HEIGHT / 2,
          CANVAS_HEIGHT * 0.34,
          CANVAS_WIDTH / 2,
          CANVAS_HEIGHT / 2,
          CANVAS_WIDTH * 0.62
        );
        grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
        grad.addColorStop(1, `rgba(220, 38, 38, ${strength * pulse})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      // Red hit flash on HP deduction
      if (state.hitFlash > 0) {
        ctx.fillStyle = `rgba(220, 38, 38, ${state.hitFlash * 0.38})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      // White shutter flash on phoneSnap fail
      if (state.cameraFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${state.cameraFlash * 0.85})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      // Giant red exam stamp on gameover by HP zero
      if (state.isGameOverByHp) {
        ctx.save();
        ctx.translate(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
        ctx.rotate(-0.22);
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
        ctx.lineWidth = 8;
        roundRect(ctx, -140, -52, 280, 104, 16);
        ctx.stroke();
        ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
        ctx.fill();
        ctx.font = '900 42px "Noto Sans TC", sans-serif';
        ctx.fillStyle = '#dc2626';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('記大過 · 0分', 0, 2);
        ctx.restore();
      }
    }
  }

  window.CheatGame.GameRenderer = GameRenderer;
})();
