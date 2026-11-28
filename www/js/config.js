// Orbital Alchemist — configuration: physics constants, elements, recipes, enemies, upgrades, waves, leaderboard
const W = 540, H = 960;
const CFG = {
  W, H,
  core: { x: W / 2, y: H * 0.46, r: 44, hp: 100, maxHp: 100, G: 5.5e7, soft: 90 },
  orb: {
    r: 13, life: 10, launchMax: 950, dragToVel: 3.2,
    dmgBase: 6, dmgSpeed: 0.028,
    assistBoost: 1.35, assistDmg: 1.5,
  },
  preview: { seconds: 2.0 },
  elements: {
    fire: { key: 'fire', name: 'FIRE', color: '#ff5a26', light: '#ffc36b', dark: '#8a1e00' },
    ice:  { key: 'ice',  name: 'ICE',  color: '#4fd8ff', light: '#c9f4ff', dark: '#0a5f86' },
    volt: { key: 'volt', name: 'VOLT', color: '#c07bff', light: '#ffe95e', dark: '#4b1d8f' },
    void: { key: 'void', name: 'VOID', color: '#b13bd6', light: '#ff4fd8', dark: '#3d0a52' },
  },
  elementKeys: ['fire', 'ice', 'volt', 'void'],
  recipes: {
    'fire+ice':  { id: 'steam',       name: 'STEAM NOVA',     color: '#dfe9ee' },
    'fire+volt': { id: 'plasma',      name: 'PLASMA STORM',   color: '#e8c84a' },
    'ice+volt':  { id: 'conductor',   name: 'SUPERCONDUCTOR', color: '#7ef0ff' },
    'fire+void': { id: 'supernova',   name: 'SUPERNOVA',      color: '#ff8a3d' },
    'ice+void':  { id: 'zero',        name: 'ABSOLUTE ZERO',  color: '#aee6ff' },
    'void+volt': { id: 'singularity', name: 'SINGULARITY',    color: '#d24dff' },
  },
  enemies: {
    swarmer:  { hp: 2, speed: 95, r: 13, color: '#ff4040', dmg: 8,  score: 10 },
    brute:    { hp: 8, speed: 38, r: 24, color: '#ff9030', dmg: 20, score: 30 },
    splitter: { hp: 4, speed: 60, r: 18, color: '#7dff5a', dmg: 14, score: 20 },
    orbeater: { hp: 6, speed: 48, r: 20, color: '#38c8c8', dmg: 16, score: 25 },
  },
  boss: { hp: 60, speed: 26, r: 52, color: '#ff2f6d', dmg: 35, shields: 3, shieldHp: 20, score: 200 },
  waveDuration: 30,
  upgrades: [
    { id: 'twin',     name: 'Twin Launch',   desc: 'Every shot also fires a smaller twin orb.' },
    { id: 'eternal',  name: 'Eternal Orbit', desc: '+50% lifetime for orbiting orbs.' },
    { id: 'well',     name: 'Gravity Well',  desc: 'Your orbs gently pull enemies as they pass by.' },
    { id: 'catalyst', name: 'Catalyst',      desc: '+40% radius and damage on all alchemy reactions.' },
    { id: 'flare',    name: 'Solar Flare',   desc: 'Every Gravity Assist launches 3 fire sparks.' },
    { id: 'shield',   name: 'Core Shield',   desc: '+30 Core HP repair and a shockwave when the core is hit.' },
  ],
};

// ---------- Global leaderboard (Firebase Realtime Database, optional) ----------
// Web app config of the `orbital-alchemist` Firebase project (console.firebase.google.com -> Project settings -> Your apps).
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyB0GLak7omquGOQHeFkj-FxXhhzCOlnV9A',
  authDomain: 'orbital-alchemist.firebaseapp.com',
  databaseURL: 'https://orbital-alchemist-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'orbital-alchemist',
  appId: '1:1026741758257:web:9b5c29f411764cc877e810'
};
const LEADERBOARD = {
  node: 'orbitalalchemist', // RTDB node for this game's board
  topN: 20,                 // how many entries we load
  maxStored: 100,           // prune beyond the best 100
  enabled: FIREBASE_CONFIG.apiKey !== 'PASTE_API_KEY'
};
