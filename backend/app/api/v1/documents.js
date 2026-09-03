import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import settings from '../../core/config.js';
import { ValidationException, NotFoundException } from '../../core/exceptions.js';
import { get_mongodb } from '../../database/connection.js';
import { DocumentRepository } from '../../database/repository.js';
import { process_document_task } from '../../workers/tasks.js';
import { delete_collection } from '../../services/qdrant_service.js';
import { logger } from '../../core/logging.js';

const router = Router();

if (!fs.existsSync(settings.UPLOAD_DIR)) {
  fs.mkdirSync(settings.UPLOAD_DIR, { recursive: true });
}

const upload = multer({
  dest: settings.UPLOAD_DIR,
  limits: { fileSize: 100 * 1024 * 1024 },
});

router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      throw new ValidationException('No file uploaded.');
    }

    const isPdf =
      file.originalname.toLowerCase().endsWith('.pdf') ||
      (file.mimetype && file.mimetype.includes('pdf')) ||
      file.mimetype === 'application/octet-stream';

    if (!isPdf) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      throw new ValidationException('Only PDF documents are supported.');
    }

    const fileId = crypto.randomUUID();
    const safeFilename = `${fileId}_${path.basename(file.originalname)}`;
    const storagePath = path.join(settings.UPLOAD_DIR, safeFilename);

    try {
      fs.copyFileSync(file.path, storagePath);
      if (file.path !== storagePath && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    } catch (fileErr) {
      logger.error(`File copy failed: ${fileErr.message}`);
      throw new ValidationException(`Could not save uploaded file: ${fileErr.message}`);
    }

    const fileSize = fs.statSync(storagePath).size;

    const db = get_mongodb();
    const repo = new DocumentRepository(db);

    const docData = {
      filename: file.originalname,
      file_size: fileSize,
      storage_path: storagePath,
      status: 'pending',
      page_count: null,
      summary: null,
    };

    const createdDoc = await repo.create(docData);
    const docId = createdDoc._id;

    process_document_task(docId).catch(async (e) => {
      logger.error(`Background task failed for document ${docId}: ${e.message}`);
      await repo.update(docId, { status: 'failed' });
    });

    logger.info(`Scheduled background parser for document ${docId}`);

    return res.status(202).json({
      message: 'File uploaded and parsing task scheduled.',
      document: createdDoc,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const db = get_mongodb();
    const repo = new DocumentRepository(db);
    const docs = await repo.get_all();
    return res.json(docs);
  } catch (err) {
    next(err);
  }
});

router.get('/:document_id', async (req, res, next) => {
  try {
    const { document_id } = req.params;
    const db = get_mongodb();
    const repo = new DocumentRepository(db);
    const doc = await repo.get_by_id(document_id);
    if (!doc) {
      throw new NotFoundException(`Document with ID ${document_id} not found.`);
    }
    return res.json(doc);
  } catch (err) {
    next(err);
  }
});

router.delete('/:document_id', async (req, res, next) => {
  try {
    const { document_id } = req.params;
    const db = get_mongodb();
    const repo = new DocumentRepository(db);

    const doc = await repo.get_by_id(document_id);
    if (!doc) {
      throw new NotFoundException(`Document with ID ${document_id} not found.`);
    }

    const storagePath = doc.storage_path;
    if (storagePath && fs.existsSync(storagePath)) {
      try {
        fs.unlinkSync(storagePath);
        logger.info(`Deleted storage file at ${storagePath}`);
      } catch (e) {
        logger.error(`Failed to delete disk storage file: ${e.message}`);
      }
    }

    await repo.delete(document_id);

    try {
      await delete_collection(document_id);
      logger.info(`Deleted Qdrant collection for document ${document_id}`);
    } catch (e) {
      logger.warning(`Failed to delete Qdrant collection for document ${document_id}: ${e.message}`);
    }

    return res.status(200).json({
      message: 'Document successfully deleted.',
      document_id,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
