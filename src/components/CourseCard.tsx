import Sky from '../assets/sky.png'
type courseCardProps = {
    name: string,
    key: number
}

export default function CourseCard(props : courseCardProps) {
    return (
        <a className="course-card" href="#">
            <img src={Sky} alt="" />
            <div className="course-card-content">
                <p className="course-card-code">course code</p>
                <p className="course-card-name">{props.name}</p>
                <p className="course-card-term">2026 Fall</p>
            </div>
        </a>
    )
}