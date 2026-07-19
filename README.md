# DocuChat AI

A RAG-based document Q&A app: upload a PDF, ask it questions, get answers grounded in — and cited to — the pages that actually contain the information.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React (Vite) + Tailwind CSS + Shadcn-style UI components |
| Backend | Node.js + Express, deployed as a single Vercel serverless function |
| Auth & data | Firebase Authentication + Firestore |
| File storage | Cloudinary |
| AI | Google Gemini (`gemini-embedding-001` for embeddings, `gemini-flash-latest` for answers) |
| Vector search | Plain in-memory cosine similarity — no external vector DB |

## Architecture

```
Browser (React SPA)
  │
  ├─ Firebase Auth SDK ──────────────► Firebase Authentication
  ├─ signed direct upload ───────────► Cloudinary (raw PDF bytes)
  │
  └─ fetch() w/ Firebase ID token ───► Express API (/api/*)
                                          │
                                          ├─ verifies ID token (firebase-admin)
                                          ├─ signs Cloudinary upload payloads
                                          ├─ re-fetches asset metadata + bytes from Cloudinary
                                          ├─ pdf-parse ──► per-page text
                                          ├─ chunker ──► ~500-token chunks, 50-token overlap
                                          ├─ Gemini embeddings ──► number[] per chunk
                                          ├─ Firestore ──► documents / chunks / messages
                                          └─ Gemini chat (streamed) ──► SSE back to browser
```

### Why the browser uploads straight to Cloudinary

Vercel serverless functions cap request bodies at **4.5MB**, but the spec allows 10MB PDFs. Routing the raw file through Express would silently fail for anything over ~4.5MB. Instead:

1. The browser asks our backend for a *signed upload payload* (`POST /api/upload/signature`) — a `timestamp` + `public_id` signed with the Cloudinary API secret. The secret itself never leaves the server.
2. The browser uploads the PDF directly to Cloudinary's upload API (`https://api.cloudinary.com/v1_1/<cloud_name>/auto/upload`) using that signed payload, tracking progress via `XMLHttpRequest.upload.onprogress` (Cloudinary's endpoint doesn't support `fetch`'s upload-progress events).
3. The browser then calls `POST /api/upload` with just `{ publicId, filename }` — a tiny JSON payload.
4. The backend re-fetches the asset's real metadata from Cloudinary's Admin API (never trusting what the client claims about size/format), downloads the bytes, and does all the heavy lifting (extract → chunk → embed → persist).

This sidesteps the body-size limit the same way the Firebase Storage direct-upload approach did, just with Cloudinary as the target.

### Why a single Vercel project

`api/index.js` exports the Express app directly — Vercel's Node.js runtime accepts a plain `(req, res)` handler, and an Express app is exactly that. `vercel.json` rewrites `/api/*` to that function and falls back to `index.html` for client-side routing. One deploy, one URL, no CORS to configure.

**Caveat:** Vercel Hobby plan serverless functions have a 10-second execution limit (60s on Pro). Embedding a large PDF (many chunks, each a separate Gemini call — batched at concurrency 5) can exceed that. If you hit timeouts on big documents, either upgrade to Pro or reduce `concurrency`/chunk size in `server/lib/gemini.js`.

### Chunking

Gemini doesn't expose a lightweight local tokenizer, so token counts are approximated as `words × 1.33` (a standard rule of thumb for English). ~500 tokens ≈ 375 words per chunk, ~50 tokens ≈ 38 words of overlap. Chunks never span a page boundary, so every chunk has one accurate, citable page number.

### Retrieval

On each question: embed the query with Gemini, load all of the document's chunk embeddings from Firestore, score every one with cosine similarity, and take the top 5. This is a brute-force in-memory scan, which is exactly what the spec calls for — fine at the scale of a single document's chunks, and it avoids standing up a vector database.

### Streaming

`POST /api/chat/:documentId` responds with `text/event-stream`. It emits a `sources` event first (so the UI can show what's being cited before the answer finishes), then a `token` event per chunk of generated text, then a final `done` event with the full answer + sources (also what gets persisted to Firestore). The frontend reads this with a manual `ReadableStream` reader rather than `EventSource`, because `EventSource` can't send the `Authorization` header our auth requires.

### Firestore schema

```
documents/{docId}
  userId, filename, cloudinaryUrl, cloudinaryPublicId, resourceType,
  status ('processing'|'ready'|'error'), pageCount, chunkCount, error, uploadedAt

documents/{docId}/chunks/{chunkIndex}
  text, embedding: number[], pageNumber, chunkIndex

documents/{docId}/messages/{messageId}
  role ('user'|'assistant'), content, sources: [{chunkIndex, pageNumber, snippet, score}], timestamp
```

Chunks and messages are written only by the backend via the Admin SDK (which bypasses security rules) — `firestore.rules` denies client writes to both subcollections outright and scopes all reads to the owning `userId`. Cloudinary asset ownership is verified server-side too: every `public_id` is minted under `users/{uid}/documents/...` and checked against the caller's uid before it's ever touched.

## Setup

### 1. Firebase project (Auth + Firestore only)

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com).
2. **Authentication** → Sign-in method → enable **Email/Password** and **Google**.
3. **Firestore Database** → create in production mode.
4. **Project settings** → **General** → add a Web app → copy the config values into `VITE_FIREBASE_*` in `.env`.
5. **Project settings** → **Service accounts** → **Generate new private key** → this JSON is your `FIREBASE_SERVICE_ACCOUNT_KEY`.
6. Deploy the security rules and indexes (requires the [Firebase CLI](https://firebase.google.com/docs/cli)):
   ```
   npm install -g firebase-tools
   firebase login
   firebase use --add          # pick your project
   firebase deploy --only firestore:rules,firestore:indexes
   ```

### 2. Cloudinary account

1. Sign up at [cloudinary.com](https://cloudinary.com) (the free tier is enough for development).
2. Dashboard home page shows **Cloud name**, **API Key**, and **API Secret** → these map directly to `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
3. No upload preset or folder setup needed — uploads are signed server-side per request (see Architecture above).

### 3. Gemini API key

Grab one from [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) → `GEMINI_API_KEY`.

### 4. Environment variables

```
cp .env.example .env
```

Fill in every value. For `FIREBASE_SERVICE_ACCOUNT_KEY`, paste the entire downloaded JSON file as a single line (or use `GOOGLE_APPLICATION_CREDENTIALS=/path/to/file.json` for local dev instead).

### 5. Install & run

```
npm install
npm run dev
```

This runs the Vite dev server (`:5173`) and the Express API (`:5174`) together; Vite proxies `/api/*` to the Express server. Open `http://localhost:5173`.

## Deploying to Vercel

```
npm install -g vercel
vercel
```

Set all variables from `.env` (both `VITE_*` and backend ones) as [Vercel environment variables](https://vercel.com/docs/projects/environment-variables) — for `VITE_*` vars this must be done *before* the build, since Vite inlines them at build time. Then:

```
vercel --prod
```

## Non-functional notes

- **Gemini errors**: embedding and generation calls retry with exponential backoff (`server/lib/retry.js`) on 429/503/500, and the error handler translates them into user-facing messages ("rate limit reached", "temporarily unavailable").
- **Gemini model availability**: Google retires model versions aggressively — by mid-2026 `gemini-1.5-flash` is gone entirely, and even `gemini-2.5-flash` (still listed by `ListModels`) 404s with "no longer available to new users" on some API keys. `GEMINI_CHAT_MODEL` defaults to `gemini-flash-latest`, an alias Google keeps pointed at whatever their current recommended flash-tier model is — this trades a little determinism for not breaking again on the next deprecation wave. If you want a pinned, reproducible model instead, list what your key can actually call and pin one explicitly:
  ```
  curl "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY"
  ```
  Note that `ListModels` can report a model as supporting `generateContent` even when it 404s for your specific key/project — the only reliable check is a live call.
- **File validation**: type and size are checked client-side (before upload starts) and again server-side against Cloudinary's own Admin API response (real `bytes`/`format`, not what the client claims) — never trust the client alone.
- **Auth**: every `/api/*` route except `/api/health` requires a valid Firebase ID token; ownership (`userId == req.uid` for Firestore docs, `public_id` prefix for Cloudinary assets) is re-checked server-side on every document/chat/delete operation, independent of the Firestore rules.
