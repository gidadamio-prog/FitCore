import { describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { getSettings, setSetting } from '@/data/profileRepo';
import { completeTrial } from '@/data/worldRepo';
import { learnTalents } from '@/data/arena';
import { computeGame, type GameInput, type GameState } from '@/domain/gamification';
import { EXERCISE_LIBRARY } from '@/data/exerciseLibrary';
import { addDays, today } from '@/domain/dates';
import { heroTalents } from '@/domain/gear';
import type { CardioSession } from '@/domain/types';

const cardio = (n: number): CardioSession[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, date: addDays(today(), -i), startedAt: '', activity: 'laufen', durationMin: 30, estimatedKcal: 300, createdAt: '' }) as unknown as CardioSession);

async function game(over: Partial<GameInput> = {}): Promise<GameState> {
  const s = await getSettings();
  return computeGame({ today: today(), entries: [], goals: [], workouts: [], cardio: [], measurements: [], water: [], recovery: [], recipesCount: 0, exercises: EXERCISE_LIBRARY, trainingDaysPerWeek: 3, waterGoalMl: 2500, worldLog: s.worldLog, ...over });
}

describe('Prüfung ablegen', () => {
  it('am Ort, mit erfüllter Bedingung und 2 AP → +1 Talentpunkt; zweimal geht nicht; eroberte Hauptstadt bringt 2', async () => {
    await freshDb();
    await setSetting('hero', { id: 'h', name: 'Max', classId: 'legionar', color: '#a00', createdAt: today() } as never);
    await setSetting('worldLog', [{ k: 'init', at: '2026-11-01T00:00:00Z', date: today(), pos: 'arverner-h', conquered: [{ region: 'arverner', date: '2026-11-01' }] }]);
    // zu wenig Ausdauer
    await expect(completeTrial('arverner-h', await game({ cardio: cardio(2) }))).rejects.toThrow(/Noch nicht geschafft: 2\/3/);
    await expect(completeTrial('arverner-d', await game({ cardio: cardio(3) }))).rejects.toThrow(/Geh zuerst dorthin/);
    let g = await game({ cardio: cardio(3) });
    expect(g.talentBonus).toEqual({ boss: 2, trials: 0, total: 2 });
    const r = await completeTrial('arverner-h', g);
    expect(r.def.name).toBe('Schrein der Ausdauer');
    g = await game({ cardio: cardio(3) });
    expect(g.talentBonus.total).toBe(3);
    await expect(completeTrial('arverner-h', g)).rejects.toThrow(/schon bestanden/);
    // die Bonuspunkte lassen sich ausgeben – auch mehrfach in eine Meisterschaft
    const lvl = g.level.level;
    const plan = ['krieger-a1', 'krieger-a2', 'krieger-M1', 'krieger-M1', 'krieger-M1'].slice(0, lvl + 1 + 3);
    await learnTalents(plan, g);
    const s = await getSettings();
    const t = heroTalents(s.hero!, lvl, g.talentBonus.total);
    expect(t.talents).toEqual(plan);
    expect(t.free).toBe(lvl + 1 + 3 - plan.length);
  });
});
