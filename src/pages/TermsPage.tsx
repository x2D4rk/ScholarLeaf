import { Link } from 'react-router'

export default function TermsPage() {
  return (
    <article className="legal-page">
      <h1>Terms of Service</h1>
      <p className="legal-updated">Last updated: December 23, 2026</p>

      <p>
        By using ScholarLeaf you agree to these terms. If you do not agree,
        please do not use the app.
      </p>

      <h2>Using the app</h2>
      <ul>
        <li>You must provide accurate account information.</li>
        <li>You are responsible for activity on your account.</li>
        <li>
          Teachers are responsible for the courses, assignments, and grades
          they create.
        </li>
        <li>
          Students are responsible for the work and messages they submit.
        </li>
      </ul>

      <h2>Acceptable use</h2>
      <p>Do not use ScholarLeaf to:</p>
      <ul>
        <li>harass, threaten, or bully others, or post hateful content;</li>
        <li>share illegal, harmful, or explicit material;</li>
        <li>upload malware or attempt to disrupt or break into the service;</li>
        <li>access other people's accounts or information;</li>
        <li>send spam or flood discussions with messages.</li>
      </ul>
      <p>
        Teachers may remove discussion messages. We may suspend or remove
        accounts that break these rules.
      </p>

      <h2>Your content</h2>
      <p>
        You keep ownership of the work and messages you post. You give
        ScholarLeaf permission to store and display them so the app can work,
        for example showing a submission to the course teacher.
      </p>

      <h2>Availability</h2>
      <p>
        We try to keep the app running, but it is provided "as is" without
        guarantees. It may be unavailable at times, and features may change.
        Keep your own copy of important work.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the extent allowed by law, ScholarLeaf and its owner are not
        liable for lost data, lost grades, or other damages that result from
        using the app.
      </p>

      <h2>Privacy</h2>
      <p>
        How we handle your information is described in our{' '}
        <Link to="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. Continuing to use the app after a change
        means you accept the new terms.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms can be sent to the site owner through the
        contact address listed on{' '}
        <Link to="/">scholarleaf.app</Link>.
      </p>
    </article>
  )
}
