import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'

type Course = {
    id: number
    teacher_id: string
    name: string
}

export default function CoursePage() {
    const { courseId } = useParams()
    const { isLoaded, isSignedIn, user } = useUser()
    const supabase = useSupabase()
    const [course, setCourse] = useState<Course | null>(null)
    const [loading, setLoading] = useState(true)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)

    useEffect(() => {
        if (!isLoaded || !isSignedIn || !user) return

        let cancelled = false
        const teacherId = user.id

        async function loadCourse() {
            if (!courseId || !/^\d+$/.test(courseId) || !Number.isSafeInteger(Number(courseId))) {
                setErrorMessage('Course not found.')
                setLoading(false)
                return
            }

            setLoading(true)
            setErrorMessage(null)
            setCourse(null)

            const { data, error } = await supabase
                .from('courses')
                .select('id, teacher_id, name')
                .eq('id', Number(courseId))
                .eq('teacher_id', teacherId)
                .maybeSingle()

            if (cancelled) return

            if (error) {
                setErrorMessage(error.message)
            } else {
                setCourse(data)
            }
            setLoading(false)
        }

        loadCourse()

        return () => {
            cancelled = true
        }
    }, [courseId, isLoaded, isSignedIn, user, supabase])

    if (loading) return <p>Loading course...</p>
    if (errorMessage) return <p>Could not load course: {errorMessage}</p>
    if (!course) return <p>Course not found.</p>

    return (
        <>
            <h1>{course.name}</h1>
        </>
    )
}