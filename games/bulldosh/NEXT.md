# Handover, 31 December 2026

Read CLAUDE.md first for the rules, and PLAN.md for the design. Delete this file once stage 4 is under way.

## Where things stand

- Stages 1 to 3 are done and committed: plan, sim with tests, and one playable area.
- The first phone test found it sluggish, with loads lost in turns. It was retuned, and the owner then said "looks good".
  Take that as approval to start stage 4. They did not answer the detailed questions (is it twitchy, does the wider
  blade feel like a treat, does spill look right in motion), so ask again when there is something new to try.
- The owner paused here to make changes across the whole games collection. **Check what changed before starting**:
  the games are now one repo, with shared packages, naming and tooling. The top-level README and CLAUDE.md explain it.
- Last measured: 61 tests passing; 0.18 ms a tick at p99 with 50,000 gems on the owner's Mac (target 5 ms).

## Stage 4, from the owner's brief

**Economy bots** in `tools/`, using the real sim: upgrades first, gates first, best return on investment.

- All three must finish. Report time per area, total time and longest gap between purchases.
- Targets: no gap over 3 minutes, and at most 40% between fastest and slowest. State that bot times are not human times.
- `tests/driver.ts` has a simple heap-to-pit driver to start from.

**Content**: five areas, an ending and a results screen, 30 to 45 minutes in all.

- Rarer gems are heavier and worth more, with a distinct shape and colour each.
- Upgrades must feel different: wider blade, side plates, stronger engine, magnet, a second pit nearer the gems.
- The core choice is to upgrade now or open the next area. There must always be enough reachable gems for the next gate
  after buying every upgrade on offer; the loader already checks this.

**Polish**

- Gem rattle, engine note under load, coin sounds, purchase effects. WebAudio with mute; vibration where supported.
- Pause, restart, reduced motion.
- Autosave of the full state, versioned, with keys named `sodthis:bulldosh:<key>`. See `SaveSlot` in `@sodthis/save`. Cope with no storage or a corrupt save.
- Fade scenery that hides the dozer. Lower gem density, effects and pixel ratio if frames drop, without changing the sim.

**Stage 5** is a README: running, building, content files and balancing. No claims about any advertiser.

Commit after each stage with `npm run check` passing.

## Already there, or not

- Side plates work in the sim and are drawn, but no level sells them.
- The magnet, buying a pit, and an ending do not exist. `Purchase` in `src/sim/types.ts` has only `gate` and `dozer`.
- `Sim.snapshot` and `Sim.restore` are done and tested. Nothing writes them to storage yet.
- Mixed gem types are tested in the sim, but only one has ever been drawn.
- Reduced motion only stops the engine shake so far.
- The current level is a test piece. A wide blade can clear it in under a minute, so prices and heaps need setting afresh.
- It has not been profiled on a phone. Ask for the numbers shown by `?debug`. Draw calls (about 140) are mostly pit and
  gate parts that could be merged.

## Worth knowing

- To judge motion, load `?debug` in a headless browser, replace `requestAnimationFrame` and `performance.now` with a
  hand-stepped clock, and take screenshots every four frames. This is how the spill fault was found.
- To check that results match on iPhones, run a bundled script in Safari's engine:
  `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc`. It matched Node before the
  retune; it has not been run since.
- The level's map was first drawn by a throwaway script. `src/content/data/slice.json` is now the only source.
