// Ton-Bedienfeld: Stumm, Gesamt-, Musik- und Effektlautstärke, Musik-Modus, Probehören.
// Wird im Ton-Menü (Lautsprecher oben rechts) und in Einstellungen → App verwendet.
import { useState } from 'react';
import { Music, Volume2, VolumeX, Zap } from 'lucide-react';
import { Button, Sheet, Switch, Tabs, cn } from './ui';
import { useSettings } from '@/hooks/data';
import { setSetting, type AppSettings } from '@/data/profileRepo';
import { sfx } from '@/audio/sfx';

type VolumeKey = 'volume' | 'musicVolume' | 'fxVolume';

function Slider({ id, label, k, icon, disabled }: { id: string; label: string; k: VolumeKey; icon: React.ReactNode; disabled?: boolean }) {
  const s = useSettings();
  const v = Math.round((s[k] as number) * 100);
  return (
    <div className={cn(disabled && 'opacity-50')}>
      <label htmlFor={id} className="mb-1 flex items-center gap-2 text-sm font-medium">
        {icon}
        {label}
        <span className="ml-auto tabular-nums text-muted">{v} %</span>
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={v}
        disabled={disabled}
        onChange={(e) => void setSetting(k, Number(e.target.value) / 100)}
        onPointerUp={() => k === 'fxVolume' && sfx('coins', 3)}
        className="w-full accent-[rgb(var(--accent))]"
        data-testid={`slider-${k}`}
      />
    </div>
  );
}

export function SoundControls({ compact = false }: { compact?: boolean }) {
  const s = useSettings();
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => void setSetting(k, v);
  return (
    <div className="space-y-4" data-testid="sound-controls">
      <Button className="w-full" variant={s.muted ? 'primary' : 'secondary'} onClick={() => set('muted', !s.muted)} aria-pressed={s.muted} data-testid="sound-mute">
        {s.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        {s.muted ? 'Stumm – Ton wieder an' : 'Alles stumm schalten'}
      </Button>
      <div className={cn('space-y-4', s.muted && 'pointer-events-none opacity-50')}>
        <Slider id="vol-all" label="Gesamt" k="volume" icon={<Volume2 className="h-4 w-4 text-gold" />} />
        <div className="space-y-2">
          <Slider id="vol-music" label="Musik" k="musicVolume" icon={<Music className="h-4 w-4 text-gold" />} disabled={s.music === 'off'} />
          <Tabs value={s.music} onChange={(v) => set('music', v)} items={[{ value: 'off', label: 'Aus' }, { value: 'game', label: 'Im Spiel' }, { value: 'all', label: 'Überall' }]} />
          {!compact && <div className="text-xs text-muted">„Im Spiel“: Weltkarte und Held, im Kampf eigene Musik. Im Hintergrund pausiert sie automatisch.</div>}
        </div>
        <div className="space-y-2">
          <Slider id="vol-fx" label="Effekte" k="fxVolume" icon={<Zap className="h-4 w-4 text-gold" />} disabled={!s.soundFx} />
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs text-muted">Truhen, Kämpfe, Feiern, Markt und Schmiede</div>
            <Switch label="Soundeffekte" checked={s.soundFx} onChange={(v) => set('soundFx', v)} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="self-center text-xs text-muted">Probehören:</span>
          <Button size="sm" variant="secondary" onClick={() => sfx('open')}>
            Truhe
          </Button>
          <Button size="sm" variant="secondary" onClick={() => sfx('victory')}>
            Sieg
          </Button>
          <Button size="sm" variant="secondary" onClick={() => sfx('item', 'legendary')}>
            Legendär
          </Button>
          <Button size="sm" variant="secondary" onClick={() => sfx('anvil', 2)}>
            Schmiede
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Lautsprecher oben rechts: öffnet das Ton-Menü */
export function SoundMenuButton() {
  const s = useSettings();
  const [open, setOpen] = useState(false);
  const silent = s.muted || (!s.soundFx && s.music === 'off');
  return (
    <>
      <Button variant="ghost" size="icon" aria-label="Ton-Menü" aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid="sound-menu">
        {silent ? <VolumeX className="h-5 w-5 text-muted" /> : <Volume2 className="h-5 w-5" />}
      </Button>
      {open && (
        <Sheet open onClose={() => setOpen(false)} title="Ton">
          <SoundControls compact />
        </Sheet>
      )}
    </>
  );
}
