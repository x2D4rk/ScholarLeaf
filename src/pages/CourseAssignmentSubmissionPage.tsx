import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'
import { ensureStudentRow } from '../utils/ensureStudentRow'

const SUBMISSIONS_BUCKET = 'assignment-submissions'
const MAX_FILE_SIZE = 25 * 1024 * 1024

type Course = {
  id: number
  name: string
}

type Assignment = {
  id: number
  name: string
  description: string | null
  due_date: string | null
  max_grade: number | null
  submission_limit: number | null
}

type Submission = {
  id: number
  file_name: string | null
  storage_path: string | null
  submitted_at: string
}

function formatDueDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatTimeUntilDue(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return ''

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const daysUntil = Math.round((date.getTime() - today.getTime()) / 86_400_000)

  if (daysUntil === 0) return 'due today'
  if (daysUntil > 0) return `${daysUntil} day${daysUntil === 1 ? '' : 's'} left`
  return `${Math.abs(daysUntil)} day${daysUntil === -1 ? '' : 's'} overdue`
}

function formatFileSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${size} B`
}

export default function CourseAssignmentSubmissionPage() {
  const course = useOutletContext<Course>()
  const { assignmentId } = useParams()
  const { isLoaded, isSignedIn, user } = useUser()
  const supabase = useSupabase()
  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [studentId, setStudentId] = useState<number | null>(null)
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !user) return

    let cancelled = false
    const signedInUser = user

    async function loadSubmissionPage() {
      setLoading(true)
      setErrorMessage(null)
      setAssignment(null)
      setSubmissions([])

      if (!assignmentId || !/^\d+$/.test(assignmentId) || !Number.isSafeInteger(Number(assignmentId))) {
        setErrorMessage('Assignment not found.')
        setLoading(false)
        return
      }

      const studentResult = await ensureStudentRow(supabase, signedInUser)
      if (cancelled) return
      if (studentResult.error) {
        setErrorMessage(studentResult.error)
        setLoading(false)
        return
      }

      const [assignmentResult, submissionsResult] = await Promise.all([
        supabase
          .from('assignments')
          .select('id, name, description, due_date, max_grade, submission_limit')
          .eq('id', Number(assignmentId))
          .eq('course_id', course.id)
          .maybeSingle(),
        supabase
          .from('submissions')
          .select('id, file_name, storage_path, submitted_at')
          .eq('student_id', studentResult.studentId)
          .eq('assignment_id', Number(assignmentId))
          .order('submitted_at', { ascending: false }),
      ])

      if (cancelled) return

      if (assignmentResult.error) {
        setErrorMessage(`Could not load assignment: ${assignmentResult.error.message}`)
        setLoading(false)
        return
      }
      if (!assignmentResult.data) {
        setErrorMessage('Assignment not found or you are not enrolled in this course.')
        setLoading(false)
        return
      }
      if (submissionsResult.error) {
        setErrorMessage(`Could not load submissions: ${submissionsResult.error.message}`)
        setLoading(false)
        return
      }

      setStudentId(studentResult.studentId)
      setAssignment(assignmentResult.data)
      setSubmissions(submissionsResult.data ?? [])
      setLoading(false)
    }

    void loadSubmissionPage()
    return () => {
      cancelled = true
    }
  }, [assignmentId, course.id, isLoaded, isSignedIn, user, supabase])

  function chooseFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_FILE_SIZE) {
      setSelectedFile(null)
      setErrorMessage('Files must be 25 MB or smaller.')
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setSelectedFile(file)
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  async function submitFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!assignment || studentId === null || !user || !selectedFile) return

    if (assignment.submission_limit !== null && submissions.length >= assignment.submission_limit) {
      setErrorMessage('You have reached the submission limit for this assignment.')
      return
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      setErrorMessage('Files must be 25 MB or smaller.')
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    const safeFileName = selectedFile.name.replace(/[^\w.-]/g, '_') || 'submission'
    const storagePath = `${user.id}/${assignment.id}/${crypto.randomUUID()}-${safeFileName}`
    const { error: uploadError } = await supabase.storage
      .from(SUBMISSIONS_BUCKET)
      .upload(storagePath, selectedFile, {
        contentType: selectedFile.type || 'application/octet-stream',
        upsert: false,
      })

    if (uploadError) {
      setErrorMessage(`Could not upload file: ${uploadError.message}`)
      setIsSubmitting(false)
      return
    }

    const { data, error: submissionError } = await supabase
      .from('submissions')
      .insert({
        student_id: studentId,
        assignment_id: assignment.id,
        storage_path: storagePath,
        file_name: selectedFile.name,
      })
      .select('id, file_name, storage_path, submitted_at')
      .single()

    if (submissionError) {
      const { error: cleanupError } = await supabase.storage
        .from(SUBMISSIONS_BUCKET)
        .remove([storagePath])
      if (cleanupError) console.error('Could not remove unrecorded submission file:', cleanupError)
      setErrorMessage(`Could not save submission: ${submissionError.message}`)
      setIsSubmitting(false)
      return
    }

    setSubmissions((current) => [data, ...current])
    setSelectedFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setSuccessMessage('Your file was submitted.')
    setIsSubmitting(false)
  }

  const limitReached = Boolean(
    assignment &&
    assignment.submission_limit !== null &&
    submissions.length >= assignment.submission_limit,
  )

  return (
    <div className="course-assignment-submission-page">
      <nav className="course-assignment-breadcrumb" aria-label="Breadcrumb">
        <Link to={`/Course/${course.id}/assignments`}>← Assignments</Link>
      </nav>

      {loading ? (
        <p>Loading assignment...</p>
      ) : errorMessage && !assignment ? (
        <p role="alert">Could not load submission page: {errorMessage}</p>
      ) : assignment ? (
        <>
          <h2>{assignment.name}</h2>
          <div className="course-assignment-submission-meta">
            <span>
              {selectedFile ? 'Ready to submit' : submissions.length > 0 ? 'Submitted' : 'Not submitted'}
            </span>
            {assignment.due_date && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Due {formatDueDate(assignment.due_date)}
                  {` (${formatTimeUntilDue(assignment.due_date)})`}
                </span>
              </>
            )}
            {assignment.max_grade !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>{assignment.max_grade} points</span>
              </>
            )}
          </div>

          <hr className="course-assignment-submission-divider" />
          <section className="course-assignment-submission-instructions">
            <h3>Instructions</h3>
            <p>{assignment.description || 'No instructions provided.'}</p>
          </section>
          <hr className="course-assignment-submission-divider" />

          <form className="course-assignment-submission-form" onSubmit={(event) => void submitFile(event)}>
            <h3>Your file</h3>
            <input
              id="assignment-submission-file"
              type="file"
              ref={fileInputRef}
              className="course-assignment-submission-file-input"
              aria-label="Choose a submission file"
              tabIndex={-1}
              onChange={(event) => chooseFile(event.target.files?.[0])}
              disabled={isSubmitting || limitReached}
            />
            {selectedFile ? (
              <div className="course-assignment-submission-file-row">
                <div className="course-assignment-submission-file-details">
                  <span>{selectedFile.name}</span>
                  <small>{formatFileSize(selectedFile.size)}</small>
                </div>
                <button
                  type="button"
                  className="course-assignment-submission-remove"
                  onClick={() => {
                    setSelectedFile(null)
                    setErrorMessage(null)
                    setSuccessMessage(null)
                    if (fileInputRef.current) fileInputRef.current.value = ''
                  }}
                  disabled={isSubmitting}
                >
                  Remove
                </button>
              </div>
            ) : (
              <div
                className={`course-assignment-submission-dropzone${isDragging ? ' is-dragging' : ''}${limitReached ? ' is-disabled' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault()
                  if (!limitReached && !isSubmitting) setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setIsDragging(false)
                  if (!limitReached && !isSubmitting) chooseFile(event.dataTransfer.files[0])
                }}
              >
                <p>
                  Drag a file here, or{' '}
                  <button
                    type="button"
                    className="course-assignment-submission-browse"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting || limitReached}
                  >
                    browse
                  </button>
                </p>
                <small>25 MB maximum</small>
              </div>
            )}
            {errorMessage && <p className="course-assignment-submission-error" role="alert">{errorMessage}</p>}
            {successMessage && <p className="course-assignment-submission-success" role="status">{successMessage}</p>}
            <div className="course-assignment-submission-actions">
              <button type="submit" disabled={isSubmitting || !selectedFile || limitReached}>
                {isSubmitting ? 'Submitting...' : 'Submit file'}
              </button>
              <span>
                {selectedFile
                  ? "You can't change your file after submitting."
                  : limitReached
                  ? 'You have used all attempts.'
                  : assignment.submission_limit === null
                    ? 'Unlimited attempts.'
                    : `You have ${assignment.submission_limit - submissions.length} attempt${assignment.submission_limit - submissions.length === 1 ? '' : 's'}.`}
              </span>
            </div>
          </form>

          {submissions.length > 0 && (
            <section className="course-assignment-submission-history" aria-labelledby="submission-history-title">
              <h3 id="submission-history-title">Your submissions</h3>
              <ol>
                {submissions.map((submission) => (
                  <li key={submission.id}>
                    <span>{submission.file_name || 'Uploaded file'}</span>
                    <time dateTime={submission.submitted_at}>
                      {new Date(submission.submitted_at).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      ) : null}
    </div>
  )
}
