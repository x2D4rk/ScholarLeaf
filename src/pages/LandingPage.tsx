import { SignInButton, SignUpButton } from "@clerk/react";
import { Link } from "react-router";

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
      <p className="landing-legal">
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/terms">Terms of Service</Link>
      </p>
    </div>
  )
}
