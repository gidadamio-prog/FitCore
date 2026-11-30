import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { showChest, showFight } from '@/stores/battle';
import { analyseDefeat, foeFor, referenceBuild, referenceHero, simulateFight, stagesCrossed } from '@/domain/combat';
import { armorItemId } from '@/domain/armor';
import { renderSfx } from '@/audio/sfx';
import { ALL_THEMES, renderTheme } from '@/audio/music';
import { HeroFigure, type WornArmor } from '@/components/rpg/Visuals';
import { BODY_TYPES, type BodyTypeId } from '@/domain/bodyType';
import { weaponById } from '@/domain/weapons';

/** Prüfansicht: alle Grundkörper mit einer Ausrüstung (…/#/vorschau?main=waffe-schwert-03&off=waffe-schild-05&set=12). */
export function Vorschau() {
  const [q] = useSearchParams();
  const set = q.get('set');
  const idx = set == null ? null : Number(set);
  const armor: WornArmor = { head: q.get('kopf') === '1' ? idx : null, chest: idx, hands: idx, legs: idx, feet: idx, main: q.get('main'), off: q.get('off') };
  const title = [armor.main, armor.off].map((id) => weaponById(id)?.name).filter(Boolean).join(' + ');
  const chest = q.get('truhe');
  const kampf = q.get('kampf');
  useEffect(() => {
    // Prüfhilfe: Ton offline rendern (Pegel-Test)
    (window as unknown as Record<string, unknown>).__fitcoreAudioTest = { renderSfx, renderTheme, ALL_THEMES };
    if (chest) showChest(DEMO_CHEST[chest] ?? DEMO_CHEST['1']!, 'Truhe am Wegrand', 'Arvernerhöhen');
    if (kampf) showFight(demoFight(kampf));
  }, [chest, kampf]);
  return (
    <div className="space-y-2" data-testid="vorschau">
      <div className="text-sm font-semibold">{title || 'Ohne Waffe'}</div>
      <div className="grid grid-cols-4 gap-1">
        {BODY_TYPES.map((b) => (
          <div key={b.id} className="flex flex-col items-center rounded-lg bg-fg/[0.04]">
            <HeroFigure bodyType={b.id as BodyTypeId} armor={armor} look={{}} width={88} />
            <span className="text-[9px] text-muted">{b.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Beispiel-Beute für die Truhen-Vorschau (…/#/vorschau?truhe=1|2|3) */
const DEMO_CHEST: Record<string, Parameters<typeof showChest>[0]> = {
  '1': { loot: [armorItemId(12, 'chest'), 'waffe-schwert-04'], denare: 46, mats: { eisen: 3, silber: 1 }, pity: false },
  '2': { loot: [], denare: 30, mats: { eisen: 2 } },
  '3': { loot: [armorItemId(31, 'head'), 'waffe-boss-01', armorItemId(25, 'legs')], denare: 120, mats: { eisen: 4, silber: 2, gold: 1 }, pity: true, recipe: 'rezept-crit' },
};

/** Beispiel-Kämpfe für die Vorschau (…/#/vorschau?kampf=niederlage|etappe|faehigkeiten) */
function demoFight(kind: string): Parameters<typeof showFight>[0] {
  if (kind === 'faehigkeiten') {
    // Magier (Feuerball, Frostnova, Meteor) gegen die Elite in Sobeks Delta
    const hero = referenceBuild(6, 'magier', 1.1);
    const foe = foeFor('sobekdelta', 'elite', 'Priester des Sobek');
    let result = simulateFight(hero, foe, 'demo-f0');
    for (let i = 1; !result.won && i < 50; i++) result = simulateFight(hero, foe, `demo-f${i}`);
    return { foe, hero, result, loot: [], denare: 48, mats: { eisen: 2, silber: 1 }, kampfgeist: true, regionName: 'Sobeks Delta', recipe: 'rezept-skill' };
  }
  if (kind === 'etappe') {
    const foe = foeFor('arverner', 'hauptstadt', 'Vercingetorix');
    const hero = { atk: 400, def: 400, hp: 4000 };
    const left = Math.round(foe.hp * 0.8);
    const result = simulateFight(hero, foe, 'demo-etappe', { foeHp: left });
    const stages = stagesCrossed(left / foe.hp, result.foeHpEnd / foe.hp);
    return { foe, hero, result, loot: [], denare: stages.length * 40, mats: { eisen: 1, silber: stages.length }, kampfgeist: true, regionName: 'Arvernerhöhen', bossHpMax: foe.hp, killed: false, stages: stages.map((st) => `${st.name} (${Math.round(st.at * 100)} %)`) };
  }
  const ref = referenceHero(4);
  const hero = { atk: Math.round(ref.atk * 0.75), def: Math.round(ref.def * 0.8), hp: Math.round(ref.hp * 0.85) };
  const foe = foeFor('drachenberge', 'elite', 'Bergtroll-Hauptmann');
  let result = simulateFight(hero, foe, 'demo-0');
  for (let i = 1; result.won && i < 50; i++) result = simulateFight(hero, foe, `demo-${i}`);
  const analysis = analyseDefeat({ hero, regionIdx: 4, level: 8, kampfgeist: false, form: result.form, noWeapon: false, emptyArmorSlots: 1, canForge: true, freePoints: 6 });
  return { foe, hero, result, loot: [], denare: 6, mats: { eisen: 1, silber: 1 }, kampfgeist: false, regionName: 'Drachenberge', consolation: true, analysis };
}
