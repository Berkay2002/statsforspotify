/** Our own mark: one band climbs over another. */
export function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path fill="currentColor" d="M0 3C18 3 14 17 32 17V29C14 29 18 15 0 15Z" />
      <path fill="var(--accent)" d="M0 17C18 17 14 3 32 3V15C14 15 18 29 0 29Z" />
    </svg>
  );
}
