import { Router } from 'express'
import admin from 'firebase-admin'
import { db } from '../lib/firebaseAdmin.js'
import { generateUploadSignature, getResourceInfo, getPrivateDownloadUrl } from '../lib/cloudinary.js'
import { extractPagesFromPdf } from '../lib/pdf.js'
import { chunkPages } from '../lib/chunking.js'
import { embedTexts } from '../lib/gemini.js'
import { ApiError } from '../middleware/errorHandler.js'

const router = Router()

const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10MB, mirrors the frontend's own check
const FIRESTORE_BATCH_LIMIT = 400 // stay under Firestore's 500-write batch cap

/**
 * Step 1 of the upload flow: hand the browser a signed payload so it can
 * upload the PDF straight to Cloudinary (bypassing Vercel's 4.5MB serverless
 * request body limit). The Cloudinary API secret never leaves the server.
 */
router.post('/signature', (req, res, next) => {
  const { filename } = req.body || {}
  if (!filename || typeof filename !== 'string') {
    return next(new ApiError(400, 'filename is required'))
  }
  try {
    res.json(generateUploadSignature(req.uid, filename))
  } catch (err) {
    next(err)
  }
})

/**
 * Step 2: the browser has already uploaded the PDF directly to Cloudinary
 * and calls this with the resulting identifiers. We re-fetch the asset's
 * real metadata from Cloudinary (never trust what the client claims), then
 * download -> extract -> chunk -> embed -> persist.
 */
router.post('/', async (req, res, next) => {
  const { publicId, filename } = req.body || {}

  if (!publicId || typeof publicId !== 'string') {
    return next(new ApiError(400, 'publicId is required'))
  }
  if (!publicId.startsWith(`users/${req.uid}/`)) {
    return next(new ApiError(403, 'publicId does not belong to the authenticated user'))
  }
  if (!filename || typeof filename !== 'string') {
    return next(new ApiError(400, 'filename is required'))
  }

  const docRef = db.collection('documents').doc()

  try {
    await docRef.set({
      userId: req.uid,
      filename,
      cloudinaryUrl: null,
      cloudinaryPublicId: publicId,
      resourceType: null,
      status: 'processing',
      uploadedAt: admin.firestore.FieldValue.serverTimestamp(),
      pageCount: null,
      chunkCount: null,
      error: null,
    })

    const resource = await getResourceInfo(publicId)
    if (!resource) {
      throw new ApiError(404, 'Uploaded file not found on Cloudinary')
    }
    if (resource.format !== 'pdf') {
      throw new ApiError(400, 'File is not a valid PDF')
    }
    if (resource.bytes > MAX_FILE_BYTES) {
      throw new ApiError(400, 'File exceeds the 10MB limit')
    }

    await docRef.update({
      cloudinaryUrl: resource.secure_url,
      resourceType: resource.resource_type,
    })

    const downloadUrl = getPrivateDownloadUrl(publicId, resource.format, resource.resource_type)
    const pdfResponse = await fetch(downloadUrl)
    if (!pdfResponse.ok) {
      throw new ApiError(502, 'Failed to download the uploaded file from Cloudinary')
    }
    const buffer = Buffer.from(await pdfResponse.arrayBuffer())

    if (buffer.subarray(0, 4).toString() !== '%PDF') {
      throw new ApiError(400, 'File is not a valid PDF')
    }

    const pages = await extractPagesFromPdf(buffer)
    if (pages.every((p) => !p.text)) {
      throw new ApiError(422, 'No extractable text found in this PDF (is it scanned/image-only?)')
    }

    const chunks = chunkPages(pages)
    const embeddings = await embedTexts(chunks.map((c) => c.text))

    let batch = db.batch()
    let opsInBatch = 0
    for (let i = 0; i < chunks.length; i++) {
      const chunkRef = docRef.collection('chunks').doc(String(chunks[i].chunkIndex))
      batch.set(chunkRef, {
        text: chunks[i].text,
        pageNumber: chunks[i].pageNumber,
        chunkIndex: chunks[i].chunkIndex,
        embedding: embeddings[i],
      })
      opsInBatch++
      if (opsInBatch === FIRESTORE_BATCH_LIMIT) {
        await batch.commit()
        batch = db.batch()
        opsInBatch = 0
      }
    }
    if (opsInBatch > 0) await batch.commit()

    await docRef.update({
      status: 'ready',
      pageCount: pages.length,
      chunkCount: chunks.length,
    })

    res.status(201).json({
      documentId: docRef.id,
      filename,
      pageCount: pages.length,
      chunkCount: chunks.length,
      status: 'ready',
    })
  } catch (err) {
    await docRef
      .update({ status: 'error', error: err.message || 'Processing failed' })
      .catch(() => {})
    next(err)
  }
})

export default router
