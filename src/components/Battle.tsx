// Nach Training/Mahlzeit: Bilanz mit neu verdienten Aktionspunkten.
// Auf der Weltkarte: Kampfszene gegen Gegnertrupps, Elite-Gegner und Bosse (Belagerung).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Map as MapIcon, Swords, Zap, Coins, Flame, Hammer, Flag, ChevronRight, Lightbulb, Sparkles } from 'lucide-react';
import { BOSS_STAGES, type FightAnalysis, type FightResult } from '@/domain/combat';
import { SKILL_ICON } from './rpg/talentIcons';
import { matText } from '@/domain/forge';
import { Button, cn, fmt } from './ui';
import { useBattle, type BattleScene as Scene } from '@/stores/battle';
import { useGame, useBodyType } from '@/hooks/game';
import { useSettings } from '@/hooks/data';
import { useReducedMotion } from '@/hooks/motion';
import { db } from '@/data/db';
import { toast } from '@/stores/ui';
import { today } from '@/domain/dates';
import { bossRewards } from '@/domain/appearance';
import { traitAvailable } from '@/pages/game/LookEditor';
import { RARITIES, itemById, itemRarity } from '@/domain/equipment';
import { CAMPAIGN } from '@/domain/rpg';
import { BossFigure, HeroFigure, HeroPortrait, ItemIcon } from './rpg/Visuals';
import { initWorld } from '@/data/worldRepo';
import { sfx } from '@/audio/sfx';
import { ChestStage } from './ChestScene';
import { RecipeFound } from './rpg/RecipeFound';
import { retreatSiege } from '@/data/worldRepo';

const ACK_KEY = 'apAck';

/** Startet die Welt (Übernahme alter Spielstände) und zeigt nach Training/Mahlzeit die neu verdienten AP. */
export function BattleWatcher() {
  const game = useGame();
  const { hero } = useSettings();
  const pending = useBattle((s) => s.pending);
  const [tick, setTick] = useState(0);
  const busy = useRef(false);
  const init = useRef(false);

  useEffect(() => {
    if (!game || init.current) return;
    init.current = true;
    void initWorld(game);
  }, [game]);

  useEffect(() => {
    if (!pending || !game || busy.current) return;
    const now = game.world.apToday;
    if (pending.seenAp != null && now === pending.seenAp && Date.now() - pending.at < 2500) {
      const t = setTimeout(() => setTick((x) => x + 1), 200);
      return () => clearTimeout(t);
    }
    busy.current = true;
    const { open, clearPending } = useBattle.getState();
    void (async () => {
      const d = today();
      const row = (await db.settings.get(ACK_KEY))?.value as { date: string; ap: number } | undefined;
      const before = row?.date === d ? row.ap : pending.seenAp ?? 0;
      await db.settings.put({ key: ACK_KEY, value: { date: d, ap: now } });
      const gained = Math.max(0, now - before);
      if (pending.reason === 'meal' && !gained) {
        clearPending();
        toast(`${pending.title}`, 'success');
        return;
      }
      if (!hero) return clearPending();
      open({ kind: 'summary', request: pending, ap: gained, balance: game.world.ap });
    })().finally(() => {
      busy.current = false;
    });
  }, [pending, game, hero, tick]);
  return null;
}

export function BattleHost() {
  const scene = useBattle((s) => s.scene);
  if (!scene) return null;
  if (scene.kind === 'chest') return <ChestStage key={scene.id} scene={scene} />;
  return scene.kind === 'summary' ? <Summary key={scene.id} scene={scene} /> : <FightStage key={scene.id} scene={scene} />;
}

function Summary({ scene }: { scene: Extract<Scene, { kind: 'summary' }> }) {
  const close = useBattle((s) => s.close);
  const nav = useNavigate();
  const { request } = scene;
  useEffect(() => {
    if (scene.ap > 0) sfx('ap');
  }, [scene.ap]);
  return (
    <div className="fixed inset-0 z-[75] flex items-end bg-black/60 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label="Bilanz" data-testid="battle">
      <div className="battle-result w-full rounded-t-3xl border-t border-gold/40 bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 shadow-2xl sm:max-w-md sm:rounded-3xl" data-testid="battle-result">
        <div className="text-[11px] uppercase tracking-[0.2em] text-gold">{request.reason === 'workout' ? 'Training beendet' : 'Mahlzeit abgeschlossen'}</div>
        <h2 className="font-brand text-xl font-bold">{request.title}</h2>
        {request.lines && request.lines.length > 0 && (
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm" data-testid="battle-summary">
            {request.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-gold/10 p-3 ring-1 ring-gold/30">
          <Zap className="h-8 w-8 shrink-0 text-gold" />
          <div>
            <div className="font-brand text-2xl font-bold tabular-nums" data-testid="battle-ap">
              +{scene.ap} Aktionspunkte
            </div>
            <div className="text-xs text-muted">Vorrat jetzt {scene.balance} – damit reist und kämpfst du auf der Weltkarte.</div>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={close}>
            Weiter
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              close();
              nav('/karte');
            }}
          >
            <MapIcon className="h-4 w-4" /> Zur Karte
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kampfszene
// ---------------------------------------------------------------------------

/** Zeitraffer: 1 s Kampfzeit = 1/3 s Anzeige; Mindestabstand zwischen zwei Treffern */
const SPEED = 3;
const MIN_GAP_MS = 110;

function FightStage({ scene }: { scene: Extract<Scene, { kind: 'fight' }> }) {
  const close = useBattle((s) => s.close);
  const reduced = useReducedMotion();
  const { hero } = useSettings();
  const body = useBodyType();
  const game = useGame();
  const nav = useNavigate();
  const o = scene.outcome;
  const blows = o.result.blows;
  const [step, setStep] = useState(reduced ? blows.length : -1);
  const [retreat, setRetreat] = useState<{ apBack: number; hpAfter: number; hpMax: number } | null>(null);
  const done = step >= blows.length;
  useEffect(() => {
    if (done || retreat) return;
    const gap = step < 0 ? 900 : Math.max(MIN_GAP_MS, (((blows[step + 1]?.t ?? (blows[step]?.t ?? 0) + 1) - (blows[step]?.t ?? 0)) / SPEED) * 1000);
    const t = setTimeout(() => setStep((s) => s + 1), gap);
    const b = blows[step];
    if (b?.by === 'hero' && b.dmg > 0) {
      navigator.vibrate?.(30);
      if (!b.kind) sfx('swing');
      sfx('hit', b.dmg >= o.foe.hp * 0.2);
    } else if (b?.by === 'hero' && b.heal) sfx('ap');
    else if (b?.by === 'foe' && b.dmg > 0) sfx('hurt');
    return () => clearTimeout(t);
  }, [step, done, retreat, blows, o.foe.hp]);
  const won = o.foe.kind === 'boss' ? !!o.killed : o.result.won;
  useEffect(() => {
    if (!done) return;
    sfx(won ? 'victory' : 'defeat');
    const t = window.setTimeout(() => {
      if (o.denare > 0) sfx('coins', Math.min(10, 2 + o.denare / 10));
      if (o.loot.length) sfx('item', o.loot.map(itemRarity).sort((a, b) => RARITIES.indexOf(b) - RARITIES.indexOf(a))[0]);
    }, 700);
    return () => window.clearTimeout(t);
  }, [done, won, o.denare, o.loot]);
  const cur = step >= 0 ? blows[Math.min(step, blows.length - 1)] : undefined;
  const foeHp = retreat ? retreat.hpAfter : done ? o.result.foeHpEnd + (o.healed ?? 0) : cur ? cur.foeHp : o.result.foeHpStart;
  const heroHp = done ? o.result.heroHpEnd : cur ? cur.heroHp : o.hero.hp;
  const maxFoe = o.bossHpMax ?? o.foe.hp;
  const isBoss = o.foe.kind === 'boss';
  const boss = isBoss ? CAMPAIGN.find((b) => b.name === o.foe.name) : undefined;
  const rewards = useMemo(() => (boss && o.killed ? bossRewards(boss.id, traitAvailable) : []), [boss, o.killed]);
  const blow = !done && cur && step >= 0 ? cur : null;
  const simT = done ? o.result.duration ?? 0 : cur && step >= 0 ? cur.t ?? 0 : 0;
  const skillsUsed = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of blows) if (b.skill && (b.by === 'hero' || b.skill === 'Unbeugsam' || b.skill === 'Göttlicher Schild')) m.set(b.skill, (m.get(b.skill) ?? 0) + 1);
    return [...m.entries()];
  }, [blows]);

  const verdict = isBoss ? (o.killed ? `${o.foe.name} ist gefallen!` : 'Belagerung fortgesetzt') : o.result.won ? 'Sieg!' : 'Rückzug';
  return (
    <div className="battle fixed inset-0 z-[75] flex flex-col overflow-hidden text-white" role="dialog" aria-modal="true" aria-label={`Kampf gegen ${o.foe.name}`} data-testid="battle">
      <div className="battle-bg absolute inset-0" aria-hidden />
      <div className="relative z-10 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="text-[11px] uppercase tracking-[0.2em] text-gold">
          {o.regionName} · {isBoss ? 'Belagerung' : o.foe.kind === 'elite' ? 'Elite' : 'Gegnertrupp'}
        </div>
        <div className="font-brand text-2xl font-bold" data-testid="battle-boss">
          {o.foe.name}
        </div>
        <Bar value={foeHp} max={maxFoe} color="bg-danger" label={`Lebenspunkte ${o.foe.name}`} ticks={isBoss ? BOSS_STAGES.map((st) => st.at) : undefined} />
        <div className="mt-1 flex justify-between text-xs text-white/70">
          <span className="tabular-nums" data-testid="battle-hp">
            {fmt(foeHp)} / {fmt(maxFoe)} LP
          </span>
          {isBoss && o.siegeAt && !o.killed && !done && !retreat && (
            <button
              className="rounded-full bg-black/40 px-2 py-0.5 text-white ring-1 ring-white/30"
              data-testid="siege-retreat"
              onClick={async () => {
                const so = o.result.foeHpStart - (cur && step >= 0 ? cur.foeHp : o.result.foeHpStart);
                try {
                  const r = await retreatSiege(o.siegeAt!, so);
                  setRetreat(r);
                  sfx('ap');
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }}
            >
              <Flag className="mr-1 inline h-3 w-3" />
              Rückzug · AP zurück
            </button>
          )}
          {!done && !retreat && (
            <button className="underline-offset-2 hover:underline" onClick={() => setStep(blows.length)}>
              Überspringen
            </button>
          )}
        </div>
        <Timeline now={simT} total={o.result.duration ?? 0} skills={o.result.skills ?? []} />
      </div>

      <div className="relative z-10 flex flex-1 items-end justify-between px-4 pb-[16vh]">
        <div className={cn('relative z-10 w-[36%] max-w-[200px]', step < 0 && !reduced && 'battle-enter-left', blow?.by === 'hero' && 'battle-lunge', blow?.by === 'foe' && 'battle-hit')} key={`h${step}`}>
          {body ? (
            <HeroFigure bodyType={body.id} width={Math.min(200, typeof window !== 'undefined' ? window.innerWidth * 0.36 : 150)} />
          ) : hero ? (
            <HeroPortrait classId={hero.classId} rankLevel={game?.rank.rank.level ?? 1} crest={hero.color} size={140} />
          ) : null}
          <div className="mt-1">
            <Bar value={heroHp} max={o.hero.hp} color="bg-accent" label="Deine Lebenspunkte" small />
          </div>
          {blow?.by === 'foe' && (
            <div key={`e${step}`} className="dmg-float absolute left-1/2 top-[10%] -translate-x-1/2 whitespace-nowrap text-center font-brand font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]" data-testid="battle-foe-blow">
              {blow.dodged ? <span className="text-xl text-white">Ausgewichen!</span> : blow.stun ? null : <span className="text-2xl text-danger">−{fmt(blow.dmg)}</span>}
              {blow.skill && <div className="text-xs uppercase tracking-widest text-gold">{blow.skill}</div>}
            </div>
          )}
          {blow?.heal ? (
            <div key={`heal${step}`} className="dmg-float absolute left-1/2 top-[30%] -translate-x-1/2 whitespace-nowrap font-brand text-xl font-bold text-[#7ee08a] drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              +{fmt(blow.heal)}
            </div>
          ) : null}
        </div>
        <div className="relative w-[46%] max-w-[256px]">
          <div key={`f${step}`} className={cn('relative', step < 0 && !reduced && 'battle-enter-right', blow?.by === 'hero' && 'battle-hit', done && (isBoss ? o.killed : o.result.won) && 'battle-defeat')}>
            <BossFigure boss={boss ?? { id: `foe-${o.foe.kind}`, name: o.foe.name }} idle={!blow} />
          </div>
          {blow?.by === 'hero' && blow.dmg > 0 && !blow.kind && <div className="battle-slash pointer-events-none absolute inset-0" aria-hidden />}
          {blow?.by === 'hero' && blow.dmg > 0 && (
            <div
              key={`d${step}`}
              className={cn('dmg-float absolute left-1/2 top-[8%] -translate-x-1/2 whitespace-nowrap text-center font-brand font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]', blow.kind ? 'text-2xl text-[#b58cff]' : blow.crit ? 'text-4xl text-[#ffcf4a]' : blow.type === 'magie' ? 'text-3xl text-[#8fc2ff]' : 'text-3xl text-gold')}
              data-testid="battle-damage"
            >
              −{fmt(blow.dmg)}
              {blow.skill && <div className="text-xs uppercase tracking-widest text-white" data-testid="battle-skill">{blow.skill}</div>}
              {blow.crit && <div className="text-center text-xs uppercase tracking-widest">Kritisch!</div>}
            </div>
          )}
          {blow?.by === 'hero' && !blow.dmg && blow.skill && (
            <div key={`sk${step}`} className="dmg-float absolute left-1/2 top-[8%] -translate-x-1/2 whitespace-nowrap font-brand text-sm font-bold uppercase tracking-widest text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]" data-testid="battle-skill">
              {blow.skill}
            </div>
          )}
          {blow?.by === 'foe' && (blow.stun || blow.reflect) ? (
            <div key={`stun${step}`} className="dmg-float absolute left-1/2 top-[8%] -translate-x-1/2 whitespace-nowrap text-center font-brand font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              {blow.stun && <span className="text-xl text-[#8fd3ff]">Betäubt!</span>}
              {blow.reflect ? <span className="text-2xl text-gold">−{fmt(blow.reflect)}</span> : null}
              {blow.reflect ? <div className="text-xs uppercase tracking-widest text-white">Vergeltung</div> : null}
            </div>
          ) : null}
        </div>
      </div>

      {retreat && (
        <div className="battle-result absolute inset-x-0 bottom-0 z-20 rounded-t-3xl border-t border-gold/40 bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-fg shadow-2xl" data-testid="battle-retreat">
          <h2 className="font-brand text-2xl font-bold" data-testid="fight-verdict">
            Rückzug
          </h2>
          <p className="mt-1 text-sm">
            {retreat.apBack} AP zurück. {o.foe.name} erholt sich bis zum nächsten Checkpoint: <b>{Math.round((retreat.hpAfter / retreat.hpMax) * 100)} %</b> ({fmt(retreat.hpAfter)} / {fmt(retreat.hpMax)} LP).
          </p>
          <p className="mt-1 text-xs text-muted">Du kannst heute noch einmal angreifen – trainiere vorher für den Kampfgeist oder verteile Talentpunkte.</p>
          <Button className="mt-4 w-full" onClick={close}>
            Zur Karte
          </Button>
        </div>
      )}

      {done && !retreat && (
        <div className="battle-result absolute inset-x-0 bottom-0 z-20 max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-gold/40 bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-fg shadow-2xl" data-testid="battle-result">
          <h2 className={cn('font-brand text-2xl font-bold', (isBoss ? o.killed : o.result.won) ? 'text-gold' : 'text-fg')} data-testid="fight-verdict">
            {verdict}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="flex items-center gap-1">
              <Swords className="h-4 w-4 text-gold" /> {fmt(o.result.dealt)} Schaden
            </span>
            {o.engines?.length ? (
              <span className="flex items-center gap-1" data-testid="battle-engines">
                <Hammer className="h-4 w-4 text-gold" /> {o.engines.join(' · ')}
              </span>
            ) : null}
            {skillsUsed.length > 0 && (
              <span className="flex items-center gap-1" data-testid="battle-skills">
                <Sparkles className="h-4 w-4 text-gold" /> {skillsUsed.map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(' · ')}
              </span>
            )}
            {o.kampfgeist && (
              <span className="flex items-center gap-1 text-gold">
                <Flame className="h-4 w-4" /> Kampfgeist +15 %
              </span>
            )}
            {o.denare > 0 && (
              <span className="flex items-center gap-1">
                <Coins className="h-4 w-4 text-gold" /> +{o.denare} Denare
              </span>
            )}
            {o.mats && matText(o.mats) && (
              <span className="flex items-center gap-1" data-testid="battle-mats">
                <Hammer className="h-4 w-4 text-gold" /> {matText(o.mats)}
              </span>
            )}
          </div>
          {isBoss && !o.killed && <p className="mt-1 text-sm text-muted">Noch {fmt(o.result.foeHpEnd)} LP. Dein Schaden bleibt – der Boss heilt nicht. Ein Angriff pro Tag, morgen geht die Belagerung weiter.</p>}
          {o.stages && o.stages.length > 0 && (
            <div className="mt-2 space-y-1" data-testid="battle-stages">
              {o.stages.map((st) => (
                <p key={st} className="flex items-center gap-1.5 text-sm font-semibold text-gold">
                  <Flag className="h-4 w-4" /> Etappe erreicht: {st}
                </p>
              ))}
            </div>
          )}
          {o.healed ? (
            <p className="mt-1 text-xs text-danger" data-testid="battle-healed">
              Dein Held ist gefallen – {o.foe.name} erholt sich bis zum nächsten Checkpoint (+{fmt(o.healed)} LP).
            </p>
          ) : null}
          {o.recipe && <RecipeFound id={o.recipe} />}
          {o.consolation && <p className="mt-1 text-xs text-muted" data-testid="battle-consolation">Lehrgeld: Etwas Material und ein Teil der Denare bleiben dir trotz Rückzug.</p>}
          {o.analysis && (
            <Analysis
              a={o.analysis}
              onGo={(to) => {
                close();
                nav(to);
              }}
            />
          )}
          {rewards.length > 0 && (
            <p className="mt-1 text-sm text-gold" data-testid="battle-rewards">
              Freigeschaltet: {rewards.join(' · ')}
            </p>
          )}
          {o.loot.length > 0 && (
            <div className="mt-3" data-testid="battle-loot">
              <div className="text-xs font-semibold uppercase tracking-wide text-gold">Beute{o.pity ? ' · Glück des Tapferen' : ''}</div>
              <div className="mt-1 flex flex-wrap justify-center gap-2">
                {o.loot.map((id) => {
                  const def = itemById(id);
                  return def ? (
                    <div key={id} className="flex w-20 flex-col items-center gap-0.5">
                      <ItemIcon item={def} rarity="rare" size={52} />
                      <span className="text-center text-[10px] leading-tight">{def.name}</span>
                    </div>
                  ) : null;
                })}
              </div>
            </div>
          )}
          <Button className="mt-4 w-full" onClick={close}>
            Weiter
          </Button>
        </div>
      )}
    </div>
  );
}

function Bar({ value, max, color, label, small, ticks }: { value: number; max: number; color: string; label: string; small?: boolean; ticks?: readonly number[] }) {
  const pct = `${Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100))}%`;
  return (
    <div className={cn('relative mt-2 w-full overflow-hidden rounded-full bg-white/15 ring-1 ring-white/20', small ? 'h-2' : 'h-3.5')} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="absolute inset-y-0 left-0 rounded-full bg-white/70 transition-[width] delay-300 duration-700 ease-out" style={{ width: pct }} />
      <div className={cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-out', color)} style={{ width: pct }} />
      {ticks?.map((t) => (
        <div key={t} className="absolute inset-y-0 w-0.5 bg-gold shadow-[0_0_4px_rgba(255,200,80,0.9)]" style={{ left: `${t * 100}%` }} title={`Etappe ${Math.round(t * 100)} %`} data-testid="stage-tick" />
      ))}
    </div>
  );
}

/** Kampf-Analyse: Werte im Vergleich zum Soll der Region und konkrete nächste Schritte */
function Analysis({ a, onGo }: { a: FightAnalysis; onGo: (to: string) => void }) {
  const rows: [string, number, number][] = [
    ['Angriff', a.ratio.atk, a.recommended.atk],
    ['Verteidigung', a.ratio.def, a.recommended.def],
    ['Leben', a.ratio.hp, a.recommended.hp],
  ];
  return (
    <div className="mt-3 rounded-2xl border p-3" data-testid="battle-analysis">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gold">
        <Lightbulb className="h-4 w-4" /> Woran lag es?
      </div>
      <div className="space-y-1.5">
        {rows.map(([label, r, rec]) => (
          <div key={label} className="flex items-center gap-2 text-xs">
            <span className="w-24 shrink-0">{label}</span>
            <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-fg/10">
              <div className={cn('absolute inset-y-0 left-0 rounded-full', r >= 1 ? 'bg-accent' : r >= 0.9 ? 'bg-gold' : 'bg-danger')} style={{ width: `${Math.min(100, r * 100)}%` }} />
            </div>
            <span className="w-24 shrink-0 text-right tabular-nums text-muted">
              {Math.round(r * 100)} % <span className="text-[10px]">(Soll {fmt(rec)})</span>
            </span>
          </div>
        ))}
      </div>
      {a.tips.length > 0 && (
        <ul className="mt-3 space-y-1.5" data-testid="battle-tips">
          {a.tips.map((t) => (
            <li key={t.id}>
              {t.to ? (
                <button className="flex w-full items-center gap-2 rounded-lg bg-fg/[0.04] px-2 py-1.5 text-left text-xs hover:bg-fg/[0.08]" onClick={() => onGo(t.to!)} data-testid={`tip-${t.id}`}>
                  <span className="flex-1">{t.text}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                </button>
              ) : (
                <p className="px-2 py-1 text-xs text-muted">{t.text}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Zeitleiste im Zeitraffer: verstrichene Kampfzeit und Abklingbalken der ausgerüsteten Fähigkeiten */
function Timeline({ now, total, skills }: { now: number; total: number; skills: NonNullable<FightResult['skills']> }) {
  if (!total) return null;
  return (
    <div className="mt-2 space-y-1.5" data-testid="battle-timeline">
      <div className="flex items-center gap-2 text-[10px] text-white/70">
        <span className="tabular-nums" data-testid="battle-time">
          {now.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s
        </span>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
          <div className="h-full bg-white/60 transition-[width] duration-150" style={{ width: `${Math.min(100, (now / total) * 100)}%` }} />
        </div>
        <span>Zeitraffer ×{SPEED}</span>
      </div>
      {skills.length > 0 && (
        <div className="flex gap-1.5" data-testid="skill-bars">
          {skills.map((sk) => {
            const prev = [...sk.casts].reverse().find((c) => c <= now);
            const nextCast = sk.casts.find((c) => c > now);
            const from = prev ?? 0;
            const to = nextCast ?? from + sk.cd;
            const fill = prev == null && nextCast == null ? 0 : Math.max(0, Math.min(1, (now - from) / Math.max(0.1, to - from)));
            const fresh = prev != null && now - prev < 0.6;
            const I = SKILL_ICON[sk.id];
            return (
              <div key={sk.id} className={cn('flex min-w-0 flex-1 items-center gap-1 rounded-lg bg-black/40 px-1.5 py-1', fresh && 'ring-1 ring-gold')} title={`${sk.name} · alle ${sk.cd.toLocaleString('de-DE')} s`}>
                <I className={cn('h-3.5 w-3.5 shrink-0', fresh ? 'text-gold' : 'text-white/80')} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[9px] leading-tight text-white/80">{sk.name}</div>
                  <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/15">
                    <div className={cn('h-full', fresh ? 'bg-gold' : 'bg-sky-300/80')} style={{ width: `${fresh ? 100 : fill * 100}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
