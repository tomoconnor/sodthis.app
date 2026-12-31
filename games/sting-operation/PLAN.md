# Sting Operation: plan

Wasps have found a wrecked bakery with one good cake left in it. Guard its 8 slices. Part of Sod This. Three.js is the
only runtime dependency. There was no advert to work from: the rules are the owner's brief plus the guesses below.

## The room

- A grid of cells, 16 across, so the whole room fits a phone held upright and never scrolls. 60 ticks a second.
- Every cell has a height: floor 0, worktop 1, shelf or tall unit 2, wall 3.
- **Wasps fly over everything except walls.** Tall units cost them a little more effort.
- **A shot is stopped by anything higher than the thing that fired it.** So a gun on the floor is blocked by worktops, one
  on a worktop by tall units, and one on a shelf only by walls. The toaster mortar will ignore all of it.
- Defences go on marked spots, 2 by 2 cells. They never block flight, so no layout can shut wasps out or trap them.

## Routing

- The cost of a cell is its distance, times (1 + danger + candle), less a discount for smell. All of it is capped, so
  danger can make a route dear but never impossible.
- Two flow fields hold the cheapest cost from every cell: one to food (the cake and any dropped slice), one to the nearest
  nest. They are worked out in whole numbers, so that every browser agrees.
- They are only redone when something changed, at most five times a second, and one field per tick.
- **Commitment.** A wasp takes a whole path from the field and keeps to it. Every second and a half or so it looks again,
  and changes only if the new way costs under 80% of what is left of the old one.
- Where two ways cost nearly the same, wasps pick between them at random when they set off, so a swarm spreads out.
- The route shown before a wave comes from the same code. It is only the likely route, because deaths change it.

## Danger

- Each death marks the cells around it. A gun kill marks most, a newspaper less, a jar least.
- It halves every 30 seconds in a wave, and drops by a third between waves. Waiting in the build phase changes nothing.
- **Scouts carry news.** A scout notes the defences it passes, and marks them only if it gets home. Kill it first and the
  swarm learns nothing more than that one death.

## Rules I had to guess (tell me if any are wrong)

1. You can buy during a wave, but only move or sell between waves.
2. Wasps carry one slice each, and fly slower with it.
3. A wasp that gets home with a slice does not come back. The wave ends when every wasp is dead, trapped or gone.
4. Slices still on the floor when a wave ends go back on the cake.
5. A wasp drawn to a dropped slice takes it at once. At the cake it needs most of a second.
6. If there is no food left to take, wasps wait a moment and go home hungry.
7. Jars catch only wasps that are not carrying, and not every wasp has a sweet tooth. Trapped wasps pay crumbs.
8. Scouts ignore jam.
9. Between waves nothing moves and there is no timer.

## Upgrades (proposed)

One basic upgrade, then one of two finals. Only the spray bottle may slow wasps, so no other final does.

| Item                 | Basic          | Final A                                                             | Final B                                                       |
| -------------------- | -------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| Icing gun            | Fires faster   | **Star nozzle**: three streams in a narrow fan                      | **Royal icing**: sets hard, and shots bounce to a second wasp |
| Salt shotgun         | More salt      | **Rock salt**: tighter, longer, harder shove                        | **Double barrel**: two quick blasts, then a long reload       |
| Spud gun             | More range     | **King Edward**: knocks the slice out of a carrier even if it lives | **Chipper**: splits into chips that hit what is behind        |
| Toaster mortar       | Bigger splash  | **Four-slice**: four small landings in a line                       | **Crumpet**: one landing that burns on for a few seconds      |
| Rolling pin launcher | Reloads faster | **Marble pin**: goes through everything, wall to wall               | **Boomerang**: comes back along the same line                 |
| Newspaper            | Swings faster  | **Broadsheet**: hits everything in front                            | **Sunday edition**: one huge hit, for hornets                 |
| Jam jar              | Holds more     | **Chutney**: smells much further                                    | **Trapdoor lid**: empties itself, slowly                      |
| Candle               | Wider          | **Storm lantern**: stronger, for shutting a doorway                 | **Incense**: also speeds up the fading of danger nearby       |
| Spray bottle         | Wider          | **Garden sprayer**: constant narrow stream                          | **Sugar water**: slowed wasps also smell of cake to others    |
| Desk fan             | Stronger       | **Tower fan**: long and narrow                                      | **Oscillating**: sweeps side to side                          |
| Kettle               | Boils faster   | **Whistling kettle**: startles wasps away                           | **Tea urn**: longer, wider cloud                              |
| Microwave            | Charges faster | **Turntable**: sweeps slowly                                        | **Defrost**: weaker, continuous                               |
| Bug zapper           | More damage    | **Blue light**: wasps are slower to learn to avoid it               | **Arc**: jumps between two wasps, using more power            |

## Doubts, before building any of it

- **Bug zapper and newspaper** are both short-range damage. The zapper needs its power cost and the fear it causes to feel
  different. If the bots treat them alike, I would cut the zapper.
- **Zapper and candle** both end up steering wasps away. Same test.
- **Thirteen items with two finals each is 52 things to balance.** Worth deciding on after the first few are fun.
- Danger memory punishes standing still, so moving defences between waves has to be quick and pleasant.

## Order

1. This plan. 2. Core sim and tests. 3. One playable level: workers, scouts, icing gun, newspaper, jam jar, candle.
   **Stop for the owner to play it.** 4. The rest, one or two items at a time, then levels, bots and polish. 5. README.

Upgrades, saving part-way through a level and the other levels are all stage 4.

## Layout

`src/sim` rules, `src/content` JSON and loader, `src/render`, `src/audio` and `src/ui.ts` thin layers, `tools` bench and
bots. The seeded PRNG and state hash come from `packages/sim-core`.
