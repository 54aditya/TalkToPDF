import { stream_rag_answer } from './services/llm_service.js';
import { EMBEDDING_DIMENSION } from './services/embedding_service.js';
import { logger } from './core/logging.js';

// Opt-in deployment check. Never send stored documents to the model.
export async function checkAI(client) {
  try {
    const { collections } = await client.getCollections();
    const target = collections.find(c => /^doc_[a-f0-9]{24}$/i.test(c.name));
    if (target) {
      await client.query(target.name, {
        query: Array(EMBEDDING_DIMENSION).fill(0.01),
        limit: 1, with_payload: false, with_vector: false,
      });
      logger.info('AI check: Qdrant query passed');
    } else logger.warning('AI check: no PDF collection available');
  } catch (e) {
    logger.warning('AI check: Qdrant query failed ' + (e.status || 'unknown'));
  }
  let answer = '';
  let verified = false;
  const chunks = [{ doc_id: 'test', page: 1, text: 'The trial included 42 volunteers.' }];
  for await (const raw of stream_rag_answer('How many volunteers? Use digits.', chunks, {test:'Test.pdf'})) {
    const event = JSON.parse(raw);
    if (event.type === 'token') answer += event.content;
    if (event.type === 'verification') verified = event.data.faithfulness_score != null;
  }
  logger.info('AI check: correct streamed answer=' + answer.includes('42') + ', verification completed=' + verified);
}
