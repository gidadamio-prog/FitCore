import { describe, expect, it } from 'vitest';
import { AFFIXES, affixMods, affixOf, affixText, affixValue, defaultAffix, itemTier, knownRecipes, recipeId, reforgeCost, rollRecipe, typicalAffixes } from '@/domain/affixes';
import { forgeLevels, matBalance, type ForgeEvent } from '@/domain/forge';
import { armorItemId } from '@/domain/armor';
import { itemStats } from '@/domain/combat';
import { weaponById, weaponInterval } from '@/domain/weapons';
import type { WorldEvent } from '@/domain/world';

const sword = 'waffe-schwert-00';
const chest = armorItemId(0, 'chest');

describe('Ausrüstung: 2 feste + 1 variable Eigenschaft', () => {
  it('feste Werte: Rüstung Verteidigung + Leben, Waffe Schaden + Tempo, Schild Verteidigung + Leben', () => {
    const a = itemStats(chest, 'common');
    expect(a.def).toBeGreaterThan(0);
    expect(a.hp).toBe(Math.round(2 * a.def!));
    expect(itemStats(sword, 'common').atk).toBeGreaterThan(0);
    expect(weaponInterval(weaponById(sword))).toBe(1.4);
    expect(weaponInterval(weaponById('waffe-dolch-00'))).toBeLessThan(weaponInterval(weaponById('waffe-kriegshammer-00')));
    const sh = itemStats('waffe-schild-00', 'common');
    expect(sh.hp).toBe(sh.def);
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
