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
  // prune: keep only the top maxStored
  try {
    LB.db.orderByChild('score').limitToLast(LEADERBOARD.maxStored + 1).once('value', snap => {
      const keys = [];
      snap.forEach(c => { keys.push(c.key); return false; });
      const drop = keys.slice(0, Math.max(0, keys.length - LEADERBOARD.maxStored));
      drop.forEach(k => { try { LB.db.child(k).remove(); } catch (e) {} });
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
    LB.db.orderByChild('score').limitToLast(LEADERBOARD.topN).once('value', snap => {
      const arr = [];
      snap.forEach(c => { arr.push(c.val()); return false; });
      arr.reverse(); // best first
      LB.entries = arr;
      LB.loadedAt = Date.now();
      try { SAVE.lbCache = arr; persistSave(); } catch (e) {}
      if (SAVE.best > 0) {
        LB.db.orderByChild('score').startAt(SAVE.best + 1).once('value', s2 => {
          LB.rank = (s2.numChildren ? s2.numChildren() : 0) + 1;
          if (cb) cb();
        });
      } else { LB.rank = 0; if (cb) cb(); }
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
