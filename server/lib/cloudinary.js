import { v2 as cloudinary } from 'cloudinary'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

// Uploaded as `authenticated` delivery type rather than the default `upload`
// type. These are private, per-user documents, and Cloudinary blocks public
// delivery of PDF/ZIP assets by default anyway (an anti-abuse measure) —
// `authenticated` sidesteps that entirely via signed download URLs instead
// of relying on an account-wide dashboard setting.
const DELIVERY_TYPE = 'authenticated'

/**
 * Builds a signed payload the browser can use to upload a PDF directly to
 * Cloudinary — the API secret never leaves the server. Scoping the public_id
 * under `users/{uid}/` lets us cheaply verify ownership later without a
 * Firestore lookup, the same way we scoped Firebase Storage paths before.
 */
export function generateUploadSignature(uid, originalFilename) {
  const timestamp = Math.round(Date.now() / 1000)
  const safeName = originalFilename.replace(/[^a-zA-Z0-9_.-]/g, '_')
  const publicId = `users/${uid}/documents/${timestamp}-${safeName}`

  const paramsToSign = { timestamp, public_id: publicId, type: DELIVERY_TYPE }
  const signature = cloudinary.utils.api_sign_request(paramsToSign, process.env.CLOUDINARY_API_SECRET)

  return {
    signature,
    timestamp,
    publicId,
    type: DELIVERY_TYPE,
    apiKey: process.env.CLOUDINARY_API_KEY,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
  }
}

/**
 * Server-side source of truth for the uploaded asset — never trust the size/
 * format the browser claims. resource_type 'auto' is what we upload with, but
 * Cloudinary stores PDFs under 'image', so we probe both.
 */
export async function getResourceInfo(publicId) {
  for (const resourceType of ['image', 'raw']) {
    try {
      return await cloudinary.api.resource(publicId, { resource_type: resourceType, type: DELIVERY_TYPE })
    } catch (err) {
      if (err.http_code !== 404) throw err
    }
  }
  return null
}

/**
 * A short-lived, signed URL for the backend to actually download the asset
 * bytes through Cloudinary's authenticated Admin API — required since
 * `authenticated`-type assets aren't reachable via a plain public URL.
 */
export function getPrivateDownloadUrl(publicId, format, resourceType) {
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type: DELIVERY_TYPE,
  })
}

export async function deleteAsset(publicId, resourceType = 'image') {
  return cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: DELIVERY_TYPE,
    invalidate: true,
  })
}

export default cloudinary
