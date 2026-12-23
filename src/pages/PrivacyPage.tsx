import { Link } from 'react-router'

export default function PrivacyPage() {
  return (
    <article className="legal-page">
      <h1>Privacy Policy</h1>
      <p className="legal-updated">Last updated: December 23, 2026</p>

      <p>
        ScholarLeaf helps teachers organize courses and lets students keep
        track of their classwork. This policy explains what information the
        app collects and how it is used.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li>
          <strong>Account information:</strong> your name, email address,
          profile picture, and role (student or teacher). If you sign in with
          Google, we receive these details from your Google account. We never
          receive your Google password.
        </li>
        <li>
          <strong>Course content:</strong> courses you create or are enrolled
          in, assignments, the files you submit, grades, and feedback.
        </li>
        <li>
          <strong>Discussions:</strong> messages you post on course discussion
          boards and when you posted them.
        </li>
      </ul>

      <h2>How we use it</h2>
      <p>
        We use this information only to run the app: to sign you in, show
        courses and assignments to the right people, accept submissions,
        record grades, and display discussions. We do not sell your
        information and we do not use it for advertising.
      </p>

      <h2>Who can see your information</h2>
      <ul>
        <li>
          Teachers can see the names, submissions, and grades of students
          enrolled in their courses.
        </li>
        <li>
          Students can see their own submissions and grades, and the messages
          in course discussions they belong to.
        </li>
        <li>Discussion messages are visible to everyone in that course.</li>
      </ul>

      <h2>Service providers</h2>
      <p>
        We use trusted services to operate the app. Clerk handles sign-in and
        account management. Supabase stores course data and uploaded files.
        Vercel hosts the website. These providers process data only to
        provide their services to us.
      </p>

      <h2>Storage and retention</h2>
      <p>
        Your information is kept while your account and the related courses
        exist. You can ask for your account and data to be deleted at any
        time.
      </p>

      <h2>Children</h2>
      <p>
        ScholarLeaf is meant to be used with the knowledge and permission of
        a school, teacher, or parent where required. If you believe a child
        has provided information without appropriate permission, contact us
        and we will remove it.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask to see, correct, or delete your information by contacting
        us. Teachers can also remove students from their courses and delete
        discussion messages.
      </p>

      <h2>Changes</h2>
      <p>
        We may update this policy from time to time. The date at the top
        shows when it was last changed.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy can be sent to the site owner through the
        contact address listed on{' '}
        <Link to="/">scholarleaf.app</Link>.
      </p>
    </article>
  )
}
