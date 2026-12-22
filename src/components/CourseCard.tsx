import { Link } from 'react-router'
import Sky from '../assets/sky.png'
type courseCardProps = {
    id: number,
    name: string,
    courseCode: string | null,
}

export default function CourseCard(props : courseCardProps) {
    return (
        <Link className="course-card" to={`/Course/${props.id}`}>
            <img src={Sky} alt="" />
            <div className="course-card-content">
                {props.courseCode && <p className="course-card-code">{props.courseCode}</p>}
                <p className="course-card-name">{props.name}</p>
                <p className="course-card-term">2026 Fall</p>
            </div>
        </Link>
    )
}