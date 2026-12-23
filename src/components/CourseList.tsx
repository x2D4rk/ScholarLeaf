import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'
import CourseCard from './CourseCard'
import { ensureStudentRow } from '../utils/ensureStudentRow'
import { ensureTeacherRow } from '../utils/ensureTeacherRow'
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
  const [courseName, setCourseName] = useState('')
  const [courseCode, setCourseCode] = useState('')
  const [isCourseFormOpen, setIsCourseFormOpen] = useState(false)
  const [courseToEdit, setCourseToEdit] = useState<Course | null>(null)
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null)
  const [isDeletingCourse, setIsDeletingCourse] = useState(false)
  const [deleteCourseError, setDeleteCourseError] = useState<string | null>(null)
  const [isCreatingCourse, setIsCreatingCourse] = useState(false)
  const [createCourseError, setCreateCourseError] = useState<string | null>(null)
  const courseDialogRef = useRef<HTMLDialogElement>(null)
  const deleteDialogRef = useRef<HTMLDialogElement>(null)

  const canCreateCourse =
    isLoaded && isSignedIn && user?.publicMetadata.role === 'teacher'

  useEffect(() => {
    if (!isCourseFormOpen) return

    const dialog = courseDialogRef.current
    if (!dialog) return

    dialog.showModal()
    return () => dialog.close()
  }, [isCourseFormOpen])

  useEffect(() => {
    if (!courseToDelete) return
    const dialog = deleteDialogRef.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [courseToDelete])

  function openCourseForm(course?: Course) {
    setCourseToEdit(course ?? null)
    setCourseName(course?.name ?? '')
    setCourseCode(course?.course_code ?? '')
    setCreateCourseError(null)
    setIsCourseFormOpen(true)
  }

  function closeCourseForm() {
    if (isCreatingCourse) return
    setIsCourseFormOpen(false)
    setCourseName('')
    setCourseCode('')
    setCreateCourseError(null)
    setCourseToEdit(null)
  }

  async function saveCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || !canCreateCourse) return

    setIsCreatingCourse(true)
    setCreateCourseError(null)
    const name = courseName.trim()
    if (!name) {
      setCreateCourseError('Enter a course name.')
      setIsCreatingCourse(false)
      return
    }

    if (!courseToEdit) {
      const teacherResult = await ensureTeacherRow(supabase, user)
      if (teacherResult.error) {
        setCreateCourseError(`Could not prepare your teacher account: ${teacherResult.error}`)
        setIsCreatingCourse(false)
        return
      }
    }

    const values = { name, course_code: courseCode.trim() || null }
    const query = courseToEdit
      ? supabase.from('courses').update(values).eq('id', courseToEdit.id).eq('teacher_id', user.id)
      : supabase.from('courses').insert({ teacher_id: user.id, ...values })
    const { data, error } = await query
      .select('id, teacher_id, name, course_code')
      .maybeSingle()

    if (error) {
      setCreateCourseError(`Could not ${courseToEdit ? 'update' : 'create'} course: ${error.message}`)
      setIsCreatingCourse(false)
      return
    }

    if (!data) {
      setCreateCourseError(
        courseToEdit
          ? 'No course was updated. Check that you have permission to edit this course.'
          : 'Could not confirm the course was created. Refresh to check your courses.',
      )
      setIsCreatingCourse(false)
      return
    }

    setCourses((currentCourses) =>
      [...currentCourses.filter((course) => course.id !== data.id), data]
        .sort((a, b) => a.name.localeCompare(b.name)),
    )
    setCourseName('')
    setCourseCode('')
    setIsCreatingCourse(false)
    setIsCourseFormOpen(false)
    setCourseToEdit(null)
  }

  async function deleteCourse() {
    if (!user || !canCreateCourse || !courseToDelete) return

    setIsDeletingCourse(true)
    setDeleteCourseError(null)
    const { data, error } = await supabase
      .from('courses')
      .delete()
      .eq('id', courseToDelete.id)
      .eq('teacher_id', user.id)
      .select('id')

    if (error) {
      setDeleteCourseError(`Could not delete course: ${error.message}`)
      setIsDeletingCourse(false)
      return
    }

    if (!data?.length) {
      setDeleteCourseError('No course was deleted. Check that you have permission to delete this course.')
      setIsDeletingCourse(false)
      return
    }

    setCourses((currentCourses) => currentCourses.filter((course) => course.id !== courseToDelete.id))
    setIsDeletingCourse(false)
    setCourseToDelete(null)
  }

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
          <CourseCard
            key={course.id}
            id={course.id}
            name={course.name}
            courseCode={course.course_code}
            onEdit={canCreateCourse ? () => openCourseForm(course) : undefined}
            onDelete={canCreateCourse ? () => {
              setDeleteCourseError(null)
              setCourseToDelete(course)
            } : undefined}
          />
        ))}
      </section>
    )
  }

  return (
    <>
      <header className="course-list-header">
        <h1>My Courses</h1>
        {canCreateCourse && (
          <button
            type="button"
            className="course-create-trigger"
            onClick={() => openCourseForm()}
          >
            + Create course
          </button>
        )}
      </header>
      {canCreateCourse && isCourseFormOpen && (
        <dialog
          ref={courseDialogRef}
          className="course-create-dialog"
          aria-labelledby="create-course-title"
          onCancel={(event) => {
            event.preventDefault()
            closeCourseForm()
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeCourseForm()
          }}
        >
          <form className="course-create-form" autoComplete="off" onSubmit={(event) => void saveCourse(event)}>
            <h2 id="create-course-title">{courseToEdit ? 'Edit course' : 'Create a course'}</h2>
            <div className="course-create-fields">
              <div>
                <label htmlFor="new-course-name">Course name</label>
                <input
                  id="new-course-name"
                  type="text"
                  placeholder="Course name"
                  value={courseName}
                  onChange={(event) => setCourseName(event.target.value)}
                  maxLength={120}
                  required
                />
              </div>
              <div>
                <label htmlFor="new-course-code">Course code</label>
                <input
                  id="new-course-code"
                  type="text"
                  placeholder="Optional"
                  value={courseCode}
                  onChange={(event) => setCourseCode(event.target.value)}
                />
              </div>
            </div>
            {createCourseError && <p role="alert">{createCourseError}</p>}
            <div className="course-create-actions">
              <button type="button" onClick={closeCourseForm} disabled={isCreatingCourse}>
                Cancel
              </button>
              <button type="submit" disabled={isCreatingCourse}>
                {isCreatingCourse
                  ? courseToEdit ? 'Saving...' : 'Creating...'
                  : courseToEdit ? 'Save changes' : 'Create course'}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {canCreateCourse && courseToDelete && (
        <dialog
          ref={deleteDialogRef}
          className="course-remove-dialog"
          aria-labelledby="delete-course-title"
          aria-describedby="delete-course-description"
          onCancel={(event) => {
            event.preventDefault()
            if (!isDeletingCourse) setCourseToDelete(null)
          }}
        >
          <h2 id="delete-course-title">Delete course?</h2>
          <p id="delete-course-description">
            Delete <strong>{courseToDelete.name}</strong>? This may also permanently remove related
            assignments, enrollments, and student work. This cannot be undone.
          </p>
          {deleteCourseError && <p className="course-student-error" role="alert">{deleteCourseError}</p>}
          <div className="course-remove-dialog-actions">
            <button type="button" onClick={() => setCourseToDelete(null)} disabled={isDeletingCourse}>
              Cancel
            </button>
            <button
              type="button"
              className="course-remove-dialog-confirm"
              onClick={() => void deleteCourse()}
              disabled={isDeletingCourse}
            >
              {isDeletingCourse ? 'Deleting...' : 'Delete course'}
            </button>
          </div>
        </dialog>
      )}
      {content}
    </>
  )
}
