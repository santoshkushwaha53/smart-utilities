// src/app/icon.registry.ts
import { addIcons } from 'ionicons';
import {
  // UI
  chevronBackOutline, bookmarkOutline, closeOutline,
  // Scan / media
  scanCircleOutline, cloudUploadOutline, cameraOutline, bulbOutline,
  micOutline, mic, paperPlaneOutline, sendOutline, refreshOutline,
  // App theme / badges
  sparklesOutline, shieldCheckmarkOutline, planetOutline,
  heartOutline, briefcaseOutline, cashOutline, fitnessOutline,
  starOutline, colorPaletteOutline, trophyOutline, walletOutline,
  // Misc you used
  chatbubbleEllipsesOutline,
  handLeftOutline, handRightOutline,
  flash, flashOutline,
} from 'ionicons/icons';

export function registerAppIcons() {
  addIcons({
    // UI
    'chevron-back-outline': chevronBackOutline,
    'bookmark-outline':     bookmarkOutline,
    'close-outline':        closeOutline,

    // Scan / media
    'scan-circle-outline':  scanCircleOutline,
    'cloud-upload-outline': cloudUploadOutline,
    'camera-outline':       cameraOutline,
    'bulb-outline':         bulbOutline,
    'mic-outline':          micOutline,
    'mic':                  mic,
    'paper-plane-outline':  paperPlaneOutline,
    'send-outline':         sendOutline,
    'refresh-outline':      refreshOutline,

    // App theme / badges
    'sparkles-outline':     sparklesOutline,
    'shield-checkmark-outline': shieldCheckmarkOutline,
    'planet-outline':       planetOutline,
    'heart-outline':        heartOutline,
    'briefcase-outline':    briefcaseOutline,
    'cash-outline':         cashOutline,
    'fitness-outline':      fitnessOutline,
    'star-outline':         starOutline,
    'color-palette-outline': colorPaletteOutline,
    'trophy-outline':       trophyOutline,
    'wallet-outline':       walletOutline,

    // Misc
    'chatbubble-ellipses-outline': chatbubbleEllipsesOutline,
    'hand-left-outline':    handLeftOutline,
    'hand-right-outline':   handRightOutline,
    'flash':                flash,
    'flash-outline':        flashOutline,
  });
}
