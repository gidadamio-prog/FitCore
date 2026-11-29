import { describe, expect, it } from 'vitest';
import { fightTheme, musicFor } from '@/audio/route';
import { ALL_THEMES, BOSS_MUSIC, REGION_MUSIC } from '@/audio/music';
import { CAMPAIGN } from '@/domain/rpg';
import { REGIONS } from '@/domain/world';

describe('Musik: welches Stück wo', () => {
  const base = { music: 'game' as const, muted: false, pathname: '/', fight: null, mapRegion: 'arverner' };
  it('Held-Bereich hat ein eigenes Stück, die Karte das der aktuellen Region, sonst Stille (Im Spiel)', () => {
    expect(musicFor({ ...base, pathname: '/held' })).toBe('held');
    expect(musicFor({ ...base, pathname: '/karte', mapRegion: 'sobekdelta' })).toBe('region:sobekdelta');
    expect(musicFor({ ...base, pathname: '/nutrition' })).toBeNull();
    expect(musicFor({ ...base, music: 'all', pathname: '/nutrition', mapRegion: 'dunkelwald' })).toBe('region:dunkelwald');
    expect(musicFor({ ...base, music: 'off', pathname: '/karte' })).toBeNull();
    expect(musicFor({ ...base, muted: true, pathname: '/held' })).toBeNull();
  });
  it('Kampf: jeder Boss eigenes Stück, normale Gegner in der Tonart der Region; Kampf hat Vorrang', () => {
    expect(fightTheme({ regionName: 'Hunnensteppe', foe: { kind: 'boss' } })).toBe('boss:pannonia');
    expect(fightTheme({ regionName: 'Dunkelwald', foe: { kind: 'gegner' } })).toBe('kampf:dunkelwald');
    expect(fightTheme({ regionName: 'Unbekannt', foe: { kind: 'elite' } })).toBe('kampf:arverner');
    expect(musicFor({ ...base, pathname: '/held', fight: 'boss:gallia' })).toBe('boss:gallia');
  });
  it('jede Region und jeder Boss hat ein eigenes, unterscheidbares Stück', () => {
    expect(Object.keys(REGION_MUSIC).sort()).toEqual(REGIONS.map((r) => r.id).sort());
    expect(Object.keys(BOSS_MUSIC).sort()).toEqual(CAMPAIGN.map((b) => b.id).sort());
    const sig = (o: object) => JSON.stringify({ ...o, seed: 0 });
    expect(new Set(Object.values(REGION_MUSIC).map(sig)).size).toBe(12);
    expect(new Set(Object.values(BOSS_MUSIC).map(sig)).size).toBe(12);
    expect(ALL_THEMES).toHaveLength(1 + 12 + 12 + 12);
  });
});
