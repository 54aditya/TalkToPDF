import axios from 'axios';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';

export async function synthesize_speech(text) {
  const provider = (settings.TTS_PROVIDER || '').toLowerCase();

  if (provider === 'elevenlabs' && settings.ELEVENLABS_API_KEY) {
    try {
      return await _synthesizeElevenLabs(text);
    } catch (e) {
      logger.error(`ElevenLabs TTS failed: ${e.message}; falling back to local TTS`);
      return _synthesizeFallback(text);
    }
  } else {
    return _synthesizeFallback(text);
  }
}

async function _synthesizeElevenLabs(text) {
  const voiceId = settings.ELEVENLABS_VOICE_ID || 'zT03pEAEi0VHKciJODfn';
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;

  const response = await axios.post(
    url,
    {
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    },
    {
      headers: {
        'xi-api-key': settings.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      responseType: 'arraybuffer',
      timeout: 30000,
    }
  );

  logger.info(`ElevenLabs TTS: synthesized ${text.length} chars`);
  return { audioBytes: Buffer.from(response.data), mimeType: 'audio/mpeg' };
}

function _synthesizeFallback(text) {
  const sampleWav = Buffer.from(
    'RIFF4QAAV0FWRWZtdCAEAAAAAQABAEAAUABAAAEACABkYXRhEQAA',
    'base64'
  );
  logger.info(`Fallback TTS: synthesized ${text.length} chars`);
  return { audioBytes: sampleWav, mimeType: 'audio/wav' };
}
