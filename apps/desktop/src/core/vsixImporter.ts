import type { InstalledZynkExtension, ZynkExtensionManifest } from '@zynkide/shared';
import { extInstallPackage } from './bridge';

/**
 * Parses a VS Code / OpenVSX `.vsix` ZIP archive and imports supported
 * themes, snippets, and extension metadata into ZynkIDE.
 */
export async function importVsixPackage(file: File): Promise<InstalledZynkExtension> {
  const { default: JSZip } = await import('jszip');
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);

  const pkgEntry =
    zip.file('extension/package.json') ??
    Object.values(zip.files).find((f) => f.name.endsWith('/package.json') && !f.dir);

  if (!pkgEntry) {
    throw new Error('El archivo .vsix no contiene un package.json válido.');
  }

  const rootPrefix = pkgEntry.name.slice(0, pkgEntry.name.length - 'package.json'.length);
  const pkgRaw = await pkgEntry.async('string');
  const pkg = JSON.parse(pkgRaw) as {
    name?: string;
    displayName?: string;
    publisher?: string;
    version?: string;
    description?: string;
    contributes?: {
      themes?: { label?: string; path?: string }[];
      snippets?: { language?: string; path?: string }[];
    };
  };

  const publisher = pkg.publisher?.trim() || 'vsix';
  const extNameSlug = (pkg.name || file.name.replace(/\.vsix$/i, ''))
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');
  const fullId = `${publisher}.${extNameSlug}`.replace(/[^a-z0-9.-]+/gi, '-');

  const files: Record<string, string> = {};
  const themePaths: string[] = [];
  const snippetPaths: string[] = [];

  const findZipFile = (relPath: string) => {
    const clean = relPath.replace(/^\.\//, '').replace(/\\/g, '/').replace(/^\/+/, '');
    const exact = `${rootPrefix}${clean}`;
    return (
      zip.file(exact) ??
      Object.values(zip.files).find(
        (f) => !f.dir && f.name.toLowerCase() === exact.toLowerCase()
      )
    );
  };

  for (const t of pkg.contributes?.themes ?? []) {
    if (!t.path) continue;
    const cleanRel = t.path.replace(/^\.\//, '').replace(/\\/g, '/').replace(/^\/+/, '');
    const entry = findZipFile(cleanRel);
    if (entry) {
      files[cleanRel] = await entry.async('string');
      themePaths.push(`./${cleanRel}`);
    }
  }

  for (const s of pkg.contributes?.snippets ?? []) {
    if (!s.path) continue;
    const cleanRel = s.path.replace(/^\.\//, '').replace(/\\/g, '/').replace(/^\/+/, '');
    const entry = findZipFile(cleanRel);
    if (entry) {
      files[cleanRel] = await entry.async('string');
      snippetPaths.push(`./${cleanRel}`);
    }
  }

  const hasThemes = themePaths.length > 0;
  const hasSnippets = snippetPaths.length > 0;
  const category = hasThemes ? 'themes' : hasSnippets ? 'snippets' : 'commands';

  if (!hasThemes && !hasSnippets) {
    // Provide a fallback metadata command so the user can see/inspect imported VS Code extension manifests cleanly
    files['index.js'] = `export function activate(zynk) {
  zynk.commands.register({
    id: 'about',
    title: '${(pkg.displayName || pkg.name || fullId).replace(/'/g, '')}: Info .vsix',
    run: () => {
      zynk.ui.showOutput('Extensión VS Code (.vsix)', ${JSON.stringify(
        JSON.stringify(pkg, null, 2)
      )});
    }
  });
}`;
  }

  const manifest: ZynkExtensionManifest = {
    id: fullId,
    name: pkg.displayName || pkg.name || file.name,
    version: pkg.version || '1.0.0',
    author: publisher,
    description:
      pkg.description ||
      `Importada desde .vsix (${themePaths.length} temas · ${snippetPaths.length} snippets)`,
    category,
    permissions: ['commands:register', 'toast'],
    ...(files['index.js'] ? { main: './index.js' } : {}),
    contributes: {
      ...(themePaths.length > 0 ? { themes: themePaths } : {}),
      ...(snippetPaths.length > 0 ? { snippets: snippetPaths } : {}),
    },
  };

  files['zynk-extension.json'] = JSON.stringify(manifest, null, 2);
  files['vscode-package.json'] = pkgRaw;

  return extInstallPackage(fullId, files);
}
