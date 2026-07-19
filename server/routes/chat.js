import { Router } from 'express'
import admin from 'firebase-admin'
import { db } from '../lib/firebaseAdmin.js'
import { embedText, streamAnswer } from '../lib/gemini.js'
import { topKBySimilarity } from '../lib/retrieval.js'
import { ApiError } from '../middleware/errorHandler.js'

const router = Router({ mergeParams: true })

const TOP_K = 5

async function loadOwnedDocument(documentId, uid) {
  const docRef = db.collection('documents').doc(documentId)
  const doc = await docRef.get()
  if (!doc.exists) throw new ApiError(404, 'Document not found')
  if (doc.data().userId !== uid) throw new ApiError(403, 'You do not have access to this document')
  return docRef
}

function buildPrompt(question, sources) {
  const context = sources
    .map((s, i) => `[Source ${i + 1} — page ${s.pageNumber}]\n${s.text}`)
    .join('\n\n')

  return `You are DocuChat AI, an assistant that answers questions strictly using the provided document excerpts.

CONTEXT:
${context}

INSTRUCTIONS:
- Answer the question using only the information in the context above.
- If the context doesn't contain the answer, say so plainly — do not make anything up.
- After your answer, cite which source(s) you used, like "(Source 2, page 4)".

QUESTION: ${question}`
}

router.get('/history', async (req, res, next) => {
  try {
    const docRef = await loadOwnedDocument(req.params.documentId, req.uid)
    const snapshot = await docRef.collection('messages').orderBy('timestamp', 'asc').get()

    const messages = snapshot.docs.map((doc) => {
      const data = doc.data()
      return {
        id: doc.id,
        role: data.role,
        content: data.content,
        sources: data.sources || [],
        timestamp: data.timestamp ? data.timestamp.toDate().toISOString() : null,
      }
    })

    res.json({ messages })
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req, res, next) => {
  const { question } = req.body || {}
  if (!question || typeof question !== 'string' || !question.trim()) {
    return next(new ApiError(400, 'question is required'))
  }

  try {
    const docRef = await loadOwnedDocument(req.params.documentId, req.uid)
    const docData = (await docRef.get()).data()
    if (docData.status !== 'ready') {
      throw new ApiError(409, `Document is not ready yet (status: ${docData.status})`)
    }

    const chunksSnapshot = await docRef.collection('chunks').get()
    const chunks = chunksSnapshot.docs.map((d) => d.data())
    if (chunks.length === 0) {
      throw new ApiError(422, 'This document has no processed chunks')
    }

    const queryEmbedding = await embedText(question)
    const top = topKBySimilarity(queryEmbedding, chunks, TOP_K)
    const sources = top.map(({ chunk, score }) => ({
      chunkIndex: chunk.chunkIndex,
      pageNumber: chunk.pageNumber,
      text: chunk.text,
      score,
    }))

    await docRef.collection('messages').add({
      role: 'user',
      content: question,
      sources: [],
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    })

    const citedSources = sources.map(({ chunkIndex, pageNumber, text, score }) => ({
      chunkIndex,
      pageNumber,
      snippet: text.slice(0, 240),
      score,
    }))

    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.flushHeaders?.()

    const send = (event, data) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    send('sources', { sources: citedSources })

    let fullAnswer = ''
    try {
      fullAnswer = await streamAnswer(buildPrompt(question, sources), (piece) => {
        send('token', { text: piece })
      })
    } catch (err) {
      send('error', { message: err.message || 'Gemini failed to generate an answer' })
      return res.end()
    }

    await docRef.collection('messages').add({
      role: 'assistant',
      content: fullAnswer,
      sources: citedSources,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    })

    send('done', { content: fullAnswer, sources: citedSources })
    res.end()
  } catch (err) {
    if (res.headersSent) {
      res.write(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`)
      return res.end()
    }
    next(err)
  }
})

export default router
