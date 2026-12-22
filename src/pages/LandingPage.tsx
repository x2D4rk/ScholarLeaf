import { SignInButton, SignUpButton } from "@clerk/react";

export default function LandingPage() {
  return (
    <div className="landing">
      <h1>Course management for teachers and students.</h1>
      <p>
        Teachers create courses, post assignments, and grade submissions.
        Students see what's due and where their grades stand.
      </p>
      <div className="landing-actions">
        <SignInButton mode="modal">
          <button type="button" className="site-nav-auth-button site-nav-sign-in">
            Sign in
          </button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button type="button" className="site-nav-auth-button site-nav-sign-up">
            Sign up
          </button>
        </SignUpButton>
      </div>
    </div>
  )
}
