import { Router } from 'express';
import { get_mongodb, get_qdrant } from '../../database/connection.js';
import { logger } from '../../core/logging.js';

const router = Router();

router.get('/health', async (req, res, next) => {
  let mongodb_ok = false;
  let qdrant_ok = false;

  try {
    const db = get_mongodb();
    await db.command({ ping: 1 });
    mongodb_ok = true;
  } catch (e) {
    logger.error(`Healthcheck: MongoDB connection failed: ${e.message}`);
  }

  try {
    const qdrant = get_qdrant();
    await qdrant.getCollections();
    qdrant_ok = true;
  } catch (e) {
    logger.error(`Healthcheck: Qdrant connection failed: ${e.message}`);
  }

  const status = mongodb_ok && qdrant_ok ? 'healthy' : 'unhealthy';

  return res.json({
    status,
    services: {
      api: 'healthy',
      mongodb: mongodb_ok ? 'healthy' : 'unhealthy',
      qdrant: qdrant_ok ? 'healthy' : 'unhealthy',
    },
  });
});

export default router;
