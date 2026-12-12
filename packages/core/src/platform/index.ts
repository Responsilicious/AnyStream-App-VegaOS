import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { LocalNetwork } from '../discovery';
import type { PlayerEngine } from '../player/PlayerEngine';
import type { DeviceCapabilities } from '../providers/types';
import type { RandomBytes } from '../providers/plex/keys';
import type { KeyValueStore } from '../storage/keyValueStore';

/**
 * Everything the app needs from the device that differs between Vega, Fire OS and the web. The core never imports a
 * native module itself; each app shell builds one of these and hands it over with `setPlatform` before the
 * first render. Unit tests run with no platform set and only touch the pure modules.
 */

/** A remote key event. Vega and react-native-tvos both report `eventKeyAction` 0 for press and 1 for release. */
export interface TVKeyEvent {
  eventType: string;
  eventKeyAction?: number;
}

/**
 * A key typed on a physical keyboard, for the on-screen keyboards to accept as if its key had been pressed.
 * Only platforms with a real keyboard (the web) report these; TVs never do.
 */
export type TypedKey = { type: 'text'; value: string } | { type: 'delete' };

/** What the player screen asks the platform to draw: the video surface and, where separate, the captions view. */
export interface VideoSurfaceProps {
  onSurfaceViewCreated(handle: string): void;
  onSurfaceViewDestroyed(handle: string): void;
  onCaptionViewCreated(handle: string): void;
  onCaptionViewDestroyed(handle: string): void;
  captionsStyle?: StyleProp<ViewStyle>;
}

export interface Platform {
  name: 'vega' | 'fireos' | 'web';
  /** Shown in the server's "Devices" list; defaults to DEVICE_NAME. Keep ASCII: it travels in an HTTP header. */
  deviceName?: string;
  /** Where this build runs, for "AnyStream for ..." on the Welcome screen; defaults to "Vega OS". */
  label?: string;
  /** The media element and adaptive loader for this device, wrapped in the shared engine. */
  createPlayerEngine(): PlayerEngine;
  /** What the device decodes. Must resolve; fall back to safe defaults rather than reject. */
  probeDeviceCapabilities(): Promise<DeviceCapabilities>;
  /** Persistent app-private storage (tokens, preferences). */
  createKeyValueStore(): KeyValueStore;
  /** The TV's IPv4 address and netmask for "Find servers on this network", or null when unknown. */
  readLocalNetwork(): Promise<LocalNetwork | null>;
  /** A cryptographically secure random source, or undefined when the device has none (Plex linking then uses legacy tokens). */
  randomBytes?: RandomBytes;
  /**
   * The search box is a real text field that opens the device's own keyboard, whose microphone key takes Alexa
   * dictation (hold the Alexa/voice button and speak). Neither Vega nor Fire OS gives apps the mic button or a
   * speech-to-text API, so the system keyboard is the only route from voice to an app's text field. Off (or
   * absent): the search box is display-only and the on-screen keys are the only input.
   */
  systemTextInput?: boolean;
  /** Subscribes to remote key events for the life of the calling component. A React hook. */
  useTVEventHandler(handler: (event: TVKeyEvent) => void): void;
  /**
   * Subscribes to physical keyboard typing while the calling component is mounted. A React hook. The handler
   * returns true when it used the key, so the platform does not also treat it as a remote key (Backspace).
   * Optional: TVs have no keyboard.
   */
  useTypedText?(handler: (key: TypedKey) => boolean): void;
  VideoSurface: ComponentType<VideoSurfaceProps>;
}

let current: Platform | null = null;

/** Called once by the app shell before rendering `App`. */
export function setPlatform(platform: Platform): void {
  current = platform;
}

export function platform(): Platform {
  if (!current) {
    throw new Error('AnyStream: setPlatform() must be called before the app renders');
  }
  return current;
}

/** True once a shell has registered a platform (false in unit tests). */
export function hasPlatform(): boolean {
  return current !== null;
}

/** True when the search box should be a real text field (see `Platform.systemTextInput`). */
export function hasSystemTextInput(): boolean {
  return current?.systemTextInput === true;
}

export function useTVEventHandler(handler: (event: TVKeyEvent) => void): void {
  platform().useTVEventHandler(handler);
}

/** Physical keyboard typing for the on-screen keyboards; does nothing on a TV. */
export function useTypedText(handler: (key: TypedKey) => boolean): void {
  // The platform is set once before the first render and never changes, so the hook order is stable.
  platform().useTypedText?.(handler);
}
