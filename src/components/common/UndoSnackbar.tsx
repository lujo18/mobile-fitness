import { RotateCcw } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { CITRON_CADRE } from '@/theme/tokens';

const C = CITRON_CADRE.colors;

export function UndoSnackbar({
  visible,
  message,
  onUndo,
  onDismiss,
}: {
  visible: boolean;
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  if (!visible) return null;

  return (
    <View
      style={{
        position: 'absolute',
        right: 16,
        bottom: 24,
        left: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: C.raised,
        borderColor: C.hairline,
        borderWidth: 1,
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 11,
      }}>
      <Text
        style={{ flex: 1, paddingRight: 10, color: C.ink, fontSize: 13.5, fontWeight: '600' }}
        numberOfLines={1}>
        {message}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable
          onPress={onUndo}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: C.citron,
            borderRadius: 9999,
            paddingHorizontal: 12,
            paddingVertical: 6,
          }}>
          <RotateCcw size={13} color={C.onCitron} />
          <Text style={{ color: C.onCitron, fontSize: 12, fontWeight: '800' }}>UNDO</Text>
        </Pressable>
        <Pressable onPress={onDismiss}>
          <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '600' }}>Dismiss</Text>
        </Pressable>
      </View>
    </View>
  );
}
