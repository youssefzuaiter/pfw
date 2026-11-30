import { describe, expect, it } from "vitest";
import { ENGRAVING_LAYERS, parseHexColor, rosettePoints } from "./engraving";

describe("rosettePoints", () => {
  it("closes: a full curve ends where it began", () => {
    for (const layer of ENGRAVING_LAYERS) {
      const pts = rosettePoints(layer, 1, 1);
      const [x0, y0] = pts[0];
      const [x1, y1] = pts[pts.length - 1];
      expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1e-9);
    }
  });

  it("draws only part of the curve for a smaller progress", () => {
    const layer = ENGRAVING_LAYERS[0];
    expect(rosettePoints(layer, 0.5, 1).length).toBeLessThan(rosettePoints(layer, 1, 1).length);
    expect(rosettePoints(layer, 0, 1).length).toBeGreaterThanOrEqual(3);
  });

  it("never reaches farther than the big circle's radius plus the tracing swing", () => {
    for (const layer of ENGRAVING_LAYERS) {
      const bound = 1 - layer.r + layer.d;
      for (const [x, y] of rosettePoints(layer, 1, 1)) expect(Math.hypot(x, y)).toBeLessThanOrEqual(bound + 1e-9);
    }
  });

  it("swings less when amp is lower", () => {
    const layer = ENGRAVING_LAYERS[1];
    const reach = (amp: number) => Math.max(...rosettePoints(layer, 1, amp).map(([x, y]) => Math.hypot(x, y)));
    expect(reach(0.3)).toBeLessThan(reach(1));
  });

  it("clamps a progress outside 0..1", () => {
    const layer = ENGRAVING_LAYERS[2];
    expect(rosettePoints(layer, 7, 1).length).toBe(rosettePoints(layer, 1, 1).length);
    expect(rosettePoints(layer, -3, 1).length).toBe(rosettePoints(layer, 0, 1).length);
  });
});

describe("parseHexColor", () => {
  it("reads long and short hex", () => {
    expect(parseHexColor("#a9d1b4")).toEqual([169, 209, 180]);
    expect(parseHexColor(" #FFF ")).toEqual([255, 255, 255]);
  });
  it("returns null for anything else", () => {
    expect(parseHexColor("rgb(1,2,3)")).toBeNull();
    expect(parseHexColor("")).toBeNull();
    expect(parseHexColor("#12")).toBeNull();
  });
});
