# Bulldosh: plan

Drive a bulldozer, push gems into a pit, spend the money on a better dozer or the next area.
Part of Sod This. Three.js is the only runtime dependency.

## What the screenshot shows

- Loose gems lie in heaps on open ground, far smaller than the dozer: its blade is about a dozen gems wide.
- One pit marked for selling. Money is a single number.
- Prices are painted on the ground: a gate and a dozer at the same price, and a dearer one beside the pit.
- A locked gate holds back more gems. Richer gems are visible beyond it before you can reach them.
- Pushed gems leave trails at both ends of the blade.

The name, art, characters, palette and layout are not reused.

## Rules I had to guess (tell me if any are wrong)

1. **The pit has a grille over it.** Gems fall through; the dozer drives straight across and cannot fall in.
2. **The dozer always drives towards the stick.** Pulling back swings it round, blade down, bringing the load. It backs
   up, blade lifted, only when gems are packed too tight to turn in. This also means you can always get out.
3. **Capacity is blade height.** Gems stacked above it slide along the blade and off the ends.
4. **Too heavy for the engine** means the dozer slows to a crawl and also holds a lower heap, so it sheds gems.
5. **Reversing or turning into gems** shoves them aside, never along. Only the blade can carry.
6. **Parked** means the middle of the dozer is on the pad and it has nearly stopped, for a fifth of a second.
7. **Any pad takes about 1.3 seconds** to fill if you can afford it, whatever the price.
8. **Pads are bought once** and then disappear. Money never goes below zero.
9. **Upgrades apply at once.** There is no choosing between owned blades.
10. **All gems are there from the start.** Nothing respawns, which is what makes the game finite.
11. **The ending** is a last purchase in area five, not clearing every gem.

## Changed after playing it

- **Much faster**, with quicker acceleration and turning, and little slowdown under load. It felt sluggish.
- **No reversing in normal play.** It felt odd, and lifting the blade dropped the whole load on every turnaround.
- **Heaps grip the blade in turns**, so most of the load comes round too.
- **Spill rolls off the front corners** of the blade. It used to reappear beside the tracks.
- **The wider blade is also taller, with an engine to match**, so it always earns more and is never slower.
  `tests/feel.test.ts` checks this with a simple driver.

## Decided while building the full game

- **Weights rose gently** (1 to 2.1; since raised, see below). Steeper ones left anyone who opened gates early with a dozer that could barely move.
- **The magnet** draws in thin scatterings beyond the ends of the blade, only while driving. Heaps are too heavy for it.
- **Upgrades never make a stat worse**, whatever order they are bought in.
- **Rock below the dozer sinks** rather than fading, and the dozer glows through gems that hide it.
- **Arrows** at the screen edge point to the nearest pit when loaded, and to the nearest thing there is money for.

## Changed after the full game was played

- **Every area has its own pit.** North Bowl had none, and two others charged for theirs, so loads went a long way back.
  Mother Lode still sells a second one.
- **Upgrades cost less.** They took too long to earn, and the game dragged. Bots now finish in about 4 minutes instead of
  11 to 14, and wait a minute at most.
- **The first wider blade is 14 cells, not 12**, as on the test map. At 12 it was only "kinda" a treat.
- **The last three gems are heavier** (1.8, 3 and 5; they were 1.45, 1.75 and 2.1). A player found the late game badly
  weighted, which we took to mean too easy: the engine upgrades had outgrown the gems, and the last loads used about a
  third of the power. Now each of the last two areas starts too heavy, and its upgrades fix that. Not yet played by a
  person: check that opening every gate first is still fun.

## Sim

- 60 ticks a second. One unit is one cell, and a cell is one gem wide. Counts are integers per type, per cell.
- Only `+ - * /` and `sqrt` are used, because browsers may disagree on `sin` and `cos`. Heading is a unit vector.
  Stick input is a pair of small integers, so a recording is exact.
- **Dozer against walls** is a circle around the hull and blade. Turning is therefore never blocked by a wall.
- **Sweep**: each tick is cut into steps in which no part of the dozer moves more than half a cell. Every cell under the
  blade is emptied to just ahead of it, then along it, then past its ends. If the gems do not fit, the step is undone
  and the dozer stops.
- **Piles**: a gem rolls to a neighbour at least two lower (three on a diagonal). Every move lowers the pile, so it
  always comes to rest. Only cells near a change are visited; direction and tie-breaks alternate.
- **Edges**: from the places the dozer can stand, work out which cells every blade size can clear. The ground outside
  them rises two gems per cell, too steep for even one layer to rest on, so gems roll back into reach. It is worked out again when a gate opens.
- **Ledger**: on the ground + sold = start, for each type.
- **State** is one snapshot, used for saves and the state hash.

## Rendering

- One instanced mesh per gem type, surface gems only. The sim lists each move it made, and the renderer slides gems along
  those moves, so heaps flow rather than jump from cell to cell. Nothing goes back to the sim.

## Layout

`src/sim` rules, `src/content` JSON and loader, `src/render`, `src/input`, `src/audio` thin layers, `tools` bench and bots.
The seeded PRNG and state hash come from `packages/sim-core`.

## Stages

Stages 1 to 3 (this plan, the sim, one area to test on a phone), 4 (bots, five areas, polish) and 5 (README) are done.
