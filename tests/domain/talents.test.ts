import { describe, expect, it } from 'vitest';
import {
  KEYSTONES,
  SKILLS,
  START_TALENT,
  TALENT_CLASSES,
  TALENT_TREE,
  canAllocate,
  canRemove,
  classPath,
  combatClass,
  kitFor,
  sanitizeSkills,
  sanitizeTalents,
  skillSlots,
  talentById,
  talentPoints,
  typicalBuild,
  type SkillId,
} from '@/domain/talents';
import { foeFor, referenceBuild, simulateFight, statLevel, type Stats } from '@/domain/combat';

function depths() {
  const d = new Map([[START_TALENT, 0]]);
  const q = [START_TALENT];
  while (q.length) {
    const cur = q.shift()!;
    for (const l of talentById(cur)!.links) {
      if (d.has(l)) continue;
      d.set(l, d.get(cur)! + 1);
      q.push(l);
    }
  }
  return d;
}

describe('Talentbaum', () => {
  it('Aufbau: 6 Zweige à 23 Knoten + 18 Brücken, eindeutig, symmetrisch verbunden, alles vom Ursprung erreichbar', () => {
    expect(TALENT_TREE.length).toBe(1 + 6 * 23 + 18);
    expect(new Set(TALENT_TREE.map((n) => n.id)).size).toBe(TALENT_TREE.length);
    for (const n of TALENT_TREE) for (const l of n.links) expect(talentById(l)!.links, `${n.id}→${l}`).toContain(n.id);
    expect(depths().size).toBe(TALENT_TREE.length);
  });
  it('je Klasse 3 Fähigkeiten (Tiefe 3/8/12, Stufe 1/15/35) und ein Schlussstein (Tiefe 16, Stufe 55)', () => {
    const d = depths();
    for (const c of TALENT_CLASSES) {
      const nodes = TALENT_TREE.filter((n) => n.cls.length === 1 && n.cls[0] === c.id);
      const sk = nodes.filter((n) => n.skill).sort((a, b) => d.get(a.id)! - d.get(b.id)!);
      expect(sk.map((n) => d.get(n.id))).toEqual([3, 8, 12]);
      expect(sk.map((n) => n.minLevel)).toEqual([1, 15, 35]);
      const k = nodes.find((n) => n.keystone)!;
      expect(d.get(k.id)).toBe(16);
      expect(k.minLevel).toBe(55);
    }
    expect(SKILLS.length).toBe(18);
    expect(KEYSTONES.length).toBe(6);
  });
  it('Punkte und Plätze: Stufe + 1 Punkte, 3 Plätze, ab Stufe 50 vier; bis Stufe 75 reicht es für rund die Hälfte', () => {
    expect(talentPoints(1)).toBe(2);
    expect(talentPoints(75)).toBe(76);
    expect(talentPoints(75) / TALENT_TREE.length).toBeGreaterThan(0.4);
    expect(talentPoints(75) / TALENT_TREE.length).toBeLessThan(0.6);
    expect(skillSlots(49)).toBe(3);
    expect(skillSlots(50)).toBe(4);
  });
  it('Lernen nur angrenzend, mit passender Stufe und freien Punkten', () => {
    expect(canAllocate('krieger-a1', [], 1).ok).toBe(true);
    expect(canAllocate('krieger-a2', [], 1)).toEqual({ ok: false, reason: 'Nur angrenzend an gelernte Knoten.' });
    expect(canAllocate('krieger-A', ['krieger-a1', 'krieger-a2'], 2).ok).toBe(true);
    expect(canAllocate('krieger-a2', ['krieger-a1', 'magier-a1'], 1).reason).toContain('Keine Talentpunkte');
    const toB = classPath('krieger').slice(0, classPath('krieger').indexOf('krieger-B'));
    expect(canAllocate('krieger-B', toB.filter((id) => !id.startsWith('krieger-l')), 14).reason).toBe('Ab Heldenstufe 15');
  });
  it('Bereinigen: getrennte, gesperrte und überzählige Knoten fallen weg; Entfernen nur ohne Abriss', () => {
    expect(sanitizeTalents(['krieger-a2', 'krieger-a1', 'unbekannt', START_TALENT], 5)).toEqual(['krieger-a1', 'krieger-a2']);
    expect(sanitizeTalents(['magier-a2'], 5)).toEqual([]);
    expect(sanitizeTalents(classPath('magier'), 3)).toHaveLength(4);
    expect(canRemove('krieger-a2', ['krieger-a1', 'krieger-a2'])).toBe(true);
    expect(canRemove('krieger-a1', ['krieger-a1', 'krieger-a2'])).toBe(false);
    expect(sanitizeSkills(['meteor', 'wuchtschlag', 'wuchtschlag'], ['krieger-a1', 'krieger-a2', 'krieger-A'], 10)).toEqual(['wuchtschlag']);
  });
  it('Kampfklasse aus der Richtung, Mischklasse bei zwei starken Nachbarn', () => {
    expect(combatClass([]).name).toBe('Abenteurer');
    expect(combatClass(classPath('magier').slice(0, 8)).name).toBe('Magier');
    const kreuz = [...classPath('krieger').slice(0, 10), ...classPath('paladin').slice(0, 8)];
    expect(combatClass(kreuz).name).toBe('Kreuzritter');
    const mixed = [...classPath('krieger').slice(0, 10), ...classPath('magier').slice(0, 8)];
    expect(combatClass(mixed).name).toBe('Krieger / Magier');
  });
});

describe('Fähigkeiten im Kampf', () => {
  const strong: Stats = { atk: 60, def: 20, hp: 800 };
  const foe = foeFor('sobekdelta', 'elite', 'Priester');
  const withSkills = (skills: SkillId[], keystones: string[] = []) => ({ ...strong, kit: { ...kitFor([], skills), keystones: keystones as never } });
  it('Eröffnungen und Abklingzeiten: Meteor in Runde 1, Feuerball jede 3. Runde', () => {
    const f = simulateFight({ ...withSkills(['meteor', 'feuerball']), hp: 5000 }, { ...foe, hp: 5000 }, 's1');
    const hero = f.blows.filter((b) => b.by === 'hero');
    expect(hero[0]!.skill).toBe('Meteor');
    expect(hero.filter((b) => b.skill === 'Feuerball').length).toBeGreaterThanOrEqual(2);
  });
  it('Gift tickt, Heiliges Licht heilt einmal, Schattenschritt weicht aus, Unbeugsam rettet einmal', () => {
    const poison = simulateFight(withSkills(['giftklinge']), { ...foe, hp: 5000 }, 's2');
    expect(poison.blows.some((b) => b.kind === 'dot' && b.skill === 'Gift' && b.dmg > 0)).toBe(true);
    const brute = { ...foe, atk: 250, hp: 50000 };
    const light = simulateFight(withSkills(['heiliges-licht']), brute, 's3');
    expect(light.blows.filter((b) => b.skill === 'Heiliges Licht').length).toBe(1);
    const dodge = simulateFight({ ...withSkills(['schattenschritt']), hp: 8000 }, { ...foe, hp: 50000 }, 's4');
    expect(dodge.blows.filter((b) => b.by === 'foe' && b.dodged).length).toBeGreaterThanOrEqual(3);
    const stand = simulateFight(withSkills([], ['unbeugsam']), { ...foe, atk: 2000, hp: 50000 }, 's5');
    expect(stand.blows.some((b) => b.skill === 'Unbeugsam' && b.heroHp === 1)).toBe(true);
    const none = simulateFight(strong, { ...foe, atk: 2000, hp: 50000 }, 's5');
    expect(none.blows.filter((b) => b.by === 'foe').length).toBe(1);
  });
  it('Belagerung: Fähigkeiten überschreiten die Tagesgrenze nicht', () => {
    const boss = foeFor('arverner', 'hauptstadt', 'Vercingetorix');
    const f = simulateFight({ atk: 900, def: 500, hp: 9000, kit: kitFor([], ['meteor', 'giftklinge', 'wuchtschlag']) }, boss, 'cap');
    expect(f.dealt).toBe(Math.ceil(boss.hp * 0.25));
  });
  it('Grundwerte wachsen langsam: Stufe 72 entspricht etwa der früheren Stufe 24', () => {
    expect(statLevel(1)).toBe(1);
    expect(statLevel(73)).toBeCloseTo(24, 0);
  });
  it('Referenz-Ausbau rüstet die freigeschalteten Fähigkeiten aus', () => {
    expect(typicalBuild('magier', 2).skills).toEqual(['feuerball']);
    expect(typicalBuild('magier', 40).skills).toEqual(['feuerball', 'frostnova', 'meteor']);
    // ab Stufe 50 vier Plätze: der Weg führt über die Brücke zum Nachbarn (Hexenmeister)
    expect(typicalBuild('magier', 60).skills).toEqual(['feuerball', 'frostnova', 'meteor', 'fluch']);
    expect(referenceBuild(11, 'assassine').kit!.keystones).toContain('todesmal');
  });
});
