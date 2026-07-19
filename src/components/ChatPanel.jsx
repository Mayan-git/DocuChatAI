import { useEffect, useRef, useState } from 'react'
import { FileText, Send, User, Bot, BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useChat } from '@/hooks/useChat'

function Sources({ sources }) {
  if (!sources || sources.length === 0) return null
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {sources.map((s) => (
        <details key={s.chunkIndex} className="group">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-xs text-muted-foreground hover:bg-accent">
            <BookOpen className="h-3 w-3" /> Page {s.pageNumber}
          </summary>
          <div className="absolute z-10 mt-1 max-w-sm rounded-md border bg-popover p-2 text-xs text-popover-foreground shadow-md">
            {s.snippet}…
          </div>
        </details>
      ))}
    </div>
  )
}

function MessageBubble({ message }) {
  const isUser = message.role === 'user'
  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          isUser ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>
      <div className={`relative max-w-[75%] rounded-lg px-3 py-2 text-sm ${isUser ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
        <p className="whitespace-pre-wrap">
          {message.content}
          {message.pending && !message.content && <span className="animate-pulse">Thinking…</span>}
        </p>
        {!isUser && <Sources sources={message.sources} />}
      </div>
    </div>
  )
}

export default function ChatPanel({ document }) {
  const { messages, historyLoading, sending, sendMessage } = useChat(document?.id)
  const [input, setInput] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  if (!document) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
        <FileText className="h-10 w-10" />
        <p>Select a document to start chatting</p>
      </div>
    )
  }

  const notReady = document.status !== 'ready'

  async function handleSend() {
    if (!input.trim()) return
    const question = input
    setInput('')
    await sendMessage(question)
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b p-4">
        <h2 className="font-semibold">{document.filename}</h2>
        <p className="text-xs text-muted-foreground">
          {document.pageCount ? `${document.pageCount} pages · ${document.chunkCount} chunks` : document.status}
        </p>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {historyLoading && <p className="text-sm text-muted-foreground">Loading conversation…</p>}

        {!historyLoading && notReady && (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            {document.status === 'processing'
              ? 'This document is still processing. Chat will unlock once it\'s ready.'
              : `Processing failed: ${document.error || 'unknown error'}. Try re-uploading the file.`}
          </div>
        )}

        {!historyLoading && !notReady && messages.length === 0 && (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Ask a question about "{document.filename}" to get started.
          </div>
        )}

        {!historyLoading && messages.map((m) => <MessageBubble key={m.id} message={m} />)}
        <div ref={bottomRef} />
      </div>

      <div className="border-t p-4">
        <div className="flex items-end gap-2">
          <Textarea
            placeholder={notReady ? 'Document is not ready yet…' : 'Ask a question about this document…'}
            value={input}
            disabled={notReady || sending}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            className="min-h-[44px] resize-none"
          />
          <Button size="icon" onClick={handleSend} disabled={notReady || sending || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
