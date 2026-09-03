import path from 'path';
import fs from 'fs';
import fileDirName from '../utils/fileDirName.js';

import dotenv from 'dotenv';

const { __dirname } = fileDirName(import.meta.url);
const envPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const rawUploadDir = process.env.UPLOAD_DIR || 'uploads';
const uploadDir = path.isAbsolute(rawUploadDir)
  ? rawUploadDir
  : path.resolve(__dirname, '../../', rawUploadDir);

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

export const settings = {
  PROJECT_NAME: process.env.PROJECT_NAME || 'AI Voice Research Assistant',
  ENV: process.env.ENV || 'development',
  API_V1_STR: process.env.API_V1_STR || '/api/v1',

  SECRET_KEY: process.env.SECRET_KEY || 'change_this_to_a_secure_random_key_for_production_jwt_generation',
  ALGORITHM: process.env.ALGORITHM || 'HS256',
  ACCESS_TOKEN_EXPIRE_MINUTES: parseInt(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || '1440', 10),

  MONGODB_URL: process.env.MONGODB_URL || 'mongodb://localhost:27017',
  MONGODB_DB_NAME: process.env.MONGODB_DB_NAME || 'voice_rag_db',
  QDRANT_URL: process.env.QDRANT_URL || 'http://localhost:6333',
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379/0',

  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',

  STT_MODEL_NAME: process.env.STT_MODEL_NAME || 'base',
  TTS_PROVIDER: process.env.TTS_PROVIDER || 'elevenlabs',
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY || '',
  ELEVENLABS_VOICE_ID: process.env.ELEVENLABS_VOICE_ID || '',

  UPLOAD_DIR: uploadDir,
};

export default settings;
