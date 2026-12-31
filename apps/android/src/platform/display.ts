import { useEffect, useState } from 'react';
import { DeviceEventEmitter, NativeModules } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DisplayControl, Posture, SafeInsets } from '@anystream/core';

/** MainActivity's companion module (android/app/src/main/java/com/anystream/anystream/WindowModule.kt). */
interface WindowModule {
  setOrientation(mode: string): void;
  setImmersive(on: boolean): void;
  setKeepAwake(on: boolean): void;
  setBrightness(level: number): void;
  getBrightness(): Promise<number>;
  setMediaVolume(level: number): void;
  getMediaVolume(): Promise<number>;
  getSmallestScreenWidth(): Promise<number>;
  getPosture(): Promise<Posture>;
  getDecoders(): Promise<{ types: string[]; hdr10: boolean; dolbyVision: boolean; screenLongPx: number }>;
}

export const native = NativeModules.AnyStreamWindow as WindowModule | undefined;

/** Smallest screen width in dp, read once at start-up (it does not change with rotation). */
let smallestWidth = 0;
export async function readSmallestWidth(): Promise<number> {
  try {
    smallestWidth = (await native?.getSmallestScreenWidth()) ?? 0;
  } catch {
    smallestWidth = 0;
  }
  return smallestWidth;
}
void readSmallestWidth();

export const display: DisplayControl = {
  setOrientation(mode) {
    native?.setOrientation(mode);
  },
  setImmersive(on) {
    native?.setImmersive(on);
  },
  setKeepAwake(on) {
    native?.setKeepAwake(on);
  },
  setBrightness(level) {
    native?.setBrightness(level ?? -1);
  },
  async getBrightness() {
    try {
      return (await native?.getBrightness()) ?? 1;
    } catch {
      return 1;
    }
  },
  setMediaVolume(level) {
    native?.setMediaVolume(level);
  },
  async getMediaVolume() {
    try {
      return (await native?.getMediaVolume()) ?? 1;
    } catch {
      return 1;
    }
  },
  isPhone() {
    // Under 600 dp on its shortest side: a phone, or a foldable's cover screen. Tablets and open foldables
    // are large screens, where the player may stand upright.
    return smallestWidth > 0 && smallestWidth < 600;
  },
};

export function useSafeInsets(): SafeInsets {
  return useSafeAreaInsets();
}

const FLAT: Posture = { posture: 'flat', separating: false, hingeStart: 0, hingeEnd: 0 };

/** Fold posture (tabletop, book) and where the hinge is, updated as the device folds. */
export function usePosture(): Posture {
  const [posture, setPosture] = useState<Posture>(FLAT);
  useEffect(() => {
    let live = true;
    native?.getPosture().then(p => live && setPosture(p), () => undefined);
    const sub = DeviceEventEmitter.addListener('AnyStreamPosture', (p: Posture) => setPosture(p));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return posture;
}

/** True while the app is shrunk into picture in picture. */
export function usePictureInPicture(): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('AnyStreamPip', (e: { active: boolean }) => setActive(e.active));
    return () => sub.remove();
  }, []);
  return active;
}
