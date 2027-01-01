import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Search, Star } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, SafeAreaView, ScrollView, Text, TextInput, View } from 'react-native';

import { MuscleRankBadge } from '@/components/bodygraph/RankBadges';
import { CitronEyebrow } from '@/components/citron/CitronPrimitives';
import { BodyAreaMiniSvg } from '@/components/common/BodyAreaMiniSvg';
import { ExerciseMediaPlayer } from '@/components/common/ExerciseMediaPlayer';
import { BODY_AREAS, TENDON_ANCHORS } from '@/data/catalog';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type { BodyAreaId, Equipment, TendonId } from '@/types/domain';

const C = CITRON_CADRE.colors;
const R = CITRON_CADRE.radii;

const EQUIP_FILTERS: Array<{ id: Equipment | 'all'; label: string }> = [
  { id: 'all', label: 'All Gear' },
  { id: 'barbell', label: 'Barbell' },
  { id: 'dumbbell', label: 'Dumbbell' },
  { id: 'cable', label: 'Cable' },
  { id: 'machine', label: 'Machine' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'band', label: 'Band' },
];

export default function ExerciseLibraryScreen() {
  const router = useRouter();
  const { data, allExercises, exerciseRanks, setExercisePref } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);

  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<BodyAreaId | 'all'>('all');
  const [equipFilter, setEquipFilter] = useState<Equipment | 'all'>('all');
  const [tendonFilter, setTendonFilter] = useState<TendonId | 'all'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyAnimated, setOnlyAnimated] = useState(false);

  const animatedCount = useMemo(
    () => allExercises.filter((e) => e.media?.type === 'dual_pose_webp' || e.media?.type === 'gif').length,
    [allExercises]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises
      .filter((ex) => {
        if (onlyFavorites && !data.exercisePrefs[ex.id]?.isFavorite) return false;
        if (onlyAnimated && ex.media?.type !== 'dual_pose_webp' && ex.media?.type !== 'gif') return false;
        if (muscleFilter !== 'all' && !ex.muscleWeights.some((m) => m.bodyAreaId === muscleFilter)) return false;
        if (equipFilter !== 'all' && ex.equipment !== equipFilter) return false;
        if (tendonFilter !== 'all' && !ex.tendonWeights.some((t) => t.tendonId === tendonFilter)) return false;
        if (!q) return true;
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.aliases.some((a) => a.toLowerCase().includes(q)) ||
          ex.equipment.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const fa = data.exercisePrefs[a.id]?.isFavorite ? 1 : 0;
        const fb = data.exercisePrefs[b.id]?.isFavorite ? 1 : 0;
        if (fa !== fb) return fb - fa;
        const ma = a.mappingConfidence === 'curated' ? 1 : 0;
        const mb = b.mappingConfidence === 'curated' ? 1 : 0;
        if (ma !== mb) return mb - ma;
        return a.name.localeCompare(b.name);
      });
  }, [allExercises, query, muscleFilter, equipFilter, tendonFilter, onlyFavorites, onlyAnimated, data.exercisePrefs]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 10, gap: 12 }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable
            onPress={() => router.back()}
            style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
            <ChevronLeft size={20} color={C.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <CitronEyebrow citron>
              {allExercises.length} MOVES · {animatedCount} ANIMATED
            </CitronEyebrow>
            <Text style={{ color: C.ink, fontSize: 24, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 }}>
              EXERCISE LIBRARY
            </Text>
          </View>
        </View>

        {/* Search */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: C.surface,
            borderRadius: R.input,
            borderWidth: 1,
            borderColor: C.hairline,
            paddingHorizontal: 12,
            height: 44,
            gap: 8,
          }}>
          <Search size={16} color={C.tertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search RDL, bench, incline curl, kettlebell..."
            placeholderTextColor={C.tertiary}
            style={{ flex: 1, color: C.ink, fontSize: 14 }}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '700' }}>Clear</Text>
            </Pressable>
          )}
        </View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, flexShrink: 0 }}>
          <Pressable
            onPress={() => setOnlyAnimated((v) => !v)}
            style={{
              backgroundColor: onlyAnimated ? C.citron : C.raised,
              borderRadius: R.pill,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}>
            <Text style={{ color: onlyAnimated ? C.onCitron : C.text, fontSize: 11.5, fontWeight: '700' }}>
              Animated
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setOnlyFavorites((v) => !v)}
            style={{
              backgroundColor: onlyFavorites ? C.citron : C.raised,
              borderRadius: R.pill,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}>
            <Text style={{ color: onlyFavorites ? C.onCitron : C.text, fontSize: 11.5, fontWeight: '700' }}>
              ★ Favorites
            </Text>
          </Pressable>
          {EQUIP_FILTERS.map((eq) => {
            const active = equipFilter === eq.id;
            return (
              <Pressable
                key={eq.id}
                onPress={() => setEquipFilter(active ? 'all' : eq.id)}
                style={{
                  backgroundColor: active ? C.citron : C.raised,
                  borderRadius: R.pill,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}>
                <Text style={{ color: active ? C.onCitron : C.text, fontSize: 11.5, fontWeight: '700' }}>
                  {eq.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, flexShrink: 0 }}>
          {[{ id: 'all' as const, label: 'All Muscles' }, ...BODY_AREAS].map((area) => {
            const active = muscleFilter === area.id;
            return (
              <Pressable
                key={area.id}
                onPress={() => setMuscleFilter(active && area.id !== 'all' ? 'all' : area.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: active ? C.citronWash : C.surface,
                  borderWidth: active ? 1 : 0,
                  borderColor: C.citron,
                  borderRadius: R.pill,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}>
                {area.id !== 'all' && (
                  <BodyAreaMiniSvg
                    area={area.id}
                    size={17}
                    color={C.citron}
                    gender={data.bodyDisplayPrefs.anatomyGender}
                  />
                )}
                <Text style={{ color: active ? C.citron : C.secondary, fontSize: 11, fontWeight: '700' }}>
                  {area.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, flexShrink: 0 }}>
          <Pressable
            onPress={() => setTendonFilter('all')}
            style={{
              backgroundColor: tendonFilter === 'all' ? C.raised : C.surface,
              borderRadius: R.pill,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}>
            <Text style={{ color: tendonFilter === 'all' ? C.ink : C.tertiary, fontSize: 10.5, fontWeight: '700' }}>
              All Tendons
            </Text>
          </Pressable>
          {TENDON_ANCHORS.map((ta) => {
            const active = tendonFilter === ta.id;
            return (
              <Pressable
                key={ta.id}
                onPress={() => setTendonFilter(active ? 'all' : ta.id)}
                style={{
                  backgroundColor: active ? C.citronWash : C.surface,
                  borderWidth: active ? 1 : 0,
                  borderColor: C.citron,
                  borderRadius: R.pill,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}>
                <Text style={{ color: active ? C.citron : C.tertiary, fontSize: 10.5, fontWeight: '700' }}>
                  {ta.displayName}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={{ color: C.tertiary, fontSize: 11, fontWeight: '600' }}>
          Showing {filtered.length} exercise{filtered.length === 1 ? '' : 's'}
        </Text>
      </View>

      {/* Virtualized Library List */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        initialNumToRender={16}
        maxToRenderPerBatch={16}
        windowSize={7}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 40, gap: 8 }}
        renderItem={({ item }) => {
          const isFav = Boolean(data.exercisePrefs[item.id]?.isFavorite);
          const rankSummary = exerciseRanks.get(item.id);
          const primaryArea = item.muscleWeights[0]?.bodyAreaId;
          const isAnimated = item.media?.type === 'dual_pose_webp' || item.media?.type === 'gif';
          return (
            <Pressable
              onPress={() => router.push(`/exercise/${item.id}`)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: C.surface,
                borderRadius: 16,
                padding: 10,
              }}>
              <ExerciseMediaPlayer media={item.media} name={item.name} mode="thumbnail" size={54} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={{ color: C.secondary, fontSize: 11.5, textTransform: 'capitalize' }} numberOfLines={1}>
                  {item.equipment.replace('_', ' ')}
                  {primaryArea ? ` · ${primaryArea}` : ''}
                  {isAnimated ? ' · Animated' : ' · Hold'}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                  {rankSummary ? (
                    <MuscleRankBadge
                      tier={rankSummary.rank.tier}
                      subTier={rankSummary.rank.subTier}
                      paletteMode={data.bodyDisplayPrefs.rankPaletteMode}
                      compact
                    />
                  ) : null}
                  {item.volumeMultiplier === 2 && (
                    <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700' }}>2× Per-Hand</Text>
                  )}
                </View>
              </View>
              <Pressable
                onPress={() => setExercisePref(item.id, { isFavorite: !isFav })}
                style={{ padding: 6 }}>
                <Star size={16} color={isFav ? C.citron : C.tertiary} fill={isFav ? C.citron : 'transparent'} />
              </Pressable>
              <ChevronRight size={16} color={C.tertiary} />
            </Pressable>
          );
        }}
        ListFooterComponent={
          <Pressable
            onPress={() => Linking.openURL('https://repdb.co').catch(() => {})}
            style={{ paddingVertical: 18, alignItems: 'center' }}>
            <Text style={{ color: C.tertiary, fontSize: 11 }}>
              Exercise data &amp; illustrations by{' '}
              <Text style={{ color: C.citron, fontWeight: '700' }}>RepDB (repdb.co)</Text>
            </Text>
          </Pressable>
        }
      />
    </SafeAreaView>
  );
}
