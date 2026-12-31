import './style.css';
import { Sounds } from './audio/sounds';
import { vibrate } from './audio/vibrate';
import { LEVEL } from './content';
import { type Look, type Plan, View } from './render/view';
import { Saves } from './save';
import {
  type Command,
  DT,
  type Forecast,
  type Happening,
  isPointed,
  type ItemKind,
  ITEMS,
  Sim,
  SLICES,
  statsOf,
  WAYS,
} from './sim';
import { MEET, type Option, Panel, type Topic, Ui } from './ui';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

/** On a phone that cannot keep up, slow the game down rather than fall further behind. */
const MAX_STEPS_PER_FRAME = 4;
/** Between waves little moves, so draw this often to save battery, unless something is being placed. */
const CALM_MS = 40;
/** How long to go on drawing after pausing. */
const SETTLE_MS = 600;
/** How near a tap must be, in pixels. Everything is at least 44 across. */
const TAP = 30;
/** Hold a dragged item above the finger, where it can be seen. */
const LIFT = 46;

function start(root: HTMLElement): void {
  const saves = new Saves();
  const { settings } = saves;
  const sounds = new Sounds(settings.muted);
  const view = new View(root);
  const device = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = (): boolean => settings.still ?? device.matches;
  let sim = new Sim(LEVEL);
  let paused = true;
  let fast = false;
  let queue: Command[] = [];
  /** What is being bought or moved, and where it might go. */
  let item: ItemKind | null = null;
  let moving: number | null = null;
  let spot: number | null = null;
  let selected: number | null = null;
  /** Something just put down that needs pointing. */
  let pointing: number | null = null;
  let dragging = false;
  let routes: Forecast | null = null;
  let usual: Forecast | null = null;
  let turned = false;
  let owed = 0;
  let last = performance.now();
  let drawn = 0;
  let drawUntil = last + SETTLE_MS;
  /** First steps: 0 nothing placed, 1 no wave started, 2 no slice dropped yet, 3 done. */
  let lesson = Object.keys(saves.best).length > 0 ? 3 : 0;
  const debug = new URLSearchParams(location.search).has('debug');

  view.load(sim);
  view.setSimple(settings.simple);

  const ways = (f: Forecast | null): string => JSON.stringify(f);
  /** Works out the likely routes again, with whatever is being considered. */
  const predict = (): void => {
    if (sim.phase !== 'build') {
      usual = routes = null;
      return;
    }
    usual = sim.forecast();
    routes = item && spot !== null ? sim.forecast({ item, spot, from: moving ?? undefined }) : usual;
    turned = ways(routes) !== ways(usual);
  };
  const clear = (): void => {
    item = moving = spot = selected = null;
    dragging = false;
    predict();
  };
  const topic = (): Topic => {
    if (item)
      return spot === null
        ? { on: 'choose', item, moving: moving !== null }
        : { on: 'confirm', item, moving: moving !== null, turned };
    if (selected !== null && sim.placed.has(selected)) return { on: 'placed', spot: selected };
    return { on: 'wave' };
  };
  const confirm = (): void => {
    if (!item || spot === null) return;
    if (moving !== null) queue.push({ do: 'move', from: moving, spot });
    else queue.push({ do: 'place', item, spot });
    // Go straight on to pointing it.
    pointing = isPointed(item) ? spot : null;
    item = moving = spot = null;
  };
  /** The free place nearest a point on screen. */
  const nearestSpot = (x: number, y: number, within: number, free: boolean): number | null => {
    let best: number | null = null;
    let near = within;
    sim.level.spots.forEach((s, i) => {
      if (free && sim.placed.has(i)) return;
      const p = view.locate(s.x, s.y, view.top(s) + 0.3);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d >= near) return;
      near = d;
      best = i;
    });
    return best;
  };

  const ui = new Ui(root, LEVEL.items, {
    pick: (kind) => {
      const again = item === kind && moving === null;
      clear();
      if (sim.crumbs < ITEMS[kind].price)
        ui.say(`Not enough crumbs. ${ITEMS[kind].name} costs ${ITEMS[kind].price}.`, 2.5);
      else if (!again) item = kind;
      predict();
    },
    dragStart: (kind) => {
      clear();
      item = kind;
      dragging = true;
    },
    dragMove: (x, y) => {
      const at = nearestSpot(x, y - LIFT, 64, true);
      if (at === spot) return;
      spot = at;
      predict();
    },
    dragEnd: (cancelled) => {
      if (!cancelled) confirm();
      clear();
    },
    confirm,
    cancel: clear,
    wave: () => {
      clear();
      queue.push({ do: 'wave' });
      if (lesson < 2) lesson = 2;
      ui.quiet();
    },
    speed: () => {
      fast = !fast;
    },
    toggle: (which) => {
      settings[which] = !settings[which];
      saves.write();
    },
    aim: (aim) => {
      if (selected !== null) queue.push({ do: 'aim', spot: selected, aim });
    },
    upgrade: (to) => {
      if (selected !== null) queue.push({ do: 'upgrade', spot: selected, to });
    },
    turn: () => {
      const it = selected === null ? undefined : sim.placed.get(selected);
      if (it && selected !== null) queue.push({ do: 'turn', spot: selected, way: (it.way + 1) % WAYS.length });
    },
    plug: () => {
      if (selected !== null) queue.push({ do: 'switch', spot: selected });
    },
    fuse: () => queue.push({ do: 'fuse' }),
    move: () => {
      const it = selected === null ? undefined : sim.placed.get(selected);
      if (!it) return;
      moving = selected;
      item = it.kind;
      selected = null;
      predict();
    },
    sell: () => {
      if (selected !== null) queue.push({ do: 'sell', spot: selected });
      selected = null;
    },
    empty: () => {
      if (selected !== null) queue.push({ do: 'empty', spot: selected });
    },
    pause: () => pause(),
  });
  const panel = new Panel(root);

  view.canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    const { offsetX: x, offsetY: y } = e;
    // Cake first: it is the thing in a hurry.
    let slice = -1;
    let near = TAP + 6;
    sim.slices.forEach((s, i) => {
      if (s.is !== 'dropped') return;
      const p = view.locate(s.x, s.y, 2);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d >= near) return;
      near = d;
      slice = i;
    });
    if (slice >= 0) {
      queue.push({ do: 'rescue', slice });
      vibrate(20);
      return;
    }
    const at = nearestSpot(x, y, TAP, item !== null);
    if (item) {
      if (at === null) return;
      if (at === spot) confirm();
      else {
        spot = at;
        predict();
      }
      return;
    }
    const it = at === null ? undefined : sim.placed.get(at);
    if (it && it.held > 0 && it.held >= statsOf(it).holds) {
      queue.push({ do: 'empty', spot: at! });
      return;
    }
    selected = it && at !== selected ? at : null;
  });

  const setPaused = (on: boolean): void => {
    paused = on;
    owed = 0;
    drawUntil = performance.now() + SETTLE_MS;
    if (!on) panel.close();
  };
  const restart = (): void => {
    sim = new Sim(LEVEL);
    view.load(sim);
    queue = [];
    fast = false;
    clear();
    setPaused(false);
    if (lesson < 2) {
      lesson = 0;
      ui.say('Drag the icing gun on to a white square, near the yellow arrows.', 60);
    }
  };
  const toggles: readonly Option[] = [
    {
      text: () => (settings.muted ? 'Sound: off' : 'Sound: on'),
      act: () => {
        settings.muted = !settings.muted;
        sounds.setMuted(settings.muted);
        saves.write();
      },
    },
    {
      text: () => (still() ? 'Reduced motion: on' : 'Reduced motion: off'),
      act: () => {
        settings.still = !still();
        saves.write();
      },
    },
    {
      text: () => (settings.simple ? 'Wasps: plain shapes' : 'Wasps: wasps'),
      act: () => {
        settings.simple = !settings.simple;
        view.setSimple(settings.simple);
        drawUntil = performance.now() + SETTLE_MS;
        saves.write();
      },
    },
  ];
  const pause = (): void => {
    if (paused) return;
    setPaused(true);
    panel.show(
      'Paused',
      [],
      [{ text: () => 'Carry on', act: () => setPaused(false) }, { text: () => 'Restart', act: restart }, ...toggles],
    );
  };
  const finish = (won: boolean): void => {
    const left = sim.safe;
    const record = won && saves.won(LEVEL.id, left);
    clear();
    setPaused(true);
    const again: Option = { text: () => 'Play again', act: restart };
    if (won)
      panel.show(
        left === SLICES ? 'Not one slice lost' : 'Still got cake',
        [
          `${left} of ${SLICES} slices left. ${sim.killed} wasps dealt with.${record ? ' Your best yet.' : ` Your best is ${saves.best[LEVEL.id]}.`}`,
          'This is the only level so far.',
        ],
        [again, ...toggles],
      );
    else
      panel.show(
        'They had the lot',
        [`You got to wave ${sim.wave} of ${LEVEL.waves.length}. ${sim.killed} wasps did not make it home.`],
        [{ text: () => 'Try again', act: restart }, ...toggles],
      );
  };

  /** Introduces whatever the next wave brings that has not been seen in this level before. */
  const introduce = (): void => {
    const { waves, nests, w } = sim.level;
    const next = waves[sim.wave];
    const before = waves.slice(0, sim.wave).flat();
    const wasp = next.find((g) => !before.some((b) => b.wasp === g.wasp))?.wasp;
    const nest = next.find((g) => !before.some((b) => b.nest === g.nest))?.nest;
    const go: Option = { text: () => 'Got it', act: () => setPaused(false) };
    if (wasp) {
      setPaused(true);
      panel.show(MEET[wasp].title, [MEET[wasp].text], [go], MEET[wasp].picture);
    } else if (nest !== undefined) {
      const side = nests[nest].x < w / 3 ? 'on the left' : nests[nest].x > (w * 2) / 3 ? 'on the right' : 'at the top';
      setPaused(true);
      panel.show(
        'Another nest',
        [
          `The next wave also comes from the nest ${side}.`,
          'Yellow arrows show their way in. Moving your defences is free now.',
        ],
        [go],
      );
    }
  };

  const listen = (h: Happening): void => {
    view.happen(h, still());
    sounds.happen(h);
    if (h.is === 'placed') {
      if (pointing !== null) {
        selected = pointing;
        pointing = null;
      }
      if (lesson === 0) {
        lesson = 1;
        ui.say('Good. Spend the rest if you like, then tap Start.', 8);
      }
      predict();
    } else if (h.is === 'dropped') {
      if (lesson === 2) {
        lesson = 3;
        ui.say('Tap the dropped slice to put it back!', 5);
      }
    } else if (h.is === 'stolen') vibrate(80);
    else if (h.is === 'strain') ui.say('Too much power! Switch something off, or the fuse will blow.', 4);
    else if (h.is === 'tripped') {
      vibrate(120);
      ui.say('The fuse has blown. Tap the fuse box.', 6);
    } else if (h.is === 'told')
      ui.say(
        `A scout got home. The swarm now fears ${h.places === 1 ? 'one of your defences' : `${h.places} of your defences`}.`,
        4,
      );
    else if (h.is === 'cleared') {
      predict();
      if (sim.wave > 1) introduce();
      if (sim.wave === 1)
        ui.say('Red spikes: wasps died here, so others stay away. Moving things is free between waves.', 9);
    } else if (h.is === 'won' || h.is === 'lost') finish(h.is === 'won');
  };

  // Phones only let sound start as the finger lifts, not as it lands.
  for (const type of ['pointerup', 'touchend', 'click']) window.addEventListener(type, () => sounds.unlock());
  window.addEventListener('keydown', (e) => {
    sounds.unlock();
    if (e.repeat) return;
    if (e.code === 'KeyM') toggles[0].act();
    if (e.code !== 'Escape' && e.code !== 'KeyP') return;
    if (item || selected !== null) clear();
    else if (!paused) pause();
  });
  const resize = (): void => {
    view.resize(ui.bar.offsetTop + ui.bar.offsetHeight, ui.dock.offsetHeight);
    drawUntil = performance.now() + SETTLE_MS;
  };
  new ResizeObserver(resize).observe(root);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else drawUntil = performance.now() + SETTLE_MS;
  });

  const step = (): void => {
    view.before();
    const now = queue;
    queue = [];
    sim.step(now);
    for (const h of sim.happened) listen(h);
    if (now.some((c) => c.do !== 'rescue' && c.do !== 'aim' && c.do !== 'place' && c.do !== 'move')) predict();
  };

  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const speed = fast && sim.phase === 'wave' ? 2 : 1;
    if (!paused) owed = Math.min(owed + elapsed * speed, DT * MAX_STEPS_PER_FRAME * speed);
    while (!paused && owed >= DT) {
      owed -= DT;
      step();
    }
    const busy = sim.phase === 'wave' || item !== null || dragging || now < drawUntil;
    sounds.swarm(paused ? 0 : sim.wasps.length, sim.count('carried'));
    ui.update(now, sim, topic(), fast, settings);
    if (paused ? now >= drawUntil : !busy && now - drawn < CALM_MS) return;
    const plan: Plan | null = item && spot !== null ? { item, spot } : null;
    const look: Look = {
      plan,
      selected,
      moving,
      choosing: item !== null,
      routes,
      nests: sim.phase === 'build' ? [...new Set(sim.level.waves[sim.wave].map((g) => g.nest))] : [],
      danger: settings.danger,
      smell: settings.smell,
      still: still(),
    };
    view.draw(paused ? 1 : owed / DT, Math.min(0.1, (now - drawn) / 1000), look);
    drawn = now;
  };

  ui.update(last, sim, topic(), fast, settings);
  resize();
  predict();
  // For poking at the game from the console, with ?debug only.
  if (debug)
    Object.assign(window, {
      sting: {
        get sim() {
          return sim;
        },
        view,
        do: (c: Command) => queue.push(c),
      },
    });
  panel.show(
    'Sting Operation',
    [
      'The bakery is wrecked, but one cake made it. The wasps have noticed.',
      'Put defences where they fly. If a wasp dies carrying cake, tap the slice to put it back. Lose all 8 and it is over.',
    ],
    [{ text: () => 'Play', act: restart }, ...toggles],
  );
  requestAnimationFrame(frame);
}

start(app);
