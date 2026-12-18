import { describe, expect, it } from "vitest";
import { auditCvdPalette } from "../src/cvd.js";

describe("CVD palette auditor", () => {
  it("passes a calibrated 4-series palette across all three dichromacy modes", () => {
    const result = auditCvdPalette(
      {
        s1: "oklch(0.480 0.165 262)",
        s2: "oklch(0.630 0.125 72)",
        s3: "oklch(0.580 0.100 172)",
        s4: "oklch(0.440 0.165 345)"
      },
      {
        surface: "oklch(1 0 0)",
        minNormalDelta: 0.12,
        minCvdDelta: 0.08,
        minSurfaceContrast: 3.0
      }
    );

    expect(result.passed).toBe(true);
    expect(result.failures).toEqual([]);
    expect(result.worstByMode.protanopia?.deltaE).toBeGreaterThan(0.085);
    expect(result.worstByMode.deuteranopia?.deltaE).toBeGreaterThan(0.085);
    expect(result.worstByMode.tritanopia?.deltaE).toBeGreaterThan(0.085);
  });

  it("catches classic red/green collapse under deuteranopia", () => {
    const result = auditCvdPalette(
      {
        red: "oklch(0.58 0.16 28)",
        green: "oklch(0.58 0.13 142)"
      },
      { minCvdDelta: 0.08 }
    );

    expect(result.passed).toBe(false);
    expect(result.worstByMode.normal?.deltaE).toBeGreaterThan(0.2);
    expect(result.worstByMode.deuteranopia?.deltaE).toBeLessThan(0.03);
    expect(result.failures.some((f) => f.includes("[deuteranopia]"))).toBe(true);
  });

  it("flags low non-text contrast against the chart surface", () => {
    const result = auditCvdPalette(
      {
        pale: "oklch(0.88 0.05 240)",
        bold: "oklch(0.45 0.15 260)"
      },
      { surface: "oklch(1 0 0)", minSurfaceContrast: 3.0 }
    );

    expect(result.passed).toBe(false);
    expect(result.failures.some((f) => f.includes("pale"))).toBe(true);
  });
});
