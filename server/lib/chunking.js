// Gemini doesn't expose a lightweight local tokenizer, so we approximate
// "tokens" as words * 1.33 (a common rule of thumb for English prose).
// ~500 tokens ≈ 375 words, ~50 token overlap ≈ 38 words.
const WORDS_PER_CHUNK = 375
const WORD_OVERLAP = 38

/**
 * Splits per-page text into overlapping chunks sized for embedding.
 * A chunk never spans pages — each chunk keeps a single, accurate pageNumber.
 * Returns [{ text, pageNumber, chunkIndex }] with chunkIndex sequential
 * across the whole document.
 */
export function chunkPages(pages) {
  const chunks = []
  let chunkIndex = 0

  for (const { pageNumber, text } of pages) {
    if (!text) continue
    const words = text.split(/\s+/).filter(Boolean)
    if (words.length === 0) continue

    let start = 0
    while (start < words.length) {
      const end = Math.min(start + WORDS_PER_CHUNK, words.length)
      const chunkText = words.slice(start, end).join(' ')
      chunks.push({ text: chunkText, pageNumber, chunkIndex: chunkIndex++ })

      if (end === words.length) break
      start = end - WORD_OVERLAP
    }
  }

  return chunks
}
