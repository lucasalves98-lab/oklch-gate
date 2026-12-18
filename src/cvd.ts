/**
 * Color Vision Deficiency (CVD) simulation and data-visualization palette auditor.
 *
 * Uses linear-sRGB simulation matrices from:
 * Viénot, Brettel & Mollon (1999), "Digital video colourmaps for checking the
 * legibility of displays by dichromats", Color Research & Application 24(4): 243-252.
 */

import {
  clamp01,
  contrastRatio,
  deltaEOk,
  isInSrgbGamut,
  linearRgbToOklab,
  parseColorToLinearRgb,
  type LinearRgb
} from "./oklch.js";

export type CvdType = "protanopia" | "deuteranopia" | "tritanopia";
export type VisionMode = "normal" | CvdType;

const CVD_MATRICES: Record<CvdType, readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998]
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881]
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039]
  ]
};

export function simulateCvd(rgb: LinearRgb, type: CvdType): LinearRgb {
  const r = clamp01(rgb.r);
  const g = clamp01(rgb.g);
  const b = clamp01(rgb.b);
  const m = CVD_MATRICES[type];

  return {
    r: clamp01(m[0][0] * r + m[0][1] * g + m[0][2] * b),
    g: clamp01(m[1][0] * r + m[1][1] * g + m[1][2] * b),
    b: clamp01(m[2][0] * r + m[2][1] * g + m[2][2] * b),
    alpha: rgb.alpha
  };
}

export interface PaletteAuditOptions {
  /** Minimum OKLab Delta E between any two series under normal vision (default: 0.12) */
  minNormalDelta?: number;
  /** Minimum OKLab Delta E between any two series under any dichromacy (default: 0.08) */
  minCvdDelta?: number;
  /** Optional surface background to verify WCAG non-text contrast (default: 3.0) */
  surface?: string;
  /** Minimum WCAG contrast against `surface` when provided (default: 3.0) */
  minSurfaceContrast?: number;
  /** Require every series color to fit within the sRGB gamut (default: true) */
  requireSrgbGamut?: boolean;
}

export interface PalettePairResult {
  mode: VisionMode;
  a: string;
  b: string;
  deltaE: number;
  passed: boolean;
}

export interface PaletteSurfaceCheck {
  name: string;
  color: string;
  contrast: number;
  inGamut: boolean;
  passed: boolean;
}

export interface PaletteAuditResult {
  passed: boolean;
  worstByMode: Record<VisionMode, PalettePairResult | null>;
  failures: string[];
  surfaceChecks: PaletteSurfaceCheck[];
}

const VISION_MODES: readonly VisionMode[] = [
  "normal",
  "protanopia",
  "deuteranopia",
  "tritanopia"
];

/**
 * Audits a named palette (e.g., chart series) for:
 * 1. sRGB gamut safety
 * 2. Optional WCAG >= 3:1 non-text contrast against a chart surface
 * 3. Pairwise perceptual separation across normal vision + protanopia/deuteranopia/tritanopia
 */
export function auditCvdPalette(
  palette: Record<string, string>,
  options: PaletteAuditOptions = {}
): PaletteAuditResult {
  const minNormalDelta = options.minNormalDelta ?? 0.12;
  const minCvdDelta = options.minCvdDelta ?? 0.08;
  const minSurfaceContrast = options.minSurfaceContrast ?? 3.0;
  const requireSrgbGamut = options.requireSrgbGamut ?? true;

  const entries = Object.entries(palette);
  const parsed: Array<{ name: string; raw: string; rgb: LinearRgb; inGamut: boolean }> = [];
  const failures: string[] = [];

  for (const [name, raw] of entries) {
    const rgb = parseColorToLinearRgb(raw);
    if (!rgb) {
      failures.push(`Series "${name}" has unsupported color value "${raw}".`);
      continue;
    }
    const gamutOk = isInSrgbGamut(rgb);
    if (requireSrgbGamut && !gamutOk) {
      failures.push(`Series "${name}" (${raw}) falls outside the sRGB gamut.`);
    }
    parsed.push({ name, raw, rgb, inGamut: gamutOk });
  }

  const surfaceChecks: PaletteSurfaceCheck[] = [];
  if (options.surface) {
    const surfaceRgb = parseColorToLinearRgb(options.surface);
    if (!surfaceRgb) {
      failures.push(`Unsupported surface color "${options.surface}".`);
    } else {
      for (const item of parsed) {
        const cr = contrastRatio(item.rgb, surfaceRgb);
        const passed = cr >= minSurfaceContrast && (!requireSrgbGamut || item.inGamut);
        if (cr < minSurfaceContrast) {
          failures.push(
            `Series "${item.name}" contrast vs surface is ${cr.toFixed(2)}:1 (min ${minSurfaceContrast.toFixed(1)}:1).`
          );
        }
        surfaceChecks.push({
          name: item.name,
          color: item.raw,
          contrast: cr,
          inGamut: item.inGamut,
          passed
        });
      }
    }
  }

  const worstByMode: Record<VisionMode, PalettePairResult | null> = {
    normal: null,
    protanopia: null,
    deuteranopia: null,
    tritanopia: null
  };

  for (const mode of VISION_MODES) {
    const threshold = mode === "normal" ? minNormalDelta : minCvdDelta;
    let worst: PalettePairResult | null = null;

    for (let i = 0; i < parsed.length; i++) {
      for (let j = i + 1; j < parsed.length; j++) {
        const itemA = parsed[i];
        const itemB = parsed[j];
        const rgbA = mode === "normal" ? itemA.rgb : simulateCvd(itemA.rgb, mode);
        const rgbB = mode === "normal" ? itemB.rgb : simulateCvd(itemB.rgb, mode);
        const deltaE = deltaEOk(linearRgbToOklab(rgbA), linearRgbToOklab(rgbB));
        const passed = deltaE >= threshold;

        if (!passed) {
          failures.push(
            `[${mode}] Pair (${itemA.name}, ${itemB.name}) deltaE_OK=${deltaE.toFixed(4)} < ${threshold.toFixed(4)}.`
          );
        }

        if (!worst || deltaE < worst.deltaE) {
          worst = { mode, a: itemA.name, b: itemB.name, deltaE, passed };
        }
      }
    }

    worstByMode[mode] = worst;
  }

  return {
    passed: failures.length === 0,
    worstByMode,
    failures,
    surfaceChecks
  };
}
