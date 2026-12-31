import { usePathname, useRouter } from 'expo-router';
import { ArrowRight, Play, Timer } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useSinew } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';

const C = CITRON_CADRE.colors;

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function MinimizedWorkoutBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { data, restTimer, restSecondsLeft } = useSinew();
  const [elapsedSec, setElapsedSec] = useState(0);

  const session = data.activeSession;

  useEffect(() => {
    if (!session || session.isPaused) return;
    const tick = () => {
      const pausedMs = (session.pausedDurationSec ?? 0) * 1000;
      setElapsedSec(Math.floor((Date.now() - Date.parse(session.startedAt) - pausedMs) / 1000));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [session]);

  if (!session || pathname?.includes('/workout/active')) return null;

  return (
    <Pressable
      onPress={() => router.push('/workout/active')}
      style={{
        marginHorizontal: 14,
        marginBottom: 8,
        backgroundColor: C.surface,
        borderColor: C.citronOutline,
        borderWidth: 1.5,
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingVertical: 11,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: C.citron,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Play size={14} color={C.onCitron} fill={C.onCitron} />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: C.ink, fontSize: 14, fontWeight: '800', letterSpacing: -0.2 }}
            numberOfLines={1}>
            {session.name.toUpperCase()}
          </Text>
          <Text
            style={{ color: C.citron, fontSize: 11.5, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
            {session.isPaused ? 'Paused' : `LIVE · ${formatClock(elapsedSec)}`}
          </Text>
        </View>
      </View>

      {restTimer && restSecondsLeft > 0 ? (
        <View
          style={{
            backgroundColor: C.citronWash,
            borderRadius: 9999,
            paddingHorizontal: 10,
            paddingVertical: 5,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
          }}>
          <Timer size={12} color={C.citron} />
          <Text style={{ color: C.citron, fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
            {formatClock(restSecondsLeft)}
          </Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ color: C.ink, fontSize: 12.5, fontWeight: '700' }}>Resume</Text>
          <ArrowRight size={14} color={C.citron} />
        </View>
      )}
    </Pressable>
  );
}
