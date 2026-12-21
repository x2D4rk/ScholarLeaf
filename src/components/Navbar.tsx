import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/react";
import EnsureTeacher from "./EnsureTeacher";
import { Link } from "react-router";

export default function NavBar() {
    return (
        <nav>
            <ul>
                <li><Link to="/">Home</Link></li>
                <li>
                    <Show when="signed-out">
                        <SignInButton />
                        <SignUpButton />
                    </Show>
                    <Show when="signed-in">
                        <EnsureTeacher />
                        <UserButton />
                    </Show>
                </li>
            </ul>
        </nav>
    )
}