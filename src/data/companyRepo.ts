// Kompanie: Werkstatt, Söldner, Ausleihe, Expeditionen (Aktionen; Regeln in domain/company)
import { getSettings, setSetting } from './profileRepo';
import { append, load, lootCtx, needAp, weaponDrop } from './worldRepo';
import { extraPrices } from './arena';
import { today, uid } from '@/domain/dates';
import { denare } from '@/domain/rpg';
import { addMats, canAfford, matBalance, type Mats } from '@/domain/forge';
import { lootSets, rollLoot, parseArmorId, hash } from '@/domain/armor';
import { knownRecipes, rollRecipe } from '@/domain/affixes';
import { gearExtra } from '@/domain/gear';
import { inventory, normalizeLoadout, itemById } from '@/domain/equipment';
import { REGIONS, nodeById, regionIndex, type WorldState } from '@/domain/world';
import {
  COMPANY_MAX,
  ENGINE_STOCK_MAX,
  companyState,
  engineById,
  expeditionAp,
  expeditionLoot,
  expeditionSlots,
  hireCost,
  mercName,
  mercPower,
  mercReady,
  mercSlots,
  mercStats,
  regionReq,
  upgradeCost,
  type EngineId,
  type MercRole,
  type MercSlot,
} from '@/domain/company';
import type { GameState } from '@/domain/gamification';

const neg = (m: Mats): Mats => addMats({}, m, -1);

async function balance(game: GameState) {
  const s = await getSettings();
  return denare(game.xp, s.purchases, game.bonusDenare, extraPrices(s.purchases)).balance;
}

/** Regionen, in denen der Held schon war (dort kennt die Kompanie die Wege) */
export function expeditionRegions(state: WorldState): string[] {
  const known = REGIONS.filter((r) => state.conquered.has(r.id) || [...state.visited].some((id) => nodeById(id)?.region === r.id)).map((r) => r.id);
  // Die erste Region kennt jeder – das Lager liegt an ihrem Rand
  return known.length ? known : [REGIONS[0]!.id];
}

// ---------------------------------------------------------------------------
// Werkstatt
// ---------------------------------------------------------------------------

export async function buildEngine(id: EngineId, game: GameState) {
  const { s, log, ap } = await load(game);
  const def = engineById(id);
  const c = companyState(log);
  if (c.level < def.level) throw new Error(`${def.name} gibt es ab Kompanie-Stufe ${def.level}.`);
  if (c.engines[id] >= ENGINE_STOCK_MAX) throw new Error(`Höchstens ${ENGINE_STOCK_MAX} ${def.name} auf Vorrat.`);
  needAp(ap, def.ap);
  if (!canAfford(matBalance(log, s.forgeLog), def.mats)) throw new Error('Dafür fehlt dir noch Material.');
  await append(log, { k: 'build', at: new Date().toISOString(), date: today(), ap: def.ap, loot: [], denare: 0, mats: neg(def.mats), engine: id });
}

// ---------------------------------------------------------------------------
// Kompanie & Söldner
// ---------------------------------------------------------------------------

export async function upgradeCompany(game: GameState) {
  const { s, log } = await load(game);
  const c = companyState(log);
  if (c.level >= COMPANY_MAX) throw new Error('Deine Kompanie ist voll ausgebaut.');
  const cost = upgradeCost(c.level);
  if ((await balance(game)) < cost.denare) throw new Error(`Der Ausbau kostet ${cost.denare} Denare.`);
  if (!canAfford(matBalance(log, s.forgeLog), cost.mats)) throw new Error('Für den Ausbau fehlt dir noch Material.');
  await append(log, { k: 'company', at: new Date().toISOString(), date: today(), ap: 0, loot: [], denare: -cost.denare, mats: neg(cost.mats), level: c.level + 1 });
  return c.level + 1;
}

export async function hireMerc(role: MercRole, game: GameState) {
  const { log } = await load(game);
  const c = companyState(log);
  if (c.mercs.length >= mercSlots(c.level)) throw new Error(`Alle ${mercSlots(c.level)} Plätze belegt – baue die Kompanie aus.`);
  const price = hireCost(c.mercs.length);
  if ((await balance(game)) < price) throw new Error(`Anwerben kostet ${price} Denare.`);
  const id = uid();
  const merc = { id, name: mercName(id), role };
  await append(log, { k: 'hire', at: new Date().toISOString(), date: today(), ap: 0, loot: [], denare: -price, merc });
  return merc;
}

export async function dismissMerc(id: string, game: GameState) {
  const { s, log } = await load(game);
  const m = companyState(log).mercs.find((x) => x.id === id);
  if (!m) throw new Error('Diesen Söldner gibt es nicht.');
  if (m.busyUntil) throw new Error('Er ist noch auf Expedition.');
  await append(log, { k: 'dismiss', at: new Date().toISOString(), date: today(), ap: 0, loot: [], denare: 0, merc: id });
  // geliehene Ausrüstung kommt zurück
  const rest = { ...(s.mercGear ?? {}) };
  delete rest[id];
  await setSetting('mercGear', rest);
}

/** Alle verliehenen Teile (Item-ID → Söldner-ID) */
export function lentItems(mercGear: Record<string, Partial<Record<MercSlot, string>>> = {}): Map<string, string> {
  const out = new Map<string, string>();
  for (const [merc, slots] of Object.entries(mercGear)) for (const id of Object.values(slots)) if (id) out.set(id, merc);
  return out;
}

/** Passt das Teil in den Platz? Waffe = Haupthand, Kopf/Brust = Rüstungsteil */
export function fitsMercSlot(itemId: string, slot: MercSlot): boolean {
  if (slot === 'main') return itemById(itemId)?.slot === 'main';
  return parseArmorId(itemId)?.slot === slot;
}

/** Teil an einen Söldner verleihen (oder mit null zurückholen). Angelegte Teile des Helden bleiben beim Helden. */
export async function lendToMerc(mercId: string, slot: MercSlot, itemId: string | null, game: GameState) {
  const s = await getSettings();
  const c = companyState(s.worldLog);
  const m = c.mercs.find((x) => x.id === mercId);
  if (!m) throw new Error('Diesen Söldner gibt es nicht.');
  if (m.busyUntil) throw new Error('Unterwegs kann er nichts tauschen.');
  const gear = { ...(s.mercGear ?? {}) };
  const mine = { ...(gear[mercId] ?? {}) };
  if (itemId) {
    if (!s.hero) throw new Error('Erschaffe zuerst deinen Helden.');
    if (!fitsMercSlot(itemId, slot)) throw new Error('Das passt nicht in diesen Platz.');
    const inv = inventory(game.badges, s.hero.classId, game.rank.rank.level, s.purchases, gearExtra(game, s.armorLoot, s.forgeLog));
    if (!inv.find((o) => o.def.id === itemId)?.worn) throw new Error('Das Teil gehört dir noch nicht.');
    const heroGear = new Set(Object.values(normalizeLoadout(s.hero.loadout, inv, s.hero.classId)).filter(Boolean));
    if (heroGear.has(itemId)) throw new Error('Dein Held trägt das Teil gerade – lege es zuerst ab.');
    const lent = lentItems(s.mercGear);
    if (lent.has(itemId) && lent.get(itemId) !== mercId) throw new Error('Das Teil ist schon verliehen.');
    mine[slot] = itemId;
  } else delete mine[slot];
  gear[mercId] = mine;
  await setSetting('mercGear', gear);
}

// ---------------------------------------------------------------------------
// Expeditionen
// ---------------------------------------------------------------------------

export async function sendExpedition(regionId: string, mercIds: string[], hours: number, game: GameState) {
  const { s, log, state, ap } = await load(game);
  const c = companyState(log);
  if (!expeditionRegions(state).includes(regionId)) throw new Error('Diese Region kennt deine Kompanie noch nicht.');
  if (!mercIds.length) throw new Error('Wähle mindestens einen Söldner.');
  if (mercIds.length > 5) throw new Error('Höchstens 5 Söldner je Expedition.');
  if (c.expeditions.length >= expeditionSlots(c.level)) throw new Error(`Höchstens ${expeditionSlots(c.level)} Expedition(en) gleichzeitig – baue die Kompanie aus.`);
  if (![4, 8, 12].includes(hours)) throw new Error('Ungültige Dauer.');
  const now = new Date().toISOString();
  const party = mercIds.map((id) => c.mercs.find((m) => m.id === id));
  if (party.some((m) => !m || !mercReady(m, now))) throw new Error('Nicht alle gewählten Söldner sind bereit.');
  const cost = expeditionAp(hours);
  needAp(ap, cost);
  if (!s.hero) throw new Error('Erschaffe zuerst deinen Helden.');
  const inv = inventory(game.badges, s.hero.classId, game.rank.rank.level, s.purchases, gearExtra(game, s.armorLoot, s.forgeLog));
  const worn = new Map(inv.map((o) => [o.def.id, o.worn]));
  const power = party.reduce((a, m) => a + mercPower(m!.role, mercStats(m!.level, Object.values(s.mercGear?.[m!.id] ?? {}), (id) => worn.get(id) ?? null)), 0);
  const req = regionReq(regionIndex(regionId));
  await append(log, { k: 'expedition', at: now, date: today(), ap: cost, loot: [], denare: 0, region: regionId, mercs: mercIds, hours, power, req });
  return { power, req };
}

/** Zurückgekehrte Expeditionen abholen (alle fälligen); liefert die Beute je Expedition */
export async function claimExpeditions(game: GameState) {
  const { s, log, state } = await load(game);
  const c = companyState(log);
  const now = new Date().toISOString();
  const due = c.expeditions.filter((x) => x.returnAt <= now);
  if (!due.length) throw new Error('Noch ist kein Trupp zurück.');
  const out: { region: string; loot: string[]; denare: number; mats: Mats; recipe?: string; injured: string[]; quality: number; xp: number }[] = [];
  let cur = log;
  for (const x of due) {
    const ri = regionIndex(x.region);
    const mercs = x.mercs.map((id) => c.mercs.find((m) => m.id === id)).filter((m): m is NonNullable<typeof m> => !!m);
    const l = expeditionLoot({ ref: x.ref, regionIdx: ri, hours: x.hours, power: x.power, req: x.req, mercs });
    const key = `exp|${x.ref}`;
    let loot: string[] = [];
    if (l.gear) {
      loot = hash(`${key}#art`) < 0.65 ? rollLoot(key, 1, lootCtx(game, s, state), 0, lootSets(ri, 'truhe')) : weaponDrop(key, 'truhe', ri, game, s, state);
    }
    const recipe = l.recipe ? rollRecipe(key, 'boss', knownRecipes(cur)) : undefined;
    const e = { k: 'return' as const, at: now, date: today(), ap: 0, loot, denare: l.denare, mats: l.mats, ref: x.ref, xp: l.xp, injured: l.injured, quality: l.quality, ...(recipe ? { recipe } : {}) };
    await append(cur, e, loot);
    cur = [...cur, e];
    out.push({ region: x.region, loot, denare: l.denare, mats: l.mats, recipe, injured: l.injured, quality: l.quality, xp: l.xp });
  }
  return out;
}
