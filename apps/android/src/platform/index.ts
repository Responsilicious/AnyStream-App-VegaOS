import type { Platform } from '@anystream/core';
import { cast, CastButton } from './cast';
import { createPlayerEngine, probeDeviceCapabilities } from './createEngine';
import { display, usePictureInPicture, usePosture, useSafeInsets } from './display';
import { useTVEventHandler } from './keys';
import { readLocalNetwork } from './network';
import { createMmkvStore } from './storage';
import { VideoSurface } from './VideoSurface';

/**
 * Android phones, foldables and tablets: ExoPlayer (Media3) through react-native-video, MMKV, NetInfo and the
 * mobile interface (packages/core/src/mobile). Secure random comes from react-native-get-random-values
 * (installed in index.js), which the core finds on globalThis.crypto.
 */
export const androidPlatform: Platform = {
  name: 'android',
  deviceName: 'Android',
  formFactor: 'touch',
  ui: 'mobile',
  appVersion: '1.0.0',
  CastButton,
  cast,
  display,
  useSafeInsets,
  usePosture,
  usePictureInPicture,
  createPlayerEngine,
  probeDeviceCapabilities,
  createKeyValueStore: createMmkvStore,
  readLocalNetwork,
  useTVEventHandler,
  VideoSurface,
};
