export function isStaffRole(role: unknown) {
  return role === 'teacher' || role === 'admin'
}

export function isStudentRole(role: unknown) {
  return role === undefined || role === 'student'
}
