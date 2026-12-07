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
