// Orbital Alchemist — entities: Orbs, Reaction Zones, Enemies (Swarmer/Brute/Splitter/Orb-Eater), Boss, floating indicators
class Orb {
  constructor(elem, x, y, vx, vy, dmgMul) {
    this.elem = elem;
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.r = CFG.orb.r;
    this.dmgMul = dmgMul || 1;
    this.life = CFG.orb.life * (Game.chosen.eternal ? 1.5 : 1);
    this.maxLife = this.life;
    this.trail = [];
    this.assisted = false;
    this.maxD = Math.hypot(x - CFG.core.x, y - CFG.core.y);
    this.dead = false;
  }
  update(dt) {
    const n = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vy) * dt / 8));
    const sdt = dt / n;
    for (let i = 0; i < n; i++) Phys.step(this, sdt, null);
    this.maxD = Math.max(this.maxD, Math.hypot(this.x - CFG.core.x, this.y - CFG.core.y));
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 15) this.trail.shift();
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }
}
class Zone {
  constructor(kind, x, y, r, dur, color) {
    this.kind = kind; this.x = x; this.y = y; this.r = r;
    this.dur = dur; this.maxDur = dur; this.color = color;
    this.dead = false;
  }
  update(dt) { this.dur -= dt; if (this.dur <= 0) this.dead = true; }
}
class Enemy {
  constructor(type, s, x, y) {
    this.type = type;
    this.hp = s.hp; this.maxHp = s.hp;
    this.speed = s.speed * (0.9 + Math.random() * 0.25);
    this.r = s.r; this.x = x; this.y = y;
    this.color = s.color; this.dmg = s.dmg; this.score = s.score || 10;
    const dx = CFG.core.x - x, dy = CFG.core.y - y, d = Math.hypot(dx, dy) || 1;
    this.vx = dx / d * this.speed; this.vy = dy / d * this.speed;
    this.slow = 0; this.freeze = 0; this.burn = 0; this.burnT = 0;
    this.flash = 0; this.iframes = 0;
    this.wob = Math.random() * 6.28;
    this.dead = false;
  }
  update(dt) {
    if (this.freeze > 0) { this.freeze -= dt; return; }
    const sp = this.speed * (this.slow > 0 ? 0.5 : 1);
    if (this.slow > 0) this.slow -= dt;
    const dx = CFG.core.x - this.x, dy = CFG.core.y - this.y, d = Math.hypot(dx, dy) || 1;
    this.vx = dx / d * sp; this.vy = dy / d * sp;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.wob += dt * 3;
    if (this.flash > 0) this.flash -= dt;
    if (this.burn > 0) {
      this.burn -= dt; this.burnT += dt;
      if (this.burnT >= 0.25) { this.burnT = 0; Game.damageEnemy(this, 2, 'fire', this.x, this.y, true); }
    }
  }
}
class Boss extends Enemy {
  constructor(x, y) {
    const s = Object.assign({}, CFG.boss, { hp: Math.round(CFG.boss.hp * (1 + Game.wave * 0.15)) });
    super('boss', s, x, y);
    this.shields = [];
    for (let i = 0; i < CFG.boss.shields; i++)
      this.shields.push({ hp: CFG.boss.shieldHp, a: i / CFG.boss.shields * Math.PI * 2 });
    this.rot = 0;
  }
  update(dt) { super.update(dt); this.rot += dt * 0.9; }
}
class FloatText {
  constructor(x, y, txt, color, size) {
    this.x = x; this.y = y; this.txt = txt;
    this.color = color || '#fff'; this.size = size || 14;
    this.life = 0.9; this.max = 0.9;
  }
  update(dt) { this.y -= 42 * dt; this.life -= dt; }
}
