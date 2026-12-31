import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { LocalNetwork } from '../discovery';
import type { PlayerEngine } from '../player/PlayerEngine';
import type { DeviceCapabilities } from '../providers/types';
import type { RandomBytes } from '../providers/plex/keys';
import type { KeyValueStore } from '../storage/keyValueStore';

/**
 * Everything the app needs from the device that differs between Vega and Fire OS. The core never imports a
 * native module itself; each app shell builds one of these and hands it over with `setPlatform` before the
 * first render. Unit tests run with no platform set and only touch the pure modules.
 */

/** A remote key event. Vega and react-native-tvos both report `eventKeyAction` 0 for press and 1 for release. */
export interface TVKeyEvent {
  eventType: string;
  eventKeyAction?: number;
}

/** What the player screen asks the platform to draw: the video surface and, where separate, the captions view. */
export interface VideoSurfaceProps {
  onSurfaceViewCreated(handle: string): void;
  onSurfaceViewDestroyed(handle: string): void;
  onCaptionViewCreated(handle: string): void;
  onCaptionViewDestroyed(handle: string): void;
  captionsStyle?: StyleProp<ViewStyle>;
}

/** Space the system bars and a camera cutout take at each edge, in layout units. */
export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Window control on phones and tablets. The TV screens (sign-in, server settings) only have a landscape
 * layout, so on a touch device they lock landscape and go full screen; the touch interface turns freely.
 */
export interface DisplayControl {
  setOrientation(mode: 'landscape' | 'any'): void;
  /** Hides the status and navigation bars until swiped in. */
  setImmersive(on: boolean): void;
  /** Keeps the screen awake while a video plays (Android app). */
  setKeepAwake?(on: boolean): void;
  /**
   * Sets the real screen brightness while the app is in front, 0 to 1; null hands it back to the system
   * (Android app). Without it the player dims with a veil over the picture.
   */
  setBrightness?(level: number | null): void;
  /** The brightness now on screen, 0 to 1. */
  getBrightness?(): Promise<number>;
  /** Sets the phone's media volume, 0 to 1 (Android app). Without it the swipe changes the player's own volume. */
  setMediaVolume?(level: number): void;
  /** The phone's media volume now, 0 to 1. */
  getMediaVolume?(): Promise<number>;
  /** True on a phone-sized screen (shortest side under 600 dp), where the player locks landscape. */
  isPhone?(): boolean;
}

/**
 * How a foldable is folded (Android app): 'tabletop' is half open with the hinge across (the bottom half rests
 * on a table), 'book' half open with the hinge upright. Hinge edges are in dp from the window's top (tabletop)
 * or left (book).
 */
export interface Posture {
  posture: 'flat' | 'tabletop' | 'book';
  separating: boolean;
  hingeStart: number;
  hingeEnd: number;
}

/** Chromecast control (Android app). */
export interface CastControl {
  /** True while connected to a Cast device. */
  useConnected(): boolean;
  /** Plays a stream URL on the Cast device from a position. Resolves false when no session is live. */
  load(media: { url: string; title: string; subtitle?: string; imageUrl?: string; startSeconds: number; contentType?: string }): Promise<boolean>;
}

export interface Platform {
  name: 'vega' | 'fireos' | 'android';
  /**
   * 'tv' (the default) shows the remote-driven TV interface; 'touch' shows the phone and tablet interface in
   * src/touch/. The Fire OS build serves both, so it decides at start-up from the device's UI mode.
   */
  formFactor?: 'tv' | 'touch';
  /**
   * 'mobile' (the Android app) draws the redesigned phone, foldable and tablet interface in src/mobile/ in place
   * of the older touch screens in src/touch/.
   */
  ui?: 'mobile';
  /** The version Settings shows, where the shell has its own (the Android app). */
  appVersion?: string;
  /** The Cast button (Android app, react-native-google-cast), drawn in the player and on title pages. */
  CastButton?: ComponentType<{ style?: StyleProp<ViewStyle>; tintColor?: string }>;
  /** Sends the current stream to a Cast device, when a session is live. */
  cast?: CastControl;
  /** Fold posture, as a React hook (Android app). */
  usePosture?(): Posture;
  /** True while the app is in picture in picture, as a React hook (Android app). */
  usePictureInPicture?(): boolean;
  /** Orientation and system-bar control. Only touch devices need it. */
  display?: DisplayControl;
  /** Safe-area insets for the touch interface, as a React hook. Without it the edges are taken as clear. */
  useSafeInsets?(): SafeInsets;
  /** The name servers list this device under (ASCII). Defaults to DEVICE_NAME ("Fire TV"). */
  deviceName?: string;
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
  /** Subscribes to remote key events for the life of the calling component. A React hook. */
  useTVEventHandler(handler: (event: TVKeyEvent) => void): void;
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

/** True on phones and tablets (the touch interface). False in unit tests and on TVs. */
export function isTouch(): boolean {
  return current?.formFactor === 'touch';
}

/** True when the redesigned mobile interface (src/mobile/) is in use. */
export function isMobileUi(): boolean {
  return current?.ui === 'mobile';
}

const FLAT: Posture = { posture: 'flat', separating: false, hingeStart: 0, hingeEnd: 0 };
function useFlat(): Posture {
  return FLAT;
}
function useNoPip(): boolean {
  return false;
}

/** The fold posture, flat where the platform has none. A React hook. */
export function usePosture(): Posture {
  return (current?.usePosture ?? useFlat)();
}

/** Picture in picture state, false where the platform has none. A React hook. */
export function usePictureInPicture(): boolean {
  return (current?.usePictureInPicture ?? useNoPip)();
}

const NO_INSETS: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

function useNoInsets(): SafeInsets {
  return NO_INSETS;
}

/** Safe-area insets on a touch device; zero where the platform has none. A React hook. */
export function useSafeInsets(): SafeInsets {
  return (current?.useSafeInsets ?? useNoInsets)();
}

export function useTVEventHandler(handler: (event: TVKeyEvent) => void): void {
  platform().useTVEventHandler(handler);
}
