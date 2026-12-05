// Verbindet Spielstand und Ausrüstung: Kontext für Rüstungs-Freischaltungen (Bosse, Beute, Namen für Hinweise).
import { RANKS, type GameState } from './gamification';
import { CAMPAIGN, bossAt } from './rpg';
import { inventory, normalizeLoadout, type InventoryExtra, type SlotId } from './equipment';
import { heroStats, type Stats } from './combat';
import type { Hero } from './rpg';
import { dismantled, forgeLevels, upgradeCost, type ForgeEvent, type Mat } from './forge';
import { affixMods } from './affixes';
import { weaponById, weaponInterval } from './weapons';
import { kitFor, sanitizeSkills, sanitizeTalents, talentBudget, talentStatBonus, skillSlots, unlockedSkills, type SkillId } from './talents';

/** Gelernte Talente und ausgerüstete Fähigkeiten des Helden (bereinigt); ohne gespeicherte Auswahl: freigeschaltete der Reihe nach */
export function heroTalents(hero: Hero, level: number, bonus = 0): { talents: string[]; skills: SkillId[]; free: number; freeSlots: number } {
  const talents = sanitizeTalents(hero.talents, level, bonus);
  const skills = hero.skills ? sanitizeSkills(hero.skills, talents, level) : unlockedSkills(talents).slice(0, skillSlots(level));
  return { talents, skills, free: talentBudget(level, bonus) - talents.length, freeSlots: Math.max(0, Math.min(skillSlots(level), unlockedSkills(talents).length) - skills.length) };
}

export const bossNameById = (id: string) => {
  const b = id.startsWith('limes') ? bossAt(CAMPAIGN.length) : CAMPAIGN.find((x) => x.id === id);
  return b ? `${b.name} (${b.province})` : id;
};

export function gearExtra(game: GameState, loot: string[], forgeLog: ForgeEvent[] = []): InventoryExtra {
  return {
    defeatedBossIds: game.campaign.defeated.map((d) => d.boss.id),
    loot,
    cooking: game.cooking,
    dismantled: dismantled(forgeLog),
    rankName: (l) => RANKS[l - 1]?.name ?? String(l),
    bossName: bossNameById,
  };
}

/** Heldenwerte aus Spielstand und gespeicherter Ausrüstung */
export function heroStatsFor(game: GameState, hero: Hero, purchases: string[], loot: string[], forgeLog: ForgeEvent[] = []): Stats {
  const inv = inventory(game.badges, hero.classId, game.rank.rank.level, purchases, gearExtra(game, loot, forgeLog));
  const loadout = normalizeLoadout(hero.loadout, inv, hero.classId);
  const worn = new Map(inv.map((o) => [o.def.id, o.worn]));
  const levels = forgeLevels(forgeLog);
  const base = heroStats(game.level.level, loadout, (id) => worn.get(id) ?? null, (id) => levels.get(id) ?? 0);
  const t = heroTalents(hero, game.level.level, game.talentBonus.total);
  const b = talentStatBonus(t.talents);
  const aff = affixMods(Object.values(loadout), forgeLog);
  // feste Zusatzwerte der Teile (Magieresistenz, Blockchance, Art-Eigenschaft der Waffe …) + variable Eigenschaften
  const extra = { ...aff };
  for (const [k, v] of Object.entries(base.mods)) extra[k as keyof typeof extra] = (extra[k as keyof typeof extra] ?? 0) + (v ?? 0);
  return {
    atk: Math.round(base.atk * (1 + b.atk + (aff.atk ?? 0))),
    def: Math.round(base.def * (1 + b.def)),
    hp: Math.round(base.hp * (1 + b.hp + (aff.hp ?? 0))),
    kit: kitFor(t.talents, t.skills, extra, weaponInterval(weaponById(loadout.main))),
  };
}

/** Lücken in der Ausrüstung (für die Kampf-Analyse): leere Plätze, keine Waffe, Schmiede möglich */
export function gearGaps(game: GameState, hero: Hero, purchases: string[], loot: string[], forgeLog: ForgeEvent[], mats: Partial<Record<Mat, number>>): { emptyArmorSlots: number; noWeapon: boolean; canForge: boolean; freePoints: number; freeSlots: number } {
  const inv = inventory(game.badges, hero.classId, game.rank.rank.level, purchases, gearExtra(game, loot, forgeLog));
  const loadout = normalizeLoadout(hero.loadout, inv, hero.classId);
  const levels = forgeLevels(forgeLog);
  const armorSlots: SlotId[] = ['head', 'chest', 'hands', 'legs', 'feet'];
  const enough = (c: Partial<Record<Mat, number>>) => Object.entries(c).every(([k, v]) => (mats[k as Mat] ?? 0) >= (v ?? 0));
  const equipped = Object.values(loadout).filter((id): id is string => !!id);
  return {
    emptyArmorSlots: armorSlots.filter((sl) => !loadout[sl]).length,
    noWeapon: !loadout.main,
    canForge: equipped.some((id) => (levels.get(id) ?? 0) < 3 && enough(upgradeCost((levels.get(id) ?? 0) + 1, false))),
    freePoints: heroTalents(hero, game.level.level, game.talentBonus.total).free,
    freeSlots: heroTalents(hero, game.level.level, game.talentBonus.total).freeSlots,
  };
}

/** Heute trainiert → Kampfgeist */
export const trainedToday = (game: GameState, today: string) => {
  const f = game.facts.get(today);
  return !!f && f.workouts + f.cardioSessions > 0;
};
