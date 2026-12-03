// Kompanie: Söldner anwerben und ausrüsten, Expeditionen schicken, Werkstatt für Belagerungsgeräte
import { useEffect, useMemo, useState } from 'react';
import { ArrowUpCircle, Clock, Coins, Compass, Hammer, Swords, UserPlus, X, Zap } from 'lucide-react';
import { Badge, Button, Card, CardTitle, cn, fmt } from '@/components/ui';
import { useSettings } from '@/hooks/data';
import type { GameState } from '@/domain/gamification';
import { denare } from '@/domain/rpg';
import { addMats, matBalance, type Mats } from '@/domain/forge';
import { REGIONS, replayWorld } from '@/domain/world';
import { gearExtra } from '@/domain/gear';
import { inventory, normalizeLoadout } from '@/domain/equipment';
import {
  COMPANY_MAX,
  ENGINES,
  ENGINE_STOCK_MAX,
  EXPEDITION_HOURS,
  MERC_SLOTS,
  MERC_SLOT_LABEL,
  ROLES,
  companyState,
  expeditionAp,
  expeditionQuality,
  expeditionSlots,
  hireCost,
  mercPower,
  mercReady,
  mercSlots,
  mercStats,
  mercXpFor,
  qualityLabel,
  regionReq,
  roleById,
  upgradeCost,
  type MercRole,
  type MercSlot,
} from '@/domain/company';
import { buildEngine, claimExpeditions, dismissMerc, expeditionRegions, fitsMercSlot, hireMerc, lendToMerc, lentItems, sendExpedition, upgradeCompany } from '@/data/companyRepo';
import { extraPrices } from '@/data/arena';
import { confirmDialog, toast } from '@/stores/ui';
import { showChest } from '@/stores/battle';
import { sfx } from '@/audio/sfx';
import { EngineArt, MercPortrait, roleColor } from '@/components/rpg/CompanyArt';
import { MatRow } from './InventoryTab';

const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayTime = (iso: string) => {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? time(iso) : `${d.toLocaleDateString('de-DE', { weekday: 'short' })} ${time(iso)}`;
};

export function CompanyTab({ game }: { game: GameState }) {
  const settings = useSettings();
  const { hero, worldLog, mercGear, purchases, forgeLog, armorLoot } = settings;
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toISOString()), 30_000);
    return () => clearInterval(t);
  }, []);
  const c = useMemo(() => companyState(worldLog), [worldLog]);
  const world = useMemo(() => replayWorld(worldLog), [worldLog]);
  const mats = matBalance(worldLog, forgeLog);
  const coins = denare(game.xp, purchases, game.bonusDenare, extraPrices(purchases)).balance;
  const ap = game.world.ap;
  const inv = useMemo(() => (hero ? inventory(game.badges, hero.classId, game.rank.rank.level, purchases, gearExtra(game, armorLoot, forgeLog)) : []), [hero, game, purchases, armorLoot, forgeLog]);
  const worn = useMemo(() => new Map(inv.map((o) => [o.def.id, o.worn])), [inv]);
  const heroGear = useMemo(() => new Set(hero ? Object.values(normalizeLoadout(hero.loadout, inv, hero.classId)).filter(Boolean) : []), [hero, inv]);
  const lent = lentItems(mercGear);
  const powerOf = (m: (typeof c.mercs)[number]) => mercPower(m.role, mercStats(m.level, Object.values(mercGear?.[m.id] ?? {}), (id) => worn.get(id) ?? null));

  if (!hero) return <p className="text-sm text-muted">Erschaffe zuerst deinen Helden – dann kannst du eine Kompanie aufstellen.</p>;

  const run = async (f: () => Promise<unknown>, ok?: string) => {
    try {
      await f();
      if (ok) toast(ok, 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const up = c.level < COMPANY_MAX ? upgradeCost(c.level) : null;

  return (
    <div className="space-y-4">
      <Card data-testid="company-head">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs text-muted">Deine Kompanie</div>
            <div className="font-brand text-xl font-bold" data-testid="company-level">
              Stufe {c.level}
            </div>
            <div className="text-xs text-muted">
              {c.mercs.length}/{mercSlots(c.level)} Söldner · {c.expeditions.length}/{expeditionSlots(c.level)} Expeditionen
            </div>
          </div>
          <div className="text-right text-sm">
            <div className="flex items-center justify-end gap-1">
              <Zap className="h-4 w-4 text-gold" /> {ap} AP
            </div>
            <div className="flex items-center justify-end gap-1">
              <Coins className="h-4 w-4 text-gold" /> {fmt(coins)}
            </div>
          </div>
        </div>
        {up && (
          <div className="mt-3 space-y-2 rounded-xl bg-fg/[0.04] p-3">
            <div className="text-xs text-muted">Ausbau auf Stufe {c.level + 1}: mehr Söldner-Plätze, mehr Expeditionen gleichzeitig, neue Geräte in der Werkstatt.</div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('inline-flex items-center gap-1 rounded-full bg-fg/[0.06] px-2 py-0.5 text-xs', coins < up.denare && 'text-danger')}>
                <Coins className="h-3 w-3" /> {up.denare}
              </span>
              <MatRow have={mats} need={up.mats} />
            </div>
            <Button size="sm" variant="secondary" data-testid="company-upgrade" onClick={() => run(() => upgradeCompany(game), `Kompanie auf Stufe ${c.level + 1} ausgebaut`)}>
              <ArrowUpCircle className="h-4 w-4" /> Ausbauen
            </Button>
          </div>
        )}
      </Card>

      <Expeditions game={game} c={c} now={now} world={world} ap={ap} powerOf={powerOf} run={run} />

      <Card data-testid="mercs">
        <CardTitle>Söldner</CardTitle>
        {c.mercs.length === 0 && <p className="text-sm text-muted">Noch niemand angeworben. In der Taverne warten Legionäre, Späher, Träger und Feldscher.</p>}
        <ul className="space-y-3">
          {c.mercs.map((m) => {
            const away = !!m.busyUntil;
            const hurt = !!m.injuredUntil && m.injuredUntil > now;
            const next = mercXpFor(m.level + 1);
            const prev = mercXpFor(m.level);
            return (
              <li key={m.id} className="rounded-xl border p-3" data-testid={`merc-${m.id}`}>
                <div className="flex items-center gap-3">
                  <MercPortrait role={m.role} size={52} injured={hurt} away={away} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{m.name}</span>
                      <span className="rounded-full bg-fg/[0.06] px-2 py-0.5 text-[11px] font-medium" style={{ color: roleColor(m.role) }}>
                        {roleById(m.role).name}
                      </span>
                    </div>
                    <div className="text-xs text-muted">
                      Stufe {m.level} · Stärke <b data-testid={`merc-power-${m.id}`}>{powerOf(m)}</b>
                      {away && ` · unterwegs bis ${dayTime(m.busyUntil!)}`}
                      {hurt && ` · verletzt bis ${dayTime(m.injuredUntil!)}`}
                    </div>
                    {m.level < 20 && (
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-fg/10">
                        <div className="h-full bg-gold" style={{ width: `${Math.min(100, ((m.xp - prev) / Math.max(1, next - prev)) * 100)}%` }} />
                      </div>
                    )}
                  </div>
                  {!away && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${m.name} entlassen`}
                      onClick={async () => {
                        if (await confirmDialog({ title: `${m.name} entlassen?`, text: 'Geliehene Ausrüstung kommt zurück, die Erfahrung geht verloren.', confirmLabel: 'Entlassen', danger: true })) await run(() => dismissMerc(m.id, game));
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {MERC_SLOTS.map((slot) => (
                    <GearSlot key={slot} slot={slot} mercId={m.id} current={mercGear?.[m.id]?.[slot] ?? null} disabled={away} options={inv.filter((o) => o.worn && fitsMercSlot(o.def.id, slot) && !heroGear.has(o.def.id) && (!lent.has(o.def.id) || lent.get(o.def.id) === m.id))} onPick={(id) => run(() => lendToMerc(m.id, slot, id, game))} />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-4" data-testid="tavern">
          <div className="mb-1 text-sm font-semibold">Taverne</div>
          <p className="mb-2 text-xs text-muted">
            Anwerben: <b>{hireCost(c.mercs.length)} Denare</b>
            {c.mercs.length >= mercSlots(c.level) && ' · alle Plätze belegt – baue die Kompanie aus'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                disabled={c.mercs.length >= mercSlots(c.level)}
                onClick={() => run(async () => {
                  const m = await hireMerc(r.id, game);
                  sfx('coins');
                  toast(`${m.name} (${r.name}) ist dabei`, 'success');
                })}
                className="flex items-center gap-2 rounded-xl border p-2 text-left disabled:opacity-50"
                data-testid={`hire-${r.id}`}
              >
                <MercPortrait role={r.id as MercRole} size={36} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-sm font-semibold">
                    <UserPlus className="h-3.5 w-3.5" /> {r.name}
                  </span>
                  <span className="block text-[10px] leading-tight text-muted">{r.text}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card data-testid="workshop">
        <CardTitle>
          Werkstatt <span className="font-normal text-muted">· Geräte für die nächste Belagerung</span>
        </CardTitle>
        <ul className="space-y-3">
          {ENGINES.map((g) => {
            const locked = c.level < g.level;
            const stock = c.engines[g.id];
            return (
              <li key={g.id} className="flex items-center gap-3" data-testid={`engine-${g.id}`}>
                <EngineArt id={g.id} size={70} dim={locked} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{g.name}</span>
                    <Badge tone={stock ? 'accent' : 'neutral'} data-testid={`engine-stock-${g.id}`}>
                      {stock}/{ENGINE_STOCK_MAX}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted">{g.text}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className={cn('inline-flex items-center gap-1 rounded-full bg-fg/[0.06] px-2 py-0.5 text-xs', ap < g.ap && 'text-danger')}>
                      <Zap className="h-3 w-3" /> {g.ap} AP
                    </span>
                    <MatRow have={mats} need={g.mats as Mats} />
                  </div>
                </div>
                <Button size="sm" variant="secondary" disabled={locked || stock >= ENGINE_STOCK_MAX} data-testid={`build-${g.id}`} onClick={() => run(async () => {
                  await buildEngine(g.id, game);
                  sfx('anvil', 2);
                  toast(`${g.name} gebaut – wird bei der nächsten Belagerung angeboten`, 'success');
                })}>
                  {locked ? `ab Stufe ${g.level}` : <><Hammer className="h-4 w-4" /> Bauen</>}
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

function GearSlot({ slot, mercId, current, options, disabled, onPick }: { slot: MercSlot; mercId: string; current: string | null; options: ReturnType<typeof inventory>; disabled: boolean; onPick: (id: string | null) => void }) {
  return (
    <label className="block">
      <span className="block text-[10px] text-muted">{MERC_SLOT_LABEL[slot]}</span>
      <select
        className="w-full truncate rounded-lg border bg-card px-1.5 py-1 text-xs"
        value={current ?? ''}
        disabled={disabled}
        onChange={(e) => onPick(e.target.value || null)}
        data-testid={`merc-gear-${mercId}-${slot}`}
      >
        <option value="">– leer –</option>
        {options.map((o) => (
          <option key={o.def.id} value={o.def.id}>
            {o.def.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Expeditions({ game, c, now, world, ap, powerOf, run }: { game: GameState; c: ReturnType<typeof companyState>; now: string; world: ReturnType<typeof replayWorld>; ap: number; powerOf: (m: ReturnType<typeof companyState>['mercs'][number]) => number; run: (f: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const regions = expeditionRegions(world);
  const [regionSel, setRegion] = useState<string>('');
  const region = regions.includes(regionSel) ? regionSel : (regions[regions.length - 1] ?? '');
  const [hours, setHours] = useState<number>(4);
  // null = noch nichts angetippt → alle bereiten Söldner (max. 5) sind vorgewählt
  const [pickSel, setPick] = useState<string[] | null>(null);
  const ready = c.mercs.filter((m) => mercReady(m, now));
  const pick = pickSel ?? ready.slice(0, 5).map((m) => m.id);
  const chosen = ready.filter((m) => pick.includes(m.id));
  const apNeed = expeditionAp(hours);
  const why = !ready.length ? 'Alle Söldner sind unterwegs oder verletzt.' : !chosen.length ? 'Tippe Söldner an, um sie mitzuschicken.' : ap < apNeed ? `Zu wenig AP: ${ap}/${apNeed}.` : null;
  const power = chosen.reduce((a, m) => a + powerOf(m), 0);
  const ri = REGIONS.findIndex((r) => r.id === region);
  const req = ri >= 0 ? regionReq(ri) : 0;
  const q = expeditionQuality(power, req);
  const due = c.expeditions.filter((x) => x.returnAt <= now);
  const full = c.expeditions.length >= expeditionSlots(c.level);
  const regionName = (id: string) => REGIONS.find((r) => r.id === id)?.name ?? id;
  return (
    <Card data-testid="expeditions">
      <CardTitle>
        <Compass className="mr-1 inline h-4 w-4" /> Expeditionen
      </CardTitle>
      {c.expeditions.length > 0 && (
        <ul className="mb-3 space-y-2">
          {c.expeditions.map((x) => {
            const back = x.returnAt <= now;
            return (
              <li key={x.ref} className={cn('flex items-center gap-2 rounded-xl border p-2 text-sm', back && 'border-gold bg-gold/10')} data-testid="expedition-active">
                <Clock className="h-4 w-4 text-muted" />
                <span className="min-w-0 flex-1">
                  <b>{regionName(x.region)}</b> · {x.mercs.length} Söldner · {x.hours} h
                  <span className="block text-xs text-muted">{back ? 'Zurück! Beute wartet.' : `zurück ${dayTime(x.returnAt)}`}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {due.length > 0 && (
        <Button
          className="mb-3 w-full"
          data-testid="expedition-claim"
          onClick={() =>
            run(async () => {
              const res = await claimExpeditions(game);
              const all = res.reduce(
                (a, r) => ({ loot: [...a.loot, ...r.loot], denare: a.denare + r.denare, mats: addMats(a.mats, r.mats), recipe: a.recipe ?? r.recipe }),
                { loot: [] as string[], denare: 0, mats: {} as Mats, recipe: undefined as string | undefined },
              );
              const hurt = res.reduce((a, r) => a + r.injured.length, 0);
              showChest({ loot: all.loot, denare: all.denare, mats: all.mats, ...(all.recipe ? { recipe: all.recipe } : {}) }, res.length > 1 ? `${res.length} Expeditionen zurück` : 'Expedition zurück', regionName(res[0]!.region));
              if (hurt) toast(`${hurt} Söldner verletzt – einen Tag Pause`, 'error');
            })
          }
        >
          Beute abholen ({due.length})
        </Button>
      )}
      {c.mercs.length === 0 ? (
        <p className="text-sm text-muted">Wirb zuerst Söldner an – dann schickst du sie in bekannte Regionen. Sie bringen Material, Denare, mit Glück Ausrüstung und Rezepte.</p>
      ) : full ? (
        <p className="text-sm text-muted">Alle Expeditions-Plätze sind unterwegs.</p>
      ) : (
        <div className="space-y-3" data-testid="expedition-form">
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-muted">Ziel (Regionen, die du kennst)</span>
            <select className="w-full rounded-lg border bg-card px-2 py-1.5" value={region} onChange={(e) => setRegion(e.target.value)} data-testid="expedition-region">
              {regions.map((r) => (
                <option key={r} value={r}>
                  {regionName(r)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="mb-1 block text-xs text-muted">Dauer</span>
            <div className="flex gap-1.5">
              {EXPEDITION_HOURS.map((h) => (
                <button key={h} type="button" aria-pressed={hours === h} onClick={() => setHours(h)} className={cn('flex-1 rounded-lg border px-2 py-1.5 text-sm', hours === h ? 'border-gold bg-gold/15' : 'border-transparent bg-fg/[0.05]')} data-testid={`expedition-hours-${h}`}>
                  {h} h · {expeditionAp(h)} AP
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-xs text-muted">Trupp (bis 5)</span>
            <div className="flex flex-wrap gap-1.5">
              {c.mercs.map((m) => {
                const ok = mercReady(m, now);
                const on = pick.includes(m.id) && ok;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!ok}
                    aria-pressed={on}
                    onClick={() => setPick(pick.includes(m.id) ? pick.filter((x) => x !== m.id) : pick.length < 5 ? [...pick, m.id] : pick)}
                    className={cn('flex items-center gap-1 rounded-full border px-2 py-1 text-xs disabled:opacity-40', on ? 'border-gold bg-gold/15' : 'border-transparent bg-fg/[0.05]')}
                    data-testid={`expedition-pick-${m.id}`}
                  >
                    <MercPortrait role={m.role} size={20} />
                    {m.name.split(' ')[0]} · {powerOf(m)}
                  </button>
                );
              })}
            </div>
          </div>
          {chosen.length > 0 && (
            <div className="space-y-1" data-testid="expedition-odds">
              <div className="flex justify-between text-xs">
                <span>
                  Stärke {power} / Soll {req}
                </span>
                <b className={q >= 1 ? 'text-success' : q >= 0.7 ? 'text-warn' : 'text-danger'}>{qualityLabel(q)}</b>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-fg/10">
                <div className={cn('h-full', q >= 1 ? 'bg-success' : q >= 0.7 ? 'bg-warn' : 'bg-danger')} style={{ width: `${Math.min(100, (power / Math.max(1, req)) * 100)}%` }} />
              </div>
              <p className="text-[11px] text-muted">Mehr Stärke = mehr Beute. Unter dem Soll drohen Verletzungen (Feldscher halbieren das Risiko).</p>
            </div>
          )}
          <Button
            className="w-full"
            disabled={!!why || !region}
            data-testid="expedition-send"
            onClick={() =>
              run(async () => {
                await sendExpedition(region, chosen.map((m) => m.id), hours, game);
                setPick(null);
                sfx('swing');
                toast(`Aufgebrochen – zurück in ${hours} Stunden`, 'success');
              })
            }
          >
            <Swords className="h-4 w-4" /> Aufbrechen · {apNeed} AP
          </Button>
          {why && (
            <p className="text-center text-xs text-muted" data-testid="expedition-why">
              {why}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
