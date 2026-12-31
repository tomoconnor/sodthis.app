import { afterEach, expect, it, vi } from 'vitest';
import { MAX_VOICES, Sound } from '../src/audio/sound';

afterEach(() => vi.unstubAllGlobals());

/** Just enough WebAudio to count what is playing. */
function fakeAudio() {
  const playing: { loop?: boolean; end: () => void }[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ gain: param(), frequency: param(), connect: (to: unknown) => to });
  const source = () => {
    let ended = () => {};
    const s = {
      ...node(),
      loop: false,
      stop() {},
      end: () => ended(),
      addEventListener: (_: string, f: () => void) => void (ended = f),
      start: () => void (s.loop || playing.push(s)),
    };
    return s;
  };
  const made = { count: 0 };
  class AudioContext {
    state = 'running';
    sampleRate = 10;
    currentTime = 0;
    destination = {};
    constructor() {
      made.count++;
    }
    createDynamicsCompressor = node;
    createGain = node;
    createBiquadFilter = node;
    createBufferSource = source;
    createOscillator = source;
    createBuffer = () => ({ getChannelData: () => new Float32Array(10) });
  }
  const window = new EventTarget();
  vi.stubGlobal('AudioContext', AudioContext);
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', new EventTarget());
  return { playing, made, touch: () => window.dispatchEvent(new Event('pointerup')) };
}

it('makes no sound before the first touch, then caps how many play at once', () => {
  const { playing, made, touch } = fakeAudio();
  const sound = new Sound(false);
  sound.smash();
  expect(made.count).toBe(0);
  touch();
  touch();
  expect(made.count).toBe(1);
  for (let i = 0; i < 30; i++) sound.smash();
  expect(playing).toHaveLength(MAX_VOICES);
  playing[0].end();
  sound.smash();
  expect(playing).toHaveLength(MAX_VOICES + 1);
});

it('plays nothing while muted', () => {
  const { playing, touch } = fakeAudio();
  const sound = new Sound(true);
  touch();
  sound.boom();
  expect(playing).toHaveLength(0);
  sound.muted = false;
  sound.boom();
  expect(playing).toHaveLength(2);
});
