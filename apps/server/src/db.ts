import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;

export const pool = DATABASE_URL
  ? new Pool({ connectionString: DATABASE_URL })
  : null;

export async function initDatabase(): Promise<void> {
  if (!pool) {
    throw new Error('DATABASE_URL no está configurada');
  }

  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      friend_code TEXT UNIQUE NOT NULL,
      xp INTEGER NOT NULL DEFAULT 0,
      current_streak INTEGER NOT NULL DEFAULT 0,
      last_activity_date DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS friendships (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, friend_id)
    );

    CREATE TABLE IF NOT EXISTS mission_completions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mission_id TEXT NOT NULL,
      best_code TEXT NOT NULL,
      is_public_to_friends BOOLEAN NOT NULL DEFAULT TRUE,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, mission_id)
    );

    CREATE TABLE IF NOT EXISTS shared_snippets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug TEXT UNIQUE NOT NULL,
      author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      mission_id TEXT,
      files_json JSONB NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_achievements (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      achievement_key TEXT NOT NULL,
      unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, achievement_key)
    );

    CREATE TABLE IF NOT EXISTS marketplace_extensions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      author_id UUID REFERENCES users(id) ON DELETE SET NULL,
      author_username TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT '1.0.0',
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'commands',
      manifest_json JSONB NOT NULL,
      files_json JSONB NOT NULL,
      downloads INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await seedOfficialExtensions();
}

async function seedOfficialExtensions(): Promise<void> {
  if (!pool) return;

  const official = [
    {
      slug: 'zynk.json-code-formatter',
      name: 'JSON & Whitespace Formatter',
      author: 'zynk-team',
      version: '2.0.0',
      description: 'Formatea JSON seleccionado o archivos completos y limpia espacios sobrantes desde Ctrl+K.',
      category: 'commands',
      manifest: {
        id: 'zynk.json-code-formatter',
        name: 'JSON & Whitespace Formatter',
        version: '2.0.0',
        author: 'zynk-team',
        description: 'Formatea JSON y limpia trailing whitespace al instante.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.json-code-formatter',
            name: 'JSON & Whitespace Formatter',
            version: '2.0.0',
            author: 'zynk-team',
            description: 'Formatea JSON seleccionado o el archivo activo y limpia espacios sobrantes.',
            category: 'commands',
            permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
            main: './index.js',
          },
          null,
          2
        ),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'zynk.format.clean',
    title: 'Formatter: Formatear JSON / Limpiar espacios',
    run: () => {
      const file = zynk.editor.getActiveFile();
      if (!file) {
        zynk.ui.showToast('info', 'Abre un archivo primero');
        return;
      }
      if (file.name.endsWith('.json')) {
        try {
          const pretty = JSON.stringify(JSON.parse(file.content), null, 2) + '\\n';
          zynk.editor.setContent(pretty);
          zynk.ui.showToast('success', 'JSON formateado correctamente');
          return;
        } catch {
          zynk.ui.showToast('error', 'El archivo JSON contiene errores de sintaxis');
          return;
        }
      }
      const cleaned = file.content
        .split(/\\r?\\n/)
        .map((line) => line.replace(/[ \\t]+$/g, ''))
        .join('\\n');
      zynk.editor.setContent(cleaned);
      zynk.ui.showToast('success', 'Espacios finales limpiados en ' + file.name);
    }
  });
  if (zynk.menus && zynk.menus.registerEditorAction) {
    zynk.menus.registerEditorAction({
      commandId: 'zynk.format.clean',
      title: 'Formatter: Limpiar / Formatear archivo',
    });
  }
}`,
      },
    },
    {
      slug: 'zynk.dev-utils-cursor',
      name: 'Dev Utilities (UUID / ISO / Base64)',
      author: 'zynk-team',
      version: '2.0.0',
      description: 'Genera UUID v4 o timestamp ISO en el cursor y convierte selección Base64/UTF-8.',
      category: 'commands',
      manifest: {
        id: 'zynk.dev-utils-cursor',
        name: 'Dev Utilities (UUID / ISO / Base64)',
        version: '2.0.0',
        author: 'zynk-team',
        description: 'Utilidades rápidas en el cursor: UUID v4, ISO Date y Base64.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.dev-utils-cursor',
            name: 'Dev Utilities (UUID / ISO / Base64)',
            version: '2.0.0',
            author: 'zynk-team',
            description: 'Utilidades rápidas en el cursor: UUID v4, ISO Date y Base64.',
            category: 'commands',
            permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
            main: './index.js',
          },
          null,
          2
        ),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'zynk.utils.uuid',
    title: 'DevUtils: Insertar UUID v4 en cursor',
    run: () => {
      const id = (crypto && crypto.randomUUID) ? crypto.randomUUID() : Math.random().toString(36).slice(2);
      zynk.editor.insertAtCursor(id);
      zynk.ui.showToast('success', 'UUID insertado');
    }
  });
  zynk.commands.register({
    id: 'zynk.utils.base64',
    title: 'DevUtils: Codificar texto seleccionado a Base64',
    run: () => {
      const sel = zynk.editor.getSelection();
      if (!sel) {
        zynk.ui.showToast('info', 'Selecciona texto en el editor primero');
        return;
      }
      zynk.editor.replaceSelection(btoa(unescape(encodeURIComponent(sel))));
      zynk.ui.showToast('success', 'Texto convertido a Base64');
    }
  });
}`,
      },
    },
    {
      slug: 'zynk.todo-scanner',
      name: 'TODO & Project Analyzer',
      author: 'zynk-team',
      version: '2.0.0',
      description: 'Genera un informe detallado con líneas, funciones y TODO/FIXME de tu archivo abierto.',
      category: 'commands',
      manifest: {
        id: 'zynk.todo-scanner',
        name: 'TODO & Project Analyzer',
        version: '2.0.0',
        author: 'zynk-team',
        description: 'Informe visual de métricas y TODO/FIXME en tu archivo.',
        category: 'commands',
        permissions: ['editor:read', 'workspace:read', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.todo-scanner',
            name: 'TODO & Project Analyzer',
            version: '2.0.0',
            author: 'zynk-team',
            description: 'Informe visual de métricas y TODO/FIXME en tu archivo.',
            category: 'commands',
            permissions: ['editor:read', 'workspace:read', 'commands:register', 'toast'],
            main: './index.js',
          },
          null,
          2
        ),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'zynk.todo-scanner.scan',
    title: 'Analyzer: Informe completo del archivo actual',
    run: () => {
      const file = zynk.editor.getActiveFile();
      if (!file) {
        zynk.ui.showToast('info', 'Abre un archivo para analizarlo');
        return;
      }
      const lines = file.content.split(/\\r?\\n/);
      const todos = lines
        .map((l, i) => ({ line: i + 1, text: l.trim() }))
        .filter((item) => /TODO|FIXME/i.test(item.text));
      const report = [
        'Archivo: ' + file.name,
        'Total de líneas: ' + lines.length,
        'Caracteres: ' + file.content.length,
        'TODO/FIXME encontrados: ' + todos.length,
        '',
        ...todos.map((t) => 'L' + t.line + ': ' + t.text),
      ].join('\\n');
      zynk.ui.showOutput('Analyzer · ' + file.name, report);
    }
  });
  if (zynk.statusBar && zynk.statusBar.setBadge) {
    zynk.statusBar.setBadge({
      label: 'Scan TODOs',
      commandId: 'zynk.todo-scanner.scan',
      tooltip: 'Analizar líneas y TODO/FIXME del archivo activo',
    });
  }
}`,
      },
    },
    {
      slug: 'zynk.ts-pro-snippets',
      name: 'TypeScript, React & API Snippets Pro',
      author: 'zynk-team',
      version: '2.0.0',
      description: 'Snippets de componentes React, fetch seguro, try/catch async y endpoints REST.',
      category: 'snippets',
      manifest: {
        id: 'zynk.ts-pro-snippets',
        name: 'TypeScript, React & API Snippets Pro',
        version: '2.0.0',
        author: 'zynk-team',
        description: 'Snippets productivos de TS, React y APIs.',
        category: 'snippets',
        permissions: ['toast'],
        contributes: { snippets: ['./ts-pro.code-snippets'] },
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.ts-pro-snippets',
            name: 'TypeScript, React & API Snippets Pro',
            version: '2.0.0',
            author: 'zynk-team',
            description: 'Snippets productivos de TypeScript, React y APIs para Monaco.',
            category: 'snippets',
            permissions: ['toast'],
            contributes: { snippets: ['./ts-pro.code-snippets'] },
          },
          null,
          2
        ),
        'ts-pro.code-snippets': JSON.stringify(
          {
            'React Component': {
              scope: 'typescript,javascript',
              prefix: 'zcomp',
              body: ['export function ${1:MyComponent}() {', '  return <div>$2</div>;', '}'],
              description: 'Componente funcional React limpio',
            },
            'Async Safe Try Catch': {
              scope: 'typescript,javascript',
              prefix: 'ztry',
              body: ['try {', '  $1', '} catch (err) {', '  console.error(err);', '}'],
              description: 'Bloque try/catch seguro',
            },
            'Fetch JSON Helper': {
              scope: 'typescript,javascript',
              prefix: 'zfetch',
              body: [
                "const res = await fetch('$1');",
                "if (!res.ok) throw new Error('HTTP ' + res.status);",
                'const data = await res.json();',
              ],
              description: 'Petición fetch con validación HTTP',
            },
          },
          null,
          2
        ),
      },
    },
    {
      slug: 'zynk.aura-neon-theme',
      name: 'Aura Deep Purple Theme',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Tema oscuro minimalista violeta/menta compatible con Monaco, UI y xterm.',
      category: 'themes',
      manifest: {
        id: 'zynk.aura-neon-theme',
        name: 'Aura Deep Purple Theme',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Tema oscuro minimalista violeta/menta.',
        category: 'themes',
        permissions: ['toast'],
        contributes: { themes: ['./aura.json'] },
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.aura-neon-theme',
            name: 'Aura Deep Purple Theme',
            version: '1.0.0',
            author: 'zynk-team',
            description: 'Tema oscuro minimalista violeta/menta.',
            category: 'themes',
            permissions: ['toast'],
            contributes: { themes: ['./aura.json'] },
          },
          null,
          2
        ),
        'aura.json': JSON.stringify(
          {
            name: 'Aura Deep Purple',
            type: 'dark',
            colors: {
              'editor.background': '#15141B',
              'sideBar.background': '#110F18',
              'editor.foreground': '#EDECEE',
              'button.background': '#A277FF',
            },
          },
          null,
          2
        ),
      },
    },
    {
      slug: 'zynk.architect-skill',
      name: 'Clean Architecture & Commits Skill',
      author: 'zynk-team',
      version: '2.0.0',
      description: 'Skill estilo Antigravity para que Zynk Agent aplique código limpio y Conventional Commits.',
      category: 'skills',
      manifest: {
        id: 'zynk.architect-skill',
        name: 'Clean Architecture & Commits Skill',
        version: '2.0.0',
        author: 'zynk-team',
        description: 'Reglas de ingeniería limpia y commits claros para Zynk Agent.',
        category: 'skills',
        permissions: ['toast'],
        contributes: { skills: ['./SKILL.md'] },
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.architect-skill',
            name: 'Clean Architecture & Commits Skill',
            version: '2.0.0',
            author: 'zynk-team',
            description: 'Reglas de ingeniería limpia y commits claros para Zynk Agent.',
            category: 'skills',
            permissions: ['toast'],
            contributes: { skills: ['./SKILL.md'] },
          },
          null,
          2
        ),
        'SKILL.md': `---\nname: clean-architecture\ndescription: Guía de arquitectura limpia en ZynkIDE\n---\n# Clean Architecture & Commits Skill\n\n- Funciones cortas con retornos tempranos.\n- Sin lógica duplicada: extrae helpers reutilizables.\n- Valida entradas en los límites antes de operar.\n- Propón mensajes de commit claros tipo feat:/fix:/refactor:.\n`,
      },
    },
    {
      slug: 'zynk.html-starter-kit',
      name: 'HTML5 + CSS Live Template Kit',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Genera una plantilla moderna HTML5 oscura lista para probar con Live Preview HTML en 1 clic.',
      category: 'commands',
      manifest: {
        id: 'zynk.html-starter-kit',
        name: 'HTML5 + CSS Live Template Kit',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Inserta estructura HTML5 moderna con estilos CSS responsive en el editor.',
        category: 'commands',
        permissions: ['editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.html-starter-kit',
            name: 'HTML5 + CSS Live Template Kit',
            version: '1.0.0',
            author: 'zynk-team',
            description: 'Inserta estructura HTML5 moderna con estilos CSS responsive en el editor.',
            category: 'commands',
            permissions: ['editor:write', 'commands:register', 'toast'],
            main: './index.js',
          },
          null,
          2
        ),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'zynk.html.scaffold',
    title: 'HTML5: Insertar plantilla UI moderna',
    run: () => {
      const tpl = \`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Demo ZynkIDE</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #090a0d; color: #f3f4f6; display: grid; place-items: center; min-height: 100vh; }
    .card { padding: 28px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.1); background: #11141d; max-width: 420px; }
    button { margin-top: 14px; padding: 8px 16px; border: 0; border-radius: 8px; background: #6366f1; color: #fff; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Hola desde ZynkIDE Live Preview</h1>
    <p>Edita este HTML y míralo actualizarse en tiempo real.</p>
    <button onclick="console.log('Clic detectado en preview!')">Probar Consola</button>
  </div>
</body>
</html>\`;
      zynk.editor.setContent(tpl);
      zynk.ui.showToast('success', 'Plantilla HTML5 insertada — pulsa Probar HTML');
    }
  });
}`,
      },
    },
    {
      slug: 'zynk.tailwind-sorter',
      name: 'Tailwind CSS Class Sorter',
      author: 'zynk-team',
      version: '1.1.0',
      description: 'Ordena las clases de Tailwind CSS en JSX/HTML y elimina duplicados en 1 clic.',
      category: 'commands',
      manifest: {
        id: 'zynk.tailwind-sorter',
        name: 'Tailwind CSS Class Sorter',
        version: '1.1.0',
        author: 'zynk-team',
        description: 'Ordena automáticamente className/class siguiendo el orden oficial de diseño.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.tailwind-sorter',
          name: 'Tailwind CSS Class Sorter',
          version: '1.1.0',
          author: 'zynk-team',
          description: 'Ordena clases de Tailwind CSS.',
          category: 'commands',
          permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  function runSort() {
    const file = zynk.editor.getActiveFile();
    if (!file) return;
    const rank = ['fixed','absolute','relative','flex','grid','block','inline','hidden','items-','justify-','gap-','w-','h-','p-','px-','py-','m-','rounded','border','bg-','text-'];
    const score = (c) => { const idx = rank.findIndex((p) => c.startsWith(p)); return idx === -1 ? 99 : idx; };
    const next = file.content.replace(/(class(?:Name)?=")([^"]+)(")/g, (_, pre, cls, post) => {
      const unique = Array.from(new Set(cls.trim().split(/\\s+/))).sort((a, b) => score(a) - score(b) || a.localeCompare(b));
      return pre + unique.join(' ') + post;
    });
    zynk.editor.setContent(next);
    zynk.ui.showToast('success', 'Clases Tailwind ordenadas');
  }
  zynk.commands.register({ id: 'sort', title: 'Tailwind: Ordenar clases CSS', run: runSort });
  zynk.menus.registerEditorAction({ commandId: 'sort', title: 'Ordenar clases Tailwind' });
}`,
      },
    },
    {
      slug: 'zynk.json-ts-tools',
      name: 'JSON & TypeScript Converter',
      author: 'zynk-team',
      version: '1.2.0',
      description: 'Formatea/minifica JSON al instante y genera interfaces TypeScript desde la selección.',
      category: 'commands',
      manifest: {
        id: 'zynk.json-ts-tools',
        name: 'JSON & TypeScript Converter',
        version: '1.2.0',
        author: 'zynk-team',
        description: 'Formatear JSON y convertir objetos JSON a interfaces TypeScript.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.json-ts-tools',
          name: 'JSON & TypeScript Converter',
          version: '1.2.0',
          author: 'zynk-team',
          description: 'Formatea JSON y genera interfaces TypeScript.',
          category: 'commands',
          permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'format-json',
    title: 'JSON: Formatear documento bonito',
    run: () => {
      const f = zynk.editor.getActiveFile();
      if (!f) return;
      try {
        zynk.editor.setContent(JSON.stringify(JSON.parse(f.content), null, 2));
        zynk.ui.showToast('success', 'JSON formateado correctamente');
      } catch (e) { zynk.ui.showToast('error', 'JSON inválido: ' + e.message); }
    }
  });
  zynk.commands.register({
    id: 'json-to-ts',
    title: 'JSON -> TypeScript Interface',
    run: () => {
      const raw = zynk.editor.getSelection() || zynk.editor.getActiveFile()?.content || '';
      try {
        const obj = JSON.parse(raw);
        const lines = Object.entries(obj).map(([k, v]) => '  ' + k + ': ' + (Array.isArray(v) ? 'unknown[]' : typeof v) + ';');
        const tsCode = 'export interface RootModel {\\n' + lines.join('\\n') + '\\n}\\n';
        zynk.ui.showOutput('TypeScript Interface generada', tsCode);
      } catch { zynk.ui.showToast('error', 'Selecciona un bloque JSON válido'); }
    }
  });
  zynk.menus.registerEditorAction({ commandId: 'json-to-ts', title: 'JSON -> TypeScript Interface' });
}`,
      },
    },
    {
      slug: 'zynk.git-conventional',
      name: 'Conventional Commits Assistant',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Genera plantillas de mensajes feat, fix, refactor y docs para tus commits Git.',
      category: 'commands',
      manifest: {
        id: 'zynk.git-conventional',
        name: 'Conventional Commits Assistant',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Plantillas rápidas de Conventional Commits.',
        category: 'commands',
        permissions: ['commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.git-conventional',
          name: 'Conventional Commits Assistant',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Mensajes estándar para Git.',
          category: 'commands',
          permissions: ['commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'guide',
    title: 'Git: Guía Conventional Commits',
    run: () => zynk.ui.showOutput('Conventional Commits', 'feat(scope): nueva funcionalidad\\nfix(scope): corregir bug\\nrefactor(scope): limpieza sin cambiar comportamiento\\ndocs: documentación\\nchore: mantenimiento / build')
  });
}`,
      },
    },
    {
      slug: 'zynk.react-zustand-kit',
      name: 'React + Zustand + Tailwind Snippets',
      author: 'zynk-team',
      version: '1.1.0',
      description: 'Snippets rápidos para React (`rfc`, `uef`), Zustand stores (`zstore`) y Tailwind.',
      category: 'snippets',
      manifest: {
        id: 'zynk.react-zustand-kit',
        name: 'React + Zustand + Tailwind Snippets',
        version: '1.1.0',
        author: 'zynk-team',
        description: 'Snippets de productividad React/TS.',
        category: 'snippets',
        permissions: ['toast'],
        contributes: { snippets: ['./react.code-snippets'] },
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.react-zustand-kit',
          name: 'React + Zustand + Tailwind Snippets',
          version: '1.1.0',
          author: 'zynk-team',
          description: 'Snippets React/Zustand.',
          category: 'snippets',
          permissions: ['toast'],
          contributes: { snippets: ['./react.code-snippets'] },
        }, null, 2),
        'react.code-snippets': JSON.stringify({
          'React Component': {
            prefix: 'rfc',
            scope: 'typescript,javascript',
            body: ['export function ${1:MyComponent}() {', '  return (', '    <div className="p-4">', '      $0', '    </div>', '  );', '}'],
            description: 'Componente funcional React',
          },
          'React useEffect': {
            prefix: 'uef',
            scope: 'typescript,javascript',
            body: ['useEffect(() => {', '  $0', '}, []);'],
            description: 'Hook useEffect React',
          },
          'Zustand Slice': {
            prefix: 'zstore',
            scope: 'typescript',
            body: ['export const use${1:App}Store = create<${1:App}State>((set, get) => ({', '  $0', '}));'],
            description: 'Store básico de Zustand',
          },
        }, null, 2),
      },
    },
    {
      slug: 'zynk.regex-tester',
      name: 'Regex Quick Inspector',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Valida expresiones regulares seleccionadas y explica sus grupos de captura.',
      category: 'commands',
      manifest: {
        id: 'zynk.regex-tester',
        name: 'Regex Quick Inspector',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Inspector rápido de RegExp.',
        category: 'commands',
        permissions: ['editor:read', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.regex-tester',
          name: 'Regex Quick Inspector',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Inspector de expresiones regulares.',
          category: 'commands',
          permissions: ['editor:read', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  function testRegex() {
    const sel = (zynk.editor.getSelection() || '').trim();
    if (!sel) return zynk.ui.showToast('info', 'Selecciona una expresión regular primero');
    try {
      const cleaned = sel.replace(/^\\//, '').replace(/\\/[gimsuy]*$/, '');
      const re = new RegExp(cleaned, 'g');
      const f = zynk.editor.getActiveFile();
      const matches = f ? Array.from(f.content.matchAll(re)).slice(0, 15).map((m) => m[0]) : [];
      zynk.ui.showOutput('Coincidencias Regex (' + matches.length + ')', matches.length ? matches.join('\\n') : 'Expresión válida, 0 coincidencias.');
    } catch (e) { zynk.ui.showToast('error', 'Regex inválida: ' + e.message); }
  }
  zynk.commands.register({ id: 'test', title: 'Regex: Probar selección en archivo', run: testRegex });
  zynk.menus.registerEditorAction({ commandId: 'test', title: 'Probar Regex en archivo' });
}`,
      },
    },
    {
      slug: 'zynk.markdown-power',
      name: 'Markdown TOC & Table Helper',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Genera Tabla de Contenidos automática a partir de tus títulos Markdown.',
      category: 'commands',
      manifest: {
        id: 'zynk.markdown-power',
        name: 'Markdown TOC & Table Helper',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Genera índice automático Markdown.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.markdown-power',
          name: 'Markdown TOC & Table Helper',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Tabla de contenidos Markdown.',
          category: 'commands',
          permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'toc',
    title: 'Markdown: Insertar Tabla de Contenidos',
    run: () => {
      const f = zynk.editor.getActiveFile();
      if (!f) return;
      const headings = f.content.split(/\\r?\\n/).filter((l) => /^#{1,3}\\s+/.test(l)).map((h) => {
        const level = h.match(/^#+/)[0].length;
        const text = h.replace(/^#+\\s+/, '').trim();
        const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        return '  '.repeat(level - 1) + '- [' + text + '](#' + slug + ')';
      });
      if (!headings.length) return zynk.ui.showToast('info', 'No hay encabezados Markdown');
      zynk.editor.insertAtCursor('## Índice\\n' + headings.join('\\n') + '\\n\\n');
      zynk.ui.showToast('success', 'Índice insertado');
    }
  });
}`,
      },
    },
    {
      slug: 'zynk.theme-pack-pro',
      name: 'Studio Dark Theme Pack (3 Temas)',
      author: 'zynk-team',
      version: '1.1.0',
      description: 'Añade Emerald Noir, Rosé Horizon y Midnight Copper al selector de temas de ZynkIDE.',
      category: 'themes',
      manifest: {
        id: 'zynk.theme-pack-pro',
        name: 'Studio Dark Theme Pack (3 Temas)',
        version: '1.1.0',
        author: 'zynk-team',
        description: '3 temas minimalistas de alto contraste.',
        category: 'themes',
        permissions: ['toast'],
        contributes: { themes: ['./emerald.json', './rose.json', './copper.json'] },
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.theme-pack-pro',
          name: 'Studio Dark Theme Pack (3 Temas)',
          version: '1.1.0',
          author: 'zynk-team',
          description: 'Pack multi-tema oscuro.',
          category: 'themes',
          permissions: ['toast'],
          contributes: { themes: ['./emerald.json', './rose.json', './copper.json'] },
        }, null, 2),
        'emerald.json': JSON.stringify({
          name: 'Emerald Noir',
          type: 'dark',
          colors: { 'editor.background': '#07110e', 'sideBar.background': '#050b09', 'editor.foreground': '#ecfdf5', 'button.background': '#10b981' },
        }, null, 2),
        'rose.json': JSON.stringify({
          name: 'Rosé Horizon',
          type: 'dark',
          colors: { 'editor.background': '#130e14', 'sideBar.background': '#0d090e', 'editor.foreground': '#fdf2f8', 'button.background': '#f43f5e' },
        }, null, 2),
        'copper.json': JSON.stringify({
          name: 'Midnight Copper',
          type: 'dark',
          colors: { 'editor.background': '#120d0a', 'sideBar.background': '#0b0705', 'editor.foreground': '#fff7ed', 'button.background': '#f97316' },
        }, null, 2),
      },
    },
    {
      slug: 'zynk.color-tools',
      name: 'Color Converter & CSS Palette',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Convierte colores #HEX <-> rgb() en la selección e inserta variables CSS :root listas.',
      category: 'commands',
      manifest: {
        id: 'zynk.color-tools',
        name: 'Color Converter & CSS Palette',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Conversor rápido de colores HEX y RGB + paleta CSS.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.color-tools',
          name: 'Color Converter & CSS Palette',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Conversor rápido de colores HEX y RGB.',
          category: 'commands',
          permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  function convertColor() {
    const sel = (zynk.editor.getSelection() || '').trim();
    if (!sel) return zynk.ui.showToast('info', 'Selecciona un color #HEX o rgb(...) primero');
    const hexMatch = sel.match(/^#?([0-9a-fA-F]{6})$/);
    if (hexMatch) {
      const h = hexMatch[1];
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      zynk.editor.replaceSelection('rgb(' + r + ', ' + g + ', ' + b + ')');
      return zynk.ui.showToast('success', 'Convertido a rgb(' + r + ', ' + g + ', ' + b + ')');
    }
    const rgbMatch = sel.match(/rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)/i);
    if (rgbMatch) {
      const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
      const hex = '#' + toHex(rgbMatch[1]) + toHex(rgbMatch[2]) + toHex(rgbMatch[3]);
      zynk.editor.replaceSelection(hex);
      return zynk.ui.showToast('success', 'Convertido a ' + hex);
    }
    zynk.ui.showToast('error', 'Formato no reconocido. Usa #RRGGBB o rgb(r, g, b)');
  }
  zynk.commands.register({ id: 'convert', title: 'Color: Convertir #HEX <-> rgb()', run: convertColor });
  zynk.commands.register({
    id: 'palette',
    title: 'Color: Insertar variables CSS :root',
    run: () => {
      zynk.editor.insertAtCursor(':root {\\n  --bg: #090a0d;\\n  --surface: #11141d;\\n  --accent: #6366f1;\\n  --text: #f3f4f6;\\n}\\n');
      zynk.ui.showToast('success', 'Paleta CSS insertada');
    }
  });
  zynk.menus.registerEditorAction({ commandId: 'convert', title: 'Convertir color #HEX <-> RGB' });
}`,
      },
    },
    {
      slug: 'zynk.env-secret-guard',
      name: 'Env & Secret Guard',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Detecta API keys o tokens expuestos en el archivo actual y genera .env.example seguro.',
      category: 'commands',
      manifest: {
        id: 'zynk.env-secret-guard',
        name: 'Env & Secret Guard',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Detector de secretos y generador de .env.example.',
        category: 'commands',
        permissions: ['editor:read', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.env-secret-guard',
          name: 'Env & Secret Guard',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Detector de secretos y generador de .env.example.',
          category: 'commands',
          permissions: ['editor:read', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'scan',
    title: 'Security: Buscar API keys expuestas',
    run: () => {
      const f = zynk.editor.getActiveFile();
      if (!f) return;
      const rules = [
        { name: 'Groq Key', re: /gsk_[A-Za-z0-9]{12,}/ },
        { name: 'GitHub PAT', re: /gh[ps]_[A-Za-z0-9]{16,}/ },
        { name: 'Google API Key', re: /AIza[0-9A-Za-z\\-_]{20,}/ },
        { name: 'OpenAI/Secret Key', re: /sk-[A-Za-z0-9\\-_]{16,}/ },
        { name: 'Postgres URI', re: /postgres(?:ql)?:\\/\\/[^\\s'"]+/ }
      ];
      const hits = [];
      f.content.split(/\\r?\\n/).forEach((line, idx) => {
        rules.forEach((r) => {
          if (r.re.test(line)) hits.push('L' + (idx + 1) + ' · ' + r.name);
        });
      });
      zynk.ui.showOutput(
        'Escaneo de secretos · ' + f.name,
        hits.length ? 'Posibles credenciales detectadas:\\n\\n' + hits.join('\\n') : 'Sin credenciales o tokens obvios detectados.'
      );
    }
  });
  zynk.commands.register({
    id: 'env-example',
    title: 'Env: Generar .env.example sin valores',
    run: () => {
      const f = zynk.editor.getActiveFile();
      if (!f) return;
      const out = f.content
        .split(/\\r?\\n/)
        .map((line) => {
          if (!line.trim() || line.trim().startsWith('#')) return line;
          const eq = line.indexOf('=');
          return eq > 0 ? line.slice(0, eq + 1) : line;
        })
        .join('\\n');
      zynk.ui.showOutput('.env.example generado', out);
    }
  });
}`,
      },
    },
    {
      slug: 'zynk.case-text-magic',
      name: 'Case Converter & Line Sorter',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Alterna la selección entre camelCase, snake_case, kebab-case y UPPER_CASE u ordena líneas.',
      category: 'commands',
      manifest: {
        id: 'zynk.case-text-magic',
        name: 'Case Converter & Line Sorter',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Transformaciones rápidas de texto y ordenación de líneas.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.case-text-magic',
          name: 'Case Converter & Line Sorter',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Transformaciones de texto y ordenación de líneas.',
          category: 'commands',
          permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  function cycleCase() {
    const sel = (zynk.editor.getSelection() || '').trim();
    if (!sel) return zynk.ui.showToast('info', 'Selecciona una variable o frase primero');
    const words = sel.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^a-zA-Z0-9]+/).filter(Boolean).map((w) => w.toLowerCase());
    if (!words.length) return;
    let next = words.join('_');
    if (sel.includes('_') && sel === sel.toLowerCase()) {
      next = words.join('-');
    } else if (sel.includes('-')) {
      next = words.join('_').toUpperCase();
    } else if (sel === sel.toUpperCase()) {
      next = words.map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1))).join('');
    }
    zynk.editor.replaceSelection(next);
    zynk.ui.showToast('success', 'Convertido a: ' + next);
  }
  zynk.commands.register({ id: 'toggle-case', title: 'Texto: Cambiar Case (camel/snake/kebab)', run: cycleCase });
  zynk.commands.register({
    id: 'sort-lines',
    title: 'Texto: Ordenar líneas y quitar duplicados',
    run: () => {
      const sel = zynk.editor.getSelection();
      const f = zynk.editor.getActiveFile();
      const raw = sel || (f ? f.content : '');
      if (!raw) return;
      const next = Array.from(new Set(raw.split(/\\r?\\n/))).sort((a, b) => a.localeCompare(b)).join('\\n');
      if (sel) zynk.editor.replaceSelection(next);
      else zynk.editor.setContent(next);
      zynk.ui.showToast('success', 'Líneas ordenadas sin duplicados');
    }
  });
  zynk.menus.registerEditorAction({ commandId: 'toggle-case', title: 'Cambiar Case (camel/snake/kebab)' });
}`,
      },
    },
    {
      slug: 'zynk.import-clean-sort',
      name: 'ES/TS Import Organizer',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Agrupa y ordena imports en TypeScript/JavaScript separando paquetes externos de rutas relativas.',
      category: 'commands',
      manifest: {
        id: 'zynk.import-clean-sort',
        name: 'ES/TS Import Organizer',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Organiza imports al inicio de archivos JS/TS.',
        category: 'commands',
        permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.import-clean-sort',
          name: 'ES/TS Import Organizer',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Organizador de imports JS/TS.',
          category: 'commands',
          permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  function organize() {
    const f = zynk.editor.getActiveFile();
    if (!f) return;
    const lines = f.content.split(/\\r?\\n/);
    const imports = [];
    const rest = [];
    let collecting = true;
    for (const line of lines) {
      if (collecting && (/^\\s*import\\s+/.test(line) || line.trim() === '')) {
        if (line.trim()) imports.push(line.trim());
      } else {
        collecting = false;
        rest.push(line);
      }
    }
    if (!imports.length) return zynk.ui.showToast('info', 'No hay imports al inicio del archivo');
    const unique = Array.from(new Set(imports));
    const ext = unique.filter((l) => !/from\\s+['"]\\./.test(l)).sort();
    const rel = unique.filter((l) => /from\\s+['"]\\./.test(l)).sort();
    const sorted = [...ext, ...rel];
    zynk.editor.setContent(sorted.join('\\n') + '\\n\\n' + rest.join('\\n'));
    zynk.ui.showToast('success', sorted.length + ' imports organizados');
  }
  zynk.commands.register({ id: 'organize', title: 'TS/JS: Organizar imports alfabéticamente', run: organize });
  zynk.menus.registerEditorAction({ commandId: 'organize', title: 'Organizar imports' });
}`,
      },
    },
    {
      slug: 'zynk.http-rest-client',
      name: 'Mini HTTP REST Client',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Ejecuta peticiones GET/POST sobre la URL o JSON seleccionado y muestra la respuesta HTTP.',
      category: 'commands',
      manifest: {
        id: 'zynk.http-rest-client',
        name: 'Mini HTTP REST Client',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Cliente HTTP rápido desde el editor.',
        category: 'commands',
        permissions: ['editor:read', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.http-rest-client',
          name: 'Mini HTTP REST Client',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Cliente HTTP rápido desde el editor.',
          category: 'commands',
          permissions: ['editor:read', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  async function runHttp() {
    const sel = (zynk.editor.getSelection() || '').trim();
    const f = zynk.editor.getActiveFile();
    const raw = sel || (f ? f.content : '');
    const urlMatch = raw.match(/https?:\\/\\/[^\\s'"\`)]+/);
    if (!urlMatch) return zynk.ui.showToast('info', 'Selecciona o escribe una URL https://... en el archivo');
    const url = urlMatch[0];
    const t0 = Date.now();
    try {
      const res = await fetch(url);
      const ms = Date.now() - t0;
      const text = await res.text();
      let body = text;
      try { body = JSON.stringify(JSON.parse(text), null, 2); } catch {}
      zynk.ui.showOutput('HTTP ' + res.status + ' · ' + ms + 'ms · ' + url, body.slice(0, 6000));
    } catch (err) {
      zynk.ui.showToast('error', 'Error HTTP: ' + (err && err.message ? err.message : String(err)));
    }
  }
  zynk.commands.register({ id: 'run-http', title: 'HTTP: Probar URL seleccionada (GET)', run: runHttp });
  zynk.menus.registerEditorAction({ commandId: 'run-http', title: 'Probar petición GET en URL' });
}`,
      },
    },
    {
      slug: 'zynk.code-metrics-pro',
      name: 'Code Metrics & Complexity',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Mide líneas de código efectivas, comentarios, funciones/clases e imports del archivo actual.',
      category: 'commands',
      manifest: {
        id: 'zynk.code-metrics-pro',
        name: 'Code Metrics & Complexity',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Informe de métricas del código activo.',
        category: 'commands',
        permissions: ['editor:read', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.code-metrics-pro',
          name: 'Code Metrics & Complexity',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Informe de métricas del código activo.',
          category: 'commands',
          permissions: ['editor:read', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'metrics',
    title: 'Métricas: Analizar complejidad del archivo',
    run: () => {
      const f = zynk.editor.getActiveFile();
      if (!f) return zynk.ui.showToast('info', 'Abre un archivo primero');
      const lines = f.content.split(/\\r?\\n/);
      const blank = lines.filter((l) => !l.trim()).length;
      const comments = lines.filter((l) => /^\\s*(\\/\\/|\\/\\*|\\*|#|<!--)/.test(l)).length;
      const code = lines.length - blank - comments;
      const imports = lines.filter((l) => /^\\s*(import|use|require)/.test(l)).length;
      const fns = (f.content.match(/\\b(function|fn|def|class|interface)\\b|=>/g) || []).length;
      const report = [
        'Archivo: ' + f.name,
        'Líneas totales: ' + lines.length,
        'Código efectivo: ' + code,
        'Comentarios: ' + comments,
        'En blanco: ' + blank,
        'Imports: ' + imports,
        'Funciones/bloques (~): ' + fns,
        'Peso: ' + (f.content.length / 1024).toFixed(2) + ' KB'
      ].join('\\n');
      zynk.ui.showOutput('Métricas · ' + f.name, report);
    }
  });
}`,
      },
    },
    {
      slug: 'zynk.config-starters',
      name: 'Config Starters (.gitignore / Docker)',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Inserta plantillas listas de .gitignore multi-stack y Dockerfile Node/Vite optimizado.',
      category: 'commands',
      manifest: {
        id: 'zynk.config-starters',
        name: 'Config Starters (.gitignore / Docker)',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Generador de archivos base para producción.',
        category: 'commands',
        permissions: ['editor:write', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.config-starters',
          name: 'Config Starters (.gitignore / Docker)',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Generador de archivos base para producción.',
          category: 'commands',
          permissions: ['editor:write', 'commands:register', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'gitignore',
    title: 'Plantilla: Insertar .gitignore completo',
    run: () => {
      zynk.editor.insertAtCursor('node_modules/\\ndist/\\nbuild/\\ntarget/\\n.env\\n.env.*\\n!.env.example\\n*.log\\n.DS_Store\\n');
      zynk.ui.showToast('success', 'Plantilla .gitignore insertada');
    }
  });
  zynk.commands.register({
    id: 'dockerfile',
    title: 'Plantilla: Insertar Dockerfile Node 22',
    run: () => {
      zynk.editor.insertAtCursor('FROM node:22-alpine\\nWORKDIR /app\\nCOPY package*.json ./\\nRUN npm ci --omit=dev\\nCOPY . .\\nEXPOSE 3000\\nCMD ["npm", "start"]\\n');
      zynk.ui.showToast('success', 'Dockerfile Node insertado');
    }
  });
}`,
      },
    },
    {
      slug: 'zynk.cmake-cpp-helper',
      name: 'CMake & C/C++ Helper',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Configura, compila y ejecuta tests CMake desde Ctrl+K o la barra inferior (requiere cmake en PATH).',
      category: 'commands',
      manifest: {
        id: 'zynk.cmake-cpp-helper',
        name: 'CMake & C/C++ Helper',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Soporte rápido CMake configure / build / ctest y plantillas CMakeLists.txt.',
        category: 'commands',
        permissions: ['workspace:read', 'editor:write', 'commands:register', 'tasks:run', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.cmake-cpp-helper',
          name: 'CMake & C/C++ Helper',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Configura, compila y ejecuta tests CMake.',
          category: 'commands',
          permissions: ['workspace:read', 'editor:write', 'commands:register', 'tasks:run', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'configure',
    title: 'CMake: Configurar (cmake -S . -B build)',
    run: () => zynk.tasks.run('cmake -S . -B build')
  });
  zynk.commands.register({
    id: 'build',
    title: 'CMake: Compilar (cmake --build build)',
    run: () => zynk.tasks.run('cmake --build build')
  });
  zynk.commands.register({
    id: 'test',
    title: 'CMake: Ejecutar tests (ctest)',
    run: () => zynk.tasks.run('ctest --test-dir build --output-on-failure')
  });
  zynk.commands.register({
    id: 'template',
    title: 'CMake: Insertar CMakeLists.txt inicial',
    run: () => {
      zynk.editor.insertAtCursor('cmake_minimum_required(VERSION 3.20)\\nproject(App LANGUAGES CXX)\\nset(CMAKE_CXX_STANDARD 20)\\nadd_executable(app src/main.cpp)\\n');
      zynk.ui.showToast('success', 'CMakeLists.txt insertado');
    }
  });
  zynk.statusBar.setBadge({ label: 'CMake', commandId: 'build', tooltip: 'Compilar proyecto CMake' });
}`,
      },
    },
    {
      slug: 'zynk.android-gradle-helper',
      name: 'Android Gradle & ADB Helper',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Compila APK Debug con Gradle, lista dispositivos ADB y consulta Logcat sin Android Studio pesado.',
      category: 'commands',
      manifest: {
        id: 'zynk.android-gradle-helper',
        name: 'Android Gradle & ADB Helper',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Flujo ligero Android Gradle + ADB para ZynkIDE.',
        category: 'commands',
        permissions: ['workspace:read', 'commands:register', 'tasks:run', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify({
          id: 'zynk.android-gradle-helper',
          name: 'Android Gradle & ADB Helper',
          version: '1.0.0',
          author: 'zynk-team',
          description: 'Gradle assembleDebug, installDebug, adb devices y logcat.',
          category: 'commands',
          permissions: ['workspace:read', 'commands:register', 'tasks:run', 'toast'],
          main: './index.js',
        }, null, 2),
        'index.js': `export function activate(zynk) {
  const isWin = typeof navigator !== 'undefined' && /Win/i.test(navigator.userAgent);
  const gradlew = isWin ? '.\\\\gradlew.bat' : './gradlew';
  zynk.commands.register({
    id: 'assemble-debug',
    title: 'Android: Compilar APK Debug (assembleDebug)',
    run: () => zynk.tasks.run(gradlew + ' assembleDebug')
  });
  zynk.commands.register({
    id: 'install-debug',
    title: 'Android: Instalar APK en móvil/emulador (installDebug)',
    run: () => zynk.tasks.run(gradlew + ' installDebug')
  });
  zynk.commands.register({
    id: 'adb-devices',
    title: 'Android ADB: Dispositivos conectados',
    run: () => zynk.tasks.run('adb devices')
  });
  zynk.commands.register({
    id: 'adb-logcat',
    title: 'Android ADB: Logcat warnings/errors',
    run: () => zynk.tasks.run('adb logcat -d -t 80 *:W')
  });
  zynk.statusBar.setBadge({ label: 'Android/ADB', commandId: 'assemble-debug', tooltip: 'Compilar APK Debug' });
}`,
      },
    },
  ];

  for (const item of official) {
    await pool.query(
      `INSERT INTO marketplace_extensions (slug, name, author_id, author_username, version, description, category, manifest_json, files_json)
       VALUES ($1, $2, NULL, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
       ON CONFLICT (slug) DO UPDATE SET
         name = excluded.name,
         version = excluded.version,
         description = excluded.description,
         category = excluded.category,
         manifest_json = excluded.manifest_json,
         files_json = excluded.files_json,
         updated_at = NOW()
       WHERE marketplace_extensions.author_id IS NULL`,
      [
        item.slug,
        item.name,
        item.author,
        item.version,
        item.description,
        item.category,
        JSON.stringify(item.manifest),
        JSON.stringify(item.files),
      ]
    );
  }
}
