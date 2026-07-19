import 'dotenv/config'
import app from '../server/app.js'

// Vercel's Node.js runtime accepts a plain (req, res) handler, and an Express
// app is exactly that — so we can export it directly as the serverless function.
export default app
