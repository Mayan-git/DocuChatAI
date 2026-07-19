import { GoogleGenerativeAI } from '@google/generative-ai'
import { withRetry } from './retry.js'

const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001'
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-flash-latest'

let client = null
function getClient() {
  if (!client) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not set')
    }
    client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  }
  return client
}

/**
 * Embeds a single piece of text. Returns a number[] embedding vector.
 */
export async function embedText(text) {
  const model = getClient().getGenerativeModel({ model: EMBEDDING_MODEL })
  const result = await withRetry(() => model.embedContent(text))
  return result.embedding.values
}

/**
 * Embeds many chunks with limited concurrency (Gemini + Vercel function time
 * limits both reward not doing this fully sequentially, but firing 100s of
 * requests at once risks rate limiting — so we batch).
 */
export async function embedTexts(texts, { concurrency = 5 } = {}) {
  const results = new Array(texts.length)
  let cursor = 0

  async function worker() {
    while (cursor < texts.length) {
      const i = cursor
      cursor += 1
      results[i] = await embedText(texts[i])
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, texts.length) }, worker)
  await Promise.all(workers)
  return results
}

/**
 * Non-streaming answer generation (used internally by the streaming path if needed,
 * and easy to unit test).
 */
export async function generateAnswer(prompt) {
  const model = getClient().getGenerativeModel({ model: CHAT_MODEL })
  const result = await withRetry(() => model.generateContent(prompt))
  return result.response.text()
}

/**
 * Streaming answer generation. Calls onChunk(textPiece) as tokens arrive and
 * returns the full concatenated text at the end.
 */
export async function streamAnswer(prompt, onChunk) {
  const model = getClient().getGenerativeModel({ model: CHAT_MODEL })
  const streamResult = await withRetry(() => model.generateContentStream(prompt))

  let full = ''
  for await (const chunk of streamResult.stream) {
    const piece = chunk.text()
    if (piece) {
      full += piece
      onChunk(piece)
    }
  }
  return full
}

export { EMBEDDING_MODEL, CHAT_MODEL }
