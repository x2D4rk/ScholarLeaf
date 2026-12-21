import './App.css'
import NavBar from './components/Navbar'
import { BrowserRouter, Route, Routes } from 'react-router'
import HomePage from './pages/HomePage'
import CoursePage from './pages/CoursePage'
import RequireAuth from './components/RequireAuth'

function App() {
  return (
   
    <BrowserRouter>
      <NavBar />
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/Course/:courseId" element={<RequireAuth><CoursePage /></RequireAuth>} />
      </Routes>
      </main>
    </BrowserRouter>

  )
}

export default App
