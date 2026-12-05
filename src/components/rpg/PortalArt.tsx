// Gezeichneter Platzhalter: Teleport-Schrein – Steintor mit blauem Wirbel.
export function PortalArt({ size = 64, active = true }: { size?: number; active?: boolean }) {
  const c = active ? '#5fb4ff' : '#6b7280';
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} aria-hidden data-testid="portal-art">
      <defs>
        <radialGradient id={`pg-${active ? 1 : 0}`} cx="50%" cy="48%" r="55%">
          <stop offset="0%" stopColor="#e8f6ff" stopOpacity={active ? 0.95 : 0.3} />
          <stop offset="45%" stopColor={c} stopOpacity={active ? 0.85 : 0.4} />
          <stop offset="100%" stopColor="#123a66" stopOpacity={active ? 0.9 : 0.5} />
        </radialGradient>
      </defs>
      {active && <circle cx="40" cy="38" r="34" fill={c} opacity={0.18} />}
      <path d="M12 72 H68 L64 66 H16 Z" fill="#6b6257" stroke="#2b2520" strokeWidth="2" />
      <path d="M17 66 V30 A23 23 0 0 1 63 30 V66 Z" fill="#8a8073" stroke="#2b2520" strokeWidth="2.5" />
      <path d="M24 66 V32 A16 16 0 0 1 56 32 V66 Z" fill={`url(#pg-${active ? 1 : 0})`} />
      {/* Wirbel */}
      <g fill="none" stroke="#e8f6ff" strokeWidth="2" strokeLinecap="round" opacity={active ? 0.9 : 0.35}>
        <path d="M40 44 m-3 0 a3 3 0 1 1 6 0 a6 6 0 1 1 -12 0 a9 9 0 1 1 18 0 a12 12 0 1 1 -24 0" />
      </g>
      {/* Runen am Bogen */}
      <g fill={c} opacity={active ? 1 : 0.5}>
        <circle cx="40" cy="12" r="2.6" />
        <circle cx="24" cy="18" r="2" />
        <circle cx="56" cy="18" r="2" />
        <circle cx="18" cy="34" r="1.8" />
        <circle cx="62" cy="34" r="1.8" />
      </g>
    </svg>
  );
}
