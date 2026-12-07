import type { FastifyInstance } from 'fastify';
import { pool } from '../db';
import {
  generateFriendCode,
  hashPassword,
  requireAuth,
  signTokens,
  verifyPassword,
  verifyRefreshToken,
} from '../auth';

export async function registerAuthRoutes(app: FastifyInstance) {
  app.post<{
    Body: { username?: string; email?: string; password?: string; displayName?: string };
  }>('/api/auth/register', async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });

    const username = req.body.username?.trim().toLowerCase() ?? '';
    const email = req.body.email?.trim().toLowerCase() ?? '';
    const password = req.body.password ?? '';
    const displayName = req.body.displayName?.trim() || username;

    if (!/^[a-z0-9_-]{3,24}$/.test(username)) {
      return reply
        .code(400)
        .send({ error: 'Username inválido (3-24 caracteres: a-z, 0-9, _ o -)' });
    }
    if (!email.includes('@')) {
      return reply.code(400).send({ error: 'Email inválido' });
    }
    if (password.length < 6) {
      return reply.code(400).send({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const passwordHash = hashPassword(password);
    const friendCode = generateFriendCode();

    try {
      const { rows } = await pool.query(
        `INSERT INTO users (username, email, password_hash, display_name, friend_code)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, username, email, display_name, friend_code, xp, current_streak`,
        [username, email, passwordHash, displayName, friendCode]
      );
      const user = rows[0];
      const tokens = signTokens({ sub: user.id, username: user.username });
      return reply.code(201).send({ user, ...tokens });
    } catch (err: any) {
      if (err?.code === '23505') {
        return reply.code(409).send({ error: 'Usuario o email ya registrado' });
      }
      throw err;
    }
  });

  app.post<{ Body: { login?: string; password?: string } }>(
    '/api/auth/login',
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
      const login = req.body.login?.trim().toLowerCase() ?? '';
      const password = req.body.password ?? '';

      const { rows } = await pool.query(
        `SELECT id, username, email, password_hash, display_name, friend_code, xp, current_streak
         FROM users WHERE username = $1 OR email = $1 LIMIT 1`,
        [login]
      );
      const user = rows[0];
      if (!user || !verifyPassword(password, user.password_hash)) {
        return reply.code(401).send({ error: 'Credenciales incorrectas' });
      }

      const { password_hash: _, ...safeUser } = user;
      const tokens = signTokens({ sub: user.id, username: user.username });
      return { user: safeUser, ...tokens };
    }
  );

  app.post<{ Body: { refreshToken?: string } }>('/api/auth/refresh', async (req, reply) => {
    const token = req.body.refreshToken;
    if (!token) return reply.code(400).send({ error: 'refreshToken requerido' });
    try {
      const payload = verifyRefreshToken(token);
      return signTokens({ sub: payload.sub, username: payload.username });
    } catch {
      return reply.code(401).send({ error: 'Refresh token inválido' });
    }
  });

  app.get('/api/me', { preHandler: requireAuth }, async (req, reply) => {
    if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
    const { rows } = await pool.query(
      `SELECT id, username, email, display_name, friend_code, xp, current_streak, created_at
       FROM users WHERE id = $1`,
      [req.authUser!.sub]
    );
    if (!rows[0]) return reply.code(404).send({ error: 'Usuario no encontrado' });
    return { user: rows[0] };
  });

  app.patch<{ Body: { displayName?: string } }>(
    '/api/me',
    { preHandler: requireAuth },
    async (req, reply) => {
      if (!pool) return reply.code(503).send({ error: 'Base de datos no disponible' });
      const displayName = req.body.displayName?.trim();
      if (!displayName || displayName.length > 32) {
        return reply.code(400).send({ error: 'Nombre inválido' });
      }
      const { rows } = await pool.query(
        `UPDATE users SET display_name = $1 WHERE id = $2
         RETURNING id, username, email, display_name, friend_code, xp, current_streak`,
        [displayName, req.authUser!.sub]
      );
      return { user: rows[0] };
    }
  );
}
