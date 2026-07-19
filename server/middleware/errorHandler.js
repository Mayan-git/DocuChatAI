export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status = err.status || err.response?.status || 500

  let message = err.message || 'Internal server error'
  if (status === 429) message = 'Gemini API rate limit reached. Please try again shortly.'
  if (status === 503) message = 'Gemini API is temporarily unavailable. Please try again shortly.'

  console.error(`[error] ${req.method} ${req.originalUrl} -> ${status}: ${err.message}`)
  if (!res.headersSent) {
    res.status(status).json({ error: message })
  }
}
