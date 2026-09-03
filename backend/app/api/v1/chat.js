import { Router } from 'express';
import { NotFoundException, ValidationException } from '../../core/exceptions.js';
import { get_mongodb, get_qdrant } from '../../database/connection.js';
import { DocumentRepository } from '../../database/repository.js';
import { embed_query } from '../../services/embedding_service.js';
import { search_similar_chunks } from '../../services/qdrant_service.js';
import { stream_rag_answer } from '../../services/llm_service.js';
import { logger } from '../../core/logging.js';

const router = Router();

router.post('/query', async (req, res, next) => {
  try {
    const { query, document_ids, top_k = 5 } = req.body;

    if (!document_ids || !Array.isArray(document_ids) || document_ids.length === 0) {
      return res.status(400).json({ detail: 'At least one document_id must be provided.' });
    }

    const db = get_mongodb();
    const qdrant = get_qdrant();
    const repo = new DocumentRepository(db);
    const docFilenames = {};

    for (const doc_id of document_ids) {
      const doc = await repo.get_by_id(doc_id);
      if (!doc) {
        throw new NotFoundException(`Document ${doc_id} not found.`);
      }
      if (doc.status !== 'processed') {
        return res.status(422).json({
          detail: `Document '${doc.filename}' is not yet processed (status: ${doc.status}). Please wait.`,
        });
      }
      docFilenames[doc_id] = doc.filename;
    }

    logger.info(`Embedding query: '${query ? query.slice(0, 80) : ''}...'`);
    let queryVector;
    try {
      queryVector = await embed_query(query);
    } catch (e) {
      return res.status(502).json({ detail: `Embedding service unavailable: ${e.message}` });
    }

    const retrievedChunks = await search_similar_chunks(
      qdrant,
      document_ids,
      queryVector,
      top_k
    );

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    if (!retrievedChunks || retrievedChunks.length === 0) {
      res.write(
        `data: ${JSON.stringify({ type: 'token', content: 'No relevant content found in the selected documents.' })}\n\n`
      );
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      return res.end();
    }

    const citations = retrievedChunks.map((chunk) => ({
      doc_id: chunk.doc_id,
      filename: docFilenames[chunk.doc_id] || 'Unknown',
      page: chunk.page,
      snippet: chunk.text ? chunk.text.slice(0, 300) : '',
      score: Number(chunk.score.toFixed(4)),
    }));

    res.write(`data: ${JSON.stringify({ type: 'citations', data: citations })}\n\n`);

    for await (const ssePayload of stream_rag_answer(query, retrievedChunks, docFilenames)) {
      res.write(`data: ${ssePayload}\n\n`);
    }

    return res.end();
  } catch (err) {
    next(err);
  }
});

router.get('/context/:document_id', async (req, res, next) => {
  try {
    const { document_id } = req.params;
    const db = get_mongodb();
    const repo = new DocumentRepository(db);
    const doc = await repo.get_by_id(document_id);
    if (!doc) {
      throw new NotFoundException(`Document ${document_id} not found.`);
    }
    return res.json({
      _id: doc._id,
      filename: doc.filename,
      page_count: doc.page_count,
      summary: doc.summary,
      status: doc.status,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
