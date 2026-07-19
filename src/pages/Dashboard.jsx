import { useNavigate, useParams } from 'react-router-dom'
import DocumentSidebar from '@/components/DocumentSidebar'
import ChatPanel from '@/components/ChatPanel'
import { useDocuments } from '@/hooks/useDocuments'

export default function Dashboard() {
  const { documentId } = useParams()
  const navigate = useNavigate()
  const { documents, loading, uploadDocument, deleteDocument } = useDocuments()

  const selectedDocument = documents.find((d) => d.id === documentId) || null

  function handleSelect(id) {
    navigate(id ? `/app/${id}` : '/app')
  }

  return (
    <div className="flex h-screen">
      <DocumentSidebar
        documents={documents}
        loading={loading}
        selectedId={documentId}
        onSelect={handleSelect}
        uploadDocument={uploadDocument}
        deleteDocument={deleteDocument}
      />
      <ChatPanel document={selectedDocument} />
    </div>
  )
}
