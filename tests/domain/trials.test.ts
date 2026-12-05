import { describe, expect, it } from 'vitest';
import { TRIALS, TRIAL_NODES, talentBonus, trialAt, trialProgress, regionTrials } from '@/domain/trials';
import { REGIONS, nodeById, replayWorld, type WorldEvent } from '@/domain/world';
import { emptyDayFacts, type DayFacts } from '@/domain/gamification';
import { addDays } from '@/domain/dates';

const facts = (days: Record<string, Partial<DayFacts>>) => new Map(Object.entries(days).map(([d, f]) => [d, { ...emptyDayFacts(d), ...f }]));

describe('Prüfungen auf der Karte', () => {
  it('zwei feste Prüfungen je Region an Dorf/Lager und Kreuzweg, jede Art dreimal', () => {
    expect(TRIAL_NODES.size).toBe(REGIONS.length * 2);
    for (const [node] of TRIAL_NODES) expect(nodeById(node), node).toBeDefined();
    for (const t of TRIALS) expect([...TRIAL_NODES.values()].filter((x) => x === t.id)).toHaveLength(3);
    expect(regionTrials(replayWorld([]), 'arverner').map((t) => t.def.id)).toEqual(['ausdauer', 'quelle']);
  });
  it('Fortschritt zählt nur den Zeitraum bis heute', () => {
    const today = '2026-12-05';
    const f = facts({ [today]: { workouts: 1 }, [addDays(today, -3)]: { workouts: 1, cardioSessions: 1 }, [addDays(today, -9)]: { workouts: 5 } });
    expect(trialProgress(trialAt('arverner-h')!, f, today)).toEqual({ progress: 3, need: 3, met: true });
    expect(trialProgress(trialAt('arverner-h')!, f, addDays(today, -1)).met).toBe(false);
    const scan = facts({ [addDays(today, -13)]: { bodyScan: true } });
    const waage = TRIALS.find((t) => t.id === 'waage')!;
    expect(trialProgress(waage, scan, today).met).toBe(true);
    expect(trialProgress(waage, scan, addDays(today, 1)).met).toBe(false);
  });
  it('Talentpunkte: 2 je eroberter Hauptstadt, 1 je Prüfung (doppelt zählt nicht)', () => {
    const log: WorldEvent[] = [
      { k: 'init', at: 'a', date: '2026-12-01', pos: 'arverner-f', conquered: [{ region: 'arverner', date: '2026-11-01' }] },
      { k: 'trial', at: 'b', date: '2026-12-02', node: 'arverner-h', ap: 2, loot: [], denare: 30, trial: 'ausdauer' },
      { k: 'trial', at: 'c', date: '2026-12-03', node: 'arverner-h', ap: 2, loot: [], denare: 30, trial: 'ausdauer' },
    ];
    const w = replayWorld(log);
    expect(w.trials.get('arverner-h')).toBe('2026-12-02');
    expect(talentBonus(w)).toEqual({ boss: 2, trials: 1, total: 3 });
  });
});
