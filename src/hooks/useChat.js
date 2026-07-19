import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { apiGet } from '@/lib/api'
import { streamChat } from '@/lib/api'

export function useChat(documentId) {
  const [messages, setMessages] = useState([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [sending, setSending] = useState(false)

  const loadHistory = useCallback(async () => {
    if (!documentId) return
    setHistoryLoading(true)
    try {
      const { messages } = await apiGet(`/api/chat/${documentId}/history`)
      setMessages(messages)
    } catch (err) {
      toast.error(err.message || 'Failed to load chat history')
    } finally {
      setHistoryLoading(false)
    }
  }, [documentId])

  useEffect(() => {
    setMessages([])
    loadHistory()
  }, [loadHistory])

  async function sendMessage(question) {
    if (!question.trim() || sending) return
    setSending(true)

    const userMessage = { id: `local-user-${Date.now()}`, role: 'user', content: question, sources: [] }
    const assistantId = `local-assistant-${Date.now()}`
    setMessages((prev) => [...prev, userMessage, { id: assistantId, role: 'assistant', content: '', sources: [], pending: true }])

    try {
      await streamChat(documentId, question, {
        onSources: (sources) => {
          setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, sources } : m)))
        },
        onToken: (text) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + text } : m))
          )
        },
        onDone: (payload) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: payload.content, sources: payload.sources, pending: false } : m
            )
          )
        },
        onError: (message) => {
          toast.error(message || 'Failed to get an answer')
          setMessages((prev) => prev.filter((m) => m.id !== assistantId))
        },
      })
    } catch (err) {
      toast.error(err.message || 'Failed to get an answer')
      setMessages((prev) => prev.filter((m) => m.id !== assistantId))
    } finally {
      setSending(false)
    }
  }

  return { messages, historyLoading, sending, sendMessage }
}
