// Aktuelle Region auf der Weltkarte (bestimmt die Erkundungs-Musik); bleibt beim Verlassen der Karte erhalten.
import { create } from 'zustand';

export const useMusicScene = create<{ mapRegion: string; setMapRegion: (r: string) => void }>((set) => ({
  mapRegion: 'arverner',
  setMapRegion: (mapRegion) => set({ mapRegion }),
}));
