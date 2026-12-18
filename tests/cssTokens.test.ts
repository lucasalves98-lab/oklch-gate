import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkSurfaceMatrix,
  extractThemeTokens,
  resolveTokenMap
} from "../src/cssTokens.js";

describe("CSS token extraction & multi-surface contrast matrix", () => {
  it("resolves nested var() chains and catches circular references", () => {
    const resolved = resolveTokenMap({
      "--p-ink": "oklch(0.2 0.01 250)",
      "--fg-base": "var(--p-ink)",
      "--fg-text": "var(--fg-base)"
    });
    expect(resolved["--fg-text"]).toBe("oklch(0.2 0.01 250)");

    expect(() =>
      resolveTokenMap({
        "--a": "var(--b)",
        "--b": "var(--a)"
      })
    ).toThrow(/Circular/);
  });

  it("validates the bundled dense-app example across all 5 surfaces in light and dark modes", () => {
    const css = readFileSync(resolve("examples/dense-app-tokens.css"), "utf8");
    const surfaces = ["--bg-canvas", "--bg-subtle", "--bg-surface", "--bg-elevated", "--bg-overlay"];
    const foregrounds = ["--fg-primary", "--fg-secondary", "--fg-muted", "--fg-link"];
    const hierarchy = ["--fg-primary", "--fg-secondary", "--fg-muted"];

    for (const selector of ['[data-theme="light"]', '[data-theme="dark"]']) {
      const tokens = extractThemeTokens(css, selector);
      const result = checkSurfaceMatrix(tokens, {
        surfaces,
        foregrounds,
        hierarchy,
        minContrast: 4.5,
        minHierarchyGap: 0.08
      });

      expect(result.passed).toBe(true);
      expect(result.cells).toHaveLength(20);
      expect(result.minContrastObserved).toBeGreaterThanOrEqual(4.7);
    }
  });

  it("catches muted dark-mode text failing contrast on elevated overlay planes", () => {
    const tokens = {
      "--bg-canvas": "oklch(0.18 0.01 250)",
      "--bg-overlay": "oklch(0.29 0.01 250)",
      "--fg-muted": "oklch(0.58 0.01 250)"
    };

    const result = checkSurfaceMatrix(tokens, {
      surfaces: ["--bg-canvas", "--bg-overlay"],
      foregrounds: ["--fg-muted"],
      minContrast: 4.5
    });

    expect(result.passed).toBe(false);
    expect(result.failures.some((f) => f.includes("--bg-overlay"))).toBe(true);
  });

  it("catches collapsed perceptual hierarchy between secondary and muted text", () => {
    const tokens = {
      "--bg-surface": "oklch(0.22 0.01 250)",
      "--fg-primary": "oklch(0.93 0.005 250)",
      "--fg-secondary": "oklch(0.70 0.01 250)",
      "--fg-muted": "oklch(0.67 0.01 250)"
    };

    const result = checkSurfaceMatrix(tokens, {
      surfaces: ["--bg-surface"],
      foregrounds: ["--fg-primary", "--fg-secondary", "--fg-muted"],
      hierarchy: ["--fg-primary", "--fg-secondary", "--fg-muted"],
      minHierarchyGap: 0.06
    });

    expect(result.passed).toBe(false);
    expect(result.failures.some((f) => f.includes("Hierarchy gap"))).toBe(true);
  });
});
