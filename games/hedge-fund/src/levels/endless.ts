import type { GateDef, HedgeDef, Level, Rect } from '../sim/level';
import { Rng } from '../sim/rng';
import { parseLevel } from './loader';

/** Health won back, as a fraction of the full bar, for clearing a round. */
export const ROUND_HEAL = 0.1;

const FIRE_RATE = 6;
const LANE_Y = 9;
const LABELS = [99, 50, 25, 20, 10, 5, 3, 2];
const SMALL_LABELS = [3, 2];
/** Every gate on a field multiplied together must stay below this for totals to be exact. */
const GATE_BUDGET = 2.4e12;
/** Five ×99 gates. Beyond this the numbers stop growing and only the pressure does. */
const RICHEST = 99 * 99 * 99 * 99 * 99;

const NAMES = [
  'Offshore Account',
  'Margin Call',
  'Dead Cat Bounce',
  'Golden Handshake',
  'Bull Run',
  'Bear Trap',
  'Junk Bonds',
  'Petty Cash',
  'Rights Issue',
  'Rounding Error',
  'Soft Landing',
  'Hard Landing',
  'Growth Stock',
  'Toxic Assets',
  'Topiary Futures',
  'Trimmed Margins',
  'Green Shoots',
  'Stock Taking',
  'Shrubprime',
  'Liquid Assets',
];

type Kind = 'plain' | 'four' | 'leverage' | 'double' | 'ladder' | 'shut' | 'slim';
const HINTS: Record<Kind, string> = {
  plain: 'Cut through to the lane that multiplies most.',
  four: 'Four lanes. Find the one that multiplies most.',
  leverage: 'The best lane has a gate before its hedge, so every banker cuts as many.',
  double: 'The best lane has two hedges, with a gate between them to help with the second.',
  ladder: 'Small gates in a long row. Multiply them before you judge them.',
  shut: 'Every lane is hedged. The thinnest hedge pays least.',
  slim: 'The best lane is narrow, so hold a steady aim.',
};

/** The largest gates whose product stays within `worth`, in a shuffled order. */
function gatesWorth(worth: number, labels: readonly number[], most: number, rng: Rng): number[] {
  const out: number[] = [];
  let rest = worth;
  while (out.length < most) {
    const m = labels.find((l) => l <= rest);
    if (m === undefined) break;
    out.push(m);
    rest /= m;
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.range(0, i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const product = (gates: readonly number[]) => gates.reduce((n, m) => n * m, 1);

/**
 * The garden for one round of an endless run. The same seed and round always
 * give the same garden, and nothing about it depends on how the player is doing.
 * Rounds grow by known rules: bigger gates and hordes, less time, thicker hedges.
 */
export function endlessRound(seed: number, round: number): Level {
  const rng = new Rng((Math.imul(seed ^ 0x9e3779b9, 2654435761) + Math.imul(round, 1597334677)) >>> 0);
  for (let i = 0; i < 4; i++) rng.range(0, 1);
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng.range(0, list.length)))];

  let target = 25;
  for (let r = 1; r < round && target < RICHEST; r++) target *= 2.6;
  target = Math.min(target * rng.range(0.8, 1.3), RICHEST);

  const kinds: Kind[] = ['plain'];
  if (round >= 2) kinds.push('slim', 'shut');
  if (round >= 3) kinds.push('four', 'double', 'leverage');
  if (round >= 3 && target < 5e4) kinds.push('ladder');
  const kind = pick(kinds);

  // Lanes are laid out with the best one on the left, then perhaps mirrored.
  const widths = kind === 'four' ? [4.5, 4.5, 4.5, 5] : kind === 'slim' ? [3, 6, 6] : [5, 5, 5];
  const width = widths.reduce((n, w) => n + w + 0.5, -0.5);
  const cut = 1 + 0.03 * (round - 1);

  const rich = kind === 'ladder' ? gatesWorth(target, SMALL_LABELS, 10, rng) : gatesWorth(target, LABELS, 5, rng);
  const worth = product(rich);
  const open = gatesWorth(Math.max(2, Math.min(20, worth / 50)), LABELS, 1, rng);
  const spare = GATE_BUDGET / (worth * product(open));
  const lesser = gatesWorth(Math.min(worth / 5, spare), LABELS, 3, rng);
  const decoy = kind === 'four' ? gatesWorth(Math.min(worth / 12, spare / product(lesser)), LABELS, 2, rng) : [];
  const lanes = kind === 'four' ? [rich, open, decoy, lesser] : [rich, open, lesser];

  const rails: Rect[] = [];
  const hedges: HedgeDef[] = [];
  const gates: GateDef[] = [];
  const step = kind === 'ladder' ? 1 : 2;
  const firstGate = 13.5;
  const top = Math.ceil(Math.max(19, firstGate + rich.length * step + (kind === 'double' ? 3 : 1)));
  let x = 0;
  lanes.forEach((stack, lane) => {
    const w = widths[lane];
    const last = lane === lanes.length - 1;
    const hedge = (y: number, h: number, health: number) =>
      hedges.push({ x, y, w, h, health: Math.round(health * cut) });
    const gate = (y: number, multiplier: number) => gates.push({ x, y, w, multiplier });
    if (lane === 1) {
      if (kind === 'shut') hedge(LANE_Y, 1, 8);
      stack.forEach((m) => gate(kind === 'shut' ? 11.5 : 9.5, m));
    } else if (lane === 0 && kind === 'leverage') {
      gate(9.5, stack[0]);
      hedge(10.5, 2.5, 26 * Math.min(stack[0], 30));
      stack.slice(1).forEach((m, i) => gate(firstGate + 0.5 + i * step, m));
    } else if (lane === 0 && kind === 'double') {
      hedge(LANE_Y, 1.5, 22);
      gate(11.5, stack[0]);
      hedge(12.5, 1.5, 22 * Math.min(stack[0], 30));
      stack.slice(1).forEach((m, i) => gate(firstGate + 1.5 + i * step, m));
    } else {
      hedge(LANE_Y, 3, lane === 0 ? 22 : rng.range(20, 34));
      stack.forEach((m, i) => gate(firstGate + i * (lane === 0 ? step : 2), m));
    }
    x += w;
    if (!last) rails.push({ x, y: LANE_Y, w: 0.5, h: top - LANE_Y });
    x += 0.5;
  });
  if (rng.range(0, 1) < 0.5) {
    for (const r of [...rails, ...hedges, ...gates]) r.x = width - r.x - r.w;
  }

  // Seconds between the start and the horde reaching the lanes.
  const grace = Math.max(5, 27 - 0.65 * Math.min(15, round - 1) - 0.3 * Math.max(0, round - 16));
  const distance = round >= 4 && rng.range(0, 1) < 0.3 ? 30 : 15;
  const size = Math.round(FIRE_RATE * worth * (0.8 + 0.05 * (round - 1)) * rng.range(0.85, 1.15));
  return parseLevel({
    id: `endless-${round}`,
    name: pick(NAMES),
    hint: HINTS[kind],
    seed: Math.floor(rng.range(0, 0xffffffff)),
    field: { width, length: top + distance + 16 },
    cannon: { fireRate: FIRE_RATE, startX: width / 2 },
    player: { health: Math.max(20, Math.round(size * 0.05)) },
    horde: { size, speed: distance / grace, frontY: top + distance },
    rails,
    hedges,
    gates,
  });
}
