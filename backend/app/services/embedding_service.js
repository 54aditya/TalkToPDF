import { GoogleGenerativeAI, TaskType } from '@google/generative-ai';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';

export const EMBEDDING_DIMENSION = 768;
export const EMBEDDING_MODEL = 'gemini-embedding-001';
const _BATCH_SIZE = 100;

function getGenerativeModel() {
  const genAI = new GoogleGenerativeAI(settings.GEMINI_API_KEY);
  return genAI.getGenerativeModel({ model: EMBEDDING_MODEL });
}

export async function embed_texts(texts, taskTypeStr = 'RETRIEVAL_DOCUMENT') {
  if (!texts || texts.length === 0) return [];

  const model = getGenerativeModel();
  const allEmbeddings = [];
  const taskTypeMap = {
    RETRIEVAL_DOCUMENT: TaskType.RETRIEVAL_DOCUMENT,
    RETRIEVAL_QUERY: TaskType.RETRIEVAL_QUERY,
  };
  const taskType = taskTypeMap[taskTypeStr] || TaskType.RETRIEVAL_DOCUMENT;

  for (let i = 0; i < texts.length; i += _BATCH_SIZE) {
    const batch = texts.slice(i, i + _BATCH_SIZE);
    let retries = 6;
    let delay = 2000;
    let success = false;

    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const results = await Promise.all(
          batch.map((text) =>
            model.embedContent({
              content: { parts: [{ text }] },
              taskType,
              outputDimensionality: EMBEDDING_DIMENSION,
            })
          )
        );
        for (const res of results) {
          allEmbeddings.push(res.embedding.values);
        }
        success = true;
        break;
      } catch (e) {
        const errMsg = (e.message || '').toLowerCase();
        if (
          errMsg.includes('429') ||
          errMsg.includes('quota') ||
          errMsg.includes('resource') ||
          errMsg.includes('exhausted')
        ) {
          logger.warning(
            `Gemini Rate Limit hit. Retrying in ${delay / 1000}s... (Attempt ${attempt + 1}/${retries})`
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2;
        } else {
          logger.error(`Gemini embedding API call failed: ${e.message}`);
          throw new Error(`Embedding generation failed: ${e.message}`);
        }
      }
    }

    if (!success) {
      logger.error(`Gemini embedding rate limit retries exhausted for batch ${i / _BATCH_SIZE}`);
      throw new Error('Embedding generation failed: Rate limit retry attempts exhausted.');
    }
  }

  logger.info(`Successfully generated ${allEmbeddings.length} embeddings`);
  return allEmbeddings;
}

export async function embed_query(query) {
  const result = await embed_texts([query], 'RETRIEVAL_QUERY');
  return result[0];
}
