import type { FastifyInstance } from 'fastify';
import { pool } from '../db';
import { requireAuth } from '../auth';

export async function registerExtensionsRoutes(app: FastifyInstance) {
  // List / search marketplace extensions
  app.get<{ Querystring: { q?: string; category?: string } }>(
    '/api/extensions',
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });

      const q = (req.query.q ?? '').trim();
      const cat = (req.query.category ?? '').trim();

      const conditions: string[] = [];
      const values: unknown[] = [];

      if (q) {
        values.push(`%${q}%`);
        const idx = values.length;
        conditions.push(`(name ILIKE $${idx} OR slug ILIKE $${idx} OR description ILIKE $${idx} OR author_username ILIKE $${idx})`);
      }

      if (cat && cat !== 'all') {
        values.push(cat);
        conditions.push(`category = $${values.length}`);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT id, slug, name, author_username, version, description, category, manifest_json, downloads, created_at
         FROM marketplace_extensions
         ${where}
         ORDER BY downloads DESC, created_at DESC
         LIMIT 60`,
        values
      );

      return { extensions: rows };
    }
  );

  // Download single extension package (increments downloads)
  app.get<{ Params: { slug: string } }>('/api/extensions/:slug', async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });

    const { rows } = await pool.query(
      `UPDATE marketplace_extensions
       SET downloads = downloads + 1
       WHERE slug = $1
       RETURNING id, slug, name, author_username, version, description, category, manifest_json, files_json, downloads, created_at`,
      [req.params.slug.trim().toLowerCase()]
    );

    if (rows.length === 0) {
      return reply.code(404).send({ error: 'Extensión no encontrada' });
    }

    return { extension: rows[0] };
  });

  // Publish or update a community extension
  app.post<{
    Body: {
      slug: string;
      name: string;
      version?: string;
      description: string;
      category?: string;
      manifest: Record<string, unknown>;
      files: Record<string, string>;
    };
  }>('/api/extensions', { preHandler: requireAuth }, async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });

    const userId = req.authUser!.sub;
    const username = req.authUser!.username;
    const slug = (req.body.slug ?? '').trim().toLowerCase();

    if (!/^[a-z0-9][a-z0-9._-]{2,64}$/.test(slug)) {
      return reply.code(400).send({
        error: 'El ID/slug debe tener 3-65 caracteres (minúsculas, números, punto o guion)',
      });
    }

    const name = (req.body.name ?? '').trim();
    const description = (req.body.description ?? '').trim();
    if (!name || !description || !req.body.files || Object.keys(req.body.files).length === 0) {
      return reply.code(400).send({ error: 'Falta nombre, descripción o archivos del paquete' });
    }

    const serializedFiles = JSON.stringify(req.body.files);
    if (serializedFiles.length > 350_000) {
      return reply.code(413).send({ error: 'El paquete excede el tamaño máximo (350 KB)' });
    }

    // Ensure non-authors cannot overwrite an existing extension slug
    const existing = await pool.query(
      `SELECT author_id, author_username FROM marketplace_extensions WHERE slug = $1`,
      [slug]
    );
    if (
      existing.rows.length > 0 &&
      existing.rows[0].author_id !== userId
    ) {
      return reply
        .code(403)
        .send({ error: `El slug '${slug}' ya pertenece a @${existing.rows[0].author_username}` });
    }

    const { rows } = await pool.query(
      `INSERT INTO marketplace_extensions
         (slug, name, author_id, author_username, version, description, category, manifest_json, files_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
       ON CONFLICT (slug) DO UPDATE SET
         name = excluded.name,
         version = excluded.version,
         description = excluded.description,
         category = excluded.category,
         manifest_json = excluded.manifest_json,
         files_json = excluded.files_json,
         updated_at = NOW()
       RETURNING id, slug, name, author_username, version, description, category, downloads, created_at`,
      [
        slug,
        name.slice(0, 80),
        userId,
        username,
        (req.body.version ?? '1.0.0').slice(0, 24),
        description.slice(0, 280),
        (req.body.category ?? 'commands').slice(0, 32),
        JSON.stringify(req.body.manifest),
        serializedFiles,
      ]
    );

    return reply.code(201).send({ extension: rows[0] });
  });

  // Delete user's own extension
  app.delete<{ Params: { slug: string } }>(
    '/api/extensions/:slug',
    { preHandler: requireAuth },
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });

      const result = await pool.query(
        `DELETE FROM marketplace_extensions WHERE slug = $1 AND author_id = $2`,
        [req.params.slug.trim().toLowerCase(), req.authUser!.sub]
      );

      if ((result.rowCount ?? 0) === 0) {
        return reply.code(404).send({ error: 'No encontrada o sin permisos' });
      }
      return { ok: true };
    }
  );
}
