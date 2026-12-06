import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import { usePreferences } from '@/stores/preferences';

let player: AudioPlayer | null = null;

/** The offer chime (M06): foreground only, respects Settings → Sounds. Never throws. */
export function playOfferChime() {
  if (!usePreferences.getState().sounds) return;
  try {
    player ??= createAudioPlayer(require('../../../assets/sounds/offer-chime.wav'));
    void player.seekTo(0);
    player.play();
  } catch {
    // A missing audio route must never block an offer.
  }
}
