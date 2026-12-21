import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import EnsureTeacher from './components/EnsureTeacher'
import viteLogo from './assets/vite.svg'
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react'
import './App.css'
import CourseList from './components/CourseList'

function App() {
  const [count, setCount] = useState(0)

  return (
    <>
      <header>
        <Show when="signed-out">
          <SignInButton />
          <SignUpButton />
        </Show>
        <Show when="signed-in">
          <EnsureTeacher />
          <UserButton />
          <CourseList />
        </Show>
      </header>
      
    </>
  )
}

export default App
