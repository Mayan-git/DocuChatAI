import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { apiGet, apiDelete, apiPost } from '@/lib/api'
import { uploadPdfToCloudinary, MAX_FILE_BYTES } from '@/lib/cloudinaryUpload'

export function useDocuments() {
  const { user } = useAuth()
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (!user) return
    const { documents } = await apiGet('/api/documents')
    setDocuments(documents)
  }, [user])

  useEffect(() => {
    setLoading(true)
    refresh().finally(() => setLoading(false))
  }, [refresh])

  async function uploadDocument(file, onProgress) {
    if (file.type !== 'application/pdf') {
      throw new Error('Only PDF files are supported')
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new Error('File exceeds the 10MB limit')
    }

    const { publicId } = await uploadPdfToCloudinary(file, (pct) => onProgress?.(pct * 0.6))
    onProgress?.(65)
    const result = await apiPost('/api/upload', { publicId, filename: file.name })
    onProgress?.(100)
    await refresh()
    return result
  }

  async function deleteDocument(id) {
    await apiDelete(`/api/documents/${id}`)
    setDocuments((prev) => prev.filter((d) => d.id !== id))
  }

  return { documents, loading, refresh, uploadDocument, deleteDocument }
}
