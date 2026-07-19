import express from 'express'
import cors from 'cors'
import { requireAuth } from './middleware/auth.js'
import { errorHandler } from './middleware/errorHandler.js'
import uploadRouter from './routes/upload.js'
import documentsRouter from './routes/documents.js'
import chatRouter from './routes/chat.js'

const app = express()

app.use(cors())
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (req, res) => res.json({ ok: true }))

app.use('/api/upload', requireAuth, uploadRouter)
app.use('/api/documents', requireAuth, documentsRouter)
app.use('/api/chat/:documentId', requireAuth, chatRouter)

app.use(errorHandler)

export default app
