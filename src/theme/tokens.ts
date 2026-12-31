/**
 * Centralized "Citron Cadre" Design System Tokens — Single Source of Truth.
 * Derived strictly from /DESIGN.md and design-ref-citron-cadre.jpg.
 *
 * Signature: Warm charcoal-black canvas (#0C0C0D), graphite surfaces (#1B1B1D / #262629),
 * heavy uppercase white typography, and exactly ONE chromatic voltage — neon citron (#E3FF1F)
 * with canvas-black (#0C0C0D) content on top.
 */

export const CITRON_CADRE = {
  colors: {
    // Single chromatic voltage
    citron: '#E3FF1F',
    citronPressed: '#CBE619', // ~88% dim on press
    citronOutline: 'rgba(227, 255, 31, 0.85)', // 1.5pt hero card outline
    citronGlow: 'rgba(227, 255, 31, 0.28)', // arrow circle shadow glow
    citronWash: 'rgba(227, 255, 31, 0.14)', // #E3FF1F24 — delta chip background only
    citronWashStrong: 'rgba(227, 255, 31, 0.22)',
    citronRingDim: 'rgba(227, 255, 31, 0.24)',
    onCitron: '#0C0C0D', // always canvas-black on citron

    // Warm neutral graphite surfaces (never pure black, never blue/green-tinted)
    canvas: '#0C0C0D',
    surface: '#1B1B1D',
    raised: '#262629',
    raisedHover: '#2E2E32',
    hairline: '#303034',
    hairlineSubtle: 'rgba(255, 255, 255, 0.08)',
    scrim: 'rgba(12, 12, 13, 0.82)',

    // Type greys
    ink: '#FFFFFF',
    text: '#E9E9EC',
    secondary: '#A9A9AF',
    tertiary: '#6C6C73',
  },

  radii: {
    codeTile: 12,
    poster: 12,
    input: 14,
    note: 18,
    card: 22,
    modal: 28,
    pill: 9999,
    arrow: 9999,
  },

  spacing: {
    margin: 20,
    cardPadding: 18,
    cardPaddingHero: 20,
    cardGap: 12,
    sectionGap: 28,
    rowPadding: 13,
    ctaHeight: 58,
    arrowSize: 64,
    arrowSizeCard: 52,
    progressHeight: 4,
    hairline: 0.5,
  },

  type: {
    hero: {
      fontSize: 54,
      fontWeight: '800' as const,
      lineHeight: 50,
      letterSpacing: -2.0,
      textTransform: 'uppercase' as const,
    },
    figure: {
      fontSize: 48,
      fontWeight: '800' as const,
      lineHeight: 48,
      letterSpacing: -1.8,
      fontVariant: ['tabular-nums' as const],
    },
    cardTitle: {
      fontSize: 38,
      fontWeight: '800' as const,
      lineHeight: 36,
      letterSpacing: -1.2,
      textTransform: 'uppercase' as const,
    },
    screenTitle: {
      fontSize: 28,
      fontWeight: '800' as const,
      lineHeight: 30,
      letterSpacing: -0.5,
      textTransform: 'uppercase' as const,
    },
    section: {
      fontSize: 16,
      fontWeight: '800' as const,
      lineHeight: 18,
      letterSpacing: -0.1,
      textTransform: 'uppercase' as const,
    },
    eyebrow: {
      fontSize: 11.5,
      fontWeight: '700' as const,
      lineHeight: 13,
      letterSpacing: 1.3,
      textTransform: 'uppercase' as const,
    },
    rowTitle: {
      fontSize: 16,
      fontWeight: '600' as const,
      lineHeight: 20,
    },
    rowValue: {
      fontSize: 16,
      fontWeight: '800' as const,
      lineHeight: 19,
      fontVariant: ['tabular-nums' as const],
    },
    body: {
      fontSize: 15.5,
      fontWeight: '400' as const,
      lineHeight: 22,
    },
    button: {
      fontSize: 15.5,
      fontWeight: '700' as const,
      lineHeight: 18,
      letterSpacing: 0.6,
      textTransform: 'uppercase' as const,
    },
    meta: {
      fontSize: 12.5,
      fontWeight: '400' as const,
      lineHeight: 16,
    },
    tab: {
      fontSize: 10.5,
      fontWeight: '600' as const,
      lineHeight: 12,
    },
  },
} as const;

export interface AppThemeTokens {
  isDark: boolean;
  isOled: boolean;
  // Core Citron Cadre semantic slots
  background: string;
  surface: string;
  surfaceAlt: string;
  raised: string;
  border: string;
  hairline: string;
  text: string;
  bodyText: string;
  muted: string;
  tertiary: string;
  icon: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  accentOutline: string;
  accentGlow: string;
  tabBarBg: string;
  tabBarBorder: string;
  gridLine: string;
}

/**
 * Returns the centralized Citron Cadre tokens.
 * Per DESIGN.md, dark charcoal-black (#0C0C0D) is the canonical mode.
 * OLED mode deepens only the canvas to #000000 while keeping graphite cards & neon citron intact.
 */
export function getCitronTokens(isOled = false): AppThemeTokens {
  const c = CITRON_CADRE.colors;
  return {
    isDark: true,
    isOled,
    background: isOled ? '#000000' : c.canvas,
    surface: c.surface,
    surfaceAlt: c.raised,
    raised: c.raised,
    border: c.hairline,
    hairline: c.hairline,
    text: c.ink,
    bodyText: c.text,
    muted: c.secondary,
    tertiary: c.tertiary,
    icon: c.ink,
    accent: c.citron,
    onAccent: c.onCitron,
    accentSoft: c.citronWash,
    accentOutline: c.citronOutline,
    accentGlow: c.citronGlow,
    tabBarBg: isOled ? '#000000' : c.canvas,
    tabBarBorder: c.hairline,
    gridLine: c.hairline,
  };
}

/** Splits a short workout/routine name into two punchy stacked uppercase lines. */
export function splitTwoLines(raw: string): [string, string | null] {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  const words = cleaned.split(' ');
  if (words.length <= 1) return [cleaned.toUpperCase(), null];
  if (words.length === 2) return [words[0].toUpperCase(), words[1].toUpperCase()];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' ').toUpperCase(), words.slice(mid).join(' ').toUpperCase()];
}
