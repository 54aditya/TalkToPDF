import express from 'express';
import cors from 'cors';
import settings from './core/config.js';
import { setup_logging, logger } from './core/logging.js';
import { errorHandlerMiddleware } from './middleware/error_handler.js';
const hosted = process.env.RENDER === 'true';
const frontendOrigin = 'https://talktopdf-54aditya.vercel.app';

const app = express();
const PORT = process.env.PORT || 8000;

if (!hosted) app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

async function startServer() {
  let server;
  if (hosted) {
    // Serve resume links as soon as the port opens, even during API startup.
    app.get('*', (req, res, next) => {
      if (/^\/api(?:\/|$)/i.test(req.path)) return next();
      res.set('Cache-Control', 'private, max-age=86400');
      res.redirect(302, frontendOrigin + req.originalUrl);
    });
    const required = ['MONGODB_URL','QDRANT_URL','QDRANT_API_KEY','REDIS_URL','GEMINI_API_KEY','SECRET_KEY'];
    const missing = required.filter(key => !process.env[key]?.trim());
    if (missing.length || settings.SECRET_KEY.length < 32 || !settings.QDRANT_URL.startsWith('https://')) {
      console.warn('Setup pending. Check secret length, HTTPS and missing variables:', missing);
      app.use((_, res) => res.status(503).json({error:'Setup pending'}));
      app.listen(PORT, '0.0.0.0');
      return;
    }
  }
  let markReady;
  if (hosted) {
    let started = false;
    const ready = new Promise(resolve => {
      markReady = () => {
        started = true;
        resolve();
      };
    });
    app.use((req, res, next) => {
      if (started) return next();
      const timeout = setTimeout(() => {
        res.set('Retry-After', '5').status(503).json({ message: 'API starting. Please retry.' });
      }, 25000);
      res.once('close', () => clearTimeout(timeout));
      ready.then(() => {
        clearTimeout(timeout);
        if (!res.destroyed && !res.headersSent) next();
      });
    });
    server = app.listen(PORT, '0.0.0.0');
  }
  const { db_manager } = await import('./database/connection.js');
  const { default: apiRouter } = await import('./api/router.js');
  app.use(settings.API_V1_STR, apiRouter);
  if (hosted) {
    app.use('/api', (_,res) => res.sendStatus(404));
  } else {
    app.get('/', (_, res) => res.json({message: 'Welcome to the ' + settings.PROJECT_NAME + ' API.'}));
  }
  app.use(errorHandlerMiddleware);
  let worker;
  setup_logging();
  logger.info('Initializing application startup sequence...');

  try {
    await db_manager.connect();
    if (hosted) {
      const { startWorker } = await import('./workers/tasks.js');
      worker = startWorker();
    }
  } catch (e) {
    logger.error(`Startup sequence failed during database connection: ${e.message}`);
    process.exit(1);
  }

  logger.info('Startup sequence complete. Server is ready.');

  markReady?.();
  server ??= app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Server running on http://0.0.0.0:${PORT}`);
  });

  if (process.env.RUN_AI_CHECK === 'true') {
    import('./check_ai.js').then(({ checkAI }) => checkAI(db_manager.qdrantClient))
      .catch(() => logger.warning('AI diagnostics could not finish'));
  }

  const shutdown = async () => {
    logger.info('Initializing application shutdown sequence...');
    server.close(async () => {
      await worker?.close();
      await db_manager.disconnect();
      logger.info('Shutdown sequence complete.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();
