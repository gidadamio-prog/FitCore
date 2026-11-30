import { describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { getSettings, setSetting } from '@/data/profileRepo';
import { fight, initWorld, openChest, retreatSiege, siege, travel } from '@/data/worldRepo';
import { computeGame, type GameInput, type GameState } from '@/domain/gamification';
import { EXERCISE_LIBRARY } from '@/data/exerciseLibrary';
import { today } from '@/domain/dates';
import { capitalOf } from '@/domain/world';

async function game(over: Partial<GameInput> = {}): Promise<GameState> {
  const s = await getSettings();
  return computeGame({ today: today(), entries: [], goals: [], workouts: [], cardio: [], measurements: [], water: [], recovery: [], recipesCount: 0, exercises: EXERCISE_LIBRARY, trainingDaysPerWeek: 3, waterGoalMl: 2500, worldLog: s.worldLog, ...over });
}

describe('Weltkarte – Aktionen', () => {
  it('Start, Reisen, Kampf, Truhe, AP-Verbrauch und Beute', async () => {
    await freshDb();
    await setSetting('hero', { id: 'h', name: 'Max', classId: 'legionar', color: '#a00', createdAt: today() } as never);
    expect(await initWorld(await game())).toBe(true);
    expect(await initWorld(await game())).toBe(false); // nur einmal
    let g = await game();
    expect(g.world.ap).toBe(5);
    await travel('arverner-a', g);
    g = await game();
    expect(g.world.ap).toBe(4);
    const f = await fight('arverner-a', g);
    expect(f.result.won).toBe(true);
    g = await game();
    expect(g.world.ap).toBe(2);
    await expect(fight('arverner-a', g)).rejects.toThrow(/sammelt sich/);
    await expect(travel('arverner-d', g)).rejects.toThrow(/Nebel/);
    await travel('arverner-b', g);
    g = await game();
    await travel('arverner-c', g);
    g = await game();
    expect(g.world.state.pos).toBe('arverner-c');
    expect(g.world.ap).toBe(0);
    await expect(travel('arverner-d', g)).rejects.toThrow(/Besiege zuerst/);
    await expect(travel('arverner-b', g)).rejects.toThrow(/Aktionspunkte/);
    await expect(openChest('arverner-c', g)).rejects.toThrow(/keine Truhe/);
  });
  it('Belagerung: einmal pro Tag, Bossschaden bleibt; übernommene Bosse zählen als erobert', async () => {
    await freshDb();
    await setSetting('hero', { id: 'h', name: 'Max', classId: 'legionar', color: '#a00', createdAt: today() } as never);
    await setSetting('worldLog', [{ k: 'init', at: '2026-11-01T00:00:00Z', date: today(), pos: capitalOf('arverner'), conquered: [] }]);
    // AP schenken: viele Tage protokolliert ist hier zu aufwendig → Log-Init am Ziel und Start-AP nutzen
    let g = await game();
    const r1 = await siege(capitalOf('arverner'), g);
    expect(r1.result.dealt).toBeGreaterThan(0);
    g = await game();
    expect(g.campaign.current.remaining).toBe(g.campaign.current.boss.hp - r1.result.dealt + (r1.healed ?? 0));
    await expect(siege(capitalOf('arverner'), g)).rejects.toThrow(/Heute hast du schon/);
    // Übernahme: alter Feldzug mit Gallia besiegt
    await freshDb();
    g = await game();
    const legacy = { ...g, legacyDefeated: [{ bossId: 'gallia', date: '2026-10-01' }] };
    await initWorld(legacy);
    g = await game();
    expect(g.campaign.defeated.map((d) => d.boss.id)).toEqual(['gallia']);
    expect(g.world.state.pos).toBe(capitalOf('arverner'));
    expect(g.breakdown.boss.count).toBe(1);
    // Truhe in der eroberten Region ist noch zu holen
    await travel('arverner-g', g);
    g = await game();
    const c = await openChest('arverner-g', g);
    expect(c.loot.length + c.denare).toBeGreaterThan(0);
    g = await game();
    expect(g.world.state.opened.has('arverner-g')).toBe(true);
    expect(g.bonusDenare).toBeGreaterThanOrEqual(c.denare);
  });
  it('Rückzug aus der Belagerung: AP zurück, Boss erholt sich bis zum nächsten Checkpoint, heute nochmal angreifen', async () => {
    await freshDb();
    await setSetting('hero', { id: 'h', name: 'Max', classId: 'legionar', color: '#a00', createdAt: today() } as never);
    await setSetting('worldLog', [{ k: 'init', at: '2026-11-01T00:00:00Z', date: today(), pos: capitalOf('arverner'), conquered: [] }]);
    let g = await game();
    expect(g.world.ap).toBe(5);
    const r1 = await siege(capitalOf('arverner'), g);
    g = await game();
    expect(g.world.ap).toBe(2);
    // mitten im Kampf zurückziehen: Schaden < 25 % → Boss erholt sich bis 100 %
    const back = await retreatSiege(r1.siegeAt!, Math.round(r1.result.dealt / 2));
    expect(back.apBack).toBe(3);
    expect(back.hpAfter).toBe(back.hpMax);
    g = await game();
    expect(g.world.ap).toBe(5);
    expect(g.campaign.current.remaining).toBe(g.campaign.current.boss.hp);
    await expect(retreatSiege(r1.siegeAt!, 1)).rejects.toThrow(/schon zurückgezogen/);
    // heute noch einmal
    const r2 = await siege(capitalOf('arverner'), g);
    expect(r2.result.dealt).toBeGreaterThan(0);
  });
  it('Erster Eintrag des Tages bringt 2 AP – egal ob Wasser, Essen oder Gewicht', async () => {
    await freshDb();
    await setSetting('hero', { id: 'h', name: 'Max', classId: 'legionar', color: '#a00', createdAt: today() } as never);
    await setSetting('worldLog', [{ k: 'init', at: '2026-11-01T00:00:00Z', date: today(), pos: capitalOf('arverner'), conquered: [] }]);
    expect((await game()).world.ap).toBe(5);
    const water = await game({ water: [{ id: 'w', date: today(), ml: 250, createdAt: today() }] as never });
    expect(water.world.ap).toBe(7);
    expect(water.world.apToday).toBe(2);
    const weight = await game({ measurements: [{ id: 'm', date: today(), weightKg: 80 }] as never });
    expect(weight.world.ap).toBe(7);
    const both = await game({ water: [{ id: 'w', date: today(), ml: 250, createdAt: today() }] as never, measurements: [{ id: 'm', date: today(), weightKg: 80 }] as never });
    expect(both.world.ap).toBe(7);
  });
});
