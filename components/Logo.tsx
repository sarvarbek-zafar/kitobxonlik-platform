export default function Logo({ size = 26 }: { size?: number }) {
  // Ochiq kitob va barg — shablondagi tabiat uslubiga mos belgi
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M4 9c4-1.6 8-1.4 12 1v15c-4-2.4-8-2.6-12-1V9z" />
      <path d="M28 9c-4-1.6-8-1.4-12 1v15c4-2.4 8-2.6 12-1V9z" />
      <path d="M19 6.5c2.5-2.6 6-3 8-2.5-.3 3-2.6 5.6-6 5.8" stroke="var(--lime)" />
    </svg>
  );
}
