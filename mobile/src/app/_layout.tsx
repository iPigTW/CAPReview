import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FloatingMascot } from '@/components/FloatingMascot';
import { LoadingScreen, ResetOverlay, Toast } from '@/components/Overlays';
import { PersistentTabBar } from '@/components/Screen';
import {
  hydrateCurriculum,
  hydrateExamBankForCore,
  setCustomQuestionRuntime,
  type RawSubject,
} from '@/lib/core';
import { examQuestions, hydrateExamBank } from '@/lib/exams';
import { loadCloudBank, refreshCloudBankCache } from '@/services/cloudBank';
import { restoreFriendBackgroundTask } from '@/services/friendsNotifications';
import { syncStudyPlanWidget } from '@/services/studyPlanWidget';
import { UIProvider, useTheme } from '@/store/ui';
import { StoreProvider, useStore } from '@/store/store';

function RootNavigator() {
  const { ready, state } = useStore();
  const { ready: uiReady, colors, dark } = useTheme();
  const appReady = ready && uiReady;

  // Re-register the periodic friend-nudge task after updates/reboots if the
  // user previously enabled background notifications (no-op when disabled/web).
  useEffect(() => {
    if (!appReady) return;
    void restoreFriendBackgroundTask();
  }, [appReady]);

  // Keep the launcher widget's snapshot current: debounce plan/progress edits
  // and refresh again whenever the app comes back to the foreground.
  useEffect(() => {
    if (!appReady) return;
    const push = () => syncStudyPlanWidget(state);
    const timer = setTimeout(push, 200);
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') push();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [appReady, state]);
  return (
    <View
      style={[
        styles.outer,
        { backgroundColor: Platform.OS === 'web' ? colors.outerBg : colors.bg },
      ]}
    >
      <View style={[styles.frame, { backgroundColor: colors.bg }]}>
        {appReady ? (
          <>
            <StatusBar style={dark ? 'light' : 'dark'} />
            <View style={{ flex: 1 }}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.bg },
                  animation: 'ios_from_right',
                }}
              >
                <Stack.Screen name="home" options={{ animation: 'fade' }} />
                <Stack.Screen name="subjects" options={{ animation: 'fade' }} />
                <Stack.Screen name="quiz/index" options={{ animation: 'fade' }} />
                <Stack.Screen name="exams/index" options={{ animation: 'fade' }} />
                <Stack.Screen name="exams/quiz" options={{ animation: 'fade' }} />
                <Stack.Screen name="me" options={{ animation: 'fade' }} />
              </Stack>
            </View>
            <PersistentTabBar />
            <FloatingMascot />
            <Toast />
            <ResetOverlay />
          </>
        ) : (
          <LoadingScreen />
        )}
      </View>
    </View>
  );
}

function BankLoading({ message }: { message: string }) {
  return (
    <View style={bankStyles.root}>
      <StatusBar style="light" />
      <View style={bankStyles.mark}>
        <Text style={bankStyles.markText}>復</Text>
      </View>
      <Text style={bankStyles.brand}>CAPReview</Text>
      <Text style={bankStyles.title}>正在準備題庫</Text>
      <Text style={bankStyles.message} testID="bank-loading-message">
        {message}
      </Text>
      <ActivityIndicator color="#F2C14E" style={{ marginTop: 18 }} />
      <Text style={bankStyles.hint}>首次啟動會從雲端下載題庫與詳解，之後即可離線使用。</Text>
    </View>
  );
}

function BankError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={bankStyles.root}>
      <StatusBar style="light" />
      <View style={bankStyles.mark}>
        <Text style={bankStyles.markText}>復</Text>
      </View>
      <Text style={bankStyles.brand}>CAPReview</Text>
      <Text style={bankStyles.title}>題庫載入失敗</Text>
      <Text style={bankStyles.message} testID="bank-error-message">
        {message}
      </Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        testID="bank-retry"
        style={({ pressed }) => [bankStyles.retry, pressed && { opacity: 0.85 }]}
      >
        <Text style={bankStyles.retryText}>重新載入題庫</Text>
      </Pressable>
      <Text style={bankStyles.hint}>首次開啟需要網路下載約 5 MB 題庫；下載完成後即可離線複習。</Text>
    </View>
  );
}

/**
 * App root: load the cloud question bank before mounting the router/store.
 * Later launches load the cached JSON immediately (offline-capable) and check
 * for a newer cloud revision in the background for the next launch.
 */
export default function RootLayout() {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('正在連線取得題庫資訊…');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const retry = () => {
    setPhase('loading');
    setError('');
    setMessage('正在連線取得題庫資訊…');
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    let cancelled = false;
    loadCloudBank((next) => {
      if (!cancelled) setMessage(next);
    })
      .then((payload) => {
        if (cancelled) return;
        hydrateCurriculum(payload.curriculum as RawSubject[]);
        hydrateExamBank(payload.exams);
        hydrateExamBankForCore(examQuestions);
        setCustomQuestionRuntime([]);
        setPhase('ready');
        // Cached startup: check for a newer cloud bank in the background; the
        // downloaded revision is applied on the next launch.
        if (payload.fromCache) void refreshCloudBankCache(payload.manifest.version);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error && err.message ? err.message : '無法載入題庫，請稍後再試');
        setPhase('error');
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (phase === 'loading') return <BankLoading message={message} />;
  if (phase === 'error') {
    return <BankError message={error} onRetry={retry} />;
  }

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <UIProvider>
          <RootNavigator />
        </UIProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const bankStyles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: '#133F3C',
  },
  mark: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: '#164E4A',
    borderWidth: 1,
    borderColor: 'rgba(242,193,78,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  markText: { fontSize: 36, fontWeight: '900', color: '#F2C14E' },
  brand: { fontSize: 20, fontWeight: '800', letterSpacing: 0.6, color: '#FFFFFF' },
  title: { marginTop: 22, fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  message: { marginTop: 8, fontSize: 13.5, lineHeight: 21, color: '#C7DAD6', textAlign: 'center' },
  hint: { marginTop: 20, fontSize: 12, lineHeight: 19, color: 'rgba(255,255,255,0.6)', textAlign: 'center', maxWidth: 320 },
  retry: {
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 26,
    borderRadius: 999,
    backgroundColor: '#F26B3A',
  },
  retryText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
});

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    alignItems: 'center',
  },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 0 70px rgba(22, 78, 74, 0.13)' } as object)
      : null),
  },
});

