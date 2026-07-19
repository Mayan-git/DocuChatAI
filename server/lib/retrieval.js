function cosineSimilarity(a, b) {
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

/**
 * Given a query embedding and a list of chunks (each with an `embedding`
 * number[]), returns the topK chunks ranked by cosine similarity, highest first.
 * This is a brute-force in-memory scan — fine for the chunk counts a single
 * document produces, per the assignment's "no external vector DB" constraint.
 */
export function topKBySimilarity(queryEmbedding, chunks, topK = 5) {
  return chunks
    .map((chunk) => ({ chunk, score: cosineSimilarity(queryEmbedding, chunk.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

export { cosineSimilarity }
