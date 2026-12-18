# oklch-gate

[![CI](https://github.com/lucasalves98-lab/oklch-gate/actions/workflows/ci.yml/badge.svg)](https://github.com/lucasalves98-lab/oklch-gate/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/oklch-gate.svg)](https://www.npmjs.com/package/oklch-gate)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Zero-dependency CI quality gates for OKLCH multi-surface contrast (WCAG 2.1), colorblind-safe (CVD) data-viz palettes, and dense-UI portal accessibility.**

Most frontend contrast checkers test a single foreground color against a single background. In real operational web apps (ERPs, consoles, analytics dashboards), dark mode has **4 to 5 stacked elevation planes** (`canvas`, `subtle`, `surface`, `elevated`, `overlay`) where muted metadata text silently drops below WCAG AA (`4.5:1`) inside modals or table headers, and chart palettes look distinct in normal vision while collapsing under deuteranopia or tritanopia.

`oklch-gate` turns those design-system invariants into fast, deterministic **CLI gates, Vitest matchers, and Playwright probes**.

---

## Features

- **Multi-Surface Contrast Matrix:** Parses CSS custom properties (with `var()` chain resolution) and verifies every `(foreground x surface)` pair against WCAG 2.1 contrast and sRGB gamut boundaries.
- **Perceptual Hierarchy Guard:** Ensures fixing dark-mode muted contrast does not silently collapse the lightness gap (`|ΔL|`) between `primary`, `secondary`, and `muted` text tiers.
- **CVD-Safe Palette Auditing:** Simulates **protanopia**, **deuteranopia**, and **tritanopia** (Viénot et al., 1999) in linear sRGB and enforces minimum pairwise OKLab perceptual separation (`ΔE_OK`) plus `>= 3:1` non-text contrast against the chart surface.
- **Vitest / Jest Matchers (`oklch-gate/vitest`):** Drop-in assertions for design-system test suites.
- **Playwright Dense-UI Probes (`oklch-gate/playwright`):** Verifies floating layers render in `document.body` portals (outside clipped/sticky ancestors), nested overlays follow LIFO `Escape` dismissal, and sortable headers update `aria-sort`.
- **Zero runtime dependencies:** Pure TypeScript math; runs in milliseconds in CI.

---

## Quickstart

```bash
npm install -D oklch-gate
```

### 1. Run the CLI in CI

```bash
npx oklch-gate check examples/dense-app-tokens.css --config examples/oklch-gate.config.json
```

```text
oklch-gate audit report
------------------------------------------------------------
[PASS] Light Theme — min contrast: 4.8:1 | worst CVD dE_OK: 0.0968
[PASS] Dark Theme — min contrast: 4.77:1 | worst CVD dE_OK: 0.0895
```

Pass `--json` for machine-readable output in CI pipelines. Exits with code `1` on any failure.

---

### 2. Use as Vitest Matchers

```ts
import { expect, test } from "vitest";
import { oklchGateMatchers } from "oklch-gate/vitest";

expect.extend(oklchGateMatchers);

test("dark-mode muted text passes WCAG AA on every elevation plane", () => {
  expect("oklch(0.675 0.010 250)").toMeetContrastOnSurfaces({
    surfaces: {
      canvas: "oklch(0.175 0.012 250)",
      surface: "oklch(0.228 0.014 250)",
      overlay: "oklch(0.292 0.016 250)"
    },
    minContrast: 4.5
  });
});

test("chart palette stays distinguishable across protanopia, deuteranopia & tritanopia", () => {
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
```

---

### 3. Use Programmatic API

```ts
import { readFileSync } from "node:fs";
import { checkSurfaceMatrix, extractThemeTokens, auditCvdPalette } from "oklch-gate";

const css = readFileSync("tokens.css", "utf8");
const dark = extractThemeTokens(css, '[data-theme="dark"]');

const matrix = checkSurfaceMatrix(dark, {
  surfaces: ["--bg-canvas", "--bg-surface", "--bg-overlay"],
  foregrounds: ["--fg-primary", "--fg-secondary", "--fg-muted"],
  hierarchy: ["--fg-primary", "--fg-secondary", "--fg-muted"],
  minContrast: 4.5,
  minHierarchyGap: 0.08
});

if (!matrix.passed) {
  throw new Error(matrix.failures.join("\n"));
}
```

---

### 4. Playwright Dense-UI Probes

```ts
import { test } from "@playwright/test";
import {
  assertRenderedInBodyPortal,
  assertNestedEscapeStack,
  assertControlledAriaSort
} from "oklch-gate/playwright";

test("nested modal inside drawer escapes overflow clipping and respects LIFO Escape", async ({ page }) => {
  const drawer = page.getByRole("dialog", { name: "Details Drawer" });
  const modal = page.getByRole("dialog", { name: "Confirm Action" });

  await assertRenderedInBodyPortal(modal);
  await assertNestedEscapeStack(page, drawer, modal);
});

test("sortable table header exposes controlled aria-sort", async ({ page }) => {
  const amountHeader = page.getByRole("columnheader", { name: "Amount" });
  await assertControlledAriaSort(amountHeader, ["ascending", "descending"]);
});
```

---

## Scientific References

- **OKLab & OKLCH conversions:** Björn Ottosson (2020), *A perceptual color space for image processing*.
- **Relative luminance & contrast ratio:** W3C WCAG 2.1 specification.
- **Dichromacy simulation matrices:** Viénot, Brettel & Mollon (1999), *Digital video colourmaps for checking the legibility of displays by dichromats*, Color Research & Application.

## License

[MIT](LICENSE) © 2026 Lucas Alves
