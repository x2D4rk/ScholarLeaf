export type AssignmentMaximum = {
  id: number
  max_grade: number | null
}

export type StudentAssignmentGrade = {
  student_id: number
  assignment_id: number
  score: number
}

export function calculateCurrentGrades(
  assignments: readonly AssignmentMaximum[],
  grades: readonly StudentAssignmentGrade[],
) {
  const maximumsByAssignment = new Map(
    assignments.map((assignment) => [assignment.id, assignment.max_grade]),
  )
  const totalsByStudent = new Map<number, { score: number; maximum: number }>()

  for (const grade of grades) {
    const maximum = maximumsByAssignment.get(grade.assignment_id)
    if (maximum === undefined || maximum === null) continue

    const total = totalsByStudent.get(grade.student_id) ?? { score: 0, maximum: 0 }
    total.score += grade.score
    total.maximum += maximum
    totalsByStudent.set(grade.student_id, total)
  }

  const percentages = new Map<number, number>()
  for (const [studentId, total] of totalsByStudent) {
    if (total.maximum > 0) {
      percentages.set(studentId, (total.score / total.maximum) * 100)
    }
  }

  return percentages
}
