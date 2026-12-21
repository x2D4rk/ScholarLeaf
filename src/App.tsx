import './App.css'
import NavBar from './components/Navbar'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import HomePage from './pages/HomePage'
import CoursePage from './pages/CoursePage'
import RequireAuth from './components/RequireAuth'
import CourseAssignmentsPage from './pages/CourseAssignmentsPage'
import CourseStudentsPage from './pages/CourseStudentsPage'
import CourseDiscussionsPage from './pages/CourseDiscussionsPage'

function AppRoutes() {
  const { pathname } = useLocation()
  const isCourseRoute = pathname.startsWith('/Course/')

  return (
    <>
      <NavBar />
      <main className={isCourseRoute ? 'course-route-main' : undefined}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/Course/:courseId" element={<RequireAuth><CoursePage /></RequireAuth>}>
            <Route index element={<Navigate to="students" replace />} />
            <Route path="assignments" element={<CourseAssignmentsPage />} />
            <Route path="students" element={<CourseStudentsPage />} />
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
