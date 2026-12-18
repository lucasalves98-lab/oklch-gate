# Changelog

All notable changes to `oklch-gate` will be documented in this file.

## [0.1.0] - 2026-12-18

### Added
- Zero-dependency OKLCH / OKLab / Linear sRGB / WCAG 2.1 contrast and sRGB gamut engine (`src/oklch.ts`).
- Color Vision Deficiency (protanopia, deuteranopia, tritanopia) palette auditor using Viénot et al. (1999) linear-sRGB simulation matrices (`src/cvd.ts`).
- Multi-surface CSS token extractor with `var()` chain resolution, cycle detection, and text hierarchy separation checks (`src/cssTokens.ts`).
- Custom Vitest/Jest matchers: `toMeetContrastOnSurfaces`, `toBeCvdSafePalette`, `toBeInSrgbGamut` (`oklch-gate/vitest`).
- Optional Playwright probes for top-level portals, LIFO nested Escape stacks, and controlled `aria-sort` headers (`oklch-gate/playwright`).
- Executable CLI (`oklch-gate check <tokens.css> --config <config.json> [--json]`).
