import fs from 'fs';
import { db_manager, get_mongodb, get_qdrant } from '../app/database/connection.js';
import { DocumentRepository } from '../app/database/repository.js';
import { embed_query } from '../app/services/embedding_service.js';
import { search_similar_chunks } from '../app/services/qdrant_service.js';
import { stream_rag_answer } from '../app/services/llm_service.js';

const DEFAULT_QUERIES = [
  'What is the main topic or objective of this document?',
  'Summarize the key methods, experiments, or findings mentioned in the paper.',
  'What exact numerical results or metrics are reported?',
  'What does this paper say about quantum teleportation in Mars colonies in 2099?',
];

function parseArgs(argv) {
  const args = { docId: null, topK: 5, queriesPath: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--doc' && argv[i + 1]) {
      args.docId = argv[++i];
    } else if (argv[i] === '--top-k' && argv[i + 1]) {
      args.topK = Math.max(1, parseInt(argv[++i], 10) || 5);
    } else if (argv[i] === '--queries' && argv[i + 1]) {
      args.queriesPath = argv[++i];
    }
  }
  return args;
}

async function main() {
  const { docId, topK, queriesPath } = parseArgs(process.argv.slice(2));

  let queries = DEFAULT_QUERIES;
  if (queriesPath) {
    const raw = fs.readFileSync(queriesPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('Queries JSON file must contain a non-empty array of strings.');
    }
    queries = parsed;
  }

  await db_manager.connect();

  try {
    const db = get_mongodb();
    const qdrant = get_qdrant();
    const repo = new DocumentRepository(db);

    let doc;
    if (docId) {
      doc = await repo.get_by_id(docId);
      if (!doc) throw new Error(`Document ${docId} not found.`);
    } else {
      const docs = await repo.get_all({ status: 'processed' });
      if (!docs || docs.length === 0) {
        throw new Error('No processed documents found in MongoDB. Upload and process a PDF first.');
      }
      doc = docs[0];
    }

    if (doc.status !== 'processed') {
      throw new Error(`Document '${doc.filename}' has status '${doc.status}' (must be 'processed').`);
    }

    const docFilenames = { [doc._id]: doc.filename };
    console.log(`\n=== Hallucination Evaluation ===`);
    console.log(`Document : ${doc.filename} (${doc._id})`);
    console.log(`Top-K    : ${topK}`);
    console.log(`Queries  : ${queries.length}\n`);

    const results = [];

    for (let i = 0; i < queries.length; i++) {
      const query = queries[i];
      console.log(`[${i + 1}/${queries.length}] Query: ${query}`);

      const queryVector = await embed_query(query);
      const chunks = await search_similar_chunks(qdrant, [doc._id], queryVector, topK);

      const chunkSummary = chunks
        .map((c) => `p.${c.page} (${c.score.toFixed(3)})`)
        .join(', ');
      console.log(`  Retrieved ${chunks.length} chunks: [${chunkSummary || 'none'}]`);

      let answer = '';
      let verification = null;

      if (chunks.length === 0) {
        answer = 'No relevant content found in the selected documents.';
        verification = {
          verdict: 'unverifiable',
          faithfulness_score: null,
          supported_claims: [],
          unsupported_claims: [],
          summary: 'No chunks retrieved.',
        };
      } else {
        for await (const ssePayload of stream_rag_answer(query, chunks, docFilenames)) {
          const event = JSON.parse(ssePayload);
          if (event.type === 'token') answer += event.content;
          else if (event.type === 'verification') verification = event.data;
        }
      }

      const verdict = verification?.verdict || 'unverifiable';
      const score = verification?.faithfulness_score;
      const unsupported = verification?.unsupported_claims || [];

      console.log(`  Verdict  : ${verdict}${score !== null && score !== undefined ? ` (score: ${score})` : ''}`);
      if (verification?.summary) {
        console.log(`  Summary  : ${verification.summary}`);
      }
      if (unsupported.length > 0) {
        console.log(`  Unsupported claims (${unsupported.length}):`);
        unsupported.forEach((u, idx) => {
          console.log(`    ${idx + 1}. "${u.claim}" — ${u.reason}`);
        });
      }
      console.log('');

      results.push({ query, answer, verdict, score, unsupportedCount: unsupported.length });
    }

    const scored = results.filter((r) => typeof r.score === 'number');
    const avgScore =
      scored.length > 0
        ? (scored.reduce((acc, r) => acc + r.score, 0) / scored.length).toFixed(2)
        : 'N/A';

    const counts = results.reduce((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] || 0) + 1;
      return acc;
    }, {});

    const totalUnsupported = results.reduce((acc, r) => acc + r.unsupportedCount, 0);

    console.log('=== Evaluation Summary ===');
    console.log(`Total Queries       : ${results.length}`);
    console.log(`Grounded            : ${counts.grounded || 0}`);
    console.log(`Partially Grounded  : ${counts.partially_grounded || 0}`);
    console.log(`Hallucinated        : ${counts.hallucinated || 0}`);
    console.log(`Unverifiable        : ${counts.unverifiable || 0}`);
    console.log(`Avg Faithfulness    : ${avgScore}`);
    console.log(`Total Unsupported   : ${totalUnsupported}\n`);
  } finally {
    await db_manager.disconnect();
  }
}

main().catch((err) => {
  console.error(`Evaluation failed: ${err.message}`);
  process.exit(1);
});
