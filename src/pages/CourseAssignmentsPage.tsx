import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { useSupabase } from '../hooks/useSupabase'

type Course = {
  id: number
  teacher_id: string
  name: string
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

function getDueDateDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day)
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
  const supabase = useSupabase()
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [rosterError, setRosterError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadAssignments() {
      const [assignmentsResult, enrollmentsResult] = await Promise.all([
        supabase
          .from('assignments')
          .select('id, name, description, max_grade, due_date')
          .eq('course_id', course.id)
          .order('due_date', { ascending: true, nullsFirst: false }),
        supabase
          .from('enrollments')
          .select('student_id')
          .eq('course_id', course.id),
      ])

      if (cancelled) return

      if (assignmentsResult.error) {
        setErrorMessage(assignmentsResult.error.message)
        setLoading(false)
        return
      }

      setAssignments(assignmentsResult.data ?? [])

      if (enrollmentsResult.error) {
        setStudents([])
        setRosterError(`Could not load enrolled students: ${enrollmentsResult.error.message}`)
        setLoading(false)
        return
      }

      const studentIds = [...new Set((enrollmentsResult.data ?? []).map(({ student_id }) => student_id))]
      if (studentIds.length === 0) {
        setStudents([])
        setRosterError(null)
        setLoading(false)
        return
      }

      const { data: studentData, error: studentsError } = await supabase
        .from('students')
        .select('id, first_name, last_name')
        .in('id', studentIds)
        .order('first_name')
        .order('last_name')

      if (cancelled) return

      if (studentsError) {
        setStudents([])
        setRosterError(`Could not load enrolled students: ${studentsError.message}`)
      } else {
        setStudents(studentData ?? [])
        setRosterError(null)
      }
      setLoading(false)
    }

    void loadAssignments()
    return () => {
      cancelled = true
    }
  }, [course.id, supabase])

  const sortedAssignments = [...assignments].sort((a, b) => {
    if (!a.due_date) return b.due_date ? 1 : 0
    if (!b.due_date) return -1
    return a.due_date.localeCompare(b.due_date)
  })

  return (
    <div className="course-assignments-page">
      <header className="course-assignments-header">
        <h2>Assignments</h2>
        <button
          type="button"
          className="course-assignment-create-trigger"
        >
          + New assignment
        </button>
      </header>

      {loading ? (
        <p>Loading assignments...</p>
      ) : errorMessage ? (
        <p role="alert">Could not load assignments: {errorMessage}</p>
      ) : sortedAssignments.length === 0 ? (
        <p>No assignments in this course yet.</p>
      ) : (
        <>
          {rosterError && <p className="course-assignment-roster-error" role="alert">{rosterError}</p>}
          <div className="course-assignment-content">
            <ol className="course-assignment-timeline">
              {sortedAssignments.map((assignment) => (
                <li className="course-assignment-timeline-item" key={assignment.id}>
                  <div className="course-assignment-date">
                    <span>{formatDueDate(assignment.due_date)}</span>
                    <small>{formatDueDateRelative(assignment.due_date)}</small>
                  </div>
                  <span className="course-assignment-timeline-marker" aria-hidden="true" />
                  <div className="course-assignment-details">
                    <h3>{assignment.name}</h3>
                    <p>
                      {assignment.description || 'No description'}
                      {assignment.max_grade !== null && ` · ${assignment.max_grade} points`}
                    </p>
                    {students.length > 0 && (
                      <div className="course-assignment-students" aria-label="Students enrolled in this course">
                        {students.map((student) => {
                          const name = [student.first_name, student.last_name].filter(Boolean).join(' ')
                            || `Student ${student.id}`
                          const initials = `${student.first_name.trim().charAt(0)}${student.last_name.trim().charAt(0)}`
                            .toUpperCase() || student.id.toString().slice(-2)

                          return (
                            <span
                              className="course-assignment-student"
                              key={student.id}
                              title={name}
                              aria-label={name}
                              role="img"
                            >
                              {initials}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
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
          </div>
        </>
      )}

    </div>
  )
}
