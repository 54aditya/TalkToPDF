import { Router } from 'express';
import multer from 'multer';
import { transcribe_audio } from '../../services/stt_service.js';
import { synthesize_speech } from '../../services/tts_service.js';
import { logger } from '../../core/logging.js';

const router = Router();
const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

router.post('/transcribe', uploadMemory.single('audio'), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({ detail: 'Uploaded audio file is empty.' });
    }

    const contentType = file.mimetype || 'audio/webm';
    logger.info(`STT request: ${file.buffer.length} bytes, type=${contentType}`);

    const transcript = await transcribe_audio(file.buffer, contentType);
    return res.json({ transcript });
  } catch (err) {
    next(err);
  }
});

router.post('/synthesize', async (req, res, next) => {
  try {
    const { text } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ detail: 'Text field must not be empty.' });
    }

    if (text.length > 5000) {
      return res.status(400).json({ detail: 'Text exceeds the 5000 character limit for TTS.' });
    }

    logger.info(`TTS request: ${text.length} chars`);

    const { audioBytes, mimeType } = await synthesize_speech(text.trim());

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', 'inline; filename="response.wav"');
    res.setHeader('Content-Length', audioBytes.length);

    return res.send(audioBytes);
  } catch (err) {
    next(err);
  }
});

export default router;
