import '@/global.css';

import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { HeroUINativeProvider } from 'heroui-native';
import React, { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { SinewProvider, useSinew } from '@/store/sinewStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppNavigator() {
  const { loaded, data } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);
  const router = useRouter();
  const segments = useSegments();
  const promptedOnboardingRef = useRef(false);

  useEffect(() => {
    if (!loaded || promptedOnboardingRef.current) return;
    if (!data.onboardingCompletedAt && segments[0] !== 'onboarding') {
      promptedOnboardingRef.current = true;
      router.replace('/onboarding');
    }
  }, [loaded, data.onboardingCompletedAt, segments, router]);

  // Deep-link tapped rest timer or 24h morning stiffness notifications
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const payload = resp.notification.request.content.data as {
        route?: string;
        openCheckTendonIds?: string[];
      };
      if (payload?.openCheckTendonIds && payload.openCheckTendonIds.length > 0) {
        router.push(`/(tabs)?checkTendons=${encodeURIComponent(payload.openCheckTendonIds.join(','))}` as '/');
      } else if (payload?.route === '/workout/active') {
        router.push('/workout/active');
      }
    });
    return () => sub.remove();
  }, [router]);

  return (
    <>
      <StatusBar style={tokens.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: tokens.background },
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="routine/[id]" />
        <Stack.Screen name="workout/active" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="workout/review/[sessionId]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="exercise/[id]" />
        <Stack.Screen name="tendon/[id]" />
        <Stack.Screen name="tools/import" options={{ presentation: 'modal' }} />
        <Stack.Screen name="tools/measurements" />
        <Stack.Screen name="tools/calculators" />
        <Stack.Screen name="tools/photos" />
        <Stack.Screen name="tools/exercises" />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <SinewProvider>
          <AppNavigator />
        </SinewProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
