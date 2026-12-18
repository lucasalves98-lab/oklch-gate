# Contributing to `oklch-gate`

Thank you for your interest in contributing!

## Local Setup

```bash
npm install
npm run typecheck
npm test
npm run build
npm run smoke
```

## Guidelines

1. **Zero runtime dependencies:** Keep core color math, CSS token extraction, and CVD simulation dependency-free so teams can run `oklch-gate` anywhere in CI.
2. **Test every edge case:** Include unit tests for any new CSS syntax support, contrast calculation, CVD matrix, or matcher.
3. **Strict TypeScript:** Run `npm run typecheck` and `npm run build` before opening a pull request.
