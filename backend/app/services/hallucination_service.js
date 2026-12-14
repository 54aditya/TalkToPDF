import { GoogleGenerativeAI } from '@google/generative-ai';
import settings from '../core/config.js';
import { logger } from '../core/logging.js';

const JUDGE_MODEL = settings.GEMINI_MODEL;

function buildJudgePrompt(query, answer, retrievedChunks, docFilenames) {
  const contextLines = retrievedChunks.map((chunk, idx) => {
    const filename = docFilenames[chunk.doc_id] || `Document ${chunk.doc_id}`;
    return `[Chunk ${idx + 1}] Source: ${filename}, Page ${chunk.page}\n${chunk.text}`;
  });

  return `You are a strict academic fact-checking and hallucination-detection judge.
Your task is to verify whether the ASSISTANT ANSWER is strictly grounded in the RETRIEVED CHUNKS.

Rules:
1. Break the ASSISTANT ANSWER into distinct factual claims.
2. Check each claim ONLY against the RETRIEVED CHUNKS below. Do not use outside knowledge.
3. A claim is "supported" only if the retrieved chunks explicitly state or directly entail it (including accurate paper/page citations).
4. A claim is "unsupported" (hallucinated) if it introduces facts, numbers, citations, or conclusions not present in the retrieved chunks, or contradicts them.
5. If the assistant appropriately states that the provided context does not contain the answer (and the chunks indeed lack it), treat that abstention as a supported/grounded response with faithfulness_score 1.0 and verdict "grounded".

=== QUESTION ===
${query}

=== RETRIEVED CHUNKS (top-${retrievedChunks.length}) ===
${contextLines.join('\n\n---\n\n')}

=== ASSISTANT ANSWER ===
${answer}

Return ONLY valid JSON matching this exact schema:
{
  "verdict": "grounded" | "partially_grounded" | "hallucinated",
  "faithfulness_score": <number between 0.0 and 1.0>,
  "supported_claims": [
    { "claim": "<string>", "source": "<filename, Page X>" }
  ],
  "unsupported_claims": [
    { "claim": "<string>", "reason": "<why it is not supported by the chunks>" }
  ],
  "summary": "<one concise sentence summarizing the grounding check>"
}`;
}

/**
 * Verifies an LLM answer against the retrieved top-k chunks to detect hallucinations.
 */
export async function verify_hallucination(query, answer, retrievedChunks, docFilenames = {}) {
  if (!answer || !answer.trim()) {
    return {
      verdict: 'unverifiable',
      faithfulness_score: null,
      total_claims: 0,
      supported_claims: [],
      unsupported_claims: [],
      summary: 'Empty answer could not be verified.',
    };
  }

  if (!retrievedChunks || retrievedChunks.length === 0) {
    return {
      verdict: 'unverifiable',
      faithfulness_score: null,
      total_claims: 0,
      supported_claims: [],
      unsupported_claims: [],
      summary: 'No retrieved chunks available for verification.',
    };
  }

  try {
    const genAI = new GoogleGenerativeAI(settings.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: JUDGE_MODEL,
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.0,
      },
    });

    const prompt = buildJudgePrompt(query, answer, retrievedChunks, docFilenames);
    const result = await model.generateContent(prompt);
    const rawText = result.response.text().trim();
    const parsed = JSON.parse(rawText);

    const supported = Array.isArray(parsed.supported_claims) ? parsed.supported_claims : [];
    const unsupported = Array.isArray(parsed.unsupported_claims) ? parsed.unsupported_claims : [];
    const total = supported.length + unsupported.length;

    let score = typeof parsed.faithfulness_score === 'number'
      ? Math.max(0, Math.min(1, parsed.faithfulness_score))
      : total > 0
        ? supported.length / total
        : 1.0;
    score = Number(score.toFixed(2));

    const validVerdicts = new Set(['grounded', 'partially_grounded', 'hallucinated']);
    let verdict = validVerdicts.has(parsed.verdict) ? parsed.verdict : null;
    if (!verdict) {
      if (unsupported.length === 0) verdict = 'grounded';
      else if (supported.length > 0) verdict = 'partially_grounded';
      else verdict = 'hallucinated';
    }

    logger.info(
      `Hallucination check: verdict=${verdict}, score=${score}, supported=${supported.length}, unsupported=${unsupported.length}`
    );

    return {
      verdict,
      faithfulness_score: score,
      total_claims: total,
      supported_claims: supported,
      unsupported_claims: unsupported,
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
    };
  } catch (e) {
    logger.warning(`Hallucination verification failed: ${e.message}`);
    return {
      verdict: 'unverifiable',
      faithfulness_score: null,
      total_claims: 0,
      supported_claims: [],
      unsupported_claims: [],
      summary: 'Verification unavailable.',
    };
  }
}
