import { GoogleGenerativeAI } from '@google/generative-ai';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';

export async function transcribe_audio(audioBuffer, contentType = 'audio/webm') {
  try {
    const base64Data = audioBuffer.toString('base64');
    const genAI = new GoogleGenerativeAI(settings.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const result = await model.generateContent([
      {
        inlineData: {
          mimeType: contentType || 'audio/webm',
          data: base64Data,
        },
      },
      'Transcribe the following audio accurately. Output only the exact transcribed text, without any additional explanations or quotes.',
    ]);

    const transcript = result.response.text().trim();
    logger.info(`Transcription complete: chars=${transcript.length}`);
    return transcript;
  } catch (e) {
    logger.error(`Transcription failed: ${e.message}`, e.stack);
    throw new Error(`Speech-to-text transcription failed: ${e.message}`);
  }
}
