import { describe, expect, it } from 'vitest';
import { AFFIXES, affixMods, affixOf, affixSlots, affixesOf, affixText, affixValue, defaultAffix, itemTier, knownRecipes, recipeId, reforgeCost, rollRecipe, typicalAffixes } from '@/domain/affixes';
import { forgeLevels, matBalance, type ForgeEvent } from '@/domain/forge';
import { armorItemId } from '@/domain/armor';
import { itemFixedText, itemStats } from '@/domain/combat';
import { weaponById, weaponInterval } from '@/domain/weapons';
import type { WorldEvent } from '@/domain/world';

const sword = 'waffe-schwert-00';
const chest = armorItemId(0, 'chest');

describe('Ausrüstung: 2 feste + 1 variable Eigenschaft', () => {
  it('feste Werte: Rüstung Verteidigung + Klassenwert, Waffe Schaden + Art-Eigenschaft + Tempo, Schild Verteidigung + Block', () => {
    const cloth = itemStats(chest, 'common');
    expect(cloth.def).toBeGreaterThan(0);
    expect(cloth.mods!.res).toBeGreaterThan(0);
    expect(cloth.hp).toBeUndefined();
    const leather = itemStats(armorItemId(10, 'chest'), 'common');
    expect(leather.mods!.dodge).toBeGreaterThan(0);
    const heavy = itemStats(armorItemId(20, 'chest'), 'common');
    expect(heavy.hp).toBe(Math.round(2 * heavy.def!));
    expect(itemStats(sword, 'common').atk).toBeGreaterThan(0);
    expect(itemStats(sword, 'common').mods!.critDmg).toBeGreaterThan(0);
    expect(itemStats('waffe-dolch-00', 'common').mods!.crit).toBeGreaterThan(0);
    expect(itemStats('waffe-kolben-00', 'common').mods!.stun).toBeGreaterThan(0);
    expect(weaponInterval(weaponById(sword))).toBe(1.4);
    expect(weaponInterval(weaponById('waffe-dolch-00'))).toBeLessThan(weaponInterval(weaponById('waffe-kriegshammer-00')));
    const sh = itemStats('waffe-schild-00', 'common');
    expect(sh.def).toBeGreaterThan(0);
    expect(sh.mods!.block).toBeGreaterThan(0);
    expect(itemFixedText(sword)).toEqual(['Angriff +8', 'Krit-Schaden +8 %', 'Tempo 1,4 s']);
  });
  it('Boss-Rüstung ist gemischt: 50 % Leben + 50 % eines eigenen Werts je Set', () => {
    const heavy = itemStats(armorItemId(20, 'chest'), 'common');
    const king = itemStats(armorItemId(30, 'chest'), 'common');
    expect(king.hp).toBe(Math.round(king.def!));
    expect(Object.keys(king.mods!)).toEqual(['res']);
    // halber Stoff-Wert bei gleicher Güte (Großkönig: Güte 25)
    expect(king.mods!.res).toBeCloseTo((0.006 + 0.0008 * 25) * 1.6 * 0.5, 4);
    expect(heavy.mods).toBeUndefined();
    const mixes = [30, 31, 32, 33, 34, 35].map((i) => Object.keys(itemStats(armorItemId(i, 'head'), 'common').mods!)[0]);
    expect(new Set(mixes).size).toBe(6);
  });
  it('Rüstungs-Güte steigt gleichmäßig über alle Klassen (keine Klassensprünge)', () => {
    const defs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => itemStats(armorItemId(t, 'chest'), 'common').def!);
    for (let i = 1; i < defs.length; i++) expect(defs[i]! / defs[i - 1]!).toBeLessThanOrEqual(1.2);
    // Leder I liegt bei Stoff VIII, nicht doppelt so hoch
    expect(itemStats(armorItemId(10, 'chest'), 'common').def! / itemStats(armorItemId(7, 'chest'), 'common').def!).toBeCloseTo(1, 1);
  });
  it('Zweihänder: zwei variable Eigenschaften, nie doppelt; Umschmieden je Platz', () => {
    const axe = 'waffe-streitaxt-00';
    expect(affixSlots(axe)).toBe(2);
    expect(affixSlots(sword)).toBe(1);
    const [a, b] = affixesOf(axe);
    expect(a!.stat).not.toBe(b!.stat);
    const log: ForgeEvent[] = [{ k: 'reforge', at: '1', id: axe, stat: 'crit', roll: 0.5, cost: {}, slot: 1 }];
    expect(affixOf(axe, log, 1).stat).toBe('crit');
    expect(affixOf(axe, log, 0)).toEqual(defaultAffix(axe, 0));
    expect(Object.keys(affixMods([axe], log)).length).toBe(a!.stat === 'crit' ? 1 : 2);
  });
  it('variable Eigenschaft: fest ab Werk, Höhe nach Güte und Wurf (±20 %)', () => {
    expect(defaultAffix(sword)).toEqual(defaultAffix(sword));
    expect(AFFIXES.map((a) => a.id)).toContain(defaultAffix(sword).stat);
    expect(itemTier(chest)).toBe(0);
    expect(itemTier(armorItemId(31, 'head'))).toBeGreaterThan(0);
    expect(affixValue('crit', 0, 0)).toBeCloseTo(1.2, 5);
    expect(affixValue('crit', 0, 1)).toBeCloseTo(1.8, 5);
    expect(affixValue('crit', 3, 0.5)).toBeCloseTo(4.5, 5);
    expect(affixText({ stat: 'cdr', roll: 0.5 }, 0)).toBe('−3 % Abklingzeit');
  });
  it('Umschmieden: letzte Schmiedung zählt, Zerlegen setzt zurück; Kosten im Materialbestand, Stufe bleibt', () => {
    const log: ForgeEvent[] = [
      { k: 'upgrade', at: '1', id: sword, to: 1, cost: { eisen: 2 } },
      { k: 'reforge', at: '2', id: sword, stat: 'haste', roll: 0.9, cost: reforgeCost(0) },
    ];
    expect(affixOf(sword, log)).toEqual({ stat: 'haste', roll: 0.9 });
    expect(forgeLevels(log).get(sword)).toBe(1);
    const world: WorldEvent[] = [{ k: 'chest', at: 'x', date: '2026-11-30', node: 'n', ap: 1, loot: [], denare: 0, mats: { eisen: 10 } }];
    expect(matBalance(world, log).eisen).toBe(10 - 2 - 3);
    expect(affixOf(sword, [...log, { k: 'dismantle', at: '3', id: sword, gain: {} }])).toEqual(defaultAffix(sword));
    expect(affixMods([sword], log).haste).toBeCloseTo(affixValue('haste', 0, 0.9) / 100, 5);
  });
  it('Rezepte: aus dem Weltlog, nichts doppelt; ohne Rezept höhere Chance', () => {
    const world: WorldEvent[] = [
      { k: 'fight', at: 'a', date: 'd', node: 'n', ap: 1, won: true, loot: [], denare: 0, recipe: recipeId('crit') },
      { k: 'chest', at: 'b', date: 'd', node: 'n', ap: 1, loot: [], denare: 0, recipe: recipeId('crit') },
      { k: 'siege', at: 'c', date: 'd', node: 'n', ap: 1, dmg: 1, killed: true, loot: [], denare: 0, recipe: recipeId('res') },
    ];
    expect(knownRecipes(world)).toEqual([recipeId('crit'), recipeId('res')]);
    let first = 0;
    let later = 0;
    for (let i = 0; i < 400; i++) {
      if (rollRecipe(`k${i}`, 'elite', [])) first++;
      const r = rollRecipe(`k${i}`, 'elite', [recipeId('crit')]);
      if (r) {
        later++;
        expect(r).not.toBe(recipeId('crit'));
      }
    }
    expect(first).toBeGreaterThan(later);
    expect(rollRecipe('x', 'boss', AFFIXES.map((a) => recipeId(a.id)))).toBeUndefined();
  });
  it('Gegner-Soll rechnet typische Eigenschaften mit (7 Teile)', () => {
    const t = typicalAffixes(2);
    expect(Object.keys(t)).toHaveLength(AFFIXES.length);
    expect(t.atk).toBeGreaterThan(0);
  });
});
