import { Tabs } from 'expo-router';
import { Activity, BarChart3, Dumbbell, Zap } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { MinimizedWorkoutBar } from '@/components/common/MinimizedWorkoutBar';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';

export default function TabsLayout() {
  const { data } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: CITRON_CADRE.colors.citron,
          tabBarInactiveTintColor: CITRON_CADRE.colors.tertiary,
          tabBarLabelStyle: {
            fontSize: 10.5,
            fontWeight: '600',
            marginTop: -2,
          },
          tabBarStyle: {
            backgroundColor: tokens.tabBarBg,
            borderTopColor: CITRON_CADRE.colors.hairline,
            borderTopWidth: 0.5,
            height: 60,
            paddingTop: 6,
            paddingBottom: 6,
            elevation: 0,
            shadowOpacity: 0,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Today',
            tabBarIcon: ({ color, size }) => (
              <Zap color={color} size={size - 2} fill={color === CITRON_CADRE.colors.citron ? color : 'transparent'} />
            ),
          }}
        />
        <Tabs.Screen
          name="train"
          options={{
            title: 'Train',
            tabBarIcon: ({ color, size }) => <Dumbbell color={color} size={size - 2} />,
          }}
        />
        <Tabs.Screen
          name="body"
          options={{
            title: 'Body',
            tabBarIcon: ({ color, size }) => <Activity color={color} size={size - 2} />,
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: 'Progress',
            tabBarIcon: ({ color, size }) => <BarChart3 color={color} size={size - 2} />,
          }}
        />
      </Tabs>
      <View style={{ position: 'absolute', right: 0, bottom: 62, left: 0 }}>
        <MinimizedWorkoutBar />
      </View>
    </View>
  );
}
