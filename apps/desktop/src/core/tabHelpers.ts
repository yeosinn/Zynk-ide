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

export interface WorkspaceSessionSnapshot {
  openFiles: string[];
  activeFile: string | null;
  previewFile: string | null;
  splitOpenFiles: string[];
  splitActiveFile: string | null;
  ideSidebarTab: 'explorer' | 'search' | 'git';
  focusedEditorGroup: 'left' | 'right';
}

export function hashStorageKey(prefix: string, raw: string): string {
  let h = 5381;
  for (let i = 0; i < raw.length; i++) {
    h = ((h << 5) + h) ^ raw.charCodeAt(i);
  }
  return `${prefix}_${(h >>> 0).toString(36)}`;
}

export function normalizeSessionForTree(
  rawJson: string | undefined | null,
  availableFilePaths: string[]
): WorkspaceSessionSnapshot | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<WorkspaceSessionSnapshot>;
    const existingSet = new Set(availableFilePaths.map((p) => p.replace(/\\/g, '/')));
    const byNormalized = new Map<string, string>();
    for (const p of availableFilePaths) {
      byNormalized.set(p.replace(/\\/g, '/'), p);
    }
    const resolveValid = (list: unknown): string[] => {
      if (!Array.isArray(list)) return [];
      const out: string[] = [];
      for (const item of list) {
        if (typeof item !== 'string' || !item) continue;
        const norm = item.replace(/\\/g, '/');
        if (existingSet.has(norm)) {
          const exact = byNormalized.get(norm) ?? item;
          if (!out.includes(exact)) out.push(exact);
        }
      }
      return out;
    };

    const openFiles = resolveValid(parsed.openFiles);
    const splitOpenFiles = resolveValid(parsed.splitOpenFiles);
    if (openFiles.length === 0 && splitOpenFiles.length === 0) return null;

    const matchSingle = (candidate: unknown, pool: string[]): string | null => {
      if (typeof candidate !== 'string' || !candidate) return pool[0] ?? null;
      const norm = candidate.replace(/\\/g, '/');
      return pool.find((p) => p.replace(/\\/g, '/') === norm) ?? pool[0] ?? null;
    };

    return {
      openFiles,
      activeFile: matchSingle(parsed.activeFile, openFiles),
      previewFile:
        typeof parsed.previewFile === 'string' &&
        openFiles.some((p) => p.replace(/\\/g, '/') === parsed.previewFile!.replace(/\\/g, '/'))
          ? openFiles.find((p) => p.replace(/\\/g, '/') === parsed.previewFile!.replace(/\\/g, '/')) ?? null
          : null,
      splitOpenFiles,
      splitActiveFile: matchSingle(parsed.splitActiveFile, splitOpenFiles),
      ideSidebarTab:
        parsed.ideSidebarTab === 'search' || parsed.ideSidebarTab === 'git'
          ? parsed.ideSidebarTab
          : 'explorer',
      focusedEditorGroup: parsed.focusedEditorGroup === 'right' && splitOpenFiles.length > 0 ? 'right' : 'left',
    };
  } catch {
    return null;
  }
}
