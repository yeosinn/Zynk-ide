export interface ErrorDiagnosis {
  id: string;
  severity?: 'error' | 'tip';
  title: string;
  explanation: string;
  rawError: string;
  autoFixLabel?: string;
  externalUrl?: { label: string; url: string };
  /** Deterministic patch applied immediately to a file (or command in terminal) */
  autoFix?:
    | { kind: 'prependImport'; filePath: string; line: string }
    | { kind: 'replaceFile'; filePath: string; nextContent: string }
    | { kind: 'terminalCmd'; command: string };
}

function relativeImportPath(fromFile: string, targetFile: string): string {
  const normFrom = fromFile.replace(/\\/g, '/').split('/');
  const normTarget = targetFile.replace(/\\/g, '/').split('/');
  normFrom.pop(); // directory of source file

  let common = 0;
  while (common < normFrom.length && common < normTarget.length - 1 && normFrom[common] === normTarget[common]) {
    common++;
  }
  const ups = normFrom.length - common;
  const prefix = ups === 0 ? './' : '../'.repeat(ups);
  const rel = prefix + normTarget.slice(common).join('/');
  return rel.replace(/\.(ts|tsx|mts|js|jsx|mjs)$/i, '');
}

/**
 * Diagnoses TypeScript, JS runtime, Node/Cargo, and Git errors deterministically,
 * offering instant 1-click fixes when an exported symbol or package can be resolved.
 */
export function diagnoseError(params: {
  rawError: string;
  activeFile: string | null;
  workspaceFiles: Record<string, string>;
}): ErrorDiagnosis | null {
  const err = params.rawError.trim();
  if (!err) return null;

  // 0. Missing Node.js / Bun / npm runtime on the machine -> show friendly Tip instead of error
  if (
    /No se detect[oó] Bun ni Node\.js|(?:'node'|node)\s+(?:no se reconoce|is not recognized)|node:\s*command not found|(?:'npm'|npm)\s+(?:no se reconoce|is not recognized)|spawn\s+(?:node|npm|bun)\s+ENOENT/i.test(
      err
    )
  ) {
    return {
      id: 'diag-tip-node',
      severity: 'tip',
      title: 'Tip: Node.js no está instalado en este equipo',
      explanation:
        'Para ejecutar scripts JS/TS o usar npm install necesitas tener Node.js (o Bun) instalado. Descarga la versión LTS, instálala y reinicia ZynkIDE.',
      rawError: err,
      externalUrl: {
        label: 'Descargar Node.js (nodejs.org)',
        url: 'https://nodejs.org/es/download',
      },
    };
  }

  // 1. ReferenceError / TS2304: Cannot find name 'X' / 'X is not defined'
  const undefMatch =
    /(\b[A-Za-z_][A-Za-z0-9_]*)\s+is not defined/.exec(err) ||
    /Cannot find name\s+['"](\b[A-Za-z_][A-Za-z0-9_]*)['"]/.exec(err);
  if (undefMatch) {
    const symbol = undefMatch[1];
    // Search all loaded workspace files for an export of this symbol
    const exportRegex = new RegExp(
      `\\bexport\\s+(?:async\\s+)?(?:function|const|let|var|class|interface|type)\\s+${symbol}\\b`
    );
    let foundFile: string | null = null;
    for (const [path, content] of Object.entries(params.workspaceFiles)) {
      if (path !== params.activeFile && exportRegex.test(content)) {
        foundFile = path;
        break;
      }
    }

    if (foundFile && params.activeFile) {
      const importSpec = relativeImportPath(params.activeFile, foundFile);
      const importLine = `import { ${symbol} } from '${importSpec}';`;
      return {
        id: `diag-undef-${symbol}`,
        title: `Símbolo no importado: ${symbol}`,
        explanation: `'${symbol}' está exportado en ${foundFile.split(/[/\\]/).pop()} pero falta importarlo en el archivo activo.`,
        rawError: err,
        autoFixLabel: `Importar ${symbol} desde '${importSpec}'`,
        autoFix: {
          kind: 'prependImport',
          filePath: params.activeFile,
          line: importLine,
        },
      };
    }

    return {
      id: `diag-undef-${symbol}`,
      title: `Identificador no definido: ${symbol}`,
      explanation: `Se usó '${symbol}' sin declararlo ni importarlo en el ámbito actual.`,
      rawError: err,
    };
  }

  // 2. Missing package / module
  const modMatch = /Cannot find module\s+['"]([^'"]+)['"]/.exec(err);
  if (modMatch) {
    const modName = modMatch[1];
    const isPkg = !modName.startsWith('.') && !modName.startsWith('/');
    const hasPackageJson = Object.keys(params.workspaceFiles).some((p) =>
      /(^|[/\\])package\.json$/i.test(p)
    );
    return {
      id: `diag-mod-${modName}`,
      severity: isPkg ? 'tip' : 'error',
      title: isPkg
        ? `Tip: Falta la dependencia "${modName}"`
        : `Módulo no encontrado: ${modName}`,
      explanation: isPkg
        ? hasPackageJson
          ? `Falta el paquete '${modName}' en node_modules (normal si aún no has ejecutado npm install en este proyecto).`
          : `El paquete npm '${modName}' no está instalado en node_modules.`
        : `La ruta relativa '${modName}' no apunta a ningún archivo existente.`,
      rawError: err,
      ...(isPkg
        ? {
            autoFixLabel: hasPackageJson
              ? 'Instalar dependencias (npm install)'
              : `Instalar ${modName} (npm install)`,
            autoFix: {
              kind: 'terminalCmd',
              command: hasPackageJson ? 'npm install' : `npm install ${modName}`,
            },
          }
        : {}),
    };
  }

  // 3. Port already in use
  const portMatch = /EADDRINUSE[^\d]*(\d+)/.exec(err);
  if (portMatch) {
    return {
      id: 'diag-port',
      title: `Puerto ${portMatch[1]} ocupado`,
      explanation: `Ya hay otro proceso escuchando en el puerto ${portMatch[1]}. Detén el servidor anterior o cambia el puerto.`,
      rawError: err,
    };
  }

  // 4. Rust / TypeScript syntax or borrow error
  const rustCode = /error\[(E\d+)\]/.exec(err);
  if (rustCode) {
    return {
      id: `diag-rust-${rustCode[1]}`,
      title: `Error de compilación Rust (${rustCode[1]})`,
      explanation: `Rust reportó ${rustCode[1]}. Pulsa "Reparar con IA" para revisar tipos/propiedad y proponer un parche directo.`,
      rawError: err,
    };
  }

  return {
    id: 'diag-generic',
    title: 'Error detectado en ejecución / sintaxis',
    explanation: 'Puedes analizar este fallo al instante con el Agente IA para obtener un Diff aplicable.',
    rawError: err,
  };
}
