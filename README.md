# StudentManager

StudentManager is a web app that helps teachers organize courses and lets
students keep track of their classwork in one place.

![StudentManager course dashboard](docs/studentmanager-dashboard.png)

## Features

- Secure student and teacher accounts
- Course dashboards with active assignments and course details
- Course discussions for students and teachers
- Live discussion updates and teacher message moderation
- Assignment creation, submission, grading, and grade tracking
- Student enrollment and class rosters
- File submissions with submission limits
- Assignment status and due-date tracking
- Responsive layouts for desktop, tablet, and mobile

## Mobile experience

StudentManager is designed to work well on phones and tablets. Course pages use
touch-friendly controls, responsive navigation, and mobile gestures. Discussions
support long-press message actions and a composer that adjusts to the on-screen
keyboard.

StudentManager can also be installed from a supported browser's menu. On iPhone
or iPad, use Share and then Add to Home Screen. An internet connection is
required to access courses and classwork; the app displays an offline page when
it cannot connect. Installation and offline support require HTTPS (or localhost).

## Technology

- React
- TypeScript
- Vite
- Clerk authentication
- Supabase database, storage, and realtime updates
