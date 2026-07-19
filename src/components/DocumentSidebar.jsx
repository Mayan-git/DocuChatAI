import { useState } from 'react'
import { toast } from 'sonner'
import { FileText, Plus, Trash2, LogOut, Loader2, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAuth } from '@/context/AuthContext'
import UploadDialog from '@/components/UploadDialog'

function StatusBadge({ status }) {
  if (status === 'processing') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
        <Loader2 className="h-3 w-3 animate-spin" /> Processing
      </span>
    )
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-destructive">
        <AlertCircle className="h-3 w-3" /> Failed
      </span>
    )
  }
  return null
}

export default function DocumentSidebar({ documents, loading, selectedId, onSelect, uploadDocument, deleteDocument }) {
  const { user, signOut } = useAuth()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  async function handleDelete(e, id) {
    e.stopPropagation()
    if (!window.confirm('Delete this document and its entire chat history?')) return
    setDeletingId(id)
    try {
      await deleteDocument(id)
      if (selectedId === id) onSelect(null)
      toast.success('Document deleted')
    } catch (err) {
      toast.error(err.message || 'Failed to delete document')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-r bg-card">
      <div className="flex items-center justify-between border-b p-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileText className="h-4 w-4" />
          </div>
          <span className="font-semibold">DocuChat AI</span>
        </div>
        <Button size="icon" variant="ghost" title="Sign out" onClick={signOut}>
          <LogOut className="h-4 w-4" />
        </Button>
      </div>

      <div className="p-3">
        <Button className="w-full" onClick={() => setUploadOpen(true)}>
          <Plus className="mr-1 h-4 w-4" /> Upload document
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {loading && <p className="p-3 text-sm text-muted-foreground">Loading documents…</p>}

        {!loading && documents.length === 0 && (
          <div className="mx-2 mt-6 rounded-lg border border-dashed p-6 text-center">
            <FileText className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">No documents yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Upload a PDF to start chatting with it.</p>
          </div>
        )}

        {documents.map((doc) => (
          <button
            key={doc.id}
            onClick={() => onSelect(doc.id)}
            className={cn(
              'group mb-1 flex w-full flex-col gap-0.5 rounded-md p-3 text-left text-sm transition-colors hover:bg-accent',
              selectedId === doc.id && 'bg-accent'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{doc.filename}</span>
              <Trash2
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                onClick={(e) => handleDelete(e, doc.id)}
                aria-disabled={deletingId === doc.id}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString() : '—'}</span>
              <StatusBadge status={doc.status} />
            </div>
          </button>
        ))}
      </div>

      {user && (
        <div className="truncate border-t p-3 text-xs text-muted-foreground" title={user.email}>
          {user.email}
        </div>
      )}

      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} onUpload={uploadDocument} />
    </aside>
  )
}
