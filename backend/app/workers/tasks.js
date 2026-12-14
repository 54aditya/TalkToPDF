import { Worker } from 'bullmq';
import { MongoClient, ObjectId } from 'mongodb';
import { GoogleGenerativeAI } from '@google/generative-ai';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';
import { redisConnection } from './celery_app.js';
import { extract_text_from_pdf, chunk_pages } from '../services/pdf_service.js';
import { embed_texts } from '../services/embedding_service.js';
import { create_collection, upsert_chunks } from '../services/qdrant_service.js';

async function generateSummary(pagesText) {
  try {
    const excerpt = pagesText.slice(0, 8000);
    const genAI = new GoogleGenerativeAI(settings.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: settings.GEMINI_MODEL });
    const response = await model.generateContent(
      `Write a concise 3-sentence academic summary of the following research paper excerpt:\n\n${excerpt}`
    );
    return response.response.text().trim();
  } catch (e) {
    logger.warning(`Summary generation failed: ${e.message}`);
    return 'Summary not available.';
  }
}

export async function process_document_task(docId) {
  logger.info(`Starting background processing for document: ${docId}`);

  const client = new MongoClient(settings.MONGODB_URL);
  await client.connect();
  const db = client.db(settings.MONGODB_DB_NAME);
  const collection = db.collection('documents');

  try {
    const doc = await collection.findOne({ _id: new ObjectId(docId) });
    if (!doc) {
      logger.error(`Document ${docId} not found in MongoDB; aborting task.`);
      return `Aborted: document ${docId} not found.`;
    }

    await collection.updateOne(
      { _id: new ObjectId(docId) },
      { $set: { status: 'processing' } }
    );
    logger.info(`Document ${docId} status → 'processing'`);

    const storagePath = doc.storage_path;
    const { pages, page_count } = await extract_text_from_pdf(storagePath);
    if (!pages || pages.length === 0) {
      throw new Error('No readable text found in the PDF.');
    }

    const chunks = chunk_pages(pages, 800, 100);
    const chunkTexts = chunks.map((c) => c.text);
    const chunkPagesList = chunks.map((c) => c.page);

    logger.info(`Generating embeddings for ${chunks.length} chunks...`);
    const embeddings = await embed_texts(chunkTexts, 'RETRIEVAL_DOCUMENT');

    await create_collection(docId);
    await upsert_chunks(docId, chunkTexts, embeddings, chunkPagesList);

    const fullText = pages.map(([_, text]) => text).join(' ');
    const summary = await generateSummary(fullText);

    await collection.updateOne(
      { _id: new ObjectId(docId) },
      {
        $set: {
          status: 'processed',
          page_count,
          summary,
        },
      }
    );

    logger.info(`Document ${docId} successfully processed: ${page_count} pages, ${chunks.length} chunks.`);
    return `Successfully processed document ${docId}`;
  } catch (e) {
    logger.error(`Error processing document ${docId}: ${e.message}`, e.stack);
    await collection.updateOne(
      { _id: new ObjectId(docId) },
      { $set: { status: 'failed' } }
    );
    throw e;
  } finally {
    await client.close();
  }
}

export function startWorker() {
  logger.info('Starting BullMQ Document Processing Worker...');
  const worker = new Worker(
    'document-processing',
    async (job) => {
      const { doc_id } = job.data;
      await process_document_task(doc_id);
    },
    { connection: redisConnection }
  );

  worker.on('completed', (job) => {
    logger.info(`Job ${job.id} completed!`);
  });

  worker.on('failed', (job, err) => {
    logger.error(`Job ${job.id} failed: ${err.message}`);
  });
  return worker;
}

if (process.argv[1]?.endsWith('tasks.js')) startWorker();
