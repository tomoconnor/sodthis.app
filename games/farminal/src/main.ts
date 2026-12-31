import './style.css';
import { Sounds } from './audio/sounds';
import { vibrate } from './audio/vibrate';
import { type Ghost, View } from './render/view';
import { Saves } from './save';
import { Ending } from './ending';
import { Last } from './last';
import { SpaceUi } from './space-ui';
import { WorldUi } from './world-ui';
import {
  BUILD,
  edgesRound,
  GOOD,
  GOODS,
  SPAN,
  type Upgrade,
  type Build,
  CROP,
  CROPS,
  type Command,
  type Crop,
  Farm,
  type Happening,
  HOURS,
  T,
  WIDE,
  isPlace,
  LIE,
  PLOT,
  plotCorner,
  plotOf,
  ANIMAL,
  type Animal,
  LAND_SQUARES,
  TOWNS,
  World,
  FARM,
  Space,
  STARS,
} from './sim';
import { ICON, type Row, type Tool, Ui } from './ui';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

/** One day at normal speed. */
const DAY_MS = 2500;
/** Hours when the rest of a day is hurried through. */
/** On the world map. */
const MONTH_MS = 1000;
/** Among the stars. */
const YEAR_MS = 1250;
const HURRY_MS = 28;
const SPEEDS = [1, 2, 4];
/** A finger that has moved less than this is still a tap. */
const SLOP = 9;
/** Wait this long before a still finger starts work, in case a second one is about to join it. */
const WAIT_MS = 110;
const COLOUR: Record<Crop, string> = { wheat: '#ffcf4a', corn: '#ffd84f', berries: '#e2447e', apples: '#ec4a3f' };

function start(root: HTMLElement): void {
  const saves = new Saves();
  const { settings } = saves;
  const sounds = new Sounds(settings.muted);
  const view = new View(root);
  const device = window.matchMedia('(prefers-reduced-motion: reduce)');
  let farm = saves.load() ?? new Farm(newSeed());
  let tool: Tool = 'move';
  let crop: Crop = 'wheat';
  let build: Build | null = null;
  /** Tiles being considered for building. */
  let plan: number[] = [];
  let planned: number[] = [];
  let playing = false;
  let speed = 1;
  let owed = 0;
  /** Set while the rest of a day is hurried through. */
  let hurrying = false;
  /** Set when the day should end once the finger lifts. */
  let dusk = false;
  let last = performance.now();
  let drawn = 0;
  let unsaved = false;
  let preparing: Generator<void> | null = null;
  /** Go straight to the world, with no journey: a saved game opens where it was left. */
  let jumping = false;

  /** Kept from one farm to the next, and what the stars explain once. */
  const SEEN = ['seen world', 'seen stars'];
  const SPACE_TOLD = ['stars', 'signal', 'stray', 'gate', 'alone'];
  const told = (what: string): boolean => settings.told.includes(what);
  /** Says something once, the first time it matters. */
  const teach = (what: string, text: string, seconds = 9): boolean => {
    if (told(what)) return false;
    settings.told.push(what);
    ui.say(text, seconds);
    return true;
  };

  const run = (c: Command): boolean => {
    const ok = farm.run(c);
    if (ok) unsaved = true;
    return ok;
  };
  /** Does it, or says why not. */
  const attempt = (c: Command): boolean => {
    const why = farm.refusal(c);
    if (why) ui.say(why, 2.5);
    return run(c);
  };

  const pick = (t: Tool): void => {
    view.selected = null;
    plan = [];
    planned = [];
    build = null;
    // A second tap on a tool puts it down.
    tool = tool === t && t !== 'move' ? 'move' : t;
    if (tool === 'clear') ui.say('Drag over whatever should go. There is no refund.', 5);
  };
  const forward = (c: Command, t: Tool): void => {
    if (!attempt(c)) return;
    tool = t;
    view.selected = null;
    if (!told('drag')) teach('drag', 'Now drag to do more of the same. Two fingers move the farm.');
    endIfDark();
  };

  const ui = new Ui(root, {
    tool: pick,
    crop: (c) => {
      crop = c;
      if (tool !== 'plant') pick('plant');
    },
    build: (b) => {
      build = b;
      plan = [];
      planned = [];
      tool = 'build';
      ui.say(
        `${BUILD[b].about} ${b === 'hedge' ? 'Drag a box round a field.' : b === 'road' || b === 'pipe' ? 'Drag to lay it.' : 'Tap where it should go.'}`,
        6,
      );
    },
    confirm: () => {
      if (!build || plan.length === 0) return;
      if (attempt({ do: 'build', build, at: plan })) {
        plan = [];
        planned = [];
        vibrate(15);
      }
    },
    cancel: () => {
      plan = [];
      planned = [];
    },
    undo: () => void run({ do: 'undo' }),
    day: () => {
      hurrying = true;
      owed = 0;
    },
    play: () => {
      playing = !playing;
      hurrying = false;
      owed = 0;
    },
    speed: () => {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    },
    sell: (c) => {
      run({ do: 'sell', good: c });
      ui.update();
    },
    hold: (c, on) => {
      run({ do: 'hold', good: c, on });
      ui.update();
    },
    label: (at, good) => {
      if (attempt({ do: 'label', at, good })) ui.close();
    },
    make: (at, recipe) => {
      if (attempt({ do: 'make', at, recipe })) ui.close();
    },
    buy: (at, animal, count) => {
      if (attempt({ do: 'buy', at, animal, count })) ui.update();
    },
    demolish: (at) =>
      ui.tell(
        'Knock it down?',
        ['You get back half of what it cost, and half of what any animals did. They go to live next door.'],
        'Yes, knock it down',
        () => run({ do: 'demolish', at }),
      ),
    skip: () => void run({ do: 'skip' }),
    take: (order) => {
      if (attempt({ do: 'take', order })) ui.update();
    },
    learn: (what) => {
      if (!attempt({ do: 'learn', what })) return;
      ui.update();
      if (what === 'corn' || what === 'berries' || what === 'apples') crop = what;
    },
    house: () => {
      if (attempt({ do: 'house' })) ui.close();
    },
    land: (plot) => {
      if (attempt({ do: 'land', plot })) ui.update();
    },
    plan: (plot, what) => {
      if (attempt({ do: 'plan', plot, plan: what })) ui.update();
    },
    drone: (count) => {
      for (let i = 0; i < count; i++) if (!attempt({ do: 'drone' })) break;
      ui.update();
    },
    duty: (from, to) => {
      if (attempt({ do: 'duty', from, to })) ui.update();
    },
    shrink: (panel) => {
      if (panel === 'top') settings.smallTop = !settings.smallTop;
      else {
        settings.smallDock = !settings.smallDock;
        // Never leave a tool in hand that cannot be seen.
        if (settings.smallDock) pick('move');
      }
      ui.shrink(settings.smallTop, settings.smallDock);
      saves.flush();
    },
    menu: () => menu(),
  });
  ui.farm = farm;
  ui.shrink(settings.smallTop, settings.smallDock);

  const menu = (): void =>
    ui.openMenu([
      ...(farm.world
        ? [
            {
              text: () => (away() ? 'Visit the farm' : farm.space ? 'Back to the stars' : 'Back to the world'),
              act: () => (away() ? home() : leave(farm.space !== null)),
            },
          ]
        : []),
      ...(view.inSpace ? [{ text: () => 'How the stars work', act: () => spaceUi.key() }] : []),
      { text: () => 'Carry on', act: () => ui.close() },
      ...(away()
        ? []
        : [
            {
              text: () => 'Centre the farm',
              act: () => {
                view.home(ui.top.offsetHeight, ui.dock.offsetHeight);
                ui.close();
              },
            },
          ]),
      {
        text: () => (settings.muted ? 'Sound: off' : 'Sound: on'),
        act: () => {
          settings.muted = !settings.muted;
          sounds.setMuted(settings.muted);
          saves.flush();
        },
      },
      {
        text: () => (still() ? 'Movement: less' : 'Movement: full'),
        act: () => {
          settings.still = !still();
          saves.flush();
        },
      },
      ...(saves.found()
        ? [
            {
              text: () => 'Bring back my lost farm',
              act: () =>
                ui.tell('Bring it back?', ['It replaces the farm you have now.'], 'Yes, bring it back', () => {
                  farm = saves.found() ?? farm;
                  reset();
                  saves.write(farm);
                  saves.forget();
                }),
            },
          ]
        : []),
      ...(farm.phase === 5 && away() ? [{ text: () => 'Look up', act: () => up() }] : []),
      ...(farm.phase >= 5 && away()
        ? [
            {
              text: () => (farm.space?.end ? 'See the end again' : 'See the ending again'),
              act: () => (farm.space?.end ? theEnd() : finale()),
            },
          ]
        : []),
      // Only for trying out, so these are not in the built game.
      ...(import.meta.env.DEV && farm.world
        ? [
            {
              text: () => 'Test: start the world again',
              act: () =>
                ui.tell(
                  'Start the world again?',
                  ['Your farm is not touched. The map goes back to one square.'],
                  'Yes, start it',
                  () => {
                    farm.world = new World();
                    farm.space = null;
                    farm.phase = 4;
                    view.fall();
                    lastOne.stop();
                    playing = false;
                    settings.told = settings.told.filter((t) => t !== 'blight' && t !== 'ending');
                    worldUi.pick(null);
                    saves.write(farm);
                    if (!view.arrived) leave(true);
                  },
                ),
            },
            {
              text: () => 'Test: start the stars again',
              act: () =>
                ui.tell(
                  'Start the stars again?',
                  ['Your farm and your world are not touched.'],
                  'Yes, start them',
                  () => {
                    farm.space = null;
                    farm.phase = 5;
                    playing = false;
                    lastOne.stop();
                    settings.told = settings.told.filter((t) => !SPACE_TOLD.includes(t));
                    up();
                  },
                ),
            },
            {
              text: () => 'Test: skip to the last part',
              act: () => {
                ui.close();
                playing = false;
                farm.space ??= new Space();
                farm.space.state.fill(FARM);
                farm.space.age.fill(4);
                farm.space.end = 0;
                farm.phase = 7;
                unsaved = true;
                if (view.arrived && !view.inSpace) view.rise(true);
                if (view.inSpace) lastField();
                else leave(true);
              },
            },
          ]
        : []),
      ...(import.meta.env.DEV
        ? [
            {
              text: () => 'Test: a farm at Headquarters',
              act: () =>
                ui.tell('Use a test farm?', ['It replaces the farm you have now.'], 'Yes, use it', () => {
                  void import('../tools/hq').then(({ hq }) => {
                    farm = hq();
                    reset();
                  });
                }),
            },
          ]
        : []),
      ...(import.meta.env.DEV && !farm.world ? [{ text: () => 'Test: the zoom out', act: () => leave() }] : []),
      {
        text: () => 'Start again',
        act: () =>
          ui.tell('Start again?', ['This farm will be gone for good.'], 'Yes, start again', () => {
            newFarm();
          }),
      },
    ]);
  const still = (): boolean => settings.still ?? device.matches;

  /** A new farm. Anyone who has seen the journeys may skip them this time. */
  const newFarm = (): void => {
    farm = new Farm(newSeed());
    settings.told = SEEN.filter((t) => told(t));
    lastOne.stop();
    view.fall();
    reset();
    saves.write(farm);
  };
  const reset = (): void => {
    view.drop();
    ui.farm = farm;
    view.load(farm);
    tool = 'move';
    crop = 'wheat';
    build = null;
    plan = [];
    planned = [];
    playing = hurrying = dusk = false;
    owed = 0;
    unsaved = true;
    resize();
    view.home(ui.top.offsetHeight, ui.dock.offsetHeight);
  };
  // What happened, in sound and pictures.

  const spared = (n: number): string => (n > 0 ? ` Your hedges saved ${n}.` : '');
  let takings = 0;
  let hungry = new Map<Animal, number>();
  let picked = new Map<Crop, { count: number; at: number }>();
  const show = (h: Happening): void => {
    sounds.happen(h);
    switch (h.is) {
      case 'tilled':
        view.burst(h.at, '#6f4530', 4);
        break;
      case 'planted':
        if (h.hand < 0) view.burst(h.at, '#8fd163', 3);
        break;
      case 'watered':
        view.burst(h.at, '#6fd0ec', 4);
        break;
      case 'harvested': {
        view.burst(h.at, COLOUR[h.crop], h.hand < 0 ? 6 : 3);
        if (h.hand < 0) view.pop(h.at, `+${h.count}`, COLOUR[h.crop]);
        const p = picked.get(h.crop);
        picked.set(h.crop, { count: (p?.count ?? 0) + h.count, at: h.at });
        break;
      }
      case 'cleared':
        view.burst(h.at, '#b98f5c', 8);
        break;
      case 'built':
        for (const at of h.at.slice(0, 12)) view.burst(at, '#ecd2a0', 4);
        break;
      case 'sold':
        takings += h.money;
        break;
      case 'made':
        break;
      case 'bought':
        view.burst(h.at + WIDE + 1, '#fff6e6', 10);
        break;
      case 'fed':
        if (h.hungry > 0) hungry.set(h.animal, (hungry.get(h.animal) ?? 0) + h.hungry);
        break;
      case 'filled':
        ui.say(`Order sent: ${h.count} ${GOOD[h.good].name.toLowerCase()} for $${h.money.toLocaleString('en-GB')}.`, 5);
        vibrate([12, 40, 12]);
        break;
      case 'late':
        ui.say(`The shop gave up waiting for its ${GOOD[h.good].name.toLowerCase()}.`, 5);
        break;
      case 'dawn':
        view.newDay(h.weather);
        if (h.weather === 'rain') teach('rain', 'Rain. Everything is watered today.');
        if (h.weather === 'drought') teach('drought', 'A drought. Pipes run dry, but your watering can still works.');
        break;
      case 'storm':
        if (h.lost > 0) ui.say(`A storm flattened ${h.lost} ${h.lost === 1 ? 'crop' : 'crops'}.${spared(h.saved)}`, 5);
        else teach('storm', 'A storm, but it missed your crops.');
        vibrate([60, 40, 90]);
        break;
      case 'frost':
        ui.say(
          h.lost > 0 ? `Frost. ${h.lost} crops lost.${spared(h.saved)}` : 'Frost, but there was nothing to lose.',
          6,
        );
        break;
      case 'lesson':
        ui.say(h.money > 0 ? `${h.job}: done. Here is $${h.money}.` : `${h.job}: done.`, 3.5);
        vibrate([12, 40, 12]);
        break;
      case 'moved':
        for (const at of farm.homeTiles) view.burst(at, '#ecd2a0', 14);
        view.selected = null;
        ui.say(`${farm.home.name}. ${farm.home.about}`, 6);
        if (farm.world) lookOut();
        break;
      case 'land': {
        const [x, y] = plotCorner(h.plot);
        for (let i = 1; i < PLOT; i += 3) {
          view.burst(farm.cell(x + i, y), '#95cf68', 4);
          view.burst(farm.cell(x + i, y + PLOT - 1), '#95cf68', 4);
        }
        vibrate([15, 40, 25]);
        break;
      }
      case 'gran':
        ui.tell('A letter from Gran', [
          '“I hear you have run out of money. Here is $60 and some wheat. Your grandfather farmed for fifty years and never once ate the seeds.”',
          'She has underlined “never once”.',
        ]);
        break;
      default:
        break;
    }
  };

  /** The next thing worth knowing, once a day has settled. */
  const guide = (): void => {
    if (ui.open || view.isAway) return;
    const full = farm.yesterday?.full ?? 0;
    if (full > 20) {
      ui.say(`${full} crops were not picked: there is no room for them. A depot would help.`, 5);
      return;
    }
    const low = CROPS.find((_, i) => farm.stock[i] > 0 && farm.price[i] < 0.8);
    if (low && farm.day > 3)
      teach('hold', `${CROP[low].name} is cheap today. Tap its price at the top to hold on to it.`, 9);
  };

  // Fingers. With a tool, one finger works. Without one it moves the farm. Two always move and zoom.

  const fingers = new Map<number, { x: number; y: number }>();
  let from: { x: number; y: number; at: number } | null = null;
  let stroke: { cell: number | null; done: number; why: string | null; begun: boolean; short: boolean } | null = null;
  let moved = false;
  let pinch: { far: number; zoom: number; x: number; y: number } | null = null;

  const commandFor = (at: number): Command | null =>
    tool === 'plant'
      ? { do: 'plant', at, crop }
      : tool === 'till' || tool === 'water' || tool === 'harvest' || tool === 'clear'
        ? { do: tool, at }
        : null;
  const work = (cell: number | null): void => {
    if (cell === null || !stroke) return;
    if (tool === 'build') {
      layTo(cell);
      return;
    }
    // Dragging these two has to be learned. Until then a stroke does the tile it began on.
    const lacks = (tool === 'till' && !farm.has('dragTill')) || (tool === 'water' && !farm.has('dragWater'));
    if (lacks && stroke.cell !== null) {
      if (cell !== stroke.cell) stroke.short = true;
      return;
    }
    if (!lacks && (tool === 'till' || tool === 'water')) {
      stroke.cell ??= cell;
      boxTo(stroke.cell, cell);
      return;
    }
    // A quick finger skips tiles, so do every one on the way.
    for (const at of between(stroke.cell ?? cell, cell)) {
      if (at === stroke.cell) continue;
      const c = commandFor(at);
      if (!c) continue;
      const why = farm.refusal(c);
      if (run(c)) {
        stroke.done++;
        if (stroke.done % 3 === 1) vibrate(6);
      } else stroke.why = why;
    }
    stroke.cell = cell;
  };
  /** Marks out a box to till or water. Nothing is done until the finger lifts, so a second finger can call it off. */
  let box: { to: number; todo: number[]; ghost: Ghost } | null = null;
  const boxTo = (a: number, b: number): void => {
    if (box?.to === b) return;
    const [ax, ay, bx, by] = [a % WIDE, Math.floor(a / WIDE), b % WIDE, Math.floor(b / WIDE)];
    const can: number[] = [];
    // Row by row from where the finger went down, so that is what gets done if there are too few jobs.
    for (let y = ay; ; y += Math.sign(by - ay)) {
      for (let x = ax; ; x += Math.sign(bx - ax)) {
        const c = commandFor(farm.cell(x, y));
        if (c && farm.refusal(c) === null) can.push(farm.cell(x, y));
        if (x === bx) break;
      }
      if (y === by) break;
    }
    const todo = can.slice(0, farm.jobsLeft);
    const sprite = tool === 'water' ? 'pipe' : 'road';
    box = { to: b, todo, ghost: { cells: [], sprite, good: todo.length > 0, gain: todo, edges: edgesRound(a, b) } };
    if (a === b) {
      ui.measure(null);
      return;
    }
    const verb = tool === 'water' ? 'Water' : 'Till';
    const short = can.length - todo.length;
    const tiles = `${todo.length} ${todo.length === 1 ? 'tile' : 'tiles'}`;
    ui.measure(short > 0 ? `${verb} ${tiles}. No jobs left today for ${short} more.` : `${verb} ${tiles}`);
  };
  /** Does everything in the box. */
  const doBox = (): void => {
    if (!box || !stroke) return;
    for (const at of box.todo) {
      const c = commandFor(at);
      if (c && run(c)) stroke.done++;
    }
    if (stroke.done > 0) vibrate(10);
    else if (stroke.cell !== null) {
      const c = commandFor(stroke.cell);
      stroke.why = (c && farm.refusal(c)) ?? 'Nothing to do there.';
    }
  };
  const between = (a: number, b: number): number[] => {
    const [ax, ay, bx, by] = [a % WIDE, Math.floor(a / WIDE), b % WIDE, Math.floor(b / WIDE)];
    const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    return Array.from({ length: steps + 1 }, (_, i) =>
      farm.cell(Math.round(ax + ((bx - ax) * i) / (steps || 1)), Math.round(ay + ((by - ay) * i) / (steps || 1))),
    );
  };
  /** Lays a road or pipe from where the finger went down, along and then up or down. */
  const layTo = (cell: number): void => {
    if (!stroke) return;
    if (build && isPlace(build)) {
      // Under the finger, and never over the edge.
      const n = SPAN[build];
      const x = Math.min(WIDE - n, Math.max(0, (cell % WIDE) - (n >> 1)));
      const y = Math.min(farm.tall - n, Math.max(0, Math.floor(cell / WIDE) - (n >> 1)));
      plan = [farm.cell(x, y)];
      return;
    }
    if (build === 'hedge') {
      stroke.cell ??= cell;
      // Round the box, leaving out any side already hedged.
      plan = [...new Set([...planned, ...edgesRound(stroke.cell, cell)])].filter((id) => farm.canHedge(id));
      return;
    }
    if (build === 'silo' || build === 'well') {
      plan = [cell];
      return;
    }
    stroke.cell ??= cell;
    const [ax, ay] = [stroke.cell % WIDE, Math.floor(stroke.cell / WIDE)];
    const [bx, by] = [cell % WIDE, Math.floor(cell / WIDE)];
    const path: number[] = [];
    for (let x = ax; x !== bx; x += Math.sign(bx - ax)) path.push(farm.cell(x, ay));
    for (let y = ay; y !== by; y += Math.sign(by - ay)) path.push(farm.cell(bx, y));
    path.push(cell);
    // Cross what is already there without paying for it twice.
    // It goes over or under the other kind.
    const same = (i: number): boolean =>
      build === 'road' ? farm.tile[i] === T.road : farm.tile[i] === T.pipe || farm.under[i] === 1;
    const all = new Set([...planned, ...path].filter((i) => !same(i)));
    plan = [...all];
  };
  const begin = (): void => {
    if (!from || stroke?.begun) return;
    if (tool === 'move' || (tool === 'build' && !build)) return;
    stroke = { cell: null, done: 0, why: null, begun: true, short: false };
    work(view.tileAt(from.x, from.y));
  };
  const endIfDark = (): void => {
    if (farm.jobsLeft === 0 && !playing) dusk = true;
  };

  view.canvas.addEventListener('pointerdown', (e) => {
    if (view.isAway) return;
    // Only so that a drag carries on over the panels. It fails for made-up touches, which do not need it.
    try {
      view.canvas.setPointerCapture(e.pointerId);
    } catch {}
    fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (fingers.size === 1) {
      from = { x: e.offsetX, y: e.offsetY, at: performance.now() };
      moved = false;
      stroke = null;
    } else if (fingers.size === 2) {
      finish(true);
      from = null;
      const [a, b] = [...fingers.values()];
      pinch = { far: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  });
  view.canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const [dx, dy] = [e.offsetX - f.x, e.offsetY - f.y];
    f.x = e.offsetX;
    f.y = e.offsetY;
    if (pinch && fingers.size >= 2) {
      const [a, b] = [...fingers.values()];
      const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      view.x -= (mx - pinch.x) / view.zoom;
      view.y -= (my - pinch.y) / view.zoom;
      pinch.x = mx;
      pinch.y = my;
      view.zoomAt(mx, my, pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinch.far)));
      return;
    }
    if (!from) return;
    if (!moved && Math.hypot(e.offsetX - from.x, e.offsetY - from.y) < SLOP) return;
    if (!moved) {
      moved = true;
      begin();
    }
    if (stroke?.begun) work(view.tileAt(e.offsetX, e.offsetY));
    else {
      view.x -= dx / view.zoom;
      view.y -= dy / view.zoom;
      view.clamp();
    }
  });
  /** The end of a stroke. */
  const finish = (cancelled: boolean): void => {
    if (!stroke) return;
    if (box) {
      ui.measure(null);
      if (!cancelled) doBox();
      box = null;
    }
    if (tool === 'build') {
      if (cancelled) plan = [...planned];
      else planned = [...plan];
    } else if (stroke.done === 0 && stroke.why && !cancelled) ui.say(stroke.why, 2.5);
    else if (stroke.short && !cancelled) ui.say('One tile at a time. The light bulb has an idea for that.', 3);
    if (farm.jobsLeft === 0 && stroke.done > 0) endIfDark();
    stroke = null;
    guide();
  };
  const lift = (e: PointerEvent): void => {
    sounds.unlock();
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size < 2) pinch = null;
    if (fingers.size > 0 || !from) return;
    const cancelled = e.type === 'pointercancel';
    if (!moved && !cancelled && !stroke) {
      const at = view.tileAt(from.x, from.y);
      // No tool does anything to the house, so a tap there always opens it.
      if (at !== null && farm.tile[at] === T.house && !(tool === 'build' && build)) ui.openHouse();
      else if (tool === 'move' || (tool === 'build' && !build)) look(at);
      else begin();
    }
    finish(cancelled);
    from = null;
  };
  view.canvas.addEventListener('pointerup', lift);
  view.canvas.addEventListener('pointercancel', lift);
  // A tap here can open a panel. Without this, the click that follows would press whatever the panel put there.
  view.canvas.addEventListener('touchend', (e) => e.cancelable && e.preventDefault(), {
    passive: false,
  });
  view.canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (!view.isAway) view.zoomAt(e.offsetX, e.offsetY, view.zoom * Math.exp(-e.deltaY * 0.0016));
    },
    { passive: false },
  );
  // Sound can only start again inside a touch, so try on every one.
  window.addEventListener('pointerup', () => sounds.unlock(), { capture: true });
  window.addEventListener('keydown', (e) => {
    sounds.unlock();
    if (e.key === 'Escape') {
      if (ui.open) ui.close();
      else if (view.isAway) {
        if (view.inSpace) spaceUi.tap(null);
        else if (farm.world) worldUi.pick(null);
        else view.comeBack();
      } else pick('move');
    }
  });

  const look = (at: number | null): void => {
    if (tool === 'build') tool = 'move';
    const wild = at === null && from ? view.plotAt(from.x, from.y) : null;
    if (wild !== null && farm.phase >= 3) {
      ui.openValley(wild);
      return;
    }
    if (at !== null && farm.placeAt(at)) {
      ui.openPlace(at);
      return;
    }
    if (at !== null && farm.tile[at] === T.house) {
      ui.openHouse();
      return;
    }
    view.selected = at === view.selected ? null : at;
  };
  /** The tile that was tapped, and only what makes sense there. */
  const tileRow = (at: number): Row => {
    const t = farm.tile[at];
    const far = farm.reach()[at] ? '' : 'Too far from a road.';
    const actions: (Row & { show: 'tile' })['actions'] = [];
    const add = (text: string, icon: string, c: Command, next: Tool): void => {
      if (farm.refusal(c) === null) actions.push({ text, icon, act: () => forward(c, next) });
    };
    const row = (title: string, note: string): Row => ({ show: 'tile', title, note: far || note, actions });
    const clear = (): void =>
      void actions.push({
        text: 'Clear',
        icon: ICON.clear,
        act: () => {
          run({ do: 'clear', at });
          view.selected = null;
        },
      });
    const plan = (): void => {
      if (farm.droneCount > 0)
        actions.push({ text: 'Plan field', icon: ui.droneIcon, act: () => ui.openValley(plotOf(at)) });
    };
    if (farm.hedgesOf(at).length > 0)
      actions.push({ text: 'Cut hedge', icon: ui.hedgeIcon, act: () => run({ do: 'prune', at }) });
    if (t === T.grass) {
      add('Till', ICON.till, { do: 'till', at }, 'till');
      plan();
      return row('Grass', 'Till it to grow something.');
    }
    if (t === T.soil) {
      for (const c of CROPS)
        if (farm.refusal({ do: 'plant', at, crop: c }) === null)
          actions.push({
            text: CROP[c].name,
            icon: ui.cropIcon(c),
            act: () => {
              crop = c;
              forward({ do: 'plant', at, crop: c }, 'plant');
            },
          });
      plan();
      return row('Soil', farm.piped()[at] ? 'Watered by pipes.' : 'Ready to sow.');
    }
    const c = farm.cropAt(at);
    if (c) {
      add('Pick', ICON.harvest, { do: 'harvest', at }, 'harvest');
      add('Water', ICON.water, { do: 'water', at }, 'water');
      clear();
      plan();
      if (farm.ripe(at)) return row(CROP[c].name, `Ready. Gives ${farm.gives(at)}.`);
      const days = farm.daysFor(c) - farm.age[at];
      const wet = farm.can[at] || farm.piped()[at] || farm.weather === 'rain';
      const water = CROP[c].thirsty
        ? wet
          ? 'Watered.'
          : 'Will not grow dry.'
        : farm.dry[at]
          ? 'Has been dry.'
          : wet
            ? 'Watered.'
            : 'Dry.';
      return row(CROP[c].name, `${days} ${days === 1 ? 'day' : 'days'} to go. ${water}`);
    }
    if (t === T.silo) {
      const held = farm.holds[at];
      actions.push({
        text: 'Use for',
        icon: held ? ui.goodIcon(GOODS[held - 1]) : ui.siloIcon,
        act: () => ui.openSilo(at),
      });
    }
    clear();
    const name = (Object.keys(BUILD) as Build[]).find((b) => b !== 'hedge' && T[b] === t)!;
    const note =
      name === 'silo'
        ? farm.byRoad(at)
          ? farm.holds[at]
            ? `Keeps up to ${farm.siloSize} ${GOOD[GOODS[farm.holds[at] - 1]].name.toLowerCase()}.`
            : `Holds ${farm.siloSize} of anything.`
          : 'Not beside a road, so it is not used.'
        : name === 'road' && farm.under[at]
          ? farm.flowing()[at]
            ? 'A pipe runs under it.'
            : 'The pipe under it is dry: join it to a well.'
          : name === 'pipe' && !farm.flowing()[at]
            ? 'Dry: join it to a well.'
            : BUILD[name].about;
    actions[actions.length - 1].text = 'Clear';
    return { show: 'tile', title: BUILD[name].name, note, actions };
  };

  /** What building this would do, shown before paying. */
  let ghostKey = '';
  let ghost: Ghost | null = null;
  const ghostNow = (): Ghost | null => {
    if (!build || plan.length === 0) return null;
    const good = farm.refusal({ do: 'build', build, at: plan }) === null;
    const key = `${build} ${plan.join()} ${good} ${farm.version}`;
    if (key === ghostKey && ghost) return ghost;
    ghostKey = key;
    if (build === 'hedge') {
      const was = farm.sheltered();
      const now = farm.shelterWith(plan);
      const gain = [...now.keys()].filter((i) => now[i] && !was[i]);
      ghost = { cells: [], sprite: 'hedge', good, gain, edges: plan };
      return ghost;
    }
    const have = build === 'road' ? farm.reach() : farm.piped();
    if (isPlace(build)) {
      ghost = { cells: plan, sprite: build, good, gain: [] };
      return ghost;
    }
    const radius = build === 'road' ? farm.reachRadius : build === 'silo' ? -1 : farm.waterRadius;
    const gain = new Set<number>();
    for (const at of plan)
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          const x = (at % WIDE) + dx;
          const y = Math.floor(at / WIDE) + dy;
          if (x < 0 || x >= WIDE || y < 0 || y >= farm.tall) continue;
          const i = farm.cell(x, y);
          if (!have[i] && !plan.includes(i)) gain.add(i);
        }
    ghost = { cells: plan, sprite: build, good, gain: [...gain] };
    return ghost;
  };
  /** Whether the pipes being laid would carry water. */
  const joined = (): boolean => {
    const wet = farm.flowing();
    return plan.some((at) =>
      [at - WIDE, at + WIDE, at % WIDE > 0 ? at - 1 : -1, at % WIDE < WIDE - 1 ? at + 1 : -1].some((i) => wet[i] === 1),
    );
  };
  /** The button that gets on with the lesson. */
  const pressNow = (): string | null => {
    const l = farm.lessonNow;
    if (!l || ui.open || playing) return null;
    const [first, second, third] = l.press;
    if (first === 'build') {
      if (tool !== 'build') return first;
      if (build !== second) return second;
      return plan.length > 0 ? third : null;
    }
    if (first === 'plant') {
      if (tool !== 'plant') return first;
      return second && crop !== second && farm.knows(second as Crop) ? second : null;
    }
    if (first === 'ideas') {
      const have = 'have' in l.count ? l.count.have : '';
      const any: Upgrade[] = have === 'corn' ? ['corn'] : have === 'hands' ? ['hand'] : ['baking', 'knitting', 'pizza'];
      return any.some((what) => farm.refusal({ do: 'learn', what }) === null) ? first : null;
    }
    if (first === 'valley') {
      const have = 'have' in l.count ? l.count.have : '';
      if (have === 'drones') return farm.refusal({ do: 'drone' }) ? null : first;
      if (have === 'plots') return LIE.some((_, plot) => farm.refusal({ do: 'land', plot }) === null) ? first : null;
      return first;
    }
    if (first === 'house') return farm.refusal({ do: 'house' }) ? null : first;
    if (first === 'water' && !farm.tile.includes(T.crop)) return tool === 'plant' ? null : 'plant';
    return first === tool ? null : first;
  };
  const rowNow = (): Row => {
    if (view.selected !== null && tool === 'move') return tileRow(view.selected);
    if (tool === 'plant') return { show: 'crops' };
    if (tool === 'build') {
      if (!build || plan.length === 0) return { show: 'builds' };
      const why = farm.refusal({ do: 'build', build, at: plan });
      const gain = ghostNow()?.gain.length ?? 0;
      const lonely = (build === 'silo' || isPlace(build)) && !farm.covers(build, plan).some((at) => farm.byRoad(at));
      const note =
        why ??
        (lonely
          ? 'Not beside a road, so it would not be used.'
          : build === 'silo'
            ? `Holds ${farm.siloSize} more.`
            : isPlace(build)
              ? 'Touching a road. Good.'
              : build === 'road'
                ? `Reaches ${gain} more tiles.`
                : build === 'hedge'
                  ? `Shelters ${gain} more tiles.`
                  : build === 'pipe' && !joined()
                    ? 'Dry: it must touch a well, or a pipe from one.'
                    : `Waters ${gain} more tiles.`);
      const name =
        build === 'hedge'
          ? 'Hedge'
          : plan.length > 1
            ? `${plan.length} ${build === 'road' ? 'roads' : 'pipes'}`
            : BUILD[build].name;
      return { show: 'confirm', text: `${name}: $${plan.length * BUILD[build].price}`, note, ok: why === null };
    }
    return { show: 'none' };
  };

  // The rough zoom out.

  const caption = document.createElement('button');
  caption.className = 'caption';
  caption.type = 'button';
  caption.hidden = true;
  root.append(caption);
  caption.addEventListener('click', () => (view.arrived && !view.inSpace ? view.comeBack() : view.skip()));
  const leave = (jump = false): void => {
    ui.close();
    jumping = jump;
    playing = hurrying = false;
    pick('move');
    preparing = view.prepare();
  };

  // The world map.

  /** Whether the world is on the screen, or on its way there. */
  const away = (): boolean => view.isAway || preparing !== null;
  const home = (): void => {
    ui.close();
    view.fall();
    playing = false;
    view.comeBack();
  };
  const worldUi = new WorldUi(root, ui, {
    world: (act) => {
      const ok = attempt({ do: 'world', ...act });
      if (ok && act.act !== 'month') vibrate(12);
      return ok;
    },
    play: () => {
      playing = !playing;
      owed = 0;
      worldUi.askAgain();
    },
    speed: () => {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    },
    menu: () => menu(),
    up: () => up(),
  });
  const spaceUi = new SpaceUi(
    root,
    ui,
    {
      space: (act) => {
        const ok = attempt({ do: 'space', ...act });
        if (ok && act.act !== 'year') vibrate(12);
        return ok;
      },
      play: () => {
        playing = !playing;
        owed = 0;
        spaceUi.askAgain();
      },
      speed: () => {
        speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      },
      menu: () => menu(),
    },
    () => (farm.space?.end ? theEnd() : lastField()),
  );
  /** From the world to the stars. */
  const up = (): void => {
    ui.close();
    playing = false;
    worldUi.pick(null);
    spaceUi.picked = spaceUi.linking = null;
    if (!farm.space && !run({ do: 'up' })) return;
    save();
    view.rise();
    if (!still()) sounds.soar();
  };
  const lookUp = (): void =>
    ui.tell(
      'It has got dark',
      [
        'You had never looked up before. There was always something to pick.',
        'There are some lights. Nobody is farming them.',
      ],
      'Look up',
      () => up(),
    );
  const lastOne = new Last(root, (what) => sounds.lastField(what));
  const lastField = (): void => {
    if (lastOne.on || !view.above) return;
    ui.close();
    ui.quiet();
    spaceUi.picked = null;
    lastOne.start(root.clientWidth, root.clientHeight, (leaveOne) => {
      if (farm.space?.end === 0) run({ do: 'space', act: 'end', option: leaveOne ? 1 : 0 });
      save();
      theEnd();
    });
  };
  const theEnd = (): void => {
    ui.close();
    ui.quiet();
    ending.finish(
      farm,
      still(),
      () => {
        // The screen stays dark for a moment, and there is the shed again.
        const dark = document.createElement('div');
        dark.className = 'dawn';
        root.append(dark);
        dark.addEventListener('animationend', () => dark.remove());
        newFarm();
      },
      () => lastOne.stop(),
    );
  };
  const spaceNews = (): void => {
    const { space } = farm;
    if (!space || space.news.length === 0) return;
    const { news } = space;
    space.news = [];
    /** Explains something once, and stops time for it. */
    const explain = (what: string, title: string, lines: string[]): boolean => {
      if (told(what) || ui.open) return false;
      settings.told.push(what);
      ui.tell(title, lines);
      return true;
    };
    for (const n of news) {
      sounds.space(n);
      const name = 'star' in n ? STARS[n.star].name : '';
      if (n.is === 'farm' && n.back) ui.say(`${name} is back. It says it is very sorry.`, 4);
      if (n.is === 'doubt') {
        const fix = space.relaysFor(n.star).length > 0;
        if (
          explain('signal', `${name} has no signal`, [
            'Home sends out a signal that keeps farms in line. It fades with distance, and this one is too far away. In time it will go astray.',
            fix
              ? 'To fix it, turn a farm nearer home into a relay, which passes the signal on. The ones that would work have a white ring.'
              : 'To fix it, join it to a green farm with a warp gate, or farm the stars between here and home.',
          ])
        )
          spaceUi.picked = n.star;
      }
      if (n.is === 'stray' || n.is === 'slip') {
        vibrate([30, 50, 30]);
        const why =
          n.is === 'slip'
            ? `${name} was at the faint end of the signal, and stopped listening.`
            : n.from === null
              ? `${name} had no signal for too long.`
              : `${STARS[n.from].name} has taken ${name}.`;
        if (
          !explain('stray', 'Gone astray', [
            why,
            'It will take its neighbours, one by one. Tap it and send a probe to bring it back.',
          ])
        )
          ui.say(why, 5);
      }
      if (n.is === 'gate')
        if (
          !explain('gate', 'A warp gate', [
            'It joins any two farms, however far apart, as if they were side by side.',
            'Use it to get the signal to stars that are too far for a relay. Tap a farm, then Start a warp gate, then tap the other end.',
          ])
        )
          ui.say('You have another warp gate.', 4);
      if (n.is === 'whole') {
        playing = false;
        vibrate([40, 60, 40, 60, 120]);
        spaceUi.picked = spaceUi.linking = null;
        save();
        setTimeout(() => lastField(), 1800);
      }
    }
  };
  const lookOut = (): void => {
    if (told('zoom')) return;
    ui.tell(
      'You can see everything',
      [
        'The whole valley is yours, and it looks smaller than you expected.',
        'The bank has lent you $80m. It is your bank now.',
      ],
      'Look out of the window',
      () => leave(),
    );
  };
  const ending = new Ending(root, (step) => sounds.ending(step));
  const finale = (): void => {
    ui.close();
    ui.quiet();
    ending.play(farm, still(), () => {
      const first = !told('ending');
      if (first) settings.told.push('ending');
      saves.flush();
      if (first) setTimeout(() => farm.phase === 5 && view.arrived && !ui.open && lookUp(), still() ? 500 : 3500);
    });
  };
  const worldNews = (): void => {
    const { world } = farm;
    if (!world || world.news.length === 0) return;
    const { news } = world;
    world.news = [];
    for (const n of news) {
      sounds.world(n, world.count / LAND_SQUARES);
      if (n.is === 'square') view.lightUp(n.at);
      if (n.is === 'block' && worldUi.picked === n.block) worldUi.pick(null);
      if (n.is === 'town') {
        const name = TOWNS.get(n.block)?.name;
        ui.say(
          n.bought
            ? `${name} has been bought. They were very polite about it.`
            : `${name} has moved out. Nobody is sure where to.`,
          5,
        );
      }
      if (n.is === 'blight' && n.from !== null) vibrate(30);
      if (n.is === 'blight' && n.from === null) {
        vibrate([30, 50, 30]);
        if (told('blight')) ui.say('Blight has broken out.', 4);
        else {
          settings.told.push('blight');
          ui.tell('Blight', [
            'It spreads to neighbours that are used for the same thing. Left alone, it kills half of every block it reaches.',
            'Send a crew to burn it out, or change what the neighbours are for. Blocks that differ from their neighbours are safe.',
          ]);
        }
      }
      if (n.is === 'over') ui.say(`The blight is over. ${n.lost} squares have gone back to the wild.`, 5);
      if (n.is === 'spared') ui.say('Blight broke out, and found no two neighbours alike. It gave up.', 5);
      if (n.is === 'union')
        ui.say(
          world.united
            ? 'The towns have put their prices up, and are holding out together.'
            : 'The towns that are left have put their prices up.',
          6,
        );
      if (n.is === 'whole') {
        playing = false;
        vibrate([40, 60, 40, 60, 120]);
        worldUi.pick(null);
        save();
        finale();
      }
    }
  };
  view.canvas.addEventListener('pointerup', (e) => {
    if (lastOne.on) {
      const { x, y } = drag ?? { x: e.offsetX, y: e.offsetY };
      lastOne.touch(e.offsetX, e.offsetY, x, y);
      // The end of a stroke is not a tap, or tilling would sow the seed.
      if (pressed && Math.hypot(e.offsetX - pressed.x, e.offsetY - pressed.y) < SLOP) lastOne.tap(e.offsetX, e.offsetY);
      drag = pressed = null;
    } else if (view.inSpace) {
      if (view.above && !ui.open) spaceUi.tap(view.starAt(e.offsetX, e.offsetY));
    } else if (farm.world && view.arrived && !ui.open) worldUi.pick(view.blockAt(e.offsetX, e.offsetY));
  });
  // Tilling the last field.
  let drag: { x: number; y: number } | null = null;
  let pressed: { x: number; y: number } | null = null;
  view.canvas.addEventListener('pointerdown', (e) => {
    if (!lastOne.on) return;
    drag = pressed = { x: e.offsetX, y: e.offsetY };
    lastOne.touch(e.offsetX, e.offsetY, e.offsetX, e.offsetY);
  });
  view.canvas.addEventListener('pointermove', (e) => {
    if (!lastOne.on || !drag) return;
    lastOne.touch(e.offsetX, e.offsetY, drag.x, drag.y);
    drag = { x: e.offsetX, y: e.offsetY };
  });
  view.canvas.addEventListener('pointercancel', () => {
    drag = null;
  });

  // A phone on its side has no room for the farm between the panels.

  const sideways = window.matchMedia('(orientation: landscape) and (max-height: 520px) and (pointer: coarse)');
  let stubborn = false;
  /** Room left for the panels over the world: fixed, so that the map keeps still as they change. */
  let worldHeight = [root.clientWidth < 360 ? 114 : 100, 178];
  const turn = document.createElement('div');
  turn.className = 'turn';
  turn.innerHTML = '<div class="phone" aria-hidden="true"></div><h2>Oi, turn me over</h2>';
  const anyway = document.createElement('button');
  anyway.type = 'button';
  anyway.textContent = 'Play sideways anyway';
  turn.append(anyway);
  root.append(turn);
  const tilt = (): void => {
    turn.hidden = stubborn || !sideways.matches;
  };
  anyway.addEventListener('click', () => {
    stubborn = true;
    tilt();
  });
  sideways.addEventListener('change', () => {
    stubborn = false;
    tilt();
  });
  tilt();

  // Time.

  const pass = (ms: number): void => {
    if (view.inSpace) {
      const { space } = farm;
      if (!space || !view.above || ui.open || !turn.hidden || !playing) return;
      owed += ms * speed;
      while (owed >= YEAR_MS && playing) {
        owed -= YEAR_MS;
        if (space.choice || space.whole) break;
        run({ do: 'space', act: 'year' });
        if (space.year % 5 === 0) save();
        // Something new may have been explained: let it be read.
        if (space.news.length > 0) break;
      }
      return;
    }
    if (farm.world && view.arrived && !ui.open && turn.hidden && playing) {
      owed += ms * speed;
      while (owed >= MONTH_MS && playing) {
        owed -= MONTH_MS;
        if (farm.world.choice || farm.world.whole) break;
        run({ do: 'world', act: 'month' });
        if (farm.world.month % 8 === 0) save();
      }
      return;
    }
    if (ui.open || view.isAway || preparing || !turn.hidden) return;
    if (dusk && fingers.size === 0) {
      dusk = false;
      hurrying = true;
      ui.say('It is getting dark.', 1.5);
      owed = -450;
    }
    if (!playing && !hurrying) return;
    owed += ms * (hurrying ? 1 : speed);
    const hour = hurrying ? HURRY_MS : DAY_MS / HOURS;
    // With no farmhands there is nothing to watch.
    if (hurrying && farm.hands.length === 0 && owed >= 0) {
      owed = 0;
      hurrying = false;
      run({ do: 'day' });
      return;
    }
    while (owed >= hour) {
      owed -= hour;
      if (farm.hour < HOURS) run({ do: 'hour' });
      if (farm.hour >= HOURS) {
        // Never end the day in the middle of a stroke.
        if (stroke) {
          owed = 0;
          return;
        }
        run({ do: 'day' });
        if (hurrying) {
          hurrying = false;
          owed = 0;
          return;
        }
      }
    }
  };

  const resize = (): void => {
    view.resize(root.clientWidth, root.clientHeight);
    lastOne.resize(root.clientWidth, root.clientHeight);
    view.clamp();
  };
  const save = (): void => {
    if (!unsaved) return;
    unsaved = false;
    saves.write(farm);
  };

  const tick = (now: number): void => {
    requestAnimationFrame(tick);
    const ms = Math.min(100, now - last);
    last = now;
    if (from && !stroke && !moved && fingers.size === 1 && now - from.at > WAIT_MS) begin();
    if (preparing) {
      // A few milliseconds a frame, so that the farm never freezes.
      const until = performance.now() + 9;
      while (performance.now() < until)
        if (preparing.next().done) {
          preparing = null;
          if (jumping) {
            view.arrive();
            view.rise(true);
          } else {
            view.leave();
            if (!still()) sounds.soar();
          }
          break;
        }
    }
    const { day } = farm;
    pass(ms);
    const news = farm.happened;
    farm.happened = [];
    picked = new Map();
    takings = 0;
    hungry = new Map();
    for (const h of news) show(h);
    worldNews();
    spaceNews();
    lastOne.tick(ms / 1000);
    ending.tick(ms / 1000);
    // A game that was finished before there was an ending.
    if (farm.phase === 5 && view.arrived && !told('ending') && !ending.on && !ui.open) finale();
    view.night = farm.phase >= 5 && told('ending') && !ending.on;
    view.last = lastOne.field;
    view.star = spaceUi.picked;
    view.linking = spaceUi.linking;
    if (takings > 0) view.pop(farm.houseAt, `+$${takings.toLocaleString('en-GB')}`, '#ffc94d');
    if (hungry.size > 0) {
      const who = [...hungry].map(([a, n]) => `${n} ${(n === 1 ? ANIMAL[a].one : ANIMAL[a].name).toLowerCase()}`);
      const what = [...hungry.keys()].map((a) => GOOD[(ANIMAL[a].eats ?? ['wheat'])[0]].name.toLowerCase());
      ui.say(`${who.join(' and ')} went hungry: not enough ${what.join(' or ')}.`, 6);
    }
    for (const [c, p] of picked)
      if (news.some((h) => h.is === 'harvested' && h.hand >= 0 && h.crop === c) && playing === false && hurrying)
        view.pop(p.at, `+${p.count}`, COLOUR[c]);
    if (farm.day !== day) {
      save();
      guide();
    }
    // Thirty frames a second is plenty when nobody is touching it, and keeps a phone cool.
    const rest = fingers.size === 0 && !view.busy && !preparing;
    if (rest && now - drawn < 31) return;
    const dt = Math.min(0.1, (now - drawn) / 1000);
    drawn = now;
    view.still = still();
    view.ghost = box?.ghost ?? ghostNow();
    const plumbing = tool === 'build' && (build === 'well' || build === 'pipe');
    view.showWater = plumbing || tool === 'plant';
    view.selling = farm.phase >= 3;
    view.callHouse = farm.refusal({ do: 'house' }) === null;
    view.showShelter = tool === 'build' && build === 'hedge';
    view.showReach = tool === 'till' || tool === 'plant' || (tool === 'build' && build === 'road');
    view.daylight = Math.max(farm.jobs / farm.jobsADay, farm.hour / HOURS);
    view.draw(dt);
    root.classList.toggle('away', view.isAway);
    if (view.arrived && !told('zoom') && farm.world) {
      settings.told.push('zoom');
      save();
    }
    if (view.arrived && farm.world && !told('seen world')) settings.told.push('seen world');
    if (view.above && !told('stars')) {
      settings.told.push('stars');
      if (!told('seen stars')) settings.told.push('seen stars');
      save();
      saves.flush();
    }
    const inWorld = farm.world !== null && view.arrived && !view.inSpace;
    // The first time, there is no way past it.
    caption.hidden = view.inSpace
      ? view.above || !told('seen stars')
      : !view.isAway || (farm.world !== null && (view.arrived || !told('seen world')));
    root.classList.toggle('in-world', inWorld || view.inSpace);
    worldUi.show(farm, inWorld, playing, speed);
    spaceUi.show(farm, view.above, playing, speed);
    ui.speakFrom(view.above ? spaceUi.dock : inWorld ? worldUi.dock : ui.dock);
    view.picked = worldUi.picked;
    if (farm.world) {
      if (view.above) worldHeight = [Math.max(worldHeight[0], spaceUi.top.offsetHeight), 178];
      if (inWorld) worldHeight = [Math.max(worldHeight[0], worldUi.top.offsetHeight), 178];
      view.margins = { top: worldHeight[0], bottom: worldHeight[1] };
    }
    const words = view.arrived && !view.inSpace ? 'That is your farm. Tap to go back.' : 'Skip';
    if (caption.textContent !== words) caption.textContent = words;
    const quiet = view.isAway || ui.open;
    sounds.air(!quiet && (farm.weather === 'rain' || farm.weather === 'storm'));
    ui.show({ farm, tool, crop, build, row: rowNow(), playing, speed, press: pressNow() });
  };

  new ResizeObserver(resize).observe(root);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      playing = hurrying = false;
      save();
    }
    last = performance.now();
  });
  window.addEventListener('pagehide', save);

  view.load(farm);
  resize();
  ui.show({ farm, tool, crop, build, row: { show: 'none' }, playing, speed, press: null });
  view.home(ui.top.offsetHeight, ui.dock.offsetHeight);
  view.draw(0);
  if (farm.world) {
    if (told('zoom')) leave(true);
    else lookOut();
  }
  if (saves.lost) ui.tell('A fresh start', ['Your saved farm could not be read, so this is a new one. Sorry.']);
  requestAnimationFrame(tick);
  if (new URLSearchParams(location.search).has('debug'))
    Object.assign(window, {
      farminal: {
        get farm() {
          return farm;
        },
        set farm(f: Farm) {
          farm = f;
          reset();
        },
        view,
        ui,
        leave,
      },
    });
}

/** Which farm this is. Only this choice is left to chance: the rest follows from it. */
const newSeed = (): number => (Math.random() * 0x100000000) >>> 0;

start(app);
