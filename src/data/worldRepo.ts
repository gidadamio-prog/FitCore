// Aktionen auf der Weltkarte: prüfen (AP, Lage, Sperren), Kampf simulieren, Ergebnis ins Log schreiben.
import { getSettings, setSetting } from './profileRepo';
import { today } from '@/domain/dates';
import type { GameState } from '@/domain/gamification';
import { hash, lootSets, rollLoot } from '@/domain/armor';
import { healToCheckpoint, analyseDefeat, foeFor, simulateFight, stagesCrossed, type FightAnalysis, type FightResult, type Foe, type Stats } from '@/domain/combat';
import { gearGaps, heroStatsFor, trainedToday } from '@/domain/gear';
import { badgeTiers, bossOfRegionId } from '@/domain/equipment';
import { pickWeapon, weaponLootIds } from '@/domain/weapons';
import { knownRecipes, rollRecipe } from '@/domain/affixes';
import { TRIAL_AP, TRIAL_DENARE, trialAt, trialProgress } from '@/domain/trials';
import { ENGINE_EFFECT, companyState, engineById, type EngineId } from '@/domain/company';
import { PITY, addMats, dismantled, matBalance, effectiveLists, lootDrought, matsFor, type Mats } from '@/domain/forge';
import {
  AP_COST,
  REGIONS,
  START_NODE,
  apBalance,
  TELEPORT_AP,
  bossOfRegion,
  canTeleport,
  capitalOf,
  findPath,
  foeAvailable,
  nodeById,
  regionIndex,
  replayWorld,
  type WorldEvent,
  type WorldState,
} from '@/domain/world';

export async function load(game: GameState) {
  const s = await getSettings();
  const log = s.worldLog ?? [];
  const state = replayWorld(log);
  const ap = apBalance(state.startDate, game.world.apByDay, state.spentByDate, today()).balance;
  return { s, log, state, ap };
}

export async function append(log: WorldEvent[], e: WorldEvent, loot: string[] = []) {
  await setSetting('worldLog', [...log, e]);
  if (loot.length) {
    // jedes Exemplar zählt (nach dem Zerlegen kann ein Teil erneut fallen)
    const s = await getSettings();
    await setSetting('armorLoot', [...s.armorLoot, ...loot]);
  }
}

export function needAp(ap: number, cost: number) {
  if (ap < cost) throw new Error(`Dafür brauchst du ${cost} Aktionspunkte – du hast ${ap}. Training, Ernährung und Quests bringen neue.`);
}

/** Erster Start: bereits besiegte Bosse des alten Feldzugs werden als eroberte Regionen übernommen. */
export async function initWorld(game: GameState) {
  const s = await getSettings();
  if ((s.worldLog ?? []).some((e) => e.k === 'init')) return false;
  const conquered = REGIONS.filter((r) => game.legacyDefeated.some((d) => d.bossId === r.bossId)).map((r) => ({ region: r.id, date: game.legacyDefeated.find((d) => d.bossId === r.bossId)!.date }));
  // nur zusammenhängend von vorne (der alte Feldzug war linear)
  const chain = conquered.filter((c, i) => regionIndex(c.region) === i);
  const pos = chain.length ? capitalOf(chain[chain.length - 1]!.region) : START_NODE;
  const now = new Date().toISOString();
  await setSetting('worldLog', [{ k: 'init', at: now, date: today(), pos, conquered: chain }, ...(s.worldLog ?? [])]);
  return true;
}

export async function travel(to: string, game: GameState) {
  const { log, state, ap } = await load(game);
  const r = findPath(state, to, game.level.level);
  if ('error' in r) throw new Error(r.error);
  const cost = r.path.length * AP_COST.move;
  needAp(ap, cost);
  await append(log, { k: 'move', at: new Date().toISOString(), date: today(), path: r.path, ap: cost });
  return { steps: r.path.length, cost };
}

/** Sprung zu einem aktivierten Teleport-Schrein: von überall, 2 AP */
export async function teleport(to: string, game: GameState) {
  const { log, state, ap } = await load(game);
  const ok = canTeleport(state, to, game.level.level);
  if (!ok.ok) throw new Error(ok.reason);
  needAp(ap, TELEPORT_AP);
  await append(log, { k: 'teleport', at: new Date().toISOString(), date: today(), from: state.pos, node: to, ap: TELEPORT_AP, loot: [], denare: 0 });
  return { cost: TELEPORT_AP };
}

export interface FightOutcome {
  foe: Foe;
  hero: Stats;
  result: FightResult;
  loot: string[];
  denare: number;
  /** gewonnenes Schmiedematerial */
  mats?: Mats;
  /** Pech-Ausgleich hat gegriffen */
  pity?: boolean;
  kampfgeist: boolean;
  regionName: string;
  /** Boss: Max-LP und ob er gefallen ist */
  bossHpMax?: number;
  killed?: boolean;
  /** Niederlage: Trostpreis (etwas Material, ein Viertel der Denare) */
  consolation?: boolean;
  /** Belagerung: in diesem Angriff erreichte Etappen (75 % / 40 % Rest-LP) */
  stages?: string[];
  /** Für die Kampf-Analyse bei Niederlage */
  analysis?: FightAnalysis;
  /** gefundenes Schmiede-Rezept */
  recipe?: string;
  /** Belagerung: Zeitstempel (für den Rückzug) und Heilung nach einem Fall des Helden */
  siegeAt?: string;
  healed?: number;
  /** eingesetzte Belagerungsgeräte (Namen) */
  engines?: string[];
  /** Rückzug ausgeführt (für die Anzeige) */
  retreat?: { apBack: number; hpAfter: number; hpMax: number };
}

/** Besitz nach Zerlegen (zerlegte Teile können wieder fallen) */
function owned(s: Awaited<ReturnType<typeof getSettings>>, state: WorldState) {
  return effectiveLists([...s.armorLoot, ...state.loot.filter((l) => !s.armorLoot.includes(l))], s.purchases, dismantled(s.forgeLog));
}

export function lootCtx(game: GameState, s: Awaited<ReturnType<typeof getSettings>>, state: WorldState) {
  const o = owned(s, state);
  return { rankLevel: game.rank.rank.level, defeatedBossIds: game.campaign.defeated.map((d) => d.boss.id), loot: o.loot, purchases: o.purchases, cooking: game.cooking };
}

/** Pech-Ausgleich: nach PITY−1 leeren Siegen/Truhen fällt sicher ein Ausrüstungsteil. */
function withPity(loot: string[], log: WorldEvent[], key: string, game: GameState, s: Awaited<ReturnType<typeof getSettings>>, state: WorldState, ri: number, source: 'gegner' | 'elite' | 'truhe'): { loot: string[]; pity: boolean } {
  if (loot.length || lootDrought(log) < PITY - 1) return { loot, pity: false };
  const forced = rollLoot(`${key}#gluck`, 1, lootCtx(game, s, state), 0, lootSets(ri, source === 'gegner' ? 'elite' : source));
  if (forced.length) return { loot: forced, pity: true };
  const w = weaponDrop(`${key}#gluck`, 'boss', ri, game, s, state);
  return { loot: w, pity: w.length > 0 };
}

/** Waffen-Beute: Chance je Quelle, Fenster der Region, nichts doppelt */
export const WEAPON_DROP_CHANCE = { gegner: 0.15, elite: 0.5, truhe: 0.35, boss: 1 } as const;
export function weaponDrop(key: string, source: keyof typeof WEAPON_DROP_CHANCE, regionIdx: number, game: GameState, s: Awaited<ReturnType<typeof getSettings>>, state: WorldState): string[] {
  if (hash(`${key}#waffe`) >= WEAPON_DROP_CHANCE[source]) return [];
  const o = owned(s, state);
  const ctx = { classId: s.hero?.classId, purchases: o.purchases, loot: o.loot, defeatedBossIds: game.campaign.defeated.map((d) => d.boss.id), badgeTiers: badgeTiers(game.badges), bossOfRegion: bossOfRegionId };
  const id = pickWeapon(weaponLootIds(regionIdx, source), ctx, hash(`${key}#waffe-wahl`));
  return id ? [id] : [];
}

function analysis(game: GameState, s: Awaited<ReturnType<typeof getSettings>>, ri: number, hero: Stats, kampfgeist: boolean, form?: number): FightAnalysis {
  const gaps = gearGaps(game, s.hero!, s.purchases, s.armorLoot, s.forgeLog, matBalance(s.worldLog ?? [], s.forgeLog ?? []));
  return analyseDefeat({ hero, regionIdx: ri, level: game.level.level, kampfgeist, form, ...gaps });
}

export async function fight(nodeId: string, game: GameState): Promise<FightOutcome> {
  const { s, log, state, ap } = await load(game);
  const n = nodeById(nodeId);
  if (!n || !n.region || (n.type !== 'gegner' && n.type !== 'elite')) throw new Error('Hier gibt es niemanden zu bekämpfen.');
  if (state.pos !== nodeId) throw new Error('Reise zuerst dorthin.');
  const d = today();
  if (!foeAvailable(state, nodeId, d)) throw new Error('Dieser Trupp ist geschlagen – er sammelt sich erst in ein paar Tagen neu.');
  const cost = n.type === 'elite' ? AP_COST.elite : AP_COST.fight;
  needAp(ap, cost);
  if (!s.hero) throw new Error('Erschaffe zuerst deinen Helden.');
  const at = new Date().toISOString();
  const hero = heroStatsFor(game, s.hero, s.purchases, s.armorLoot, s.forgeLog);
  const foe = foeFor(n.region, n.type, n.name);
  const kg = trainedToday(game, d);
  const result = simulateFight(hero, foe, `${nodeId}|${at}`, { kampfgeist: kg });
  const ri = regionIndex(n.region);
  let loot: string[] = [];
  let denare = 0;
  let mats: Mats = {};
  let pity = false;
  let recipe: string | undefined;
  if (result.won) {
    const src = n.type === 'elite' ? 'elite' : 'gegner';
    loot = rollLoot(`${nodeId}|${at}`, n.type === 'elite' ? 1 : 0, lootCtx(game, s, state), n.type === 'elite' ? 0 : 0.4, lootSets(ri, src));
    loot.push(...weaponDrop(`${nodeId}|${at}`, src, ri, game, s, state));
    ({ loot, pity } = withPity(loot, log, `${nodeId}|${at}`, game, s, state, ri, src));
    denare = Math.round((n.type === 'elite' ? 20 : 5) * (1 + ri * 0.3) * (1 + hash(at)));
    mats = matsFor(src, ri, `${nodeId}|${at}`);
    recipe = rollRecipe(`${nodeId}|${at}`, src, knownRecipes(log));
  } else {
    // Trostpreis: Lehrgeld zahlt sich ein wenig aus
    denare = Math.round(((n.type === 'elite' ? 20 : 5) * (1 + ri * 0.3) * (1 + hash(at))) / 4);
    mats = n.type === 'elite' ? { eisen: 1, silber: 1 } : { eisen: 1 };
  }
  await append(log, { k: 'fight', at, date: d, node: nodeId, ap: cost, won: result.won, loot, denare, mats, ...(recipe ? { recipe } : {}) }, loot);
  return { foe, hero, result, loot, denare, mats, pity, kampfgeist: kg, regionName: REGIONS[ri]!.name, consolation: !result.won, analysis: result.won ? undefined : analysis(game, s, ri, hero, kg, result.form), recipe };
}

export async function openChest(nodeId: string, game: GameState) {
  const { s, log, state, ap } = await load(game);
  const n = nodeById(nodeId);
  if (!n || n.type !== 'truhe' || !n.region) throw new Error('Hier ist keine Truhe.');
  if (state.pos !== nodeId) throw new Error('Reise zuerst dorthin.');
  if (state.opened.has(nodeId)) throw new Error('Die Truhe ist leer.');
  needAp(ap, AP_COST.chest);
  const at = new Date().toISOString();
  const ri = regionIndex(n.region);
  const rolled = [...rollLoot(`${nodeId}|${at}`, 0, lootCtx(game, s, state), 0.65, lootSets(ri, 'truhe')), ...weaponDrop(`${nodeId}|${at}`, 'truhe', ri, game, s, state)];
  const { loot, pity } = withPity(rolled, log, `${nodeId}|${at}`, game, s, state, ri, 'truhe');
  const denare = Math.round((loot.length ? 10 : 30) * (1 + ri * 0.3) * (1 + hash(at)));
  const mats = matsFor('truhe', ri, `${nodeId}|${at}`);
  const recipe = rollRecipe(`${nodeId}|${at}`, 'truhe', knownRecipes(log));
  await append(log, { k: 'chest', at, date: today(), node: nodeId, ap: AP_COST.chest, loot, denare, mats, ...(recipe ? { recipe } : {}) }, loot);
  return { loot, denare, mats, pity, recipe };
}

/** Belagerung: ein Angriff pro Tag, höchstens ein Viertel der Boss-LP. */
export async function siege(nodeId: string, game: GameState, engines: EngineId[] = []): Promise<FightOutcome> {
  const { s, log, state, ap } = await load(game);
  const n = nodeById(nodeId);
  if (!n || n.type !== 'hauptstadt' || !n.region) throw new Error('Hier residiert kein Boss.');
  if (state.pos !== nodeId) throw new Error('Reise zuerst in die Hauptstadt.');
  if (state.conquered.has(n.region)) throw new Error('Diese Stadt ist bereits erobert.');
  const d = today();
  if (state.lastSiege.get(n.region) === d) throw new Error('Heute hast du schon angegriffen. Die Belagerung geht morgen weiter.');
  needAp(ap, AP_COST.siege);
  if (!s.hero) throw new Error('Erschaffe zuerst deinen Helden.');
  const at = new Date().toISOString();
  const hero = heroStatsFor(game, s.hero, s.purchases, s.armorLoot, s.forgeLog);
  const r = REGIONS[regionIndex(n.region)]!;
  const foe = foeFor(n.region, 'hauptstadt', bossOfRegion(r).name);
  const kg = trainedToday(game, d);
  const left = foe.hp - (state.bossDmg.get(n.region) ?? 0);
  // Belagerungsgeräte aus der Werkstatt (je Art höchstens eins)
  const stock = companyState(log).engines;
  const use = [...new Set(engines)];
  for (const g of use) if (stock[g] <= 0) throw new Error(`Kein ${engineById(g).name} auf Vorrat.`);
  const result = simulateFight(hero, foe, `${nodeId}|${at}`, {
    kampfgeist: kg,
    foeHp: left,
    ...(use.includes('rammbock') ? { atkMul: ENGINE_EFFECT.rammbock } : {}),
    ...(use.includes('katapult') ? { capPct: ENGINE_EFFECT.katapult } : {}),
    ...(use.includes('turm') ? { shieldPct: ENGINE_EFFECT.turm } : {}),
  });
  const killed = result.foeHpEnd <= 0;
  const loot = killed ? [...rollLoot(`${nodeId}|${at}`, 1, lootCtx(game, s, state), 0, lootSets(regionIndex(n.region), 'boss')), ...weaponDrop(`${nodeId}|${at}`, 'boss', regionIndex(n.region), game, s, state)] : [];
  const ri = regionIndex(n.region);
  // Etappen: 75 % und 40 % Rest-LP – jede einmal, mit Etappen-Belohnung
  const stages = stagesCrossed(left / foe.hp, result.foeHpEnd / foe.hp);
  let denare = (killed ? 100 + ri * 40 : 0) + stages.length * (40 + ri * 15);
  let mats = matsFor(killed ? 'boss' : 'belagerung', ri, `${nodeId}|${at}`);
  for (const st of stages) mats = addMats(mats, st.at < 0.5 ? { silber: 1, gold: 1 } : { silber: 1 });
  denare = Math.round(denare);
  const recipe = killed ? rollRecipe(`${nodeId}|${at}`, 'boss', knownRecipes(log)) : undefined;
  // Held gefallen: der Boss erholt sich bis zum nächsten Checkpoint (Etappen sichern den Fortschritt)
  const fell = !killed && result.heroHpEnd <= 0;
  const heal = fell ? healToCheckpoint(result.foeHpEnd, foe.hp) - result.foeHpEnd : 0;
  await append(log, { k: 'siege', at, date: d, node: nodeId, ap: AP_COST.siege, dmg: result.dealt, killed, loot, denare, mats, hpBefore: left, hpMax: foe.hp, ...(heal > 0 ? { heal } : {}), ...(recipe ? { recipe } : {}), ...(use.length ? { engines: use } : {}) }, loot);
  // Analyse auch bei Belagerungen, die deutlich unter dem möglichen Tagesschaden blieben
  const weak = !killed && result.dealt < Math.ceil(foe.hp * (use.includes('katapult') ? ENGINE_EFFECT.katapult : 0.25)) * 0.6;
  return { foe, hero, result, loot, denare, mats, kampfgeist: kg, regionName: r.name, bossHpMax: foe.hp, killed, stages: stages.map((st) => `${st.name} (${Math.round(st.at * 100)} %)`), analysis: weak ? analysis(game, s, ri, hero, kg, result.form) : undefined, recipe, siegeAt: at, ...(heal > 0 ? { healed: heal } : {}), ...(use.length ? { engines: use.map((g) => engineById(g).name) } : {}) };
}

/**
 * Rückzug mitten in der Belagerung: Die AP gibt es zurück, der Boss erholt sich bis zum nächsten Checkpoint über dem
 * Stand beim Rückzug. Etappen, die vor dem Rückzug erreicht wurden, behalten ihre Belohnung; alles andere aus diesem
 * Angriff entfällt. Danach darf man heute noch einmal angreifen.
 */
export async function retreatSiege(siegeAt: string, dealtSoFar: number): Promise<{ apBack: number; hpAfter: number; hpMax: number }> {
  const s = await getSettings();
  const log = s.worldLog;
  const e = log.find((x) => x.k === 'siege' && x.at === siegeAt);
  if (!e || e.k !== 'siege') throw new Error('Diese Belagerung gibt es nicht.');
  if (e.killed) throw new Error('Der Boss ist schon gefallen.');
  if (log.some((x) => x.k === 'retreat' && x.ref === siegeAt)) throw new Error('Du hast dich schon zurückgezogen.');
  if (e.date !== today()) throw new Error('Rückzug geht nur am selben Tag.');
  const hpMax = e.hpMax ?? 0;
  const hpBefore = e.hpBefore ?? 0;
  if (!hpMax) throw new Error('Für diese Belagerung ist kein Rückzug möglich.');
  const cut = Math.max(0, Math.min(e.dmg, Math.round(dealtSoFar)));
  const hpCut = hpBefore - cut;
  const hpAfter = healToCheckpoint(hpCut, hpMax);
  const dmgBack = e.dmg - (e.heal ?? 0) - (hpBefore - hpAfter);
  // Belohnung nur für Etappen, die vor dem Rückzug erreicht wurden
  const n = nodeById(e.node)!;
  const ri = regionIndex(n.region!);
  const kept = stagesCrossed(hpBefore / hpMax, hpCut / hpMax);
  let keepMats: Mats = {};
  for (const st of kept) keepMats = addMats(keepMats, st.at < 0.5 ? { silber: 1, gold: 1 } : { silber: 1 });
  const keepDenare = kept.length * (40 + ri * 15);
  const at = new Date().toISOString();
  await setSetting('worldLog', [
    ...log,
    { k: 'retreat', at, date: today(), node: e.node, ap: -e.ap, loot: [], denare: keepDenare - e.denare, mats: addMats(keepMats, e.mats ?? {}, -1), ref: siegeAt, dmgBack },
  ]);
  return { apBack: e.ap, hpAfter, hpMax };
}

/** Prüfung am aktuellen Ort ablegen: Bedingung aus echten Daten erfüllt, 2 AP → +1 Talentpunkt und ein paar Denare */
export async function completeTrial(nodeId: string, game: GameState) {
  const { log, state, ap } = await load(game);
  const def = trialAt(nodeId);
  if (!def) throw new Error('Hier gibt es keine Prüfung.');
  if (state.pos !== nodeId) throw new Error('Geh zuerst dorthin.');
  if (state.trials.has(nodeId)) throw new Error('Diese Prüfung hast du schon bestanden.');
  const p = trialProgress(def, game.facts, today());
  if (!p.met) throw new Error(`Noch nicht geschafft: ${p.progress}/${p.need} ${def.unit}. ${def.text}`);
  needAp(ap, TRIAL_AP);
  await append(log, { k: 'trial', at: new Date().toISOString(), date: today(), node: nodeId, ap: TRIAL_AP, loot: [], denare: TRIAL_DENARE, trial: def.id });
  return { def, denare: TRIAL_DENARE };
}
