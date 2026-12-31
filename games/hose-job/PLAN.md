# Hose Job: plan

Working title. Bounce a stream of balls through a maze, break the right door, let the water out onto a burning car.
Part of "Not In-Game Footage". No runtime dependencies.

## What the screenshot shows

- A square grid of numbered bricks with corridors one cell wide. A ball is about half a cell across.
- Doors are single bricks several cells long, with one shared number.
- The tank is walled on every side. One door leads to the fire; the other leads into the maze, where the water is lost.
- The stream enters at the bottom, about one cell between balls, and follows a nearly identical path ball after ball.
- Each brick touched has lost a different amount (586 to 598), so every bounce costs exactly 1.

The name, logo, palette, art and layout are not reused.

## Rules I had to guess (tell me if any are wrong)

1. **The launcher never moves.** Other games of this type move it to where the last ball landed.
2. **A volley ends when every ball is spent and the water is still.** Nothing changes while you aim, so waiting
   never alters a result.
3. **The ceiling is solid**, like the sides. Only the bottom is open, for both balls and water.
4. **Balls pass through the fire and the burning thing.** Neither blocks water either.
5. **The fire uses up water that lands in it**, until it has had what it needs. Then it is out and you win at once.
6. **You lose as soon as water on the board + water already used is less than the fire needs.** Water stuck in a
   dead end still counts as on the board, because a later shot might free it.
7. **Hitting two bricks at the same instant** (an inside corner) costs each of them 1.
8. **Water finds its own level**, including back up the far side of a U-bend. Trapped air is ignored.
9. **Walls in the first level are numbered 600.** The brief says to use steel for permanent walls, and also to keep
   every new brick type out of the first level. I read that as: 600s in level one, steel from its introduction on.
10. **Steel, one-way bricks and deflectors never break.** One-way bricks let balls through in one direction and
    always hold back water. A bomb damages all eight neighbours when it breaks, and can set off other bombs.
11. **Pierce and double damage apply to the whole volley** from the moment any ball touches them. **Split** stays open
    for the rest of the volley and splits each ball once. A pickup that was touched is gone after that volley.
12. **A ball expires after 25 seconds.** Sliding down onto the buttons (or, with a mouse, below the
    launcher) cancels the shot.

## Changed after playing it

- **Aiming by thumb is relative.** Pointing at the finger was hard: near the edge a pixel was worth almost half a
  degree, and the thumb hid the target. Now sliding sideways turns the line from where it was, slowly for precision.
  A mouse still points directly.
- **Water runs over the burning thing and pools round it** instead of vanishing at the edge of the fire's box.

- **All levels are open from the start.** Wins are only ticked off.
- **A level's saved solution must still win with every shot up to 5 aim steps out**, and must fail without its pickup.
- **Soft Serve has only ten balls.** Splitting an aimed stream scattered it too much to be fair, so its fork sits in a
  closed room where every ball finds it, and the doubling is what wins.

## Sim

- 60 ticks a second. One unit is one brick. `src/sim` compiles without DOM types.
- **Aim** is an integer `a`, direction `(2aK, K² - a²)` with K = 512. That is an exact unit vector after dividing by
  `K² + a²`, so there is no trig or square root. Steps are 0.11 to 0.22 degrees.
- **Collision**: the outline of all solid cells is merged into long edges, plus a point at each corner that sticks out.
  Straight joins and inside corners get no point, so there is nothing to catch on. Each ball sweeps to the earliest
  contact, resolves everything touched at that instant, then continues with the time left in the tick.
- **Loops**: after a bounce, a path too close to horizontal is tilted to a minimum slope; the seeded PRNG picks the side
  when it is exactly flat. The lifetime cap catches the rest.
- **Water**: 6 x 6 cells per brick, 240 integer units per cell. Gravity, sideways levelling, then pressure (highest
  surface to lowest surface of a connected body). Every move lowers the water or evens it out, so it always stops.
- **Ledger**: on board + drained + used = start, checked in tests on every tick.
- **State** is one snapshot, used for undo, replays, the solver and the state hash.

## Layout

`src/sim` rules, `src/levels` JSON and loader, `src/render`, `src/input`, `src/audio` thin layers, `tools` bench and solver.

## Stages

1. This plan. 2. Sim, loader, tests, benchmark. 3. One playable level, then **stop for phone feedback**.
4. Solver, 10 levels, polish. 5. README.
