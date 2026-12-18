#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { auditCvdPalette } from "./cvd.js";
import { checkSurfaceMatrix, extractThemeTokens } from "./cssTokens.js";

interface ThemeGateConfig {
  name: string;
  selector: string;
  surfaces: string[];
  foregrounds: string[];
  minContrast?: number;
  hierarchy?: string[];
  minHierarchyGap?: number;
  requireSrgbGamut?: boolean;
  dataViz?: {
    surface: string;
    series: string[];
    minNormalDelta?: number;
    minCvdDelta?: number;
    minSurfaceContrast?: number;
  };
}

interface GateConfigFile {
  themes: ThemeGateConfig[];
}

function printHelp(): void {
  console.log(`oklch-gate — CI quality gates for OKLCH multi-surface contrast & CVD palettes

Usage:
  oklch-gate check <tokens.css> --config <oklch-gate.config.json> [--json]
  oklch-gate --help

Options:
  --config <path>   Path to JSON configuration describing themes, surfaces, foregrounds, and dataViz palettes
  --json            Output machine-readable JSON report
  -h, --help        Show this help message
`);
}

function run(): number {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    printHelp();
    return 0;
  }

  const command = args[0];
  if (command !== "check") {
    console.error(`Unknown command "${command}". Run "oklch-gate --help" for usage.`);
    return 1;
  }

  const cssArg = args[1];
  if (!cssArg || cssArg.startsWith("-")) {
    console.error("Missing CSS tokens file path. Example: oklch-gate check tokens.css --config gate.json");
    return 1;
  }

  const configIndex = args.indexOf("--config");
  if (configIndex === -1 || !args[configIndex + 1]) {
    console.error("Missing required --config <file.json> option.");
    return 1;
  }

  const jsonOutput = args.includes("--json");
  const cssContent = readFileSync(resolve(cssArg), "utf8");
  const config = JSON.parse(readFileSync(resolve(args[configIndex + 1]), "utf8")) as GateConfigFile;

  const summary: Array<{
    theme: string;
    passed: boolean;
    minContrast: number;
    worstCvdDelta: number | null;
    failures: string[];
  }> = [];

  let allPassed = true;

  for (const theme of config.themes) {
    const tokens = extractThemeTokens(cssContent, theme.selector);
    const matrix = checkSurfaceMatrix(tokens, {
      surfaces: theme.surfaces,
      foregrounds: theme.foregrounds,
      minContrast: theme.minContrast ?? 4.5,
      hierarchy: theme.hierarchy,
      minHierarchyGap: theme.minHierarchyGap ?? 0.06,
      requireSrgbGamut: theme.requireSrgbGamut ?? true
    });

    const themeFailures = [...matrix.failures];
    let worstCvdDelta: number | null = null;

    if (theme.dataViz) {
      const palette: Record<string, string> = {};
      for (const tokenName of theme.dataViz.series) {
        const val = tokens[tokenName];
        if (!val) {
          themeFailures.push(`Missing dataViz token "${tokenName}".`);
        } else {
          palette[tokenName] = val;
        }
      }
      const surfaceVal = tokens[theme.dataViz.surface];
      if (!surfaceVal) {
        themeFailures.push(`Missing dataViz surface token "${theme.dataViz.surface}".`);
      } else {
        const cvd = auditCvdPalette(palette, {
          surface: surfaceVal,
          minNormalDelta: theme.dataViz.minNormalDelta ?? 0.12,
          minCvdDelta: theme.dataViz.minCvdDelta ?? 0.08,
          minSurfaceContrast: theme.dataViz.minSurfaceContrast ?? 3.0,
          requireSrgbGamut: theme.requireSrgbGamut ?? true
        });
        themeFailures.push(...cvd.failures);
        const cvdDeltas = (["protanopia", "deuteranopia", "tritanopia"] as const)
          .map((m) => cvd.worstByMode[m]?.deltaE)
          .filter((v): v is number => typeof v === "number");
        worstCvdDelta = cvdDeltas.length > 0 ? Math.min(...cvdDeltas) : null;
      }
    }

    const passed = themeFailures.length === 0;
    if (!passed) allPassed = false;

    summary.push({
      theme: theme.name,
      passed,
      minContrast: Number(matrix.minContrastObserved.toFixed(2)),
      worstCvdDelta: worstCvdDelta !== null ? Number(worstCvdDelta.toFixed(4)) : null,
      failures: themeFailures
    });
  }

  if (jsonOutput) {
    console.log(JSON.stringify({ passed: allPassed, themes: summary }, null, 2));
  } else {
    console.log("oklch-gate audit report");
    console.log("------------------------------------------------------------");
    for (const row of summary) {
      const status = row.passed ? "PASS" : "FAIL";
      const cvdText = row.worstCvdDelta !== null ? ` | worst CVD dE_OK: ${row.worstCvdDelta}` : "";
      console.log(`[${status}] ${row.theme} — min contrast: ${row.minContrast}:1${cvdText}`);
      for (const f of row.failures) {
        console.log(`       - ${f}`);
      }
    }
  }

  return allPassed ? 0 : 1;
}

process.exitCode = run();
