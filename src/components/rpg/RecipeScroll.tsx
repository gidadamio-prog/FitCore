// Schmiede-Rezepte als gezeichnete Schriftrolle: Pergament mit Rollen, Runen-Zeilen und einem Wachssiegel in der
// Farbe der Eigenschaft (mit Symbol). Wie die Truhe komplett als SVG gezeichnet – keine Bilddatei nötig.
import { useId } from 'react';
import { Crosshair, Droplets, Feather, Heart, HeartPulse, Hourglass, ShieldHalf, Swords, WandSparkles, Wind, type LucideIcon } from 'lucide-react';
import { affixById, recipeName, type AffixStat } from '@/domain/affixes';
import { cn } from '../ui';

export const AFFIX_ICON: Record<AffixStat, LucideIcon> = {
  atk: Swords,
  hp: Heart,
  crit: Crosshair,
  critDmg: Droplets,
  haste: Wind,
  res: ShieldHalf,
  leech: HeartPulse,
  skill: WandSparkles,
  cdr: Hourglass,
  dodge: Feather,
};

export function RecipeScroll({ stat, size = 96, locked = false, className, title }: { stat: AffixStat; size?: number; locked?: boolean; className?: string; title?: string }) {
  const id = useId().replace(/:/g, '');
  const d = affixById(stat)!;
  const Icon = AFFIX_ICON[stat];
  const seal = locked ? '#5a5560' : d.color;
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} className={cn('drop-shadow-[0_4px_6px_rgba(0,0,0,0.45)]', className)} role="img" aria-label={title ?? recipeName(`rezept-${stat}`)} data-testid={`recipe-scroll-${stat}`}>
      <defs>
        <linearGradient id={`p${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={locked ? '#6b6670' : '#f4e4bd'} />
          <stop offset="1" stopColor={locked ? '#4c4852' : '#d9bf88'} />
        </linearGradient>
        <linearGradient id={`r${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={locked ? '#55505a' : '#c9a86a'} />
          <stop offset="0.5" stopColor={locked ? '#7a7580' : '#f1dca8'} />
          <stop offset="1" stopColor={locked ? '#3e3a44' : '#a47f45'} />
        </linearGradient>
        <radialGradient id={`s${id}`} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="0.35" stopColor={seal} />
          <stop offset="1" stopColor="#000000" stopOpacity="0.55" />
        </radialGradient>
      </defs>
      {/* Pergament mit leicht welligen Kanten */}
      <path d="M18 18 Q60 13 102 18 L102 80 Q60 86 18 80 Z" fill={`url(#p${id})`} stroke={locked ? '#3a3640' : '#8a6a38'} strokeWidth="1.2" />
      {/* Schreibzeilen */}
      {[30, 38, 46, 54].map((y, i) => (
        <path key={y} d={`M28 ${y} Q${50 + i * 3} ${y - 1.5} ${i % 2 ? 70 : 78} ${y}`} stroke={locked ? '#3a3640' : '#7a5a30'} strokeOpacity="0.55" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      ))}
      {/* Runen */}
      <path d="M30 63 l4 -6 l4 6 M42 57 v6 M46 57 l4 6 M54 57 l4 3 l-4 3" stroke={locked ? '#3a3640' : '#6b4a22'} strokeOpacity="0.7" strokeWidth="1.3" fill="none" />
      {/* Rollen oben und unten */}
      <rect x="10" y="10" width="100" height="10" rx="5" fill={`url(#r${id})`} stroke={locked ? '#2e2a34' : '#6e4f24'} strokeWidth="1" />
      <rect x="10" y="78" width="100" height="10" rx="5" fill={`url(#r${id})`} stroke={locked ? '#2e2a34' : '#6e4f24'} strokeWidth="1" />
      <circle cx="10" cy="15" r="4" fill={locked ? '#3a3640' : '#5a3d1c'} />
      <circle cx="110" cy="15" r="4" fill={locked ? '#3a3640' : '#5a3d1c'} />
      <circle cx="10" cy="83" r="4" fill={locked ? '#3a3640' : '#5a3d1c'} />
      <circle cx="110" cy="83" r="4" fill={locked ? '#3a3640' : '#5a3d1c'} />
      {/* Band und Wachssiegel */}
      <path d="M84 70 l-6 22 l6 -4 l5 5 l1 -23 Z" fill={seal} opacity="0.85" />
      <path d="M93 70 l3 22 l-6 -5 l-3 6 l-2 -23 Z" fill={seal} opacity="0.65" />
      <path d="M88 52 m-15 0 a15 15 0 1 0 30 0 a15 15 0 1 0 -30 0" fill={`url(#s${id})`} />
      <circle cx="88" cy="52" r="11" fill="none" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="1.2" strokeDasharray="2 2" />
      <Icon x={80} y={44} width={16} height={16} color="#fff" strokeWidth={2.4} opacity={locked ? 0.5 : 0.95} />
    </svg>
  );
}
