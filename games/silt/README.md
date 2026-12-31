# Silt

A mobile-first browser puzzle: a falling-sand sim crossed with a sliding block puzzle. Slide each block under sand of its own colour. A full block pops. Clear every block to win.

TypeScript, Canvas 2D and WebAudio, with no runtime dependencies.

## Running

Run `npm install` at the top of the repo, then the rest from this folder.

```
npm run dev        # this computer only
npm run phone      # also prints an address to open on a phone on the same Wi-Fi
```

## Building

```
npm run build      # type-checks, then writes dist/
npm run preview    # serves dist/ locally
```

`dist/` is static and expects to be served at `/silt/`. The build at the top of the repo puts the whole site together.

## Testing

```
npm test           # everything, including every saved solution and a tick benchmark
npm run typecheck
npm run levels     # checks every level's saved solutions and rates its difficulty
```

## Rules worth knowing

- A block drains only when it is snapped directly below a tray, and only grains of its own colour from the bottom row, across the columns it shares with the tray.
- Other colours stay where they are and can block the flow.
- Capacities add up to exactly the sand on the board, so by default every grain has to be collected.
- **Sweep up last grains** (in the menu, off by default): once the last block of a colour is 95% full, the remaining grains fly to it.
- Undo also undoes a restart.

`PLAN.md` lists the rules that had to be guessed and why.

## Layout

| Path                                   | What it is                                                             |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `src/sim`                              | All game logic. Pure and deterministic: no DOM, clock or `Math.random` |
| `src/render`, `src/input`, `src/audio` | Thin layers over the sim                                               |
| `src/levels`                           | Level JSON and the validating loader                                   |
| `solutions`                            | Saved winning moves for each level                                     |
| `tools`                                | Solver and level checker, running the same sim                         |

The sim runs at 120 ticks a second. Once nothing can move it stops completely, including its random number generator, so waiting never changes an outcome. Feel settings such as pour speed are in `src/sim/constants.ts`. Changing any that affect sand means solving the levels again.

## Level format

Add a file to `src/levels`. File names set the order. Positions and sizes are in board cells, from the top left.

```json
{
  "id": "example",
  "name": "Example",
  "tier": "easy",
  "seed": 107,
  "grid": { "cols": 4, "rows": 6 },
  "walls": [{ "x": 0, "y": 5, "w": 1, "h": 1 }],
  "trays": [
    {
      "x": 0,
      "y": 0,
      "w": 4,
      "h": 2,
      "sand": [{ "color": "clay", "x": 0, "y": 1, "w": 4, "h": 1 }]
    }
  ],
  "blocks": [{ "color": "clay", "x": 0, "y": 3, "w": 4, "h": 1 }]
}
```

- `tier` is `easy`, `medium`, `hard` or `insane`, and groups the level in the menu.
- Colours: `clay`, `ochre`, `moss`, `slate`, `plum`, `chalk`.
- Sand regions are measured from their tray's top left. They may use fractions that land on whole grains (1/18 of a cell), so 0.5 is fine.
- Capacities are not written down. Each colour's grains are shared between its blocks by area, with leftovers going to the largest remainders and then the earliest block.
- The loader rejects overlaps, anything out of bounds, a colour with sand but no block or a block but no sand, and says where the problem is.

**Design tip:** sand empties cleanly when a block is as wide as the tray above it. Narrower blocks, or different colours side by side in one tray, mix the sand and leave strays to chase. `npm run levels` shows how many moves each solution spends on the last 4%.

## Difficulty

There are ten levels each of easy, medium, hard and insane. `npm run levels` rates them on two things that say more than move count:

- **Plans N ahead:** the longest run of moves in the saved solution during which nothing pours.
- **Casual wins:** how often a player who takes any pour going, and otherwise shuffles blocks at random, wins within 80 moves.

Both are estimates. The first depends on the saved solution, so solve a new level with a few `--move-cost` values (try 4 and 8) before trusting it. A better route can turn a hard-looking level into an easy one.

## Solver

```
npm run solve -- 09-keystone.json
npm run solve -- path/to/new.json --mode exact --ms 60000 --nodes 1000000
npm run solve -- 09-keystone.json --save
```

It runs a best-first search over whole moves: put a block somewhere it can reach, then wait for the sand to settle.

| Option                | Default       | Meaning                                                                   |
| --------------------- | ------------- | ------------------------------------------------------------------------- |
| `--mode exact\|sweep` | both          | Which last-grains rule to play under                                      |
| `--ms`, `--nodes`     | 30000, 400000 | Limits for each search                                                    |
| `--move-cost`         | 2             | Higher looks for shorter solutions, more slowly                           |
| `--save`              | off           | Write to `solutions/`, unless the saved line still works and is no longer |

Results are one of:

- **solved**, with the moves as `block>x,y`. These always replay to a win, but are not proven to be the shortest.
- **exhausted**: every settled position was tried and none wins. This does not cover moves made while sand is still running. Positions that look identical count as one, even if later sand could fall slightly differently.
- **limit reached**: the search gave up, and the level may or may not be winnable.

A shipped level needs saved solutions for both modes, or the tests fail.

## Browser notes

- **Vibration** works in Chrome on Android. No iPhone browser offers it to web pages, so pops there rely on sound and animation.
- **Sound** starts with the first tap. On an iPhone, the silent switch mutes it.
- Progress is kept in `localStorage`. Where that is blocked, it lasts until the page closes.
