import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router'
import { useSession, useUser } from '@clerk/react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useSupabase } from '../hooks/useSupabase'

type DiscussionMessage = {
  id: number
  author_id: string
  author_name: string
  body: string
  created_at: string
}

const MESSAGE_LIMIT = 4000

function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || '?'
}

function getAvatarColor(authorId: string) {
  let value = 0
  for (const character of authorId) value = (value * 31 + character.charCodeAt(0)) >>> 0
  return value % 5
}

function getDateLabel(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return 'Today'
  today.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Yesterday'
  return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
}

export default function CourseDiscussionsPage() {
  const { id: courseId } = useOutletContext<{ id: number }>()
  const { user } = useUser()
  const { session } = useSession()
  const supabase = useSupabase()
  const [messages, setMessages] = useState<DiscussionMessage[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [liveError, setLiveError] = useState<string | null>(null)
  const [postError, setPostError] = useState<string | null>(null)
  const [posting, setPosting] = useState(false)
  const active = useRef(false)
  const requestId = useRef(0)

  const loadMessages = useCallback(async () => {
    const request = ++requestId.current
    const { data, error } = await supabase
      .from('discussion_messages')
      .select('id, author_id, author_name, body, created_at')
      .eq('course_id', courseId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(100)

    if (!active.current || request !== requestId.current) return
    if (error) {
      setLoadError(error.message)
    } else {
      setMessages((data ?? []).reverse())
      setLoadError(null)
    }
    setLoading(false)
  }, [courseId, supabase])

  useEffect(() => {
    active.current = true
    const requests = requestId
    // The state updates happen after the Supabase request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadMessages()
    const interval = window.setInterval(() => void loadMessages(), 15000)
    return () => {
      active.current = false
      requests.current++
      window.clearInterval(interval)
    }
  }, [loadMessages])

  useEffect(() => {
    let cancelled = false
    let channel: RealtimeChannel | null = null

    async function subscribeToMessages() {
      try {
        const token = await session?.getToken()
        if (!token) throw new Error('You must be signed in to receive live messages.')
        if (cancelled) return
        await supabase.realtime.setAuth(token)
        if (cancelled) return

        channel = supabase
          .channel(`discussions-${courseId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'discussion_messages',
              filter: `course_id=eq.${courseId}`,
            },
            () => void loadMessages(),
          )
          .subscribe((status, error) => {
            if (cancelled) return
            if (status === 'SUBSCRIBED') {
              setLiveError(null)
              void loadMessages()
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              setLiveError(error?.message ?? 'Connection unavailable.')
            }
          })
      } catch (error) {
        if (!cancelled) {
          setLiveError(error instanceof Error ? error.message : 'Could not connect to live updates.')
        }
      }
    }

    void subscribeToMessages()

    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [courseId, loadMessages, session, supabase])

  async function postMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || posting) return

    setPosting(true)
    setPostError(null)
    const { error } = await supabase
      .from('discussion_messages')
      .insert({ course_id: courseId, body })

    if (!active.current) return
    setPosting(false)
    if (error) {
      setPostError(error.message)
      return
    }
    setDraft('')
    await loadMessages()
  }

  return (
    <div className="course-discussions">
      <h2 className="course-discussions-title">Discussions</h2>
      <div className="course-discussions-content">
        {liveError && (
          <p className="course-discussions-error" role="status">
            Live updates unavailable: {liveError} Messages will refresh every 15 seconds.
          </p>
        )}
        {loadError && (
          <p className="course-discussions-error" role="alert">
            Could not load messages: {loadError}{' '}
            <button type="button" onClick={() => void loadMessages()}>Try again</button>
          </p>
        )}
        {loading ? (
          <p className="course-discussions-status">Loading messages...</p>
        ) : messages.length === 0 && !loadError ? (
          <p className="course-discussions-status">No messages yet. Start the conversation!</p>
        ) : (
          <ol className="course-discussions-list" aria-label="Discussion messages">
            {messages.map((message, index) => {
              const previous = messages[index - 1]
              const date = new Date(message.created_at)
              const newDay = !previous || new Date(previous.created_at).toDateString() !== date.toDateString()
              const grouped = !newDay && previous.author_id === message.author_id &&
                date.getTime() - new Date(previous.created_at).getTime() < 5 * 60 * 1000
              const isOwn = message.author_id === user?.id

              return (
                <li key={message.id}>
                  {newDay && <div className="course-discussions-date">{getDateLabel(message.created_at)}</div>}
                  <div className={`course-discussions-message${isOwn ? ' is-own' : ''}${grouped ? ' is-grouped' : ''}`}>
                    {!grouped && (
                      <span className={`course-discussions-avatar color-${getAvatarColor(message.author_id)}`} aria-hidden="true">
                        {getInitials(message.author_name)}
                      </span>
                    )}
                    <div className="course-discussions-bubble-wrap">
                      <div className={`course-discussions-meta${grouped ? ' is-visually-hidden' : ''}`}>
                        <strong>{isOwn ? 'You' : message.author_name}</strong>
                        <time dateTime={message.created_at}>
                          {date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                        </time>
                      </div>
                      <p className="course-discussions-bubble">{message.body}</p>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      <form className="course-discussions-form" onSubmit={(event) => void postMessage(event)}>
        {postError && <p className="course-discussions-error" role="alert">Could not post message: {postError}</p>}
        <div className="course-discussions-compose">
          <label className="is-visually-hidden" htmlFor="discussion-message">Your message</label>
          <textarea
            id="discussion-message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }}
            maxLength={MESSAGE_LIMIT}
            rows={1}
            placeholder="Write a message to your class..."
            disabled={posting}
            required
          />
          <button type="submit" disabled={posting || !draft.trim()}>
            {posting ? 'Sending...' : 'Send'}
          </button>
        </div>
        <p className="course-discussions-hint">Enter to send · Shift + Enter for a new line</p>
        <p className="course-discussions-hint">Showing the latest 100 messages · Refreshes automatically</p>
      </form>
    </div>
  )
}
