import { Router } from 'express';
import { NotFoundException } from '../../core/exceptions.js';
import { get_mongodb } from '../../database/connection.js';
import { SessionRepository } from '../../database/session_repository.js';
import { DocumentRepository } from '../../database/repository.js';
import { logger } from '../../core/logging.js';

const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const { document_ids, title: userTitle } = req.body;

    if (!document_ids || !Array.isArray(document_ids)) {
      return res.status(400).json({ detail: 'document_ids array is required.' });
    }

    const db = get_mongodb();
    const docRepo = new DocumentRepository(db);
    const filenames = [];

    for (const doc_id of document_ids) {
      const doc = await docRepo.get_by_id(doc_id);
      if (doc && doc.filename) {
        filenames.push(doc.filename.replace(/\.pdf$/i, ''));
      }
    }

    const title =
      userTitle || (filenames.slice(0, 2).join(', ') || 'New Research Session');

    const repo = new SessionRepository(db);
    const session = await repo.create(document_ids, title);
    logger.info(`Created session: ${session._id} — '${title}'`);

    return res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const db = get_mongodb();
    const repo = new SessionRepository(db);
    const sessions = await repo.get_all();
    return res.json(sessions);
  } catch (err) {
    next(err);
  }
});

router.get('/:session_id', async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const db = get_mongodb();
    const repo = new SessionRepository(db);
    const session = await repo.get_by_id(session_id);

    if (!session) {
      throw new NotFoundException(`Session ${session_id} not found.`);
    }

    return res.json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/:session_id/messages', async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { role, content, citations = [], verification = null } = req.body;

    const db = get_mongodb();
    const repo = new SessionRepository(db);
    const session = await repo.get_by_id(session_id);

    if (!session) {
      throw new NotFoundException(`Session ${session_id} not found.`);
    }

    const message = {
      role,
      content,
      citations,
      verification,
      created_at: new Date(),
    };

    await repo.add_message(session_id, message);

    return res.status(201).json({
      message: 'Message added.',
      session_id,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:session_id', async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const db = get_mongodb();
    const repo = new SessionRepository(db);

    const session = await repo.get_by_id(session_id);
    if (!session) {
      throw new NotFoundException(`Session ${session_id} not found.`);
    }

    await repo.delete(session_id);

    return res.status(200).json({
      message: 'Session deleted.',
      session_id,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
