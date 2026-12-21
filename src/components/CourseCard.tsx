import { Link } from 'react-router'
import Sky from '../assets/sky.png'
type courseCardProps = {
    id: number,
    name: string,
}

export default function CourseCard(props : courseCardProps) {
    return (
        <Link className="course-card" to={`/Course/${props.id}`}>
            <img src={Sky} alt="" />
            <div className="course-card-content">
                <p className="course-card-code">course code</p>
                <p className="course-card-name">{props.name}</p>
                <p className="course-card-term">2026 Fall</p>
            </div>
        </Link>
    )
}