import { Dimensions, NativeModules, Platform as RNPlatform } from 'react-native';
import type { Insets, Platform, SystemUi, WindowMode } from '@anystream/core';
import { createPlayerEngine, probeDeviceCapabilities } from './createEngine';
import { useTVEventHandler } from './keys';
import { readLocalNetwork } from './network';
import { createMmkvStore } from './storage';
import { VideoSurface } from './VideoSurface';

/**
 * Fire OS (Android TV) on Fire TV sticks with Fire OS 6 and 7: ExoPlayer through react-native-video, MMKV,
 * NetInfo. Secure random comes from react-native-get-random-values (installed in index.js), which the core
 * finds on globalThis.crypto, so no randomBytes here.
 */
const screen = Dimensions.get('screen');
const formFactor: Platform['formFactor'] = RNPlatform.isTV ? 'tv' : Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone';

/** MainActivity's window modes and insets (SystemUiModule.kt). Missing on an older build: no-ops. */
const native = NativeModules.AnyStreamSystemUi as
  | { setMode(mode: string): void; getInsets(): Promise<Insets> }
  | undefined;
const systemUi: SystemUi | undefined = native
  ? {
      setMode: (mode: WindowMode) => native.setMode(mode),
      getInsets: () => native.getInsets(),
    }
  : undefined;

export const fireosPlatform: Platform = {
  name: 'fireos',
  // The same build runs on Fire TV sticks and on Android phones and tablets (Google Play).
  deviceName: RNPlatform.isTV ? 'Fire TV' : 'Android',
  formFactor,
  systemUi: RNPlatform.isTV ? undefined : systemUi,
  createPlayerEngine,
  probeDeviceCapabilities,
  createKeyValueStore: createMmkvStore,
  readLocalNetwork,
  useTVEventHandler,
  VideoSurface,
};
