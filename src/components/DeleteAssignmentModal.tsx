import { useEffect, useRef } from 'react'

type DeleteAssignmentModalProps = {
  assignmentName: string
  errorMessage: string | null
  isDeleting: boolean
  onCancel: () => void
  onConfirm: () => void
}

export default function DeleteAssignmentModal({
  assignmentName,
  errorMessage,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteAssignmentModalProps) {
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
      aria-labelledby="delete-assignment-title"
      aria-describedby="delete-assignment-description"
      onCancel={(event) => {
        event.preventDefault()
        if (!isDeleting) onCancel()
      }}
    >
      <h2 id="delete-assignment-title">Delete assignment?</h2>
      <p id="delete-assignment-description">
        Are you sure you want to delete <strong>{assignmentName}</strong> from this course?
      </p>
      {errorMessage && <p className="course-assignment-delete-error" role="alert">{errorMessage}</p>}
      <div className="course-remove-dialog-actions">
        <button type="button" onClick={onCancel} disabled={isDeleting}>
          Cancel
        </button>
        <button
          type="button"
          className="course-remove-dialog-confirm"
          onClick={onConfirm}
          disabled={isDeleting}
        >
          {isDeleting ? 'Deleting...' : 'Delete assignment'}
        </button>
      </div>
    </dialog>
  )
}
