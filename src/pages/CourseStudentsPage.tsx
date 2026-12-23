import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useOutletContext } from 'react-router'
import { useSupabase } from '../hooks/useSupabase'
import { fetchAll } from '../utils/fetchAll'
import RemoveStudentModal from '../components/RemoveStudentModal'
import StudentOverviewDialog from '../components/StudentOverviewDialog'
import {
  calculateCurrentGrades,
  type AssignmentMaximum,
  type StudentAssignmentGrade,
} from '../utils/grades'

type Course = {
  id: number
  teacher_id: string
  name: string
  onStudentsCountChange: (count: number) => void
}

type Student = {
  id: number
  first_name: string
  last_name: string
}

type StudentsCache = {
  students: Student[]
  currentGrades: Map<number, number>
}

const studentsCache = new Map<number, StudentsCache>()

export default function CourseStudentsPage() {
  const course = useOutletContext<Course>()
  const courseId = course.id
  const onStudentsCountChange = course.onStudentsCountChange
  const supabase = useSupabase()
  const cached = studentsCache.get(courseId)
  const [students, setStudents] = useState<Student[]>(cached?.students ?? [])
  const [availableStudents, setAvailableStudents] = useState<Student[]>([])
  const [loadingAvailableStudents, setLoadingAvailableStudents] = useState(false)
  const [currentGrades, setCurrentGrades] = useState<Map<number, number>>(
    () => cached?.currentGrades ?? new Map(),
  )
  const [loading, setLoading] = useState(!cached)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [addingStudent, setAddingStudent] = useState(false)
  const [removingStudentId, setRemovingStudentId] = useState<number | null>(null)
  const [studentToRemove, setStudentToRemove] = useState<Student | null>(null)
  const [studentToView, setStudentToView] = useState<Student | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [nameSortDirection, setNameSortDirection] = useState<'ascending' | 'descending'>('ascending')
  const [addStudentOpen, setAddStudentOpen] = useState(false)
  const [openMenuStudentId, setOpenMenuStudentId] = useState<number | null>(null)
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null)
  const actionMenuPopupRef = useRef<HTMLDivElement>(null)
  const actionMenuTriggerRef = useRef<HTMLButtonElement>(null)

  function getStudentName(student: Student) {
    return [student.first_name, student.last_name].filter(Boolean).join(' ') || `Student ${student.id}`
  }

  function getStudentInitials(student: Student) {
    const initials = `${student.first_name.trim().charAt(0)}${student.last_name.trim().charAt(0)}`
    return initials.toUpperCase() || student.id.toString().slice(-2)
  }

  useEffect(() => {
    let cancelled = false

    async function loadStudents() {
      if (!studentsCache.has(courseId)) setLoading(true)
      setErrorMessage(null)

      const [enrollmentsResult, assignmentsResult] = await Promise.all([
        fetchAll<{ student_id: number; students: Student | Student[] }>((from, to) =>
          supabase
            .from('enrollments')
            .select('student_id, students!inner(id, first_name, last_name)')
            .eq('course_id', courseId)
            .order('student_id')
            .range(from, to),
        ),
        supabase
          .from('assignments')
          .select('id, max_grade')
          .eq('course_id', courseId),
      ])

      if (cancelled) return

      const initialErrors = [
        enrollmentsResult.error && `enrollments: ${enrollmentsResult.error.message}`,
        assignmentsResult.error && `assignments: ${assignmentsResult.error.message}`,
      ].filter((message): message is string => Boolean(message))

      if (initialErrors.length > 0) {
        setErrorMessage(initialErrors.join('; '))
        setLoading(false)
        return
      }

      const enrolledStudents = enrollmentsResult.data
        .flatMap((row) => row.students)
        .sort((a, b) => getStudentName(a).localeCompare(getStudentName(b)))
      const assignments = (assignmentsResult.data ?? []) as AssignmentMaximum[]
      let grades: StudentAssignmentGrade[] = []

      if (assignments.length > 0) {
        const assignmentIds = assignments.map(({ id }) => id)
        const { data, error } = await fetchAll<StudentAssignmentGrade>((from, to) =>
          supabase
            .from('grades')
            .select('student_id, assignment_id, score')
            .in('assignment_id', assignmentIds)
            .order('student_id')
            .order('assignment_id')
            .range(from, to),
        )

        if (cancelled) return

        if (error) {
          setErrorMessage(`grades: ${error.message}`)
          setLoading(false)
          return
        }

        grades = data
      }

      if (cancelled) return

      setStudents(enrolledStudents)
      setCurrentGrades(calculateCurrentGrades(assignments, grades))
      onStudentsCountChange(enrolledStudents.length)
      setLoading(false)
    }

    loadStudents()
    return () => {
      cancelled = true
    }
  }, [courseId, onStudentsCountChange, supabase])

  useEffect(() => {
    if (!loading) studentsCache.set(courseId, { students, currentGrades })
  }, [courseId, currentGrades, loading, students])

  useEffect(() => {
    if (!addStudentOpen) return

    let cancelled = false
    async function loadAvailableStudents() {
      setLoadingAvailableStudents(true)
      setActionError(null)
      const result = await fetchAll<Student>((from, to) =>
        supabase
          .from('students')
          .select('id, first_name, last_name')
          .order('last_name')
          .order('first_name')
          .range(from, to),
      )

      if (cancelled) return
      setLoadingAvailableStudents(false)
      if (result.error) {
        setAvailableStudents([])
        setActionError(`Could not load students: ${result.error.message}`)
        return
      }
      const enrolledIds = new Set(students.map(({ id }) => id))
      setAvailableStudents(result.data.filter(({ id }) => !enrolledIds.has(id)))
    }

    void loadAvailableStudents()

    return () => {
      cancelled = true
    }
  }, [addStudentOpen, students, supabase])

  useLayoutEffect(() => {
    if (openMenuStudentId === null) return

    const trigger = actionMenuTriggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const gap = 4
    const menuWidth = Math.min(176, window.innerWidth - gap * 2)
    const menuHeight = 48
    const top =
      window.innerHeight - rect.bottom >= menuHeight + gap
        ? rect.bottom + gap
        : Math.max(gap, rect.top - menuHeight - gap)
    const left = Math.max(
      gap,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - gap),
    )

    setMenuPosition({ top, left })
  }, [openMenuStudentId])

  useEffect(() => {
    if (openMenuStudentId === null) return

    function closeMenuOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !actionMenuTriggerRef.current?.contains(event.target) &&
        !actionMenuPopupRef.current?.contains(event.target)
      ) {
        setOpenMenuStudentId(null)
      }
    }

    function closeMenuOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenMenuStudentId(null)
        actionMenuTriggerRef.current?.focus()
      }
    }

    function closeMenuOnViewportChange() {
      setOpenMenuStudentId(null)
    }

    document.addEventListener('pointerdown', closeMenuOnOutsideClick)
    document.addEventListener('keydown', closeMenuOnEscape)
    window.addEventListener('resize', closeMenuOnViewportChange)
    window.addEventListener('scroll', closeMenuOnViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', closeMenuOnOutsideClick)
      document.removeEventListener('keydown', closeMenuOnEscape)
      window.removeEventListener('resize', closeMenuOnViewportChange)
      window.removeEventListener('scroll', closeMenuOnViewportChange, true)
    }
  }, [openMenuStudentId])

  async function addSelectedStudent() {
    const student = availableStudents.find((item) => item.id === Number(selectedStudentId))
    if (!student) return

    setAddingStudent(true)
    setActionError(null)

    const { error } = await supabase
      .from('enrollments')
      .insert({ course_id: course.id, student_id: student.id })

    if (error) {
      setActionError(`Could not add ${getStudentName(student)}: ${error.message}`)
      setAddingStudent(false)
      return
    }

    const updatedStudents = [...students, student].sort((a, b) =>
      getStudentName(a).localeCompare(getStudentName(b)),
    )
    setStudents(updatedStudents)
    setAvailableStudents([])
    setSelectedStudentId('')
    setAddStudentOpen(false)
    onStudentsCountChange(updatedStudents.length)
    setAddingStudent(false)
  }

  async function confirmRemoveStudent() {
    if (!studentToRemove) return

    const student = studentToRemove
    const studentName = getStudentName(student)

    setRemovingStudentId(student.id)
    setRemoveError(null)

    const { data: removedEnrollments, error } = await supabase
      .from('enrollments')
      .delete()
      .eq('course_id', course.id)
      .eq('student_id', student.id)
      .select('student_id')

    if (error) {
      setRemoveError(`Could not remove ${studentName}: ${error.message}`)
      setRemovingStudentId(null)
      return
    }

    if (!removedEnrollments?.length) {
      setRemoveError(
        `No enrollment was removed for ${studentName}. Check that a DELETE policy allows you to manage this course's enrollments.`,
      )
      setRemovingStudentId(null)
      return
    }

    const updatedStudents = students.filter((item) => item.id !== student.id)
    setStudents(updatedStudents)
    onStudentsCountChange(updatedStudents.length)
    setRemovingStudentId(null)
    setStudentToRemove(null)
    setOpenMenuStudentId(null)
  }

  const filteredStudents = students
    .filter((student) =>
      getStudentName(student).toLocaleLowerCase().includes(searchQuery.trim().toLocaleLowerCase()),
    )
    .sort((a, b) => {
      const direction = nameSortDirection === 'ascending' ? 1 : -1
      return direction * getStudentName(a).localeCompare(getStudentName(b))
    })

  return (
    <>
      <div className="course-students-header">
        <h2>Students</h2>
        {!loading && !errorMessage && (
          <div className="course-students-header-actions">
            <button
              type="button"
              className="course-student-add-trigger"
              aria-expanded={addStudentOpen}
              aria-controls="course-student-add"
              onClick={() => {
                setAddStudentOpen((open) => !open)
                setActionError(null)
              }}
            >
              {addStudentOpen ? 'Cancel' : '+ Add student'}
            </button>
            {addStudentOpen && (
              <div id="course-student-add" className="course-student-add">
                <label htmlFor="course-student-select">Add an existing student</label>
                <div className="course-student-add-controls">
                  <select
                    id="course-student-select"
                    value={selectedStudentId}
                    onChange={(event) => setSelectedStudentId(event.target.value)}
                    disabled={addingStudent || loadingAvailableStudents || availableStudents.length === 0}
                  >
                    <option value="">Select a student</option>
                    {availableStudents.map((student) => (
                      <option key={student.id} value={student.id}>
                        {getStudentName(student)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void addSelectedStudent()}
                    disabled={addingStudent || !selectedStudentId}
                  >
                    {addingStudent ? 'Adding...' : 'Add student'}
                  </button>
                </div>
                {!loadingAvailableStudents && availableStudents.length === 0 && !actionError && (
                  <p className="course-student-add-note">No students are available to add.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <input
        className="course-student-search"
        type="search"
        placeholder="Search students"
        aria-label="Search students"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
      />
      {actionError && <p className="course-student-error" role="alert">{actionError}</p>}
      {loading ? null : errorMessage ? (
        <p>Could not load students: {errorMessage}</p>
      ) : students.length === 0 ? (
        <p>No students enrolled in this course yet.</p>
      ) : filteredStudents.length === 0 ? (
        <p>No students match: {searchQuery}</p>
      ) : (
        <div className="course-student-table-wrap">
          <table className="course-student-table course-student-roster-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader" aria-sort={nameSortDirection}>
                  <button
                    type="button"
                    className="course-student-sort-button"
                    onClick={() =>
                      setNameSortDirection((direction) =>
                        direction === 'ascending' ? 'descending' : 'ascending',
                      )
                    }
                  >
                    Name
                    <span className="course-student-sort-indicator" aria-hidden="true">
                      {nameSortDirection === 'ascending' ? '↑' : '↓'}
                    </span>
                  </button>
                </th>
                <th scope="col" role="columnheader">Missing work</th>
                <th scope="col" role="columnheader">Current grade</th>
                <th scope="col" role="columnheader" aria-label="Actions" />
              </tr>
            </thead>
            <tbody role="rowgroup">
              {filteredStudents.map((student) => {
                const menuOpen = openMenuStudentId === student.id
                const studentName = getStudentName(student)
                const currentGrade = currentGrades.get(student.id)

                return (
                  <tr
                    key={student.id}
                    className="course-student-row"
                    role="row"
                    onClick={(event) => {
                      if (event.target instanceof Element && event.target.closest('button')) return
                      setStudentToView(student)
                    }}
                  >
                    <td role="cell">
                      <button
                        type="button"
                        className="course-student-overview-trigger"
                        aria-haspopup="dialog"
                        aria-label={`View overview for ${studentName}`}
                        onClick={() => setStudentToView(student)}
                      >
                        <span className="course-student-avatar" aria-hidden="true">
                          {getStudentInitials(student)}
                        </span>
                        <span>{studentName}</span>
                      </button>
                    </td>
                    <td role="cell" className="course-student-placeholder">
                      <span className="mobile-table-label" aria-hidden="true">Missing work</span>
                      —
                    </td>
                    <td role="cell" className={currentGrade === undefined ? 'course-student-placeholder' : undefined}>
                      <span className="mobile-table-label" aria-hidden="true">Current grade</span>
                      {currentGrade === undefined ? '—' : `${currentGrade.toFixed(1)}%`}
                    </td>
                    <td role="cell" className="course-student-actions-cell">
                      <div
                        className="course-student-row-actions"
                      >
                        <button
                          ref={menuOpen ? actionMenuTriggerRef : null}
                          type="button"
                          className="course-student-menu-trigger"
                          aria-label={`Actions for ${studentName}`}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          aria-controls={menuOpen ? `student-menu-${student.id}` : undefined}
                          onClick={() =>
                            setOpenMenuStudentId(menuOpen ? null : student.id)
                          }
                        >
                          <span aria-hidden="true">•••</span>
                        </button>
                      </div>
                      {menuOpen && menuPosition && createPortal(
                        <div
                          ref={actionMenuPopupRef}
                          id={`student-menu-${student.id}`}
                          className="course-student-menu"
                          role="menu"
                          style={{ top: menuPosition.top, left: menuPosition.left }}
                        >
                            <button
                              type="button"
                              role="menuitem"
                              autoFocus
                              disabled={removingStudentId !== null}
                              onClick={() => {
                                setOpenMenuStudentId(null)
                                setRemoveError(null)
                                setStudentToRemove(student)
                              }}
                            >
                              Remove from class
                            </button>
                        </div>,
                        document.body,
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {studentToRemove && (
        <RemoveStudentModal
          studentName={getStudentName(studentToRemove)}
          errorMessage={removeError}
          isRemoving={removingStudentId === studentToRemove.id}
          onCancel={() => setStudentToRemove(null)}
          onConfirm={() => void confirmRemoveStudent()}
        />
      )}
      {studentToView && (
        <StudentOverviewDialog
          courseId={course.id}
          courseName={course.name}
          student={studentToView}
          onClose={() => setStudentToView(null)}
        />
      )}
    </>
  )
}
