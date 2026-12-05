// Talentbaum wie in Path of Exile: Start in der Mitte, sechs Klassenrichtungen, Brücken zwischen Nachbarn.
// Anders als dort bringen die Knoten nicht nur Werte, sondern schalten Fähigkeiten frei, die im Kampf auslösen.
// Die Kampfklasse ergibt sich aus der Richtung, in die man skillt (die Trainingsklasse des Helden bleibt davon unberührt).

export type TalentClassId = 'krieger' | 'paladin' | 'magier' | 'hexer' | 'assassine' | 'waldlaeufer';

/** Werte als Anteile: atk 0,03 = +3 % Angriff; crit = Krit-Chance; critDmg = zusätzlicher Krit-Faktor; skill = Fähigkeitsschaden */
export interface Mods {
  atk?: number;
  def?: number;
  hp?: number;
  crit?: number;
  critDmg?: number;
  dodge?: number;
  leech?: number;
  skill?: number;
  /** Magieresistenz (Anteil magischen Schadens, der abprallt) */
  res?: number;
  /** Angriffstempo: Zeit zwischen Angriffen −x */
  haste?: number;
  /** Abklingzeit der Fähigkeiten −x */
  cdr?: number;
  /** Panzerbrechen: ignoriert diesen Anteil der Gegner-Verteidigung */
  pen?: number;
  /** Betäubungschance je Waffentreffer (0,8 s) */
  stun?: number;
  /** Blockchance: geblockte Treffer verlieren 60 % */
  block?: number;
}
export type ModKey = keyof Mods;
export const MOD_KEYS: ModKey[] = ['atk', 'def', 'hp', 'crit', 'critDmg', 'dodge', 'leech', 'skill', 'res', 'haste', 'cdr', 'pen', 'stun', 'block'];
export const MOD_LABEL: Record<ModKey, string> = {
  atk: 'Angriff',
  def: 'Verteidigung',
  hp: 'Leben',
  crit: 'Krit-Chance',
  critDmg: 'Krit-Schaden',
  dodge: 'Ausweichen',
  leech: 'Lebensraub',
  skill: 'Fähigkeitsschaden',
  res: 'Magieresistenz',
  haste: 'Angriffstempo',
  cdr: 'Abklingzeit',
  pen: 'Panzerbrechen',
  stun: 'Betäubungschance',
  block: 'Blockchance',
};

export function modsText(m: Mods) {
  return MOD_KEYS.filter((k) => m[k])
    .map((k) => `${k === 'cdr' ? '−' : m[k]! > 0 ? '+' : ''}${Math.abs(Math.round(m[k]! * 1000) / 10)} % ${MOD_LABEL[k]}`)
    .join(' · ');
}

export interface TalentClass {
  id: TalentClassId;
  name: string;
  /** Richtung im Baum (Grad, 0 = rechts, im Uhrzeigersinn) */
  angle: number;
  color: string;
  motto: string;
  /** Werte eines kleinen Knotens */
  small: Mods;
}

// Reihenfolge = Ring im Uhrzeigersinn; Nachbarn teilen sich Brücken
export const TALENT_CLASSES: TalentClass[] = [
  { id: 'krieger', name: 'Krieger', angle: -90, color: '#c0392b', motto: 'Stahl, Wut und ein langer Atem.', small: { atk: 0.02, hp: 0.02 } },
  { id: 'paladin', name: 'Paladin', angle: -30, color: '#d4a64a', motto: 'Schild des Glaubens, Hammer des Rechts.', small: { def: 0.025, hp: 0.02, atk: 0.015 } },
  { id: 'magier', name: 'Magier', angle: 30, color: '#3b7dd8', motto: 'Feuer, Frost und reine Arkanmacht.', small: { skill: 0.06, atk: 0.01 } },
  { id: 'hexer', name: 'Hexenmeister', angle: 90, color: '#7d3cb5', motto: 'Flüche, Seelen und geliehenes Leben.', small: { leech: 0.01, skill: 0.03, hp: 0.015 } },
  { id: 'assassine', name: 'Assassine', angle: 150, color: '#4a4a4a', motto: 'Ein Schatten, ein Stich, kein Zeuge.', small: { atk: 0.01, crit: 0.01, critDmg: 0.04 } },
  { id: 'waldlaeufer', name: 'Waldläufer', angle: 210, color: '#2f7d5b', motto: 'Pfeil, Falle und das Auge des Falken.', small: { atk: 0.02, haste: 0.01, crit: 0.005 } },
];
export const talentClass = (id: TalentClassId) => TALENT_CLASSES.find((c) => c.id === id)!;

/** Mischklassen benachbarter Richtungen */
export const HYBRID_NAMES: Record<string, string> = {
  'krieger+paladin': 'Kreuzritter',
  'paladin+magier': 'Templer',
  'magier+hexer': 'Nekromant',
  'hexer+assassine': 'Schattenklinge',
  'assassine+waldlaeufer': 'Pirscher',
  'krieger+waldlaeufer': 'Barbar',
};

// ---------------------------------------------------------------------------
// Fähigkeiten (aktiv, brauchen einen Platz) und Schlusssteine (passiv)
// ---------------------------------------------------------------------------

export type SkillId =
  | 'wuchtschlag'
  | 'kriegsschrei'
  | 'wirbelwind'
  | 'schildschlag'
  | 'heiliges-licht'
  | 'goettlicher-schild'
  | 'feuerball'
  | 'frostnova'
  | 'meteor'
  | 'fluch'
  | 'lebensentzug'
  | 'seelenfeuer'
  | 'hinterhalt'
  | 'giftklinge'
  | 'schattenschritt'
  | 'mehrfachschuss'
  | 'falle'
  | 'gezielter-schuss'
  | 'nachsetzen'
  | 'richturteil'
  | 'kettenblitz'
  | 'fluchbrand'
  | 'toxische-explosion'
  | 'doppelschuss';

export type KeystoneId = 'unbeugsam' | 'vergeltung' | 'ueberladung' | 'dunkler-pakt' | 'todesmal' | 'tierbegleiter';

export interface Skill {
  id: SkillId;
  name: string;
  cls: TalentClassId;
  /** 1–3 = Rang im Zweig, 'r' = Reaktion (löst auf eine Bedingung aus, 1 s Sperre) */
  tier: 1 | 2 | 3 | 'r';
  /** Schadensart */
  type?: 'phys' | 'magie';
  text: string;
}

export const SKILLS: Skill[] = [
  { id: 'wuchtschlag', name: 'Wuchtschlag', cls: 'krieger', tier: 1, type: 'phys', text: 'Alle 4,5 s ein Schlag mit 200 % physischem Schaden.' },
  { id: 'nachsetzen', name: 'Nachsetzen', cls: 'krieger', tier: 'r', type: 'phys', text: 'Reaktion: Nach jeder physischen Fähigkeit folgt ein Hieb mit 100 % (1 s Sperre).' },
  { id: 'kriegsschrei', name: 'Kriegsschrei', cls: 'krieger', tier: 2, text: 'Kampfbeginn: Gegner-Angriff −20 %, dein Angriff +10 %.' },
  { id: 'wirbelwind', name: 'Wirbelwind', cls: 'krieger', tier: 3, type: 'phys', text: 'Alle 5 s drei Hiebe mit je 90 % physischem Schaden.' },
  { id: 'schildschlag', name: 'Schildschlag', cls: 'paladin', tier: 1, type: 'phys', text: 'Alle 4,5 s 180 % physischer Schaden – der Gegner ist 1,5 s betäubt.' },
  { id: 'richturteil', name: 'Richturteil', cls: 'paladin', tier: 'r', type: 'magie', text: 'Reaktion: Wird der Gegner betäubt oder erstarrt, trifft ihn heiliges Licht mit 180 % magisch (1 s Sperre).' },
  { id: 'heiliges-licht', name: 'Heiliges Licht', cls: 'paladin', tier: 2, type: 'magie', text: 'Einmal pro Kampf unter 40 % Leben: heilt 35 % deiner Lebenspunkte und trifft den Gegner mit 120 % magisch.' },
  { id: 'goettlicher-schild', name: 'Göttlicher Schild', cls: 'paladin', tier: 3, text: 'Kampfbeginn: Schild über 40 % deiner Lebenspunkte, der Schaden schluckt – solange er hält, +10 % Schaden.' },
  { id: 'feuerball', name: 'Feuerball', cls: 'magier', tier: 1, type: 'magie', text: 'Alle 3,5 s 220 % magischer Schaden.' },
  { id: 'kettenblitz', name: 'Kettenblitz', cls: 'magier', tier: 'r', type: 'magie', text: 'Reaktion: Nach jedem kritischen magischen Treffer springt ein Blitz mit 120 % magisch über (1 s Sperre).' },
  { id: 'frostnova', name: 'Frostnova', cls: 'magier', tier: 2, type: 'magie', text: 'Ab 1,5 s, dann alle 6 s: 120 % magisch, der Gegner erstarrt 1,8 s.' },
  { id: 'meteor', name: 'Meteor', cls: 'magier', tier: 3, type: 'magie', text: 'Eröffnung, dann alle 18 s: 280 % magischer Schaden.' },
  { id: 'fluch', name: 'Fluch der Schwäche', cls: 'hexer', tier: 1, text: 'Kampfbeginn: Gegner-Verteidigung und -Magieresistenz −30 %, Gegner-Angriff −10 %; der Fluch frisst jede Sekunde 10 % deines Angriffs (magisch).' },
  { id: 'fluchbrand', name: 'Fluchbrand', cls: 'hexer', tier: 'r', type: 'magie', text: 'Reaktion: Triffst du einen verfluchten Gegner, brennt der Fluch mit 30 % magisch nach (1 s Sperre).' },
  { id: 'lebensentzug', name: 'Lebensentzug', cls: 'hexer', tier: 2, type: 'magie', text: 'Alle 4,5 s 130 % magischer Schaden – du heilst dich um 60 % davon.' },
  { id: 'seelenfeuer', name: 'Seelenfeuer', cls: 'hexer', tier: 3, type: 'magie', text: 'Jede Sekunde brennt die Seele des Gegners: 16 % deines Angriffs magisch, die Hälfte heilt dich.' },
  { id: 'hinterhalt', name: 'Hinterhalt', cls: 'assassine', tier: 1, type: 'phys', text: 'Eröffnung, dann alle 7 s: sicher kritisch mit 250 % physischem Schaden.' },
  { id: 'toxische-explosion', name: 'Toxische Explosion', cls: 'assassine', tier: 'r', type: 'magie', text: 'Reaktion: Liegt Gift mit 3 Stapeln auf dem Gegner, explodiert es – der ganze restliche Giftschaden ×1,5 sofort (1 s Sperre).' },
  { id: 'giftklinge', name: 'Giftklinge', cls: 'assassine', tier: 2, text: 'Jeder Treffer vergiftet für 6 s (bis 3 Stapel): je Stapel 22 % deines Angriffs pro Sekunde (halbe Magieresistenz).' },
  { id: 'schattenschritt', name: 'Schattenschritt', cls: 'assassine', tier: 3, text: 'Jedem 3. Angriff weichst du sicher aus, dazu +10 % Ausweichen.' },
  { id: 'mehrfachschuss', name: 'Mehrfachschuss', cls: 'waldlaeufer', tier: 1, type: 'phys', text: 'Eröffnung, dann alle 4,5 s: drei Pfeile mit je 90 % physischem Schaden.' },
  { id: 'doppelschuss', name: 'Doppelschuss', cls: 'waldlaeufer', tier: 'r', type: 'phys', text: 'Reaktion: Nach jedem kritischen Treffer ein zweiter Pfeil mit 90 % (1 s Sperre).' },
  { id: 'falle', name: 'Fallensteller', cls: 'waldlaeufer', tier: 2, text: 'Der Gegner tritt in eine Falle: erster Angriff 2 s später, Verteidigung −25 %, er blutet jede Sekunde mit 15 % deines Angriffs.' },
  { id: 'gezielter-schuss', name: 'Gezielter Schuss', cls: 'waldlaeufer', tier: 3, type: 'phys', text: 'Alle 4,5 s ein sicherer kritischer Treffer mit 220 % physischem Schaden.' },
];
export const skillById = (id: string) => SKILLS.find((s) => s.id === id);

export interface Keystone {
  id: KeystoneId;
  name: string;
  cls: TalentClassId;
  text: string;
  mods: Mods;
}

export const KEYSTONES: Keystone[] = [
  { id: 'unbeugsam', name: 'Unbeugsam', cls: 'krieger', text: 'Einmal pro Kampf überlebst du einen tödlichen Treffer mit 1 Lebenspunkt. +10 % Leben.', mods: { hp: 0.1 } },
  { id: 'vergeltung', name: 'Vergeltung', cls: 'paladin', text: '25 % des erlittenen Schadens gehen an den Angreifer zurück. +8 % Verteidigung.', mods: { def: 0.08 } },
  { id: 'ueberladung', name: 'Arkane Überladung', cls: 'magier', text: 'Fähigkeiten +40 % Schaden, aber −10 % Leben.', mods: { skill: 0.4, hp: -0.1 } },
  { id: 'dunkler-pakt', name: 'Dunkler Pakt', cls: 'hexer', text: '+6 % Lebensraub und +8 % Angriff.', mods: { leech: 0.06, atk: 0.08 } },
  { id: 'todesmal', name: 'Todesmal', cls: 'assassine', text: 'Gegner unter 30 % Leben triffst du immer kritisch. +30 % Krit-Schaden.', mods: { critDmg: 0.3 } },
  { id: 'tierbegleiter', name: 'Tierbegleiter', cls: 'waldlaeufer', text: 'Ein Wolf kämpft mit: alle 1,5 s ein Biss mit 30 % deines Angriffs.', mods: {} },
];
export const keystoneById = (id: string) => KEYSTONES.find((k) => k.id === id);

const NOTABLES: Record<TalentClassId, { name: string; mods: Mods }[]> = {
  krieger: [
    { name: 'Eiserne Haut', mods: { hp: 0.1, def: 0.05 } },
    { name: 'Schlachtenwut', mods: { atk: 0.1 } },
    { name: 'Veteran', mods: { atk: 0.06, hp: 0.06 } },
  ],
  paladin: [
    { name: 'Bollwerk', mods: { def: 0.12 } },
    { name: 'Segen', mods: { hp: 0.12 } },
    { name: 'Glaubensstärke', mods: { def: 0.05, hp: 0.05, res: 0.06 } },
  ],
  magier: [
    { name: 'Arkanes Wissen', mods: { skill: 0.12 } },
    { name: 'Elementarfokus', mods: { skill: 0.08, crit: 0.02, cdr: 0.04 } },
    { name: 'Manaschild', mods: { hp: 0.08, res: 0.08 } },
  ],
  hexer: [
    { name: 'Blutdurst', mods: { leech: 0.04 } },
    { name: 'Dunkle Rituale', mods: { skill: 0.08, cdr: 0.06 } },
    { name: 'Seelenernte', mods: { leech: 0.03, hp: 0.06 } },
  ],
  assassine: [
    { name: 'Tödliche Präzision', mods: { crit: 0.05 } },
    { name: 'Klingentanz', mods: { critDmg: 0.2, dodge: 0.02 } },
    { name: 'Schatten', mods: { dodge: 0.04, haste: 0.04 } },
  ],
  waldlaeufer: [
    { name: 'Scharfes Auge', mods: { crit: 0.03, atk: 0.04 } },
    { name: 'Wildnis', mods: { hp: 0.06, dodge: 0.03 } },
    { name: 'Jagdinstinkt', mods: { atk: 0.05, haste: 0.06 } },
  ],
};

const SMALL_NAMES: Record<TalentClassId, string> = {
  krieger: 'Kampfkraft',
  paladin: 'Standhaftigkeit',
  magier: 'Arkane Kraft',
  hexer: 'Dunkle Kraft',
  assassine: 'Präzision',
  waldlaeufer: 'Jägerblick',
};

/** Meisterschaften: mehrstufige Knoten neben dem Weg (bis 5 Punkte), je Klasse eine nahe der Mitte und eine tief im Zweig */
export const MASTERY_RANKS = 5;
const MASTERIES: Record<TalentClassId, [{ name: string; mods: Mods }, { name: string; mods: Mods }]> = {
  krieger: [
    { name: 'Waffenmeister', mods: { atk: 0.02 } },
    { name: 'Zähigkeit', mods: { hp: 0.03 } },
  ],
  paladin: [
    { name: 'Schildwall', mods: { def: 0.025, block: 0.006 } },
    { name: 'Glaubensschild', mods: { res: 0.02, hp: 0.01 } },
  ],
  magier: [
    { name: 'Arkane Meisterschaft', mods: { skill: 0.04 } },
    { name: 'Zeitfluss', mods: { cdr: 0.015, skill: 0.01 } },
  ],
  hexer: [
    { name: 'Blutpakt', mods: { leech: 0.006, hp: 0.01 } },
    { name: 'Seelenhunger', mods: { skill: 0.025, leech: 0.003 } },
  ],
  assassine: [
    { name: 'Messerkunst', mods: { critDmg: 0.04, atk: 0.005 } },
    { name: 'Schattenkunst', mods: { crit: 0.008, dodge: 0.004 } },
  ],
  waldlaeufer: [
    { name: 'Schnelle Sehne', mods: { haste: 0.012, atk: 0.005 } },
    { name: 'Falkenauge', mods: { crit: 0.006, atk: 0.01 } },
  ],
};

/** Fähigkeiten mit Schaden lassen sich bis Rang 3 verstärken: +20 % Schaden dieser Fähigkeit je weiterem Rang */
export const SKILL_RANKS = 3;
export const SKILL_RANK_BONUS = 0.2;
export const skillRankable = (id: SkillId) => !!skillById(id)?.type;

// ---------------------------------------------------------------------------
// Baum
// ---------------------------------------------------------------------------

export type TalentKind = 'start' | 'klein' | 'bruecke' | 'notable' | 'faehigkeit' | 'meister' | 'schlussstein';

export interface TalentNode {
  id: string;
  kind: TalentKind;
  /** Richtung; Brücken gehören zu zwei Richtungen */
  cls: TalentClassId[];
  name: string;
  mods: Mods;
  skill?: SkillId;
  keystone?: KeystoneId;
  /** Mindeststufe zum Freischalten */
  minLevel: number;
  /** Wie viele Punkte hineinpassen (1 = einfacher Knoten) */
  maxRank: number;
  x: number;
  y: number;
  links: string[];
}

export const START_TALENT = 'ursprung';
/** Mindeststufe der Fähigkeiten je Rang (r = Reaktion) und des Schlusssteins */
export const TIER_LEVEL = { 1: 1, r: 10, 2: 15, 3: 35, keystone: 55 } as const;

const DEPTH = 46;
const SIDE = 40;

// Aufbau eines Klassenzweigs: Schlüssel, Tiefe, seitlicher Versatz, Art, Vorgänger
type Spec = [key: string, depth: number, side: number, kind: TalentKind | 'A' | 'B' | 'C' | 'R' | 'N1' | 'N2' | 'N3' | 'M1' | 'M2', parents: string[]];
const BRANCH: Spec[] = [
  ['a1', 1, 0, 'klein', ['@']],
  ['a2', 2, 0, 'klein', ['a1']],
  ['A', 3, 0, 'A', ['a2']],
  ['l1', 4, -1, 'klein', ['A']],
  ['r1', 4, 1, 'klein', ['A']],
  ['l2', 5, -1, 'klein', ['l1']],
  ['r2', 5, 1, 'klein', ['r1']],
  ['l3', 6, -1, 'N1', ['l2']],
  ['r3', 6, 1, 'R', ['r2']],
  ['l4', 7, -1, 'klein', ['l3']],
  ['r4', 7, 1, 'klein', ['r3']],
  ['l5', 8, -1, 'N2', ['l4']],
  ['B', 8, 1, 'B', ['r4']],
  ['m1', 9, 0, 'klein', ['l5', 'B']],
  ['m2', 10, 0, 'klein', ['m1']],
  ['m3', 11, 0, 'klein', ['m2']],
  ['C', 12, 0, 'C', ['m3']],
  ['n1', 13, -1, 'klein', ['C']],
  ['n2', 13, 1, 'klein', ['C']],
  ['n3', 14, -1, 'N3', ['n1']],
  ['n4', 14, 1, 'klein', ['n2']],
  ['q', 15, 0, 'klein', ['n3', 'n4']],
  ['K', 16, 0, 'schlussstein', ['q']],
];
/** Meisterschaften liegen neben dem Weg – nicht Teil des typischen Ausbaus */
const MASTERY_SPECS: Spec[] = [
  ['M1', 1.7, -1.1, 'M1', ['a1']],
  ['M2', 10.2, 1.35, 'M2', ['m2']],
];

const half = (a: Mods, b: Mods): Mods => {
  const out: Mods = {};
  for (const k of MOD_KEYS) {
    const v = ((a[k] ?? 0) + (b[k] ?? 0)) / 2;
    if (v) out[k] = Math.round(v * 1000) / 1000;
  }
  return out;
};

function buildTree(): TalentNode[] {
  const nodes = new Map<string, TalentNode>();
  const link = (a: string, b: string) => {
    nodes.get(a)!.links.push(b);
    nodes.get(b)!.links.push(a);
  };
  nodes.set(START_TALENT, { id: START_TALENT, kind: 'start', cls: [], name: 'Ursprung', mods: {}, minLevel: 1, maxRank: 1, x: 0, y: 0, links: [] });
  const pos = (angle: number, depth: number, side: number) => {
    const t = (angle * Math.PI) / 180;
    // seitlich (im Uhrzeigersinn = Richtung nächste Klasse)
    return { x: Math.round(Math.cos(t) * depth * DEPTH - Math.sin(t) * side * SIDE), y: Math.round(Math.sin(t) * depth * DEPTH + Math.cos(t) * side * SIDE) };
  };
  for (const c of TALENT_CLASSES) {
    const skills = SKILLS.filter((s) => s.cls === c.id);
    const notables = NOTABLES[c.id];
    const ks = KEYSTONES.find((k) => k.cls === c.id)!;
    for (const [key, depth, side, kind, parents] of [...BRANCH, ...MASTERY_SPECS]) {
      const id = `${c.id}-${key}`;
      const base = { id, cls: [c.id], links: [] as string[], maxRank: 1, ...pos(c.angle, depth, side) };
      let node: TalentNode;
      if (kind === 'R') {
        const sr = skills.find((x) => x.tier === 'r')!;
        node = { ...base, kind: 'faehigkeit', name: sr.name, mods: {}, skill: sr.id, minLevel: TIER_LEVEL.r, maxRank: skillRankable(sr.id) ? SKILL_RANKS : 1 };
      } else if (kind === 'A' || kind === 'B' || kind === 'C') {
        const tier = kind === 'A' ? 1 : kind === 'B' ? 2 : 3;
        const s = skills.find((x) => x.tier === tier)!;
        node = { ...base, kind: 'faehigkeit', name: s.name, mods: {}, skill: s.id, minLevel: TIER_LEVEL[tier], maxRank: skillRankable(s.id) ? SKILL_RANKS : 1 };
      } else if (kind === 'M1' || kind === 'M2') {
        const m = MASTERIES[c.id][kind === 'M1' ? 0 : 1];
        node = { ...base, kind: 'meister', name: m.name, mods: m.mods, minLevel: kind === 'M1' ? 1 : TIER_LEVEL[2], maxRank: MASTERY_RANKS };
      } else if (kind === 'N1' || kind === 'N2' || kind === 'N3') {
        const n = notables[Number(kind[1]) - 1]!;
        node = { ...base, kind: 'notable', name: n.name, mods: n.mods, minLevel: 1 };
      } else if (kind === 'schlussstein') {
        node = { ...base, kind, name: ks.name, mods: ks.mods, keystone: ks.id, minLevel: TIER_LEVEL.keystone };
      } else {
        node = { ...base, kind: 'klein', name: SMALL_NAMES[c.id], mods: c.small, minLevel: 1 };
      }
      nodes.set(id, node);
      for (const p of parents) link(id, p === '@' ? START_TALENT : `${c.id}-${p}`);
    }
  }
  // Brücken zu den Nachbarn: innen ein Knoten (Tiefe 5), außen zwei (Tiefe 13)
  TALENT_CLASSES.forEach((c, i) => {
    const n = TALENT_CLASSES[(i + 1) % TALENT_CLASSES.length]!;
    const mods = half(c.small, n.small);
    const name = HYBRID_NAMES[`${c.id}+${n.id}`] ?? HYBRID_NAMES[`${n.id}+${c.id}`] ?? 'Brücke';
    const mid = c.angle + 30;
    const inner = { id: `bruecke-${c.id}-innen`, kind: 'bruecke' as const, cls: [c.id, n.id], name: `Pfad des ${name}s`, mods, minLevel: 1, maxRank: 1, links: [], ...pos(mid, 5.6, 0) };
    nodes.set(inner.id, inner);
    link(inner.id, `${c.id}-r2`);
    link(inner.id, `${n.id}-l2`);
    const o1 = { id: `bruecke-${c.id}-aussen1`, kind: 'bruecke' as const, cls: [c.id, n.id], name: `Pfad des ${name}s`, mods, minLevel: 1, maxRank: 1, links: [], ...pos(mid - 9, 13.6, 0) };
    const o2 = { id: `bruecke-${c.id}-aussen2`, kind: 'bruecke' as const, cls: [c.id, n.id], name: `Pfad des ${name}s`, mods, minLevel: 1, maxRank: 1, links: [], ...pos(mid + 9, 13.6, 0) };
    nodes.set(o1.id, o1);
    nodes.set(o2.id, o2);
    link(o1.id, `${c.id}-n2`);
    link(o1.id, o2.id);
    link(o2.id, `${n.id}-n1`);
  });
  return [...nodes.values()];
}

export const TALENT_TREE: TalentNode[] = buildTree();
const BY_ID = new Map(TALENT_TREE.map((n) => [n.id, n]));
export const talentById = (id: string) => BY_ID.get(id);

// ---------------------------------------------------------------------------
// Punkte, Plätze, Regeln
// ---------------------------------------------------------------------------

/** Talentpunkte aus Stufen: Stufe + 1 (ein frischer Held erreicht mit Stufe 2 seine erste Fähigkeit) */
export const talentPoints = (level: number) => Math.max(0, level + 1);
/** Zusätzliche Talentpunkte: 2 je eroberter Hauptstadt, 1 je bestandener Prüfung auf der Karte */
export const BOSS_TALENT_POINTS = 2;
export const talentBudget = (level: number, bonus = 0) => talentPoints(level) + Math.max(0, bonus);

/** Punkte je Knoten (mehrstufige Knoten stehen mehrfach in der Liste) */
export function rankCounts(ids: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of ids) out.set(id, (out.get(id) ?? 0) + 1);
  return out;
}
/** Ränge der Fähigkeiten (für den Kampf) */
export function skillRanks(ids: readonly string[]): Partial<Record<SkillId, number>> {
  const out: Partial<Record<SkillId, number>> = {};
  for (const [id, n] of rankCounts(ids)) {
    const sk = BY_ID.get(id)?.skill;
    if (sk) out[sk] = n;
  }
  return out;
}
/** Schadensfaktor einer Fähigkeit aus ihrem Rang */
export const skillRankMul = (rank: number | undefined) => 1 + SKILL_RANK_BONUS * Math.max(0, (rank ?? 1) - 1);
/** Fähigkeitsplätze: 3, ab Stufe 50 vier */
export const SLOT_LEVEL4 = 50;
export const skillSlots = (level: number) => (level >= SLOT_LEVEL4 ? 4 : 3);

/** Gültige Auswahl: bekannte Knoten, ohne Start, alles mit dem Ursprung verbunden, Stufe passt, nicht zu viele Punkte */
export function sanitizeTalents(ids: readonly string[] | undefined, level: number, bonus = 0): string[] {
  const order = (ids ?? []).filter((id) => id !== START_TALENT && BY_ID.has(id) && BY_ID.get(id)!.minLevel <= level);
  // nur, was zusammenhängend am Ursprung hängt, in der gespeicherten Reihenfolge, bis die Punkte reichen;
  // weitere Ränge eines Knotens zählen erst, wenn er selbst gelernt ist
  const reach = new Set<string>([START_TALENT]);
  const out: string[] = [];
  const count = new Map<string, number>();
  const used = new Array<boolean>(order.length).fill(false);
  const budget = talentBudget(level, bonus);
  let changed = true;
  while (changed && out.length < budget) {
    changed = false;
    order.forEach((id, i) => {
      if (used[i] || out.length >= budget) return;
      const n = BY_ID.get(id)!;
      const c = count.get(id) ?? 0;
      if (c >= n.maxRank) {
        used[i] = true;
        return;
      }
      if (c > 0 || n.links.some((l) => reach.has(l))) {
        used[i] = true;
        reach.add(id);
        count.set(id, c + 1);
        out.push(id);
        changed = true;
      }
    });
  }
  return out;
}

export type CanAllocate = { ok: true; reason?: undefined } | { ok: false; reason: string };

export function canAllocate(id: string, allocated: readonly string[], level: number, bonus = 0): CanAllocate {
  const n = BY_ID.get(id);
  if (!n || n.kind === 'start') return { ok: false, reason: 'Der Ursprung ist immer aktiv.' };
  const have = allocated.filter((x) => x === id).length;
  if (have >= n.maxRank) return { ok: false, reason: n.maxRank > 1 ? `Voll ausgebaut (${n.maxRank}/${n.maxRank}).` : 'Schon gelernt.' };
  if (n.minLevel > level) return { ok: false, reason: `Ab Heldenstufe ${n.minLevel}` };
  if (allocated.length >= talentBudget(level, bonus)) return { ok: false, reason: 'Keine Talentpunkte frei – Stufen, Bosse und Prüfungen auf der Karte bringen neue.' };
  if (have > 0) return { ok: true };
  const got = new Set([START_TALENT, ...allocated]);
  if (!n.links.some((l) => got.has(l))) return { ok: false, reason: 'Nur angrenzend an gelernte Knoten.' };
  return { ok: true };
}

/** Kann der Knoten wieder weg, ohne dass der Rest den Anschluss verliert? (nur im Entwurf vor dem Übernehmen) */
export function canRemove(id: string, allocated: readonly string[]): boolean {
  if (!allocated.includes(id)) return false;
  // weitere Ränge darf man immer zurücknehmen
  if (allocated.filter((x) => x === id).length > 1) return true;
  const rest = allocated.filter((x) => x !== id);
  const reach = new Set([START_TALENT]);
  const queue = [START_TALENT];
  const set = new Set(rest);
  while (queue.length) {
    const cur = queue.shift()!;
    for (const l of BY_ID.get(cur)!.links) {
      if (!set.has(l) || reach.has(l)) continue;
      reach.add(l);
      queue.push(l);
    }
  }
  return rest.every((x) => reach.has(x));
}

/** Kosten fürs Neuverteilen: 10 Denare je gelerntem Knoten (das erste Mal kostenlos) */
export const respecCost = (allocated: number, resets: number) => (resets === 0 ? 0 : allocated * 10);

export function sumMods(ids: readonly string[]): Required<Mods> {
  const out = Object.fromEntries(MOD_KEYS.map((k) => [k, 0])) as Required<Mods>;
  for (const id of ids) {
    const n = BY_ID.get(id);
    if (!n) continue;
    for (const k of MOD_KEYS) out[k] += n.mods[k] ?? 0;
  }
  for (const k of MOD_KEYS) out[k] = Math.round(out[k] * 1000) / 1000;
  return out;
}

export const unlockedSkills = (ids: readonly string[]) => [...new Set(ids)].map((id) => BY_ID.get(id)?.skill).filter((s): s is SkillId => !!s);
export const activeKeystones = (ids: readonly string[]) => [...new Set(ids)].map((id) => BY_ID.get(id)?.keystone).filter((s): s is KeystoneId => !!s);

/**
 * Kürzester Weg zu einem Knoten über noch nicht gelernte Knoten (für „Weg planen“): Liste der Knoten in Lernreihenfolge
 * (ohne die schon gelernten), oder null, wenn er nicht erreichbar ist. Knoten über der Heldenstufe sind gesperrt.
 */
export function pathTo(id: string, allocated: readonly string[], level: number): string[] | null {
  const target = BY_ID.get(id);
  if (!target || target.minLevel > level) return null;
  const got = new Set([START_TALENT, ...allocated]);
  if (got.has(id)) return [];
  const prev = new Map<string, string>();
  const queue = [...got];
  for (const g of got) prev.set(g, '');
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === id) break;
    for (const l of BY_ID.get(cur)!.links) {
      if (prev.has(l)) continue;
      const n = BY_ID.get(l)!;
      if (n.minLevel > level) continue;
      prev.set(l, cur);
      queue.push(l);
    }
  }
  if (!prev.has(id)) return null;
  const out: string[] = [];
  for (let c = id; c && !got.has(c); c = prev.get(c)!) out.unshift(c);
  return out;
}

/** Ausgerüstete Fähigkeiten: nur freigeschaltete, ohne Doppel, höchstens so viele wie Plätze */
export function sanitizeSkills(skills: readonly string[] | undefined, talents: readonly string[], level: number): SkillId[] {
  const have = new Set(unlockedSkills(talents));
  return [...new Set(skills ?? [])].filter((s): s is SkillId => have.has(s as SkillId)).slice(0, skillSlots(level));
}

/** Kampfklasse aus den gelernten Knoten: stärkste Richtung, bei zwei starken Nachbarn eine Mischklasse */
export function combatClass(ids: readonly string[]): { name: string; main: TalentClassId | null; second: TalentClassId | null; counts: Record<TalentClassId, number> } {
  const counts = Object.fromEntries(TALENT_CLASSES.map((c) => [c.id, 0])) as Record<TalentClassId, number>;
  for (const id of ids) {
    const n = BY_ID.get(id);
    if (!n) continue;
    for (const c of n.cls) counts[c] += n.cls.length === 2 ? 0.5 : 1;
  }
  const sorted = [...TALENT_CLASSES].sort((a, b) => counts[b.id] - counts[a.id]);
  const [a, b] = [sorted[0]!, sorted[1]!];
  if (counts[a.id] < 3) return { name: 'Abenteurer', main: null, second: null, counts };
  if (counts[b.id] >= 6 && counts[b.id] >= counts[a.id] * 0.6) {
    const hybrid = HYBRID_NAMES[`${a.id}+${b.id}`] ?? HYBRID_NAMES[`${b.id}+${a.id}`];
    return { name: hybrid ?? `${a.name} / ${b.name}`, main: a.id, second: b.id, counts };
  }
  return { name: a.name, main: a.id, second: null, counts };
}

// ---------------------------------------------------------------------------
// Kampf-Ausstattung
// ---------------------------------------------------------------------------

export interface Kit {
  /** Krit-Chance, Krit-Schaden, Ausweichen, Lebensraub, Fähigkeitsschaden, Magieresistenz, Tempo, Abklingzeit (Angriff/Verteidigung/Leben stecken schon in den Werten) */
  crit: number;
  critDmg: number;
  dodge: number;
  leech: number;
  skill: number;
  res: number;
  haste: number;
  cdr: number;
  pen: number;
  stun: number;
  block: number;
  /** Sekunden zwischen zwei Waffenangriffen (ohne Tempo-Bonus) */
  interval: number;
  skills: SkillId[];
  keystones: KeystoneId[];
  /** Ränge der Fähigkeiten (fehlt = Rang 1) */
  ranks?: Partial<Record<SkillId, number>>;
}

/** Standard-Angriffsabstand (Sekunden) – Waffenschaden ist auf diesen Takt bezogen */
export const BASE_INTERVAL = 1.5;

export function kitFor(talents: readonly string[], skills: readonly SkillId[], extra: Mods = {}, interval = BASE_INTERVAL): Kit {
  const m = sumMods(talents);
  const g = (k: ModKey) => m[k] + (extra[k] ?? 0);
  return {
    crit: g('crit'),
    critDmg: g('critDmg'),
    dodge: Math.min(0.4, g('dodge')),
    leech: g('leech'),
    skill: g('skill'),
    res: Math.min(0.75, g('res')),
    haste: Math.min(0.5, g('haste')),
    cdr: Math.min(0.4, g('cdr')),
    pen: Math.min(0.6, g('pen')),
    stun: Math.min(0.4, g('stun')),
    block: Math.min(0.5, g('block')),
    interval,
    skills: [...skills],
    keystones: activeKeystones(talents),
    ranks: skillRanks(talents),
  };
}

/** Werte-Bonus (Angriff/Verteidigung/Leben) aus dem Baum */
export function talentStatBonus(talents: readonly string[]): { atk: number; def: number; hp: number } {
  const m = sumMods(talents);
  return { atk: m.atk, def: m.def, hp: m.hp };
}

/**
 * Typischer Ausbau für das Gegner-Soll: Mittel der sechs reinen Wege (Zweig in Baumreihenfolge, danach die Brücke und
 * der Nachbarzweig). Nur Angriff/Verteidigung/Leben fließen ins Soll – Krits, Ausweichen und Fähigkeiten sind der Vorsprung.
 */
/** Reiner Weg einer Klasse: eigener Zweig in Baumreihenfolge, dann die innere Brücke und der Nachbarzweig */
export function classPath(cls: TalentClassId): string[] {
  const i = TALENT_CLASSES.findIndex((c) => c.id === cls);
  const n = TALENT_CLASSES[(i + 1) % TALENT_CLASSES.length]!;
  return [...BRANCH.map(([k]) => `${cls}-${k}`), `bruecke-${cls}-innen`, ...BRANCH.map(([k]) => `${n.id}-${k}`)];
}

/** Typischer Ausbau einer Klasse für eine Stufe: Weg so weit die Punkte und Mindeststufen reichen, Fähigkeiten in den Plätzen */
export function typicalBuild(cls: TalentClassId, level: number): { talents: string[]; skills: SkillId[] } {
  const talents = sanitizeTalents(classPath(cls), level);
  // eigene Klasse zuerst, dann nach Rang (Reaktion zuletzt)
  const rank = (id: SkillId) => {
    const sk = skillById(id)!;
    return (sk.cls === cls ? 0 : 10) + (sk.tier === 'r' ? 4 : sk.tier);
  };
  return { talents, skills: [...unlockedSkills(talents)].sort((a, b) => rank(a) - rank(b)).slice(0, skillSlots(level)) };
}

export function typicalBonus(points: number): { atk: number; def: number; hp: number } {
  const acc = { atk: 0, def: 0, hp: 0 };
  TALENT_CLASSES.forEach((c) => {
    const path = classPath(c.id).slice(0, Math.max(0, points));
    const b = talentStatBonus(path);
    acc.atk += b.atk / TALENT_CLASSES.length;
    acc.def += b.def / TALENT_CLASSES.length;
    acc.hp += b.hp / TALENT_CLASSES.length;
  });
  return acc;
}
