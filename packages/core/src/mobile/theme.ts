import { createContext, useContext } from 'react';
import { Platform, PlatformColor, useColorScheme, type ColorValue } from 'react-native';
import { useSettings } from './settings';

/**
 * AnyStream's mobile design system (docs/android-app.md). Dark first, so the artwork carries the colour; a
 * light theme follows the system setting when chosen; Material You can take the accent from the wallpaper.
 * Screens use these tokens only, never raw colours or sizes.
 */
export interface Palette {
  dark: boolean;
  /** The window behind everything. */
  background: string;
  /** Tonal surfaces, lighter = higher (cards, sheets, the navigation bar). */
  surface: string;
  surfaceHigh: string;
  surfaceHighest: string;
  text: string;
  textMuted: string;
  textFaint: string;
  /** Hairlines and outlines. */
  outline: string;
  outlineStrong: string;
  /** Primary actions, the selected tab, progress. May be the wallpaper colour (Material You). */
  accent: ColorValue;
  /** Text and icons on the accent. */
  onAccent: ColorValue;
  /** A quiet tint of the accent for selected chips and the active navigation pill. */
  accentContainer: ColorValue;
  onAccentContainer: ColorValue;
  /** Darkens artwork so text over it keeps 4.5:1. */
  scrim: string;
  error: string;
  success: string;
  warning: string;
}

const BRAND = '#67D8EF';

export const DARK: Palette = {
  dark: true,
  background: '#0B0E14',
  surface: '#141922',
  surfaceHigh: '#1C2330',
  surfaceHighest: '#263042',
  text: '#F2F5FA',
  textMuted: '#B4BECD',
  textFaint: '#8591A3',
  outline: 'rgba(180,190,205,0.16)',
  outlineStrong: 'rgba(180,190,205,0.36)',
  accent: BRAND,
  onAccent: '#00262E',
  accentContainer: 'rgba(103,216,239,0.18)',
  onAccentContainer: '#C9F3FB',
  scrim: 'rgba(5,7,11,0.62)',
  error: '#FF8A80',
  success: '#7FD99A',
  warning: '#FFC56B',
};

export const LIGHT: Palette = {
  dark: false,
  background: '#F7F9FC',
  surface: '#FFFFFF',
  surfaceHigh: '#EEF2F7',
  surfaceHighest: '#E2E8F0',
  text: '#121722',
  textMuted: '#465063',
  textFaint: '#5F6B7E',
  outline: 'rgba(18,23,34,0.12)',
  outlineStrong: 'rgba(18,23,34,0.32)',
  accent: '#006A7D',
  onAccent: '#FFFFFF',
  accentContainer: 'rgba(0,106,125,0.12)',
  onAccentContainer: '#00363F',
  scrim: 'rgba(5,7,11,0.55)',
  error: '#BA1A1A',
  success: '#1E7A3A',
  warning: '#8A5300',
};

/** Material You (Android 12 and up): accent roles from the system's dynamic palette. */
function dynamic(base: Palette): Palette {
  if (Platform.OS !== 'android' || (Platform.Version as number) < 31) {
    return base;
  }
  return base.dark
    ? {
        ...base,
        accent: PlatformColor('@android:color/system_accent1_200'),
        onAccent: PlatformColor('@android:color/system_accent1_800'),
        accentContainer: PlatformColor('@android:color/system_accent1_700'),
        onAccentContainer: PlatformColor('@android:color/system_accent1_100'),
      }
    : {
        ...base,
        accent: PlatformColor('@android:color/system_accent1_600'),
        onAccent: PlatformColor('@android:color/system_accent1_0'),
        accentContainer: PlatformColor('@android:color/system_accent1_100'),
        onAccentContainer: PlatformColor('@android:color/system_accent1_900'),
      };
}

/** Material 3 type scale, in sp (it follows the user's font size). */
export const type = {
  display: { fontSize: 32, lineHeight: 40, fontWeight: '700' as const },
  headline: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  title: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  titleSmall: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodySmall: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },
  labelSmall: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
};

/** 4 dp grid. */
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 };

export const radius = { s: 8, card: 12, m: 16, sheet: 28, pill: 999 };

/** Minimum touch target, and the larger one for the player's main buttons. */
export const TARGET = 48;
export const TARGET_LARGE = 56;

/** Durations in ms (Material 3 Expressive: short and springy for small things, longer for screens). */
export const motion = { fast: 120, medium: 220, slow: 360 };

export interface Theme {
  c: Palette;
  type: typeof type;
  space: typeof space;
  radius: typeof radius;
}

export const ThemeContext = createContext<Theme>({ c: DARK, type, space, radius });

/** Builds the theme from the user's settings and the system's dark mode. */
export function useBuildTheme(): Theme {
  const settings = useSettings();
  const scheme = useColorScheme();
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && scheme !== 'light');
  const base = dark ? DARK : LIGHT;
  return { c: settings.dynamicColor ? dynamic(base) : base, type, space, radius };
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
