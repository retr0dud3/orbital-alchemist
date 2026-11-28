// Orbital Alchemist — 2D Newtonian gravity with softened core, trajectory preview solver (same integrator as the orbs), collision helpers
const Phys = {
  accel(x, y) {
    const c = CFG.core;
    const dx = c.x - x, dy = c.y - y;
    const d2 = dx * dx + dy * dy + c.soft * c.soft;
    const inv = 1 / (d2 * Math.sqrt(d2));
    return { x: dx * c.G * inv, y: dy * c.G * inv };
  },
  step(o, dt, extra) {
    const a = this.accel(o.x, o.y);
    o.vx += (a.x + (extra ? extra.x : 0)) * dt;
    o.vy += (a.y + (extra ? extra.y : 0)) * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  },
  // Identical integrator to Orb.update (fixed 1/60, substeps <= 8px) so the preview matches the real flight exactly
  predict(x, y, vx, vy, seconds) {
    const c = CFG.core;
    const dt = 1 / 60;
    const steps = Math.round(seconds / dt);
    const pts = [];
    let sweep = 0, prevA = Math.atan2(y - c.y, x - c.x);
    for (let i = 0; i < steps; i++) {
      const sp = Math.hypot(vx, vy);
      const n = Math.max(1, Math.ceil(sp * dt / 8));
      const sdt = dt / n;
      for (let k = 0; k < n; k++) {
        const a = this.accel(x, y);
        vx += a.x * sdt; vy += a.y * sdt;
        x += vx * sdt; y += vy * sdt;
      }
      pts.push({ x, y });
      const an = Math.atan2(y - c.y, x - c.x);
      let d = an - prevA;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      sweep += d;
      prevA = an;
      if (Math.hypot(x - c.x, y - c.y) < c.r * 0.6) break;
    }
    return { pts, closed: Math.abs(sweep) > Math.PI * 3 };
  },
  dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); },
};
