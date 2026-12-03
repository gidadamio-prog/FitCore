import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshDb } from './helpers';
import { getSettings, setSetting } from '@/data/profileRepo';
import { retreatSiege, siege } from '@/data/worldRepo';
import { buildEngine, claimExpeditions, dismissMerc, hireMerc, lendToMerc, sendExpedition, upgradeCompany } from '@/data/companyRepo';
import { equipToHero } from '@/data/arena';
import { computeGame, type GameInput, type GameState } from '@/domain/gamification';
import { EXERCISE_LIBRARY } from '@/data/exerciseLibrary';
import { today } from '@/domain/dates';
import { capitalOf } from '@/domain/world';
import { companyState } from '@/domain/company';
import { armorItemId } from '@/domain/armor';

async function game(over: Partial<GameInput> = {}): Promise<GameState> {
  const s = await getSettings();
  return computeGame({ today: today(), entries: [], goals: [], workouts: [], cardio: [], measurements: [], water: [], recovery: [], recipesCount: 0, exercises: EXERCISE_LIBRARY, trainingDaysPerWeek: 3, waterGoalMl: 2500, worldLog: s.worldLog, ...over });
}
const active = { water: [{ id: 'w', date: today(), ml: 250, createdAt: today() }] } as never as Partial<GameInput>;

async function setup(pos = capitalOf('arverner')) {
  await freshDb();
  await setSetting('hero', { id: 'h', name: 'Max', classId: 'legionar', color: '#a00', createdAt: today() } as never);
  // Startkapital: Denare und Material aus einer früheren Truhe
  await setSetting('worldLog', [
    { k: 'init', at: '2026-11-01T00:00:00Z', date: today(), pos, conquered: [] },
    { k: 'chest', at: '2026-11-01T00:00:01Z', date: '2026-11-01', node: 'arverner-c', ap: 0, loot: [], denare: 2000, mats: { eisen: 30, silber: 10, gold: 5 } },
  ]);
}

afterEach(() => vi.useRealTimers());

describe('Kompanie', () => {
  it('Werkstatt: Gerät bauen (AP + Material), in der Belagerung verbrauchen, beim Rückzug zurück', async () => {
    await setup();
    let g = await game(active);
    expect(g.world.ap).toBe(7);
    await buildEngine('rammbock', g);
    await expect(buildEngine('katapult', await game(active))).rejects.toThrow(/Kompanie-Stufe 2/);
    let s = await getSettings();
    expect(companyState(s.worldLog).engines.rammbock).toBe(1);
    g = await game(active);
    expect(g.world.ap).toBe(3);
    const o = await siege(capitalOf('arverner'), g, ['rammbock']);
    expect(o.engines).toEqual(['Rammbock']);
    s = await getSettings();
    expect(companyState(s.worldLog).engines.rammbock).toBe(0);
    await retreatSiege(o.siegeAt!, 1);
    s = await getSettings();
    expect(companyState(s.worldLog).engines.rammbock).toBe(1);
    await expect(siege(capitalOf('arverner'), await game(active), ['katapult'])).rejects.toThrow(/Kein Katapult/);
  });

  it('Söldner anwerben, ausbauen, Ausrüstung leihen (nicht vom Helden), Expedition senden und abholen', async () => {
    await setup();
    let g = await game(active);
    const a = await hireMerc('legionaer', g);
    const b = await hireMerc('traeger', await game(active));
    const c = await hireMerc('spaeher', await game(active));
    await expect(hireMerc('feldscher', await game(active))).rejects.toThrow(/Plätze belegt/);
    expect(await upgradeCompany(await game(active))).toBe(2);
    await upgradeCompany(await game(active));
    await hireMerc('feldscher', await game(active));
    let s = await getSettings();
    expect(companyState(s.worldLog).mercs).toHaveLength(4);
    // Ausleihe: Startwaffe trägt der Held → nicht leihbar; anderes Teil ja, dann für den Helden gesperrt
    await expect(lendToMerc(a.id, 'main', 'waffe-schwert-00', await game(active))).rejects.toThrow(/trägt das Teil/);
    await setSetting('armorLoot', [armorItemId(1, 'chest')]);
    await lendToMerc(a.id, 'chest', armorItemId(1, 'chest'), await game(active));
    s = await getSettings();
    expect(s.mercGear[a.id]?.chest).toBe(armorItemId(1, 'chest'));
    await expect(equipToHero(armorItemId(1, 'chest'), await game(active))).rejects.toThrow(/verliehen/);
    // Expedition
    g = await game(active);
    const sent = await sendExpedition('arverner', [a.id, b.id, c.id], 4, g);
    expect(sent.power).toBeGreaterThan(0);
    g = await game(active);
    expect(g.world.ap).toBe(7 - 3);
    await expect(sendExpedition('arverner', [a.id], 4, g)).rejects.toThrow(/nicht bereit|gleichzeitig/);
    await expect(claimExpeditions(g)).rejects.toThrow(/Noch ist kein Trupp/);
    await expect(dismissMerc(a.id, g)).rejects.toThrow(/Expedition/);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 5 * 3600_000);
    const res = await claimExpeditions(await game(active));
    expect(res).toHaveLength(1);
    expect(res[0]!.denare).toBeGreaterThan(0);
    expect(res[0]!.mats.eisen ?? 0).toBeGreaterThan(0);
    s = await getSettings();
    const st = companyState(s.worldLog);
    expect(st.expeditions).toHaveLength(0);
    expect(st.mercs.find((m) => m.id === a.id)!.xp).toBeGreaterThan(0);
    expect(st.mercs.find((m) => m.id === a.id)!.busyUntil).toBeNull();
    // Entlassen gibt die Leihgabe zurück
    await dismissMerc(a.id, await game(active));
    s = await getSettings();
    expect(s.mercGear[a.id]).toBeUndefined();
  });
});
