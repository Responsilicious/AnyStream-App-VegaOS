import { NativeModules, Platform as RNPlatform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DisplayControl, SafeInsets } from '@anystream/core';

/** MainActivity's companion module (android/app/src/main/java/com/anystream/anystream/WindowModule.kt). */
interface WindowModule {
  setOrientation(mode: string): void;
  setImmersive(on: boolean): void;
}

const native = NativeModules.AnyStreamWindow as WindowModule | undefined;

/** The same build runs on Fire TV sticks and on Android phones and tablets: a TV UI mode means the TV interface. */
export const formFactor: 'tv' | 'touch' = RNPlatform.isTV ? 'tv' : 'touch';

export const display: DisplayControl = {
  setOrientation(mode) {
    native?.setOrientation(mode);
  },
  setImmersive(on) {
    native?.setImmersive(on);
  },
};

export function useSafeInsets(): SafeInsets {
  return useSafeAreaInsets();
}
