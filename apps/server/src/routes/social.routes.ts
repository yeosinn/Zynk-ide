import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { pool } from '../db';
import { requireAuth } from '../auth';

const ACHIEVEMENT_CATALOG = [
  { key: 'first_mission', name: 'Primer Paso', description: 'Completa tu primera misión' },
  { key: 'bug_hunter', name: 'Caza-Bugs', description: 'Resuelve un reto Bug Hunt' },
  { key: 'bot_builder', name: 'Bot Architect', description: 'Completa una misión de Bots' },
  { key: 'five_missions', name: 'En Racha', description: 'Completa 5 misiones distintas' },
  { key: 'first_snapshot', name: 'Código Abierto', description: 'Comparte tu primer snapshot' },
];

async function unlockAchievement(userId: string, key: string) {
  if (!pool) return;
  await pool.query(
    `INSERT INTO user_achievements (user_id, achievement_key)
     VALUES ($1, $2) ON CONFLICT (user_id, achievement_key) DO NOTHING`,
    [userId, key]
  );
}

export async function registerSocialRoutes(app: FastifyInstance) {
  // Sync local progress & unlock verified achievements
  app.post<{
    Body: {
      completions: { missionId: string; bestCode: string; isPublic?: boolean }[];
    };
  }>('/api/sync/progress', { preHandler: requireAuth }, async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
    const userId = req.authUser!.sub;
    const completions = Array.isArray(req.body.completions) ? req.body.completions : [];

    for (const item of completions.slice(0, 100)) {
      if (!item.missionId || typeof item.bestCode !== 'string') continue;
      await pool.query(
        `INSERT INTO mission_completions (user_id, mission_id, best_code, is_public_to_friends)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, mission_id) DO UPDATE SET
           best_code = excluded.best_code,
           is_public_to_friends = excluded.is_public_to_friends`,
        [userId, item.missionId, item.bestCode.slice(0, 50_000), item.isPublic ?? true]
      );

      if (item.missionId.includes('bug')) {
        await unlockAchievement(userId, 'bug_hunter');
      }
      if (item.missionId.startsWith('bot-')) {
        await unlockAchievement(userId, 'bot_builder');
      }
    }

    const { rows: countRows } = await pool.query(
      `SELECT COUNT(*)::int AS total FROM mission_completions WHERE user_id = $1`,
      [userId]
    );
    const totalCompleted: number = countRows[0]?.total ?? 0;

    if (totalCompleted >= 1) await unlockAchievement(userId, 'first_mission');
    if (totalCompleted >= 5) await unlockAchievement(userId, 'five_missions');

    await pool.query(
      `UPDATE users SET xp = GREATEST(xp, $1), last_activity_date = CURRENT_DATE WHERE id = $2`,
      [totalCompleted * 100, userId]
    );

    const { rows: achRows } = await pool.query(
      `SELECT achievement_key, unlocked_at FROM user_achievements WHERE user_id = $1`,
      [userId]
    );

    return { totalCompleted, achievements: achRows };
  });

  app.get('/api/achievements', { preHandler: requireAuth }, async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
    const { rows } = await pool.query(
      `SELECT achievement_key, unlocked_at FROM user_achievements WHERE user_id = $1`,
      [req.authUser!.sub]
    );
    const unlockedMap = new Map(rows.map((r) => [r.achievement_key, r.unlocked_at]));
    return {
      achievements: ACHIEVEMENT_CATALOG.map((item) => ({
        ...item,
        unlocked: unlockedMap.has(item.key),
        unlockedAt: unlockedMap.get(item.key) ?? null,
      })),
    };
  });

  // Friends
  app.get('/api/friends', { preHandler: requireAuth }, async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
    const userId = req.authUser!.sub;
    const { rows } = await pool.query(
      `SELECT
         f.id AS friendship_id,
         f.status,
         f.user_id AS requester_id,
         u.id AS friend_user_id,
         u.username,
         u.display_name,
         u.friend_code,
         u.xp,
         u.current_streak
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.user_id = $1 THEN f.friend_id ELSE f.user_id END
       WHERE f.user_id = $1 OR f.friend_id = $1
       ORDER BY f.updated_at DESC`,
      [userId]
    );
    return { friends: rows };
  });

  app.post<{ Body: { query?: string } }>(
    '/api/friends/request',
    { preHandler: requireAuth },
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
      const userId = req.authUser!.sub;
      const query = req.body.query?.trim() ?? '';
      if (!query) return reply.code(400).send({ error: 'Indica @username o código ZYNK-XXXX' });

      const cleanUser = query.replace(/^@/, '').toLowerCase();
      const { rows: targetRows } = await pool.query(
        `SELECT id, username, display_name FROM users
         WHERE LOWER(username) = $1 OR UPPER(friend_code) = UPPER($2) LIMIT 1`,
        [cleanUser, query]
      );
      const target = targetRows[0];
      if (!target) return reply.code(404).send({ error: 'Usuario no encontrado' });
      if (target.id === userId) {
        return reply.code(400).send({ error: 'No puedes agregarte a ti mismo' });
      }

      const { rows: existing } = await pool.query(
        `SELECT id FROM friendships
         WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)`,
        [userId, target.id]
      );
      if (existing[0]) {
        return reply.code(409).send({ error: 'Ya existe una solicitud o amistad' });
      }

      const { rows } = await pool.query(
        `INSERT INTO friendships (user_id, friend_id, status) VALUES ($1, $2, 'pending') RETURNING id`,
        [userId, target.id]
      );
      return reply.code(201).send({ friendshipId: rows[0].id, target });
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/friends/:id/accept',
    { preHandler: requireAuth },
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
      const { rowCount } = await pool.query(
        `UPDATE friendships SET status = 'accepted', updated_at = NOW()
         WHERE id = $1 AND friend_id = $2 AND status = 'pending'`,
        [req.params.id, req.authUser!.sub]
      );
      if (!rowCount) return reply.code(404).send({ error: 'Solicitud no encontrada' });
      return { ok: true };
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/friends/:id',
    { preHandler: requireAuth },
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
      await pool.query(
        `DELETE FROM friendships WHERE id = $1 AND (user_id = $2 OR friend_id = $2)`,
        [req.params.id, req.authUser!.sub]
      );
      return { ok: true };
    }
  );

  // Code Snapshots (max 500KB)
  app.post<{
    Body: {
      title?: string;
      missionId?: string;
      files?: { name: string; content: string }[];
    };
  }>('/api/snippets', { preHandler: requireAuth }, async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
    const title = req.body.title?.trim() || 'Snippet compartido';
    const files = Array.isArray(req.body.files) ? req.body.files : [];
    const serialized = JSON.stringify(files);
    if (files.length === 0 || serialized.length > 500_000) {
      return reply.code(400).send({ error: 'Archivos inválidos o superiores a 500 KB' });
    }

    const slug = crypto.randomBytes(4).toString('hex');
    const { rows } = await pool.query(
      `INSERT INTO shared_snippets (slug, author_id, title, mission_id, files_json)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, slug, title, mission_id, created_at`,
      [slug, req.authUser!.sub, title, req.body.missionId ?? null, serialized]
    );
    await unlockAchievement(req.authUser!.sub, 'first_snapshot');
    return reply.code(201).send({ snippet: rows[0] });
  });

  app.get('/api/snippets/feed', { preHandler: requireAuth }, async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
    const userId = req.authUser!.sub;
    const { rows } = await pool.query(
      `SELECT s.slug, s.title, s.mission_id, s.created_at, u.username, u.display_name
       FROM shared_snippets s
       JOIN users u ON u.id = s.author_id
       WHERE s.author_id = $1
          OR s.author_id IN (
            SELECT CASE WHEN f.user_id = $1 THEN f.friend_id ELSE f.user_id END
            FROM friendships f WHERE f.status = 'accepted' AND (f.user_id = $1 OR f.friend_id = $1)
          )
       ORDER BY s.created_at DESC LIMIT 20`,
      [userId]
    );
    return { snippets: rows };
  });

  app.get<{ Params: { slug: string } }>('/api/snippets/:slug', async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
    const { rows } = await pool.query(
      `UPDATE shared_snippets SET views = views + 1
       WHERE slug = $1
       RETURNING slug, title, mission_id, files_json, views, created_at, author_id`,
      [req.params.slug]
    );
    if (!rows[0]) return reply.code(404).send({ error: 'Snapshot no encontrado' });

    const { rows: authorRows } = await pool.query(
      `SELECT username, display_name FROM users WHERE id = $1`,
      [rows[0].author_id]
    );
    return { snippet: { ...rows[0], author: authorRows[0] ?? null } };
  });

  // Compare solutions (only after requester completed the mission)
  app.get<{ Params: { id: string } }>(
    '/api/missions/:id/friend-solutions',
    { preHandler: requireAuth },
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
      const userId = req.authUser!.sub;
      const missionId = req.params.id;

      const { rows: own } = await pool.query(
        `SELECT id FROM mission_completions WHERE user_id = $1 AND mission_id = $2`,
        [userId, missionId]
      );
      if (!own[0]) {
        return reply
          .code(403)
          .send({ error: 'Completa primero esta misión para ver soluciones de tus amigos' });
      }

      const { rows } = await pool.query(
        `SELECT u.username, u.display_name, mc.best_code, mc.completed_at
         FROM mission_completions mc
         JOIN users u ON u.id = mc.user_id
         WHERE mc.mission_id = $1
           AND mc.is_public_to_friends = TRUE
           AND mc.user_id IN (
             SELECT CASE WHEN f.user_id = $2 THEN f.friend_id ELSE f.user_id END
             FROM friendships f WHERE f.status = 'accepted' AND (f.user_id = $2 OR f.friend_id = $2)
           )
         ORDER BY mc.completed_at DESC LIMIT 15`,
        [missionId, userId]
      );
      return { solutions: rows };
    }
  );
}
