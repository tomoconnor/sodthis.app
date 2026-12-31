# Farminal: plan

**Contains spoilers for the whole game.** Approved by the owner on 31 December 2026.

A new game in this repo, inspired by the owner's terminal game, [Farminal](https://github.com/tomoconnor/farminal). The Go repo is not touched, branched, patched or needed.
**Dropped from the brief:** the Go referee, the "classic" preset, the Go fixtures and day-by-day matching. There is one set of numbers, made for phones.

## Decisions the owner approved

1. **Drawing.** Canvas 2D with chunky shapes, thick shadows and Bulldosh's colours, not Three.js. It suits a big tiled farm, both zooms and a cool phone. It will not look as solid as Bulldosh.
2. **Farm direction.** Changed with the owner's agreement: the valley is a 60x60 square of 16 plots. The farm starts as the middle 4 and plots are bought one at a time. (It was to be 30 across, growing down to 120.)
3. **More to decide in the later phases**, which mostly play themselves in the original:
   - Phase 3: split drones between field work, seeds and research.
   - Phase 4: land types. River farms spread faster, hills slower, desert needs fertiliser.
   - Phase 6: choose which stars get warp gates.

## What it keeps from the original

- The seven phases, the joke, and the slow slide from cosy to cosmic.
- Till, plant, harvest. Wheat, corn, berries, and apples that need water. Roads give reach, and pipes carry water from wells.
- Silos, a drifting market, holding stock for a better price, and a forecast you can upgrade.
- Rain, drought, rare storms and very rare frost.
- Factories with recipe chains. Cows, hens, sheep and pigs in paddocks.
- Drones, the 30 x 30 world map, the false ending, and the 60 x 20 starfield.

## What it does differently

- **Days run on a clock when you press Play.** The original's autoplay stops for good once every tile is planted. I tested it.
- **Each thing arrives when it matters:** animals in phase 2, land in phase 3. The original allows both from the first day.
- **Knocking a factory down really removes it.** In the original it goes on producing.
- **No instant chronons.** In the original, one cell goes from seed to burnt in 7 taps, with no day passing.
- **Factories that run out of ingredients pick a new recipe.** In the original they keep the first one for ever.
- **You cannot get stuck.** With no money, seeds or stock, Gran posts 5 wheat seeds, $60 (a road and a silo) and a disappointed note.

## First guesses at the balance, to be set by bots and by you

- **Days:** you press Next Day in phase 1, at about 12 seconds each. Later, Play runs at 2.5 seconds a day, with 2x and 4x.
- **Daylight:** 48 actions a day, shown as the sun crossing. The day ends when you lift your finger, never in mid-drag.
- **Phase 1**, 15 to 20 minutes: 1,500 research points to leave. Choices: crops, pipes, hold or sell, the forecast.
- **Phase 2**, 15 to 20: 8,000 points and $80,000. Choices: which chains, animals or crops, and space.
- **Phase 3**, 15 to 20: ends with the whole valley owned and a $400,000 tower (it was to be 40,000 points and $500,000). Choices: land, drones, upgrades.
- **Phase 4**, about 6 (it was 8 to 12, and dull): ends with all 888 squares of land farmed (it was to be 100,000 chronons). Choices: where crews go, what each block is for, buying towns or going round them, and five picks of one from two. **Phase 5**, about 1. Blight and towns that hold out together were added after the first playtest.
- **Phase 6**, 6 to 8 (it was 10 to 12, but phase 4 was dull at 10): every star. **Phase 7**, 2 to 3, then a new game.

## The two zoom-outs

- Your real farm is drawn to an image, then shrinks without a cut until it is the middle cell of the world map. Its neighbours start as wild land.
- Phase 6 does the same: your real world map curls into a planet, then becomes one star.
- 6 to 10 seconds, skippable after the first time. Reduced motion gets a slow fade through still views.

## How it is built

- A seeded, fixed-step sim in plain TypeScript, using the random numbers and hash in `sim-core`. The same seed and actions always give the same hash.
- Recorded games of our own in the tests, covering every phase, so a change in the rules shows up at once.
- Four bots: cautious, automation first, factories first, and one that wastes money. All must finish.
- Autosave, export and import through `packages/save`. No other game changes.
- One day on a full farm (60 x 60, 50 factories, 100 animals, 20 drones), worker and drone actions included, in under 4 ms on desktop.

## Order, with one more stop

1. A new branch in **this** repo, `sodthis.app`, called `farminal`.
2. The sim for phase 1 with tests, playable on your phone, plus a rough phase 4 zoom from your own farm. **Stop for your feedback.**
3. One phase at a time, then balance, bots, sound and polish.
4. Homepage ("A relaxing farming game."), and a README with a spoiler warning, credit to the original and its MIT notice.

Each stage is committed after the full repo checks. I will not push or deploy without asking.

## Assumptions

- People take 0.4 seconds a tile when dragging, 2 to 4 for a build, 5 to 10 for a menu choice. Bot times are not playtests.
- The homepage picture, loading text and share image also give nothing away. The repo is public, so its source cannot keep the secret.
- **Biggest risk:** phases 4 and 6 may still be dull after the additions. If so, I will say so.
