import { useEffect, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router'
import { useSupabase } from '../hooks/useSupabase'

type Course = {
  id: number
  teacher_id: string
  name: string
}

type Assignment = {
  id: number
  course_id: number
  name: string
  max_grade: number | null
}

type Student = {
  id: number
  first_name: string
  last_name: string
}

type EnrollmentRow = {
  student_id: number
  students: Student[]
}

type Grade = {
  student_id: number
  score: number
}

type GradeUpsert = {
  student_id: number
  assignment_id: number
  score: number
}

function parseRouteId(value: string | null | undefined) {
  if (!value || !/^\d+$/.test(value)) return null

  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : null
}

function getStudentName(student: Student) {
  return [student.first_name, student.last_name].filter(Boolean).join(' ')
    || `Student ${student.id}`
}

function formatPercentage(score: number, maxGrade: number | null) {
  if (maxGrade === null || maxGrade === 0) return '—'
  return `${((score / maxGrade) * 100).toFixed(1)}%`
}

export default function CourseAssignmentGradePage() {
  const course = useOutletContext<Course>()
  const { courseId, assignmentId } = useParams()
  const [searchParams] = useSearchParams()
  const studentIdParam = searchParams.get('studentId')
  const selectedStudentId = parseRouteId(studentIdParam)
  const supabase = useSupabase()
  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [scoreInputs, setScoreInputs] = useState<Record<number, string>>({})
  const [savedScores, setSavedScores] = useState<Record<number, number>>({})
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function loadGradingData() {
      setLoading(true)
      setErrorMessage(null)
      setSaveError(null)
      setSuccessMessage(null)
      setAssignment(null)
      setStudents([])
      setScoreInputs({})
      setSavedScores({})

      const parsedCourseId = parseRouteId(courseId)
      const parsedAssignmentId = parseRouteId(assignmentId)

      if (studentIdParam !== null && selectedStudentId === null) {
        setErrorMessage('Student not found in this course.')
        setLoading(false)
        return
      }

      if (parsedCourseId === null || parsedCourseId !== course.id) {
        setErrorMessage('Course not found.')
        setLoading(false)
        return
      }

      if (parsedAssignmentId === null) {
        setErrorMessage('Assignment not found.')
        setLoading(false)
        return
      }

      const { data: assignmentData, error: assignmentError } = await supabase
        .from('assignments')
        .select('id, course_id, name, max_grade')
        .eq('id', parsedAssignmentId)
        .eq('course_id', parsedCourseId)
        .maybeSingle()

      if (cancelled) return

      if (assignmentError) {
        setErrorMessage(`Could not load assignment: ${assignmentError.message}`)
        setLoading(false)
        return
      }

      if (!assignmentData) {
        setErrorMessage('Assignment not found.')
        setLoading(false)
        return
      }

      const loadedAssignment = assignmentData as Assignment
      const enrollmentsQuery = supabase
        .from('enrollments')
        .select('student_id, students!inner(id, first_name, last_name)')
        .eq('course_id', parsedCourseId)
      const gradesQuery = supabase
        .from('grades')
        .select('student_id, score')
        .eq('assignment_id', parsedAssignmentId)
      const [enrollmentsResult, gradesResult] = await Promise.all([
        selectedStudentId === null
          ? enrollmentsQuery
          : enrollmentsQuery.eq('student_id', selectedStudentId),
        selectedStudentId === null
          ? gradesQuery
          : gradesQuery.eq('student_id', selectedStudentId),
      ])

      if (cancelled) return

      const loadErrors = [
        enrollmentsResult.error && `enrolled students: ${enrollmentsResult.error.message}`,
        gradesResult.error && `existing grades: ${gradesResult.error.message}`,
      ].filter((message): message is string => Boolean(message))

      if (loadErrors.length > 0) {
        setErrorMessage(`Could not load grading data: ${loadErrors.join('; ')}`)
        setLoading(false)
        return
      }

      const enrollmentRows = (enrollmentsResult.data ?? []) as EnrollmentRow[]
      const enrolledStudents = enrollmentRows
        .flatMap((row) => row.students)
        .sort((a, b) => getStudentName(a).localeCompare(getStudentName(b)))

      if (selectedStudentId !== null && enrolledStudents.length === 0) {
        setErrorMessage('Student not found or not enrolled in this course.')
        setLoading(false)
        return
      }

      const gradeRows = (gradesResult.data ?? []) as Grade[]
      const scores: Record<number, number> = {}

      for (const grade of gradeRows) {
        scores[grade.student_id] = grade.score
      }

      const inputs: Record<number, string> = {}
      for (const student of enrolledStudents) {
        inputs[student.id] = scores[student.id] === undefined
          ? ''
          : String(scores[student.id])
      }

      setAssignment(loadedAssignment)
      setStudents(enrolledStudents)
      setSavedScores(scores)
      setScoreInputs(inputs)
      setLoading(false)
    }

    void loadGradingData()

    return () => {
      cancelled = true
    }
  }, [assignmentId, course.id, courseId, selectedStudentId, studentIdParam, supabase])

  function restoreBlankInputs(scores: Record<number, number>) {
    setScoreInputs((current) => {
      const restored = { ...current }
      for (const student of students) {
        if (!restored[student.id]?.trim() && scores[student.id] !== undefined) {
          restored[student.id] = String(scores[student.id])
        }
      }
      return restored
    })
  }

  async function saveGrades(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!assignment || assignment.max_grade === null) return

    setIsSaving(true)
    setSaveError(null)
    setSuccessMessage(null)

    const changedGrades: GradeUpsert[] = []
    const invalidStudents: string[] = []

    for (const student of students) {
      const rawScore = scoreInputs[student.id] ?? ''
      if (!rawScore.trim()) continue

      const score = Number(rawScore)
      if (!Number.isFinite(score) || score < 0) {
        invalidStudents.push(getStudentName(student))
        continue
      }

      if (savedScores[student.id] !== score) {
        changedGrades.push({
          student_id: student.id,
          assignment_id: assignment.id,
          score,
        })
      }
    }

    if (invalidStudents.length > 0) {
      setSaveError(`Enter a valid score of 0 or greater for: ${invalidStudents.join(', ')}.`)
      setIsSaving(false)
      return
    }

    if (changedGrades.length === 0) {
      restoreBlankInputs(savedScores)
      setSuccessMessage('No changed grades to save.')
      setIsSaving(false)
      return
    }

    const { error } = await supabase
      .from('grades')
      .upsert(changedGrades, { onConflict: 'student_id,assignment_id' })

    if (error) {
      setSaveError(`Could not save grades: ${error.message}`)
      setIsSaving(false)
      return
    }

    const updatedScores = { ...savedScores }
    for (const grade of changedGrades) {
      updatedScores[grade.student_id] = grade.score
    }
    setSavedScores(updatedScores)
    restoreBlankInputs(updatedScores)
    setSuccessMessage(
      `${changedGrades.length} grade${changedGrades.length === 1 ? '' : 's'} saved.`,
    )
    setIsSaving(false)
  }

  return (
    <div className="course-assignment-grade-page">
      <nav className="course-assignment-breadcrumb" aria-label="Breadcrumb">
        <Link to={`/Course/${course.id}/assignments`}>Assignments</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Grade assignment</span>
      </nav>

      {loading ? (
        <p>Loading grading data...</p>
      ) : errorMessage ? (
        <p role="alert">Could not load grading page: {errorMessage}</p>
      ) : !assignment ? (
        <p role="alert">Assignment not found.</p>
      ) : (
        <>
          <h2>
            {assignment.name}
            {students.length === 1 && studentIdParam !== null
              ? ` — ${getStudentName(students[0])}`
              : ''}
          </h2>
          {assignment.max_grade === null && (
            <p className="course-assignment-grade-note" role="status">
              No maximum set. Set a maximum grade before grading this assignment.
            </p>
          )}

          {successMessage && (
            <p className="course-assignment-grade-success" role="status">
              {successMessage}
            </p>
          )}
          {saveError && (
            <p className="course-assignment-grade-error" role="alert">
              {saveError}
            </p>
          )}

          {students.length === 0 ? (
            <p>No students are enrolled in this course.</p>
          ) : (
            <form onSubmit={(event) => void saveGrades(event)}>
              <p className="course-assignment-grade-note">
                Blank scores are not saved. Existing grades are left unchanged if their input is blank.
              </p>
              <div className="course-student-table-wrap">
                <table className="course-student-table course-assignment-grade-table">
                  <caption className="course-assignment-grade-caption">
                    Grades for {assignment.name}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Score</th>
                      <th scope="col">Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => {
                      const rawScore = scoreInputs[student.id] ?? ''
                      const score = rawScore.trim() ? Number(rawScore) : Number.NaN
                      const validScore = Number.isFinite(score) && score >= 0
                      const isExtraCredit =
                        validScore &&
                        assignment.max_grade !== null &&
                        score > assignment.max_grade

                      return (
                        <tr key={student.id}>
                          <td>{getStudentName(student)}</td>
                          <td>
                            <div className="course-assignment-grade-score">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                aria-label={`Score for ${getStudentName(student)}`}
                                value={rawScore}
                                disabled={assignment.max_grade === null || isSaving}
                                onChange={(event) => {
                                  setScoreInputs((current) => ({
                                    ...current,
                                    [student.id]: event.target.value,
                                  }))
                                  setSaveError(null)
                                  setSuccessMessage(null)
                                }}
                              />
                              <span>
                                / {assignment.max_grade === null
                                  ? 'no maximum set'
                                  : assignment.max_grade}
                              </span>
                            </div>
                            {isExtraCredit && (
                              <span className="course-assignment-grade-warning" role="status">
                                Above maximum (extra credit)
                              </span>
                            )}
                          </td>
                          <td>
                            {validScore
                              ? formatPercentage(score, assignment.max_grade)
                              : '—'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="course-assignment-grade-actions">
                <button
                  type="submit"
                  disabled={isSaving || assignment.max_grade === null}
                >
                  {isSaving ? 'Saving...' : 'Save grades'}
                </button>
                {studentIdParam !== null && (
                  <Link to={`/Course/${course.id}/assignments/${assignment.id}/grade`}>
                    All students
                  </Link>
                )}
                <Link to={`/Course/${course.id}/assignments`}>
                  Back to assignments
                </Link>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  )
}
