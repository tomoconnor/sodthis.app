# Hedge Fund

A mobile-first browser game. Slide the cannon, send bankers through multiplier gates, cut hedges to reach
better ones, and stop the gnome horde before it reaches you. No ads, accounts, purchases or tracking.

`PLAN.md` lists the rules, including the ones that were guessed. `BALANCE.md` has the bot results.

## Run

Needs Node 22, 24 or 26; last tested on 26.15.1 (Vitest does not support odd-numbered releases such as 23, though it has worked there).

```
npm run dev        # this computer
npm run phone      # also on your local network, port 5188: open the "Network" address on your phone
npm test           # all tests
npm run check      # type check, tests and build
npm run bench      # time one sim tick with 6,000 agents
npm run balance    # play every level with every bot; about four minutes
```

Run these from this folder, after `npm install` at the top of the repo. `npm run build` writes to `dist/`, to be served at
`/hedge-fund/`; the build at the top of the repo puts the whole site together.
If npm fails with `Cannot read properties of null (reading 'edgesOut')`, use `npx npm@11 install`.

## Layout

| Folder                                 | Contents                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/sim`                              | The game: deterministic, 30 ticks a second, no DOM, clock or `Math.random`           |
| `src/levels`                           | JSON levels in `data/`, the validating loader, and the endless-mode garden generator |
| `src/render`, `src/audio`, `src/input` | Thin layers that read the sim                                                        |
| `tools`                                | Bots, balance report and benchmark, using the same sim                               |
| `tests/replays`                        | A recorded winning input for each level                                              |

Each agent stands for a whole number of soldiers. Below 3,000 agents a side, gates make more agents; above
that they make agents stronger. Totals are always exact.

## Level format

One file per level in `src/levels/data`, played in file-name order. The field's origin is the bottom left;
x runs right and y runs up towards the horde. The loader rejects unknown, missing or unsafe values by name.

| Field                              | Meaning                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| `id`, `name`                       | Text. `id` is the save key, so do not change it once shipped                    |
| `intro`                            | Optional text shown before the first shot. Must not say which lane to take      |
| `hint`                             | Text shown after a loss. This one may give the answer away                      |
| `seed`                             | Whole number; same seed and input, same game                                    |
| `field.width`, `field.length`      | Size in units, in steps of 0.5. A soldier takes up about 0.4                    |
| `cannon.fireRate`, `cannon.startX` | Soldiers per second; starting position                                          |
| `player.health`                    | Red soldiers that may cross the line before you lose                            |
| `horde.size`, `.speed`, `.frontY`  | Soldiers; units per second; how far down the field they start                   |
| `rails[]`                          | `x, y, w, h` in steps of 0.5. Blocks everyone                                   |
| `hedges[]`                         | The same, plus `health` for each 0.5 × 0.5 cell. One soldier removes 2 a second |
| `gates[]`                          | `x, y, w` and `multiplier` (2 to 99). A line across the field at height `y`     |

A level is rejected if a full 10-minute run through every gate could pass `Number.MAX_SAFE_INTEGER`.

## Endless mode

`src/levels/endless.ts` builds each round's garden from the run's seed and the round number. It never looks at how
the player is doing. Each round the best lane is worth 2.6 times more, up to five ×99 gates around round 21, while
the horde grows, hedges thicken and the time before the gnomes arrive shrinks. Health carries over, and clearing a
round restores 10%. The run is saved at the start of each round, so closing the page restarts that round.

In 16 bot runs, novices with a bad habit lost at rounds 11 to 22, and players who went straight to a good lane lost at
rounds 19 to 27. Tests require every novice to clear the first six rounds of four runs.

## Balancing

1. Edit a level, then run `npm run balance -- 6` to try level 6 alone. This prints and writes nothing.
2. Run `npm run balance` to rewrite `BALANCE.md` and the recorded wins, then `npm test`.

A level is ready when **novice** wins every run and, from level 4 on, **centre** never wins. **search** and
**clumsy** only prove that a level can be won by someone who already knows how; they are not a difficulty check.
An early version of levels 6 to 8 passed both and was still far too hard to play.

What was learned while tuning:

- Horde agents are worth `ceil(size / 3000)` soldiers. About 42 agents a second come down a 5-unit lane at speed 0.8.
- An open lane that kills 75–85% of that rate slows the horde without beating it, which buys time to cut.
- Put a defensive gate at the bottom of its lane. Once the horde passes a gate, shots there go unmultiplied.
- Only soldiers touching a hedge cut it, so a small team can work while the cannon defends elsewhere.
- A crowd that jams under a deep hedge near the lanes is pushed back down into other lanes and then up through their
  gates. Leave about 10 units between the railings and a hedge across the whole field.
- Do not balance with a lower agent cap to save time: the crowds are narrower and results can reverse.
