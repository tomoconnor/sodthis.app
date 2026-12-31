# Bulldosh

A quarry full of gems, a pit that pays for them, and a bulldozer that is never quite big enough. Push gems into the pit, then decide: a better machine now, or the next part of the quarry?

Part of **Sod This**, an open-source collection of playable versions of games that mobile adverts only pretend to offer. All art and sound is made in code. There are no ads, purchases, accounts, analytics or timers.

## Playing

- **Touch:** drag anywhere. The dozer always drives the way you are pulling.
- **Keyboard:** WASD or the arrow keys. P or Escape pauses, M mutes.
- Push gems over the striped pit to sell them. Stop on a painted pad to buy what it says; you can pay in parts.
- There are five areas and five kinds of gem. Rarer ones are heavier and worth more. The game ends when you can afford to retire, and you can carry on afterwards.
- The whole game is saved in the browser every few seconds. Nothing leaves the device.

## Running

Needs Node 22.12 or later. Run `npm install` at the top of the repo, then the rest from this folder.

```
npm run dev        # http://localhost:5173/bulldosh/
npm run phone      # port 5211, reachable from a phone on your Wi-Fi: open the "Network" address it prints
npm run build      # type check, then this game in dist/, to be served at /bulldosh/
npm test           # everything, including three bots playing the whole game
npm run balance    # plays the game with each bot and prints when it bought what
npm run bench      # times a tick with 50,000 gems
```

Add `?debug` to the address for frame rate, load and `window.sim`.

## Content

The whole quarry is `src/content/data/quarry.json`.

| Field           | What it is                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| `map`           | `#` is rock and `.` is ground. Each character is `tile` cells wide. Everything else is measured in cells.            |
| `gems`          | Value, weight, colour and shape (`nugget`, `bar`, `disc`, `spike` or `star`). Each kind needs a shape of its own.    |
| `heaps`         | Where the gems start. A heap slopes, so a small radius limits its height.                                            |
| `pits`, `gates` | Rectangles. A pit with `"closed": true` is covered until a pad sells it.                                             |
| `pads`          | What is for sale. `buy` is one of `gate`, `pit`, `dozer` (new stats; the better of old and new is kept) or `finish`. |
| `areas`         | Names and colours. They do not affect the rules.                                                                     |

The loader refuses a map where a dozer could not fit, gems could be stranded, or the gems in reach are worth less than 1.25 times everything on sale. The message says where the problem is.

## Balancing

Change prices or heaps, then run `npm run balance`. Three bots play through the real sim: one buys every upgrade before any gate, one buys every gate first, and one buys whatever pays for itself soonest. `tests/balance.test.ts` requires that all three finish, that none waits over 3 minutes between purchases, and that the slowest takes at most 40% longer than the fastest.

| Bot            | Total | Longest wait |
| -------------- | ----- | ------------ |
| Upgrades first | 4:13  | 0:57         |
| Gates first    | 5:15  | 1:04         |
| Best return    | 3:57  | 1:00         |

**Bot times are not human times.** Bots never hesitate, look around or miss. An earlier version, three times as long for the bots, dragged when a person played it.

Three things set the length: prices, how far gems are from a pit, and how much a blade holds. Prices can only rise as far as the gems in reach will pay for.

## Layout

| Folder                                 | What is in it                                                   |
| -------------------------------------- | --------------------------------------------------------------- |
| `src/sim`                              | The rules. Deterministic: no DOM, clock, trig or `Math.random`. |
| `src/content`                          | The quarry, and the loader that checks it.                      |
| `src/render`, `src/input`, `src/audio` | Thin layers that read the sim or call its methods.              |
| `tools`                                | Bots, balance report and benchmark, all using the real sim.     |

`PLAN.md` records the rules that had to be guessed, how the sim works, and what changed after playtests.
