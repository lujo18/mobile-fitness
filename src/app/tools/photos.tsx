import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import { Camera, ChevronLeft, Columns2, ImagePlus, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Image, Platform, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { type ProgressPhoto, useSinew } from '@/store/sinewStore';

const POSES: Array<{ id: ProgressPhoto['pose']; label: string }> = [
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'side', label: 'Side' },
  { id: 'other', label: 'Other' },
];

export default function ProgressPhotosScreen() {
  const router = useRouter();
  const { data, addProgressPhoto, deleteProgressPhoto } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);

  const [selectedPose, setSelectedPose] = useState<ProgressPhoto['pose']>('front');
  const [filterPose, setFilterPose] = useState<'all' | ProgressPhoto['pose']>('all');
  const [noteDraft, setNoteDraft] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const filteredPhotos = useMemo(
    () =>
      filterPose === 'all'
        ? data.progressPhotos
        : data.progressPhotos.filter((ph) => ph.pose === filterPose),
    [data.progressPhotos, filterPose]
  );

  const comparePair = useMemo(() => {
    if (compareIds.length !== 2) return null;
    const a = data.progressPhotos.find((p) => p.id === compareIds[0]);
    const b = data.progressPhotos.find((p) => p.id === compareIds[1]);
    if (!a || !b) return null;
    return Date.parse(a.recordedAt) <= Date.parse(b.recordedAt) ? [a, b] : [b, a];
  }, [compareIds, data.progressPhotos]);

  const pickPhoto = async (source: 'library' | 'camera') => {
    setStatusMsg(null);
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setStatusMsg('Camera permission is needed to take a photo.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.75,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          addProgressPhoto(res.assets[0].uri, selectedPose, noteDraft);
          setNoteDraft('');
          setStatusMsg('Photo saved locally on device.');
        }
        return;
      }

      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted && Platform.OS !== 'web') {
        setStatusMsg('Photo library permission is needed to select a photo.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.75,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        addProgressPhoto(res.assets[0].uri, selectedPose, noteDraft);
        setNoteDraft('');
        setStatusMsg('Photo saved locally on device.');
      }
    } catch {
      setStatusMsg('Could not open photo picker.');
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 16 }}>
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="rounded-full bg-surface-secondary p-2">
            <ChevronLeft size={20} color={tokens.icon} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-2xl font-extrabold text-foreground">Progress Photos</Text>
            <Text className="text-xs text-muted">100% local on-device gallery · before/after compare</Text>
          </View>
        </View>

        {/* Add Photo Card */}
        <Card className="gap-3 p-4">
          <Text className="text-xs font-bold uppercase text-muted">Add Check-In Photo</Text>
          <View className="flex-row flex-wrap gap-2">
            {POSES.map((pose) => (
              <Chip
                key={pose.id}
                size="sm"
                variant={selectedPose === pose.id ? 'primary' : 'secondary'}
                onPress={() => setSelectedPose(pose.id)}>
                <Chip.Label>{pose.label}</Chip.Label>
              </Chip>
            ))}
          </View>
          <Input
            className="border border-[#303034]"
            style={{ width: '100%', minWidth: 0 }}
            placeholder="Optional note (e.g. Week 4)"
            value={noteDraft}
            onChangeText={setNoteDraft}
          />
          <View className="flex-row gap-2">
            <Button className="flex-1" onPress={() => pickPhoto('library')}>
              <ImagePlus size={15} color="#0C0C0D" />
                    <Button.Label>Choose Photo</Button.Label>
            </Button>
            {Platform.OS !== 'web' && (
              <Button variant="secondary" onPress={() => pickPhoto('camera')}>
                <Camera size={15} color={tokens.accent} />
                <Button.Label>Camera</Button.Label>
              </Button>
            )}
          </View>
          {statusMsg && <Text className="text-xs font-semibold text-[#E3FF1F]">{statusMsg}</Text>}
        </Card>

        {/* Before / After Comparison */}
        {comparePair && (
          <Card className="gap-3 border border-[#E3FF1F]/60 p-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Columns2 size={15} color={tokens.accent} />
                <Text className="text-sm font-bold text-foreground">Before / After Compare</Text>
              </View>
              <Pressable onPress={() => setCompareIds([])}>
                <Text className="text-xs font-semibold text-muted">Clear</Text>
              </Pressable>
            </View>
            <View className="flex-row gap-2">
              {comparePair.map((ph, idx) => (
                <View key={ph.id} className="flex-1 gap-1">
                  <Image
                    source={{ uri: ph.uri }}
                    style={{ width: '100%', height: 210, borderRadius: 12 }}
                    resizeMode="cover"
                  />
                  <Text className="text-center text-[11px] font-bold text-foreground">
                    {idx === 0 ? 'Before' : 'After'} · {ph.recordedAt.slice(0, 10)}
                  </Text>
                  <Text className="text-center text-[10px] capitalize text-muted">{ph.pose}</Text>
                </View>
              ))}
            </View>
          </Card>
        )}

        {/* Filter Chips */}
        <View className="flex-row items-center justify-between">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[{ id: 'all' as const, label: 'All' }, ...POSES].map((item) => (
              <Chip
                key={item.id}
                size="sm"
                variant={filterPose === item.id ? 'primary' : 'secondary'}
                onPress={() => setFilterPose(item.id)}>
                <Chip.Label>{item.label}</Chip.Label>
              </Chip>
            ))}
          </ScrollView>
        </View>

        {/* Gallery */}
        {filteredPhotos.length === 0 ? (
          <Card className="items-center gap-2 p-6">
            <Camera size={28} color={tokens.muted} />
            <Text className="text-sm font-bold text-foreground">No progress photos yet</Text>
            <Text className="text-center text-xs text-muted">
              Add two or more photos to unlock side-by-side Before/After comparison. Photos never leave your device.
            </Text>
          </Card>
        ) : (
          <View className="gap-2">
            {data.progressPhotos.length >= 2 && !comparePair && (
              <Text className="text-[11px] text-muted">
                Tip: Tap Compare on any 2 photos to view them side by side.
              </Text>
            )}
            <View className="flex-row flex-wrap gap-2.5">
              {filteredPhotos.map((ph) => {
                const isCompared = compareIds.includes(ph.id);
                return (
                  <Card
                    key={ph.id}
                    className={`w-[48%] gap-2 overflow-hidden p-2 ${
                      isCompared ? 'border border-[#E3FF1F]' : ''
                    }`}>
                    <Image
                      source={{ uri: ph.uri }}
                      style={{ width: '100%', height: 170, borderRadius: 10 }}
                      resizeMode="cover"
                    />
                    <View className="flex-row items-center justify-between">
                      <View className="min-w-0 flex-1">
                        <Text className="text-xs font-bold capitalize text-foreground">{ph.pose}</Text>
                        <Text className="text-[10px] text-muted">{ph.recordedAt.slice(0, 10)}</Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          setCompareIds((prev) => prev.filter((id) => id !== ph.id));
                          deleteProgressPhoto(ph.id);
                        }}
                        className="rounded-lg bg-[#262629] p-1.5">
                        <Trash2 size={13} color="#A9A9AF" />
                      </Pressable>
                    </View>
                    {ph.note ? (
                      <Text className="text-[11px] text-muted" numberOfLines={2}>
                        {ph.note}
                      </Text>
                    ) : null}
                    {data.progressPhotos.length >= 2 && (
                      <Pressable
                        onPress={() => toggleCompare(ph.id)}
                        className={`items-center rounded-lg py-1.5 ${
                          isCompared ? 'bg-[#E3FF1F]' : 'bg-surface-secondary'
                        }`}>
                        <Text
                          className={`text-[10px] font-bold ${
                            isCompared ? 'text-slate-950' : 'text-foreground'
                          }`}>
                          {isCompared ? 'Selected' : 'Compare'}
                        </Text>
                      </Pressable>
                    )}
                  </Card>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
