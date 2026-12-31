import * as Sharing from 'expo-sharing';
import { Share2, X } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, SafeAreaView, Share, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import {
  ANATOMY_FIGURES,
  type AnatomySex,
} from '@/components/bodygraph/anatomyPaths';
import { MUSCLE_TIER_COLORS } from '@/components/bodygraph/RankBadges';
import type { BodyRecoverySummary } from '@/engines/recovery';
import type { AreaRankSummary } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type { BodyAreaId } from '@/types/domain';

const C = CITRON_CADRE.colors;

interface BodygraphShareModalProps {
  visible: boolean;
  sex: AnatomySex;
  mode: 'ranks' | 'freshness';
  areaRanks: Record<BodyAreaId, AreaRankSummary>;
  recovery: BodyRecoverySummary;
  topLabel?: string;
  onClose: () => void;
}

function getFill(
  areaId: BodyAreaId,
  tone: 'primary' | 'secondary' | undefined,
  mode: 'ranks' | 'freshness',
  areaRanks: Record<BodyAreaId, AreaRankSummary>,
  recovery: BodyRecoverySummary
): string {
  if (mode === 'freshness') {
    const st = recovery.areas[areaId]?.status;
    if (st === 'fatigued') return '#E3FF1F';
    if (st === 'recovering') return '#96AB24';
    return tone === 'secondary' ? '#36363E' : '#585863';
  }
  const rank = areaRanks[areaId];
  if (rank && rank.rank.score1000 > 0) return MUSCLE_TIER_COLORS[rank.rank.tier].fg;
  return tone === 'secondary' ? '#36363E' : '#585863';
}

export function BodygraphShareModal({
  visible,
  sex,
  mode,
  areaRanks,
  recovery,
  topLabel,
  onClose,
}: BodygraphShareModalProps) {
  const posterRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [sharing, setSharing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const front = ANATOMY_FIGURES[sex].front;
  const back = ANATOMY_FIGURES[sex].back;

  const daysText =
    recovery.daysSinceLastWorkout === null ? '—' : String(recovery.daysSinceLastWorkout);

  const handleShare = async () => {
    setSharing(true);
    setStatusMsg(null);
    const summaryText = `Sinew Snapshot · ${daysText} days since last workout · ${recovery.freshCount} fresh muscle groups${topLabel ? ` · ${topLabel}` : ''}`;
    try {
      if (Platform.OS === 'web' || !posterRef.current) {
        await Share.share({ message: summaryText });
        setStatusMsg('Shared summary text');
      } else {
        const uri = await captureRef(posterRef.current as unknown as Parameters<typeof captureRef>[0], {
          format: 'png',
          quality: 1,
        });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share Sinew Bodygraph' });
        } else {
          await Share.share({ message: summaryText });
        }
      }
    } catch {
      try {
        await Share.share({ message: summaryText });
      } catch {
        setStatusMsg('Unable to share right now');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(12,12,13,0.98)', justifyContent: 'center', padding: 16 }}>
        <View style={{ gap: 14, alignItems: 'center' }}>
          {/* Close bar */}
          <View style={{ width: '100%', maxWidth: 340, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800', letterSpacing: 0.4 }}>
              SHARE BODYGRAPH POSTER
            </Text>
            <Pressable
              onPress={onClose}
              style={{ width: 34, height: 34, borderRadius: 9999, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
              <X size={18} color={C.ink} />
            </Pressable>
          </View>

          {/* Captured 9:16-style Citron Cadre Poster */}
          <View
            ref={posterRef}
            collapsable={false}
            style={{
              width: '100%',
              maxWidth: 340,
              backgroundColor: C.canvas,
              borderRadius: 24,
              borderWidth: 1.5,
              borderColor: C.citron,
              padding: 18,
              gap: 14,
            }}>
            {/* Top metrics echoing the reference layout */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View>
                <Text style={{ color: C.citron, fontSize: 32, fontWeight: '900', fontVariant: ['tabular-nums'], lineHeight: 34 }}>
                  {daysText}
                </Text>
                <Text style={{ color: C.secondary, fontSize: 9.5, fontWeight: '700', letterSpacing: 0.9, marginTop: 2 }}>
                  DAYS SINCE LAST{'\n'}WORKOUT
                </Text>
              </View>
              <View style={{ alignItems: 'center', paddingTop: 4 }}>
                <Text style={{ color: C.ink, fontSize: 12, fontWeight: '900', letterSpacing: 3.5 }}>SINEW</Text>
                <Text style={{ color: C.tertiary, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }}>
                  {mode === 'freshness' ? 'RECOVERY MAP' : 'ENGINE VS CHASSIS'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: C.ink, fontSize: 32, fontWeight: '900', fontVariant: ['tabular-nums'], lineHeight: 34 }}>
                  {recovery.freshCount}
                </Text>
                <Text style={{ color: C.secondary, fontSize: 9.5, fontWeight: '700', letterSpacing: 0.9, textAlign: 'right', marginTop: 2 }}>
                  FRESH MUSCLE{'\n'}GROUPS
                </Text>
              </View>
            </View>

            {/* Dual Front + Back Sculpted Figures */}
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-evenly',
                alignItems: 'center',
                backgroundColor: '#131316',
                borderRadius: 18,
                paddingVertical: 14,
                borderWidth: 0.5,
                borderColor: C.hairline,
              }}>
              {[
                { label: 'FRONT', fig: front },
                { label: 'BACK', fig: back },
              ].map(({ label, fig }) => (
                <View key={label} style={{ alignItems: 'center', gap: 6 }}>
                  <Svg width={132} height={284} viewBox={fig.viewBox}>
                    <Path d={fig.silhouette} fill="none" stroke="#E3E3EA" strokeWidth={8} strokeOpacity={0.07} strokeLinejoin="round" />
                    <Path d={fig.silhouette} fill="none" stroke="#C9C9D1" strokeWidth={1.6} strokeOpacity={0.5} strokeLinejoin="round" />
                    <Path d={fig.silhouette} fill="#17171B" stroke="#0C0C0E" strokeWidth={1.2} strokeLinejoin="round" />
                    {fig.muscles.map((m) => (
                      <Path
                        key={m.part}
                        d={m.d}
                        fill={getFill(m.areaId, m.tone, mode, areaRanks, recovery)}
                        stroke="#121216"
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                      />
                    ))}
                    <Path d={fig.head} fill="#18181D" stroke="#2F2F36" strokeWidth={1.1} />
                    {fig.details.map((det, idx) =>
                      det.kind === 'hair' ? (
                        <Path key={idx} d={det.d} fill="#25252C" stroke="#101014" strokeWidth={0.9} />
                      ) : (
                        <Path key={idx} d={det.d} fill="none" stroke="#32323B" strokeWidth={1.2} strokeLinecap="round" />
                      )
                    )}
                  </Svg>
                  <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.8 }}>
                    {label}
                  </Text>
                </View>
              ))}
            </View>

            {/* Footer stats */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#E3FF1F' }} />
                  <Text style={{ color: C.secondary, fontSize: 10, fontWeight: '700' }}>
                    {mode === 'freshness' ? 'Fatigued' : 'Active'}
                  </Text>
                </View>
                {mode === 'freshness' && (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#96AB24' }} />
                      <Text style={{ color: C.secondary, fontSize: 10, fontWeight: '700' }}>Recovering</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#585863' }} />
                      <Text style={{ color: C.secondary, fontSize: 10, fontWeight: '700' }}>Fresh</Text>
                    </View>
                  </>
                )}
              </View>
              <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700' }}>
                {topLabel ?? new Date().toISOString().slice(0, 10)}
              </Text>
            </View>
          </View>

          {statusMsg && (
            <Text style={{ color: C.citron, fontSize: 12, fontWeight: '700' }}>{statusMsg}</Text>
          )}

          <Pressable
            disabled={sharing}
            onPress={handleShare}
            style={{
              width: '100%',
              maxWidth: 340,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: C.citron,
              borderRadius: 9999,
              paddingVertical: 13,
            }}>
            <Share2 size={16} color={C.onCitron} />
            <Text style={{ color: C.onCitron, fontSize: 14, fontWeight: '800' }}>
              {sharing ? 'Preparing Poster…' : 'Share PNG Poster'}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
