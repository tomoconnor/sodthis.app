# Silt: plan

A falling-sand sim crossed with a sliding block puzzle. Mobile first, no runtime dependencies.

## What the screenshots show

- Trays occupy the same cell grid as the blocks. A tray's floor lies on a cell boundary, and trays can sit at different heights with their own corridor below.
- A block touching the tray floor fills across its width. Grains of another colour rest above an open block without entering it.
- Piles collapse at about 45 degrees and the colours mix as they slide.
- Blocks keep a partial fill (70%, 87%) after being moved away. A full block lifts off and its cells become free.
- Board edges are irregular: large walled areas either side of a narrower shaft.

The name, logo, palette, bevelled art and layouts are not reused.

## Rules I had to guess

1. **Partial overlap drains.** A block that is only partly under a tray drains through the columns they share.
2. **Only the block's top edge collects**, and it must touch the tray floor. Blocks lower down get nothing, and sand never passes through a block.
3. **Drain rate.** Matching bottom-row grains all leave together every 4th tick, at 120 ticks a second. Draining them at random, as first built, had the same average speed but left a ragged edge that stranded strays even under full-width blocks.
4. **A block pops the moment it is full**, even if more of its colour is above it. It never overfills.
5. **Picking a block up stops its drain at once**, including when it is put back in the same place. Putting it back is not a move and does not use an undo step.
6. **Dragging may be diagonal in open space.** The block can never overlap anything, so this reaches exactly the cells that horizontal and vertical steps reach.
7. **Sand keeps moving during a drag**, and the player can move again before it settles.
8. **Blocks start empty.** Sand that starts unsupported falls when the level opens.
9. **Sand alone can never cause a dead end.** The grains left of a colour always equal the room left in its blocks. Only block geometry can trap the player; undo and restart are the way out.

## The last few grains

Capacities add up to exactly the number of grains, so the last block of a colour needs every last grain. Early layouts spent more than half their moves on the final 5%. Three things came out of that:

- The drain rule changed (see 3 above), which removed most of the strays.
- Levels lean on trays that match their blocks' widths. Landslide is the deliberately messy one.
- **Decided at the stage 3 review:** exact is the default. An optional "sweep" setting lets a colour's last block, once 95% full, call in its remaining grains. Popping early was rejected.

## Difficulty tiers

The first ten levels took about five minutes to finish, so they became the easy tier. Medium, hard and insane were made by generating boards, solving them, and choosing by how far ahead a player has to plan rather than by move count. All levels are open from the start.

## Design

- `src/sim`: typed-array state, seeded PRNG, 120 Hz tick. Drag positions are integers (1/1024 cell), so collision has no rounding error. A settled sim does not advance its tick or PRNG, so idle time cannot change a result.
- `src/levels`: JSON and a validating loader. Capacities use the largest-remainder method, with ties going to the earlier block.
- `src/render`, `src/input`, `src/audio`: read the sim or send it commands. Particles live only in the renderer.
- `tools`: solver and level checker, importing `src/sim` directly.

## Stages

1. This plan.
2. Sim, loader and tests.
3. One playable level. **Stop for feedback on feel.**
4. Solver, 10 levels, sound, undo and level select, colour-blind symbols, saved progress.
5. README.
