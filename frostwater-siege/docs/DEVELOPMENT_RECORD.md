# Development record: 0.6.0

## Starting point

The brief refers to an existing Frostwater Siege (RC 011, v0.5.0, Electron). None of it was in this repository, in the other repository checked, in any release, or in code search. This is a new build in its own folder. Nothing else in the repository was changed. Rollback point: commit `cdb60f1`, the last one before this work.

## What was built

| Feature | Main files | Evidence |
|---|---|---|
| Battle rules: seeded, one `resolve()` function, itemised forecasts | `src/combat` | `combat.test.ts`; rule checks over automated battles |
| 14 terrains, 15 combinations, 22 statuses | `src/content` | `content.test.ts`, `combat.test.ts` |
| 6 classes with 2 paths each, 46 abilities, 36 cards, 12 items of equipment | `src/content` | `content.test.ts`; use counts in the balance reports |
| Enemy planner with 5 commander styles, 3 skill levels, explained decisions | `src/ai` | Balance reports; Settings > *Explain enemy decisions* |
| Campaign: 6 regions, 30 stops per run, 23 battles, 12 events, 3 endings, 7 buildings | `src/campaign`, `src/content/world.ts` | `campaign.test.ts`; full runs through the interface |
| Expedition and Skirmish on generated maps | `src/campaign/generate.ts` | `campaign.test.ts`; a full run through the interface |
| Saves: checksum, backup, migration, exact mid-battle resume | `src/persistence` | `campaign.test.ts`; reload and corruption tests in the interface |
| 3D scene, effects, music and sound made in code, 4 quality levels | `src/presentation` | Screenshots; leak test. Audio not listened to |
| Mouse, keyboard and controller interface | `src/ui` | `tools/e2e.mjs` |
| Desktop app and Windows packages | `electron`, `package.json` | See Packaging |

## Test results, final code

| Check | Result |
|---|---|
| Rules, content, campaign and save tests | 86 of 86 pass |
| Interface: first battle, menus, saves | 29 of 29 pass |
| Interface: keyboard, simulated controller, memory, expedition | 12 of 12 pass |
| Interface: whole campaign, menu to ending | Passes, no console errors. 18 wins, 8 retried defeats |
| Weak automated players finish the campaign on Standard | 12 of 12 |
| Equal-skill automated players finish on Standard, Hard | 4 of 4, 4 of 4 |

The interface runs used Chromium with software rendering. Campaign and expedition runs used the game's own planner to play the battles, so they prove the game can be completed, not that people will find it clear or fun.

## Performance

- Enemy decisions: median 9 ms, 99% under 150 ms, longest 451 ms (Standard, container CPU under load).
- Scene: 34 draw calls and 21,000 triangles on Low; 47 and 31,000 on Balanced.
- Loading 25 more battles leaves no extra GPU objects.
- **Frame rate on real graphics hardware has not been measured.** Software rendering here gave 15 frames a second on Low, which says nothing about an RTX 4050.

## Problems found by testing, and fixed

- Seeds that differed only in the last digit behaved alike, so every expedition stage was in the same place.
- Ten GPU objects leaked per battle.
- Escape maps could be crossed in one turn. Exits now open in round 3 or 4.
- A weak player could lose to the Alder-King forever. Resolve now grows with each defeat.
- The Duelist fell in almost half its battles. It now has 24 health and 1 armour.
- Two units could share a tile when one was summoned into another's path.

## Packaging

Built on Linux with electron-builder and Wine.

- Verified: the installer installs, adds shortcuts and uninstalls under Wine, and keeps saves. For this, Wine's non-working PowerShell stand-in had to be replaced; the installer uses PowerShell to check whether the game is running.
- Verified: the packaged game data starts, plays and saves in Electron on Linux (`--smoke-test`).
- **Not verified: the game running on Windows.** Under Wine the process starts but never finished loading.

```
388df17b44986d71087b468450bc1cecfd3afbdb8c85cf6edb87a7f0a50c6bde  FrostwaterSiege-Portable-0.6.0.exe
a3c0fef6cc58dff58b50d0c4b2ec8d6c7ff65bd14f09816aa183cb27e611ee11  FrostwaterSiege-Setup-0.6.0.exe
5bd5169599ecc3e1e8cd6816a373af1cac9291180d9828ea447cff61e51fa59f  Frostwater Siege-0.6.0-win.zip
```
