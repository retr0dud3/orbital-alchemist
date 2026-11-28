// Orbital Alchemist — procedural vector-glow rendering: parallax nebulas, stars, core, particles, shake, vignette, scanlines
const GFX = {
  cv: null, ctx: null, t: 0,
  shakeMag: 0, hitStop: 0,
  stars: [], nebA: null, nebB: null, vig: null, scanPat: null,
  particles: [], rings: [], bolts: [],
  init(cv) {
    this.cv = cv;
    this.ctx = cv.getContext('2d');
    for (let l = 0; l < 3; l++)
      for (let i = 0; i < 55; i++)
        this.stars.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * (l * 0.7 + 0.6) + 0.3, l, tw: Math.random() * 6.28, sp: 0.5 + l });
    this.nebA = this.makeNeb(['#1a0b3d', '#0b2a5e', '#3d0b2e', '#0b3d3a'], 5, 0.5);
    this.nebB = this.makeNeb(['#2a0b4d', '#0b1a5e', '#4d0b3d'], 4, 0.4);
    this.vig = this.makeVignette();
    const sc = document.createElement('canvas'); sc.width = 4; sc.height = 4;
    const s = sc.getContext('2d');
    s.fillStyle = 'rgba(0,0,0,0.22)'; s.fillRect(0, 3, 4, 1);
    this.scanPat = this.ctx.createPattern(sc, 'repeat');
  },
  makeNeb(colors, n, alpha) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const x = Math.random() * W, y = Math.random() * H, r = 150 + Math.random() * 190;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const col = colors[(Math.random() * colors.length) | 0];
      g.addColorStop(0, col + Math.round(alpha * 255).toString(16).padStart(2, '0'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    return cv;
  },
  makeVignette() {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.62);
    g.addColorStop(0, 'rgba(0,0,10,0)');
    g.addColorStop(1, 'rgba(0,0,10,0.55)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    return cv;
  },
  addShake(m) { this.shakeMag = Math.min(24, this.shakeMag + m); },
  spawnBurst(x, y, color, n, spd) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.7);
      const life = 0.4 + Math.random() * 0.5;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, life, max: life, size: 2 + Math.random() * 3 });
    }
    if (this.particles.length > 500) this.particles.splice(0, this.particles.length - 500); // hard cap against lag
  },
  ring(x, y, r, color, w) {
    this.rings.push({ x, y, r, color, w: w || 3, life: 1 });
    if (this.rings.length > 40) this.rings.splice(0, this.rings.length - 40);
  },
  bolt(x1, y1, x2, y2, color) {
    const pts = [{ x: x1, y: y1 }];
    const n = 7;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      pts.push({ x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 30, y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 30 });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ pts, color, life: 0.14, max: 0.14 });
    if (this.bolts.length > 60) this.bolts.splice(0, this.bolts.length - 60);
  },
  updateFx(dt) {
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.98; p.life -= dt; }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const r of this.rings) { r.r += 160 * dt; r.life -= dt * 1.8; }
    this.rings = this.rings.filter(r => r.life > 0);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter(b => b.life > 0);
    this.shakeMag = Math.max(0, this.shakeMag - 55 * dt);
  },
  drawBackground(t) {
    const c = this.ctx;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = '#030409';
    c.fillRect(0, 0, W, H);
    const ox = Math.sin(t * 0.05) * 14, oy = Math.cos(t * 0.04) * 10;
    c.globalAlpha = 0.85;
    c.drawImage(this.nebB, -30 + ox * 0.5, -30 + oy * 0.5, W + 60, H + 60);
    c.drawImage(this.nebA, -20 - ox, -20 - oy, W + 40, H + 40);
    c.globalAlpha = 1;
    for (const s of this.stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * s.sp + s.tw));
      c.globalAlpha = a * (0.4 + s.l * 0.3);
      c.fillStyle = s.l === 2 ? '#cfe6ff' : '#8fa8d8';
      c.fillRect(s.x, s.y, s.r, s.r);
    }
    c.globalAlpha = 1;
  },
  drawCore(core, t) {
    const c = this.ctx, cx = CFG.core.x, cy = CFG.core.y, r = CFG.core.r;
    const hpP = Math.max(0, core.hp / CFG.core.maxHp);
    c.save();
    c.globalCompositeOperation = 'lighter';
    let g = c.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 3.2);
    const glow = 0.4 + hpP * 0.25;
    g.addColorStop(0, `rgba(255,190,90,${glow})`);
    g.addColorStop(0.35, 'rgba(255,120,40,0.2)');
    g.addColorStop(1, 'rgba(255,80,20,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, r * 3.2, 0, 7); c.fill();
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(cx, cy);
      c.rotate(t * (0.6 + i * 0.25) + i * 2.1);
      c.scale(1, 0.38);
      c.strokeStyle = `rgba(255,${170 - i * 40},60,${0.5 - i * 0.12})`;
      c.lineWidth = 5 - i;
      c.shadowColor = '#ffb050'; c.shadowBlur = 16;
      c.beginPath(); c.arc(0, 0, r * (1.25 + i * 0.22), 0, 7); c.stroke();
      c.restore();
    }
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.5 + i * 0.5) % 1;
      c.strokeStyle = `rgba(255,220,150,${0.35 * (1 - p)})`;
      c.lineWidth = 1.5;
      c.shadowBlur = 0;
      c.beginPath(); c.arc(cx, cy, r * (1.1 + p * 1.6), 0, 7); c.stroke();
    }
    g = c.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#fff6d8');
    g.addColorStop(0.5, hpP > 0.35 ? '#ffd27a' : '#ff7a5a');
    g.addColorStop(1, '#ff7a26');
    c.shadowColor = '#ffcf7a'; c.shadowBlur = 30;
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill();
    c.restore();
  },
  drawFx(c) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      c.globalAlpha = Math.max(0, r.life);
      c.strokeStyle = r.color; c.lineWidth = r.w * r.life;
      c.shadowColor = r.color; c.shadowBlur = 12;
      c.beginPath(); c.arc(r.x, r.y, r.r, 0, 7); c.stroke();
    }
    for (const p of this.particles) {
      c.globalAlpha = Math.max(0, p.life / p.max);
      c.fillStyle = p.color;
      c.shadowColor = p.color; c.shadowBlur = 8;
      c.beginPath(); c.arc(p.x, p.y, Math.max(0.5, p.size * (p.life / p.max)), 0, 7); c.fill();
    }
    for (const b of this.bolts) {
      c.globalAlpha = Math.max(0, b.life / b.max);
      c.strokeStyle = b.color; c.lineWidth = 2.5;
      c.shadowColor = b.color; c.shadowBlur = 14;
      c.beginPath(); c.moveTo(b.pts[0].x, b.pts[0].y);
      for (let i = 1; i < b.pts.length; i++) c.lineTo(b.pts[i].x, b.pts[i].y);
      c.stroke();
    }
    c.restore();
  },
};
