import { describe, expect, it } from 'vitest';
import { AP_CAP, AP_START, MAP_H, MAP_W, REGIONS, START_NODE, WORLD, apBalance, blocks, capitalOf, findPath, foeAvailable, neighbors, nodeById, regionAccess, replayWorld, revealed, type WorldEvent } from '@/domain/world';
import { analyseDefeat, stagesCrossed, foeFor, heroStats, power, recommendedPower, referenceBuild, referenceHero, simulateFight, winChance, SIEGE_CAP } from '@/domain/combat';
import { CAMPAIGN } from '@/domain/rpg';
import { TALENT_CLASSES } from '@/domain/talents';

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
  it('Regionen: erst nach dem vorigen Boss und ab Mindeststufe; einmal betreten bleibt offen', () => {
    const s = replayWorld([init(capitalOf('arverner'), [{ region: 'arverner', date: '2026-11-01' }])]);
    expect(regionAccess(s, 'dunkelwald', 6)).toEqual({ ok: false, reason: 'Ab Heldenstufe 7' });
    expect(regionAccess(s, 'dunkelwald', 7).ok).toBe(true);
    expect(regionAccess(s, 'nebelinseln', 30).reason).toContain('Arminius');
    expect(findPath(s, 'dunkelwald-a', 6)).toEqual({ error: 'Ab Heldenstufe 7' });
    expect(findPath(s, 'dunkelwald-a', 7)).toEqual({ path: ['dunkelwald-a'] });
    // Übernommene Region ist aufgedeckt und frei
    expect(s.visited.has('arverner-e')).toBe(true);
    expect(blocks(s, 'arverner-e')).toBe(false);
    // Wer schon im Dunkelwald war (alte Stufen-Kurve), bleibt drin
    const been = replayWorld([init('dunkelwald-a', [{ region: 'arverner', date: '2026-11-01' }])]);
    expect(regionAccess(been, 'dunkelwald', 3).ok).toBe(true);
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
  it('Referenz-Ausbau (Talente + Fähigkeiten) schlägt Trupps sicher, Elite ist am Soll ein offener Kampf', () => {
    const avg = (ri: number, type: 'gegner' | 'elite', k = 1, at = ri) => TALENT_CLASSES.reduce((a, c) => a + winChance(referenceBuild(at, c.id, k), foeFor(REGIONS[ri]!.id, type, 'x')), 0) / TALENT_CLASSES.length;
    for (let i = 0; i < REGIONS.length; i++) {
      const r = REGIONS[i]!;
      expect(avg(i, 'gegner'), r.id).toBeGreaterThan(0.85);
      expect(avg(i, 'elite'), r.id).toBeGreaterThan(0.3);
    }
    // eine Region zu früh: Elite kaum machbar
    expect(avg(4, 'elite', 1, 3)).toBeLessThan(0.25);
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
  it('Elite fordert: am Soll etwa jeder zweite Sieg, mit Vorsprung meist, darunter selten; ohne Baum kaum', () => {
    const avg = (k: number, type: 'gegner' | 'elite', tree = true) => {
      let sum = 0;
      for (let i = 1; i < REGIONS.length; i++) {
        for (const c of TALENT_CLASSES) {
          const h = tree ? referenceBuild(i, c.id, k) : referenceHero(i);
          sum += winChance(h, foeFor(REGIONS[i]!.id, type, 'x'));
        }
      }
      return sum / ((REGIONS.length - 1) * TALENT_CLASSES.length);
    };
    const e100 = avg(1, 'elite');
    expect(avg(1.1, 'elite')).toBeGreaterThan(0.75);
    expect(e100).toBeGreaterThan(0.4);
    expect(e100).toBeLessThan(0.8);
    expect(avg(0.9, 'elite')).toBeLessThan(0.45);
    expect(avg(1, 'gegner')).toBeGreaterThan(0.95);
    expect(avg(1, 'elite', false)).toBeLessThan(0.1);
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
    expect(a.tips[1]!.text).toContain('Stufe 28');
    const b = analyseDefeat({ hero: ref, regionIdx: 4, level: 28, kampfgeist: true, form: 0.86, noWeapon: false, emptyArmorSlots: 0, canForge: true });
    expect(b.tips.map((t) => t.id)).toEqual(['forge', 'form']);
    const c = analyseDefeat({ hero: ref, regionIdx: 4, level: 28, kampfgeist: true, noWeapon: false, emptyArmorSlots: 0, canForge: false, freePoints: 5, freeSlots: 1 });
    expect(c.tips.map((t) => t.id)).toEqual(['talents', 'skills']);
    expect(c.tips[0]!.to).toBe('/held?tab=talente');
  });
});

describe('Belagerung: Checkpoints', () => {
  it('Heilung bis zum nächsten Checkpoint: 40 %, 75 %, sonst voll', async () => {
    const { healToCheckpoint } = await import('@/domain/combat');
    expect(healToCheckpoint(900, 1000)).toBe(1000);
    expect(healToCheckpoint(700, 1000)).toBe(750);
    expect(healToCheckpoint(750, 1000)).toBe(750);
    expect(healToCheckpoint(300, 1000)).toBe(400);
  });
  it('Fall des Helden und Rückzug werden im Weltlog nachgespielt', () => {
    const node = capitalOf('arverner');
    const base = [init(node, [])];
    const fell = replayWorld([...base, { k: 'siege', at: 'a', date: '2026-11-30', node, ap: 3, dmg: 300, killed: false, loot: [], denare: 0, heal: 50, hpBefore: 1000, hpMax: 1000 }]);
    expect(fell.bossDmg.get('arverner')).toBe(250);
    const back = replayWorld([
      ...base,
      { k: 'siege', at: 'a', date: '2026-11-30', node, ap: 3, dmg: 200, killed: false, loot: [], denare: 0, hpBefore: 1000, hpMax: 1000 },
      { k: 'retreat', at: 'b', date: '2026-11-30', node, ap: -3, loot: [], denare: 0, ref: 'a', dmgBack: 200 },
    ]);
    expect(back.bossDmg.get('arverner')).toBe(0);
    expect(back.lastSiege.has('arverner')).toBe(false);
    expect(back.spentByDate.get('2026-11-30')).toBe(0);
  });
});

describe('Teleport-Schreine', () => {
  it('Heimatstadt und Feldlager jeder Region; aktiv nach dem ersten Besuch; Sprung setzt die Position', async () => {
    const { WAYPOINTS, canTeleport, activeWaypoints } = await import('@/domain/world');
    expect(WAYPOINTS).toHaveLength(REGIONS.length + 1);
    const log: WorldEvent[] = [
      { k: 'init', at: 'a', date: '2026-12-01', pos: 'start', conquered: [{ region: 'arverner', date: '2026-11-01' }] },
      { k: 'move', at: 'b', date: '2026-12-01', path: ['arverner-a', 'arverner-b', 'arverner-c', 'arverner-d', 'arverner-e', 'arverner-f', 'dunkelwald-a'], ap: 7 },
    ];
    let s = replayWorld(log);
    expect(activeWaypoints(s)).toEqual(['start', 'arverner-b']);
    expect(canTeleport(s, 'arverner-b', 10).ok).toBe(true);
    expect(canTeleport(s, 'dunkelwald-b', 10).reason).toMatch(/zu Fuß/);
    expect(canTeleport(s, 'arverner-c', 10).reason).toMatch(/kein Teleport/);
    s = replayWorld([...log, { k: 'teleport', at: 'c', date: '2026-12-02', from: 'dunkelwald-a', node: 'arverner-b', ap: 2, loot: [], denare: 0 }]);
    expect(s.pos).toBe('arverner-b');
    expect(s.spentByDate.get('2026-12-02')).toBe(2);
    expect(canTeleport(s, 'arverner-b', 10).ok).toBe(false);
  });
});
