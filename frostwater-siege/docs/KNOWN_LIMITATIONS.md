# Known limitations

**Not verified**
- The game has not been seen running on real Windows. See step 1 of the release checklist.
- Frame rate on the target laptop (i5-13420H, RTX 4050). It was developed on a machine with no GPU.
- Music and sound were never listened to. Tests only show that playing them raises no errors.
- A physical controller. The mapping was tested with a simulated one.
- Whether it is fun. Nobody but automated players has played it. Simulation shows the game can be finished, not that it is enjoyable.

**Design**
- It may be too easy for strong players. Automated players as skilled as the enemy win 96% of battles first time on Standard and 94% on Hard. Hard improves enemy decisions, never their numbers.
- Automated players rarely use Ember Rain, Hollow Mist or Arc Lightning. Those may be weak, or the planner may undervalue them.
- Challenge mode from the brief is not built. Campaign, Expedition and Skirmish are.
- Figures are stylised low-poly shapes with simple motion, not rigged animation.

**Technical**
- No connection to an earlier Frostwater Siege (RC 011, v0.5.0). Its source was not in any repository this work could reach, so this is a new build and cannot read its saves.
- The executables are unsigned.
- English only. No screen-reader support for the battlefield; menus are labelled.
- Skirmishes are not saved part-way.
