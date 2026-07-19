import { apiPost } from '@/lib/api'

export const MAX_FILE_BYTES = 10 * 1024 * 1024

/**
 * Uploads a PDF directly from the browser to Cloudinary (bypassing our API
 * entirely for the binary transfer — see server/routes/upload.js for why).
 * A signed payload is fetched from our backend first so the Cloudinary API
 * secret never reaches the browser. Returns { publicId, secureUrl } once the
 * upload finishes; onProgress gets 0-100.
 */
export async function uploadPdfToCloudinary(file, onProgress) {
  const { signature, timestamp, publicId, apiKey, cloudName, type } = await apiPost('/api/upload/signature', {
    filename: file.name,
  })

  const formData = new FormData()
  formData.append('file', file)
  formData.append('api_key', apiKey)
  formData.append('timestamp', timestamp)
  formData.append('signature', signature)
  formData.append('public_id', publicId)
  formData.append('type', type)

  const result = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText))
      } else {
        const message = (() => {
          try {
            return JSON.parse(xhr.responseText)?.error?.message
          } catch {
            return null
          }
        })()
        reject(new Error(message || 'Cloudinary upload failed'))
      }
    }
    xhr.onerror = () => reject(new Error('Network error while uploading to Cloudinary'))

    xhr.send(formData)
  })

  return { publicId: result.public_id, secureUrl: result.secure_url }
}
