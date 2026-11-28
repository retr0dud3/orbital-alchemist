// Orbital Alchemist — leaderboard.js: global board via Firebase Realtime Database (optional), localStorage fallback
'use strict';
let LB = { entries: [], rank: 0, loadedAt: 0, enabled: false, db: null, error: null };
let lbSubmitted = false; // one submit per run

function lbInit() {
  LB.enabled = LEADERBOARD.enabled && typeof firebase !== 'undefined';
  if (!LB.enabled) {
    LB.entries = (SAVE && SAVE.lbCache) || [];
    if (LEADERBOARD.enabled && typeof firebase === 'undefined') LB.error = 'firebase SDK blocked/offline';
    return;
  }
  try {
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    LB.db = firebase.database().ref(LEADERBOARD.node);
  } catch (e) { LB.enabled = false; LB.error = String((e && e.message) || e); }
}

function lbLocalSubmit(score, wave) {
  const entry = { name: SAVE.name, wave, score, ts: Date.now() };
  SAVE.lbCache.push(entry);
  SAVE.lbCache.sort((a, b) => b.score - a.score);
  SAVE.lbCache = SAVE.lbCache.slice(0, LEADERBOARD.topN);
  LB.entries = SAVE.lbCache;
  persistSave();
}

// submit current run (on game over)
function lbSubmit(score, wave) {
  if (lbSubmitted) return;
  lbSubmitted = true;
  if (SAVE.best < score) { SAVE.best = score; persistSave(); }
  if (!LB.enabled || !LB.db) { lbLocalSubmit(score, wave); return; }
  const entry = { name: String(SAVE.name || 'PLAYER').slice(0, 12), wave, score, ts: Date.now() };
  try { LB.db.push(entry); } catch (e) {}
  // prune: keep only the top maxStored (read whole node, sort client-side — no .indexOn needed)
  try {
    LB.db.once('value', snap => {
      const all = [];
      snap.forEach(c => { all.push({ key: c.key, score: (c.val() || {}).score || 0 }); return false; });
      all.sort((a, b) => b.score - a.score);
      all.slice(LEADERBOARD.maxStored).forEach(e => { try { LB.db.child(e.key).remove(); } catch (err) {} });
    });
  } catch (e) {}
  lbRefresh();
}

// load top-N (+ personal rank when a global best exists)
function lbRefresh(cb) {
  if (!LB.enabled || !LB.db) {
    LB.entries = (SAVE && SAVE.lbCache) || [];
    if (cb) cb();
    return;
  }
  try {
    LB.db.once('value', snap => {
      const arr = [];
      snap.forEach(c => { arr.push(c.val()); return false; });
      arr.sort((a, b) => (b.score || 0) - (a.score || 0)); // best first, client-side
      LB.entries = arr.slice(0, LEADERBOARD.topN);
      LB.loadedAt = Date.now();
      try { SAVE.lbCache = LB.entries; persistSave(); } catch (e) {}
      LB.rank = SAVE.best > 0 ? arr.filter(e => (e.score || 0) > SAVE.best).length + 1 : 0;
      if (cb) cb();
    });
  } catch (e) { if (cb) cb(); }
}

// render the board into a DOM element
function renderBoard(el) {
  if (!el) return;
  const title = LB.enabled ? 'GLOBAL LEADERBOARD' : 'LOCAL LEADERBOARD (offline)';
  let html = '<div class="boardtitle">' + title + '</div>';
  if (!LB.entries.length) html += '<div class="boardempty">No scores yet — be the first.</div>';
  LB.entries.slice(0, 10).forEach((e, i) => {
    const me = (e.name === SAVE.name && e.score === SAVE.best) ? ' me' : '';
    html += '<div class="row' + me + '"><span>#' + (i + 1) + '</span><span>' +
      String(e.name || '???').replace(/[<>&]/g, '') + '</span><span>W' + (e.wave || 1) +
      '</span><span>' + (e.score || 0) + '</span></div>';
  });
  if (SAVE.best > 0 && LB.rank > 0) html += '<div class="boardyou">YOUR BEST: ' + SAVE.best + ' — RANK #' + LB.rank + '</div>';
  else if (SAVE.best > 0) html += '<div class="boardyou">YOUR BEST: ' + SAVE.best + '</div>';
  el.innerHTML = html;
}
