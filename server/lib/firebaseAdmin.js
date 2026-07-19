import admin from 'firebase-admin'

function loadServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
  if (raw) {
    try {
      return JSON.parse(raw)
    } catch {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_KEY is set but is not valid JSON. Paste the full service account JSON on one line.'
      )
    }
  }
  // Falls back to GOOGLE_APPLICATION_CREDENTIALS (a file path) for local dev,
  // or Application Default Credentials when running on Google infra.
  return null
}

if (!admin.apps.length) {
  const serviceAccount = loadServiceAccount()
  admin.initializeApp({
    credential: serviceAccount
      ? admin.credential.cert(serviceAccount)
      : admin.credential.applicationDefault(),
  })
}

export const db = admin.firestore()
export const auth = admin.auth()
export default admin
