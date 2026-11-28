// Orbital Alchemist — mobile.js: native/mobile hooks (haptics, safe-area insets, audio suspend on hide, portrait lock). No-ops on desktop.
'use strict';
let hapticsOn = true;
try { hapticsOn = localStorage.getItem('orbitalalchemist_haptics') !== '0'; } catch (e) {}
function setHaptics(on) {
  hapticsOn = !!on;
  try { localStorage.setItem('orbitalalchemist_haptics', on ? '1' : '0'); } catch (e) {}
}
function haptic(pattern) {
  try { if (hapticsOn && navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
}

// app goes to background -> suspend audio; foreground -> resume
document.addEventListener('visibilitychange', () => {
  if (document.hidden) AudioSys.suspend();
  else AudioSys.resume();
});

// try to lock portrait (works inside the Capacitor app / fullscreen)
function lockPortrait() {
  try {
    if (window.screen && screen.orientation && screen.orientation.lock)
      screen.orientation.lock('portrait').catch(() => {});
  } catch (e) {}
}
lockPortrait();
