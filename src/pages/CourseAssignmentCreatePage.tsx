import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router'
import { useSupabase } from '../hooks/useSupabase'

type Course = {
  id: number
  teacher_id: string
  name: string
  onAssignmentsCountChange: (change: number) => void
}

export default function CourseAssignmentCreatePage() {
  const course = useOutletContext<Course>()
  const supabase = useSupabase()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [instructions, setInstructions] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [points, setPoints] = useState('50')
  const [submissionLimit, setSubmissionLimit] = useState('1')
  const [unlimitedSubmissions, setUnlimitedSubmissions] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function publishAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsPublishing(true)
    setErrorMessage(null)

    const { error } = await supabase.from('assignments').insert({
      course_id: course.id,
      name: title.trim(),
      description: instructions.trim() || null,
      due_date: dueDate,
      max_grade: Number(points),
      submission_limit: unlimitedSubmissions ? null : Number(submissionLimit),
    })

    if (error) {
      setErrorMessage(`Could not publish assignment: ${error.message}`)
      setIsPublishing(false)
      return
    }

    course.onAssignmentsCountChange(1)
    navigate(`/Course/${course.id}/assignments`)
  }

  return (
    <div className="course-assignment-create-page">
      <nav className="course-assignment-breadcrumb" aria-label="Breadcrumb">
        <Link to={`/Course/${course.id}/assignments`}>Assignments</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">New</span>
      </nav>
      <h2>New assignment</h2>
      <form className="course-assignment-create-form" onSubmit={(event) => void publishAssignment(event)}>
        <label htmlFor="assignment-title">Title</label>
        <input
          id="assignment-title"
          type="text"
          placeholder="Enter an assignment title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          maxLength={120}
        />

        <label htmlFor="assignment-instructions">Instructions</label>
        <textarea
          id="assignment-instructions"
          placeholder="What should students do, and how will it be graded?"
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          rows={5}
        />

        <div className="course-assignment-create-fields">
          <div>
            <label htmlFor="assignment-due-date">Due date</label>
            <input
              id="assignment-due-date"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="assignment-points">Points</label>
            <input
              id="assignment-points"
              type="number"
              min="0"
              step="any"
              value={points}
              onChange={(event) => setPoints(event.target.value)}
              required
            />
          </div>
        </div>

        <div className="course-assignment-submission-limit">
          <label htmlFor="assignment-submission-limit">Allowed submissions</label>
          <div className="course-assignment-submission-limit-controls">
            <input
              id="assignment-submission-limit"
              type="number"
              min="1"
              step="1"
              value={submissionLimit}
              onChange={(event) => setSubmissionLimit(event.target.value)}
              disabled={unlimitedSubmissions}
              required={!unlimitedSubmissions}
            />
            <label>
              <input
                type="checkbox"
                checked={unlimitedSubmissions}
                onChange={(event) => setUnlimitedSubmissions(event.target.checked)}
              />
              Unlimited
            </label>
          </div>
        </div>

        <p className="course-assignment-publish-note">
          Students will see this as soon as you publish.
        </p>
        {errorMessage && <p className="course-assignment-create-error" role="alert">{errorMessage}</p>}

        <div className="course-assignment-create-actions">
          <button type="submit" disabled={isPublishing}>
            {isPublishing ? 'Publishing...' : 'Publish'}
          </button>
          <Link to={`/Course/${course.id}/assignments`}>Cancel</Link>
        </div>
      </form>
    </div>
  )
}
