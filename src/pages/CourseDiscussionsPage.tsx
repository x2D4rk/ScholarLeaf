import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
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
const discussionCache = new Map<number, DiscussionMessage[]>()
const canadianTimeZones = new Set([
  'America/Atikokan',
  'America/Blanc-Sablon',
  'America/Cambridge_Bay',
  'America/Creston',
  'America/Dawson',
  'America/Dawson_Creek',
  'America/Edmonton',
  'America/Fort_Nelson',
  'America/Glace_Bay',
  'America/Goose_Bay',
  'America/Halifax',
  'America/Inuvik',
  'America/Iqaluit',
  'America/Moncton',
  'America/Rankin_Inlet',
  'America/Regina',
  'America/Resolute',
  'America/St_Johns',
  'America/Swift_Current',
  'America/Toronto',
  'America/Vancouver',
  'America/Whitehorse',
  'America/Winnipeg',
])
const localTimeOptions = new Intl.DateTimeFormat().resolvedOptions()
const localTimeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  ...(canadianTimeZones.has(localTimeOptions.timeZone)
    ? { hour12: true }
    : {}),
})

function areMessagesGrouped(previous: DiscussionMessage | undefined, current: DiscussionMessage) {
  if (!previous || previous.author_id !== current.author_id) return false
  const previousDate = new Date(previous.created_at)
  const currentDate = new Date(current.created_at)
  return previousDate.toDateString() === currentDate.toDateString() &&
    currentDate.getTime() - previousDate.getTime() < 5 * 60 * 1000
}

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

function formatLocalTime(value: string) {
  return localTimeFormatter.format(new Date(value))
}

export default function CourseDiscussionsPage() {
  const { id: courseId, teacher_id: teacherId, isStaff } =
    useOutletContext<{ id: number; teacher_id: string; isStaff: boolean }>()
  const { user } = useUser()
  const { session } = useSession()
  const supabase = useSupabase()
  const [messages, setMessages] = useState<DiscussionMessage[]>(
    () => discussionCache.get(courseId) ?? [],
  )
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(() => !discussionCache.has(courseId))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [liveError, setLiveError] = useState<string | null>(null)
  const [postError, setPostError] = useState<string | null>(null)
  const [retryDeadline, setRetryDeadline] = useState<number | null>(null)
  const [retrySeconds, setRetrySeconds] = useState<number | null>(null)
  const [posting, setPosting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deletingMessageId, setDeletingMessageId] = useState<number | null>(null)
  const [actionMessage, setActionMessage] = useState<DiscussionMessage | null>(null)
  const [shiftPressed, setShiftPressed] = useState(false)
  const [actionSheetOffset, setActionSheetOffset] = useState(0)
  const [actionSheetClosing, setActionSheetClosing] = useState(false)
  const active = useRef(false)
  const requestId = useRef(0)
  const messageInput = useRef<HTMLTextAreaElement>(null)
  const focusAfterPost = useRef(false)
  const messageArea = useRef<HTMLDivElement>(null)
  const followMessages = useRef(true)
  const holdTimer = useRef<number | null>(null)
  const holdOrigin = useRef<{ x: number; y: number } | null>(null)
  const actionSheet = useRef<HTMLDialogElement>(null)
  const actionSheetSwipe = useRef<{ y: number; pointerId: number } | null>(null)
  const canDeleteMessages = isStaff && user?.id === teacherId

  useEffect(() => {
    if (retryDeadline === null) return

    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((retryDeadline - performance.now()) / 1000))
      setRetrySeconds(remaining)
      if (remaining === 0) window.clearInterval(timer)
    }, 250)

    return () => window.clearInterval(timer)
  }, [retryDeadline])

  useLayoutEffect(() => {
    const area = messageArea.current
    if (area && followMessages.current) area.scrollTop = area.scrollHeight
  }, [messages])

  useLayoutEffect(() => {
    const input = messageInput.current
    if (!input) return
    input.style.height = 'auto'
    const minimumHeight = Number.parseFloat(getComputedStyle(input).minHeight)
    const twoLineHeight = minimumHeight + Number.parseFloat(getComputedStyle(input).lineHeight)
    if (input.scrollHeight > twoLineHeight) {
      input.style.height = `${Math.min(input.scrollHeight, 160)}px`
    }
  }, [draft])

  useEffect(() => () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
  }, [])

  useEffect(() => {
    const dialog = actionSheet.current
    if (!dialog) return
    if (actionMessage && !dialog.open) {
      setActionSheetClosing(false)
      setActionSheetOffset(0)
      dialog.showModal()
    }
    if (!actionMessage && dialog.open) dialog.close()
  }, [actionMessage])

  useEffect(() => {
    if (!posting && focusAfterPost.current) {
      focusAfterPost.current = false
      const input = messageInput.current
      input?.focus({ preventScroll: true })
      window.setTimeout(() => input?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 50)
    }
  }, [draft, posting])

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    function updateVisibleHeight() {
      document.documentElement.style.setProperty(
        '--discussion-viewport-height',
        `${viewport?.height ?? window.innerHeight}px`,
      )
    }

    updateVisibleHeight()
    viewport.addEventListener('resize', updateVisibleHeight)
    viewport.addEventListener('scroll', updateVisibleHeight)
    return () => {
      viewport.removeEventListener('resize', updateVisibleHeight)
      viewport.removeEventListener('scroll', updateVisibleHeight)
      document.documentElement.style.removeProperty('--discussion-viewport-height')
    }
  }, [])

  useEffect(() => {
    if (!canDeleteMessages) return

    function updateShift(event: KeyboardEvent) {
      setShiftPressed(event.shiftKey)
    }

    function clearShift() {
      setShiftPressed(false)
    }

    window.addEventListener('keydown', updateShift)
    window.addEventListener('keyup', updateShift)
    window.addEventListener('blur', clearShift)
    return () => {
      window.removeEventListener('keydown', updateShift)
      window.removeEventListener('keyup', updateShift)
      window.removeEventListener('blur', clearShift)
    }
  }, [canDeleteMessages])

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
      const nextMessages = (data ?? []).reverse()
      discussionCache.set(courseId, nextMessages)
      setMessages(nextMessages)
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
    setRetryDeadline(null)
    setRetrySeconds(null)
    const { error } = await supabase
      .from('discussion_messages')
      .insert({ course_id: courseId, body })

    if (!active.current) return
    if (error) {
      setPosting(false)
      setPostError(error.message)
      if (error.hint === 'discussion_rate_limit') {
        const seconds = Number(error.details)
        if (error.details && Number.isInteger(seconds) && seconds > 0 && seconds <= 30) {
          setRetrySeconds(seconds)
          setRetryDeadline(performance.now() + seconds * 1000)
        } else {
          console.error('Invalid discussion rate-limit retry time:', error.details)
        }
      }
      return
    }
    focusAfterPost.current = true
    followMessages.current = true
    setPosting(false)
    setDraft('')
    await loadMessages()
  }

  function closeActionSheet(force = false) {
    if ((!force && deletingMessageId !== null) || actionSheetClosing) return
    setActionSheetClosing(true)
    setActionSheetOffset(window.innerHeight)
    window.setTimeout(() => {
      setActionMessage(null)
      setActionSheetOffset(0)
      setActionSheetClosing(false)
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180)
  }

  async function deleteMessage(messageId: number) {
    if (deletingMessageId !== null) return

    setDeletingMessageId(messageId)
    setDeleteError(null)
    const { data, error } = await supabase
      .from('discussion_messages')
      .delete()
      .eq('course_id', courseId)
      .eq('id', messageId)
      .select('id')

    if (!active.current) return
    setDeletingMessageId(null)
    if (error) {
      setDeleteError(`Could not delete message: ${error.message}`)
      return
    }
    if (!data?.length) {
      setDeleteError('No message was deleted. It may have already been removed or you may not have permission.')
      return
    }

    requestId.current++
    setMessages((current) => {
      const nextMessages = current.filter((message) => message.id !== messageId)
      discussionCache.set(courseId, nextMessages)
      return nextMessages
    })
    closeActionSheet(true)
    await loadMessages()
  }

  function startActionSheetSwipe(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' || deletingMessageId !== null) return
    event.currentTarget.setPointerCapture(event.pointerId)
    actionSheetSwipe.current = { y: event.clientY, pointerId: event.pointerId }
    setActionSheetClosing(false)
  }

  function moveActionSheetSwipe(event: ReactPointerEvent<HTMLDivElement>) {
    const start = actionSheetSwipe.current
    if (!start || start.pointerId !== event.pointerId) return
    setActionSheetOffset(Math.max(0, event.clientY - start.y))
  }

  function finishActionSheetSwipe(event: ReactPointerEvent<HTMLDivElement>) {
    const start = actionSheetSwipe.current
    if (!start || start.pointerId !== event.pointerId) return
    actionSheetSwipe.current = null
    if (event.clientY - start.y > 80) {
      closeActionSheet()
    } else {
      setActionSheetClosing(true)
      setActionSheetOffset(0)
      window.setTimeout(() => setActionSheetClosing(false), 180)
    }
  }

  function startMobileMessageActions(
    message: DiscussionMessage,
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    if (!canDeleteMessages || event.pointerType === 'mouse' || event.target instanceof Element && event.target.closest('button')) return
    holdOrigin.current = { x: event.clientX, y: event.clientY }
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    holdTimer.current = window.setTimeout(() => {
      holdOrigin.current = null
      navigator.vibrate?.(10)
      setDeleteError(null)
      setActionMessage(message)
    }, 450)
  }

  function cancelMobileDeleteHold() {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
    holdOrigin.current = null
  }

  function moveDuringMobileHold(event: ReactPointerEvent<HTMLDivElement>) {
    if (!holdOrigin.current) return
    const distance = Math.hypot(
      event.clientX - holdOrigin.current.x,
      event.clientY - holdOrigin.current.y,
    )
    if (distance > 10) cancelMobileDeleteHold()
  }

  return (
    <div
      className={`course-discussions${shiftPressed ? ' is-shift-pressed' : ''}`}
      onPointerEnter={(event) => {
        if (canDeleteMessages) setShiftPressed(event.shiftKey)
      }}
    >
      <h2 className="course-discussions-title">Discussions</h2>
      <div
        ref={messageArea}
        className="course-discussions-content"
        role="region"
        aria-label="Discussion messages"
        tabIndex={0}
        onScroll={(event) => {
          const area = event.currentTarget
          followMessages.current = area.scrollHeight - area.scrollTop - area.clientHeight <= 48
        }}
      >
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
        {loading ? null : messages.length === 0 && !loadError ? (
          <p className="course-discussions-status">No messages yet. Start the conversation!</p>
        ) : (
          <ol className="course-discussions-list" aria-label="Discussion messages">
            {messages.map((message, index) => {
              const previous = messages[index - 1]
              const next = messages[index + 1]
              const date = new Date(message.created_at)
              const newDay = !previous || new Date(previous.created_at).toDateString() !== date.toDateString()
              const grouped = areMessagesGrouped(previous, message)
              const hasGroupedNext = next && areMessagesGrouped(message, next)
              const isOwn = message.author_id === user?.id

              return (
                <li key={message.id}>
                  {newDay && <div className="course-discussions-date">{getDateLabel(message.created_at)}</div>}
                  <div
                    className={`course-discussions-message${isOwn ? ' is-own' : ''}${grouped ? ' is-grouped' : ''}${hasGroupedNext ? ' has-grouped-next' : ''}`}
                    onPointerDown={(event) => startMobileMessageActions(message, event)}
                    onPointerMove={moveDuringMobileHold}
                    onPointerUp={cancelMobileDeleteHold}
                    onPointerCancel={cancelMobileDeleteHold}
                    onPointerLeave={(event) => {
                      if (event.pointerType === 'mouse') return
                      cancelMobileDeleteHold()
                    }}
                    onContextMenu={(event) => {
                      if (matchMedia('(hover: none), (pointer: coarse)').matches) event.preventDefault()
                    }}
                  >
                    {!grouped && (
                      <span className={`course-discussions-avatar color-${getAvatarColor(message.author_id)}`} aria-hidden="true">
                        {getInitials(message.author_name)}
                      </span>
                    )}
                    <div className="course-discussions-bubble-wrap">
                      <div className={`course-discussions-meta${grouped ? ' is-visually-hidden' : ''}`}>
                        <strong>{isOwn ? 'You' : message.author_name}</strong>
                        <time dateTime={message.created_at}>
                          {formatLocalTime(message.created_at)}
                        </time>
                      </div>
                      <p className="course-discussions-bubble">{message.body}</p>
                    </div>
                    {canDeleteMessages && (
                      <button
                        type="button"
                        className="course-discussions-delete"
                        aria-label={`${deletingMessageId === message.id ? 'Deleting' : 'Delete'} message from ${message.author_name} at ${date.toLocaleString()}`}
                        title={deletingMessageId === message.id ? 'Deleting message...' : 'Delete message'}
                        disabled={deletingMessageId !== null}
                        onClick={() => void deleteMessage(message.id)}
                      >
                        <svg
                          aria-hidden="true"
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      {deleteError && <p className="course-discussions-error" role="alert">{deleteError}</p>}
      <form className="course-discussions-form" onSubmit={(event) => void postMessage(event)}>
        {postError && (
          <p className="course-discussions-error" role="alert">
            Could not post message: {postError}{' '}
            {retrySeconds !== null && (
              retrySeconds > 0 ? (
                <span aria-live="off">Try again in {retrySeconds} second{retrySeconds === 1 ? '' : 's'}.</span>
              ) : (
                <span role="status">You can try sending again now.</span>
              )
            )}
          </p>
        )}
        <div className="course-discussions-compose">
          <label className="is-visually-hidden" htmlFor="discussion-message">Your message</label>
          <textarea
            ref={messageInput}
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
        <p className="course-discussions-hint course-discussions-keyboard-hint">
          Enter to send · Shift + Enter for a new line
        </p>
        {canDeleteMessages && (
          <p className="course-discussions-hint course-discussions-delete-hint">Shift + hover to delete</p>
        )}
      </form>
      <dialog
        ref={actionSheet}
        className="course-discussions-action-sheet"
        aria-labelledby="discussion-message-actions-title"
        onCancel={(event) => {
          event.preventDefault()
          closeActionSheet()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeActionSheet()
        }}
      >
        {actionMessage && (
          <div
            className={`course-discussions-action-sheet-content${actionSheetClosing ? ' is-closing' : ''}`}
            style={{ transform: actionSheetOffset ? `translateY(${actionSheetOffset}px)` : undefined }}
          >
            <div
              className="course-discussions-action-sheet-drag-area"
              onPointerDown={startActionSheetSwipe}
              onPointerMove={moveActionSheetSwipe}
              onPointerUp={finishActionSheetSwipe}
              onPointerCancel={() => {
                actionSheetSwipe.current = null
                setActionSheetClosing(true)
                setActionSheetOffset(0)
              }}
            >
              <div className="course-discussions-action-sheet-handle" aria-hidden="true" />
              <span className="course-discussions-action-sheet-drag-label">Swipe down to close</span>
            </div>
            <h3 id="discussion-message-actions-title">Message actions</h3>
            <div className="course-discussions-action-sheet-preview">
              <strong>{actionMessage.author_name}</strong>
              <time dateTime={actionMessage.created_at}>{formatLocalTime(actionMessage.created_at)}</time>
              <p>{actionMessage.body}</p>
            </div>
            {deleteError && <p className="course-discussions-error" role="alert">{deleteError}</p>}
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(actionMessage.body)
                  closeActionSheet()
                } catch (error) {
                  console.error('Could not copy discussion message:', error)
                  setDeleteError('Could not copy this message. Check clipboard permissions and try again.')
                }
              }}
              disabled={deletingMessageId !== null}
            >
              Copy message
            </button>
            <button
              type="button"
              className="course-discussions-action-sheet-delete"
              onClick={() => void deleteMessage(actionMessage.id)}
              disabled={deletingMessageId !== null}
            >
              {deletingMessageId === actionMessage.id ? 'Deleting...' : 'Delete message'}
            </button>
            <button
              type="button"
              className="course-discussions-action-sheet-cancel"
              onClick={() => closeActionSheet()}
              disabled={deletingMessageId !== null}
            >
              Cancel
            </button>
          </div>
        )}
      </dialog>
    </div>
  )
}
