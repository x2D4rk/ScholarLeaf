export default function WorkToDo() {
  return (
    <section className="dashboard-panel work-todo-panel" aria-labelledby="work-todo-title">
      <h2 id="work-todo-title">Assignments to Grade</h2>
      <div className="work-todo-empty">
        <h3>Nothing to do yet</h3>
        <p>Assignments handed in will show up here.</p>
      </div>
    </section>
  )
}
