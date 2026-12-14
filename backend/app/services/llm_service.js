import { GoogleGenerativeAI } from '@google/generative-ai';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';
import { verify_hallucination } from './hallucination_service.js';

const CHAT_MODEL = settings.GEMINI_MODEL;

const SYSTEM_PROMPT = `You are a highly precise academic research assistant. 
Answer questions exclusively based on the provided research paper excerpts below. 
If the answer cannot be found in the provided context, explicitly state that.
Always reference the specific paper and page number when citing information.
Keep answers clear, concise, and academically rigorous.`;

function buildContextBlock(retrievedChunks, docFilenames) {
  const lines = ['=== RESEARCH PAPER CONTEXT ==='];
  retrievedChunks.forEach((chunk, idx) => {
    const filename = docFilenames[chunk.doc_id] || `Document ${chunk.doc_id}`;
    lines.push(
      `\n[Context ${idx + 1}] Source: ${filename}, Page ${chunk.page}\n${chunk.text}\n${'─'.repeat(60)}`
    );
  });
  return lines.join('\n');
}

export async function* stream_rag_answer(query, retrievedChunks, docFilenames) {
  const contextBlock = buildContextBlock(retrievedChunks, docFilenames);
  const fullPrompt = `${SYSTEM_PROMPT}\n\n${contextBlock}\n\n=== QUESTION ===\n${query}\n\n=== ANSWER ===`;

  try {
    const genAI = new GoogleGenerativeAI(settings.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: CHAT_MODEL });

    const result = await model.generateContentStream(fullPrompt);
    let fullAnswer = '';

    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) {
        fullAnswer += text;
        yield JSON.stringify({ type: 'token', content: text });
      }
    }

    const verification = await verify_hallucination(
      query,
      fullAnswer,
      retrievedChunks,
      docFilenames
    );
    yield JSON.stringify({ type: 'verification', data: verification });

    yield JSON.stringify({ type: 'done' });
  } catch (e) {
    logger.error(`LLM streaming error: ${e.message}`, e.stack);
    yield JSON.stringify({ type: 'error', content: 'The AI model encountered an error. Please try again.' });
  }
}
