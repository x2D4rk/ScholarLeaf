import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/react";
import EnsureTeacher from "./EnsureTeacher";

export default function NavBar() {
    return (
        <nav>
            <ul>
                <li><a href="#">Home</a></li>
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