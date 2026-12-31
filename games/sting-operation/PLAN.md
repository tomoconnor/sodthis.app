# Sting Operation: plan

Wasps have found a wrecked bakery with one good cake left in it. Guard its 8 slices. Part of Sod This. Three.js is the
only runtime dependency. There was no advert to work from: the rules are the owner's brief plus the guesses below.

## The room

- A grid of cells, 16 across, so the whole room fits a phone held upright and never scrolls. 60 ticks a second.
- Every cell has a height: floor 0, worktop 1, shelf or tall unit 2, wall 3.
- **Wasps fly over everything except walls.** Tall units cost them a little more effort.
- **A shot is stopped by anything higher than the thing that fired it.** So a gun on the floor is blocked by worktops, one
  on a worktop by tall units, and one on a shelf only by walls. The toaster mortar ignores all of it.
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

## Rules added after the brief

- **Dodging.** From level 5, a frightened wasp may dodge a single shot. The chance grows with the danger where it is, up to
  the level's `nerves`. Hornets and the queen never dodge, and nothing that hits an area can be dodged. Without this, a
  room full of icing guns won everything, whatever else was tried.
- **Pay.** Each level's `pay` is the percentage of the usual crumbs that a kill earns. It sets how rich the player gets
  without changing the wasps.
- Hornets and the queen ignore candles, fans and mild danger. The queen heads for the largest group of slices.
- A wasp held up too long by wind, steam or fright braces and ignores them for a while, so nothing can trap it.

## Upgrades

As built. `src/sim/data.ts` has the numbers.

One basic upgrade, then one of two finals. Only the spray bottle may slow wasps, so no other final does.

| Item                 | Basic          | Final A                                                             | Final B                                                       |
| -------------------- | -------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| Icing gun            | Fires faster   | **Star nozzle**: three streams at once                              | **Royal icing**: sets hard, and shots bounce to a second wasp |
| Salt shotgun         | More salt      | **Rock salt**: tighter, longer, harder shove                        | **Double barrel**: two quick blasts, then a long reload       |
| Spud gun             | More range     | **King Edward**: knocks the slice out of a carrier even if it lives | **Chipper**: splits into chips that hit what is behind        |
| Toaster mortar       | Bigger splash  | **Four-slice**: four small landings in a line                       | **Crumpet**: one landing that burns on for a few seconds      |
| Rolling pin launcher | Reloads faster | **Marble pin**: goes through everything, wall to wall               | **Boomerang**: comes back along the same line                 |
| Newspaper            | Swings faster  | **Broadsheet**: hits everything in front                            | **Sunday edition**: one huge hit, for hornets                 |
| Jam jar              | Holds more     | **Chutney**: smells much further                                    | **Trapdoor lid**: empties itself, slowly                      |
| Candle               | Wider          | **Storm lantern**: stronger, for shutting a doorway                 | **Incense**: also speeds up the fading of danger nearby       |
| Spray bottle         | Wider          | **Garden sprayer**: constant narrow stream                          | **Lemonade**: sticky, so it slows for far longer              |
| Desk fan             | Stronger       | **Tower fan**: long and narrow                                      | **Oscillating**: sweeps side to side                          |
| Kettle               | Boils faster   | **Whistling kettle**: startles wasps away                           | **Tea urn**: longer, wider cloud                              |
| Microwave            | Charges faster | **Turntable**: sweeps slowly                                        | **Defrost**: weaker, continuous                               |
| Bug zapper           | More damage    | **Blue light**: wasps are slower to learn to avoid it               | **Arc**: jumps between two wasps, using more power            |

## Balance

Six seeds a level. Bots show that a level can be won or lost. **They do not show that it is fun, and they play better than
people do.** Minutes are game time with no thinking.

```
Wins out of 6, then mean slices left (or the wave it lost in).
                       idle        cluster         spread      guns only  electric only       adaptive   minutes  spare
 1 step         0, wave 2.0    6, 8.0 left    5, 3.2 left    6, 8.0 left    0, wave 2.0    6, 8.0 left       1.2     67
 2 slice        0, wave 2.0    6, 7.2 left    6, 4.5 left    6, 8.0 left    0, wave 2.0    6, 8.0 left       3.3     61
 3 pantry       0, wave 2.0    3, 3.3 left    6, 5.5 left    6, 8.0 left    0, wave 2.0    6, 8.0 left       2.7     63
 4 cold         0, wave 2.0    0, wave 2.0    6, 7.0 left    6, 7.7 left    0, wave 2.0    6, 8.0 left       2.5     56
 5 oven         0, wave 1.0    0, wave 5.5    0, wave 4.3    0, wave 5.0    0, wave 1.0    6, 7.8 left       3.2     80
 6 proving      0, wave 1.0    0, wave 3.5    0, wave 1.7    0, wave 4.2    4, 4.0 left    6, 6.3 left       3.9     55
 7 staff        0, wave 1.0    0, wave 2.5    2, wave 4.5    0, wave 5.5    6, 5.2 left    6, 8.0 left       4.0     88
 8 fuse         0, wave 2.0    0, wave 6.0    0, wave 5.5    0, wave 6.5    0, wave 4.8    6, 3.8 left       2.6     82
 9 gallery      0, wave 1.0    2, wave 6.3    0, wave 4.7    0, wave 6.0    0, wave 4.2    6, 4.3 left       2.5    113
10 bay          0, wave 1.0    0, wave 5.3    0, wave 3.3    1, wave 5.6    0, wave 3.8    6, 7.0 left       3.1    101
11 roof         0, wave 1.0    0, wave 4.5    0, wave 6.0    0, wave 5.2    0, wave 3.7    6, 4.8 left       2.9    125
12 queen        0, wave 1.0    0, wave 5.3    6, 2.8 left    1, wave 6.4    0, wave 5.3    6, 5.2 left       3.3    197

What the adaptive bot bought, upgraded and killed with, a game, where it was on sale:
icing         2.8   3.8  44.5
newspaper     3.8   4.1  51.5
jar           0.0   0.0   0.0
candle        0.0   0.0   0.0
shotgun       0.3   0.3   4.1
spray         0.1   0.0   0.0
fan           0.2   0.0   0.0
spud          0.1   0.0   0.1
toaster       2.7   5.1 202.4
kettle        0.8   0.3   0.0
microwave     0.0   0.0   0.0
zapper        0.0   0.0   0.0
pin           3.1   5.3  69.9

Bots show that a level can be won or lost. They do not show that it is fun.
```

The brief's targets, against that:

- The adaptive bot wins every game.
- Cluster and guns only should lose from level 5. With each level's own seed they always do, and the tests hold that.
  With other seeds they sometimes scrape through: cluster on level 9, guns only on 10 and 12.
- Electric only loses from level 8, when the power limit arrives. It wins 6 and 7.
- Most levels take the bot 2.5 to 4 minutes. Level 1 is shorter than the brief's 3, on purpose.

`npm run without` takes one thing off sale at a time (wins out of 4):

```
Wins out of 4 for the adaptive bot with one thing off sale.

               oven proving   staff    fuse gallery     bay    roof   queen
icing             4       4       4       4       3       4       4       4
newspaper         4       3       4       4       1       2       4       4
jar               4       4       4       4       4       4       4       4
candle            4       4       4       4       4       4       4       4
shotgun           4       4       4       4       4       4       4       4
spray             4       4       4       4       4       4       4       4
fan               4       4       4       4       4       4       4       4
spud              4       4       4       4       4       4       4       4
toaster                   3       4       1       2       3       2       4
kettle                    4       4       4       4       4       4       4
microwave                         4       4       4       4       4       4
zapper                            4       4       4       4       4       4
pin                                               4       4       4       4
```

- **The toaster is the strongest thing in the game.** It gets over half the kills, and levels 8, 9 and 11 are much harder
  without it.
- **The adaptive bot never buys the jar, candle, microwave or zapper.** That may be the bot: it judges by damage, and is
  poor at valuing a detour or a well-aimed door. It is not evidence that they are good.
- **Candle and zapper both turn wasps away.** If one has to go, cut the candle: it does nothing else.

## Layout

`src/sim` rules, `src/content` JSON and loader, `src/render`, `src/audio` and `src/ui.ts` thin layers, `tools` bench and
bots. The seeded PRNG and state hash come from `packages/sim-core`.
