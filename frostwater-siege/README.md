# Frostwater Siege: Kingdoms of the Shattered Crossing

A single-player, turn-based tactics RPG for Windows. Offline, no accounts, no purchases.

## Play

**Installed or portable build.** Run `FrostwaterSiege-Setup-0.6.0.exe`, or run `FrostwaterSiege-Portable-0.6.0.exe` without installing, or unzip and run `Frostwater Siege.exe`. The build is unsigned, so Windows SmartScreen will warn: choose *More info*, then *Run anyway*.

**From source.** Needs Node 22.18 or later.

```
cd frostwater-siege
npm ci
npm start          # builds, then opens the desktop game
npm run serve      # or play in a browser at http://127.0.0.1:5173
```

Saves: `%APPDATA%\Frostwater Siege\saves` (desktop) or the browser's local storage (served). The two do not share saves. Uninstalling keeps saves.

## Controls

| Action | Mouse and keyboard | Controller |
|---|---|---|
| Move, attack, confirm | Left click, or arrows and Enter | D-pad or stick, A |
| Cancel | Right click, Esc | B |
| Abilities, cards | Click, 1–9, Z X C V B N, or Q/W to cycle | Triggers |
| Next target | Tab | Bumpers |
| End turn, undo move, delegate | E, U, D | Y, X, left stick click |
| Threatened tiles, log, skip animation | T, L, Space | View, –, right stick click |
| Pan, rotate, zoom | Drag, right-drag or [ ], wheel | Right stick rotates |

F11 toggles full screen. Settings > *Show frame rate* displays average and slowest-5% frame rates.

## Develop

```
npm run typecheck
npm test                                   # rules, content, campaign, saves
npm run build && node tools/e2e.mjs        # plays the real interface in Chromium; needs Playwright
node tools/simulate.ts 6 standard story 1  # balance: campaigns, enemy difficulty, player policy, first seed
npm run dist:win                           # Windows installer, portable and zip into release/
```

`dist:win` runs on Windows as is. On Linux the installer also needs Wine.

| Folder | Holds |
|---|---|
| `src/core`, `src/combat` | Types, seeded RNG, the rules. `resolve()` is the only function that changes a battle |
| `src/ai` | Planner used by enemies, Delegate and the simulator |
| `src/content` | Terrain, combinations, classes, cards, enemies, encounters, story |
| `src/campaign`, `src/persistence` | Campaign, expedition and battle generation; saves |
| `src/presentation`, `src/ui` | three.js scene, synthesised audio, screens. Reads state, never changes rules |
| `electron` | Desktop shell |

More: [development record](docs/DEVELOPMENT_RECORD.md), [known limitations](docs/KNOWN_LIMITATIONS.md), [release checklist](docs/RELEASE_CHECKLIST.md), [credits and licences](docs/CREDITS.md).
