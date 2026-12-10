import React, { useState, useEffect, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { 
  Send, 
  Sparkles, 
  ArrowLeft, 
  FileText, 
  ChevronDown,
  Loader2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion
} from 'lucide-react'
import { useChatStore } from '../store/useChatStore'
import { api } from '../services/api'

export default function Chat() {
  const { chatId } = useParams()
  const navigate = useNavigate()

  
  const {
    activeSession,
    messages,
    sending,
    loadSession,
    addMessage,
    appendToLastAssistantMessage,
    setLastAssistantCitations,
    setLastAssistantVerification,
    setSending,
  } = useChatStore()

  const [inputText, setInputText] = useState('')
  const [activeCitation, setActiveCitation] = useState(null)
  const [activeVerification, setActiveVerification] = useState(null)
  const [sessionError, setSessionError] = useState(null)
  const [docContext, setDocContext] = useState(null)

  const messageEndRef = useRef(null)

  
  useEffect(() => {
    if (!chatId) return
    loadSession(chatId).catch((err) => {
      setSessionError(err.message)
    })
  }, [chatId])

  
  useEffect(() => {
    if (!activeSession?.document_ids?.length) return
    const firstDocId = activeSession.document_ids[0]
    api.getDocumentContext(firstDocId)
      .then(setDocContext)
      .catch(() => {})
  }, [activeSession])

  
  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  
  const handleSend = async (queryText) => {
    const text = (queryText || inputText).trim()
    if (!text || sending) return
    setInputText('')
    setSessionError(null)

    
    addMessage({ id: Date.now() + '-u', role: 'user', content: text, citations: [] })
    
    addMessage({ id: Date.now() + '-a', role: 'assistant', content: '', citations: [] })

    setSending(true)
    try {
      await api.streamChatQuery({
        documentIds: activeSession?.document_ids || [],
        query: text,
        onCitations: (citations) => {
          setLastAssistantCitations(citations)
        },
        onToken: (token) => {
          appendToLastAssistantMessage(token)
        },
        onVerification: (verification) => {
          setLastAssistantVerification(verification)
        },
        onDone: async () => {
          setSending(false)
          
          if (activeSession?._id) {
            await api.addSessionMessage(activeSession._id, 'user', text).catch(() => {})
            const lastMsg = useChatStore.getState().messages.slice(-1)[0]
            await api.addSessionMessage(
              activeSession._id,
              'assistant',
              lastMsg?.content || '',
              lastMsg?.citations || [],
              lastMsg?.verification || null
            ).catch(() => {})
          }
        },
        onError: (errMsg) => {
          appendToLastAssistantMessage(errMsg)
          setSending(false)
        },
      })
    } catch (err) {
      setSessionError(err.message)
      setSending(false)
    }
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    handleSend()
  }

  
  if (sessionError && messages.length === 0) {
    return (
      <div className="h-[calc(100vh-4rem)] flex items-center justify-center p-8">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <AlertTriangle className="h-10 w-10 text-rose-400" />
          <p className="text-sm text-slate-300 font-semibold">Failed to load session</p>
          <p className="text-xs text-slate-500">{sessionError}</p>
          <button
            onClick={() => navigate('/dashboard')}
            className="px-4 py-2 bg-brand-600 text-white rounded-xl text-xs font-semibold hover:bg-brand-500 transition-colors"
          >
            Back to Library
          </button>
        </div>
      </div>
    )
  }

  const docNames = docContext?.filename || activeSession?.document_ids?.join(', ') || 'Loading...'

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-slate-950">
      
      <div className="h-14 px-6 border-b border-slate-900 flex items-center gap-4 bg-slate-900/40">
        <Link to="/dashboard" className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-semibold truncate">
            {activeSession?.title || 'Research Chat'}
          </h2>
          <p className="text-[10px] text-slate-500 truncate flex items-center gap-1.5">
            <FileText className="h-3 w-3 text-brand-400 shrink-0" />
            <span>{docNames}</span>
            {docContext?.page_count && (
              <span className="text-slate-600">· {docContext.page_count} pages</span>
            )}
          </p>
        </div>
        {sending && (
          <div className="flex items-center gap-1.5 text-[10px] text-brand-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Thinking...</span>
          </div>
        )}
      </div>

      
      {sessionError && (
        <div className="px-6 py-2 bg-rose-500/10 border-b border-rose-500/20 text-rose-400 text-[11px] flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{sessionError}</span>
        </div>
      )}

      
      {docContext?.summary && messages.length === 0 && (
        <div className="px-6 py-3 bg-brand-500/5 border-b border-brand-500/10">
          <p className="text-[11px] text-slate-400 leading-relaxed">
            <span className="font-semibold text-brand-400">Summary: </span>
            {docContext.summary}
          </p>
        </div>
      )}

      
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {messages.length === 0 && !sending && (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <div className="p-4 bg-brand-500/10 border border-brand-500/20 rounded-2xl">
              <Sparkles className="h-8 w-8 text-brand-400" />
            </div>
            <p className="text-sm font-semibold text-slate-300">Ask a research question</p>
            <p className="text-xs text-slate-500 max-w-xs">
              Type a question below. I'll answer using the content of your uploaded papers.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-4 max-w-3xl ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
          >
            {/* Avatar */}
            <div className={`h-8 w-8 rounded-lg shrink-0 flex items-center justify-center font-bold text-xs
              ${msg.role === 'user'
                ? 'bg-slate-800 text-slate-200'
                : 'bg-brand-500/10 text-brand-400 border border-brand-500/20'}`}
            >
              {msg.role === 'user' ? 'U' : <Sparkles className="h-3.5 w-3.5" />}
            </div>

            {/* Bubble */}
            <div className="space-y-3 min-w-0">
              <div className={`px-4 py-3 rounded-2xl text-xs leading-relaxed break-words shadow-sm
                ${msg.role === 'user'
                  ? 'bg-brand-600 text-white rounded-tr-none'
                  : 'bg-slate-900/70 border border-slate-800/80 rounded-tl-none text-slate-200'}`}
              >
                {msg.content || (
                  msg.role === 'assistant' && sending && (
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Generating response...</span>
                    </span>
                  )
                )}
              </div>

              {/* Citations & Hallucination Check Bar */}
              {(msg.citations?.length > 0 || msg.verification) && (
                <div className="flex flex-wrap items-center gap-2">
                  {msg.verification && (() => {
                    const v = msg.verification
                    const pct = typeof v.faithfulness_score === 'number'
                      ? `${Math.round(v.faithfulness_score * 100)}%`
                      : null
                    const badgeStyle =
                      v.verdict === 'grounded'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:border-emerald-400'
                        : v.verdict === 'partially_grounded'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:border-amber-400'
                          : v.verdict === 'hallucinated'
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:border-rose-400'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    const label =
                      v.verdict === 'grounded'
                        ? 'Grounded'
                        : v.verdict === 'partially_grounded'
                          ? 'Partially Grounded'
                          : v.verdict === 'hallucinated'
                            ? 'Hallucination Detected'
                            : 'Unverified'
                    const Icon =
                      v.verdict === 'grounded'
                        ? ShieldCheck
                        : v.verdict === 'unverifiable'
                          ? ShieldQuestion
                          : ShieldAlert

                    return (
                      <button
                        onClick={() => setActiveVerification(activeVerification === v ? null : v)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer ${badgeStyle}`}
                        title="Inspect claim-level grounding against top-k chunks"
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}{pct ? ` (${pct})` : ''}</span>
                        <ChevronDown className={`h-3 w-3 transition-transform ${activeVerification === v ? 'rotate-180' : ''}`} />
                      </button>
                    )
                  })()}

                  {msg.citations?.map((cite, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveCitation(activeCitation === cite ? null : cite)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-slate-900 border border-slate-800 hover:border-brand-500 text-slate-400 hover:text-brand-300 transition-all cursor-pointer"
                    >
                      <FileText className="h-3 w-3 text-brand-400" />
                      <span>{cite.filename} (pg. {cite.page})</span>
                      <ChevronDown className={`h-3 w-3 transition-transform ${activeCitation === cite ? 'rotate-180' : ''}`} />
                    </button>
                  ))}
                </div>
              )}

              {/* Expanded hallucination verification */}
              {activeVerification && msg.verification === activeVerification && (
                <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl space-y-2.5 max-w-lg">
                  <div className="flex justify-between items-center text-[10px] text-slate-400 border-b border-slate-800/60 pb-1.5">
                    <span className="font-semibold text-slate-200">Hallucination Check (vs. Top-K Chunks)</span>
                    <span className="text-[10px] text-slate-400">
                      {activeVerification.supported_claims?.length || 0} supported · {activeVerification.unsupported_claims?.length || 0} unsupported
                    </span>
                  </div>
                  {activeVerification.summary && (
                    <p className="text-[11px] text-slate-300 leading-relaxed">{activeVerification.summary}</p>
                  )}
                  {activeVerification.unsupported_claims?.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold text-rose-400">Unsupported / Hallucinated Claims</p>
                      <ul className="space-y-1">
                        {activeVerification.unsupported_claims.map((item, idx) => (
                          <li key={idx} className="text-[10px] text-rose-300/90 bg-rose-500/5 border border-rose-500/15 rounded-lg p-2">
                            <span className="font-medium">"{item.claim}"</span>
                            {item.reason && <span className="block text-rose-400/80 mt-0.5">{item.reason}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {activeVerification.supported_claims?.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold text-emerald-400">Supported Claims</p>
                      <ul className="space-y-1">
                        {activeVerification.supported_claims.map((item, idx) => (
                          <li key={idx} className="text-[10px] text-emerald-300/90 bg-emerald-500/5 border border-emerald-500/15 rounded-lg p-2">
                            <span>"{item.claim}"</span>
                            {item.source && <span className="block text-emerald-400/70 mt-0.5">Source: {item.source}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Expanded citation */}
              {activeCitation && msg.citations?.includes(activeCitation) && (
                <div className="p-3 bg-slate-900/40 border border-slate-800 rounded-xl space-y-2 max-w-md">
                  <div className="flex justify-between items-center text-[10px] text-slate-400 border-b border-slate-800/50 pb-1.5">
                    <span className="font-semibold">{activeCitation.filename} — Page {activeCitation.page}</span>
                    <span className="text-brand-400 font-bold uppercase tracking-wider text-[8px] border border-brand-500/20 px-1.5 py-0.5 rounded bg-brand-500/5">
                      Verbatim
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-relaxed italic">
                    "{activeCitation.snippet}"
                  </p>
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={messageEndRef} />
      </div>

      {/* Input panel */}
      <div className="p-4 border-t border-slate-900/80 bg-slate-900/40">
        <form onSubmit={handleFormSubmit} className="flex gap-3 max-w-3xl mx-auto">
          {/* Text input */}
          <input
            type="text"
            placeholder="Ask a research question..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={sending}
            className="flex-1 bg-slate-900 border border-slate-800 text-xs rounded-xl px-4 py-3 focus:outline-none focus:border-brand-500 disabled:opacity-40 text-slate-100 placeholder-slate-500 transition-colors"
          />

          {/* Send button */}
          <button
            type="submit"
            disabled={!inputText.trim() || sending}
            className="p-3 bg-brand-600 disabled:opacity-45 hover:bg-brand-500 text-white rounded-xl flex items-center justify-center cursor-pointer transition-colors shadow-lg shadow-brand-600/25"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </div>
  )
}
