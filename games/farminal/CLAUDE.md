# Farminal

A farming game, drawn on a 2D canvas. **Spoilers: this file and PLAN.md describe later parts of the game.** Read PLAN.md before adding a phase.

## Status

Phases 1 (farming), 2 (factories, animals, orders), 3 (land and drones), 4 (the world map), 5 (the false ending), 6 (the stars) and 7 (the last field, and the real ending) are all playable, with a zoom out between 3 and 4 and another between 5 and 6. The owner found phase 1 too easy and wanted a farmhouse to upgrade, a more guided start and a line round reachable tiles; all are in. The owner played phase 2 to its end. The owner finished phase 3 on day 255, where bots take 120 to 165 for sensible play: they enjoyed it, and the zoom out. They finished the first phase 4 in 554 months, about 10 minutes, and called it "kinda dull", so it was made shorter and given blight and united towns. Neither that version nor phases 6 and 7 are known to have been playtested. Not done yet: save export and import, the README, and the homepage.

## Commands

```
npm run phone      # dev server on port 5216; the menu has "Test: the zoom out", and ?debug sets window.farminal
npm run check      # type check, tests and build
npm run bench      # one day on a full farm; target under 4 ms
npm run pace       # bots play all the phases so far at a guessed human speed; not a playtest, so say so when reporting it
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
- `src/sim/valley.ts` holds phase 3. The map is always 60x60: 16 plots of 15x15, and the farm starts with the middle 4. Unowned tiles are `T.wild`. Check `Farm.owns` or `inside`, never the edge of the map.
- Drones (`Farm.workDrones`) work plots that have a plan, and need no road. They pick, then sow, then till. They announce nothing per tile, because there would be thousands. `Farm.yesterday` is for the panel only, and is not saved.
- From phase 3 only drones make ideas. Selling whole fields made so many that there was nothing to choose.
- A day on a full farm takes about 3.4 ms, close to the target. Farmhands and drones search the whole map every hour: run `npm run bench` after touching either.
- Upgrades marked `valley`, depots, land and drones must stay out of sight until phase 3.
- `src/sim/world.ts` holds phase 4, apart from the farm: 30x30 squares in 36 blocks of 5x5, because a square is too small to tap. `Farm.world` is null until the tower is built. While the world is shown the farm's days stand still, and the other way round.
- Blight spreads between neighbouring blocks used for the same thing, so the layout matters. Ignoring it must cost time but never the game, and handling it well must cost little: `tests/world.test.ts` checks both. Keep outbreaks few.
- Phase 5 (`src/ending.ts`) is only shown, never simulated. The sim's part is `phase = 5` once every square is farmed.
- `src/sim/space.ts` holds phase 6. 38 fixed stars in four groups, 30x36 rather than the original's 60x20, so that they fit one screen and can be tapped. Farms are only safe in touch with home, along links; only gates join the groups. Playing carelessly must cost time, but every bot must finish: a star brought back keeps its word for 40 years, and strays never outnumber a third of the farms, so nobody can be stuck.
- With four gates the player could spend them all near home and leave 21 stars with no way to get signal, which the owner hit. There are six now, the panel offers to move one, and `tests/space.test.ts` proves that following the panel's advice always works.
- To the player it is always signal, relays and going astray. The owner could not follow "check copies" and "in touch", so keep those words (`checks`, `touch`) in the code only.
- `render/stars.ts` takes a picture of the player's own world off the screen and curls it into a ball. Never swap in a generic planet.
- Phase 7 (`src/last.ts`) is only shown. The sim keeps `phase = 7` and which ending was chosen.
- `ui.say` shows inside whichever dock `ui.speakFrom` was given. The farm's dock is hidden away from the farm, and messages over the world were once invisible for that reason.
- The river's course is in `RIVER` in the sim and in `riverAt` in `render/ground.ts`. A test keeps them the same.
- The world map draws each farmed square as a copy of the player's own farm (`render/globe.ts`).
- Anything new that `snapshot` can hold needs a check in `restore` that allows it, and a test that restores a farm which has it. `restore` once refused every farm with a depot.
- Hedges are not tiles. They grow on the lines between tiles, numbered in `src/sim/edges.ts`, so they take up no land: the owner found that hedges which filled tiles cost too much of it. For hedges alone, a `build` command's `at` lists lines.
- A pipe can run under a road: the tile is a road and `under` is 1. Clearing takes the road first.
- Dragging to till and to water are ideas to buy (`dragTill`, `dragWater`), at the owner's request. Only `main.ts` checks them: the sim takes one tile at a time either way. Both work like hedges, at the owner's request: drag out a box, and it is all done when the finger lifts. Sowing and picking can always be dragged.
- What a taken order asks for is saved until it is sent: it does not sell overnight, and factories leave it alone. Animals still eat it, so that an order never starves them.
- A silo can be set aside for one good (`holds`). That good fills its own silos first and then the shared ones; nothing else may use them. They stay full overnight. Ask `Farm.roomFor`, never `room - stored`.
- **Never serve the owner's phone from the folder being edited.** Doing that destroyed their real farm: the page reloaded half way through a change, could not read the save, and a new farm was written over it. Serve a separate checkout of finished commits.
- A save that cannot be read is kept under `sodthis:farminal:lost`, and the menu offers it once it can be read.
- Both panels fold away, and stay that way. When the tools are hidden, no tool may stay in hand.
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
