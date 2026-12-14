import { MongoClient } from 'mongodb';
import { createQdrantClient } from '../services/qdrant_service.js';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';

class DatabaseManager {
  constructor() {
    this.mongoClient = null;
    this.mongoDb = null;
    this.qdrantClient = null;
  }

  async connect() {
    logger.info('Connecting to MongoDB...');
    try {
      this.mongoClient = new MongoClient(settings.MONGODB_URL);
      await this.mongoClient.connect();
      this.mongoDb = this.mongoClient.db(settings.MONGODB_DB_NAME);
      await this.mongoDb.command({ ping: 1 });
      logger.info('Successfully connected to MongoDB.');
    } catch (e) {
      logger.critical(`Failed to connect to MongoDB: ${e.message}`);
      throw e;
    }

    logger.info('Connecting to Qdrant...');
    try {
      this.qdrantClient = createQdrantClient();
      await this.qdrantClient.getCollections();
      logger.info('Successfully connected to Qdrant.');
    } catch (e) {
      logger.critical(`Failed to connect to Qdrant: ${e.message}`);
      throw e;
    }
  }

  async disconnect() {
    if (this.mongoClient) {
      logger.info('Closing MongoDB connection...');
      await this.mongoClient.close();
      logger.info('MongoDB connection closed.');
    }
    if (this.qdrantClient) {
      logger.info('Closing Qdrant connection...');
      this.qdrantClient = null;
      logger.info('Qdrant connection closed.');
    }
  }
}

export const db_manager = new DatabaseManager();

export const get_mongodb = () => {
  if (!db_manager.mongoDb) {
    throw new Error('Database connection not initialized.');
  }
  return db_manager.mongoDb;
};

export const get_qdrant = () => {
  if (!db_manager.qdrantClient) {
    throw new Error('Qdrant connection not initialized.');
  }
  return db_manager.qdrantClient;
};
