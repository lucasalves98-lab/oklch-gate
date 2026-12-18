/**
 * Framework-agnostic custom matchers for Vitest / Jest.
 * Register with `expect.extend(oklchGateMatchers)`.
 */

import { auditCvdPalette, type PaletteAuditOptions } from "./cvd.js";
import { contrastRatio, isInSrgbGamut } from "./oklch.js";

export interface MatcherResult {
  pass: boolean;
  message: () => string;
}

export interface SurfaceContrastExpectation {
  surfaces: Record<string, string>;
  minContrast?: number;
}

export const oklchGateMatchers = {
  /**
   * Asserts that a color meets WCAG contrast ratio on every provided surface.
   */
  toMeetContrastOnSurfaces(
    received: string,
    options: SurfaceContrastExpectation
  ): MatcherResult {
    const minContrast = options.minContrast ?? 4.5;
    const failures: string[] = [];

    for (const [name, surfaceColor] of Object.entries(options.surfaces)) {
      const ratio = contrastRatio(received, surfaceColor);
      if (ratio < minContrast) {
        failures.push(`${name}: ${ratio.toFixed(2)}:1 < ${minContrast.toFixed(2)}:1`);
      }
    }

    const pass = failures.length === 0;
    return {
      pass,
      message: () =>
        pass
          ? `Expected "${received}" not to meet ${minContrast}:1 contrast on all surfaces.`
          : `Color "${received}" failed WCAG contrast (${minContrast}:1) on:\n  - ${failures.join("\n  - ")}`
    };
  },

  /**
   * Asserts that a named palette passes CVD perceptual separation across
   * normal vision, protanopia, deuteranopia, and tritanopia.
   */
  toBeCvdSafePalette(
    received: Record<string, string>,
    options: PaletteAuditOptions = {}
  ): MatcherResult {
    const result = auditCvdPalette(received, options);
    return {
      pass: result.passed,
      message: () =>
        result.passed
          ? "Expected palette not to pass CVD safety checks."
          : `Palette failed CVD audit:\n  - ${result.failures.join("\n  - ")}`
    };
  },

  /**
   * Asserts that a CSS color string falls cleanly inside the sRGB gamut.
   */
  toBeInSrgbGamut(received: string): MatcherResult {
    const pass = isInSrgbGamut(received);
    return {
      pass,
      message: () =>
        pass
          ? `Expected "${received}" to be outside the sRGB gamut.`
          : `Expected "${received}" to fit within the sRGB gamut.`
    };
  }
};
