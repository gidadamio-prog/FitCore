// Welches Stück läuft wo? (reine Logik, getestet)
import { REGIONS } from '@/domain/world';
import type { ThemeId } from './music';

export const HELD_AREAS = ['/held', '/erfolge', '/vorschau'];

/** Kampf: Boss → eigenes Boss-Stück, sonst Kampf in der Tonart der Region */
export function fightTheme(o: { regionName: string; foe: { kind: string } }): ThemeId {
  const region = REGIONS.find((r) => r.name === o.regionName);
  if (o.foe.kind === 'boss' && region) return `boss:${region.bossId}`;
  return `kampf:${region?.id ?? 'arverner'}`;
}

export function musicFor(p: { music: 'off' | 'game' | 'all'; muted: boolean; pathname: string; fight: ThemeId | null; mapRegion: string }): ThemeId | null {
  if (p.muted || p.music === 'off') return null;
  if (p.fight) return p.fight;
  if (HELD_AREAS.some((a) => p.pathname.startsWith(a))) return 'held';
  if (p.pathname.startsWith('/karte') || p.music === 'all') return `region:${p.mapRegion}`;
  return null;
}
