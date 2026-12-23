import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'
import DeleteAssignmentModal from '../components/DeleteAssignmentModal'
import { fetchAll } from '../utils/fetchAll'
import { ensureStudentRow } from '../utils/ensureStudentRow'

type Course = {
  id: number
  teacher_id: string
  name: string
  isStaff: boolean
  onAssignmentsCountChange: (change: number) => void
}

type Assignment = {
  id: number
  name: string
  description: string | null
  max_grade: number | null
  due_date: string | null
}

type Student = {
  id: number
  first_name: string
  last_name: string
}

type GradeStatus = {
  student_id: number
  assignment_id: number
}

type SubmissionStatus = {
  student_id: number
  assignment_id: number
}

type AssignmentsCache = {
  assignments: Assignment[]
  students: Student[]
  submittedAssignmentIds: Set<number>
  gradedStudentIdsByAssignment: Map<number, Set<number>>
  submittedStudentIdsByAssignment: Map<number, Set<number>>
}

const assignmentsCache = new Map<number, AssignmentsCache>()

function getDueDateDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day)
}

function isPastDue(value: string | null) {
  if (!value) return false

  const dueDate = getDueDateDate(value)
  if (Number.isNaN(dueDate.getTime())) return false

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return dueDate < today
}

function formatDueDate(value: string | null) {
  if (!value) return 'No due date'

  const date = getDueDateDate(value)
  if (Number.isNaN(date.getTime())) return 'Invalid due date'

  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)
}

function formatDueDateRelative(value: string | null) {
  if (!value) return ''

  const date = getDueDateDate(value)
  if (Number.isNaN(date.getTime())) return ''

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const daysUntil = Math.round((date.getTime() - today.getTime()) / 86_400_000)

  if (daysUntil === 0) return 'Due today'
  if (daysUntil > 0) return `In ${daysUntil} day${daysUntil === 1 ? '' : 's'}`
  return `${Math.abs(daysUntil)} day${daysUntil === -1 ? '' : 's'} ago`
}

export default function CourseAssignmentsPage() {
  const course = useOutletContext<Course>()
  const { isLoaded, isSignedIn, user } = useUser()
  const supabase = useSupabase()
  const cached = assignmentsCache.get(course.id)
  const [assignments, setAssignments] = useState<Assignment[]>(cached?.assignments ?? [])
  const [students, setStudents] = useState<Student[]>(cached?.students ?? [])
  const [submittedAssignmentIds, setSubmittedAssignmentIds] = useState<Set<number>>(
    () => cached?.submittedAssignmentIds ?? new Set(),
  )
  const [gradedStudentIdsByAssignment, setGradedStudentIdsByAssignment] =
    useState<Map<number, Set<number>>>(() => cached?.gradedStudentIdsByAssignment ?? new Map())
  const [submittedStudentIdsByAssignment, setSubmittedStudentIdsByAssignment] =
    useState<Map<number, Set<number>>>(() => cached?.submittedStudentIdsByAssignment ?? new Map())
  const [loading, setLoading] = useState(!cached)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [rosterError, setRosterError] = useState<string | null>(null)
  const [gradeStatusError, setGradeStatusError] = useState<string | null>(null)
  const [assignmentToDelete, setAssignmentToDelete] = useState<Assignment | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    if (!course.isStaff && !isLoaded) return

    let cancelled = false

    async function loadAssignments() {
      if (!assignmentsCache.has(course.id)) setLoading(true)
      setErrorMessage(null)
      setRosterError(null)
      setGradeStatusError(null)

      const assignmentsResult = await supabase
        .from('assignments')
        .select('id, name, description, max_grade, due_date')
        .eq('course_id', course.id)
        .order('due_date', { ascending: true, nullsFirst: false })

      if (cancelled) return

      if (assignmentsResult.error) {
        setErrorMessage(assignmentsResult.error.message)
        setLoading(false)
        return
      }

      const loadedAssignments = assignmentsResult.data ?? []
      setAssignments(loadedAssignments)

      if (!course.isStaff) {
        setStudents([])
        if (!isSignedIn || !user) {
          setGradeStatusError('Could not load your submission status: you are not signed in.')
          setLoading(false)
          return
        }

        const studentResult = await ensureStudentRow(supabase, user)
        if (cancelled) return
        if (studentResult.error) {
          setGradeStatusError(`Could not load your submission status: ${studentResult.error}`)
          setLoading(false)
          return
        }

        if (loadedAssignments.length > 0) {
          const submissionsResult = await supabase
            .from('submissions')
            .select('assignment_id')
            .eq('student_id', studentResult.studentId)
            .in('assignment_id', loadedAssignments.map(({ id }) => id))

          if (cancelled) return
          if (submissionsResult.error) {
            setGradeStatusError(
              `Could not load your submission status: ${submissionsResult.error.message}`,
            )
          } else {
            setSubmittedAssignmentIds(
              new Set((submissionsResult.data ?? []).map(({ assignment_id }) => assignment_id)),
            )
          }
        }
        setLoading(false)
        return
      }

      const enrollmentsResult = await fetchAll<{ student_id: number; students: Student | Student[] }>(
        (from, to) =>
          supabase
            .from('enrollments')
            .select('student_id, students!inner(id, first_name, last_name)')
            .eq('course_id', course.id)
            .order('student_id')
            .range(from, to),
      )

      if (cancelled) return

      if (enrollmentsResult.error) {
        setStudents([])
        setRosterError(`Could not load enrolled students: ${enrollmentsResult.error.message}`)
        setLoading(false)
        return
      }

      const studentData = enrollmentsResult.data
        .flatMap((row) => row.students)
        .sort((a, b) =>
          `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`),
        )
      const studentIds = studentData.map(({ id }) => id)
      if (studentIds.length === 0) {
        setStudents([])
        setRosterError(null)
        setLoading(false)
        return
      }

      {
        setStudents(studentData)
        setRosterError(null)

        if (loadedAssignments.length > 0) {
          const assignmentIds = loadedAssignments.map(({ id }) => id)
          const enrolledIds = new Set(studentIds)
          const [gradesResult, submissionsResult] = await Promise.all([
            fetchAll<GradeStatus>((from, to) =>
              supabase
                .from('grades')
                .select('student_id, assignment_id')
                .in('assignment_id', assignmentIds)
                .order('student_id')
                .order('assignment_id')
                .range(from, to),
            ),
            fetchAll<SubmissionStatus>((from, to) =>
              supabase
                .from('submissions')
                .select('student_id, assignment_id')
                .in('assignment_id', assignmentIds)
                .order('id')
                .range(from, to),
            ),
          ])

          if (cancelled) return

          const statusErrors = [
            gradesResult.error && `grades: ${gradesResult.error.message}`,
            submissionsResult.error && `submissions: ${submissionsResult.error.message}`,
          ].filter((message): message is string => Boolean(message))
          if (statusErrors.length > 0) {
            setGradeStatusError(`Could not load assignment statuses: ${statusErrors.join('; ')}`)
          }

          if (!gradesResult.error) {
            const gradedStudentsByAssignment = new Map<number, Set<number>>()
            for (const grade of gradesResult.data.filter(({ student_id }) => enrolledIds.has(student_id))) {
              const gradedStudentIds =
                gradedStudentsByAssignment.get(grade.assignment_id) ?? new Set<number>()
              gradedStudentIds.add(grade.student_id)
              gradedStudentsByAssignment.set(grade.assignment_id, gradedStudentIds)
            }
            setGradedStudentIdsByAssignment(gradedStudentsByAssignment)
          }

          if (!submissionsResult.error) {
            const submittedStudentsByAssignment = new Map<number, Set<number>>()
            for (const submission of submissionsResult.data.filter(({ student_id }) => enrolledIds.has(student_id))) {
              const submittedStudentIds =
                submittedStudentsByAssignment.get(submission.assignment_id) ?? new Set<number>()
              submittedStudentIds.add(submission.student_id)
              submittedStudentsByAssignment.set(submission.assignment_id, submittedStudentIds)
            }
            setSubmittedStudentIdsByAssignment(submittedStudentsByAssignment)
          }
        }
      }
      setLoading(false)
    }

    void loadAssignments()
    return () => {
      cancelled = true
    }
  }, [course.id, course.isStaff, isLoaded, isSignedIn, supabase, user])

  useEffect(() => {
    if (loading) return
    assignmentsCache.set(course.id, {
      assignments,
      students,
      submittedAssignmentIds,
      gradedStudentIdsByAssignment,
      submittedStudentIdsByAssignment,
    })
  }, [
    assignments,
    course.id,
    gradedStudentIdsByAssignment,
    loading,
    students,
    submittedAssignmentIds,
    submittedStudentIdsByAssignment,
  ])

  const sortedAssignments = [...assignments].sort((a, b) => {
    if (!a.due_date) return b.due_date ? 1 : 0
    if (!b.due_date) return -1
    return a.due_date.localeCompare(b.due_date)
  })

  async function deleteAssignment() {
    if (!assignmentToDelete) return

    setIsDeleting(true)
    setDeleteError(null)

    const { data: deletedRows, error } = await supabase
      .from('assignments')
      .delete()
      .eq('id', assignmentToDelete.id)
      .eq('course_id', course.id)
      .select('id')

    if (error) {
      setDeleteError(`Could not delete ${assignmentToDelete.name}: ${error.message}`)
      setIsDeleting(false)
      return
    }

    if (!deletedRows?.length) {
      setDeleteError(
        `No assignment was deleted. Check that a DELETE policy allows you to manage this course's assignments.`,
      )
      setIsDeleting(false)
      return
    }

    setAssignments((current) => current.filter((assignment) => assignment.id !== assignmentToDelete.id))
    course.onAssignmentsCountChange(-1)
    setAssignmentToDelete(null)
    setIsDeleting(false)
  }

  return (
    <div className="course-assignments-page">
      <header className="course-assignments-header">
        <h2>Assignments</h2>
        {course.isStaff && (
          <Link to="new" className="course-assignment-create-trigger">
            + New assignment
          </Link>
        )}
      </header>

      {loading ? null : errorMessage ? (
        <p role="alert">Could not load assignments: {errorMessage}</p>
      ) : sortedAssignments.length === 0 ? (
        <p>No assignments in this course yet.</p>
      ) : (
        <>
          {rosterError && <p className="course-assignment-roster-error" role="alert">{rosterError}</p>}
          {gradeStatusError && <p className="course-assignment-roster-error" role="alert">{gradeStatusError}</p>}
          <div className={`course-assignment-content${course.isStaff ? '' : ' is-student-view'}`}>
            <ol className="course-assignment-timeline">
              {sortedAssignments.map((assignment) => {
                const pastDue = isPastDue(assignment.due_date)

                return (
                  <li className="course-assignment-timeline-item" key={assignment.id}>
                  <div className="course-assignment-date">
                    <span>{formatDueDate(assignment.due_date)}</span>
                    <small>{formatDueDateRelative(assignment.due_date)}</small>
                  </div>
                  <span className="course-assignment-timeline-marker" aria-hidden="true" />
                  <div className="course-assignment-details">
                    <div className="course-assignment-title-row">
                      <h3>
                        {course.isStaff ? (
                          assignment.name
                        ) : (
                          <Link
                            className="course-assignment-title-link"
                            to={`/Course/${course.id}/assignments/${assignment.id}/submit`}
                          >
                            {assignment.name}
                          </Link>
                        )}
                      </h3>
                      {!course.isStaff && submittedAssignmentIds.has(assignment.id) && (
                        <span className="course-assignment-submitted-badge">Submitted</span>
                      )}
                      {course.isStaff && (
                        <details
                          className="course-assignment-actions"
                          onToggle={(event) => {
                            const currentMenu = event.currentTarget
                            if (!currentMenu.open) return

                            currentMenu
                              .closest('.course-assignment-timeline')
                              ?.querySelectorAll<HTMLDetailsElement>('details[open]')
                              .forEach((menu) => {
                                if (menu !== currentMenu) menu.open = false
                              })
                          }}
                        >
                          <summary aria-label={`Actions for ${assignment.name}`}>
                            <span aria-hidden="true">•••</span>
                          </summary>
                          <div className="course-assignment-actions-menu">
                            <Link
                              to={`/Course/${course.id}/assignments/${assignment.id}/grade`}
                              className="course-assignment-grade-menu-link"
                              aria-label={`Grade ${assignment.name}`}
                            >
                              <svg
                                className="course-assignment-grade-menu-icon"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="m14 5 5 5" />
                                <path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z" />
                              </svg>
                              Grade assignment
                            </Link>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open')
                                setDeleteError(null)
                                setAssignmentToDelete(assignment)
                              }}
                            >
                              <svg
                                className="course-assignment-delete-icon"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M4 7h16" />
                                <path d="M10 11v6M14 11v6" />
                                <path d="m6 7 1 13h10l1-13" />
                                <path d="M9 7V4h6v3" />
                              </svg>
                              Delete assignment
                            </button>
                          </div>
                        </details>
                      )}
                    </div>
                    <p>
                      {assignment.description || 'No description'}
                      {assignment.max_grade !== null && ` · ${assignment.max_grade} points`}
                    </p>
                    {course.isStaff && students.length > 0 && (
                      <div className="course-assignment-students" aria-label="Students enrolled in this course">
                        {students.map((student) => {
                          const name = [student.first_name, student.last_name].filter(Boolean).join(' ')
                            || `Student ${student.id}`
                          const initials = `${student.first_name.trim().charAt(0)}${student.last_name.trim().charAt(0)}`
                            .toUpperCase() || student.id.toString().slice(-2)
                          const isGraded =
                            gradedStudentIdsByAssignment.get(assignment.id)?.has(student.id) ?? false
                          const isSubmitted =
                            submittedStudentIdsByAssignment.get(assignment.id)?.has(student.id) ?? false
                          const statusClass = isGraded ? ' is-graded' : isSubmitted ? ' is-submitted' : ''

                          return (
                            <Link
                              to={`/Course/${course.id}/assignments/${assignment.id}/grade?studentId=${student.id}`}
                              className={`course-assignment-student${pastDue ? ' is-past-due' : ''}${statusClass}`}
                              key={student.id}
                              aria-label={`Grade ${assignment.name} for ${name}`}
                              title={`Grade ${name}`}
                              data-student-name={name}
                            >
                              {initials}
                            </Link>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  </li>
                )
              })}
            </ol>
            {course.isStaff && (
              <aside className="course-assignment-legend-panel" aria-label="Student icon legend">
                <h3>Student status</h3>
                <ul className="course-assignment-legend">
                  <li>
                    <span className="course-assignment-legend-mark is-graded" aria-hidden="true" />
                    Graded
                  </li>
                  <li>
                    <span className="course-assignment-legend-mark is-to-grade" aria-hidden="true" />
                    To grade
                  </li>
                  <li>
                    <span className="course-assignment-legend-mark is-missing" aria-hidden="true" />
                    Missing
                  </li>
                  <li>
                    <span className="course-assignment-legend-mark is-not-submitted" aria-hidden="true" />
                    Not submitted yet
                  </li>
                </ul>
              </aside>
            )}
          </div>
        </>
      )}
      {assignmentToDelete && (
        <DeleteAssignmentModal
          assignmentName={assignmentToDelete.name}
          errorMessage={deleteError}
          isDeleting={isDeleting}
          onCancel={() => setAssignmentToDelete(null)}
          onConfirm={() => void deleteAssignment()}
        />
      )}
    </div>
  )
}
