import './App.css'
import NavBar from './components/Navbar'
import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import HomePage from './pages/HomePage'
import CoursePage from './pages/CoursePage'
import RequireAuth from './components/RequireAuth'
import CourseAssignmentsPage from './pages/CourseAssignmentsPage'
import CourseAssignmentCreatePage from './pages/CourseAssignmentCreatePage'
import CourseAssignmentGradePage from './pages/CourseAssignmentGradePage'
import CourseStudentsPage from './pages/CourseStudentsPage'
import CourseDiscussionsPage from './pages/CourseDiscussionsPage'
import RequireStaff from './components/RequireStaff'
import RequireStudent from './components/RequireStudent'
import CourseAssignmentSubmissionPage from './pages/CourseAssignmentSubmissionPage'
import PrivacyPage from './pages/PrivacyPage'
import TermsPage from './pages/TermsPage'

function AppRoutes() {
  const { pathname } = useLocation()
  const isCourseRoute = pathname.startsWith('/Course/')
  const [courseName, setCourseName] = useState<string | null>(null)

  return (
    <>
      <NavBar courseName={isCourseRoute ? courseName : null} />
      <main className={isCourseRoute ? 'course-route-main' : undefined}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/Course/:courseId" element={<RequireAuth><CoursePage onCourseNameChange={setCourseName} /></RequireAuth>}>
            <Route index element={<Navigate to="discussions" replace />} />
            <Route path="assignments" element={<CourseAssignmentsPage />} />
            <Route path="assignments/:assignmentId/submit" element={<RequireStudent><CourseAssignmentSubmissionPage /></RequireStudent>} />
            <Route path="assignments/new" element={<RequireStaff><CourseAssignmentCreatePage /></RequireStaff>} />
            <Route path="assignments/:assignmentId/grade" element={<RequireStaff><CourseAssignmentGradePage /></RequireStaff>} />
            <Route path="students" element={<RequireStaff><CourseStudentsPage /></RequireStaff>} />
            <Route path="discussions" element={<CourseDiscussionsPage />} />
          </Route>
        </Routes>
      </main>
    </>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
