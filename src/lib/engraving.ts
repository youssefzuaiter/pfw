/**
 * The engraved line work behind the Safe-to-Spend note: spirograph rosettes,
 * the way banknote printers build their security patterns. Pure geometry, no
 * canvas, so it can be tested without a browser.
 *
 * Each layer is a hypotrochoid: a point on a small circle (radius `r`, in
 * units of the big circle) rolling inside a big one, traced at distance
 * `d * amp` from the small circle's centre. With `r` a ratio of small whole
 * numbers the curve closes after `turns` full rotations.
 */
export type EngravingLayer = {
  /** Small-circle radius as a share of the big one. A ratio of small integers, so the curve closes. */
  r: number;
  /** How far the tracing point sits from the small circle's centre (0..1). */
  d: number;
  /** Full rotations before the curve closes. */
  turns: number;
  /** Points along the whole curve. */
  steps: number;
  /** `engrave` lines are the mint line work, `accent` ones the gold. */
  tone: "engrave" | "accent";
  alpha: number;
  lineWidth: number;
};

export const ENGRAVING_LAYERS: readonly EngravingLayer[] = [
  { r: 3 / 8, d: 0.92, turns: 3, steps: 1700, tone: "engrave", alpha: 0.2, lineWidth: 0.7 },
  { r: 5 / 16, d: 0.78, turns: 5, steps: 2500, tone: "engrave", alpha: 0.17, lineWidth: 0.7 },
  { r: 7 / 16, d: 0.64, turns: 7, steps: 3000, tone: "engrave", alpha: 0.14, lineWidth: 0.6 },
  { r: 2 / 9, d: 0.86, turns: 2, steps: 1400, tone: "accent", alpha: 0.32, lineWidth: 0.8 },
];

/**
 * The points of one rosette, up to `progress` (0..1) of the way around, in
 * units of the big circle's radius. A point reaches at most `1 - r + d * amp`
 * from the centre. `amp` (0..1) scales how far the tracing point
 * swings, which is how the engraving breathes with the data.
 */
export function rosettePoints(layer: EngravingLayer, progress: number, amp: number): [number, number][] {
  const p = Math.max(0, Math.min(1, progress));
  const n = Math.max(2, Math.floor(layer.steps * p));
  const k = (1 - layer.r) / layer.r;
  const total = layer.turns * 2 * Math.PI;
  const points: [number, number][] = [];
  for (let i = 0; i <= n; i += 1) {
    const theta = (i / layer.steps) * total;
    points.push([
      (1 - layer.r) * Math.cos(theta) + layer.d * amp * Math.cos(k * theta),
      (1 - layer.r) * Math.sin(theta) - layer.d * amp * Math.sin(k * theta),
    ]);
  }
  return points;
}

/** `#rrggbb` or `#rgb` as 0..255 channels, or null for anything else (a canvas cannot read a CSS variable, so the component reads the resolved colour and parses it here). */
export function parseHexColor(value: string): [number, number, number] | null {
  const text = value.trim();
  const long = /^#([0-9a-f]{6})$/i.exec(text);
  if (long) {
    const n = parseInt(long[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const short = /^#([0-9a-f]{3})$/i.exec(text);
  if (short) {
    const [r, g, b] = short[1].split("").map((c) => parseInt(c + c, 16));
    return [r, g, b];
  }
  return null;
}
