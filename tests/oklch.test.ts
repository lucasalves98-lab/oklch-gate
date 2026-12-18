import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  isInSrgbGamut,
  parseOklch
} from "../src/oklch.js";

describe("OKLCH parser & WCAG 2.1 contrast math", () => {
  it("parses standard oklch() syntax with percentages, angles, and alpha", () => {
    const a = parseOklch("oklch(0.65 0.12 240)");
    expect(a).toEqual({ l: 0.65, c: 0.12, h: 240, alpha: 1 });

    const b = parseOklch("oklch(50% 0.1 0.5turn / 50%)");
    expect(b?.l).toBeCloseTo(0.5, 6);
    expect(b?.h).toBeCloseTo(180, 6);
    expect(b?.alpha).toBeCloseTo(0.5, 6);

    expect(parseOklch("rgb(0, 0, 0)")).toBeNull();
  });

  it("computes exact 21:1 contrast between pure white and pure black", () => {
    expect(contrastRatio("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 3);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 3);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("composites translucent foreground colors over their background before scoring contrast", () => {
    const opaque = contrastRatio("oklch(0 0 0 / 1)", "oklch(1 0 0)");
    const half = contrastRatio("oklch(0 0 0 / 0.5)", "oklch(1 0 0)");
    expect(opaque).toBeCloseTo(21, 2);
    expect(half).toBeLessThan(opaque);
    expect(half).toBeGreaterThan(1.5);
  });

  it("detects out-of-gamut sRGB OKLCH values", () => {
    expect(isInSrgbGamut("oklch(0.52 0.012 245)")).toBe(true);
    expect(isInSrgbGamut("oklch(0.75 0.35 145)")).toBe(false);
  });
});
