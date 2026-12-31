# Farminal

A farming game, drawn on a 2D canvas. **Spoilers: this file and PLAN.md describe later parts of the game.** Read PLAN.md before adding a phase.

## Status

Phases 1 (farming) and 2 (factories, animals, orders) are playable, with a rough version of the phase 4 zoom out. The owner found phase 1 too easy and wanted a farmhouse to upgrade, a more guided start and a line round reachable tiles; all are in. Waiting to hear how phase 2 plays.

## Commands

```
npm run phone      # dev server on port 5216; the menu has "Test: the zoom out", and ?debug sets window.farminal
npm run check      # type check, tests and build
npm run pace       # bots play both phases at a guessed human speed; not a playtest, so say so when reporting it
```

## Rules

- **Keep the later phases secret.** Nothing on the homepage, title, opening screen, menus or locked upgrades may hint at them. The homepage says only "A relaxing farming game."
- "The farm waits for the player": no offline earnings, timers, energy, daily rewards, ads, purchases, accounts, analytics or notifications.
- Every phase needs real decisions, never waiting for a number to fill.
- It was inspired by the owner's terminal game but is a different game. Do not copy its rules to match it, and do not touch its repo.
- All art and sound is made in code. Bulldosh's colours and chunky shapes are the model.

## Code

- `src/sim` is deterministic: no DOM, `Date`, `Math.random`, trigonometry or powers. Everything the player does is a `Command` given to `Farm.run`; `refusal` says why not, in words the player sees.
- `src/sim/yard.ts` holds phase 2's goods, recipes and animals. At night everything sells but what `Farm.needed` keeps back for factories, animals and orders.
- Hedges are not tiles. They grow on the lines between tiles, numbered in `src/sim/edges.ts`, so they take up no land: the owner found that hedges which filled tiles cost too much of it. For hedges alone, a `build` command's `at` lists lines.
- A pipe can run under a road: the tile is a road and `under` is 1. Clearing takes the road first.
- Dragging to till and to water are ideas to buy (`dragTill`, `dragWater`), at the owner's request. Only `main.ts` checks them: the sim takes one tile at a time either way. Both work like hedges, at the owner's request: drag out a box, and it is all done when the finger lifts. Sowing and picking can always be dragged.
- What a taken order asks for is saved until it is sent: it does not sell overnight, and factories leave it alone. Animals still eat it, so that an order never starves them.
- A silo can be set aside for one good (`holds`). That good fills its own silos first and then the shared ones; nothing else may use them. They stay full overnight. Ask `Farm.roomFor`, never `room - stored`.
- A new version of the save needs a step in `STEPS` in `save.ts` that brings the last one along: the owner's farm is real.
- New mutable state must go into `snapshot`, `restore` and `hash`. `happened` is for sound and pictures only, and never read by the sim.
- `tests/play.test.ts` pins a hash. Change it only when the rules were meant to change.
- Bots, tests and tools use the real sim.
- A tap on the farm must never also click: `touchend` on the canvas is cancelled, or the click lands on whatever panel the tap opened.
- With a tool held, one finger works and two move the farm. With none, one finger moves it. A second finger must never do work.
- The zoom out must start from the player's real farm, with no cut. `View.prepare` draws its pictures a slice at a time and makes the browser finish them first; without that it stutters.
- `View` draws at about 30 frames a second when nothing is happening, to keep phones cool.
- The owner had the house and centre buttons taken away. Tapping the house opens it with any tool in hand, an arrow over it says a better one can be paid for, and the menu centres the farm. The orders button shows only when there are orders.
- `src/sim/lessons.ts` is the guided start: one small job at a time, with the button to press pulsing. New systems need a lesson. Other hints are one short line, shown once.
- The farmhouse (`HOUSES`) is the way through the game. Money buys it; ideas buy upgrades. Birdsong was tried and annoyed the owner.
