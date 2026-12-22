import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'
import { useUser } from '@clerk/react'
import { isStaffRole } from '../utils/roles'

export default function RequireStaff({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser()
  const { courseId } = useParams()

  if (!isLoaded) return <p>Loading...</p>
  if (!isSignedIn || !user || !isStaffRole(user.publicMetadata.role)) {
    return <Navigate to={courseId ? `/Course/${courseId}/assignments` : '/'} replace />
  }

  return children
}
