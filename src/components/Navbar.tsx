import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/react";
import EnsureTeacher from "./EnsureTeacher";
import EnsureStudent from "./EnsureStudent";
import { Link } from "react-router";
import StudentManager from "../assets/StudentManager.svg"

type NavbarProps = {
    courseName: string | null
}

export default function NavBar({ courseName }: NavbarProps) {
    return (
        <nav className="site-nav">
            <ul>
                <li>
                    <Link className="site-nav-brand" to="/">
                        <img className="site-nav-logo" src={StudentManager} alt="" />
                        <span>StudentManager</span>
                    </Link>
                </li>
                {courseName && <li className="site-nav-course-name">{courseName}</li>}
                <li className="site-nav-actions">
                    <Show when="signed-out">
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
                    </Show>
                    <Show when="signed-in">
                        <EnsureTeacher />
                        <EnsureStudent />
                        <UserButton />
                    </Show>
                </li>
            </ul>
        </nav>
    )
}