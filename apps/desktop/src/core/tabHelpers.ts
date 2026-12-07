export type BulkTabCloseMode = 'single' | 'others' | 'right' | 'left' | 'all';

/**
 * Computes the remaining open tabs and next active tab after a bulk close operation.
 */
export function computeRemainingTabs(
  tabs: string[],
  activeTab: string | null,
  targetPath: string,
  mode: BulkTabCloseMode
): { nextTabs: string[]; nextActive: string | null } {
  const idx = tabs.indexOf(targetPath);
  let nextTabs: string[];

  if (mode === 'all') {
    nextTabs = [];
  } else if (mode === 'single') {
    nextTabs = tabs.filter((t) => t !== targetPath);
  } else if (idx < 0) {
    nextTabs = tabs;
  } else if (mode === 'others') {
    nextTabs = [tabs[idx]];
  } else if (mode === 'right') {
    nextTabs = tabs.slice(0, idx + 1);
  } else {
    nextTabs = tabs.slice(idx);
  }

  let nextActive: string | null = activeTab;
  if (!nextActive || !nextTabs.includes(nextActive)) {
    if (nextTabs.length === 0) {
      nextActive = null;
    } else if (mode === 'single' && idx >= 0) {
      nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)] ?? null;
    } else {
      nextActive = nextTabs.includes(targetPath) ? targetPath : nextTabs[nextTabs.length - 1];
    }
  }

  return { nextTabs, nextActive };
}
