# Sting Operation

The bakery is wrecked, one cake survived, and the wasps have been told. Fit the place out with icing guns, jam jars and kitchen appliances, and keep at least one of the 8 slices.

Part of **Sod This**, an open-source collection of playable versions of games that mobile adverts only pretend to offer. All art and sound is made in code. There are no ads, purchases, accounts, analytics or timers.

## Playing

- **Drag** something from the shop to a marked square, or tap it and then the square. You see its reach and how the wasps' route will change before you confirm.
- **Tap** something you have placed to upgrade, move, sell, turn or switch it. Between waves, moving is free and selling pays everything back.
- Yellow arrows show the likely way in, and white arrows the way out. Wasps remember where others died and go round, so the route changes.
- Kill a wasp that is carrying cake and it drops the slice. Tap the slice to put it back.
- From level 5, frightened wasps dodge single shots. They cannot dodge anything that hits an area.
- From level 8 there is a power limit. Go over it for three seconds and the fuse blows. Tap the fuse to reset it.
- Progress and settings are kept in the browser. Nothing leaves the device.

## Running

Needs Node 22.12 or later. Run `npm install` at the top of the repo, then the rest from this folder.

```
npm run dev        # http://localhost:5173/sting-operation/
npm run phone      # the same, reachable from a phone on your Wi-Fi: open the "Network" address it prints
npm run build      # type check, then this game in dist/, to be served at /sting-operation/
npm test           # everything, including a replay of a win on every level
npm run bench      # times a tick with 300 wasps, 40 defences, about 480 shots and a room full of steam
npm run balance    # bots play every level
npm run without    # the best bot plays with each item off sale in turn
npm run record     # saves a new win for every level, after changing the rules on purpose
```

The bots show that a level can be won or lost. They do not show that it is fun.

## Layout

| Folder                                 | What is in it                                                   |
| -------------------------------------- | --------------------------------------------------------------- |
| `src/sim`                              | The rules. Deterministic: no DOM, clock, trig or `Math.random`. |
| `src/content`                          | Level JSON and the loader that checks it.                       |
| `src/render`, `src/audio`, `src/ui.ts` | Thin layers that read the sim or send it commands.              |
| `tests/fixtures`                       | One recorded win per level.                                     |
| `tools`                                | Bots, balance reports and benchmark, all using the real sim.    |

`PLAN.md` records the rules that had to be guessed, how wasps find their way, and the balance results.

## Level format

Levels are in `src/content/data`, listed in order in `src/content/index.ts`. Positions count cells from the top left. The loader rejects bad levels and says where the problem is.

| Field             | Meaning                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `story`, `tip`    | The line shown before the level, and a new rule to explain (optional).                                |
| `map`             | `.` floor, `w` worktop, `t` tall unit, `#` wall. Wasps fly over all but walls; shots do not.          |
| `cake`, `spots`   | The top left cell of a 2 by 2 block that is all one height.                                           |
| `nests`           | The cells wasps come from.                                                                            |
| `items`           | What is on sale, in shop order.                                                                       |
| `crumbs`, `bonus` | Money at the start, and for each wave survived.                                                       |
| `power`           | The power limit. 0, the default, means none.                                                          |
| `pay`             | Percentage of the usual crumbs for a kill. 100 by default.                                            |
| `nerves`          | How likely a frightened wasp is to dodge a shot, out of 100. 0 by default.                            |
| `waves`           | Groups of `wasp`, `nest` and `count`, starting `after` some ticks, one `every` so many (60 a second). |

After adding or changing a level, run `npm run balance -- <id>` and `npm run record`. The tests insist on a recorded win, and on at least two gun spots covering every way in.
