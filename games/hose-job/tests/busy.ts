import { AIM_MAX, Sim, WATER_PER_BRICK } from '../src/sim';
import { board } from './helpers';

/** 200 balls loose in a maze, with a large tank pouring down through it. */
export function busySim(): Sim {
  const sim = new Sim(
    board(
      [
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#DDDDDDDDDDDD#',
        '#............#',
        '#.##.##.##.#.#',
        '#............#',
        '#..#.##.#.##.#',
        '#............#',
        '#.##.#.##.##.#',
        '#............#',
        '#............#',
        '#.#.##.#.##..#',
        '#............#',
        '#.##...##..#.#',
        '#............#',
        '#.#..#...#.#.#',
        '#............#',
        '######..######',
        '..............',
      ],
      { D: { kind: 'door', hp: 1 }, '#': { kind: 'brick', hp: 9999 } },
      {
        tanks: [{ x: 1, y: 1, w: 12, h: 4 }],
        balls: 200,
        launcher: { x: 7, y: 21.5 },
        fire: { x: 1, y: 19, w: 1, h: 1, need: 47 * WATER_PER_BRICK, look: 'car' },
      },
    ),
  );
  sim.fire(0);
  while (sim.toLaunch > 0) {
    // A fan of shots rather than one line, so the balls spread through the maze.
    sim.aim = ((sim.toLaunch * 73) % (AIM_MAX * 2)) - AIM_MAX;
    sim.step();
  }
  return sim;
}
