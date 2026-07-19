import { Router } from 'express'
import { db } from '../lib/firebaseAdmin.js'
import { deleteAsset } from '../lib/cloudinary.js'
import { ApiError } from '../middleware/errorHandler.js'

const router = Router()

router.get('/', async (req, res, next) => {
  try {
    // Sorted in-memory rather than via .orderBy() so listing documents never
    // depends on a composite Firestore index existing — fine at the scale of
    // one user's own document list.
    const snapshot = await db.collection('documents').where('userId', '==', req.uid).get()

    const documents = snapshot.docs
      .map((doc) => {
        const data = doc.data()
        return {
          id: doc.id,
          filename: data.filename,
          status: data.status,
          pageCount: data.pageCount,
          chunkCount: data.chunkCount,
          error: data.error,
          uploadedAt: data.uploadedAt ? data.uploadedAt.toDate().toISOString() : null,
        }
      })
      .sort((a, b) => new Date(b.uploadedAt || 0) - new Date(a.uploadedAt || 0))

    res.json({ documents })
  } catch (err) {
    next(err)
  }
})

async function deleteSubcollection(docRef, name) {
  const snapshot = await docRef.collection(name).get()
  const BATCH_LIMIT = 400
  let batch = db.batch()
  let ops = 0
  for (const doc of snapshot.docs) {
    batch.delete(doc.ref)
    ops++
    if (ops === BATCH_LIMIT) {
      await batch.commit()
      batch = db.batch()
      ops = 0
    }
  }
  if (ops > 0) await batch.commit()
}

router.delete('/:id', async (req, res, next) => {
  try {
    const docRef = db.collection('documents').doc(req.params.id)
    const doc = await docRef.get()

    if (!doc.exists) {
      throw new ApiError(404, 'Document not found')
    }
    if (doc.data().userId !== req.uid) {
      throw new ApiError(403, 'You do not have access to this document')
    }

    const { cloudinaryPublicId, resourceType } = doc.data()
    if (cloudinaryPublicId) {
      await deleteAsset(cloudinaryPublicId, resourceType || 'image').catch((err) => {
        if (err.http_code !== 404) throw err
      })
    }

    await deleteSubcollection(docRef, 'chunks')
    await deleteSubcollection(docRef, 'messages')
    await docRef.delete()

    res.status(204).send()
  } catch (err) {
    next(err)
  }
})

export default router
