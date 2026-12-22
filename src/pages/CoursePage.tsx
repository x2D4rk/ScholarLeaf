import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useParams } from 'react-router'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'

type Course = {
    id: number
    teacher_id: string
    name: string
}

type SectionCounts = {
    assignments: number | null
    students: number | null
}

type CoursePageProps = {
    onCourseNameChange: (name: string | null) => void
}

export default function CoursePage({ onCourseNameChange }: CoursePageProps) {
    const { courseId } = useParams()
    const { isLoaded, isSignedIn, user } = useUser()
    const supabase = useSupabase()
    const [course, setCourse] = useState<Course | null>(null)
    const [loading, setLoading] = useState(true)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)
    const [sectionCounts, setSectionCounts] = useState<SectionCounts>({
        assignments: null,
        students: null,
    })
    const [sectionCountError, setSectionCountError] = useState<string | null>(null)
    const onStudentsCountChange = useCallback((count: number) => {
        setSectionCounts((current) => ({ ...current, students: count }))
    }, [])
    const onAssignmentsCountChange = useCallback((change: number) => {
        setSectionCounts((current) => ({
            ...current,
            assignments: current.assignments === null ? null : current.assignments + change,
        }))
    }, [])

    useEffect(() => {
        onCourseNameChange(course?.name ?? null)
        return () => onCourseNameChange(null)
    }, [course?.name, onCourseNameChange])

    useEffect(() => {
        if (!isLoaded || !isSignedIn || !user) return

        let cancelled = false
        const teacherId = user.id

        async function loadSectionCounts(courseId: number) {
            const [assignmentsResult, enrollmentsResult] = await Promise.all([
                supabase
                    .from('assignments')
                    .select('id', { count: 'exact', head: true })
                    .eq('course_id', courseId),
                supabase
                    .from('enrollments')
                    .select('student_id', { count: 'exact', head: true })
                    .eq('course_id', courseId),
            ])

            if (cancelled) return

            setSectionCounts({
                assignments: assignmentsResult.error ? null : assignmentsResult.count ?? 0,
                students: enrollmentsResult.error ? null : enrollmentsResult.count ?? 0,
            })

            const countErrors = [
                assignmentsResult.error?.message,
                enrollmentsResult.error?.message,
            ].filter((message): message is string => Boolean(message))
            setSectionCountError(
                countErrors.length > 0
                    ? `Could not load sidebar counts: ${countErrors.join('; ')}`
                    : null,
            )
        }

        async function loadCourse() {
            setCourse(null)
            setSectionCounts({ assignments: null, students: null })
            setSectionCountError(null)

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
                setLoading(false)
                return
            }

            setCourse(data)
            setLoading(false)
            if (data) await loadSectionCounts(data.id)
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
        <div className="course-layout">
            <div className="course-layout-content">
                <aside className="course-sidebar">
                    <nav className="course-sidebar-nav" aria-label="Course sections">
                        <ul>
                            <li>
                                <NavLink to="discussions">
                                    <span>Discussions</span>
                                    <span className="course-sidebar-count">0</span>
                                </NavLink>
                            </li>
                            <li>
                                <NavLink to="assignments">
                                    <span>Assignments</span>
                                    <span className="course-sidebar-count">
                                        {sectionCounts.assignments ?? '—'}
                                    </span>
                                </NavLink>
                            </li>
                            <li>
                                <NavLink to="students">
                                    <span>Students</span>
                                    <span className="course-sidebar-count">
                                        {sectionCounts.students ?? '—'}
                                    </span>
                                </NavLink>
                            </li>
                        </ul>
                    </nav>
                    {sectionCountError && (
                        <p className="course-sidebar-error" role="alert">
                            {sectionCountError}
                        </p>
                    )}
                </aside>
                <section className="course-section">
                    <div className="course-page-content">
                        <Outlet context={{ ...course, onStudentsCountChange, onAssignmentsCountChange }} />
                    </div>
                </section>
            </div>
        </div>
    )
}