import express from 'express';
import cors from 'cors';
import settings from './core/config.js';
import { setup_logging, logger } from './core/logging.js';
import { db_manager } from './database/connection.js';
import { errorHandlerMiddleware } from './middleware/error_handler.js';
import apiRouter from './api/router.js';

const app = express();
const PORT = process.env.PORT || 8000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use(settings.API_V1_STR, apiRouter);

app.get('/', (req, res) => {
  res.json({
    message: `Welcome to the ${settings.PROJECT_NAME} API.`,
  });
});

app.use(errorHandlerMiddleware);

async function startServer() {
  setup_logging();
  logger.info('Initializing application startup sequence...');

  try {
    await db_manager.connect();
  } catch (e) {
    logger.error(`Startup sequence failed during database connection: ${e.message}`);
    process.exit(1);
  }

  logger.info('Startup sequence complete. Server is ready.');

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = async () => {
    logger.info('Initializing application shutdown sequence...');
    server.close(async () => {
      await db_manager.disconnect();
      logger.info('Shutdown sequence complete.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();
