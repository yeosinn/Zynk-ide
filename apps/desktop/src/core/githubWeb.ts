import { saveVirtualProjectFiles } from './virtualWorkspace';

export function parseGithubOwnerRepo(input: string): { owner: string; repo: string } {
  const clean = input.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  const urlMatch = clean.match(/github\.com[:/]([^/]+)\/([^/]+)$/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 2 && !clean.includes('://')) {
    return { owner: parts[0], repo: parts[1] };
  }
  throw new Error('Introduce un repo válido (ej. yeosinn/Zynk-ide o URL de GitHub)');
}

const SKIP_DIRS = ['node_modules/', '.git/', 'dist/', 'target/', 'build/', '.next/'];
const TEXT_EXT_RE =
  /\.(ts|tsx|js|jsx|mjs|cjs|json|md|txt|rs|py|go|html|css|scss|toml|yaml|yml|sql|sh|http|code-snippets)$/i;

/**
 * Clones a public GitHub repository directly into the Web browser's Virtual Workspace
 * via GitHub REST API + raw.githubusercontent.com.
 */
export async function importPublicGithubRepoForWeb(
  urlOrSlug: string,
  branch?: string
): Promise<string> {
  const { owner, repo } = parseGithubOwnerRepo(urlOrSlug);

  const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
  if (!metaRes.ok) {
    throw new Error(`No se pudo acceder a ${owner}/${repo} en GitHub (HTTP ${metaRes.status})`);
  }
  const meta = (await metaRes.json()) as { default_branch?: string };
  const targetBranch = branch?.trim() || meta.default_branch || 'main';

  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`
  );
  if (!treeRes.ok) {
    throw new Error(`No se pudo leer el árbol de ramas (${targetBranch}) en GitHub`);
  }

  const treeData = (await treeRes.json()) as {
    tree?: { path: string; type: string; size?: number }[];
  };

  const candidates = (treeData.tree ?? [])
    .filter(
      (item) =>
        item.type === 'blob' &&
        (item.size ?? 0) < 95_000 &&
        !SKIP_DIRS.some((skip) => item.path.startsWith(skip) || item.path.includes(`/${skip}`)) &&
        (TEXT_EXT_RE.test(item.path) || /^(README|Dockerfile|Makefile|\.gitignore)/i.test(item.path.split('/').pop() || ''))
    )
    .slice(0, 45);

  const filesMap: Record<string, string> = {};
  await Promise.all(
    candidates.map(async (item) => {
      try {
        const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(
          targetBranch
        )}/${item.path}`;
        const fileRes = await fetch(rawUrl);
        if (fileRes.ok) {
          filesMap[item.path] = await fileRes.text();
        }
      } catch {
        // skip transient fetch errors on single files
      }
    })
  );

  if (Object.keys(filesMap).length === 0) {
    throw new Error('No se encontraron archivos de texto legibles en ese repositorio');
  }

  const virtualRoot = `virtual://${owner}/${repo}`;
  saveVirtualProjectFiles(virtualRoot, filesMap);
  return virtualRoot;
}
