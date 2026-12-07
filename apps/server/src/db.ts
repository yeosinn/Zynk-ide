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
      slug: 'zynk.todo-scanner',
      name: 'TODO & FIXME Scanner',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Escanea comentarios TODO/FIXME en el proyecto desde Ctrl+K y muestra el resumen.',
      category: 'commands',
      manifest: {
        id: 'zynk.todo-scanner',
        name: 'TODO & FIXME Scanner',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Escanea comentarios TODO/FIXME en el proyecto desde Ctrl+K.',
        category: 'commands',
        permissions: ['workspace:read', 'commands:register', 'toast'],
        main: './index.js',
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.todo-scanner',
            name: 'TODO & FIXME Scanner',
            version: '1.0.0',
            author: 'zynk-team',
            description: 'Escanea comentarios TODO/FIXME en el proyecto desde Ctrl+K.',
            category: 'commands',
            permissions: ['workspace:read', 'commands:register', 'toast'],
            main: './index.js',
          },
          null,
          2
        ),
        'index.js': `export function activate(zynk) {
  zynk.commands.register({
    id: 'zynk.todo-scanner.scan',
    title: 'Ext: Contar líneas y TODOs del archivo activo',
    run: () => {
      const file = zynk.editor.getActiveFile();
      if (!file) {
        zynk.ui.showToast('info', 'Abre un archivo para escanear TODOs');
        return;
      }
      const lines = file.content.split(/\\r?\\n/);
      const todos = lines.filter((l) => /TODO|FIXME/i.test(l)).length;
      zynk.ui.showToast('info', file.name + ': ' + lines.length + ' líneas · ' + todos + ' TODO/FIXME');
    }
  });
}`,
      },
    },
    {
      slug: 'zynk.ts-pro-snippets',
      name: 'TypeScript & Async Snippets',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Snippets productivos de fetch, try/catch async, interfaces y Zod helpers para Monaco.',
      category: 'snippets',
      manifest: {
        id: 'zynk.ts-pro-snippets',
        name: 'TypeScript & Async Snippets',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Snippets de fetch, async try/catch e interfaces.',
        category: 'snippets',
        permissions: ['toast'],
        contributes: { snippets: ['./ts-pro.code-snippets'] },
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.ts-pro-snippets',
            name: 'TypeScript & Async Snippets',
            version: '1.0.0',
            author: 'zynk-team',
            description: 'Snippets productivos de TypeScript para Monaco.',
            category: 'snippets',
            permissions: ['toast'],
            contributes: { snippets: ['./ts-pro.code-snippets'] },
          },
          null,
          2
        ),
        'ts-pro.code-snippets': JSON.stringify(
          {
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
      name: 'Clean Architecture Skill',
      author: 'zynk-team',
      version: '1.0.0',
      description: 'Skill estilo Antigravity para que Zynk Agent aplique código limpio y sin duplicación.',
      category: 'skills',
      manifest: {
        id: 'zynk.architect-skill',
        name: 'Clean Architecture Skill',
        version: '1.0.0',
        author: 'zynk-team',
        description: 'Reglas de ingeniería limpia para Zynk Agent.',
        category: 'skills',
        permissions: ['toast'],
        contributes: { skills: ['./SKILL.md'] },
      },
      files: {
        'zynk-extension.json': JSON.stringify(
          {
            id: 'zynk.architect-skill',
            name: 'Clean Architecture Skill',
            version: '1.0.0',
            author: 'zynk-team',
            description: 'Reglas de ingeniería limpia para Zynk Agent.',
            category: 'skills',
            permissions: ['toast'],
            contributes: { skills: ['./SKILL.md'] },
          },
          null,
          2
        ),
        'SKILL.md': `---\nname: clean-architecture\ndescription: Guía de arquitectura limpia en ZynkIDE\n---\n# Clean Architecture Skill\n\n- Funciones cortas con retornos tempranos.\n- Sin lógica duplicada: extrae helpers reutilizables.\n- Valida entradas en los límites antes de operar.\n`,
      },
    },
  ];

  for (const item of official) {
    await pool.query(
      `INSERT INTO marketplace_extensions (slug, name, author_id, author_username, version, description, category, manifest_json, files_json)
       VALUES ($1, $2, NULL, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
       ON CONFLICT (slug) DO NOTHING`,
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
