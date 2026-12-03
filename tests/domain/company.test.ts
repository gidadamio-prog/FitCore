import { describe, expect, it } from 'vitest';
import { companyState, expeditionLoot, expeditionQuality, expeditionSlots, mercLevel, mercSlots, mercStats, mercPower, regionReq, upgradeCost } from '@/domain/company';
import type { WorldEvent } from '@/domain/world';

const ev = (e: Partial<WorldEvent> & { k: WorldEvent['k'] }) => ({ at: '2026-12-01T10:00:00.000Z', date: '2026-12-01', ap: 0, loot: [], denare: 0, ...e }) as WorldEvent;

describe('Kompanie – Regeln', () => {
  it('Plätze und Ausbau: 3 → 8 Söldner, 1 → 3 Expeditionen; Kosten steigen', () => {
    expect([1, 3, 5, 10].map(mercSlots)).toEqual([3, 4, 5, 8]);
    expect([1, 4, 8].map(expeditionSlots)).toEqual([1, 2, 3]);
    expect(upgradeCost(1)).toEqual({ denare: 120, mats: { eisen: 2 } });
    expect(upgradeCost(4).mats).toEqual({ eisen: 5, silber: 2, gold: 1 });
  });
  it('Stärke: Stufe und Ausrüstung zählen, Legionär ×1,3; Soll wächst mit der Region', () => {
    const bare = mercPower('spaeher', mercStats(5, [], () => null));
    const geared = mercPower('spaeher', mercStats(5, ['waffe-schwert-05'], () => 'common'));
    expect(geared).toBeGreaterThan(bare);
    expect(mercPower('legionaer', mercStats(5, [], () => null))).toBe(Math.round(bare * 1.3));
    expect(regionReq(11)).toBeGreaterThan(regionReq(0) * 4);
    expect(mercLevel(0)).toBe(1);
    expect(mercLevel(30)).toBe(2);
    expect(mercLevel(1e9)).toBe(20);
  });
  it('Beute: deterministisch, wächst mit Dauer, Region, Stärke und Trägern; Verletzungen nur unter dem Soll', () => {
    const base = { ref: 'x', regionIdx: 3, hours: 4, power: 300, req: 300, mercs: [{ id: 'a', role: 'legionaer' as const }] };
    expect(expeditionLoot(base)).toEqual(expeditionLoot(base));
    expect(expeditionLoot({ ...base, hours: 12 }).denare).toBeGreaterThan(expeditionLoot(base).denare * 2);
    expect(expeditionLoot({ ...base, regionIdx: 8 }).denare).toBeGreaterThan(expeditionLoot(base).denare);
    expect(expeditionLoot({ ...base, mercs: [{ id: 'a', role: 'traeger' }] }).denare).toBeGreaterThan(expeditionLoot(base).denare);
    expect(expeditionLoot(base).injured).toEqual([]);
    let hurt = 0;
    for (let i = 0; i < 200; i++) hurt += expeditionLoot({ ...base, ref: `r${i}`, power: 60 }).injured.length;
    expect(hurt).toBeGreaterThan(40);
    let hurtF = 0;
    for (let i = 0; i < 200; i++) hurtF += expeditionLoot({ ...base, ref: `r${i}`, power: 60, mercs: [{ id: 'a', role: 'feldscher' }] }).injured.length;
    expect(hurtF).toBeLessThan(hurt);
    expect(expeditionQuality(10, 100)).toBe(0.2);
    expect(expeditionQuality(1000, 100)).toBe(1.8);
  });
  it('Zustand aus dem Weltlog: anwerben, Gerät bauen/verbrauchen/zurück, Expedition unterwegs/zurück/verletzt', () => {
    const log: WorldEvent[] = [
      ev({ k: 'hire', merc: { id: 'm1', name: 'Marcus Varro', role: 'legionaer' } }),
      ev({ k: 'company', level: 2 }),
      ev({ k: 'build', engine: 'rammbock' }),
      ev({ k: 'build', engine: 'katapult' }),
      ev({ k: 'siege', at: 's1', node: 'x', dmg: 0, killed: false, engines: ['rammbock'] }),
      ev({ k: 'expedition', at: '2026-12-01T10:00:00.000Z', region: 'arverner', mercs: ['m1'], hours: 4, power: 50, req: 100 }),
    ];
    let st = companyState(log);
    expect(st.level).toBe(2);
    expect(st.engines).toEqual({ rammbock: 0, katapult: 1, turm: 0 });
    expect(st.mercs[0]!.busyUntil).toBe('2026-12-01T14:00:00.000Z');
    expect(st.expeditions).toHaveLength(1);
    st = companyState([...log, ev({ k: 'retreat', node: 'x', ref: 's1', dmgBack: 0 }), ev({ k: 'return', at: '2026-12-01T15:00:00.000Z', ref: '2026-12-01T10:00:00.000Z', xp: 40, injured: ['m1'], quality: 0.5 })]);
    expect(st.engines.rammbock).toBe(1);
    expect(st.expeditions).toHaveLength(0);
    expect(st.mercs[0]!.xp).toBe(40);
    expect(st.mercs[0]!.injuredUntil).toBe('2026-12-02T14:00:00.000Z');
    expect(companyState([...log, ev({ k: 'dismiss', merc: 'm1' })]).mercs).toHaveLength(0);
  });
});
