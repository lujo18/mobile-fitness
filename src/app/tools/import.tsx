import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { Button, Card, Chip } from 'heroui-native';
import { CheckCircle2, ChevronLeft, FileUp, Plus, Trash2, Upload } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Pressable, SafeAreaView, ScrollView, Text, TextInput, View } from 'react-native';

import { ExercisePickerModal } from '@/components/logger/ExercisePickerModal';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { parseWorkoutCsv, type ParsedImportResult } from '@/services/csvImporter';
import { useSinew } from '@/store/sinewStore';
import type { Exercise } from '@/types/domain';

const SAMPLE_CSV = `Date,Workout Name,Exercise Name,Set Order,Weight,Reps,RPE
2026-12-20 08:30:00,Push Day,Bench Press (Barbell),1,185,6,8
2026-12-20 08:30:00,Push Day,Bench Press (Barbell),2,185,6,8.5
2026-12-20 08:30:00,Push Day,Overhead Press (Barbell),1,115,8,8`;

export default function ImportCsvScreen() {
  const router = useRouter();
  const {
    data,
    allExercises,
    exerciseMap,
    createCustomExercise,
    importParsedWorkouts,
    clearImportedSessions,
  } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);

  const [rawCsv, setRawCsv] = useState('');
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [manualMap, setManualMap] = useState<Record<string, string>>({});
  const [skippedNames, setSkippedNames] = useState<Record<string, boolean>>({});
  const [pickerForRawName, setPickerForRawName] = useState<string | null>(null);
  const [dbPerHand, setDbPerHand] = useState(true);
  const [resultBanner, setResultBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const importedCountExisting = data.sessions.filter((s) => s.isImported).length;

  const runParse = (text: string) => {
    setErrorMsg(null);
    setResultBanner(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setErrorMsg('Paste CSV content or pick a .csv file first.');
      return;
    }
    const res = parseWorkoutCsv(trimmed, allExercises, data.profile.preferredUnit);
    if (res.workouts.length === 0) {
      setErrorMsg('No workout rows detected. Ensure the CSV includes Date, Exercise Name, Weight, and Reps.');
      setParsed(null);
      return;
    }
    setParsed(res);
    setManualMap({});
    setSkippedNames({});
  };

  const handlePickFile = async () => {
    setErrorMsg(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      let text = '';
      if (Platform.OS === 'web' && asset.file) {
        text = await asset.file.text();
      } else {
        const resp = await fetch(asset.uri);
        text = await resp.text();
      }
      setRawCsv(text);
      runParse(text);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read selected file.');
    }
  };

  const handleCreateCustomFor = (rawName: string) => {
    const isDb = /dumbbell|db\b|kettlebell|kb\b/i.test(rawName);
    const created = createCustomExercise({
      name: rawName,
      equipment: isDb ? 'dumbbell' : 'other',
      loadMode: isDb ? 'dumbbell_per_hand' : 'machine_stack',
      volumeMultiplier: isDb ? 2 : 1,
      isUnilateral: isDb,
      primaryArea: 'chest',
      primaryTendon: 'shoulder_complex',
    });
    setManualMap((prev) => ({ ...prev, [rawName]: created.id }));
    setSkippedNames((prev) => {
      const next = { ...prev };
      delete next[rawName];
      return next;
    });
  };

  const handleImport = () => {
    if (!parsed) return;
    const filteredManual: Record<string, string> = {};
    for (const [k, v] of Object.entries(manualMap)) {
      if (!skippedNames[k]) filteredManual[k] = v;
    }
    const { importedCount, skippedDuplicates } = importParsedWorkouts(parsed, filteredManual, { dbPerHand });
    setResultBanner(
      `Imported ${importedCount} workout${importedCount === 1 ? '' : 's'}${
        skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicate${skippedDuplicates === 1 ? '' : 's'} skipped)` : ''
      }.`
    );
    setParsed(null);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 16 }}>
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="rounded-full bg-surface-secondary p-2">
            <ChevronLeft size={20} color={tokens.icon} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-2xl font-extrabold text-foreground">Import Workouts</Text>
            <Text className="text-xs text-muted">Strong, Hevy, or generic RFC-4180 CSV</Text>
          </View>
        </View>

        {resultBanner && (
          <Card className="flex-row items-center gap-2.5 border border-[#E3FF1F]/60 p-4">
            <CheckCircle2 size={18} color="#E3FF1F" />
            <Text className="flex-1 text-sm font-semibold text-foreground">{resultBanner}</Text>
          </Card>
        )}

        {errorMsg && (
          <Card className="border border-[#E3FF1F]/50 p-3.5">
            <Text className="text-xs font-semibold text-[#E9E9EC]">{errorMsg}</Text>
          </Card>
        )}

        {/* Source Input */}
        <Card className="gap-3 p-4">
          <View className="flex-row gap-2">
            <Button className="flex-1" variant="secondary" onPress={handlePickFile}>
              <FileUp size={15} color={tokens.accent} />
              <Button.Label>Choose CSV File</Button.Label>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onPress={() => {
                setRawCsv(SAMPLE_CSV);
                runParse(SAMPLE_CSV);
              }}>
              <Button.Label>Try Sample</Button.Label>
            </Button>
          </View>

          <Text className="text-[11px] font-bold uppercase text-muted">Or Paste CSV Text</Text>
          <TextInput
            multiline
            numberOfLines={5}
            value={rawCsv}
            onChangeText={setRawCsv}
            placeholder="Date,Workout Name,Exercise Name,Set Order,Weight,Reps..."
            placeholderTextColor="#6C6C73"
            style={{
              minHeight: 110,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: tokens.border,
              backgroundColor: tokens.surfaceAlt,
              color: tokens.text,
              padding: 12,
              fontSize: 12,
              textAlignVertical: 'top',
            }}
          />
          <Button onPress={() => runParse(rawCsv)}>
            <Upload size={15} color="#0C0C0D" />
                    <Button.Label>Parse & Preview</Button.Label>
          </Button>
        </Card>

        {/* Preview & Mapping */}
        {parsed && (
          <Card className="gap-3 p-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-foreground">
                Preview: {parsed.workouts.length} workout{parsed.workouts.length === 1 ? '' : 's'}
              </Text>
              <Chip size="sm" variant="soft" color="accent">
                <Chip.Label className="text-[10px] uppercase">
                  {parsed.source.replace('_', ' ')} · {parsed.detectedUnit}
                </Chip.Label>
              </Chip>
            </View>

            <Text className="text-xs text-muted">
              Auto-matched {Object.keys(parsed.autoMatched).length} of {parsed.uniqueExerciseNames.length} exercises.
              Map, create, or skip any unmatched names below.
            </Text>

            <View className="flex-row items-center justify-between gap-2 rounded-xl bg-surface-secondary px-3 py-2">
              <Text className="flex-1 text-[11px] font-medium text-foreground">
                Dumbbells logged as:
              </Text>
              <View className="flex-row gap-1.5">
                <Chip size="sm" variant={dbPerHand ? 'primary' : 'secondary'} onPress={() => setDbPerHand(true)}>
                  <Chip.Label className="text-[10px]">Per-hand (2×)</Chip.Label>
                </Chip>
                <Chip size="sm" variant={!dbPerHand ? 'primary' : 'secondary'} onPress={() => setDbPerHand(false)}>
                  <Chip.Label className="text-[10px]">Combined (1×)</Chip.Label>
                </Chip>
              </View>
            </View>

            {parsed.unmatchedNames.length > 0 && (
              <View className="gap-2.5 border-t border-[#303034] pt-2.5">
                <Text className="text-xs font-bold uppercase text-[#E3FF1F]">
                  Unmatched Exercises ({parsed.unmatchedNames.length})
                </Text>
                {parsed.unmatchedNames.map((rawName) => {
                  const mappedId = manualMap[rawName];
                  const isSkipped = skippedNames[rawName];
                  const mappedEx = mappedId ? exerciseMap.get(mappedId) : null;
                  return (
                    <View key={rawName} className="gap-2 rounded-xl bg-surface-secondary p-3">
                      <View className="flex-row items-center justify-between">
                        <Text className="flex-1 text-sm font-semibold text-foreground" numberOfLines={1}>
                          {rawName}
                        </Text>
                        {mappedEx && !isSkipped && (
                          <Chip size="sm" variant="soft" color="success">
                            <Chip.Label className="text-[10px]">→ {mappedEx.name}</Chip.Label>
                          </Chip>
                        )}
                        {isSkipped && (
                          <Chip size="sm" variant="secondary">
                            <Chip.Label className="text-[10px]">Skipped</Chip.Label>
                          </Chip>
                        )}
                      </View>
                      <View className="flex-row flex-wrap gap-1.5">
                        <Button size="sm" variant="secondary" onPress={() => setPickerForRawName(rawName)}>
                          <Button.Label>Map Existing</Button.Label>
                        </Button>
                        <Button size="sm" variant="secondary" onPress={() => handleCreateCustomFor(rawName)}>
                          <Plus size={12} color={tokens.accent} />
                          <Button.Label>Create Custom</Button.Label>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onPress={() =>
                            setSkippedNames((prev) => ({ ...prev, [rawName]: !prev[rawName] }))
                          }>
                          <Button.Label>{isSkipped ? 'Undo Skip' : 'Skip'}</Button.Label>
                        </Button>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <Button onPress={handleImport}>
              <Button.Label>Import {parsed.workouts.length} Workouts</Button.Label>
            </Button>
          </Card>
        )}

        {/* Undo Imported Batch */}
        {importedCountExisting > 0 && (
          <Card className="flex-row items-center justify-between gap-3 p-4">
            <View className="flex-1">
              <Text className="text-sm font-bold text-foreground">
                {importedCountExisting} Imported Session{importedCountExisting === 1 ? '' : 's'}
              </Text>
              <Text className="text-xs text-muted">
                Imported sessions keep tendon baseline scores untouched until you log live.
              </Text>
            </View>
            <Button size="sm" variant="danger-soft" onPress={clearImportedSessions}>
              <Trash2 size={14} color="#A9A9AF" />
              <Button.Label>Remove</Button.Label>
            </Button>
          </Card>
        )}
      </ScrollView>

      <ExercisePickerModal
        visible={Boolean(pickerForRawName)}
        title={`Map "${pickerForRawName ?? ''}"`}
        onClose={() => setPickerForRawName(null)}
        onSelect={(ex: Exercise) => {
          if (!pickerForRawName) return;
          setManualMap((prev) => ({ ...prev, [pickerForRawName]: ex.id }));
          setSkippedNames((prev) => {
            const next = { ...prev };
            delete next[pickerForRawName];
            return next;
          });
        }}
      />
    </SafeAreaView>
  );
}
