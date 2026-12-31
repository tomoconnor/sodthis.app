# Farminal

A relaxing farming game. Till a field, sow some wheat, and see how it goes.

Part of **Sod This**, an open-source collection of playable browser games. All art and sound is made in code. There are no ads, purchases, accounts, analytics or timers, and nothing happens while you are away: the farm waits for the player.

> **Spoiler warning.** The game is best played without knowing where it goes. The code, `PLAN.md`, `CLAUDE.md` and the end of this page all give it away.

## Playing

- **Tap** a tool, then the ground. The jobs at the top of the screen explain each thing as it first matters.
- **Drag** to look round, and pinch to zoom.
- **Next day** makes the crops grow. Goods in the silo are sold overnight.
- Ideas, from the bulb at the top, are what the farm learns next.
- The farm is saved in the browser. Nothing leaves the device.

## Running

Needs Node 22.12 or later. Run `npm install` at the top of the repo, then the rest from this folder.

```
npm run dev        # http://localhost:5173/farminal/
npm run phone      # the same on port 5216, reachable from a phone on your Wi-Fi
npm run build      # this game in dist/, to be served at /farminal/
npm test           # everything, including bots that play each part to its end
npm run pace       # how long the bots take over each part
npm run bench      # how long a day takes on a full farm; the target is under 4 ms
```

Bots show that the game can be finished. They do not show that it is fun, and their times are not a person's.

## Layout

| Folder                                | What is in it                                                           |
| ------------------------------------- | ----------------------------------------------------------------------- |
| `src/sim`                             | The rules. Deterministic: no DOM, clock, trig or `Math.random`.         |
| `src/render`, `src/audio`, `src/*.ts` | Thin layers that read the sim or send it commands.                      |
| `src/save.ts`                         | Saves, and a step for each old version, so that no farm is left behind. |
| `tests/fixtures/saves.txt`            | A real save from every version. Add one whenever the version goes up.   |
| `tools`                               | Bots, pace report and benchmark, all using the real sim.                |

## Credit

Inspired by [Farminal](https://github.com/tomoconnor/farminal), a farming game for the terminal, which has this licence:

```
MIT License

Copyright (c) 2026 Tom O'Connor <tom@twinhelix.org>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Spoilers

<details>
<summary>What happens</summary>

1. **Farming.** Wheat, corn, berries, apples, water and weather.
2. **Industry.** Factories, animals and orders.
3. **Hegemony.** Drones, and the rest of the valley.
4. **Expand.** The farm is one square of a world map. Crews farm the rest, round towns and blight.
5. **Transcend.** The credits. They are not the end.
6. **Space.** The world is one star of 38. Farms with no signal from home go astray.
7. **Universal.** Everything is farm, except the dark in between.

</details>
