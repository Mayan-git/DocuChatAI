import { auth } from '../lib/firebaseAdmin.js'

/**
 * Verifies the Firebase ID token sent as `Authorization: Bearer <token>`.
 * Attaches `req.uid` on success. Every protected route relies on this
 * to scope data access to the calling user.
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ error: 'Missing Authorization bearer token' })
  }

  try {
    const decoded = await auth.verifyIdToken(token)
    req.uid = decoded.uid
    next()
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
