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
}

export default function CourseAssignmentsPage() {
  const course = useOutletContext<Course>()
  const supabase = useSupabase()
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadAssignments() {
      setLoading(true)
      setErrorMessage(null)

      const { data, error } = await supabase
        .from('assignments')
        .select('id, name, description, max_grade')
        .eq('course_id', course.id)
        .order('name')

      if (cancelled) return

      if (error) {
        setErrorMessage(error.message)
      } else {
        setAssignments(data ?? [])
      }
      setLoading(false)
    }

    loadAssignments()
    return () => {
      cancelled = true
    }
  }, [course.id, supabase])

  return (
    <>
      <h2>Assignments</h2>
      {loading ? (
        <p>Loading assignments...</p>
      ) : errorMessage ? (
        <p>Could not load assignments: {errorMessage}</p>
      ) : assignments.length === 0 ? (
        <p>No assignments in this course yet.</p>
      ) : (
        <ul className="course-assignment-list">
          {assignments.map((assignment) => (
            <li key={assignment.id}>
              <strong>{assignment.name}</strong>
              {assignment.description && <p>{assignment.description}</p>}
              {assignment.max_grade !== null && <p>Maximum grade: {assignment.max_grade}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
