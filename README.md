# Orbital Alchemist

Arcade-roguelite orbital slingshot alchemy — pure HTML5 Canvas 2D + Web Audio, zero external assets (all art & sound procedural). Runs locally from `www/index.html`, deploys to GitHub Pages, and wraps into native Android/iOS apps with Capacitor.

## Play (web)

Open `www/index.html` in a browser, or:

```
npm run serve    # http://localhost:8080
```

## GitHub Pages

Push to `main` — `.github/workflows/pages.yml` deploys `www/` to GitHub Pages automatically (Settings → Pages → Source: GitHub Actions). The game will be at:

```
https://<github-user>.github.io/orbital-alchemist/
```

## Android / iOS (Capacitor)

```
npm install
npx cap add android      # first time only
npx cap add ios          # first time only (macOS + Xcode)
npm run build:android    # cap sync android && open Android Studio
npm run build:ios        # cap sync ios && open Xcode
```

`capacitor.config.json` uses `webDir: "www"`, appId `com.orbitalalchemist.game`. To make the app load the live Pages URL instead of the bundled copy, set in `capacitor.config.json`:

```json
"server": { "url": "https://<github-user>.github.io/orbital-alchemist/", "cleartext": false }
```

## Leaderboard

Global board via Firebase Realtime Database (optional). Paste your web app config into `FIREBASE_CONFIG` in `www/js/config.js` (node: `orbitalalchemist`). Without a config the game keeps a local leaderboard in localStorage.

## How to play

- Drag anywhere and release to slingshot the current element orb (drag side chooses clockwise/counter-clockwise orbit).
- The dashed line is the exact predicted trajectory (gold = closed orbit). Whip close past the core for a Gravity Assist (+35% speed, +50% damage).
- Collide two different elements in orbit to trigger one of 6 alchemy reactions: Steam Nova, Plasma Storm, Superconductor, Supernova, Absolute Zero, Singularity.
- Every 30s wave ends with a 3-card upgrade draft. Boss every 3rd wave — its rotating shields only break with reactions or very fast hits.
