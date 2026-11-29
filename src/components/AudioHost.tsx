// Verbindet Einstellungen und Ort in der App mit Ton: Freischalten bei der ersten Berührung,
// passende Musik je Bereich (Karte/Held: Lager-Thema, Kampf: Kampf-Thema), Pause im Hintergrund.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSettings } from '@/hooks/data';
import { useBattle } from '@/stores/battle';
import { installAudioUnlock, isUnlocked, onAudioChange, setAudioConfig } from '@/audio/engine';
import { playMusic, type ThemeId } from '@/audio/music';

const GAME_AREAS = ['/karte', '/held', '/erfolge', '/vorschau'];

export function AudioHost() {
  const s = useSettings();
  const { pathname } = useLocation();
  const fight = useBattle((b) => b.scene?.kind === 'fight');
  const [unlocked, setUnlocked] = useState(isUnlocked());
  useEffect(() => installAudioUnlock(), []);
  useEffect(() => onAudioChange(() => setUnlocked(isUnlocked())), []);
  const musicOn = !s.muted && s.music !== 'off';
  useEffect(() => {
    const c = (v: number) => Math.max(0, Math.min(1, v));
    setAudioConfig({ fx: !s.muted && s.soundFx, music: musicOn, volume: c(s.volume), musicVolume: c(s.musicVolume), fxVolume: c(s.fxVolume) });
  }, [s.muted, s.soundFx, musicOn, s.volume, s.musicVolume, s.fxVolume]);
  const inGame = GAME_AREAS.some((a) => pathname.startsWith(a));
  const theme: ThemeId | null = !musicOn ? null : fight ? 'kampf' : s.music === 'all' || inGame ? 'lager' : null;
  useEffect(() => {
    if (unlocked) playMusic(theme);
  }, [theme, unlocked]);
  return null;
}
