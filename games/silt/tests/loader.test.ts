import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allocate, LevelError, parseLevel } from '../src/levels/loader';
import { CELL, levelJson, type Spec } from './helpers';

const good: Spec = {
  cols: 4,
  rows: 5,
  trays: [
    {
      x: 0,
      y: 0,
      w: 4,
      h: 1,
      sand: [
        { color: 'clay', x: 0, y: 0, w: 2, h: 1 },
        { color: 'moss', x: 2, y: 0, w: 2, h: 0.5 },
      ],
    },
  ],
  walls: [{ x: 3, y: 4, w: 1, h: 1 }],
  blocks: [
    { color: 'clay', x: 0, y: 2, w: 2, h: 1 },
    { color: 'clay', x: 0, y: 3, w: 1, h: 1 },
    { color: 'moss', x: 2, y: 2, w: 1, h: 2 },
  ],
};

describe('capacity allocation', () => {
  it('always hands out the exact total', () => {
    for (let total = 0; total < 200; total++) {
      for (const areas of [[1], [1, 1, 1], [2, 1, 4], [6, 1, 1, 3]]) {
        const shares = allocate(total, areas);
        const sum = areas.reduce((a, b) => a + b);
        expect(shares.reduce((a, b) => a + b)).toBe(total);
        shares.forEach((s, i) => expect(Math.abs(s - (total * areas[i]) / sum)).toBeLessThan(1));
      }
    }
  });

  it('gives the remainder to the largest fractions, then the earliest block', () => {
    expect(allocate(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(allocate(11, [1, 1, 1])).toEqual([4, 4, 3]);
    expect(allocate(5, [1, 2])).toEqual([2, 3]);
  });

  it('is applied per colour by the loader', () => {
    const level = parseLevel(levelJson(good));
    expect(level.blocks.map((b) => b.capacity)).toEqual([432, 216, CELL]);
  });
});

describe('level validation', () => {
  const rejects = (change: (s: Spec) => void, message: RegExp): void => {
    const spec = structuredClone(good);
    change(spec);
    expect(() => parseLevel(levelJson(spec))).toThrow(LevelError);
    expect(() => parseLevel(levelJson(spec))).toThrow(message);
  };

  it('accepts the starting point these cases are made from', () => {
    expect(() => parseLevel(levelJson(good))).not.toThrow();
  });
  it('rejects sand with no block', () => {
    rejects((s) => s.blocks.pop(), /moss: has sand but no block/);
  });
  it('rejects a block with no sand', () => {
    rejects((s) => s.trays![0].sand.pop(), /moss: has a block but no sand/);
  });
  it('rejects too little sand to go round', () => {
    rejects((s) => Object.assign(s.trays![0].sand[0], { w: 1 / 18, h: 1 / 18 }), /too little clay/);
  });
  it('rejects overlaps', () => {
    rejects((s) => (s.blocks[1].y = 2), /blocks\[1\]: overlaps blocks\[0\]/);
    rejects((s) => (s.blocks[0].y = 0), /blocks\[0\]: overlaps trays\[0\]/);
    rejects((s) => (s.walls![0].y = 0), /trays\[0\]: overlaps walls\[0\]/);
    rejects((s) => (s.trays![0].sand[1].x = 1.5), /sand\[1\]: overlaps another sand region/);
  });
  it('rejects anything out of bounds', () => {
    rejects((s) => (s.blocks[0].w = 9), /blocks\[0\]\.w/);
    rejects((s) => (s.trays![0].sand[1].w = 3), /outside the tray/);
  });
  it('rejects bad colours, part grains and malformed input', () => {
    rejects((s) => (s.blocks[0].color = 'beige'), /unknown colour "beige"/);
    rejects((s) => (s.trays![0].sand[0].w = 1.01), /whole number of grains/);
    rejects((s) => (s.blocks = []), /at least one block/);
    for (const junk of [null, 3, [], {}, { id: 'x' }]) expect(() => parseLevel(junk)).toThrow(LevelError);
  });
});

describe('the sim source', () => {
  it('uses no clock and no unseeded randomness', () => {
    const dir = new URL('../src/sim/', import.meta.url);
    for (const file of readdirSync(dir)) {
      const source = readFileSync(new URL(file, dir), 'utf8');
      expect(source, file).not.toMatch(/Math\.random|\bDate\b|performance\.now/);
    }
  });
});
