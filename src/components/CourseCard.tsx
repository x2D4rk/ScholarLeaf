import { Link } from 'react-router'
import Sky from '../assets/sky.png'
type courseCardProps = {
    id: number,
    name: string,
    courseCode: string | null,
    onEdit?: () => void,
    onDelete?: () => void,
}

export default function CourseCard(props : courseCardProps) {
    return (
        <div className="course-card">
            <Link className="course-card-link" to={`/Course/${props.id}`}>
                <img src={Sky} alt="" />
                <div className="course-card-content">
                    {props.courseCode && <p className="course-card-code">{props.courseCode}</p>}
                    <p className="course-card-name">{props.name}</p>
                    <p className="course-card-term">2026 Fall</p>
                </div>
            </Link>
            {props.onEdit && props.onDelete && (
                <details
                    className="course-card-actions"
                    onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) {
                            event.currentTarget.open = false
                        }
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape' && event.currentTarget.open) {
                            event.preventDefault()
                            event.currentTarget.open = false
                            event.currentTarget.querySelector('summary')?.focus()
                        }
                    }}
                    onToggle={(event) => {
                        const menu = event.currentTarget
                        if (!menu.open) return
                        menu.closest('.course-list-container')
                            ?.querySelectorAll<HTMLDetailsElement>('.course-card-actions[open]')
                            .forEach((other) => {
                                if (other !== menu) other.open = false
                            })
                    }}
                >
                    <summary aria-label={`Actions for ${props.name}`}>
                        <span aria-hidden="true">⋯</span>
                    </summary>
                    <div className="course-card-actions-menu">
                        <button type="button" onClick={(event) => {
                            event.currentTarget.closest('details')?.removeAttribute('open')
                            props.onEdit?.()
                        }}>
                            Edit course
                        </button>
                        <button type="button" className="course-card-delete" onClick={(event) => {
                            event.currentTarget.closest('details')?.removeAttribute('open')
                            props.onDelete?.()
                        }}>
                            Delete course
                        </button>
                    </div>
                </details>
            )}
        </div>
    )
}