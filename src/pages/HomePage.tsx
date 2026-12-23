import { Show } from "@clerk/react";
import CourseList from "../components/CourseList";
import LandingPage from "./LandingPage";

export default function HomePage() {
  return (
    <>
        <Show when="signed-in">
            <div className="dashboard-layout">
                <section className="dashboard-panel dashboard-courses">
                <CourseList />
                </section>
            </div>
        </Show>
        <Show when="signed-out">
            <LandingPage />
        </Show>
    </>
    
  )
}