/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#111412',
    background: '#F6F7F5',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E6ECE8',
    textSecondary: '#58635C',
    border: '#DCE3DE',
    ready: '#15803D',
    readyBg: '#E7F5EC',
    adapting: '#B45309',
    adaptingBg: '#FEF3E2',
    retest: '#1D4ED8',
    retestBg: '#E8F0FE',
    caution: '#B91C1C',
    cautionBg: '#FEECEC',
    accent: '#111412',
    accentText: '#FFFFFF',
  },
  dark: {
    text: '#F2F5F3',
    background: '#0D100E',
    backgroundElement: '#161B18',
    backgroundSelected: '#222A25',
    textSecondary: '#98A49C',
    border: '#263029',
    ready: '#4ADE80',
    readyBg: '#122A1B',
    adapting: '#E3FF1F',
    adaptingBg: '#2B2211',
    retest: '#A9A9AF',
    retestBg: '#142238',
    caution: '#F87171',
    cautionBg: '#2E1616',
    accent: '#4ADE80',
    accentText: '#0A160F',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
