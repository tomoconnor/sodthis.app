# Hedge Fund: plan

Part of Sod This. Blue bowler-hatted bankers defend the garden from a red horde of pointy-hatted gnomes.
Different silhouettes as well as colours; nothing is taken from the reference game's art, names or logo.

## What the screenshots show

- Cannon on open paving at the bottom; two railings make three lanes; gates are banners across a lane.
- Side lanes with better, stacked gates are closed by a hedge at the lane mouth. The easy lane is open.
- A deep hedge covers the top of the field; the horde eats a funnel through it and meets blue at the tip.
- (The other screenshot is a different game: a crowd filling one lane and passing an x2 gate.)

## Rules I had to guess (tell me if any are wrong)

1. **Hacking hedges costs time, not lives.** Damage per second = strength of the soldiers touching it.
   "Spending" soldiers means they are tied up cutting instead of multiplying.
2. **Aim is respected.** A fired soldier goes straight up its lane, cutting any hedge in the way. It never
   detours to an easier lane. Once past the lanes it hunts the nearest reds, including back down the field.
3. **Gates are for blue only, and only when crossed going up the field.** Reds walk through unaffected.
4. **Leaks are allowed.** Each red soldier crossing the cannon line costs 1 health. The horde counts as
   destroyed when none are left, whether killed or leaked, provided health is above zero.
   If both happen on the same tick, it is a loss.
5. The whole horde exists from the start. If it does not fit on the field the rest wait off the top, and
   are included in the live total.
6. Ammo is unlimited; fire rate is the limit. The cannon slides quickly towards the finger, not instantly.
7. A run is stopped as a loss after 10 minutes. This bounds the number of shots, which is what lets the
   loader prove that totals cannot exceed MAX_SAFE_INTEGER.
8. At the agent cap the cannon keeps firing: two neighbouring blue agents with identical gate history are
   fused to free a slot. A little headroom is kept so gates cannot starve the cannon.

## Changed after playing it

- The clock waits for the first touch, and a new touch always takes over the cannon.
- "Winnable" means won, on every seed, by novice bots that do not know the plan: stubborn, dithering, swapping
  lanes, or sending too few soldiers. Beating a level with a planned run proves nothing about its difficulty.
- Levels 6 to 10 therefore no longer demand defending while a team cuts. It still works; it is not required.
- Launched soldiers cannot spill round the end of a railing into another lane, however jammed the lane is.
- All levels are open from the start; wins are only ticked off.
- Added on request: levels 11 to 30, one idea each, and an endless mode with health carried between rounds.

## Sim

- 30 ticks/s fixed step, rendered with interpolation. Ground plane, y = 0 at the bottom, 0.5-unit cells.
- Only + - * / and sqrt are used on floats, so hashes should match between browsers and Node.
- Railings and hedges are solid cells. Movement is axis-separated and substepped to under one cell, so
  nothing can tunnel, whatever the crowd pressure.
- Three flow fields (Dijkstra): blue launch, blue hunt, red advance. Hedge cells cost their cutting time.
  Recalculated the tick after any cell breaks; the hunt field also refreshes as reds move.
- Tick: cannon, flow, steer, move + gates + hacking, breaches, combat, compact, result.
- Ledger: fired + gained = blue alive + blue lost; horde = red alive + waiting + killed + breached.

## Stages

1. This plan. 2. Sim and tests. 3. One playable level, then **stop for phone feedback**.
2. Bots, 10 levels, effects, audio, menus, saving, adaptive quality. 5. README.
