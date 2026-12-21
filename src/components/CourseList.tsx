import { useEffect, useState } from 'react'
import { useUser } from '@clerk/react' // change to '@clerk/clerk-react' if that is what you have installed
import { useSupabase } from '../hooks/useSupabase'
import CourseCard from './CourseCard'

// Describes one row of the courses table
type Course = {
  id: number
  teacher_id: string
  name: string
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

    const teacherId = user.id

    async function loadCourses() {
      setLoading(true)

      const { data, error } = await supabase
        .from('courses')
        .select('id, teacher_id, name')
        .eq('teacher_id', teacherId)
        .order('name')

      if (error) {
        setErrorMessage(error.message)
      } else {
        setErrorMessage(null)
        setCourses(data ?? [])
      }

      setLoading(false)
    }

    loadCourses()
  }, [isLoaded, isSignedIn, user, supabase])

  if (loading) return <p>Loading courses...</p>
  if (errorMessage) return <p>Could not load courses: {errorMessage}</p>
  if (courses.length === 0) return <p>No courses yet.</p>

  return (
    <>
        <h1>My Courses</h1>
        <section className='course-list-container'>
            {courses.map((course) => (
            <CourseCard key={course.id} id={course.id} name={course.name}/>
            ))}
    
        </section>
    </>
   
  )
}