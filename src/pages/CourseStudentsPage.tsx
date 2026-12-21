import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { useSupabase } from '../hooks/useSupabase'

type Course = {
  id: number
  teacher_id: string
  name: string
}

type Student = {
  id: number
  first_name: string
  last_name: string
}

export default function CourseStudentsPage() {
  const course = useOutletContext<Course>()
  const supabase = useSupabase()
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadStudents() {
      setLoading(true)
      setErrorMessage(null)
      setStudents([])

      const { data: enrollments, error: enrollmentError } = await supabase
        .from('enrollments')
        .select('student_id')
        .eq('course_id', course.id)

      if (cancelled) return

      if (enrollmentError) {
        setErrorMessage(enrollmentError.message)
        setLoading(false)
        return
      }

      const studentIds = (enrollments ?? []).map((enrollment) => enrollment.student_id)
      if (studentIds.length === 0) {
        setLoading(false)
        return
      }

      const { data, error } = await supabase
        .from('students')
        .select('id, first_name, last_name')
        .in('id', studentIds)
        .order('first_name')
        .order('last_name')

      if (cancelled) return

      if (error) {
        setErrorMessage(error.message)
      } else {
        setStudents(data ?? [])
      }
      setLoading(false)
    }

    loadStudents()
    return () => {
      cancelled = true
    }
  }, [course.id, supabase])

  return (
    <>
      <h2>Students</h2>
      {loading ? (
        <p>Loading students...</p>
      ) : errorMessage ? (
        <p>Could not load students: {errorMessage}</p>
      ) : students.length === 0 ? (
        <p>No students enrolled in this course yet.</p>
      ) : (
        <ul className="course-student-list">
          {students.map((student) => (
            <li key={student.id}>
              {[student.first_name, student.last_name].filter(Boolean).join(' ')}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
