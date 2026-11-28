// Orbital Alchemist — save.js: localStorage persistence (callsign, best score, leaderboard cache)
'use strict';
let SAVE = null;
function loadSave() {
  try { SAVE = JSON.parse(localStorage.getItem('orbitalalchemist_save')) || null; } catch (e) { SAVE = null; }
  if (!SAVE || typeof SAVE !== 'object') SAVE = {};
  if (typeof SAVE.name !== 'string' || !SAVE.name)
    SAVE.name = 'PLAYER-' + Math.random().toString(16).slice(2, 6).toUpperCase();
  if (typeof SAVE.best !== 'number') SAVE.best = 0;
  if (!Array.isArray(SAVE.lbCache)) SAVE.lbCache = [];
}
function persistSave() {
  try { localStorage.setItem('orbitalalchemist_save', JSON.stringify(SAVE)); } catch (e) {}
}
