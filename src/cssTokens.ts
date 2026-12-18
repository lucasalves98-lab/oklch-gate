/**
 * CSS custom property extractor, var() resolver, and multi-surface contrast matrix checker.
 */

import {
  contrastRatio,
  isInSrgbGamut,
  parseColorToOklab
} from "./oklch.js";

export interface CssThemeBlock {
  selector: string;
  tokens: Record<string, string>;
}

/**
 * Strips CSS block comments and extracts `--custom-property: value;` declarations
 * grouped by selector block.
 */
export function parseCssTokenBlocks(css: string): CssThemeBlock[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: CssThemeBlock[] = [];

  // Match non-nested selector { body } blocks (works inside @layer blocks too)
  const blockRegex = /([^{}@;][^{}@]*?)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(withoutComments)) !== null) {
    const selector = match[1].trim().replace(/\s+/g, " ");
    const body = match[2];
    const tokens: Record<string, string> = {};

    const declRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);?/g;
    let decl: RegExpExecArray | null;
    while ((decl = declRegex.exec(body)) !== null) {
      tokens[decl[1].trim()] = decl[2].trim();
    }

    if (Object.keys(tokens).length > 0) {
      blocks.push({ selector, tokens });
    }
  }

  return blocks;
}

/**
 * Collects merged tokens matching a selector pattern (exact string or substring/RegExp).
 * `:root` tokens are merged first as base primitives unless `includeRoot` is false.
 */
export function extractThemeTokens(
  css: string,
  selectorMatch: string | RegExp,
  includeRoot = true
): Record<string, string> {
  const blocks = parseCssTokenBlocks(css);
  const merged: Record<string, string> = {};

  if (includeRoot) {
    for (const block of blocks) {
      if (block.selector.split(",").some((s) => s.trim() === ":root")) {
        Object.assign(merged, block.tokens);
      }
    }
  }

  for (const block of blocks) {
    const matches =
      typeof selectorMatch === "string"
        ? block.selector.includes(selectorMatch)
        : selectorMatch.test(block.selector);

    if (matches) {
      Object.assign(merged, block.tokens);
    }
  }

  return resolveTokenMap(merged);
}

/**
 * Resolves `var(--token)` references within a token map with cycle protection.
 */
export function resolveTokenMap(tokens: Record<string, string>): Record<string, string> {
  const resolved: Record<string, string> = {};

  const resolveValue = (value: string, seen: Set<string>): string => {
    return value.replace(
      /var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/g,
      (_full, name: string, fallback?: string) => {
        if (seen.has(name)) {
          throw new Error(`Circular CSS custom property reference detected: ${name}`);
        }
        const target = tokens[name];
        if (target === undefined) {
          return fallback ? resolveValue(fallback.trim(), seen) : `var(${name})`;
        }
        const nextSeen = new Set(seen);
        nextSeen.add(name);
        return resolveValue(target, nextSeen);
      }
    );
  };

  for (const [key, value] of Object.entries(tokens)) {
    resolved[key] = resolveValue(value, new Set([key]));
  }

  return resolved;
}

export interface SurfaceMatrixOptions {
  /** Foreground token names to check (e.g. ['--fg-primary', '--fg-muted']) */
  foregrounds: string[];
  /** Surface background token names (e.g. ['--bg-canvas', '--bg-surface', '--bg-overlay']) */
  surfaces: string[];
  /** Minimum WCAG 2.1 contrast ratio (default: 4.5 for AA normal text) */
  minContrast?: number;
  /** Require all tested tokens to fit inside sRGB gamut (default: true) */
  requireSrgbGamut?: boolean;
  /**
   * Optional ordered hierarchy from highest to lowest emphasis (e.g. ['--fg-primary', '--fg-secondary', '--fg-muted']).
   * Checks minimum perceptual lightness separation (`minHierarchyGap`) between consecutive levels.
   */
  hierarchy?: string[];
  /** Minimum OKLab lightness difference |ΔL| between adjacent hierarchy tokens (default: 0.06) */
  minHierarchyGap?: number;
}

export interface SurfaceCellResult {
  foreground: string;
  surface: string;
  contrast: number;
  passed: boolean;
}

export interface SurfaceMatrixResult {
  passed: boolean;
  minContrastObserved: number;
  cells: SurfaceCellResult[];
  failures: string[];
}

/**
 * Evaluates every (foreground x surface) contrast cell, optional sRGB gamut,
 * and optional perceptual lightness separation across text emphasis tiers.
 */
export function checkSurfaceMatrix(
  tokens: Record<string, string>,
  options: SurfaceMatrixOptions
): SurfaceMatrixResult {
  const minContrast = options.minContrast ?? 4.5;
  const requireSrgbGamut = options.requireSrgbGamut ?? true;
  const minHierarchyGap = options.minHierarchyGap ?? 0.06;

  const cells: SurfaceCellResult[] = [];
  const failures: string[] = [];
  let minContrastObserved = Infinity;

  if (requireSrgbGamut) {
    const uniqueNames = new Set([...options.foregrounds, ...options.surfaces]);
    for (const name of uniqueNames) {
      const value = tokens[name];
      if (!value) {
        failures.push(`Missing CSS token "${name}".`);
        continue;
      }
      if (!isInSrgbGamut(value)) {
        failures.push(`Token "${name}" (${value}) is outside the sRGB gamut.`);
      }
    }
  }

  for (const fgName of options.foregrounds) {
    const fgVal = tokens[fgName];
    if (!fgVal) {
      if (!requireSrgbGamut) failures.push(`Missing foreground token "${fgName}".`);
      continue;
    }

    for (const bgName of options.surfaces) {
      const bgVal = tokens[bgName];
      if (!bgVal) {
        if (!requireSrgbGamut) failures.push(`Missing surface token "${bgName}".`);
        continue;
      }

      const ratio = contrastRatio(fgVal, bgVal);
      if (ratio < minContrastObserved) minContrastObserved = ratio;
      const passed = ratio >= minContrast;
      if (!passed) {
        failures.push(
          `Contrast ${fgName} on ${bgName} is ${ratio.toFixed(2)}:1 (min ${minContrast.toFixed(2)}:1).`
        );
      }

      cells.push({
        foreground: fgName,
        surface: bgName,
        contrast: ratio,
        passed
      });
    }
  }

  if (options.hierarchy && options.hierarchy.length > 1) {
    for (let i = 0; i < options.hierarchy.length - 1; i++) {
      const highName = options.hierarchy[i];
      const lowName = options.hierarchy[i + 1];
      const highVal = tokens[highName];
      const lowVal = tokens[lowName];
      if (!highVal || !lowVal) {
        failures.push(`Cannot verify hierarchy (${highName} -> ${lowName}): token missing.`);
        continue;
      }
      const highLab = parseColorToOklab(highVal);
      const lowLab = parseColorToOklab(lowVal);
      if (!highLab || !lowLab) {
        failures.push(`Cannot parse hierarchy tokens (${highName}, ${lowName}).`);
        continue;
      }
      const gap = Math.abs(highLab.l - lowLab.l);
      if (gap < minHierarchyGap) {
        failures.push(
          `Hierarchy gap |ΔL| between ${highName} (${highLab.l.toFixed(3)}) and ${lowName} (${lowLab.l.toFixed(3)}) is ${gap.toFixed(3)} < ${minHierarchyGap.toFixed(3)}.`
        );
      }
    }
  }

  return {
    passed: failures.length === 0,
    minContrastObserved: minContrastObserved === Infinity ? 0 : minContrastObserved,
    cells,
    failures
  };
}
