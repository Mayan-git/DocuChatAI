import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { MAX_FILE_BYTES } from '@/lib/cloudinaryUpload'

const STAGES = {
  uploading: 'Uploading PDF to storage…',
  processing: 'Extracting text, chunking & generating embeddings — this can take a bit for longer PDFs…',
}

export default function UploadDialog({ open, onOpenChange, onUpload }) {
  const [file, setFile] = useState(null)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)

  function reset() {
    setFile(null)
    setProgress(0)
    setBusy(false)
  }

  function handleFileChange(e) {
    const selected = e.target.files?.[0]
    if (!selected) return
    if (selected.type !== 'application/pdf') {
      toast.error('Only PDF files are supported')
      return
    }
    if (selected.size > MAX_FILE_BYTES) {
      toast.error('File exceeds the 10MB limit')
      return
    }
    setFile(selected)
  }

  async function handleUpload() {
    if (!file) return
    setBusy(true)
    setProgress(0)
    try {
      await onUpload(file, setProgress)
      toast.success(`${file.name} processed successfully`)
      reset()
      onOpenChange(false)
    } catch (err) {
      toast.error(err.message || 'Upload failed')
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          onOpenChange(next)
          if (!next) reset()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload a document</DialogTitle>
          <DialogDescription>PDF only, up to 10MB. We'll extract, chunk and embed it for chat.</DialogDescription>
        </DialogHeader>

        {!busy && (
          <div
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-input p-8 text-center hover:bg-accent/50"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {file ? file.name : 'Click to choose a PDF file'}
            </p>
            <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={handleFileChange} />
          </div>
        )}

        {busy && (
          <div className="space-y-2 py-2">
            <Progress value={progress} />
            <p className="text-sm text-muted-foreground">
              {progress < 65 ? STAGES.uploading : STAGES.processing}
            </p>
          </div>
        )}

        <Button onClick={handleUpload} disabled={!file || busy} className="w-full">
          {busy ? 'Processing…' : 'Upload & process'}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
