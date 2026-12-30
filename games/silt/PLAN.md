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
3. **Drain rate.** Each matching bottom-row grain leaves with a 1 in 4 chance per tick (seeded), at 120 ticks a second. This is a feel setting.
4. **A block pops the moment it is full**, even if more of its colour is above it. It never overfills.
5. **Picking a block up stops its drain at once**, including when it is put back in the same place. Putting it back is not a move and does not use an undo step.
6. **Dragging may be diagonal in open space.** The block can never overlap anything, so this reaches exactly the cells that horizontal and vertical steps reach.
7. **Sand keeps moving during a drag**, and the player can move again before it settles.
8. **Blocks start empty.** Sand that starts unsupported falls when the level opens.
9. **Sand alone can never cause a dead end.** The grains left of a colour always equal the room left in its blocks. Only block geometry can trap the player; undo and restart are the way out.

## Known risk: the last few grains

Capacities add up to exactly the number of grains, so the last block of a colour needs every last grain. Partial drains mix the colours, and the strays then have to be chased one at a time. Measured while trying out layouts for the first level:

- One 43-move solution had cleared 95% of the sand by move 19. The last 5% took 23 more moves.
- Similar small layouts needed 33 to 76 moves, most of them for stragglers.

These come from quick searches, not proven shortest solutions. The rule is implemented as specified. Whether to change it is a decision for the stage 3 review.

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
