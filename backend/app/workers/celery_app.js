import { Queue } from 'bullmq';
import Redis from 'ioredis';
import settings from '../core/config.js';

export const redisConnection = new Redis(settings.REDIS_URL, {
  maxRetriesPerRequest: null,
});

export const documentQueue = new Queue('document-processing', {
  connection: redisConnection,
});
