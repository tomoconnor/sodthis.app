# Farminal

A farming game, drawn on a 2D canvas. **Spoilers: this file and PLAN.md describe later parts of the game.** Read PLAN.md before adding a phase.

## Status

Phase 1 (farming) is playable, with a rough version of the phase 4 zoom out. The owner found it too easy and wanted a farmhouse to upgrade and a more guided start; both are in. Phase 2 is next.

## Commands

```
npm run phone      # dev server on port 5216; the menu has "Test: the zoom out", and ?debug sets window.farminal
npm run check      # type check, tests and build
npm run pace       # bots play phase 1 at a guessed human speed; not a playtest, so say so when reporting it
```

## Rules

- **Keep the later phases secret.** Nothing on the homepage, title, opening screen, menus or locked upgrades may hint at them. The homepage says only "A relaxing farming game."
- "The farm waits for the player": no offline earnings, timers, energy, daily rewards, ads, purchases, accounts, analytics or notifications.
- Every phase needs real decisions, never waiting for a number to fill.
- It was inspired by the owner's terminal game but is a different game. Do not copy its rules to match it, and do not touch its repo.
- All art and sound is made in code. Bulldosh's colours and chunky shapes are the model.

## Code

- `src/sim` is deterministic: no DOM, `Date`, `Math.random`, trigonometry or powers. Everything the player does is a `Command` given to `Farm.run`; `refusal` says why not, in words the player sees.
- New mutable state must go into `snapshot`, `restore` and `hash`. `happened` is for sound and pictures only, and never read by the sim.
- `tests/play.test.ts` pins a hash. Change it only when the rules were meant to change.
- Bots, tests and tools use the real sim.
- With a tool held, one finger works and two move the farm. With none, one finger moves it. A second finger must never do work.
- The zoom out must start from the player's real farm, with no cut. `View.prepare` draws its pictures a slice at a time and makes the browser finish them first; without that it stutters.
- `View` draws at about 30 frames a second when nothing is happening, to keep phones cool.
- `src/sim/lessons.ts` is the guided start: one small job at a time, with the button to press pulsing. New systems need a lesson. Other hints are one short line, shown once.
- The farmhouse (`HOUSES`) is the way through the game. Money buys it; ideas buy upgrades. Birdsong was tried and annoyed the owner.
