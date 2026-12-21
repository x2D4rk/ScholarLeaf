import { useEffect, useRef } from 'react'

type RemoveStudentModalProps = {
  studentName: string
  errorMessage: string | null
  isRemoving: boolean
  onCancel: () => void
  onConfirm: () => void
}

export default function RemoveStudentModal({
  studentName,
  errorMessage,
  isRemoving,
  onCancel,
  onConfirm,
}: RemoveStudentModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="course-remove-dialog"
      aria-labelledby="remove-student-title"
      aria-describedby="remove-student-description"
      onCancel={(event) => {
        event.preventDefault()
        if (!isRemoving) onCancel()
      }}
    >
      <h2 id="remove-student-title">Remove student?</h2>
      <p id="remove-student-description">
        Are you sure you want to remove <strong>{studentName}</strong> from this course?
      </p>
      {errorMessage && <p className="course-student-error" role="alert">{errorMessage}</p>}
      <div className="course-remove-dialog-actions">
        <button type="button" onClick={onCancel} disabled={isRemoving}>
          Cancel
        </button>
        <button
          type="button"
          className="course-remove-dialog-confirm"
          onClick={onConfirm}
          disabled={isRemoving}
        >
          {isRemoving ? 'Removing...' : 'Remove student'}
        </button>
      </div>
    </dialog>
  )
}
