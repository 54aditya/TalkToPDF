import express from 'express';
import cors from 'cors';
import settings from './core/config.js';
import { setup_logging, logger } from './core/logging.js';
import { db_manager } from './database/connection.js';
import { errorHandlerMiddleware } from './middleware/error_handler.js';
import { fileURLToPath } from 'node:url';

const hosted = process.env.RENDER === 'true';
const dist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));

const app = express();
const PORT = process.env.PORT || 8000;

let dbReady = false;
let worker;

setup_logging();

if (!hosted) app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.get('/health', (_, res) => {
  res.status(200).json({ status: 'ok', dbReady });
});

async function startServer() {
  if (hosted) {
    const required = ['MONGODB_URL','QDRANT_URL','QDRANT_API_KEY','REDIS_URL','GEMINI_API_KEY','SECRET_KEY'];
    const missing = required.filter(key => !process.env[key]?.trim());
    if (missing.length || settings.SECRET_KEY.length < 32 || !settings.QDRANT_URL.startsWith('https://')) {
      console.warn('Setup pending. Check secret length, HTTPS and missing variables:', missing);
      app.get('/', (_, res) => res.send('TalkToPDF setup pending. The API is offline.'));
      app.use((_, res) => res.status(503).json({ error: 'Setup pending' }));
      app.listen(PORT, '0.0.0.0');
      return;
    }
  }

  const { default: apiRouter } = await import('./api/router.js');
  app.use(settings.API_V1_STR, apiRouter);

  if (hosted) {
    app.use('/api', (_, res) => res.sendStatus(404));
    app.use(express.static(dist));
    app.get('*', (_, res) => res.sendFile('index.html', { root: dist }));
  } else {
    app.get('/', (_, res) => res.json({ message: 'Welcome to the ' + settings.PROJECT_NAME + ' API.' }));
  }

  app.use(errorHandlerMiddleware);

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Server running on http://0.0.0.0:${PORT}`);
  });

  try {
    logger.info('Connecting to databases...');
    await db_manager.connect();
    dbReady = true;
    logger.info('Databases connected.');

    if (hosted) {
      try {
        const { startWorker } = await import('./workers/tasks.js');
        worker = startWorker();
        logger.info('Worker started.');
      } catch (we) {
        logger.error(`Worker failed to start: ${we.message}`);
      }
    }

    if (process.env.RUN_AI_CHECK === 'true') {
      import('./check_ai.js').then(({ checkAI }) => checkAI(db_manager.qdrantClient))
        .catch(() => logger.warning('AI diagnostics could not finish'));
    }
  } catch (e) {
    logger.error(`Database connection failed: ${e.message}`);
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
