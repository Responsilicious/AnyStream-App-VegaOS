import { useEffect, useState } from 'react';
import { hasPlatform, platform } from '../platform';
import type { KeyValueStore } from '../storage/keyValueStore';
import { MemoryStore } from '../storage/keyValueStore';

/**
 * The Android app's own settings (Settings screen), saved on the device. Server, profile and track choices live
 * elsewhere; these are how the app looks and plays.
 */
export type ThemeMode = 'system' | 'dark' | 'light';
export type Quality = 'auto' | 'original' | '1080' | '720' | '480';
export type SubtitleSize = 'small' | 'medium' | 'large';

export interface MobileSettings {
  theme: ThemeMode;
  /** Android 12 and up: take the accent colour from the wallpaper (Material You). */
  dynamicColor: boolean;
  /** Keep the sound playing when the app goes to the background (music videos, concerts). */
  backgroundAudio: boolean;
  /** Shrink into picture in picture when leaving the app mid-video. */
  pictureInPicture: boolean;
  /** Seconds the skip buttons and double taps move. */
  skipSeconds: 5 | 10 | 15 | 30;
  /** Play the next episode when one ends (with the Up Next countdown). */
  autoplayNext: boolean;
  /** Ask "Still watching?" after this many episodes in a row without a touch; 0 turns it off. */
  stillWatchingAfter: number;
  qualityWifi: Quality;
  qualityMobile: Quality;
  /** Warn before streaming the original file over mobile data. */
  dataWarning: boolean;
  subtitleSize: SubtitleSize;
  /** Show the brightness and volume swipes on the picture. */
  swipeGestures: boolean;
}

export const DEFAULT_SETTINGS: MobileSettings = {
  theme: 'dark',
  dynamicColor: false,
  backgroundAudio: false,
  pictureInPicture: true,
  skipSeconds: 10,
  autoplayNext: true,
  stillWatchingAfter: 3,
  qualityWifi: 'auto',
  qualityMobile: '720',
  dataWarning: true,
  subtitleSize: 'medium',
  swipeGestures: true,
};

const KEY = 'mobile.settings.v1';

/** Bits per second for a quality choice; undefined means no cap (the server decides, or plays the original). */
export function bitrateFor(quality: Quality): number | undefined {
  switch (quality) {
    case '1080':
      return 10_000_000;
    case '720':
      return 4_000_000;
    case '480':
      return 1_500_000;
    default:
      return undefined;
  }
}

export const QUALITY_LABELS: Record<Quality, string> = {
  auto: 'Auto',
  original: 'Original',
  '1080': '1080p (10 Mbps)',
  '720': '720p (4 Mbps)',
  '480': '480p (1.5 Mbps)',
};

/** Reads saved settings, keeping defaults for anything missing or of the wrong type. */
export function parseSettings(raw: string | undefined): MobileSettings {
  if (!raw) {
    return DEFAULT_SETTINGS;
  }
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof MobileSettings, unknown>>;
    const out: MobileSettings = { ...DEFAULT_SETTINGS };
    (Object.keys(DEFAULT_SETTINGS) as (keyof MobileSettings)[]).forEach(key => {
      if (typeof value[key] === typeof DEFAULT_SETTINGS[key]) {
        (out as unknown as Record<string, unknown>)[key] = value[key];
      }
    });
    return out;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

class SettingsStore {
  private store: KeyValueStore | null = null;
  private value: MobileSettings | null = null;
  private subscribers = new Set<(s: MobileSettings) => void>();

  private backing(): KeyValueStore {
    if (!this.store) {
      this.store = hasPlatform() ? platform().createKeyValueStore() : new MemoryStore();
    }
    return this.store;
  }

  get(): MobileSettings {
    if (!this.value) {
      this.value = parseSettings(this.backing().getString(KEY));
    }
    return this.value;
  }

  set(change: Partial<MobileSettings>): void {
    this.value = { ...this.get(), ...change };
    this.backing().set(KEY, JSON.stringify(this.value));
    this.subscribers.forEach(s => s(this.value as MobileSettings));
  }

  subscribe(callback: (s: MobileSettings) => void): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }
}

export const settingsStore = new SettingsStore();

export function useSettings(): MobileSettings {
  const [value, setValue] = useState(() => settingsStore.get());
  useEffect(() => settingsStore.subscribe(setValue), []);
  return value;
}
