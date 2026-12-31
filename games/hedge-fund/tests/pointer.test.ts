import { expect, it } from 'vitest';
import { trackDrag } from '../src/input/pointer';

function rig() {
  const el = Object.assign(new EventTarget(), { setPointerCapture() {} });
  const seen: number[] = [];
  trackDrag(el as unknown as HTMLElement, (x) => seen.push(x));
  const send = (type: string, pointerId: number, clientX: number) =>
    el.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, button: 0 }));
  return { seen, send };
}

it('follows a drag and stops at release', () => {
  const { seen, send } = rig();
  send('pointermove', 1, 5);
  send('pointerdown', 1, 10);
  send('pointermove', 1, 20);
  send('pointerup', 1, 20);
  send('pointermove', 1, 30);
  expect(seen).toEqual([10, 20]);
});

it('still responds to a new finger when the last release was never delivered', () => {
  const { seen, send } = rig();
  send('pointerdown', 1, 10);
  send('pointerdown', 2, 50);
  send('pointermove', 2, 60);
  expect(seen).toEqual([10, 50, 60]);
});
