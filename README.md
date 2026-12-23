# NEON VICE: Sunset Heist — ULTIMATE 42 v4.1

Native JavaScript browser game (2D Canvas + Three.js) — zero build step, ES modules, runs on GitHub Pages.

## Features
- **World**: 18000×18000 map, 6 biomes (спальники, центр, промышленка, военная база/полигон, пригороды/лес/трасса, порт), 15 landmarks, 622 procedural buildings, 140 pickups
- **Modes**: 2D (Canvas) / 3D (Three.js r160) — instant `V` toggle preserving coordinates
- **Mechanics**: 234 mechanics (toggles & actions) in GOD menu — Паджерик, Армия 42 (U), ГОЛДА, лазеры (L), Bullet Time (X), волна (K), гонки, BEAT DRIVE, 16 пасхалок
- **Russian setting**: Panel/garage districts, neon highways, military base with BTRs/tanks/UAZ/helis, Kremlin admin, officials on flashing lights, convoy looting, callable reinforcements/airstrike
- **Progression**: 7 missions (m1–m7), 4 race tracks, turf capture income, VIP status, 14 outfits, σ-suit unlock at 16/16 eggs
- **Saves**: JSON export/import, autosave every 30s, `localStorage` key `neon_vice_save_v5`
- **Self-check**: `runSelfCheck()` validates DOM, state, 3D instances, NaN guards

## Run locally
```bash
# Any static server (ES modules need HTTP, not file://)
npx serve .
# or
python -m http.server 8000
```
Open `http://localhost:3000` or `http://localhost:8000`

## Deploy to GitHub Pages
1. Create new repo (e.g. `neon-vice-42`)
2. Push this folder contents to `main` branch
3. Settings → Pages → Source: `Deploy from a branch` → `main` / `/ (root)`
4. Site lives at `https://<user>.github.io/neon-vice-42/`

## Controls
| Key | Action |
|-----|--------|
| WASD | Move / Drive |
| Space | Jump / Handbrake (in car) |
| E | Interact (doors, missions, eggs, loot convoy) |
| F | Enter/Exit vehicle |
| H | Horn / Паджерик shout |
| L | Toggle lasers |
| X | Bullet Time |
| K | Radial wave |
| U | Toggle Army 42 |
| G | Toggle fly mode |
| C | Cycle camera preset |
| B | Toggle toon style |
| R | Reload / Switch radio (in car) |
| Q | Weapon wheel |
| P | Photo mode |
| V | Toggle 2D ↔ 3D |
| M | Mute |
| Tab / Esc | Pause menu |

Touch: joystick (left), look zone (right), action buttons.

## Debug
- `runSelfCheck()` in console — full state validation
- `window.__nv` — debug handle: `{E, player, vehicles, peds, footCops, army, turfs, session, flags, settings, camera, timers, game, weather, renderer2D, renderer3D, photoCam, input, eggsFound, radar: locations}`

## Credits
Three.js r160 (local vendor), original concept from Tech Fur monolith. All code native JS, no build tools.

## License
MIT — do whatever, just keep the vibe.