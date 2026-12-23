import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'
import { ensureStudentRow } from '../utils/ensureStudentRow'
import { isStaffRole, isStudentRole } from '../utils/roles'

type Course = {
    id: number
    teacher_id: string
    name: string
    isStaff: boolean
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
    const location = useLocation()
    const navigate = useNavigate()
    const { isLoaded, isSignedIn, user } = useUser()
    const supabase = useSupabase()
    const isStaff = isStaffRole(user?.publicMetadata.role)
    const [course, setCourse] = useState<Course | null>(null)
    const [loading, setLoading] = useState(true)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)
    const [sectionCounts, setSectionCounts] = useState<SectionCounts>({
        assignments: null,
        students: null,
    })
    const [sectionCountError, setSectionCountError] = useState<string | null>(null)
    const pageSwipe = useRef<{
        x: number
        y: number
        pointerId: number
        directionLocked: boolean
    } | null>(null)
    const visibleCourseTabs = isStaff
        ? ['discussions', 'assignments', 'students']
        : ['discussions', 'assignments']
    const onStudentsCountChange = useCallback((count: number) => {
        setSectionCounts((current) => ({ ...current, students: count }))
    }, [])
    const onAssignmentsCountChange = useCallback((change: number) => {
        setSectionCounts((current) => ({
            ...current,
            assignments: current.assignments === null ? null : current.assignments + change,
        }))
    }, [])

    function startPageSwipe(event: PointerEvent<HTMLElement>) {
        if (
            event.pointerType === 'mouse' ||
            !matchMedia('(max-width: 760px)').matches ||
            event.target instanceof Element && event.target.closest('textarea, dialog')
        ) return

        const path = location.pathname.replace(/\/+$/, '')
        if (!visibleCourseTabs.some((tab) => path.endsWith(`/${tab}`))) return
        pageSwipe.current = {
            x: event.clientX,
            y: event.clientY,
            pointerId: event.pointerId,
            directionLocked: false,
        }
    }

    function movePageSwipe(event: PointerEvent<HTMLElement>) {
        const start = pageSwipe.current
        if (!start) return
        const deltaX = event.clientX - start.x
        const deltaY = event.clientY - start.y

        if (!start.directionLocked) {
            if (Math.abs(deltaY) > 12 && Math.abs(deltaY) > Math.abs(deltaX)) {
                pageSwipe.current = null
                return
            }
            if (Math.abs(deltaX) > 18 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
                start.directionLocked = true
                event.currentTarget.setPointerCapture(start.pointerId)
            }
        }
        if (!start.directionLocked) return
        event.preventDefault()
    }

    function finishPageSwipe(event: PointerEvent<HTMLElement>) {
        const start = pageSwipe.current
        if (!start) return
        pageSwipe.current = null
        const deltaX = event.clientX - start.x
        const path = location.pathname.replace(/\/+$/, '')
        const currentIndex = visibleCourseTabs.findIndex((tab) => path.endsWith(`/${tab}`))
        if (currentIndex < 0) {
            return
        }
        const destinationIndex = start.directionLocked && Math.abs(deltaX) >= 70
            ? currentIndex + (deltaX < 0 ? 1 : -1)
            : -1
        const destination = destinationIndex >= 0 && destinationIndex < visibleCourseTabs.length
            ? visibleCourseTabs[destinationIndex]
            : null

        if (!destination) {
            return
        }

        navigate(`/Course/${courseId}/${destination}`)
    }

    useEffect(() => {
        onCourseNameChange(course?.name ?? null)
        return () => onCourseNameChange(null)
    }, [course?.name, onCourseNameChange])

    useEffect(() => {
        if (!isLoaded || !isSignedIn || !user) return

        let cancelled = false
        const signedInUser = user
        const accountRole = signedInUser.publicMetadata.role
        const staffAccount = isStaffRole(accountRole)

        async function loadSectionCounts(courseId: number) {
            const assignmentsQuery = supabase
                .from('assignments')
                .select('id', { count: 'exact', head: true })
                .eq('course_id', courseId)
            const enrollmentsQuery = staffAccount
                ? supabase
                    .from('enrollments')
                    .select('student_id', { count: 'exact', head: true })
                    .eq('course_id', courseId)
                : null
            const [assignmentsResult, enrollmentsResult] = await Promise.all([
                assignmentsQuery,
                enrollmentsQuery,
            ])

            if (cancelled) return

            setSectionCounts({
                assignments: assignmentsResult.error ? null : assignmentsResult.count ?? 0,
                students: !staffAccount
                    ? null
                    : enrollmentsResult?.error
                        ? null
                        : enrollmentsResult?.count ?? 0,
            })

            const countErrors = [
                assignmentsResult.error?.message,
                enrollmentsResult?.error?.message,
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

            if (!staffAccount && !isStudentRole(accountRole)) {
                setErrorMessage('This account does not have a supported role.')
                setLoading(false)
                return
            }

            setLoading(true)
            setErrorMessage(null)
            setCourse(null)

            if (!staffAccount) {
                const studentResult = await ensureStudentRow(supabase, signedInUser)
                if (cancelled) return
                if (studentResult.error) {
                    setErrorMessage(studentResult.error)
                    setLoading(false)
                    return
                }

                const { data: enrollment, error: enrollmentError } = await supabase
                    .from('enrollments')
                    .select('course_id')
                    .eq('course_id', Number(courseId))
                    .eq('student_id', studentResult.studentId)
                    .maybeSingle()

                if (cancelled) return
                if (enrollmentError) {
                    setErrorMessage(enrollmentError.message)
                    setLoading(false)
                    return
                }
                if (!enrollment) {
                    setLoading(false)
                    return
                }
            }

            const courseQuery = supabase
                .from('courses')
                .select('id, teacher_id, name')
                .eq('id', Number(courseId))
            const { data, error } = staffAccount
                ? await courseQuery.eq('teacher_id', signedInUser.id).maybeSingle()
                : await courseQuery.maybeSingle()

            if (cancelled) return

            if (error) {
                setErrorMessage(error.message)
                setLoading(false)
                return
            }

            setCourse(data ? { ...data, isStaff: staffAccount } : null)
            setLoading(false)
            if (data) await loadSectionCounts(data.id)
        }

        loadCourse()

        return () => {
            cancelled = true
        }
    }, [courseId, isLoaded, isSignedIn, user, isStaff, supabase])

    if (loading) return <p>Loading course...</p>
    if (errorMessage) return <p>Could not load course: {errorMessage}</p>
    if (!course) return <p>Course not found.</p>

    return (
        <div
            className="course-layout"
            onPointerDown={startPageSwipe}
            onPointerMove={movePageSwipe}
            onPointerUp={finishPageSwipe}
            onPointerCancel={() => {
                pageSwipe.current = null
            }}
        >
            <div className="course-layout-content">
                <aside className="course-sidebar">
                    <nav className="course-sidebar-nav" aria-label="Course sections">
                        <ul>
                            <li>
                                <NavLink to="discussions">
                                    <span>Discussions</span>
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
                            {isStaff && (
                                <li>
                                    <NavLink to="students">
                                        <span>Students</span>
                                        <span className="course-sidebar-count">
                                            {sectionCounts.students ?? '—'}
                                        </span>
                                    </NavLink>
                                </li>
                            )}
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