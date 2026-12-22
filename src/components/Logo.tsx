type LogoProps = {
  className?: string
}

// Inline so it can take its color from CSS (the .svg file uses currentColor,
// which only works when the SVG is in the DOM rather than loaded as an <img>)
export default function Logo({ className }: LogoProps) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4.5 23.2 31 11.7a2.6 2.6 0 0 1 2 0l26.5 11.5a1.7 1.7 0 0 1 0 3.1L33 37.8a2.6 2.6 0 0 1-2 0L4.5 26.3a1.7 1.7 0 0 1 0-3.1Z" />
      <path d="M14 31.1 30.2 38a5 5 0 0 0 3.6 0L50 31.1v11.1c0 2.4-7.8 8.1-18 8.1s-18-5.7-18-8.1V31.1Z" />
      <path d="M56.2 27.2h2.6v15.1h-2.6z" />
      <path d="M54.1 41.2h6.8l2.1 9.5a2.1 2.1 0 0 1-2.1 2.6h-6.8a2.1 2.1 0 0 1-2.1-2.6l2.1-9.5Z" />
    </svg>
  )
}
