import type { KnowledgeDoc } from './types.js';

export interface KnowledgeChunk {
  docId: string;
  docTitle: string;
  chunkIndex: number;
  text: string;
}

export interface RetrievedPassage {
  docId: string;
  docTitle: string;
  excerpt: string;
  score: number;
}

/**
 * Bilingual tokenizer supporting English words/identifiers + Chinese character bigrams/unigrams.
 * Zero external dependencies — runs cleanly in both Windows/Android browsers and Node.js.
 */
export function tokenizeBilingual(text: string): string[] {
  const normalized = text.toLowerCase();
  const tokens: string[] = [];

  // Latin words / numbers / code identifiers
  const latinMatches = normalized.match(/[a-z0-9_]{2,}/g);
  if (latinMatches) {
    tokens.push(...latinMatches);
  }

  // CJK characters: emit unigrams + bigrams for strong Chinese phrase matching
  const cjkRuns = normalized.match(/[\u4e00-\u9fff]+/g);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      for (let i = 0; i < run.length; i++) {
        tokens.push(run[i]);
        if (i + 1 < run.length) {
          tokens.push(run.slice(i, i + 2));
        }
      }
    }
  }

  return tokens;
}

export function splitDocumentIntoChunks(
  doc: KnowledgeDoc,
  chunkSize = 650,
  overlap = 100,
): KnowledgeChunk[] {
  const cleaned = doc.content.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const paragraphs = cleaned.split(/\n{2,}/);
  const chunks: KnowledgeChunk[] = [];
  let buf = '';
  let idx = 0;

  const pushBuf = () => {
    const trimmed = buf.trim();
    if (!trimmed) return;
    chunks.push({
      docId: doc.id,
      docTitle: doc.title,
      chunkIndex: idx++,
      text: trimmed,
    });
  };

  for (const para of paragraphs) {
    if (buf.length + para.length + 2 <= chunkSize) {
      buf = buf ? `${buf}\n\n${para}` : para;
    } else {
      if (buf) pushBuf();
      if (para.length <= chunkSize) {
        const tail = buf.slice(Math.max(0, buf.length - overlap));
        buf = tail ? `${tail}\n${para}` : para;
      } else {
        // Hard-split oversized paragraph
        let start = 0;
        while (start < para.length) {
          chunks.push({
            docId: doc.id,
            docTitle: doc.title,
            chunkIndex: idx++,
            text: para.slice(start, start + chunkSize).trim(),
          });
          start += Math.max(1, chunkSize - overlap);
        }
        buf = '';
      }
    }
  }
  pushBuf();
  return chunks;
}

/**
 * Local BM25 retrieval over the user's Knowledge Base documents.
 */
export function retrieveKnowledgePassages(
  query: string,
  docs: KnowledgeDoc[],
  topK = 4,
): RetrievedPassage[] {
  const activeDocs = docs.filter((d) => !d.deletedAt && d.content.trim().length > 0);
  if (activeDocs.length === 0) return [];

  const queryTokens = Array.from(new Set(tokenizeBilingual(query)));
  if (queryTokens.length === 0) return [];

  const allChunks: Array<{ chunk: KnowledgeChunk; tokens: string[]; freq: Map<string, number> }> = [];
  const docFreq = new Map<string, number>();

  for (const doc of activeDocs) {
    const docChunks = splitDocumentIntoChunks(doc);
    for (const chunk of docChunks) {
      const tokens = tokenizeBilingual(`${doc.title} ${chunk.text}`);
      const freq = new Map<string, number>();
      for (const tok of tokens) {
        freq.set(tok, (freq.get(tok) ?? 0) + 1);
      }
      for (const uniqueTok of freq.keys()) {
        docFreq.set(uniqueTok, (docFreq.get(uniqueTok) ?? 0) + 1);
      }
      allChunks.push({ chunk, tokens, freq });
    }
  }

  if (allChunks.length === 0) return [];

  const avgLen =
    allChunks.reduce((acc, item) => acc + item.tokens.length, 0) / allChunks.length || 1;
  const k1 = 1.5;
  const b = 0.75;
  const N = allChunks.length;

  const scored: RetrievedPassage[] = [];

  for (const item of allChunks) {
    let score = 0;
    const dl = item.tokens.length;
    for (const qTok of queryTokens) {
      const tf = item.freq.get(qTok) ?? 0;
      if (tf === 0) continue;
      const df = docFreq.get(qTok) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      // Slightly boost bigrams & multi-char words over single CJK characters
      const weight = qTok.length >= 2 ? 1.5 : 0.6;
      score += weight * idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgLen))));
    }
    if (score > 0.25) {
      scored.push({
        docId: item.chunk.docId,
        docTitle: item.chunk.docTitle,
        excerpt: item.chunk.text,
        score,
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}
