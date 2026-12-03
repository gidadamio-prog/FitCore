// Kompanie: Söldner anwerben, ausrüsten (Gegenstände aus dem Inventar ausleihen), auf Expeditionen schicken;
// Werkstatt für Belagerungsgeräte. Alles wird aus dem Weltlog abgeleitet (Ausleihe steht in den Einstellungen).
import { hash } from './armor';
import type { Rarity } from './equipment';
import { itemStats, power, referenceHero } from './combat';
import type { Mats } from './forge';
import type { WorldEvent } from './world';

export type MercRole = 'legionaer' | 'spaeher' | 'traeger' | 'feldscher';
export type EngineId = 'rammbock' | 'katapult' | 'turm';
export type MercSlot = 'main' | 'head' | 'chest';
export const MERC_SLOTS: MercSlot[] = ['main', 'head', 'chest'];
export const MERC_SLOT_LABEL: Record<MercSlot, string> = { main: 'Waffe', head: 'Kopf', chest: 'Brust' };

export interface Merc {
  id: string;
  name: string;
  role: MercRole;
}

export const ROLES: { id: MercRole; name: string; text: string }[] = [
  { id: 'legionaer', name: 'Legionär', text: 'Kampfkraft ×1,3 – mehr Erfolg in harten Regionen.' },
  { id: 'spaeher', name: 'Späher', text: 'Findet mehr: +50 % Chance auf Truhenfunde, Ausrüstung und Rezepte.' },
  { id: 'traeger', name: 'Träger', text: 'Trägt mehr heim: +30 % Material und Denare.' },
  { id: 'feldscher', name: 'Feldscher', text: 'Versorgt Wunden: halbiert das Verletzungsrisiko des Trupps.' },
];
export const roleById = (id: MercRole) => ROLES.find((r) => r.id === id)!;

// ---------------------------------------------------------------------------
// Werkstatt
// ---------------------------------------------------------------------------

export interface EngineDef {
  id: EngineId;
  name: string;
  text: string;
  ap: number;
  mats: Mats;
  /** nötige Kompanie-Stufe */
  level: number;
}

export const ENGINES: EngineDef[] = [
  { id: 'rammbock', name: 'Rammbock', text: '+25 % Schaden bei der nächsten Belagerung.', ap: 4, mats: { eisen: 2 }, level: 1 },
  { id: 'katapult', name: 'Katapult', text: 'Tageslimit gegen den Boss 35 % statt 25 %.', ap: 6, mats: { silber: 2 }, level: 2 },
  { id: 'turm', name: 'Belagerungsturm', text: 'Dein Held startet mit einem Schild über 30 % seines Lebens.', ap: 8, mats: { gold: 1 }, level: 3 },
];
export const engineById = (id: EngineId) => ENGINES.find((e) => e.id === id)!;
/** höchstens so viele je Gerät auf Vorrat */
export const ENGINE_STOCK_MAX = 2;
/** Wirkung im Kampf */
export const ENGINE_EFFECT = { rammbock: 1.25, katapult: 0.35, turm: 0.3 } as const;

// ---------------------------------------------------------------------------
// Kompanie-Stufe, Plätze, Kosten
// ---------------------------------------------------------------------------

export const COMPANY_MAX = 10;
/** Söldner-Plätze: Stufe 1 → 3, Stufe 10 → 8 */
export const mercSlots = (level: number) => 3 + Math.floor(((Math.max(1, level) - 1) * 5) / 9);
/** gleichzeitige Expeditionen */
export const expeditionSlots = (level: number) => (level >= 8 ? 3 : level >= 4 ? 2 : 1);
/** Ausbau auf die nächste Stufe */
export function upgradeCost(level: number): { denare: number; mats: Mats } {
  const mats: Mats = { eisen: level + 1 };
  if (level >= 2) mats.silber = Math.floor(level / 2);
  if (level >= 4) mats.gold = Math.floor(level / 4);
  return { denare: 120 * level, mats };
}
export const hireCost = (mercCount: number) => 50 + 40 * mercCount;

const FIRST = ['Marcus', 'Gaius', 'Lucius', 'Titus', 'Quintus', 'Decimus', 'Aulus', 'Sextus', 'Gnaeus', 'Servius', 'Publius', 'Tiberius', 'Flavia', 'Livia', 'Aurelia', 'Cornelia', 'Valeria', 'Julia'];
const LAST = ['Varro', 'Brutus', 'Crassus', 'Severus', 'Rufus', 'Corvus', 'Felix', 'Magnus', 'Niger', 'Longus', 'Celer', 'Fortis', 'Saxa', 'Lupus', 'Ursus'];
export const mercName = (seed: string) => `${FIRST[Math.floor(hash(`${seed}#v`) * FIRST.length)]} ${LAST[Math.floor(hash(`${seed}#n`) * LAST.length)]}`;

// ---------------------------------------------------------------------------
// Expedition
// ---------------------------------------------------------------------------

export const EXPEDITION_HOURS = [4, 8, 12] as const;
export const expeditionAp = (hours: number) => (hours >= 12 ? 5 : hours >= 8 ? 4 : 3);
/** Erfahrung bis Stufe: 30 × (Stufe − 1)² */
export const mercLevel = (xp: number) => Math.min(20, Math.floor(Math.sqrt(Math.max(0, xp) / 30)) + 1);
export const mercXpFor = (level: number) => 30 * (level - 1) ** 2;
export const INJURY_HOURS = 24;

/** Grundwerte eines Söldners je Stufe (Ausrüstung kommt dazu) */
export function mercBase(level: number) {
  return { atk: 6 + 2 * level, def: 1 + level, hp: 70 + 15 * level };
}

export interface CompanyState {
  level: number;
  mercs: (Merc & { xp: number; level: number; busyUntil: string | null; injuredUntil: string | null })[];
  engines: Record<EngineId, number>;
  expeditions: { ref: string; region: string; mercs: string[]; hours: number; sentAt: string; returnAt: string; power: number; req: number }[];
}

const addHours = (iso: string, h: number) => new Date(new Date(iso).getTime() + h * 3600_000).toISOString();

export function companyState(log: WorldEvent[] = []): CompanyState {
  let level = 1;
  const mercs = new Map<string, CompanyState['mercs'][number]>();
  const engines: Record<EngineId, number> = { rammbock: 0, katapult: 0, turm: 0 };
  const open = new Map<string, CompanyState['expeditions'][number]>();
  const sieges = new Map<string, EngineId[]>();
  for (const e of log) {
    if (e.k === 'company') level = Math.max(level, e.level);
    else if (e.k === 'hire') mercs.set(e.merc.id, { ...e.merc, xp: 0, level: 1, busyUntil: null, injuredUntil: null });
    else if (e.k === 'dismiss') mercs.delete(e.merc);
    else if (e.k === 'build') engines[e.engine]++;
    else if (e.k === 'siege' && e.engines?.length) {
      for (const g of e.engines) engines[g] = Math.max(0, engines[g] - 1);
      sieges.set(e.at, e.engines);
    } else if (e.k === 'retreat') {
      // Rückzug: die Geräte kommen zurück
      for (const g of sieges.get(e.ref) ?? []) engines[g]++;
    } else if (e.k === 'expedition') {
      const returnAt = addHours(e.at, e.hours);
      open.set(e.at, { ref: e.at, region: e.region, mercs: e.mercs, hours: e.hours, sentAt: e.at, returnAt, power: e.power, req: e.req });
      for (const id of e.mercs) {
        const m = mercs.get(id);
        if (m) m.busyUntil = returnAt;
      }
    } else if (e.k === 'return') {
      const x = open.get(e.ref);
      open.delete(e.ref);
      for (const id of x?.mercs ?? []) {
        const m = mercs.get(id);
        if (!m) continue;
        m.xp += e.xp;
        m.level = mercLevel(m.xp);
        m.busyUntil = null;
        if (e.injured.includes(id)) m.injuredUntil = addHours(x!.returnAt, INJURY_HOURS);
      }
    }
  }
  return { level, mercs: [...mercs.values()], engines, expeditions: [...open.values()] };
}

/** Bereit für eine Expedition? (nicht unterwegs, nicht verletzt) */
export function mercReady(m: CompanyState['mercs'][number], now: string) {
  return !m.busyUntil && (!m.injuredUntil || m.injuredUntil <= now);
}

/** Rollen-Zählung eines Trupps */
export function partyRoles(mercs: { role: MercRole }[]) {
  const c: Record<MercRole, number> = { legionaer: 0, spaeher: 0, traeger: 0, feldscher: 0 };
  for (const m of mercs) c[m.role]++;
  return c;
}

/** Güte der Expedition: Truppstärke im Verhältnis zum Soll der Region (0,2–1,8) */
export const expeditionQuality = (power: number, req: number) => Math.max(0.2, Math.min(1.8, req > 0 ? power / req : 0));
export function qualityLabel(q: number) {
  return q >= 1.3 ? 'leicht' : q >= 1 ? 'machbar' : q >= 0.7 ? 'riskant' : 'sehr riskant';
}

export interface ExpeditionLoot {
  denare: number;
  mats: Mats;
  /** Würfel für Ausrüstung/Rezept (die Auswahl trifft worldRepo mit dem Beute-Pool) */
  gear: boolean;
  recipe: boolean;
  xp: number;
  injured: string[];
  quality: number;
}

/** Beute einer Expedition – deterministisch aus dem Zeitstempel */
export function expeditionLoot(i: { ref: string; regionIdx: number; hours: number; power: number; req: number; mercs: { id: string; role: MercRole }[] }): ExpeditionLoot {
  const q = expeditionQuality(i.power, i.req);
  const r = (n: string) => hash(`${i.ref}#exp-${n}`);
  const roles = partyRoles(i.mercs);
  const h = i.hours / 4;
  const carry = 1 + 0.3 * roles.traeger;
  const find = 1 + 0.5 * roles.spaeher;
  const ri = i.regionIdx;
  const mats: Mats = {};
  const eisen = Math.round((1.5 + ri * 0.3) * h * q * carry * (0.8 + 0.4 * r('e')));
  const silber = Math.round(Math.max(0, (ri - 1) * 0.25) * h * q * carry * (0.8 + 0.4 * r('s')));
  const gold = Math.round(Math.max(0, (ri - 4) * 0.12) * h * q * carry * (0.8 + 0.4 * r('g')));
  if (eisen > 0) mats.eisen = eisen;
  if (silber > 0) mats.silber = silber;
  if (gold > 0) mats.gold = gold;
  const injuryChance = q >= 1 ? 0 : (1 - q) * 0.5 * 0.5 ** roles.feldscher;
  return {
    denare: Math.round((15 + 12 * ri) * h * q * carry * (0.85 + 0.3 * r('d'))),
    mats,
    gear: r('gear') < Math.min(0.9, 0.22 * h * q * find),
    recipe: r('rez') < Math.min(0.6, 0.06 * h * q * find),
    xp: Math.round(25 * h * q),
    injured: i.mercs.filter((m) => r(`inj-${m.id}`) < injuryChance).map((m) => m.id),
    quality: Math.round(q * 100) / 100,
  };
}

// ---------------------------------------------------------------------------
// Stärke
// ---------------------------------------------------------------------------

/** Ausrüstung wiegt bei Söldnern schwerer (×1,5) – gute Teile machen die Kompanie spürbar stärker */
export const MERC_GEAR_WEIGHT = 1.5;

/** Werte eines Söldners: Grundwerte je Stufe + feste Werte der geliehenen Teile */
export function mercStats(level: number, gear: (string | null | undefined)[], worn: (id: string) => Rarity | null) {
  const b = mercBase(level);
  let { atk, def, hp } = b;
  for (const id of gear) {
    if (!id) continue;
    const st = itemStats(id, worn(id) ?? 'common');
    atk += (st.atk ?? 0) * MERC_GEAR_WEIGHT;
    def += (st.def ?? 0) * MERC_GEAR_WEIGHT;
    hp += (st.hp ?? 0) * MERC_GEAR_WEIGHT;
  }
  return { atk: Math.round(atk), def: Math.round(def), hp: Math.round(hp) };
}

/** Kampfkraft eines Söldners (Legionär ×1,3) */
export const mercPower = (role: MercRole, stats: { atk: number; def: number; hp: number }) => Math.round(power(stats) * (role === 'legionaer' ? 1.3 : 1));

/** Soll einer Region: so stark wie 1,6 Referenz-Helden der Region */
export const regionReq = (regionIdx: number) => Math.round(power(referenceHero(regionIdx)) * 1.6);
