import { useEffect } from 'react';
import { Uniwind } from 'uniwind';

import { CITRON_CADRE, getCitronTokens, type AppThemeTokens } from '@/theme/tokens';
import type { ThemeMode } from '@/types/domain';

export { CITRON_CADRE, getCitronTokens };
export type { AppThemeTokens };

export function resolveThemeTokens(
  mode: ThemeMode,
  _systemScheme: 'light' | 'dark' | null | undefined
): AppThemeTokens {
  return getCitronTokens(mode === 'oled');
}

/**
 * Syncs Uniwind theme to Citron Cadre dark canvas (per DESIGN.md, dark is the only mode).
 * OLED deepens only the outer canvas to #000000 while keeping graphite surfaces and #E3FF1F voltage.
 */
export function useSyncUniwindTheme(mode: ThemeMode): AppThemeTokens {
  useEffect(() => {
    try {
      Uniwind.setTheme('dark');
    } catch {
      // Safe guard if Uniwind hasn't registered theme yet in tests/SSR
    }
  }, [mode]);
  return getCitronTokens(mode === 'oled');
}
