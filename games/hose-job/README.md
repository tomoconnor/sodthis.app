# Hose Job

Something is on fire, the water is locked in a tank, and all you have is a nozzle that fires rubber balls. Bounce them through the maze, break the right door, and let gravity do the rest. The obvious door is usually the wrong one.

Part of **Sod This**, an open-source collection of playable versions of games that mobile adverts only pretend to offer. All art and sound is made in code. There are no ads, purchases, accounts, analytics or timers.

## Playing

- **Touch:** slide sideways anywhere on the board to turn the aim; slow is precise. Let go to fire. Slide down onto the buttons to cancel.
- **Mouse:** point, hold and let go. Below the nozzle cancels.
- The bar shows the water left. Orange is what the fire has had; it goes out at the white line. If the blue falls short of the line, you have lost.
- **Recall** ends a volley early, which can save a door you do not want broken. **Fast** runs at triple speed. **Undo** takes back a volley, even after losing.
- Progress, mute and reduced motion are kept in the browser. Nothing leaves the device.

## Running

Needs Node 22.12 or later. Run `npm install` at the top of the repo, then the rest from this folder.

```
npm run dev        # http://localhost:5173/hose-job/
npm run phone      # the same, reachable from a phone on your Wi-Fi: open the "Network" address it prints
npm run build      # type check, then this game in dist/, to be served at /hose-job/
npm test           # everything, including a replay of every saved solution
npm run bench      # times a tick with 200 balls and flowing water
npm run levels     # replays the saved solutions and says how forgiving each is
npm run solve -- toaster
```

## Layout

| Folder                                 | What is in it                                                   |
| -------------------------------------- | --------------------------------------------------------------- |
| `src/sim`                              | The rules. Deterministic: no DOM, clock, trig or `Math.random`. |
| `src/levels`                           | Level JSON and the loader that checks it.                       |
| `src/render`, `src/input`, `src/audio` | Thin layers that read the sim or call its methods.              |
| `solutions`                            | One winning set of shots per level.                             |
| `tools`                                | Solver, level checker and benchmark, all using the real sim.    |

`PLAN.md` records the rules that had to be guessed and how the sim works.

## Level format

```json
{
  "id": "example",
  "name": "Example",
  "hint": "Shown until the first shot",
  "seed": 1,
  "balls": 40,
  "volleys": 3,
  "launcher": { "x": 5 },
  "map": ["........", "#....#..", "#....A..", "######..", "........", "....#..#", "....####", "........"],
  "legend": {
    "#": { "kind": "steel" },
    "A": { "kind": "door", "hp": 50 }
  },
  "tanks": [{ "x": 1, "y": 1, "w": 4, "h": 2 }],
  "fire": { "x": 5, "y": 5, "w": 2, "h": 1, "need": 3, "look": "toaster" },
  "pickups": [{ "kind": "double", "x": 7, "y": 2 }]
}
```

Positions count whole bricks from the top left; `.` is open space. The loader rejects unknown fields, leaking tanks, overlaps and impossible amounts, and says where the problem is.

| Field              | Meaning                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| `seed`             | For the few random choices the sim makes.                                  |
| `balls`, `volleys` | Balls per volley (up to 200) and how many volleys.                         |
| `launcher`         | `x` may be a fraction. `y` defaults to half a brick above the bottom.      |
| `tanks`            | Areas full of water at the start. Every side and the floor must be closed. |
| `fire.need`        | Water that puts it out, in bricks' worth: a full 4 by 2 tank holds 8.      |
| `fire.look`        | What is burning: a name from `src/render/burning.ts`.                      |

Legend kinds:

| Kind        | Fields                                | Behaviour                                                                          |
| ----------- | ------------------------------------- | ---------------------------------------------------------------------------------- |
| `brick`     | `hp`                                  | Loses 1 per hit and breaks at 0.                                                   |
| `door`      | `hp`                                  | The same, but every cell with its letter is one brick. They must form a rectangle. |
| `steel`     |                                       | Never breaks.                                                                      |
| `bomb`      | `hp`, `blast` (default 20)            | When it breaks, takes `blast` off all eight neighbours.                            |
| `oneway`    | `pass`: `up`, `down`, `left`, `right` | Balls pass in that direction only. Holds water.                                    |
| `deflector` | `corner`: `nw`, `ne`, `sw`, `se`      | A 45 degree slope filling that corner.                                             |

Pickups last until the end of the volley: `split` (each ball becomes two), `pierce` (fly through numbered bricks, hitting each once) and `double` (2 per hit).

To add a level: put the JSON in `src/levels`, list it in `src/levels/index.ts`, then run `npm run solve -- <id> --save`. The tests insist on a saved solution.

## Solver

```
npm run solve -- <level id or file.json> [--step 4] [--beam 12] [--max-runs 20000] [--min-window 11] [--save]
```

It sweeps the aim for each volley, `--step` apart, and keeps the `--beam` most promising results for the next one. It stops at the first solution where every shot has at least `--min-window` winning aims in a row, so that no level needs a pixel-perfect shot. There are 861 aims, 0.13 to 0.22 degrees apart.

- **SOLVED** prints the shots and how many aims in a row work around each. If they are too fussy it says so, and `--save` does nothing.
- **EXHAUSTED** means every aim of every volley was tried and none wins. That needs `--step 1` and a beam wide enough to drop nothing. It does not consider recalling balls early.
- **LIMIT REACHED** means it gave up. The level may still be solvable: raise the limits.
