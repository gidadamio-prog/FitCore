// Gezeichnete Platzhalter für die Prüfungen auf der Karte: ein Steinschrein mit dem Zeichen der Prüfung.
import type { TrialId } from '@/domain/trials';

const ACCENT: Record<TrialId, string> = {
  ausdauer: '#c0392b',
  quelle: '#3b8fd8',
  pilger: '#8a9a5b',
  festtafel: '#d4a64a',
  waage: '#9b7bd0',
  morgenrot: '#f08a3c',
  hain: '#2f7d5b',
  lehre: '#7a5a3a',
};
export const trialColor = (id: TrialId) => ACCENT[id];

/** Zeichen der Prüfung (im Kreis 0..40, Mitte 20/20) */
function Sigil({ id, c }: { id: TrialId; c: string }) {
  const s = { stroke: c, strokeWidth: 2.4, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (id) {
    case 'ausdauer': // Flamme
      return <path d="M20 8 C26 15 28 19 26 25 C25 30 22 32 20 32 C16 32 13 29 13 25 C13 21 16 19 17 15 C18 19 20 20 21 20 C22 16 21 12 20 8 Z" {...s} fill={c} fillOpacity={0.35} />;
    case 'quelle': // Tropfen und Wellen
      return (
        <g {...s}>
          <path d="M20 7 C24 13 26 16 26 19 A6 6 0 0 1 14 19 C14 16 16 13 20 7 Z" fill={c} fillOpacity={0.35} />
          <path d="M9 28 Q14 25 19 28 T29 28 T35 27" />
          <path d="M7 33 Q12 30 17 33 T27 33 T33 32" />
        </g>
      );
    case 'pilger': // Stab und Weg
      return (
        <g {...s}>
          <path d="M14 33 L22 8" />
          <circle cx="22.5" cy="8" r="2.2" fill={c} />
          <path d="M22 33 Q26 27 24 22 T29 12" strokeDasharray="2.5 3" />
        </g>
      );
    case 'festtafel': // Kelch
      return (
        <g {...s}>
          <path d="M12 9 H28 C28 17 25 21 20 21 C15 21 12 17 12 9 Z" fill={c} fillOpacity={0.35} />
          <path d="M20 21 V29 M14 31 H26" />
        </g>
      );
    case 'waage': // Waage
      return (
        <g {...s}>
          <path d="M20 8 V31 M13 32 H27 M9 13 H31" />
          <path d="M9 13 L5 22 H13 Z M31 13 L27 22 H35 Z" fill={c} fillOpacity={0.35} />
        </g>
      );
    case 'morgenrot': // aufgehende Sonne
      return (
        <g {...s}>
          <path d="M10 27 A10 10 0 0 1 30 27 Z" fill={c} fillOpacity={0.35} />
          <path d="M5 31 H35 M20 9 V13 M9.5 14.5 L12 17 M30.5 14.5 L28 17 M5 22 H8 M32 22 H35" />
        </g>
      );
    case 'hain': // Mond über Baum
      return (
        <g {...s}>
          <path d="M27 6 A6 6 0 1 0 33 13 A5 5 0 1 1 27 6 Z" fill={c} fillOpacity={0.35} />
          <path d="M16 33 V25 M16 25 L10 25 L16 13 L22 25 Z" fill={c} fillOpacity={0.25} />
        </g>
      );
    case 'lehre': // offenes Buch
      return (
        <g {...s}>
          <path d="M20 12 C16 9 11 9 7 10 V30 C11 29 16 29 20 32 C24 29 29 29 33 30 V10 C29 9 24 9 20 12 Z" fill={c} fillOpacity={0.25} />
          <path d="M20 12 V32 M11 15 H16 M11 19 H16 M24 15 H29 M24 19 H29" />
        </g>
      );
  }
}

/** Steinschrein mit Zeichen; `done` = Flamme brennt golden */
export function TrialArt({ id, size = 72, done = false }: { id: TrialId; size?: number; done?: boolean }) {
  const c = ACCENT[id];
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} data-testid={`trial-art-${id}`} aria-hidden>
      <defs>
        <radialGradient id={`tg-${id}`} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor={done ? '#f2c14e' : c} stopOpacity={0.55} />
          <stop offset="100%" stopColor={done ? '#f2c14e' : c} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx="40" cy="36" r="34" fill={`url(#tg-${id})`} />
      {/* Sockel und Bogen */}
      <path d="M14 70 H66 L62 64 H18 Z" fill="#6b6257" stroke="#2b2520" strokeWidth="2" />
      <path d="M20 64 V30 A20 20 0 0 1 60 30 V64 Z" fill="#8a8073" stroke="#2b2520" strokeWidth="2.5" />
      <path d="M26 64 V32 A14 14 0 0 1 54 32 V64 Z" fill="#2f2a26" />
      <path d="M20 40 H26 M54 40 H60 M20 52 H26 M54 52 H60" stroke="#5e554b" strokeWidth="2" />
      <g transform="translate(20 22)">
        <circle cx="20" cy="20" r="17" fill="#1c1916" stroke={done ? '#f2c14e' : c} strokeWidth="2" />
        <Sigil id={id} c={done ? '#f2c14e' : c} />
      </g>
      {done && <path d="M58 12 l3 6 6 1 -4.5 4.5 1 6.5 -5.5 -3 -5.5 3 1 -6.5 -4.5 -4.5 6 -1 z" fill="#f2c14e" stroke="#2b1d10" strokeWidth="1.5" />}
    </svg>
  );
}
