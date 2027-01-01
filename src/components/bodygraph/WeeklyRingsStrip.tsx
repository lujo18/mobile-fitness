import React from 'react';
import { Text, View } from 'react-native';

import { ActivityRingCluster } from '@/components/bodygraph/ActivityRingCluster';
import type { DailyRingPoint } from '@/store/slices/weeklyStats';
import { CITRON_CADRE } from '@/theme/tokens';
import type { RankPaletteMode } from '@/types/domain';

const C = CITRON_CADRE.colors;

/** Apple Watch Fitness-inspired 7-day mini concentric ring strip. */
export function WeeklyRingsStrip({
  days,
  paletteMode = 'vivid',
}: {
  days: DailyRingPoint[];
  paletteMode?: RankPaletteMode;
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      {days.map((d) => (
        <View
          key={d.dateStr}
          style={{
            alignItems: 'center',
            gap: 5,
            paddingVertical: 6,
            paddingHorizontal: 3,
            borderRadius: 12,
            backgroundColor: d.isToday ? 'rgba(227,255,31,0.09)' : 'transparent',
            borderWidth: d.isToday ? 0.75 : 0,
            borderColor: d.isToday ? 'rgba(227,255,31,0.45)' : 'transparent',
          }}>
          <Text
            style={{
              color: d.isToday ? C.citron : C.tertiary,
              fontSize: 10,
              fontWeight: '800',
            }}>
            {d.weekdayLabel}
          </Text>
          <ActivityRingCluster
            size={36}
            strokeWidth={3.5}
            rings={[
              {
                id: `w_s_${d.dateStr}`,
                label: '',
                valueText: '',
                progress: d.strengthProgress,
                colors: paletteMode === 'vivid' ? ['#68A4FF', '#3B82F6'] : ['#FFFFFF', '#A1A1AA'],
                trackColor: 'rgba(104,164,255,0.16)',
              },
              {
                id: `w_t_${d.dateStr}`,
                label: '',
                valueText: '',
                progress: d.tendonProgress,
                colors: ['#E3FF1F', '#84CC16'],
                trackColor: 'rgba(227,255,31,0.14)',
              },
              {
                id: `w_r_${d.dateStr}`,
                label: '',
                valueText: '',
                progress: d.recoveryProgress,
                colors: paletteMode === 'vivid' ? ['#5EEAD4', '#0F766E'] : ['#C4DC20', '#5B6718'],
                trackColor: 'rgba(94,234,212,0.14)',
              },
            ]}
          />
        </View>
      ))}
    </View>
  );
}
