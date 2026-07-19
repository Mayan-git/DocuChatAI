/**
 * Retries an async operation with exponential backoff + jitter.
 * Only retries on transient failures (429 rate limit, 503 unavailable, network errors) —
 * anything else (4xx auth/validation errors) fails fast.
 */
export async function withRetry(fn, { retries = 4, baseDelayMs = 500 } = {}) {
  let attempt = 0
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn()
    } catch (err) {
      const status = err?.status || err?.response?.status || err?.code
      const isTransient =
        status === 429 ||
        status === 503 ||
        status === 500 ||
        err?.message?.includes('fetch failed') ||
        err?.message?.includes('ECONNRESET')

      attempt += 1
      if (!isTransient || attempt > retries) {
        throw err
      }

      const delay = baseDelayMs * 2 ** (attempt - 1) + Math.random() * 250
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
}
