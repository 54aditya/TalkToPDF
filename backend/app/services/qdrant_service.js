import { QdrantClient } from '@qdrant/js-client-rest';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';
import { EMBEDDING_DIMENSION } from './embedding_service.js';

export function createQdrantClient() {
  return new QdrantClient({ url: settings.QDRANT_URL, apiKey: process.env.QDRANT_API_KEY || undefined });
}

export function collection_name(doc_id) {
  return `doc_${doc_id}`;
}

export async function create_collection(doc_id) {
  const client = createQdrantClient();
  const name = collection_name(doc_id);
  try {
    const res = await client.getCollections();
    const existing = res.collections.map((c) => c.name);
    if (!existing.includes(name)) {
      await client.createCollection(name, {
        vectors: {
          size: EMBEDDING_DIMENSION,
          distance: 'Cosine',
        },
      });
      logger.info(`Created Qdrant collection: ${name}`);
    } else {
      logger.info(`Qdrant collection already exists: ${name}`);
    }
  } catch (e) {
    logger.error(`Failed to create collection ${name}: ${e.message}`);
    throw e;
  }
}

export async function upsert_chunks(doc_id, chunk_texts, embeddings, pages) {
  const client = createQdrantClient();
  const name = collection_name(doc_id);
  try {
    const points = chunk_texts.map((text, i) => ({
      id: i,
      vector: embeddings[i],
      payload: {
        doc_id,
        text,
        page: pages[i],
      },
    }));

    if (points.length === 0) {
      logger.warning(`No points to upsert for document ${doc_id}`);
      return;
    }

    await client.upsert(name, { points });
    logger.info(`Upserted ${points.length} vectors into collection ${name}`);
  } catch (e) {
    logger.error(`Failed to upsert chunks into ${name}: ${e.message}`);
    throw e;
  }
}

export async function delete_collection(doc_id) {
  const client = createQdrantClient();
  const name = collection_name(doc_id);
  try {
    const res = await client.getCollections();
    const existing = res.collections.map((c) => c.name);
    if (existing.includes(name)) {
      await client.deleteCollection(name);
      logger.info(`Deleted Qdrant collection: ${name}`);
    } else {
      logger.warning(`Qdrant collection ${name} not found; skipping delete`);
    }
  } catch (e) {
    logger.error(`Failed to delete collection ${name}: ${e.message}`);
    throw e;
  }
}

export async function search_similar_chunks(qdrant_client, doc_ids, query_vector, top_k = 5) {
  const client = qdrant_client || createQdrantClient();
  const results = [];

  for (const doc_id of doc_ids) {
    const name = collection_name(doc_id);
    try {
      const searchRes = await client.query(name, {
        query: query_vector,
        limit: top_k,
        with_payload: true,
      });

      const points = searchRes.points || (Array.isArray(searchRes) ? searchRes : []);
      for (const point of points) {
        results.push({
          score: point.score,
          text: point.payload ? point.payload.text || '' : '',
          page: point.payload ? point.payload.page || 0 : 0,
          doc_id,
        });
      }
    } catch (e) {
      if ([401, 403].includes(e.status)) throw e;
      logger.warning(`Qdrant search failed for collection ${name}: ${e.message}`);
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, top_k);
}
