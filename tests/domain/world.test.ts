import { describe, expect, it } from 'vitest';
import { AP_CAP, AP_START, MAP_H, MAP_W, REGIONS, START_NODE, WORLD, apBalance, blocks, capitalOf, findPath, foeAvailable, neighbors, nodeById, regionAccess, replayWorld, revealed, type WorldEvent } from '@/domain/world';
import { analyseDefeat, stagesCrossed, foeFor, heroStats, power, recommendedPower, referenceHero, simulateFight, winChance, SIEGE_CAP } from '@/domain/combat';
import { CAMPAIGN } from '@/domain/rpg';

const init = (pos = START_NODE, conquered: { region: string; date: string }[] = []): WorldEvent => ({ k: 'init', at: '2026-11-24T08:00:00Z', date: '2026-11-24', pos, conquered });
const move = (path: string[], date = '2026-11-24'): WorldEvent => ({ k: 'move', at: date + 'T09:00:00Z', date, path, ap: path.length });

describe('Welt', () => {
  it('12 Regionen mit Boss, aufsteigenden Stufen und zusammenhängendem Wegenetz', () => {
    expect(REGIONS.map((r) => r.bossId)).toEqual(CAMPAIGN.map((b) => b.id));
    expect(REGIONS.map((r) => r.minLevel)).toEqual([...REGIONS.map((r) => r.minLevel)].sort((a, b) => a - b));
    const seen = new Set([START_NODE]);
    const q = [START_NODE];
    while (q.length)
      for (const n of neighbors(q.shift()!))
        if (!seen.has(n)) {
          seen.add(n);
          q.push(n);
        }
    expect(seen.size).toBe(WORLD.nodes.length);
    expect(new Set(WORLD.nodes.map((n) => n.id)).size).toBe(WORLD.nodes.length);
    for (const r of REGIONS) expect(nodeById(capitalOf(r.id))?.type).toBe('hauptstadt');
  });
  it('Kartenbild: alle Orte auf der Karte, mit Abstand zueinander, gemalte Orte benannt', () => {
    for (const n of WORLD.nodes) {
      expect(n.x).toBeGreaterThan(40);
      expect(n.x).toBeLessThan(MAP_W - 40);
      expect(n.y).toBeGreaterThan(40);
      expect(n.y).toBeLessThan(MAP_H - 40);
    }
    for (const a of WORLD.nodes) for (const b of WORLD.nodes) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id}/${b.id}`).toBeGreaterThan(50);
    const names = WORLD.nodes.map((n) => n.name);
    for (const t of ['Hügelfurt', 'Finsterhain', 'Nebelhafen', 'Weidmark', 'Drachenpass', 'Löwenrast', 'Deltahafen', 'Felswacht', 'Dünenrast', 'Steppenlager', 'Kaiservorstadt']) expect(names).toContain(t);
    expect(neighbors('dunkelwald-h')).toContain('nebelinseln-a');
  });
  it('Nebel: nur Besuchtes und direkte Nachbarn', () => {
    const s = replayWorld([init()]);
    expect([...revealed(s)].sort()).toEqual([START_NODE, 'arverner-a'].sort());
  });
  it('Gegner blockiert, bis er besiegt ist; Rückzug erlaubt', () => {
    let s = replayWorld([init(), move(['arverner-a'])]);
    expect(blocks(s, 'arverner-a')).toBe(true);
    expect(findPath(s, 'arverner-b', 1)).toEqual({ error: expect.stringContaining('Besiege zuerst') });
    expect(findPath(s, START_NODE, 1)).toEqual({ path: [START_NODE] });
    s = replayWorld([init(), move(['arverner-a']), { k: 'fight', at: '2026-11-24T10:00:00Z', date: '2026-11-24', node: 'arverner-a', ap: 2, won: true, loot: [], denare: 5 }]);
    expect(findPath(s, 'arverner-b', 1)).toEqual({ path: ['arverner-b'] });
    expect(foeAvailable(s, 'arverner-a', '2026-11-27')).toBe(false);
    expect(foeAvailable(s, 'arverner-a', '2026-12-01')).toBe(true); // kehrt nach 7 Tagen zurück
    expect(s.denare).toBe(5);
  });
  it('Regionen: erst nach dem vorigen Boss und ab Mindeststufe', () => {
    const s = replayWorld([init(capitalOf('arverner'), [{ region: 'arverner', date: '2026-11-01' }])]);
    expect(regionAccess(s, 'dunkelwald', 2)).toEqual({ ok: false, reason: 'Ab Heldenstufe 3' });
    expect(regionAccess(s, 'dunkelwald', 3).ok).toBe(true);
    expect(regionAccess(s, 'nebelinseln', 30).reason).toContain('Arminius');
    expect(findPath(s, 'dunkelwald-a', 2)).toEqual({ error: 'Ab Heldenstufe 3' });
    expect(findPath(s, 'dunkelwald-a', 3)).toEqual({ path: ['dunkelwald-a'] });
    // Übernommene Region ist aufgedeckt und frei
    expect(s.visited.has('arverner-e')).toBe(true);
    expect(blocks(s, 'arverner-e')).toBe(false);
  });
  it('AP: Start 5, Speicher max. 15, am selben Tag Verdientes geht nicht verloren', () => {
    const earned = new Map([['2026-11-24', 4], ['2026-11-25', 20], ['2026-11-26', 3]]);
    expect(apBalance('2026-11-24', earned, new Map(), '2026-11-24').balance).toBe(AP_START + 4);
    expect(apBalance('2026-11-24', earned, new Map(), '2026-11-25').balance).toBe(AP_CAP);
    expect(apBalance('2026-11-24', earned, new Map([['2026-11-26', 5]]), '2026-11-26').balance).toBe(AP_CAP - 2);
    expect(apBalance(null, earned, new Map(), '2026-11-26').balance).toBe(0);
  });
});

describe('Kampf', () => {
  it('Referenz-Held schlägt Trupps sicher, Elite ist am Soll ein offener Kampf', () => {
    for (let i = 0; i < REGIONS.length; i++) {
      const r = REGIONS[i]!;
      expect(winChance(referenceHero(i), foeFor(r.id, 'gegner', 'x')), r.id).toBeGreaterThan(0.9);
      expect(winChance(referenceHero(i), foeFor(r.id, 'elite', 'x')), r.id).toBeGreaterThan(0.25);
    }
    // eine Region zu früh: Elite ist eine echte Herausforderung, zwei Regionen zu früh kaum machbar
    expect(winChance(referenceHero(3), foeFor('drachenberge', 'elite', 'x'))).toBeLessThan(0.2);
    expect(winChance(referenceHero(0), foeFor('nebelinseln', 'elite', 'x'))).toBeLessThan(0.1);
    expect(recommendedPower('kaiserstadt')).toBeGreaterThan(recommendedPower('arverner'));
  });
  it('Boss: höchstens ein Viertel pro Angriff → mindestens 4 Angriffe, Referenz braucht ~6', () => {
    const b = foeFor('arverner', 'hauptstadt', 'Vercingetorix');
    const strong = { atk: 500, def: 500, hp: 5000 };
    const f = simulateFight(strong, b, 's');
    expect(f.dealt).toBe(Math.ceil(b.hp * SIEGE_CAP));
    let hp = b.hp;
    let n = 0;
    while (hp > 0 && n < 20) hp = simulateFight(referenceHero(0), b, `s${n++}`, { foeHp: hp }).foeHpEnd;
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThanOrEqual(8);
  });
  it('Heldenwerte: Stufe, Waffe, Schild und Rüstung; Kampfgeist +15 % Angriff', () => {
    const naked = heroStats(1, {}, () => null);
    const geared = heroStats(1, { main: 'waffe-schwert-00', off: 'waffe-schild-00', chest: 'armor-25-chest' }, () => 'common');
    expect(geared.atk).toBeGreaterThan(naked.atk);
    expect(geared.def).toBeGreaterThan(naked.def + 10);
    expect(power(geared)).toBeGreaterThan(power(naked));
    const foe = foeFor('arverner', 'gegner', 'x');
    expect(simulateFight(geared, foe, 'k', { kampfgeist: true }).blows[0]!.dmg).toBeGreaterThanOrEqual(simulateFight(geared, foe, 'k').blows[0]!.dmg);
    expect(simulateFight(geared, foe, 'same').blows).toEqual(simulateFight(geared, foe, 'same').blows);
  });
});

describe('Kampf: Tagesform, Etappen, Analyse', () => {
  it('Elite fordert: am Soll etwa jeder zweite Sieg, darüber sicher, darunter selten; Trupps am Soll sicher', () => {
    let elite110 = 0;
    let elite100 = 0;
    let elite90 = 0;
    let gegner100 = 0;
    let gegner80 = 0;
    for (let i = 0; i < REGIONS.length; i++) {
      const ref = referenceHero(i);
      const k = (f: number) => ({ atk: ref.atk * f, def: ref.def * f, hp: ref.hp * f });
      const e = foeFor(REGIONS[i]!.id, 'elite', 'x');
      const g = foeFor(REGIONS[i]!.id, 'gegner', 'x');
      elite110 += winChance(k(1.1), e) / REGIONS.length;
      elite100 += winChance(k(1), e) / REGIONS.length;
      elite90 += winChance(k(0.9), e) / REGIONS.length;
      gegner100 += winChance(k(1), g) / REGIONS.length;
      gegner80 += winChance(k(0.8), g) / REGIONS.length;
    }
    expect(elite110).toBeGreaterThan(0.8);
    expect(elite100).toBeGreaterThan(0.3);
    expect(elite100).toBeLessThan(0.65);
    expect(elite90).toBeLessThan(0.2);
    expect(gegner100).toBeGreaterThan(0.95);
    expect(gegner80).toBeLessThan(0.6);
    const f = simulateFight(referenceHero(2), foeFor('nebelinseln', 'gegner', 'x'), 'form');
    expect(f.form).toBeGreaterThanOrEqual(0.85);
    expect(f.form).toBeLessThanOrEqual(1.15);
  });
  it('Boss-Etappen bei 75 % und 40 % Rest-LP, jede nur beim Unterschreiten', () => {
    expect(stagesCrossed(1, 0.8)).toEqual([]);
    expect(stagesCrossed(1, 0.75).map((s) => s.at)).toEqual([0.75]);
    expect(stagesCrossed(0.8, 0.3).map((s) => s.at)).toEqual([0.75, 0.4]);
    expect(stagesCrossed(0.7, 0.5)).toEqual([]);
    expect(stagesCrossed(0.45, 0).map((s) => s.at)).toEqual([0.4]);
  });
  it('Analyse nennt Kampfgeist, Stufe, leere Plätze und Schmiede mit Ziel', () => {
    const ref = referenceHero(4);
    const a = analyseDefeat({ hero: { atk: ref.atk * 0.8, def: ref.def * 0.9, hp: ref.hp }, regionIdx: 4, level: 7, kampfgeist: false, form: 0.88, noWeapon: false, emptyArmorSlots: 2, canForge: true });
    expect(a.ratio.atk).toBeCloseTo(0.8, 2);
    expect(a.tips.map((t) => t.id)).toEqual(['kampfgeist', 'level', 'weapon', 'armor']);
    expect(a.tips[0]!.to).toBe('/training');
    expect(a.tips[1]!.text).toContain('Stufe 10');
    const b = analyseDefeat({ hero: ref, regionIdx: 4, level: 10, kampfgeist: true, form: 0.86, noWeapon: false, emptyArmorSlots: 0, canForge: true });
    expect(b.tips.map((t) => t.id)).toEqual(['forge', 'form']);
  });
});
