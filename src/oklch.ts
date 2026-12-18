/**
 * Pure OKLCH / OKLab / sRGB / WCAG 2.1 color math.
 * Zero runtime dependencies.
 *
 * References:
 * - OKLab / OKLCH: Björn Ottosson (2020), https://bottosson.github.io/posts/oklab/
 * - Relative luminance & contrast: W3C WCAG 2.1, https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio
 */

export interface OklchColor {
  /** Perceptual lightness in [0, 1] */
  l: number;
  /** Chroma >= 0 */
  c: number;
  /** Hue angle in degrees [0, 360) */
  h: number;
  /** Alpha in [0, 1] */
  alpha: number;
}

export interface OklabColor {
  l: number;
  a: number;
  b: number;
  alpha: number;
}

export interface LinearRgb {
  r: number;
  g: number;
  b: number;
  alpha: number;
}

export interface SrgbColor {
  /** Channel values in [0, 1] */
  r: number;
  g: number;
  b: number;
  alpha: number;
}

const GAMUT_EPSILON = 1e-4;

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function normalizeHue(degrees: number): number {
  const mod = degrees % 360;
  return mod < 0 ? mod + 360 : mod;
}

function parseAngleDegrees(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return 0;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/.exec(trimmed);
  if (!match) return null;
  const val = Number(match[1]);
  const unit = match[2] ?? "deg";
  if (Number.isNaN(val)) return null;
  switch (unit) {
    case "deg":
      return normalizeHue(val);
    case "rad":
      return normalizeHue((val * 180) / Math.PI);
    case "grad":
      return normalizeHue(val * 0.9);
    case "turn":
      return normalizeHue(val * 360);
    default:
      return null;
  }
}

function parseUnitNumber(raw: string, percentScale: number): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return 0;
  if (trimmed.endsWith("%")) {
    const val = Number(trimmed.slice(0, -1));
    return Number.isNaN(val) ? null : (val / 100) * percentScale;
  }
  const val = Number(trimmed);
  return Number.isNaN(val) ? null : val;
}

/**
 * Parses a CSS `oklch(...)` string into structured OKLCH channels.
 * Supports lightness in `0..1` or `0%..100%`, chroma as number or `%` (100% = 0.4),
 * hue in `deg|rad|grad|turn|none`, and optional `/ alpha`.
 */
export function parseOklch(input: string): OklchColor | null {
  const match = /^oklch\(([^)]+)\)$/i.exec(input.trim());
  if (!match) return null;

  const body = match[1].trim();
  const slashParts = body.split("/");
  if (slashParts.length > 2) return null;

  const channels = slashParts[0].trim().split(/\s+/);
  if (channels.length !== 3) return null;

  const l = parseUnitNumber(channels[0], 1);
  const c = parseUnitNumber(channels[1], 0.4);
  const h = parseAngleDegrees(channels[2]);

  if (l === null || c === null || h === null) return null;

  let alpha = 1;
  if (slashParts.length === 2) {
    const parsedAlpha = parseUnitNumber(slashParts[1], 1);
    if (parsedAlpha === null) return null;
    alpha = clamp01(parsedAlpha);
  }

  return { l, c: Math.max(0, c), h, alpha };
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearChannelToSrgb(c: number): number {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

/**
 * Parses `#rgb`, `#rgba`, `#rrggbb`, or `#rrggbbaa` hex colors into linear sRGB.
 */
export function parseHexToLinearRgb(input: string): LinearRgb | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith("#")) return null;
  const hex = trimmed.slice(1);
  if (!/^[0-9a-f]+$/i.test(hex)) return null;

  let r: number;
  let g: number;
  let b: number;
  let a = 255;

  if (hex.length === 3 || hex.length === 4) {
    r = parseInt(hex[0] + hex[0], 16);
    g = parseInt(hex[1] + hex[1], 16);
    b = parseInt(hex[2] + hex[2], 16);
    if (hex.length === 4) {
      a = parseInt(hex[3] + hex[3], 16);
    }
  } else if (hex.length === 6 || hex.length === 8) {
    r = parseInt(hex.slice(0, 2), 16);
    g = parseInt(hex.slice(2, 4), 16);
    b = parseInt(hex.slice(4, 6), 16);
    if (hex.length === 8) {
      a = parseInt(hex.slice(6, 8), 16);
    }
  } else {
    return null;
  }

  return {
    r: srgbChannelToLinear(r / 255),
    g: srgbChannelToLinear(g / 255),
    b: srgbChannelToLinear(b / 255),
    alpha: a / 255
  };
}

export function oklchToOklab(color: OklchColor): OklabColor {
  const rad = (color.h * Math.PI) / 180;
  return {
    l: color.l,
    a: color.c * Math.cos(rad),
    b: color.c * Math.sin(rad),
    alpha: color.alpha
  };
}

export function oklabToLinearRgb(lab: OklabColor): LinearRgb {
  const l_ = lab.l + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.l - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.l - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    alpha: lab.alpha
  };
}

export function linearRgbToOklab(rgb: LinearRgb): OklabColor {
  const r = clamp01(rgb.r);
  const g = clamp01(rgb.g);
  const b = clamp01(rgb.b);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
    alpha: rgb.alpha
  };
}

export function linearRgbToSrgb(rgb: LinearRgb): SrgbColor {
  return {
    r: linearChannelToSrgb(rgb.r),
    g: linearChannelToSrgb(rgb.g),
    b: linearChannelToSrgb(rgb.b),
    alpha: rgb.alpha
  };
}

export function oklchToLinearRgb(color: OklchColor): LinearRgb {
  return oklabToLinearRgb(oklchToOklab(color));
}

export function isInSrgbGamut(color: string | OklchColor | LinearRgb): boolean {
  const lin = typeof color === "string"
    ? parseColorToLinearRgb(color)
    : "h" in color
      ? oklchToLinearRgb(color)
      : color;

  if (!lin) return false;
  return (
    lin.r >= -GAMUT_EPSILON &&
    lin.r <= 1 + GAMUT_EPSILON &&
    lin.g >= -GAMUT_EPSILON &&
    lin.g <= 1 + GAMUT_EPSILON &&
    lin.b >= -GAMUT_EPSILON &&
    lin.b <= 1 + GAMUT_EPSILON
  );
}

/**
 * Parses `oklch(...)` or `#hex` CSS color strings into linear sRGB.
 */
export function parseColorToLinearRgb(input: string): LinearRgb | null {
  const trimmed = input.trim();
  if (trimmed.toLowerCase().startsWith("oklch(")) {
    const parsed = parseOklch(trimmed);
    return parsed ? oklchToLinearRgb(parsed) : null;
  }
  if (trimmed.startsWith("#")) {
    return parseHexToLinearRgb(trimmed);
  }
  return null;
}

/**
 * Parses `oklch(...)` or `#hex` into OKLab for perceptual distance checks.
 */
export function parseColorToOklab(input: string): OklabColor | null {
  const trimmed = input.trim();
  if (trimmed.toLowerCase().startsWith("oklch(")) {
    const parsed = parseOklch(trimmed);
    return parsed ? oklchToOklab(parsed) : null;
  }
  const lin = parseHexToLinearRgb(trimmed);
  return lin ? linearRgbToOklab(lin) : null;
}

/**
 * Composites a translucent foreground over an opaque background in linear sRGB.
 */
export function compositeOver(foreground: LinearRgb, background: LinearRgb): LinearRgb {
  const a = clamp01(foreground.alpha);
  if (a >= 1) {
    return {
      r: clamp01(foreground.r),
      g: clamp01(foreground.g),
      b: clamp01(foreground.b),
      alpha: 1
    };
  }
  return {
    r: clamp01(foreground.r) * a + clamp01(background.r) * (1 - a),
    g: clamp01(foreground.g) * a + clamp01(background.g) * (1 - a),
    b: clamp01(foreground.b) * a + clamp01(background.b) * (1 - a),
    alpha: 1
  };
}

/**
 * W3C WCAG 2.1 relative luminance from linear sRGB.
 */
export function relativeLuminance(rgb: LinearRgb): number {
  return 0.2126 * clamp01(rgb.r) + 0.7152 * clamp01(rgb.g) + 0.0722 * clamp01(rgb.b);
}

/**
 * Computes WCAG 2.1 contrast ratio (1..21) between a foreground and background color.
 * Translucent foregrounds are composited over the background first.
 */
export function contrastRatio(foreground: string | LinearRgb, background: string | LinearRgb): number {
  const fg = typeof foreground === "string" ? parseColorToLinearRgb(foreground) : foreground;
  const bg = typeof background === "string" ? parseColorToLinearRgb(background) : background;

  if (!fg) throw new Error(`Unsupported foreground color: ${String(foreground)}`);
  if (!bg) throw new Error(`Unsupported background color: ${String(background)}`);

  const effectiveFg = compositeOver(fg, bg);
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Euclidean perceptual distance in OKLab (Delta E_OK).
 * Typical values: 0.00 = identical, ~0.08-0.10 = reliably distinct chart series.
 */
export function deltaEOk(a: OklabColor, b: OklabColor): number {
  const dl = a.l - b.l;
  const da = a.a - b.a;
  const db = a.b - b.b;
  return Math.sqrt(dl * dl + da * da + db * db);
}
