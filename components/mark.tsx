/** Our own mark: a band climbs through a square. */
export function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path fill="currentColor" d="M1 1H19.45C14.05 5.44 11.83 18.35 6 18.35H1ZM31 31H12.55C17.95 26.56 20.17 13.65 26 13.65H31Z" />
      <path fill="var(--accent)" d="M1 21H6C15.8 21 16.2 1 26 1H31V11H26C16.2 11 15.8 31 6 31H1Z" />
    </svg>
  );
}
