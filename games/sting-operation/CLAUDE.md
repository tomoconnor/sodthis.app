# Sting Operation

Mobile-first tower defence: wasps try to carry off a cake from a wrecked bakery. TypeScript (strict), Vite, Vitest. Three.js is the only runtime dependency. Part of the Sod This collection. PLAN.md has the rules, the guesses, what was added to the brief, and the balance results.

## Status

Complete: 12 levels, 13 items with upgrades, five wasps, power and fuse, story, ending, bots, sound and saving. The owner played an early version of level 2 and approved it. **They have not yet played the other levels.** Still to ask: is the climb in difficulty fair, are the jar, candle, microwave and zapper worth buying, and has the sound stopped again?

## Commands

```
npm run phone      # dev server for a phone on the same Wi-Fi, port 5214; add ?debug to the URL for window.sting
npm run check      # type check, tests and build
npm run balance    # every bot plays every level; add -- <level ids> or --seeds=3
npm run without    # can the levels be won with one item off sale?
npm run worth      # slices gained by one of an item, against its price in crumbs
npm run tastes     # what the adaptive bot should prefer
npm run bench      # tick time; target is under 4 ms at p99
npm run record     # records a new winning game for every level: only after changing the rules or a level on purpose
```

## Rules for the code

- `src/sim` is deterministic: no DOM, Three.js, `Date`, `performance` or `Math.random`, and no `sin`, `cos`, `atan2`, `hypot`, `pow` or `**`. Use `+ - * /` and `Math.sqrt`; directions are unit vectors.
- Everything a player does is a `Command`. `Sim.allows` decides what is legal, and the interface asks it or lets it refuse.
- `sim.happened` is for drawing and sound. The sim never reads it.
- New mutable state must go into `hash`.
- Slices change only through `take`, `kill`, `arrive` and `returnSlice`, so that they always add up to 8.
- **Wasps must never get stuck.** They only aim for a cell that `Room.direct` allows from where they are. A test starts one in every corner of every cell. Anything that pushes wasps must keep that true.
- `tests/campaign.ts` plays whole games of every level, because a stuck wasp means a wave that never ends. It has happened twice: against a wall corner, and just short of the cake.
- **Every place wasps must cross needs at least two gun spots in reach, right up to the walls.** They learn to use any gap. A test checks every level: if it fails, add spots, do not lower the limit.
- Costs are whole numbers and capped, so danger never closes a route.
- `Sim.forecast` must not change the sim or use its random numbers.
- Balance a level with its `pay`, `nerves` and waves. Changing an item changes every level, and every recorded win.
- Tools and tests use the real sim. Do not reimplement rules there.

## Other

- No merging, energy, lives, shop, ads, purchases or accounts. Only the spray bottle may slow wasps.
- Danger is spikes, smell is dots, workers and scouts differ in shape: nothing is told by colour alone.
- **The room stays plain and cool, and bright colour is kept for wasps, cake, defences and markings.** The owner found the first version, with checked tiles and clutter, hard to read.
- Dropped slices float above everything, because one behind the cake could not be seen.
- `render/merge.ts`, `render/quality.ts` and `audio/vibrate.ts` began as copies of Bulldosh's. Sharing them means changing Bulldosh, so ask first.
- Say what is new: the first time a wasp or a nest appears, a card introduces it. The owner did not know what the blue wasps were.
- **Bots find levels far easier than people do.** The first version felt far too steep to the owner although the best bot lost nothing.
- Bot results do not show that the game is fun. Say so wherever they are reported.
