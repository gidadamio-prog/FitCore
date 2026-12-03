// Kompanie-Bilder als SVG (Platzhalter, bis eigene Grafiken da sind): Söldner-Porträts je Rolle und Belagerungsgeräte.
import { useId } from 'react';
import type { EngineId, MercRole } from '@/domain/company';

const ROLE_COLOR: Record<MercRole, string> = { legionaer: '#a32b2b', spaeher: '#2f7d5b', traeger: '#8a6a38', feldscher: '#2b7a8a' };
export const roleColor = (r: MercRole) => ROLE_COLOR[r];

/** Brustbild im Medaillon; Kopfbedeckung und Zubehör je Rolle */
export function MercPortrait({ role, size = 56, injured = false, away = false }: { role: MercRole; size?: number; injured?: boolean; away?: boolean }) {
  const id = useId().replace(/:/g, '');
  const c = ROLE_COLOR[role];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={`Söldner (${role})`} data-testid={`merc-portrait-${role}`} style={{ opacity: away ? 0.55 : 1 }}>
      <defs>
        <radialGradient id={`bg${id}`} cx="0.5" cy="0.35" r="0.75">
          <stop offset="0" stopColor={c} stopOpacity="0.55" />
          <stop offset="1" stopColor="#1a1510" />
        </radialGradient>
        <clipPath id={`cl${id}`}>
          <circle cx="32" cy="32" r="29" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="31" fill="#c9a86a" />
      <circle cx="32" cy="32" r="29" fill={`url(#bg${id})`} />
      <g clipPath={`url(#cl${id})`}>
        {/* Zubehör hinter dem Körper */}
        {role === 'spaeher' && <path d="M14 18 Q6 38 18 60" stroke="#6b4a22" strokeWidth="2.5" fill="none" />}
        {role === 'spaeher' && <path d="M14 18 L18 60" stroke="#d9c7a0" strokeWidth="0.8" />}
        {role === 'traeger' && <rect x="38" y="30" width="20" height="24" rx="5" fill="#6b4a22" stroke="#3e2a12" />}
        {/* Schultern / Körper */}
        <path d="M10 64 Q12 44 32 42 Q52 44 54 64 Z" fill={role === 'legionaer' ? '#8c8f96' : role === 'spaeher' ? '#355e3b' : role === 'traeger' ? '#9a7a4a' : '#e8e0cc'} stroke="#1a1510" strokeWidth="1" />
        {role === 'legionaer' && (
          <>
            <path d="M14 52 H50 M13 57 H51" stroke="#5c5f66" strokeWidth="2" />
            <path d="M10 64 Q12 46 24 43 L26 64 Z" fill="#a32b2b" opacity="0.85" />
          </>
        )}
        {role === 'traeger' && <path d="M22 44 L26 64 M42 44 L38 64" stroke="#3e2a12" strokeWidth="3" />}
        {role === 'feldscher' && (
          <>
            <path d="M20 44 L44 62" stroke="#6b4a22" strokeWidth="3" />
            <rect x="38" y="52" width="13" height="10" rx="2" fill="#8a6a38" />
            {/* Kräuterblatt auf der Tasche */}
            <path d="M44.5 54 Q48 57 44.5 60.5 Q41 57 44.5 54 Z" fill="#7fbf6a" />
          </>
        )}
        {/* Hals und Kopf */}
        <rect x="28" y="34" width="8" height="9" fill="#c99a76" />
        <ellipse cx="32" cy="27" rx="9" ry="10.5" fill="#d9a982" stroke="#1a1510" strokeWidth="0.8" />
        <path d="M27.5 27 h2.5 M34 27 h2.5" stroke="#2a1d12" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M29.5 32.5 Q32 34 34.5 32.5" stroke="#7a4a32" strokeWidth="1" fill="none" />
        {/* Kopfbedeckung */}
        {role === 'legionaer' && (
          <>
            <path d="M22 26 Q22 13 32 13 Q42 13 42 26 L40 24 Q32 19 24 24 Z" fill="#b8bcc4" stroke="#4a4d54" />
            <path d="M22 25 L20 33 L24 31 Z M42 25 L44 33 L40 31 Z" fill="#9a9ea6" stroke="#4a4d54" strokeWidth="0.6" />
            <path d="M26 13 Q32 2 38 13 Q32 9 26 13 Z" fill="#c0392b" stroke="#6e1a12" strokeWidth="0.6" />
          </>
        )}
        {role === 'spaeher' && <path d="M20 34 Q19 14 32 9 Q45 14 44 34 Q40 22 32 21 Q24 22 20 34 Z" fill="#2c4a30" stroke="#16281a" />}
        {role === 'traeger' && (
          <>
            <ellipse cx="32" cy="19.5" rx="14" ry="3.5" fill="#7a5a2e" stroke="#3e2a12" />
            <path d="M24 19 Q25 11 32 11 Q39 11 40 19 Z" fill="#8a6a38" stroke="#3e2a12" />
          </>
        )}
        {role === 'feldscher' && (
          <>
            <path d="M23 20 Q32 14 41 20 L41 23 Q32 18 23 23 Z" fill="#e8e0cc" stroke="#8a7f68" />
            <path d="M23 19 Q32 9 41 19" fill="#5a3d1c" />
          </>
        )}
        {injured && (
          <>
            <path d="M24 22 Q32 18 40 22" stroke="#f4f0e6" strokeWidth="4" fill="none" />
            <path d="M33 21 l2 0" stroke="#a32b2b" strokeWidth="2" />
          </>
        )}
      </g>
    </svg>
  );
}

/** Belagerungsgeräte */
export function EngineArt({ id, size = 72, dim = false }: { id: EngineId; size?: number; dim?: boolean }) {
  const wood = dim ? '#5a5560' : '#8a5a2b';
  const dark = dim ? '#3a3640' : '#4e3115';
  const iron = dim ? '#6b6670' : '#8c8f96';
  const wheel = (cx: number, cy: number, r: number) => (
    <g key={`${cx}-${cy}`}>
      <circle cx={cx} cy={cy} r={r} fill={dark} stroke={iron} strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r={r * 0.25} fill={iron} />
      <path d={`M${cx - r} ${cy} H${cx + r} M${cx} ${cy - r} V${cy + r}`} stroke={iron} strokeWidth="1" />
    </g>
  );
  return (
    <svg viewBox="0 0 100 80" width={size} height={(size * 80) / 100} role="img" aria-label={id} data-testid={`engine-art-${id}`} className="drop-shadow-[0_3px_4px_rgba(0,0,0,0.4)]">
      <ellipse cx="50" cy="74" rx="44" ry="4" fill="#000" opacity="0.2" />
      {id === 'rammbock' && (
        <>
          <path d="M14 30 L50 12 L86 30 Z" fill={dark} stroke="#2a1a0a" />
          <path d="M18 30 V62 M82 30 V62 M50 14 V30" stroke={wood} strokeWidth="4" />
          <path d="M10 62 H90" stroke={wood} strokeWidth="5" />
          <path d="M34 30 L36 44 M66 30 L64 44" stroke="#c9a86a" strokeWidth="1.2" />
          <rect x="4" y="42" width="78" height="9" rx="4" fill={wood} stroke={dark} />
          <path d="M4 42 Q-2 46.5 4 51 Z" fill={iron} stroke="#3a3d44" />
          <circle cx="2" cy="46.5" r="3.5" fill={iron} />
          {[22, 50, 78].map((x) => wheel(x, 66, 7))}
        </>
      )}
      {id === 'katapult' && (
        <>
          <path d="M16 58 H84 M22 58 L40 30 L58 58" stroke={wood} strokeWidth="5" strokeLinejoin="round" />
          <path d="M40 30 L74 6" stroke={wood} strokeWidth="4" strokeLinecap="round" />
          <path d="M70 4 Q80 2 80 12 Q72 14 70 4 Z" fill={dark} stroke="#2a1a0a" />
          <circle cx="76" cy="7" r="3.5" fill="#8c8f96" />
          <path d="M40 30 L36 44" stroke="#c9a86a" strokeWidth="1.5" />
          <rect x="30" y="44" width="12" height="10" fill={dark} />
          {[26, 74].map((x) => wheel(x, 64, 9))}
        </>
      )}
      {id === 'turm' && (
        <>
          <path d="M30 66 L34 10 H66 L70 66 Z" fill={wood} stroke={dark} strokeWidth="1.5" />
          {[22, 36, 50].map((y) => (
            <path key={y} d={`M33 ${y} H67`} stroke={dark} strokeWidth="2" />
          ))}
          <path d="M40 10 V66 M50 10 V66 M60 10 V66" stroke={dark} strokeWidth="0.8" opacity="0.6" />
          <path d="M32 10 l3 -6 h6 l2 6 h4 l2 -6 h6 l2 6 h4 l2 -6 h6 l3 6" fill={wood} stroke={dark} />
          <path d="M66 16 L88 6 L88 14 L67 26 Z" fill={dark} stroke="#2a1a0a" />
          <rect x="44" y="40" width="12" height="14" rx="1" fill="#1a1510" />
          <path d="M12 66 H88" stroke={wood} strokeWidth="4" />
          {[24, 50, 76].map((x) => wheel(x, 70, 6))}
        </>
      )}
    </svg>
  );
}
