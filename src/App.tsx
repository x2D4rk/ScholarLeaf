import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import EnsureTeacher from './components/EnsureTeacher'
import viteLogo from './assets/vite.svg'
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react'
import './App.css'
import CourseList from './components/CourseList'
import NavBar from './components/Navbar'
import WorkToDo from './components/WorkToDo'

function App() {
  const [count, setCount] = useState(0)

  return (
    <>
      <NavBar />
      <main>
        <Show when="signed-in">
          <div className="dashboard-layout">
            <section className="dashboard-panel dashboard-courses">
              <CourseList />
            </section>
            <WorkToDo />
          </div>
        </Show>
      </main>
      
    </>
  )
}

export default App
