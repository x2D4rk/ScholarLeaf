import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSupabase } from '../hooks/useSupabase'
import { fetchAll } from '../utils/fetchAll'
import { calculateCurrentGrades, type AssignmentMaximum, type StudentAssignmentGrade } from '../utils/grades'

type Student = {
  id: number
  first_name: string
  last_name: string
}

type Assignment = AssignmentMaximum & {
  name: string
  due_date: string | null
}

type Grade = {
  assignment_id: number
  score: number
}

type Submission = {
  id: number
  assignment_id: number
  file_name: string | null
  submitted_at: string
}

type AssignmentProgress = Assignment & {
  score: number | null
  submissions: Submission[]
}

type StudentOverviewDialogProps = {
  courseId: number
  courseName: string
  student: Student
  onClose: () => void
}

function isPastDue(value: string | null) {
  if (!value) return false

  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const dueDate = new Date(year, month - 1, day)
  if (Number.isNaN(dueDate.getTime())) return false

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return dueDate < today
}

function formatDate(value: string | null) {
  if (!value) return 'No due date'

  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return 'Invalid date'

  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function getStudentName(student: Student) {
  return [student.first_name, student.last_name].filter(Boolean).join(' ') || `Student ${student.id}`
}

export default function StudentOverviewDialog({
  courseId,
  courseName,
  student,
  onClose,
}: StudentOverviewDialogProps) {
  const supabase = useSupabase()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [assignments, setAssignments] = useState<AssignmentProgress[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadOverview() {
      setLoading(true)
      setErrorMessage(null)
      setAssignments([])

      const assignmentsResult = await supabase
        .from('assignments')
        .select('id, name, due_date, max_grade')
        .eq('course_id', courseId)
        .order('due_date', { ascending: true, nullsFirst: false })

      if (cancelled) return
      if (assignmentsResult.error) {
        setErrorMessage(`Could not load assignments: ${assignmentsResult.error.message}`)
        setLoading(false)
        return
      }

      const assignmentRows = (assignmentsResult.data ?? []) as Assignment[]
      if (assignmentRows.length === 0) {
        setLoading(false)
        return
      }

      const assignmentIds = assignmentRows.map(({ id }) => id)
      const [gradesResult, submissionsResult] = await Promise.all([
        supabase
          .from('grades')
          .select('assignment_id, score')
          .eq('student_id', student.id)
          .in('assignment_id', assignmentIds),
        fetchAll<Submission>((from, to) =>
          supabase
            .from('submissions')
            .select('id, assignment_id, file_name, submitted_at')
            .eq('student_id', student.id)
            .in('assignment_id', assignmentIds)
            .order('submitted_at', { ascending: false })
            .order('id')
            .range(from, to),
        ),
      ])

      if (cancelled) return
      const dataErrors = [
        gradesResult.error && `grades: ${gradesResult.error.message}`,
        submissionsResult.error && `submissions: ${submissionsResult.error.message}`,
      ].filter((message): message is string => Boolean(message))
      if (dataErrors.length > 0) {
        setErrorMessage(`Could not load student progress: ${dataErrors.join('; ')}`)
        setLoading(false)
        return
      }

      const gradeRows = (gradesResult.data ?? []) as Grade[]
      const gradesByAssignment = new Map(gradeRows.map((grade) => [grade.assignment_id, grade.score]))
      const submissionsByAssignment = new Map<number, Submission[]>()
      for (const submission of submissionsResult.data) {
        const submissionList = submissionsByAssignment.get(submission.assignment_id) ?? []
        submissionList.push(submission)
        submissionsByAssignment.set(submission.assignment_id, submissionList)
      }

      setAssignments(assignmentRows.map((assignment) => ({
        ...assignment,
        score: gradesByAssignment.get(assignment.id) ?? null,
        submissions: submissionsByAssignment.get(assignment.id) ?? [],
      })))
      setLoading(false)
    }

    void loadOverview()
    return () => {
      cancelled = true
    }
  }, [courseId, student.id, supabase])

  const gradeRows: StudentAssignmentGrade[] = assignments
    .filter((assignment) => assignment.score !== null)
    .map((assignment) => ({
      student_id: student.id,
      assignment_id: assignment.id,
      score: assignment.score!,
    }))
  const currentGrade = calculateCurrentGrades(assignments, gradeRows).get(student.id)
  const submittedCount = assignments.filter(({ submissions }) => submissions.length > 0).length
  const missingCount = assignments.filter(
    (assignment) => isPastDue(assignment.due_date) && assignment.score === null && assignment.submissions.length === 0,
  ).length

  return (
    <dialog
      ref={dialogRef}
      className="course-student-overview-dialog"
      aria-labelledby={`student-overview-title-${student.id}`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="course-student-overview-header">
        <div>
          <p className="course-student-overview-course">{courseName}</p>
          <h2 id={`student-overview-title-${student.id}`}>{getStudentName(student)}</h2>
          <p className="course-student-overview-id">Student ID: {student.id}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close student overview">
          ×
        </button>
      </header>

      {loading ? (
        <p>Loading student overview...</p>
      ) : errorMessage ? (
        <p role="alert">Could not load student overview: {errorMessage}</p>
      ) : (
        <>
          <section className="course-student-overview-summary" aria-label="Course progress summary">
            <div>
              <span>Current grade</span>
              <strong>{currentGrade === undefined ? '—' : `${currentGrade.toFixed(1)}%`}</strong>
            </div>
            <div>
              <span>Assignments</span>
              <strong>{assignments.length}</strong>
            </div>
            <div>
              <span>Submitted</span>
              <strong>{submittedCount}</strong>
            </div>
            <div>
              <span>Missing</span>
              <strong>{missingCount}</strong>
            </div>
          </section>

          <section className="course-student-overview-work" aria-labelledby="student-overview-work-title">
            <h3 id="student-overview-work-title">Assignment progress</h3>
            {assignments.length === 0 ? (
              <p>No assignments in this course yet.</p>
            ) : (
              <div className="course-student-overview-table-wrap">
                <table role="table">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th scope="col" role="columnheader">Assignment</th>
                      <th scope="col" role="columnheader">Due</th>
                      <th scope="col" role="columnheader">Status</th>
                      <th scope="col" role="columnheader">Grade</th>
                      <th scope="col" role="columnheader">Latest submission</th>
                      <th scope="col" role="columnheader" aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {assignments.map((assignment) => {
                      const latestSubmission = assignment.submissions[0]
                      const status = assignment.score !== null
                        ? 'Graded'
                        : latestSubmission
                          ? 'Submitted'
                          : isPastDue(assignment.due_date)
                            ? 'Missing'
                            : 'Not submitted'
                      const grade = assignment.score === null
                        ? '—'
                        : assignment.max_grade === null
                          ? `${assignment.score} pts`
                          : `${assignment.score} / ${assignment.max_grade}`

                      return (
                        <tr key={assignment.id} role="row">
                          <th scope="row" role="rowheader">{assignment.name}</th>
                          <td role="cell">
                            <span className="mobile-table-label" aria-hidden="true">Due</span>
                            {formatDate(assignment.due_date)}
                          </td>
                          <td role="cell">
                            <span className="mobile-table-label" aria-hidden="true">Status</span>
                            <span className={`course-student-overview-status is-${status.toLowerCase().replaceAll(' ', '-')}`}>
                              {status}
                            </span>
                          </td>
                          <td role="cell">
                            <span className="mobile-table-label" aria-hidden="true">Grade</span>
                            {grade}
                          </td>
                          <td role="cell">
                            <span className="mobile-table-label" aria-hidden="true">Latest submission</span>
                            <span>
                              {latestSubmission ? (
                                <>
                                  <span>{latestSubmission.file_name || 'File submitted'}</span>
                                  <small>{new Date(latestSubmission.submitted_at).toLocaleString()}</small>
                                </>
                              ) : '—'}
                            </span>
                          </td>
                          <td role="cell">
                            <Link to={`/Course/${courseId}/assignments/${assignment.id}/grade?studentId=${student.id}`}>
                              Review
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="course-student-overview-note">
            The profile details currently available here are the student name and ID.
          </p>
        </>
      )}
    </dialog>
  )
}
