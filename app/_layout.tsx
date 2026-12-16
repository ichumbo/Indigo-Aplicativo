import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect, useState } from 'react';
import { AppState, Platform, StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlobalErrorBoundary } from '@/components/GlobalErrorBoundary';
import { DragonCorpSplashScreen } from '@/components/DragonCorpSplashScreen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getStoredActiveBrandColor } from '@/services/theme-store';
import { initForegroundNotificationHandler, setupAndroidNotificationChannels } from '@/services/native-notification-service';

import { getCurrentSession } from "@/services/auth-store";
import { syncUserSubscriptionOnLaunch } from "@/services/subscription-service";

// Mantém a splash nativa até que o bundle React Native esteja pronto
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [splashFinished, setSplashFinished] = useState(false);
  const { theme, isDark } = useAppTheme();

  useEffect(() => {
    // Pré-hidratação atômica do tema para eliminar qualquer flash visual
    void getStoredActiveBrandColor();
    initForegroundNotificationHandler();
    void setupAndroidNotificationChannels();

    if (Platform.OS === 'android') {
      try {
        SystemUI.setBackgroundColorAsync(theme.background).catch(() => undefined);
      } catch {
        // Ignora caso o módulo nativo não esteja disponível
      }
    }
    // Esconde a splash nativa para a animação fluida React Native assumir imediatamente
    SplashScreen.hideAsync().catch(() => undefined);
  }, [theme.background]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let running = false;
    const refresh = async () => {
      if (running) return;
      running = true;
      try {
        const session = await getCurrentSession();
        if (session && ['TRAINER', 'SUPER_ADMIN'].includes(session.user.role)) {
          await syncUserSubscriptionOnLaunch(session.user.id);
        }
      } finally {
        running = false;
      }
    };
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh().catch(() => undefined);
    });
    return () => listener.remove();
  }, []);

  return (
    <GlobalErrorBoundary>
      <SafeAreaProvider>
        <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.background }]}>
          <StatusBar
            barStyle={isDark ? 'light-content' : 'dark-content'}
          />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: [styles.screen, { backgroundColor: theme.background }],
          animation: 'slide_from_right',
          animationDuration: 260,
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="login" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="exercises" options={{ headerShown: false }} />
        <Stack.Screen name="hydration" options={{ headerShown: false }} />
        <Stack.Screen name="weight-progress" options={{ headerShown: false }} />
        <Stack.Screen name="student-reminders" options={{ headerShown: false }} />
        <Stack.Screen name="student-achievements" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ headerShown: false }} />
        <Stack.Screen name="training-feedback" options={{ headerShown: false }} />
        <Stack.Screen name="assessment-editor" options={{ headerShown: false }} />
        <Stack.Screen name="assessment-detail" options={{ headerShown: false }} />
        <Stack.Screen name="assessment-compare" options={{ headerShown: false }} />
        <Stack.Screen name="student-assessments" options={{ headerShown: false }} />
        <Stack.Screen name="feedback-detail" options={{ headerShown: false }} />
        <Stack.Screen name="student-feedbacks" options={{ headerShown: false }} />
        <Stack.Screen name="movement-details" options={{ headerShown: false }} />
        <Stack.Screen name="training-details" options={{ headerShown: false }} />
        <Stack.Screen name="exercise-performance" options={{ headerShown: false }} />
        <Stack.Screen name="exercise-performance-detail" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-agenda" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-reassessments" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-workout-templates" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-expirations" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-finance" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-finance-settings" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-finance-plan" options={{ headerShown: false }} />
        <Stack.Screen name="student-checkin" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-checkins" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-student-report" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-ranking-frequency" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-ranking-evolution" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-registration-link" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-my-exercises" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-feedback-hub" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-contacts" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-anamnesis" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-attention" options={{ headerShown: false }} />
        <Stack.Screen name="import-workout" options={{ headerShown: false }} />
        <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
        <Stack.Screen name="reset-password" options={{ headerShown: false }} />
        <Stack.Screen name="verify-email" options={{ headerShown: false }} />
        <Stack.Screen name="blocked-details" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="subscription" options={{ headerShown: false }} />
        <Stack.Screen name="privacy-policy" options={{ headerShown: false }} />
        <Stack.Screen name="trainer-branding" options={{ headerShown: false }} />
        <Stack.Screen name="account-profile" options={{ headerShown: false }} />
        <Stack.Screen name="generate-code" options={{ headerShown: false }} />
        <Stack.Screen name="admin-dashboard" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding-help" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ headerShown: false, animation: 'fade' }} />
      </Stack>

      {/* TELA DE SPLASH ANIMADA DRAGONCORP */}
      {!splashFinished && (
        <DragonCorpSplashScreen onFinish={() => setSplashFinished(true)} />
      )}
    </GestureHandlerRootView>
      </SafeAreaProvider>
    </GlobalErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  screen: {
    flex: 1,
  },
});

