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
  pathTo,
  rankCounts,
  skillRanks,
  sumMods,
  MASTERY_RANKS,
  SKILL_RANKS,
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
  it('Aufbau: 6 Zweige à 23 Knoten + 2 Meisterschaften + 18 Brücken, eindeutig, symmetrisch verbunden, alles vom Ursprung erreichbar', () => {
    expect(TALENT_TREE.length).toBe(1 + 6 * 25 + 18);
    expect(new Set(TALENT_TREE.map((n) => n.id)).size).toBe(TALENT_TREE.length);
    for (const n of TALENT_TREE) for (const l of n.links) expect(talentById(l)!.links, `${n.id}→${l}`).toContain(n.id);
    expect(depths().size).toBe(TALENT_TREE.length);
  });
  it('je Klasse 4 Fähigkeiten (Tiefe 3/6/8/12, Stufe 1/10/15/35, eine davon Reaktion) und ein Schlussstein (Tiefe 16, Stufe 55)', () => {
    const d = depths();
    for (const c of TALENT_CLASSES) {
      const nodes = TALENT_TREE.filter((n) => n.cls.length === 1 && n.cls[0] === c.id);
      const sk = nodes.filter((n) => n.skill).sort((a, b) => d.get(a.id)! - d.get(b.id)!);
      expect(sk.map((n) => d.get(n.id))).toEqual([3, 6, 8, 12]);
      expect(sk.map((n) => n.minLevel)).toEqual([1, 10, 15, 35]);
      const k = nodes.find((n) => n.keystone)!;
      expect(d.get(k.id)).toBe(16);
      expect(k.minLevel).toBe(55);
    }
    expect(SKILLS.length).toBe(24);
    expect(SKILLS.filter((x) => x.tier === 'r')).toHaveLength(6);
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
  it('Zeitachse: Meteor als Eröffnung, Feuerball alle 3,5 s, Waffentempo bestimmt die Angriffe', () => {
    const f = simulateFight({ ...withSkills(['meteor', 'feuerball']), hp: 5000 }, { ...foe, hp: 50000 }, 's1');
    const hero = f.blows.filter((b) => b.by === 'hero' && b.skill);
    expect(hero[0]!.skill).toBe('Meteor');
    expect(hero[0]!.t).toBeCloseTo(0.5, 2);
    const fb = f.skills!.find((x) => x.id === 'feuerball')!;
    expect(fb.cd).toBe(3.5);
    for (let i = 1; i < fb.casts.length; i++) expect(fb.casts[i]! - fb.casts[i - 1]!).toBeGreaterThanOrEqual(3.5 - 0.01);
    expect(f.duration).toBeLessThanOrEqual(60);
    // schnelle Waffe: mehr, aber kleinere Treffer
    const fast = simulateFight({ ...strong, hp: 5000, kit: { ...kitFor([], []), interval: 1 } }, { ...foe, hp: 50000 }, 'w');
    const slow = simulateFight({ ...strong, hp: 5000, kit: { ...kitFor([], []), interval: 2.2 } }, { ...foe, hp: 50000 }, 'w');
    const n = (r: typeof fast) => r.blows.filter((b) => b.by === 'hero').length;
    expect(n(fast)).toBeGreaterThan(n(slow) * 1.8);
    expect(Math.abs(fast.dealt - slow.dealt) / slow.dealt).toBeLessThan(0.25);
  });
  it('Schadensarten: Magie geht durch Magieresistenz, nicht durch Verteidigung', () => {
    const armored = { ...foe, def: 400, res: 0, hp: 50000 };
    const warded = { ...foe, def: 0, res: 0.6, hp: 50000 };
    const mage = { ...strong, hp: 9000, kit: kitFor([], ['feuerball']) };
    const fbDmg = (f: typeof foe) => simulateFight(mage, f, 'm').blows.filter((b) => b.skill === 'Feuerball').reduce((a, b) => a + b.dmg, 0);
    expect(fbDmg(armored)).toBeGreaterThan(fbDmg(warded));
  });
  it('Reaktionen: Toxische Explosion verbraucht das Gift, Nachsetzen folgt auf Wuchtschlag – höchstens einmal pro Sekunde', () => {
    const big = { ...foe, hp: 90000 };
    const tox = simulateFight({ ...strong, hp: 9000, kit: kitFor([], ['giftklinge', 'toxische-explosion']) }, big, 't');
    const boom = tox.blows.filter((b) => b.skill === 'Toxische Explosion');
    expect(boom.length).toBeGreaterThan(0);
    for (let i = 1; i < boom.length; i++) expect(boom[i]!.t - boom[i - 1]!.t).toBeGreaterThanOrEqual(1);
    const war = simulateFight({ ...strong, hp: 9000, kit: kitFor([], ['wuchtschlag', 'nachsetzen']) }, big, 'n');
    const wucht = war.blows.filter((b) => b.skill === 'Wuchtschlag').map((b) => b.t);
    const nach = war.blows.filter((b) => b.skill === 'Nachsetzen').map((b) => b.t);
    expect(nach.length).toBe(wucht.length);
    expect(nach).toEqual(wucht);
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
    // ab Stufe 50 vier Plätze: eigene Reaktion vor den Fähigkeiten des Nachbarn
    expect(typicalBuild('magier', 60).skills).toEqual(['feuerball', 'frostnova', 'meteor', 'kettenblitz']);
    expect(referenceBuild(11, 'assassine').kit!.keystones).toContain('todesmal');
  });
});

describe('Talentbaum 1.42: mehrstufige Knoten, Bonuspunkte, Weg planen', () => {
  const toMastery = ['krieger-a1', 'krieger-a2', 'krieger-M1'];
  // M1 hängt an a1 – der Weg dorthin kostet nur 2 Punkte
  it('Meisterschaft nimmt bis 5 Punkte, Werte addieren sich; ein sechster geht nicht', () => {
    const m = talentById('krieger-M1')!;
    expect(m.kind).toBe('meister');
    expect(m.maxRank).toBe(MASTERY_RANKS);
    let got = [...toMastery];
    for (let i = 1; i < MASTERY_RANKS; i++) {
      expect(canAllocate('krieger-M1', got, 20).ok).toBe(true);
      got = [...got, 'krieger-M1'];
    }
    expect(canAllocate('krieger-M1', got, 20).ok).toBe(false);
    expect(rankCounts(got).get('krieger-M1')).toBe(5);
    expect(sumMods(got).atk).toBeCloseTo(0.02 * 2 + 0.02 * 5, 5);
    // Aufräumen behält alle Ränge, schneidet aber über 5 ab
    expect(sanitizeTalents([...got, 'krieger-M1'], 20).filter((x) => x === 'krieger-M1')).toHaveLength(5);
    // zweiter Rang darf vor dem ersten stehen? nein – erst der Knoten, dann die Ränge
    expect(sanitizeTalents(['krieger-M1', 'krieger-a2', 'krieger-a1', 'krieger-M1'], 20)).toEqual(['krieger-a1', 'krieger-M1', 'krieger-M1', 'krieger-a2']);
    // Ränge kann man zurücknehmen, den letzten nur, wenn nichts dranhängt
    expect(canRemove('krieger-M1', got)).toBe(true);
  });
  it('Fähigkeiten mit Schaden bis Rang 3 (+20 % je Rang), reine Wirkungen nur einmal', () => {
    expect(talentById('magier-A')!.maxRank).toBe(SKILL_RANKS);
    expect(TALENT_TREE.find((n) => n.skill === 'kriegsschrei')!.maxRank).toBe(1);
    const t = ['magier-a1', 'magier-a2', 'magier-A', 'magier-A', 'magier-A'];
    expect(skillRanks(t)).toEqual({ feuerball: 3 });
    const kit1 = kitFor(['magier-a1', 'magier-a2', 'magier-A'], ['feuerball']);
    const kit3 = kitFor(t, ['feuerball']);
    const hero = (kit: typeof kit1): Stats => ({ atk: 60, def: 20, hp: 400, kit });
    const foe = { ...foeFor('arverner', 'gegner', 'Wegelagerer'), hp: 99999 };
    const fire = (k: typeof kit1) => simulateFight(hero(k), foe, 'rang').blows.filter((b) => b.skill === 'Feuerball').reduce((a, b) => a + b.dmg, 0);
    expect(fire(kit3) / fire(kit1)).toBeGreaterThan(1.25);
  });
  it('Bonuspunkte erweitern das Budget; Weg planen findet den kürzesten Weg über freie Knoten', () => {
    expect(sanitizeTalents(classPath('krieger'), 1, 0)).toHaveLength(2);
    expect(sanitizeTalents(classPath('krieger'), 1, 4)).toHaveLength(6); // Stufe 1: 2 + 4 Bonuspunkte
    expect(canAllocate('krieger-a1', ['magier-a1', 'magier-a2'], 1).ok).toBe(false);
    expect(canAllocate('krieger-a1', ['magier-a1', 'magier-a2'], 1, 1).ok).toBe(true);
    expect(pathTo('krieger-A', [], 1)).toEqual(['krieger-a1', 'krieger-a2', 'krieger-A']);
    expect(pathTo('krieger-A', ['krieger-a1'], 1)).toEqual(['krieger-a2', 'krieger-A']);
    expect(pathTo('krieger-B', [], 1)).toBeNull(); // Stufe zu niedrig
  });
});
