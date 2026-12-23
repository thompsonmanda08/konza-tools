import type { Shape } from '@/lib/pdf-marks';

/** Points of one line, each with x and y. */
export type Stroke = [number, number][];

/** The outline of each line as an SVG path, thick and thin as from a pen. */
export async function outline(strokes: Stroke[]): Promise<Stroke[]> {
  const { getStroke } = await import('perfect-freehand');

  return strokes.map((stroke) => getStroke(stroke, { size: 4 }) as Stroke);
}

const round = (value: number) => Math.round(value * 100) / 100;

export const toPath = (outlines: Stroke[], left = 0, top = 0) =>
  outlines
    .filter((points) => points.length > 0)
    .map(
      (points) =>
        `M${points.map(([x, y]) => `${round(x - left)} ${round(y - top)}`).join('L')}Z`,
    )
    .join('');

/** A line that goes somewhere, and not only a tap. */
export const hasLine = (strokes: Stroke[]) =>
  strokes.some((stroke) =>
    stroke.some(([x, y]) => Math.hypot(x - stroke[0][0], y - stroke[0][1]) > 5),
  );

/** The drawing without its empty edges, or null when nothing was drawn. */
export async function toShape(strokes: Stroke[]): Promise<Shape | null> {
  if (!hasLine(strokes)) return null;

  const outlines = await outline(strokes);
  const points = outlines.flat();
  // Not Math.min(...points): a long signature has too many
  const [left, top, right, bottom] = points.reduce(
    ([l, t, r, b], [x, y]) => [
      Math.min(l, x),
      Math.min(t, y),
      Math.max(r, x),
      Math.max(b, y),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );

  return {
    path: toPath(outlines, left, top),
    width: round(right - left),
    height: round(bottom - top),
  };
}
