// Orbital Alchemist — Web Audio API: unlock on first tap, generative music (chords/bass/arp/drums, intensity per wave), procedural SFX
const AudioSys = {
  ctx: null, master: null, muted: false,
  musicBus: null, musicDelay: null, musicTimer: null,
  step: 0, nextT: 0, wave: 1, hum: null,
  get t() { return this.ctx ? this.ctx.currentTime : 0; },

  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    this.startMusic();
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
    return this.muted;
  },
  setWave(w) { this.wave = w; },

  // ================= MUSIC =================
  // A-minor progression Am - F - C - G, one chord per bar, 16 steps per bar.
  CHORDS: [
    [220.00, 261.63, 329.63],  // Am
    [174.61, 220.00, 261.63],  // F
    [130.81, 164.81, 196.00],  // C
    [98.00, 123.47, 146.83],   // G
  ],
  startMusic() {
    const c = this.ctx;
    this.musicBus = c.createGain();
    this.musicBus.gain.value = 0.9;
    this.musicBus.connect(this.master);
    // feedback delay for the arp — gives the "space" feel
    const delay = c.createDelay(1.0);
    delay.delayTime.value = 0.27;
    const fb = c.createGain(); fb.gain.value = 0.34;
    const wet = c.createGain(); wet.gain.value = 0.3;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(this.musicBus);
    this.musicDelay = delay;
    this.step = 0;
    this.nextT = c.currentTime + 0.05;
    // immediate intro stab so the music is audible right away
    this.padChord(this.CHORDS[0], c.currentTime + 0.05, 2.2);
    this.pluck(this.CHORDS[0][2] * 2, c.currentTime + 0.05, 0.5, 0.12);
    this.bassNote(this.CHORDS[0][0], c.currentTime + 0.05, 0.8);
    this.musicTimer = setInterval(() => this.schedule(), 80);
  },
  schedule() {
    if (!this.ctx) return;
    const c = this.ctx;
    const bpm = 104 + Math.min(this.wave - 1, 6) * 7;      // tempo rises per wave
    const spb = 60 / bpm / 4;                                // 16th note
    while (this.nextT < c.currentTime + 0.3) {
      this.playStep(this.step, this.nextT, spb);
      this.step++;
      this.nextT += spb;
    }
  },
  playStep(step, t, spb) {
    const bar = Math.floor(step / 16) % 4;
    const chord = this.CHORDS[bar];
    const root = chord[0];
    const w = this.wave;
    if (step % 16 === 0) this.padChord(chord, t, spb * 16);                 // pad each bar
    if (w >= 2 && step % 8 === 0) this.bassNote(root, t, spb * 6);          // bass from wave 2
    if (w >= 2 && step % 8 === 4) this.bassNote(root * 1.5, t, spb * 3);    // fifth pop
    const arpNotes = chord.concat(chord.map(f => f * 2));
    const every = w >= 4 ? 1 : 2;                                            // arp density
    if (step % every === 0) {
      const n = arpNotes[(step * 3 + bar) % arpNotes.length];                // wandering pattern
      this.pluck(n, t, spb * 2.2, w >= 2 ? 0.11 : 0.08);
    }
    if (w >= 3) {                                                            // drums from wave 3
      if (step % 8 === 0) this.kick(t);
      if (step % 2 === 1) this.hat(t, w >= 5 ? 0.07 : 0.045);
    }
  },
  padChord(freqs, t, dur) {
    const c = this.ctx;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 640; f.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.075, t + Math.min(0.35, dur * 0.25));
    g.gain.setValueAtTime(0.075, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g); g.connect(this.musicBus);
    for (const freq of freqs) {
      for (const det of [-4, 4]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = freq;
        o.detune.value = det;
        o.connect(f);
        o.start(t); o.stop(t + dur + 0.05);
      }
    }
    const sub = c.createOscillator(); sub.type = 'sine'; sub.frequency.value = freqs[0] / 2;
    const sg = c.createGain();
    sg.gain.setValueAtTime(0, t);
    sg.gain.linearRampToValueAtTime(0.13, t + 0.2);
    sg.gain.linearRampToValueAtTime(0, t + dur);
    sub.connect(sg); sg.connect(this.musicBus);
    sub.start(t); sub.stop(t + dur + 0.05);
  },
  bassNote(freq, t, dur) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(freq, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  },
  pluck(freq, t, dur, vol) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musicBus); g.connect(this.musicDelay);
    o.start(t); o.stop(t + dur + 0.05);
  },
  kick(t) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + 0.2);
  },
  hat(t, vol) {
    if (!this.ctx) return;
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * 0.04);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.musicBus);
    src.start(t);
  },

  // ================= SFX =================
  blip(freq, dur, type, vol, slide) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.1, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, freq, q, type, slideTo) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur);
  },
  charge(p) { this.blip(180 + p * 500, 0.08, 'sine', 0.055, 40); },
  launch(p) { this.noise(0.25, 0.25, 2500, 0.8, 'bandpass', 300); this.blip(120 + p * 300, 0.3, 'sawtooth', 0.11, -60); },
  whoosh() { this.noise(0.5, 0.3, 400, 0.5, 'bandpass', 2400); },
  hit() { this.blip(220, 0.08, 'square', 0.07, -120); this.noise(0.06, 0.09, 3000, 1, 'highpass'); },
  explosion() { this.noise(0.35, 0.3, 800, 1, 'lowpass', 100); this.blip(90, 0.3, 'sawtooth', 0.14, -50); },
  absorb() { this.blip(600, 0.4, 'sine', 0.11, -500); },
  coreHit() { this.noise(0.4, 0.35, 300, 1, 'lowpass', 80); this.blip(90, 0.5, 'sawtooth', 0.18, -40); },
  upgrade() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.blip(f, 0.35, 'triangle', 0.11), i * 90)); },
  bossWarn() { for (let i = 0; i < 3; i++) setTimeout(() => { this.blip(160, 0.25, 'square', 0.13); this.blip(120, 0.25, 'square', 0.13); }, i * 350); },
  gameOver() { [392, 311, 262, 196].forEach((f, i) => setTimeout(() => this.blip(f, 0.5, 'sawtooth', 0.11), i * 220)); },
  startHum() {
    if (!this.ctx || this.muted || this.hum) return;
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 70;
    const g = c.createGain(); g.gain.value = 0;
    g.gain.setTargetAtTime(0.045, c.currentTime, 0.2);
    o.connect(g); g.connect(this.master); o.start();
    this.hum = { o, g };
  },
  stopHum() {
    if (!this.hum || !this.ctx) { this.hum = null; return; }
    const h = this.hum; this.hum = null;
    h.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    setTimeout(() => { try { h.o.stop(); } catch (e) {} }, 500);
  },
  reaction(id) {
    if (!this.ctx || this.muted) return;
    switch (id) {
      case 'steam': this.noise(0.7, 0.4, 900, 0.6, 'lowpass', 120); this.blip(200, 0.5, 'sine', 0.14, -150); break;
      case 'plasma': for (let i = 0; i < 5; i++) setTimeout(() => { this.noise(0.09, 0.2, 4000, 3, 'bandpass', 900); this.blip(1200 + Math.random() * 800, 0.08, 'sawtooth', 0.07, -700); }, i * 70); break;
      case 'conductor': [1568, 1318, 1046, 2093].forEach((f, i) => setTimeout(() => this.blip(f, 0.4, 'sine', 0.09, -200), i * 60)); break;
      case 'supernova': this.noise(1.2, 0.5, 500, 0.5, 'lowpass', 60); this.blip(60, 1.2, 'sine', 0.32, -30); this.blip(160, 0.8, 'sawtooth', 0.13, -100); break;
      case 'zero': this.noise(0.5, 0.3, 6000, 2, 'highpass'); this.blip(2000, 0.6, 'sine', 0.11, -1700); break;
      case 'singularity': this.blip(800, 1.4, 'sine', 0.14, -700); this.noise(1.4, 0.28, 300, 1.5, 'bandpass', 1800); break;
    }
  },
};
