import { describe, expect, it } from "vitest";
import { oklchGateMatchers } from "../src/vitest.js";

expect.extend(oklchGateMatchers as Parameters<typeof expect.extend>[0]);

declare module "vitest" {
  interface Assertion<T = any> {
    toMeetContrastOnSurfaces(options: {
      surfaces: Record<string, string>;
      minContrast?: number;
    }): T;
    toBeCvdSafePalette(options?: {
      minNormalDelta?: number;
      minCvdDelta?: number;
      surface?: string;
      minSurfaceContrast?: number;
    }): T;
    toBeInSrgbGamut(): T;
  }
}

describe("Vitest custom matchers", () => {
  it("validates contrast on multiple surfaces", () => {
    expect("oklch(0.675 0.010 250)").toMeetContrastOnSurfaces({
      surfaces: {
        canvas: "oklch(0.175 0.012 250)",
        overlay: "oklch(0.292 0.016 250)"
      },
      minContrast: 4.5
    });
  });

  it("validates sRGB gamut and CVD-safe palettes", () => {
    expect("oklch(0.515 0.012 245)").toBeInSrgbGamut();
    expect({
      cobalt: "oklch(0.660 0.145 260)",
      gold: "oklch(0.830 0.125 82)",
      teal: "oklch(0.760 0.110 168)",
      plum: "oklch(0.600 0.160 345)"
    }).toBeCvdSafePalette({
      surface: "oklch(0.228 0.014 250)",
      minCvdDelta: 0.08
    });
  });
});
