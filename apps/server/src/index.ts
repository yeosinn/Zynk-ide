import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { initDatabase, pool } from './db';
import { registerAuthRoutes } from './routes/auth.routes';
import { registerSocialRoutes } from './routes/social.routes';
import { registerExtensionsRoutes } from './routes/extensions.routes';
import { registerRealtimeRoutes } from './realtime';

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:1420';

async function bootstrap() {
  const app = Fastify({
    logger: true,
    trustProxy: true,
  });

  await app.register(cors, {
    origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
  });

  await app.register(websocket);

  app.get('/api/health', async (_req, reply) => {
    let dbStatus = 'unconfigured';
    if (pool) {
      try {
        await pool.query('SELECT 1');
        dbStatus = 'connected';
      } catch {
        dbStatus = 'error';
        return reply.code(503).send({ status: 'degraded', service: 'zynkide-api', db: dbStatus });
      }
    }
    return {
      status: 'ok',
      service: 'zynkide-api',
      db: dbStatus,
      timestamp: new Date().toISOString(),
    };
  });

  await registerAuthRoutes(app);
  await registerSocialRoutes(app);
  await registerExtensionsRoutes(app);
  await registerRealtimeRoutes(app);

  if (pool) {
    await initDatabase();
    app.log.info('PostgreSQL schema initialized');
  } else {
    app.log.warn('DATABASE_URL not set; running without PostgreSQL persistence');
  }

  try {
    await app.listen({ port: PORT, host: HOST });
    app.log.info(`ZynkIDE API listening on http://${HOST}:${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

bootstrap();
