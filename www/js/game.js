// Orbital Alchemist — main loop (fixed-step physics), slingshot input, element queue, waves, 6 reactions, roguelite upgrades, leaderboard, game over/restart
const Game = {
  STEP: 1 / 60,
  state: 'menu', last: 0, acc: 0,
  time: 0, wave: 1, waveTime: 0, waveTotal: 1, spawnT: 0, spawnQueue: [],
  score: 0, combo: 0, comboT: 0,
  core: { hp: CFG.core.maxHp },
  orbs: [], enemies: [], zones: [], texts: [], pendingOrbs: [],
  queue: [], chosen: {}, drag: null, el: {}, lastCharge: 0,
  MAX_ORBS: 14, MAX_ENEMIES: 60,

  randElem() { return CFG.elementKeys[(Math.random() * CFG.elementKeys.length) | 0]; },
  refillQueue() { while (this.queue.length < 3) this.queue.push(this.randElem()); },

  init() {
    GFX.init(document.getElementById('game'));
    loadSave();
    lbInit();
    const $ = id => document.getElementById(id);
    this.el = {
      hpbar: $('hpbar'), hplabel: $('hplabel'), wavelabel: $('wavelabel'), wavebar: $('wavebar'),
      scorelabel: $('scorelabel'), q0: $('q0'), q1: $('q1'), q2: $('q2'),
      menu: $('menu'), upgrade: $('upgrade'), cards: $('cards'),
      gameover: $('gameover'), finalscore: $('finalscore'),
      nameinput: $('nameinput'), menuBoard: $('menuBoard'), overBoard: $('overBoard'),
    };
    this.el.nameinput.value = SAVE.name;
    this.el.nameinput.addEventListener('input', () => {
      SAVE.name = this.el.nameinput.value.slice(0, 12) || SAVE.name;
      persistSave();
    });
    const cv = GFX.cv;
    // audio unlock + music starts on the very first touch anywhere (menu included), not only on START
    document.getElementById('frame').addEventListener('pointerdown', () => { AudioSys.init(); AudioSys.resume(); });
    cv.addEventListener('pointerdown', e => { e.preventDefault(); this.onDown(e); });
    window.addEventListener('pointermove', e => this.onMove(e));
    window.addEventListener('pointerup', e => this.onUp(e));
    window.addEventListener('pointercancel', () => { this.drag = null; });
    $('mutebtn').addEventListener('click', e => {
      e.stopPropagation();
      AudioSys.init();
      const m = AudioSys.toggleMute();
      e.target.textContent = m ? '🔇' : '🔊';
    });
    $('startbtn').addEventListener('click', () => { AudioSys.init(); this.start(); });
    $('restartbtn').addEventListener('click', () => { AudioSys.init(); this.start(); });
    this.refillQueue();
    this.updateHUD();
    lbRefresh(() => renderBoard(this.el.menuBoard));
    requestAnimationFrame(ts => this.loop(ts));
  },

  start() {
    this.state = 'playing';
    this.time = 0; this.wave = 1; this.waveTime = 0; this.spawnT = 0;
    this.score = 0; this.combo = 0; this.comboT = 0;
    this.core.hp = CFG.core.maxHp;
    this.orbs = []; this.enemies = []; this.zones = []; this.texts = []; this.pendingOrbs = [];
    this.chosen = {}; this.drag = null;
    lbSubmitted = false;
    this.refillQueue();
    this.buildWave(1);
    AudioSys.setWave(1);
    this.el.menu.classList.add('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.upgrade.classList.add('hidden');
  },

  buildWave(n) {
    const q = [];
    if (n % 3 === 0) q.push('boss');
    const count = 5 + n * 2;
    for (let i = 0; i < count; i++) {
      const r = Math.random();
      let t = 'swarmer';
      if (n >= 3 && r < 0.15) t = 'orbeater';
      else if (r < 0.5) t = 'swarmer';
      else if (r < 0.72) t = 'brute';
      else if (r < 0.9) t = 'splitter';
      q.push(t);
    }
    this.spawnQueue = q;
    this.waveTotal = q.length;
  },

  spawnOne(type) {
    if (this.enemies.length >= this.MAX_ENEMIES) return;
    const a = Math.random() * Math.PI * 2, R = 640;
    const x = CFG.core.x + Math.cos(a) * R;
    const y = CFG.core.y + Math.sin(a) * R * 0.9;
    if (type === 'boss') {
      this.enemies.push(new Boss(x, y));
      AudioSys.bossWarn();
      haptic([80, 50, 80]);
      this.texts.push(new FloatText(CFG.core.x, CFG.core.y - CFG.core.r - 40, '⚠ STAR LEVIATHAN ⚠', '#ff2f6d', 20));
    } else {
      this.enemies.push(new Enemy(type, CFG.enemies[type], x, y));
    }
  },

  pos(e) {
    const r = GFX.cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  },
  onDown(e) {
    AudioSys.init(); AudioSys.resume();
    if (this.state !== 'playing') return;
    const p = this.pos(e);
    this.drag = { sx: p.x, sy: p.y, x: p.x, y: p.y };
  },
  onMove(e) {
    if (!this.drag) return;
    const p = this.pos(e);
    this.drag.x = p.x; this.drag.y = p.y;
    const v = this.dragVel();
    if (v && AudioSys.t - this.lastCharge > 0.09) {
      AudioSys.charge(Math.hypot(v.x, v.y) / CFG.orb.launchMax);
      this.lastCharge = AudioSys.t;
    }
  },
  onUp() {
    if (!this.drag || this.state !== 'playing') { this.drag = null; return; }
    const v = this.dragVel();
    this.drag = null;
    if (v && Math.hypot(v.x, v.y) > 60) this.launch(v);
  },
  dragVel() {
    if (!this.drag) return null;
    const dx = this.drag.sx - this.drag.x, dy = this.drag.sy - this.drag.y;
    const d = Math.hypot(dx, dy);
    if (d < 12) return null;
    const m = Math.min(d * CFG.orb.dragToVel, CFG.orb.launchMax);
    return { x: dx / d * m, y: dy / d * m };
  },
  // Anchor on the core rim, perpendicular to the launch direction (side = which side of the aim line the pointer is on).
  // This guarantees full angular momentum: the orb always whips into orbit, CW or CCW depending on the drag side.
  anchorPoint(v) {
    const c = CFG.core, d = Math.hypot(v.x, v.y) || 1;
    const ux = v.x / d, uy = v.y / d;
    let side = 0;
    if (this.drag) side = Math.sign(v.x * (this.drag.y - c.y) - v.y * (this.drag.x - c.x));
    if (!side) side = 1;
    const a = Math.atan2(uy, ux) + side * Math.PI / 2;
    const rr = c.r + CFG.orb.r + 4;
    return { x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr };
  },
  launch(v) {
    const key = this.queue.shift();
    this.queue.push(this.randElem());
    const sp = this.anchorPoint(v);
    this.orbs.push(new Orb(key, sp.x, sp.y, v.x, v.y, 1));
    if (this.chosen.twin) {
      const base = Math.atan2(v.y, v.x) + (Math.random() < 0.5 ? 0.32 : -0.32);
      const s = Math.hypot(v.x, v.y) * 0.8;
      const o = new Orb(key, sp.x, sp.y, Math.cos(base) * s, Math.sin(base) * s, 0.6);
      o.r = 9;
      this.orbs.push(o);
    }
    AudioSys.launch(Math.hypot(v.x, v.y) / CFG.orb.launchMax);
    haptic(25);
    GFX.addShake(2.5);
  },

  update(dt) {
    this.time += dt;
    this.waveTime += dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    const c = CFG.core;

    if (this.spawnQueue.length > 0) {
      this.spawnT += dt;
      const iv = CFG.waveDuration / this.waveTotal;
      while (this.spawnT >= iv && this.spawnQueue.length > 0) {
        this.spawnT -= iv;
        this.spawnOne(this.spawnQueue.shift());
      }
    } else if (this.waveTime >= CFG.waveDuration && this.enemies.length === 0) {
      this.openUpgrades();
      return;
    }

    for (const o of this.orbs) {
      o.update(dt);
      if (o.dead) continue;
      const d = Phys.dist(o.x, o.y, c.x, c.y);
      const sp = Math.hypot(o.vx, o.vy);
      if (!o.assisted && d < c.r + 26 && o.maxD > c.r + 60 && sp > 240) {
        o.assisted = true;
        o.vx *= CFG.orb.assistBoost; o.vy *= CFG.orb.assistBoost;
        o.dmgMul *= CFG.orb.assistDmg;
        AudioSys.whoosh();
        haptic(12);
        const el = CFG.elements[o.elem];
        GFX.ring(o.x, o.y, o.r + 14, el.light, 4);
        GFX.spawnBurst(o.x, o.y, el.color, 16, 220);
        this.texts.push(new FloatText(o.x, o.y - 20, 'GRAVITY ASSIST!', '#ffd75e', 13));
        if (this.chosen.flare) {
          for (let i = 0; i < 3; i++) {
            const a = Math.random() * Math.PI * 2, s = 420 + Math.random() * 200;
            const so = new Orb('fire', o.x, o.y, Math.cos(a) * s, Math.sin(a) * s, 0.5);
            so.r = 7; so.life = so.maxLife = 1.4;
            this.pendingOrbs.push(so); // queued — never push into this.orbs mid-loop (cascade bug)
          }
        }
      }
      if (d < c.r - 2) {
        o.dead = true;
        AudioSys.absorb();
        GFX.spawnBurst(o.x, o.y, CFG.elements[o.elem].color, 10, 140);
      }
    }

    if (this.chosen.well) {
      for (const o of this.orbs)
        for (const e of this.enemies) {
          const d = Phys.dist(o.x, o.y, e.x, e.y);
          if (d < 90 && d > 1) { e.x += (o.x - e.x) / d * 70 * dt; e.y += (o.y - e.y) / d * 70 * dt; }
        }
    }

    for (const e of this.enemies) {
      if (e.dead) continue;
      e.update(dt);
      if (e.iframes > 0) e.iframes -= dt;
      if (Phys.dist(e.x, e.y, c.x, c.y) < c.r + e.r * 0.4) {
        e.dead = true;
        this.damageCore(e.dmg);
      }
    }

    for (const z of this.zones) { z.update(dt); this.applyZone(z, dt); }

    for (const o of this.orbs) {
      if (o.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || e.iframes > 0) continue;
        if (Phys.dist(o.x, o.y, e.x, e.y) < o.r + e.r) {
          if (e.type === 'orbeater' && Math.hypot(o.vx, o.vy) < 260) {
            o.dead = true;
            AudioSys.absorb();
            this.texts.push(new FloatText(e.x, e.y - e.r - 8, 'ABSORBED!', '#38c8c8', 13));
            continue;
          }
          const speed = Math.hypot(o.vx, o.vy);
          const dmg = (CFG.orb.dmgBase + speed * CFG.orb.dmgSpeed) * o.dmgMul * (o.assisted ? CFG.orb.assistDmg : 1);
          this.damageEnemy(e, dmg, o.elem, e.x, e.y, false, speed > 750);
          e.iframes = 0.18;
          const dx = e.x - o.x, dy = e.y - o.y, dd = Math.hypot(dx, dy) || 1;
          e.x += dx / dd * 10; e.y += dy / dd * 10;
          o.vx -= dx / dd * 60; o.vy -= dy / dd * 60;
        }
      }
    }

    for (let i = 0; i < this.orbs.length; i++)
      for (let j = i + 1; j < this.orbs.length; j++) {
        const a = this.orbs[i], b = this.orbs[j];
        if (a.dead || b.dead || a.elem === b.elem) continue;
        if (Phys.dist(a.x, a.y, b.x, b.y) < a.r + b.r) {
          a.dead = true; b.dead = true;
          this.doReaction(a.elem, b.elem, (a.x + b.x) / 2, (a.y + b.y) / 2);
        }
      }

    // flush queued orbs (from reactions) only after all collision loops, capped
    if (this.pendingOrbs.length) {
      const room = this.MAX_ORBS - this.orbs.length;
      if (room > 0) this.orbs.push(...this.pendingOrbs.slice(0, room));
      this.pendingOrbs.length = 0;
    }

    this.orbs = this.orbs.filter(o => !o.dead);
    this.enemies = this.enemies.filter(e => !e.dead);
    this.zones = this.zones.filter(z => !z.dead);
    this.texts = this.texts.filter(t => { t.update(dt); return t.life > 0; });

    if (this.orbs.some(o => Math.hypot(o.vx, o.vy) > 520)) AudioSys.startHum();
    else AudioSys.stopHum();
  },

  applyZone(z, dt) {
    if (z.kind === 'mist') {
      for (const e of this.enemies)
        if (!e.dead && Phys.dist(e.x, e.y, z.x, z.y) < z.r) e.slow = Math.max(e.slow, 0.6);
    } else if (z.kind === 'crystal') {
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Phys.dist(e.x, e.y, z.x, z.y) < z.r && e.hp < e.maxHp * 0.35) {
          GFX.spawnBurst(e.x, e.y, '#dff6ff', 24, 240);
          this.killEnemy(e, true);
        }
      }
    } else if (z.kind === 'sing') {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = z.x - e.x, dy = z.y - e.y, d = Math.hypot(dx, dy) || 1;
        if (d < z.r) {
          const f = 1600 * (1 - d / z.r);
          e.x += dx / d * f * dt; e.y += dy / d * f * dt;
          this.damageEnemy(e, 16 * dt, 'void', e.x, e.y, true);
          if (d < 16) this.damageEnemy(e, 30, 'void', e.x, e.y);
        }
      }
    }
  },

  doReaction(a, b, x, y) {
    const key = [a, b].sort().join('+');
    const r = CFG.recipes[key];
    if (!r) return;
    const mul = this.chosen.catalyst ? 1.4 : 1;
    const c = CFG.core;
    AudioSys.reaction(r.id);
    haptic(70);
    GFX.addShake(8);
    GFX.spawnBurst(x, y, r.color, 30, 300);
    this.texts.push(new FloatText(x, y - 30, r.name, r.color, 22));
    switch (r.id) {
      case 'steam': {
        const R = 170 * mul;
        GFX.ring(x, y, R, r.color, 5);
        GFX.spawnBurst(x, y, '#dfe9ee', 40, 260);
        for (const e of this.enemies) {
          const d = Phys.dist(e.x, e.y, x, y);
          if (d < R) {
            this.damageEnemy(e, 16 * mul, 'fire', e.x, e.y, false, true);
            const dd = d || 1, push = Math.min(300, (R - d) * 3);
            e.x += (e.x - x) / dd * push; e.y += (e.y - y) / dd * push;
          }
        }
        this.zones.push(new Zone('mist', x, y, R, 3, r.color));
        break;
      }
      case 'plasma': {
        let from = { x, y };
        const targets = this.enemies.slice().sort((p, q) => Phys.dist(p.x, p.y, x, y) - Phys.dist(q.x, q.y, x, y)).slice(0, 5);
        for (const t of targets) {
          if (t.dead) continue;
          GFX.bolt(from.x, from.y, t.x, t.y, '#ffe95e');
          this.damageEnemy(t, 20 * mul, 'volt', t.x, t.y);
          from = t;
        }
        GFX.spawnBurst(x, y, '#e8c84a', 30, 320);
        break;
      }
      case 'conductor': {
        const R = 160 * mul;
        GFX.ring(x, y, R, r.color, 4);
        for (const e of this.enemies)
          if (Phys.dist(e.x, e.y, x, y) < R) { e.freeze = 3.5; GFX.spawnBurst(e.x, e.y, '#7ef0ff', 10, 140); }
        for (let i = 0; i < 3; i++) {
          const an = Math.random() * Math.PI * 2;
          const rr = c.r + 70 + Math.random() * 40;
          const sp = 520;
          const o = new Orb(Math.random() < 0.5 ? 'ice' : 'volt', c.x + Math.cos(an) * rr, c.y + Math.sin(an) * rr, -Math.sin(an) * sp, Math.cos(an) * sp, 0.8);
          o.r = 8;
          this.pendingOrbs.push(o); // queued — appended after the collision loops
        }
        break;
      }
      case 'supernova': {
        const R = 150 * mul;
        GFX.addShake(16); GFX.hitStop = 0.035;
        GFX.ring(x, y, R * 1.6, '#ff8a3d', 8);
        GFX.spawnBurst(x, y, '#ffb066', 60, 420);
        GFX.spawnBurst(x, y, '#ff5a26', 30, 260);
        for (const e of this.enemies) {
          const d = Phys.dist(e.x, e.y, x, y);
          if (d < R) {
            this.damageEnemy(e, (CFG.orb.dmgBase + 500 * CFG.orb.dmgSpeed) * 2.5 * mul, 'fire', e.x, e.y, false, true);
            e.burn = 5;
          }
        }
        break;
      }
      case 'zero': {
        const R = 150 * mul;
        GFX.ring(x, y, R, '#aee6ff', 5);
        GFX.spawnBurst(x, y, '#aee6ff', 50, 300);
        this.zones.push(new Zone('crystal', x, y, R, 4, '#aee6ff'));
        for (const e of this.enemies) {
          const d = Phys.dist(e.x, e.y, x, y);
          if (d < R && e.hp < e.maxHp * 0.35 && !e.dead) {
            GFX.spawnBurst(e.x, e.y, '#dff6ff', 24, 240);
            this.killEnemy(e, true);
          }
        }
        break;
      }
      case 'singularity': {
        this.zones.push(new Zone('sing', x, y, 210 * mul, 3, '#d24dff'));
        GFX.ring(x, y, 60, '#d24dff', 6);
        GFX.spawnBurst(x, y, '#b13bd6', 30, 200);
        break;
      }
    }
  },

  damageEnemy(e, dmg, elem, x, y, silent, bypass) {
    if (e.dead) return;
    if (e.type === 'boss' && e.shields.length > 0 && !bypass) {
      const s = e.shields[0];
      s.hp -= dmg;
      if (!silent) {
        AudioSys.hit();
        this.texts.push(new FloatText(x, y - 20, Math.round(dmg), '#9adcff', 14));
      }
      if (s.hp <= 0) {
        e.shields.shift();
        AudioSys.explosion();
        haptic(40);
        GFX.addShake(6);
        GFX.ring(e.x, e.y, e.r + 14, '#9adcff', 5);
        this.texts.push(new FloatText(e.x, e.y - e.r - 12, 'SHIELD BROKEN!', '#ffd75e', 18));
      }
      return;
    }
    e.hp -= dmg;
    e.flash = 0.12;
    if (!silent) {
      AudioSys.hit();
      this.texts.push(new FloatText(x, y, Math.round(dmg), (CFG.elements[elem] || {}).color || '#fff', 15));
    }
    if (e.hp <= 0) this.killEnemy(e, silent);
  },

  killEnemy(e, silent) {
    if (e.dead) return;
    e.dead = true;
    this.score += e.score;
    this.combo++; this.comboT = 1.5;
    if (!silent) AudioSys.explosion();
    GFX.spawnBurst(e.x, e.y, e.color, e.type === 'boss' ? 60 : 18, e.type === 'boss' ? 380 : 200);
    if (this.combo >= 3)
      this.texts.push(new FloatText(e.x, e.y - 26, 'COMBO x' + this.combo, '#ffd75e', 16));
    if (e.type === 'splitter')
      for (let i = 0; i < 2; i++)
        this.enemies.push(new Enemy('swarmer', CFG.enemies.swarmer, e.x + (Math.random() - 0.5) * 20, e.y + (Math.random() - 0.5) * 20));
    if (e.type === 'boss') {
      GFX.addShake(18); GFX.hitStop = 0.05;
      GFX.ring(e.x, e.y, 60, '#ff2f6d', 8);
      this.texts.push(new FloatText(e.x, e.y, 'LEVIATHAN DOWN!', '#ff8aa5', 18));
    }
  },

  damageCore(n) {
    this.core.hp -= n;
    AudioSys.coreHit();
    haptic([50, 30, 50]);
    GFX.addShake(12);
    GFX.ring(CFG.core.x, CFG.core.y, CFG.core.r + 10, '#ff4040', 4);
    if (this.chosen.shield) {
      GFX.ring(CFG.core.x, CFG.core.y, 130, '#ffd75e', 4);
      for (const e of this.enemies) {
        const d = Phys.dist(e.x, e.y, CFG.core.x, CFG.core.y);
        if (d < 130) {
          this.damageEnemy(e, 8, 'fire', e.x, e.y, false, true);
          const dd = d || 1;
          e.x += (e.x - CFG.core.x) / dd * 60;
          e.y += (e.y - CFG.core.y) / dd * 60;
        }
      }
    }
    if (this.core.hp <= 0) {
      this.core.hp = 0;
      this.state = 'gameover';
      AudioSys.gameOver();
      AudioSys.stopHum();
      haptic([120, 60, 120, 60, 200]);
      lbSubmit(this.score, this.wave);
      lbRefresh(() => renderBoard(this.el.overBoard));
      this.el.finalscore.textContent = 'SCORE: ' + this.score + ' — WAVE ' + this.wave + (SAVE.best > this.score ? '  (BEST ' + SAVE.best + ')' : '  — NEW BEST!');
      this.el.gameover.classList.remove('hidden');
    }
  },

  openUpgrades() {
    this.state = 'upgrade';
    AudioSys.upgrade();
    haptic(40);
    const pool = CFG.upgrades.filter(u => !this.chosen[u.id]);
    const picks = [];
    const p = pool.slice();
    while (picks.length < 3 && p.length) picks.push(p.splice((Math.random() * p.length) | 0, 1)[0]);
    const wrap = this.el.cards;
    wrap.innerHTML = '';
    for (const u of picks) {
      const d = document.createElement('div');
      d.className = 'card';
      d.innerHTML = '<h3>' + u.name + '</h3><p>' + u.desc + '</p>';
      d.onclick = () => this.pickUpgrade(u.id);
      wrap.appendChild(d);
    }
    this.el.upgrade.classList.remove('hidden');
  },
  pickUpgrade(id) {
    this.applyUpgrade(id);
    this.el.upgrade.classList.add('hidden');
    this.wave++; this.waveTime = 0; this.spawnT = 0;
    this.buildWave(this.wave);
    AudioSys.setWave(this.wave);
    this.state = 'playing';
  },
  applyUpgrade(id) {
    this.chosen[id] = true;
    if (id === 'shield') this.core.hp = Math.min(CFG.core.maxHp, this.core.hp + 30);
  },

  drawEnemy(c, e) {
    c.save();
    c.translate(e.x, e.y);
    c.shadowColor = e.color;
    c.shadowBlur = e.flash > 0 ? 30 : 14;
    c.fillStyle = e.color;
    c.strokeStyle = e.color;
    const wob = Math.sin(e.wob) * 0.15;
    if (e.type === 'swarmer') {
      c.rotate(Math.atan2(e.vy, e.vx) + wob);
      c.beginPath();
      c.moveTo(e.r, 0); c.lineTo(-e.r * 0.8, e.r * 0.7); c.lineTo(-e.r * 0.8, -e.r * 0.7);
      c.closePath(); c.fill();
    } else if (e.type === 'brute') {
      c.rotate(wob);
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2;
        const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
        k ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.closePath(); c.fill();
      c.globalAlpha = 0.6; c.lineWidth = 3;
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(a) * (e.r - 7), py = Math.sin(a) * (e.r - 7);
        k ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.closePath(); c.stroke();
      c.globalAlpha = 1;
    } else if (e.type === 'splitter') {
      c.rotate(e.wob * 1.5);
      c.beginPath();
      c.moveTo(0, -e.r); c.lineTo(e.r * 0.7, 0); c.lineTo(0, e.r); c.lineTo(-e.r * 0.7, 0);
      c.closePath(); c.fill();
      c.fillStyle = '#d8ffc8';
      c.beginPath();
      c.moveTo(0, -e.r * 0.45); c.lineTo(e.r * 0.32, 0); c.lineTo(0, e.r * 0.45); c.lineTo(-e.r * 0.32, 0);
      c.closePath(); c.fill();
    } else if (e.type === 'orbeater') {
      const p = 1 + Math.sin(e.wob * 2) * 0.08;
      c.lineWidth = 4;
      c.beginPath(); c.arc(0, 0, e.r * p, 0, 7); c.stroke();
      c.fillStyle = '#0c2a2a';
      c.beginPath(); c.arc(0, 0, e.r * 0.45, 0, 7); c.fill();
      c.fillStyle = e.color;
      c.beginPath(); c.arc(0, 0, e.r * 0.2, 0, 7); c.fill();
    } else if (e.type === 'boss') {
      c.rotate(e.rot * 0.3);
      const g = c.createRadialGradient(-e.r * 0.3, -e.r * 0.3, e.r * 0.2, 0, 0, e.r);
      g.addColorStop(0, '#ff8aa5'); g.addColorStop(0.6, e.color); g.addColorStop(1, '#5e0a28');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0, e.r, 0, 7); c.fill();
      c.lineWidth = 6;
      for (const s of e.shields) {
        c.strokeStyle = '#9adcff'; c.shadowColor = '#9adcff';
        c.beginPath(); c.arc(0, 0, e.r + 10, e.rot + s.a, e.rot + s.a + Math.PI / 3); c.stroke();
      }
      c.shadowBlur = 0;
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, e.r + 20, -Math.PI / 2, -Math.PI / 2 + (e.hp / e.maxHp) * Math.PI * 2); c.stroke();
    }
    if (e.freeze > 0) {
      c.shadowBlur = 0; c.globalAlpha = 0.55; c.fillStyle = '#7ef0ff';
      c.beginPath(); c.arc(0, 0, e.r + 3, 0, 7); c.fill(); c.globalAlpha = 1;
    } else if (e.slow > 0) {
      c.shadowBlur = 0; c.globalAlpha = 0.3; c.fillStyle = '#9fb4c8';
      c.beginPath(); c.arc(0, 0, e.r + 3, 0, 7); c.fill(); c.globalAlpha = 1;
    }
    c.restore();
  },

  drawOrb(c, o) {
    const el = CFG.elements[o.elem];
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < o.trail.length; i++) {
      const p = o.trail[i], a = i / o.trail.length;
      c.globalAlpha = a * 0.5;
      c.fillStyle = el.color;
      c.beginPath(); c.arc(p.x, p.y, Math.max(0.5, o.r * a * 0.9), 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    const g = c.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.2, o.x, o.y, o.r);
    g.addColorStop(0, el.light); g.addColorStop(0.6, el.color); g.addColorStop(1, el.dark);
    c.shadowColor = el.color;
    c.shadowBlur = o.assisted ? 30 : 16;
    c.fillStyle = g;
    c.beginPath(); c.arc(o.x, o.y, o.r, 0, 7); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(o.x, o.y, o.r + 5, -Math.PI / 2, -Math.PI / 2 + (o.life / o.maxLife) * Math.PI * 2);
    c.stroke();
    c.restore();
  },

  drawZone(c, z) {
    const p = Math.max(0, z.dur / z.maxDur);
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (z.kind === 'mist') {
      c.globalAlpha = 0.18 * p;
      c.fillStyle = z.color;
      c.beginPath(); c.arc(z.x, z.y, z.r, 0, 7); c.fill();
    } else if (z.kind === 'crystal') {
      c.globalAlpha = 0.25 * p;
      c.strokeStyle = z.color; c.lineWidth = 2;
      c.shadowColor = z.color; c.shadowBlur = 8;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + GFX.t;
        c.beginPath(); c.moveTo(z.x, z.y);
        c.lineTo(z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r);
        c.stroke();
      }
      c.beginPath(); c.arc(z.x, z.y, z.r * (0.3 + 0.7 * p), 0, 7); c.stroke();
    } else if (z.kind === 'sing') {
      const g = c.createRadialGradient(z.x, z.y, 2, z.x, z.y, z.r * 0.5);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.35, 'rgba(40,0,60,0.8)');
      g.addColorStop(1, 'rgba(178,59,214,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(z.x, z.y, z.r * 0.5, 0, 7); c.fill();
      c.strokeStyle = 'rgba(210,77,255,' + (0.7 * p) + ')';
      c.lineWidth = 3;
      c.shadowColor = '#d24dff'; c.shadowBlur = 10;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(z.x, z.y, 14 + i * 12 + (GFX.t * 30 % 12), GFX.t * 3 + i * 2, GFX.t * 3 + i * 2 + 4);
        c.stroke();
      }
    }
    c.restore();
  },

  drawPreview(c) {
    const v = this.dragVel();
    if (!v || !this.drag) return;
    const sp = this.anchorPoint(v);
    const pr = Phys.predict(sp.x, sp.y, v.x, v.y, CFG.preview.seconds);
    const el = CFG.elements[this.queue[0]];
    const vd = Math.hypot(v.x, v.y) || 1;
    const ux = v.x / vd, uy = v.y / vd;
    const pow = Math.min(1, vd / CFG.orb.launchMax);
    c.save();
    c.globalCompositeOperation = 'lighter';
    // gum-band from anchor to pointer
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 2;
    c.shadowBlur = 0;
    c.beginPath(); c.moveTo(sp.x, sp.y); c.lineTo(this.drag.x, this.drag.y); c.stroke();
    // ghost orb at anchor
    c.globalAlpha = 0.7;
    c.fillStyle = el.color;
    c.shadowColor = el.color; c.shadowBlur = 14;
    c.beginPath(); c.arc(sp.x, sp.y, CFG.orb.r, 0, 7); c.fill();
    c.globalAlpha = 1;
    // launch direction arrow
    const al = 26 + pow * 34;
    c.strokeStyle = el.color;
    c.lineWidth = 3.5;
    c.shadowColor = el.color; c.shadowBlur = 12;
    c.beginPath(); c.moveTo(sp.x, sp.y); c.lineTo(sp.x + ux * al, sp.y + uy * al); c.stroke();
    c.beginPath();
    c.moveTo(sp.x + ux * (al + 10), sp.y + uy * (al + 10));
    c.lineTo(sp.x + ux * al - uy * 7, sp.y + uy * al + ux * 7);
    c.lineTo(sp.x + ux * al + uy * 7, sp.y + uy * al - ux * 7);
    c.closePath(); c.fillStyle = el.color; c.fill();
    // trajectory preview (exact same integrator as the real orb)
    c.setLineDash([6, 8]);
    c.lineDashOffset = -GFX.t * 40;
    c.strokeStyle = pr.closed ? '#ffd75e' : el.color;
    c.lineWidth = 2.5;
    c.shadowColor = c.strokeStyle;
    c.shadowBlur = 10;
    c.beginPath();
    c.moveTo(sp.x, sp.y);
    for (const p of pr.pts) c.lineTo(p.x, p.y);
    c.stroke();
    c.setLineDash([]);
    c.shadowBlur = 0;
    c.fillStyle = '#fff';
    c.font = 'bold 14px monospace';
    c.textAlign = 'center';
    c.fillText('POWER ' + Math.round(pow * 100) + '%  ANGLE ' + Math.round(Math.atan2(-v.y, v.x) * 180 / Math.PI) + '°' + (pr.closed ? '  ★ CLOSED ORBIT' : ''), W / 2, H - 110);
    c.restore();
  },

  render() {
    const c = GFX.ctx;
    c.save();
    if (GFX.shakeMag > 0.2)
      c.translate((Math.random() - 0.5) * GFX.shakeMag, (Math.random() - 0.5) * GFX.shakeMag);
    GFX.drawBackground(GFX.t);
    for (const z of this.zones) this.drawZone(c, z);
    GFX.drawCore(this.core, GFX.t);
    for (const e of this.enemies) this.drawEnemy(c, e);
    for (const o of this.orbs) this.drawOrb(c, o);
    GFX.drawFx(c);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, t.life / t.max * 2);
      c.fillStyle = t.color;
      c.font = 'bold ' + t.size + 'px monospace';
      c.textAlign = 'center';
      c.shadowColor = t.color;
      c.shadowBlur = 8;
      c.fillText(t.txt, t.x, t.y);
    }
    c.restore();
    if (this.drag && this.state === 'playing') this.drawPreview(c);
    c.restore();
    c.drawImage(GFX.vig, 0, 0);
    if (GFX.scanPat) {
      c.globalAlpha = 0.35;
      c.fillStyle = GFX.scanPat;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
    this.updateHUD();
  },

  updateHUD() {
    this.el.hpbar.style.width = Math.max(0, this.core.hp / CFG.core.maxHp * 100) + '%';
    this.el.hplabel.textContent = Math.max(0, Math.ceil(this.core.hp));
    this.el.wavelabel.textContent = 'WAVE ' + this.wave;
    this.el.wavebar.style.width = Math.min(100, this.waveTime / CFG.waveDuration * 100) + '%';
    this.el.scorelabel.textContent = 'SCORE ' + this.score + (this.combo > 1 ? '   COMBO x' + this.combo : '');
    const slots = [this.el.q0, this.el.q1, this.el.q2];
    for (let i = 0; i < 3; i++) {
      const el = CFG.elements[this.queue[i]];
      if (!el) continue;
      slots[i].style.background = 'radial-gradient(circle at 35% 30%, ' + el.light + ', ' + el.color + ' 55%, ' + el.dark + ')';
      slots[i].textContent = this.queue[i] === 'void' ? 'Ø' : this.queue[i][0].toUpperCase();
    }
  },

  loop(ts) {
    requestAnimationFrame(t => this.loop(t));
    const now = ts / 1000;
    const dt = Math.min(0.05, now - (this.last || now));
    this.last = now;
    GFX.t += dt;
    if (GFX.hitStop > 0) { GFX.hitStop -= dt; this.render(); return; }
    if (this.state === 'playing') {
      this.acc += dt;
      while (this.acc >= this.STEP) { this.update(this.STEP); this.acc -= this.STEP; }
    }
    GFX.updateFx(dt);
    this.render();
  },
};
window.addEventListener('load', () => Game.init());
