export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path d="M8 10.5c2.6-1 5.3-1 8 .8v11c-2.7-1.8-5.4-1.8-8-.8v-11z" fill="var(--paper)" />
      <path d="M24 10.5c-2.6-1-5.3-1-8 .8v11c2.7-1.8 5.4-1.8 8-.8v-11z" fill="var(--paper)" opacity=".8" />
      <circle cx="23" cy="9" r="3" fill="var(--gold)" />
    </svg>
  );
}
