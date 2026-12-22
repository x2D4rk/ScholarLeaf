import { useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'
import CourseCard from './CourseCard'
import { ensureStudentRow } from '../utils/ensureStudentRow'
import { isStaffRole, isStudentRole } from '../utils/roles'

// Describes one row of the courses table
type Course = {
  id: number
  teacher_id: string
  name: string
  course_code: string | null
}

export default function CourseList() {
  const { isLoaded, isSignedIn, user } = useUser()
  const supabase = useSupabase()

  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    // Wait until Clerk has loaded and someone is signed in
    if (!isLoaded || !isSignedIn || !user) return

    let cancelled = false
    const signedInUser = user

    async function loadCourses() {
      setLoading(true)
      setErrorMessage(null)
      setCourses([])

      if (isStaffRole(signedInUser.publicMetadata.role)) {
        const { data, error } = await supabase
          .from('courses')
          .select('id, teacher_id, name, course_code')
          .eq('teacher_id', signedInUser.id)
          .order('name')

        if (cancelled) return
        if (error) setErrorMessage(error.message)
        else setCourses(data ?? [])
        setLoading(false)
        return
      }

      if (!isStudentRole(signedInUser.publicMetadata.role)) {
        if (!cancelled) {
          setErrorMessage('This account does not have a supported role.')
          setLoading(false)
        }
        return
      }

      const studentResult = await ensureStudentRow(supabase, signedInUser)
      if (cancelled) return
      if (studentResult.error) {
        setErrorMessage(studentResult.error)
        setLoading(false)
        return
      }

      const { data: enrollments, error: enrollmentError } = await supabase
        .from('enrollments')
        .select('course_id')
        .eq('student_id', studentResult.studentId)

      if (cancelled) return
      if (enrollmentError) {
        setErrorMessage(enrollmentError.message)
        setLoading(false)
        return
      }

      const courseIds = [...new Set((enrollments ?? []).map(({ course_id }) => course_id))]
      if (courseIds.length === 0) {
        setLoading(false)
        return
      }

      const { data, error } = await supabase
        .from('courses')
        .select('id, teacher_id, name, course_code')
        .in('id', courseIds)
        .order('name')

      if (cancelled) return
      if (error) setErrorMessage(error.message)
      else setCourses(data ?? [])
      setLoading(false)
    }

    void loadCourses()
    return () => {
      cancelled = true
    }
  }, [isLoaded, isSignedIn, user, supabase])

  let content
  if (loading) content = <p>Loading courses...</p>
  else if (errorMessage) content = <p role="alert">Could not load courses: {errorMessage}</p>
  else if (courses.length === 0) content = <p>No courses yet.</p>
  else {
    content = (
      <section className='course-list-container'>
        {courses.map((course) => (
          <CourseCard key={course.id} id={course.id} name={course.name} courseCode={course.course_code}/>
        ))}
      </section>
    )
  }

  return (
    <>
      <h1>My Courses</h1>
      {content}
    </>
  )
}
