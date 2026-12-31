/** A boxy little three-door, drawn in a 100 x 50 space standing on y = 50. */
export function drawHatchback(g: CanvasRenderingContext2D): void {
  const shape = (color: string, points: readonly (readonly [number, number])[]) => {
    g.fillStyle = color;
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.closePath();
    g.fill();
  };
  // Body: upright tail on the left, short sloping bonnet on the right.
  shape('#e0a52e', [[5, 24], [10, 8], [15, 5], [57, 5], [72, 22], [93, 26], [97, 31], [97, 43], [4, 43]]);
  shape('#b67d1c', [[4, 36], [97, 36], [97, 43], [4, 43]]);
  shape('#f6e7c1', [[4, 31], [97, 31], [97, 34], [4, 34]]);
  shape('#33405c', [[13, 22], [16, 10], [34, 10], [34, 22]]);
  shape('#33405c', [[38, 22], [38, 10], [55, 10], [66, 22]]);
  shape('#5b6d92', [[41, 22], [47, 10], [51, 10], [45, 22]]);
  shape('#f7f3da', [[90, 27], [96, 30], [96, 34], [90, 34]]);
  shape('#cf4b3f', [[4, 25], [8, 25], [8, 31], [4, 31]]);
  shape('#4a4f63', [[1, 38], [14, 38], [14, 43], [1, 43]]);
  shape('#4a4f63', [[88, 38], [99, 38], [99, 43], [88, 43]]);
  g.fillStyle = '#8a5c10';
  g.fillRect(37, 24, 1, 14);
  g.fillRect(60, 25, 5, 1.6);
  for (const x of [23, 77]) {
    for (const [r, color] of [[10, '#1a1e2c'], [5.5, '#aeb6c9'], [2, '#4a4f63']] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, 40, r, 0, Math.PI * 2);
      g.fill();
    }
  }
}
