/**
 * Structural Playwright accessibility probes for data-dense web apps
 * (Base UI, Radix UI, React Aria, or custom portal implementations).
 *
 * Uses minimal structural types so `@playwright/test` remains an optional peer dependency.
 */

export interface MinimalLocator {
  evaluate<R>(fn: (el: Element) => R): Promise<R>;
  getAttribute(name: string): Promise<string | null>;
  isVisible(): Promise<boolean>;
  click(): Promise<void>;
}

export interface MinimalPage {
  keyboard: {
    press(key: string): Promise<void>;
  };
}

/**
 * Verifies that a floating layer (Dialog, Drawer, Select popup, Popover, Tooltip)
 * is portaled directly inside `document.body` rather than trapped inside a sticky
 * or `overflow: hidden` stacking context.
 */
export async function assertRenderedInBodyPortal(
  floatingLayer: MinimalLocator,
  clippedAncestorSelector?: string
): Promise<void> {
  const inBody = await floatingLayer.evaluate((el) => {
    const inDocBody = document.body.contains(el);
    let node: Element | null = el.parentElement;
    let trappedInClippedParent = false;
    while (node && node !== document.body) {
      const style = window.getComputedStyle(node);
      if (
        style.overflow === "hidden" ||
        style.overflowX === "hidden" ||
        style.overflowY === "hidden" ||
        style.contain.includes("paint") ||
        style.contain.includes("layout")
      ) {
        trappedInClippedParent = true;
        break;
      }
      node = node.parentElement;
    }
    return { inDocBody, trappedInClippedParent };
  });

  if (!inBody.inDocBody) {
    throw new Error("Floating layer is not mounted inside document.body.");
  }
  if (inBody.trappedInClippedParent) {
    const hint = clippedAncestorSelector ? ` (e.g. ${clippedAncestorSelector})` : "";
    throw new Error(
      `Floating layer is rendered inside an ancestor with clipping/containment${hint} instead of a top-level portal.`
    );
  }
}

/**
 * Verifies LIFO Escape-key stack semantics when a child overlay (e.g. confirm Dialog)
 * is opened above a parent overlay (e.g. Drawer or parent Dialog):
 * 1st Escape closes ONLY the child; 2nd Escape closes the parent.
 */
export async function assertNestedEscapeStack(
  page: MinimalPage,
  parentOverlay: MinimalLocator,
  childOverlay: MinimalLocator
): Promise<void> {
  if (!(await parentOverlay.isVisible()) || !(await childOverlay.isVisible())) {
    throw new Error("Both parent and child overlays must be visible before testing Escape stack.");
  }

  await page.keyboard.press("Escape");

  if (await childOverlay.isVisible()) {
    throw new Error("First Escape press did not dismiss the top-most child overlay.");
  }
  if (!(await parentOverlay.isVisible())) {
    throw new Error("First Escape press unexpectedly closed the parent overlay along with the child.");
  }

  await page.keyboard.press("Escape");

  if (await parentOverlay.isVisible()) {
    throw new Error("Second Escape press did not dismiss the parent overlay.");
  }
}

/**
 * Verifies that clicking a sortable table header updates its `aria-sort` attribute
 * cleanly across sorting states (e.g. `none` -> `ascending` -> `descending`).
 */
export async function assertControlledAriaSort(
  headerCell: MinimalLocator,
  expectedSequence: readonly ("none" | "ascending" | "descending")[] = ["ascending", "descending"]
): Promise<void> {
  for (const expected of expectedSequence) {
    await headerCell.click();
    const actual = await headerCell.getAttribute("aria-sort");
    if (actual !== expected) {
      throw new Error(
        `Expected header cell aria-sort="${expected}" after click, received "${String(actual)}".`
      );
    }
  }
}
