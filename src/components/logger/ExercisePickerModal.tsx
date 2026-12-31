import { Button, Chip, Input } from 'heroui-native';
import { Plus, Search, Star, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, SafeAreaView, ScrollView, Switch, Text, View } from 'react-native';

import { ExerciseMediaPlayer } from '@/components/common/ExerciseMediaPlayer';
import { BODY_AREAS, TENDON_ANCHORS } from '@/data/catalog';
import { useSinew } from '@/store/sinewStore';
import type { BodyAreaId, Equipment, Exercise, LoadMode, TendonId } from '@/types/domain';

const EQUIP_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'curated', label: 'Curated' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'barbell', label: 'Barbell' },
  { id: 'dumbbell', label: 'Dumbbell' },
  { id: 'cable', label: 'Cable' },
  { id: 'machine', label: 'Machine' },
  { id: 'bodyweight', label: 'Bodyweight' },
];

export function ExercisePickerModal({
  visible,
  title = 'Add Exercise',
  multiSelect = false,
  onClose,
  onSelect,
  onSelectMultiple,
}: {
  visible: boolean;
  title?: string;
  multiSelect?: boolean;
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
  onSelectMultiple?: (exercises: Exercise[]) => void;
}) {
  const { allExercises, data, setExercisePref, createCustomExercise } = useSinew();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [creating, setCreating] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const confirmMulti = () => {
    const picked = selectedIds
      .map((id) => allExercises.find((e) => e.id === id))
      .filter((e): e is Exercise => Boolean(e));
    if (picked.length > 0) {
      if (onSelectMultiple) onSelectMultiple(picked);
      else picked.forEach((e) => onSelect(e));
    }
    setSelectedIds([]);
    onClose();
  };

  // Custom exercise builder state
  const [newName, setNewName] = useState('');
  const [newEquip, setNewEquip] = useState<Equipment>('dumbbell');
  const [doubleVol, setDoubleVol] = useState(true);
  const [isUni, setIsUni] = useState(false);
  const [newArea, setNewArea] = useState<BodyAreaId>('chest');
  const [newTendon, setNewTendon] = useState<TendonId>('shoulder_complex');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises
      .filter((ex) => {
        if (filter === 'curated' && ex.mappingConfidence !== 'curated') return false;
        if (filter === 'favorites' && !data.exercisePrefs[ex.id]?.isFavorite) return false;
        if (['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight'].includes(filter) && ex.equipment !== filter) {
          return false;
        }
        if (!q) return true;
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.aliases.some((a) => a.toLowerCase().includes(q)) ||
          ex.muscleWeights.some((m) => m.bodyAreaId.includes(q))
        );
      })
      .sort((a, b) => {
        const favA = data.exercisePrefs[a.id]?.isFavorite ? 1 : 0;
        const favB = data.exercisePrefs[b.id]?.isFavorite ? 1 : 0;
        if (favA !== favB) return favB - favA;
        if (a.mappingConfidence === 'curated' && b.mappingConfidence !== 'curated') return -1;
        if (b.mappingConfidence === 'curated' && a.mappingConfidence !== 'curated') return 1;
        return a.name.localeCompare(b.name);
      });
  }, [allExercises, query, filter, data.exercisePrefs]);

  const handleCreate = () => {
    if (!newName.trim()) return;
    const loadMode: LoadMode =
      newEquip === 'dumbbell' || newEquip === 'kettlebell'
        ? 'dumbbell_per_hand'
        : newEquip === 'barbell' || newEquip === 'ez_bar'
          ? 'barbell_total'
          : newEquip === 'bodyweight'
            ? 'bodyweight_plus'
            : 'machine_stack';
    const created = createCustomExercise({
      name: newName,
      equipment: newEquip,
      loadMode,
      volumeMultiplier: doubleVol ? 2 : 1,
      isUnilateral: isUni,
      primaryArea: newArea,
      primaryTendon: newTendon,
    });
    setNewName('');
    setCreating(false);
    onSelect(created);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-row items-center justify-between px-4 pt-3 pb-2">
          <Text className="text-xl font-bold text-foreground">{creating ? 'New Exercise' : title}</Text>
          <View className="flex-row items-center gap-2">
            {!creating && (
              <Button size="sm" variant="secondary" onPress={() => setCreating(true)}>
                <Plus size={14} color="#E3FF1F" />
                <Button.Label>Custom</Button.Label>
              </Button>
            )}
            <Pressable onPress={() => { setCreating(false); onClose(); }} className="rounded-full bg-default p-2">
              <X size={18} color="#6C6C73" />
            </Pressable>
          </View>
        </View>

        {creating ? (
          <ScrollView className="flex-1 px-4 pt-2" contentContainerStyle={{ gap: 14, paddingBottom: 40 }}>
            <View>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Name</Text>
              <Input
                placeholder="e.g. Cable Bayesian Curl"
                value={newName}
                onChangeText={setNewName}
              />
            </View>

            <View>
              <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Equipment</Text>
              <View className="flex-row flex-wrap gap-2">
                {(['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell'] as Equipment[]).map((eq) => (
                  <Chip
                    key={eq}
                    variant={newEquip === eq ? 'primary' : 'secondary'}
                    onPress={() => {
                      setNewEquip(eq);
                      // Auto-check double volume for dumbbell / kettlebell!
                      setDoubleVol(eq === 'dumbbell' || eq === 'kettlebell');
                    }}>
                    <Chip.Label className="capitalize">{eq}</Chip.Label>
                  </Chip>
                ))}
              </View>
            </View>

            <View className="flex-row items-center justify-between rounded-2xl bg-surface-secondary p-4">
              <View className="flex-1 pr-3">
                <Text className="text-sm font-bold text-foreground">Double Volume (Per-Hand)</Text>
                <Text className="text-xs text-muted">
                  Counts 10 reps on screen, 2× tonnage in stats. Auto-checked for dumbbells.
                </Text>
              </View>
              <Switch value={doubleVol} onValueChange={setDoubleVol} />
            </View>

            <View className="flex-row items-center justify-between rounded-2xl bg-surface-secondary p-4">
              <View className="flex-1 pr-3">
                <Text className="text-sm font-bold text-foreground">Unilateral (Single Limb)</Text>
                <Text className="text-xs text-muted">Enables optional L/R side tracking.</Text>
              </View>
              <Switch value={isUni} onValueChange={setIsUni} />
            </View>

            <View>
              <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Primary Muscle Area</Text>
              <View className="flex-row flex-wrap gap-2">
                {BODY_AREAS.map((a) => (
                  <Chip
                    key={a.id}
                    variant={newArea === a.id ? 'primary' : 'secondary'}
                    size="sm"
                    onPress={() => setNewArea(a.id)}>
                    <Chip.Label>{a.label}</Chip.Label>
                  </Chip>
                ))}
              </View>
            </View>

            <View>
              <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Linked Tendon Anchor</Text>
              <View className="flex-row flex-wrap gap-2">
                {TENDON_ANCHORS.map((t) => (
                  <Chip
                    key={t.id}
                    variant={newTendon === t.id ? 'primary' : 'secondary'}
                    size="sm"
                    onPress={() => setNewTendon(t.id)}>
                    <Chip.Label>{t.displayName}</Chip.Label>
                  </Chip>
                ))}
              </View>
            </View>

            <Button className="mt-2" onPress={handleCreate}>
              <Button.Label>Save & Add Exercise</Button.Label>
            </Button>
          </ScrollView>
        ) : (
          <>
            <View className="px-4 pb-2">
              <View className="flex-row items-center rounded-2xl bg-surface-secondary px-3">
                <Search size={16} color="#6C6C73" />
                <Input
                  className="flex-1 border-0 bg-transparent"
                  style={{ width: '100%', minWidth: 0 }}
                  placeholder={`Search ${allExercises.length} exercises (e.g. RDL, Bench, Curl)...`}
                  value={query}
                  onChangeText={setQuery}
                />
              </View>
            </View>

            <View style={{ flexGrow: 0, flexShrink: 0, height: 42 }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
                {EQUIP_FILTERS.map((f) => (
                  <Chip
                    key={f.id}
                    size="sm"
                    variant={filter === f.id ? 'primary' : 'secondary'}
                    onPress={() => setFilter(f.id)}>
                    <Chip.Label>{f.label}</Chip.Label>
                  </Chip>
                ))}
              </ScrollView>
            </View>

            <FlatList
              data={filtered}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: multiSelect ? 96 : 40 }}
              ItemSeparatorComponent={() => <View className="h-2" />}
              renderItem={({ item }) => {
                const isFav = Boolean(data.exercisePrefs[item.id]?.isFavorite);
                const isSelected = selectedIds.includes(item.id);
                const primaryMuscle = item.muscleWeights[0]?.bodyAreaId ?? '';
                return (
                  <Pressable
                    onPress={() => {
                      if (multiSelect) {
                        toggleSelect(item.id);
                      } else {
                        onSelect(item);
                        onClose();
                      }
                    }}
                    style={
                      isSelected
                        ? { borderWidth: 1.5, borderColor: '#E3FF1F', backgroundColor: 'rgba(227,255,31,0.12)' }
                        : undefined
                    }
                    className={`flex-row items-center justify-between gap-2.5 rounded-2xl px-3 py-2.5 ${
                      isSelected ? '' : 'bg-surface-secondary'
                    }`}>
                    <ExerciseMediaPlayer media={item.media} name={item.name} mode="thumbnail" size={44} />
                    <View className="flex-1 pr-2">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                          {item.name}
                        </Text>
                        {item.mappingConfidence === 'curated' && (
                          <Chip size="sm" variant="soft" color="success">
                            <Chip.Label className="text-[10px]">Curated</Chip.Label>
                          </Chip>
                        )}
                        {!item.isSystem && (
                          <Chip size="sm" variant="soft" color="warning">
                            <Chip.Label className="text-[10px]">Custom</Chip.Label>
                          </Chip>
                        )}
                      </View>
                      <Text className="mt-0.5 text-xs capitalize text-muted">
                        {primaryMuscle} · {item.equipment}
                        {item.volumeMultiplier === 2 ? ' · 2× vol' : ''}
                      </Text>
                    </View>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        setExercisePref(item.id, { isFavorite: !isFav });
                      }}
                      className="p-2">
                      <Star
                        size={18}
                        color={isFav ? '#E3FF1F' : '#6C6C73'}
                        fill={isFav ? '#E3FF1F' : 'transparent'}
                      />
                    </Pressable>
                  </Pressable>
                );
              }}
            />

            {multiSelect && selectedIds.length > 0 && (
              <View className="border-t border-[#303034] bg-background px-4 py-3">
                <Button onPress={confirmMulti}>
                  <Plus size={16} color="#0C0C0D" />
                  <Button.Label>Add Selected ({selectedIds.length})</Button.Label>
                </Button>
              </View>
            )}
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}
