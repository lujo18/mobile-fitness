import { Image } from 'expo-image';
import { Dumbbell, Pause, Play } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';

import { CITRON_CADRE } from '@/theme/tokens';
import type { ExerciseMedia } from '@/types/domain';

const C = CITRON_CADRE.colors;

interface ExerciseMediaPlayerProps {
  media?: ExerciseMedia;
  name: string;
  mode?: 'hero' | 'thumbnail';
  size?: number;
  autoPlay?: boolean;
  style?: ViewStyle;
}

/**
 * Animated dual-pose exercise demonstration player (RepDB 512×512 WebP start ↔ peak frames, or GIF).
 * Uses expo-image disk caching for offline gyms & falls back to a Citron Cadre dumbbell glyph on error.
 */
export function ExerciseMediaPlayer({
  media,
  name,
  mode = 'hero',
  size = 52,
  autoPlay = true,
  style,
}: ExerciseMediaPlayerProps) {
  const frames = media?.frames ?? [];
  const isDual = frames.length >= 2;
  const isGif = media?.type === 'gif';
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(autoPlay && isDual);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setFrameIdx(0);
    setErrored(false);
    setPlaying(autoPlay && frames.length >= 2);
  }, [media?.matchedId, frames.length, autoPlay]);

  useEffect(() => {
    if (!playing || !isDual || errored) return;
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev === 0 ? 1 : 0));
    }, 1050);
    return () => clearInterval(id);
  }, [playing, isDual, errored]);

  if (mode === 'thumbnail') {
    const thumbUri = frames[0];
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: 12,
            backgroundColor: C.raised,
            borderWidth: 1,
            borderColor: C.hairline,
            padding: thumbUri && !errored ? 2 : 0,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          },
          style,
        ]}>
        {thumbUri && !errored ? (
          <View
            style={{
              width: '100%',
              height: '100%',
              borderRadius: 9,
              backgroundColor: '#E8F2F7',
              overflow: 'hidden',
            }}>
            <Image
              source={{ uri: thumbUri }}
              cachePolicy="disk"
              contentFit="cover"
              transition={120}
              style={{ width: '100%', height: '100%' }}
              accessibilityLabel={`${name} form preview`}
              onError={() => setErrored(true)}
            />
          </View>
        ) : (
          <Dumbbell size={Math.round(size * 0.4)} color={C.secondary} />
        )}
        {isDual && !errored && (
          <View
            style={{
              position: 'absolute',
              right: 3,
              bottom: 3,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: C.citron,
              borderWidth: 1,
              borderColor: C.onCitron,
            }}
          />
        )}
      </View>
    );
  }

  // Hero animated player mode
  const activeUri = frames[frameIdx] ?? frames[0];

  return (
    <View
      style={[
        {
          borderRadius: 20,
          overflow: 'hidden',
          backgroundColor: '#16161A',
          borderWidth: 1,
          borderColor: C.hairline,
          position: 'relative',
          height: 274,
          padding: activeUri && !errored ? 10 : 0,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}>
      {activeUri && !errored ? (
        <View
          style={{
            width: '100%',
            height: '100%',
            borderRadius: 14,
            backgroundColor: '#E9F2F7',
            overflow: 'hidden',
          }}>
          <Image
            source={{ uri: activeUri }}
            cachePolicy="disk"
            contentFit="contain"
            transition={80}
            style={{ width: '100%', height: '100%' }}
            accessibilityLabel={`${name} exercise demonstration`}
            onError={() => setErrored(true)}
          />
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 8, padding: 20 }}>
          <Dumbbell size={36} color={C.secondary} />
          <Text style={{ color: C.secondary, fontSize: 12.5, textAlign: 'center' }}>
            Offline — form illustration unavailable
          </Text>
        </View>
      )}

      {/* Preload secondary frame invisibly so flipping has zero flicker */}
      {isDual && frames[1] && !errored && (
        <Image
          source={{ uri: frameIdx === 0 ? frames[1] : frames[0] }}
          cachePolicy="disk"
          style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
        />
      )}

      {/* Top-left Phase Pill */}
      {activeUri && !errored && (
        <View
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            backgroundColor: C.onCitron,
            borderRadius: 9999,
            paddingHorizontal: 10,
            paddingVertical: 5,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}>
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: isDual && frameIdx === 1 ? C.citron : C.ink,
            }}
          />
          <Text
            style={{
              color: C.citron,
              fontSize: 10,
              fontWeight: '800',
              letterSpacing: 1,
              textTransform: 'uppercase',
            }}>
            {isGif ? 'DEMO LOOP' : isDual ? (frameIdx === 0 ? 'START' : 'PEAK') : 'HOLD POSE'}
          </Text>
        </View>
      )}

      {/* Top-right Attribution tag */}
      {media?.source === 'repdb' && activeUri && !errored && (
        <View
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            backgroundColor: 'rgba(12,12,13,0.72)',
            borderRadius: 9999,
            paddingHorizontal: 8,
            paddingVertical: 4,
          }}>
          <Text style={{ color: C.text, fontSize: 9.5, fontWeight: '700' }}>RepDB</Text>
        </View>
      )}

      {/* Bottom Interactive Controls (dual-pose only) */}
      {isDual && activeUri && !errored && (
        <View
          style={{
            position: 'absolute',
            right: 12,
            bottom: 12,
            left: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[0, 1].map((idx) => (
              <Pressable
                key={idx}
                onPress={() => {
                  setPlaying(false);
                  setFrameIdx(idx);
                }}
                style={{
                  backgroundColor: frameIdx === idx ? C.citron : 'rgba(12,12,13,0.75)',
                  borderRadius: 9999,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}>
                <Text
                  style={{
                    color: frameIdx === idx ? C.onCitron : C.ink,
                    fontSize: 10,
                    fontWeight: '800',
                  }}>
                  {idx === 0 ? '1 · START' : '2 · PEAK'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => setPlaying((p) => !p)}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: C.citron,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {playing ? (
              <Pause size={15} color={C.onCitron} fill={C.onCitron} />
            ) : (
              <Play size={15} color={C.onCitron} fill={C.onCitron} />
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}
