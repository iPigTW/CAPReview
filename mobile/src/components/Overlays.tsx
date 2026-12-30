/**
 * Global toast and the reset-confirmation bottom sheet.
 */
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui';
import { useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export function Toast() {
  const styles = useThemedStyles(createStyles);
  const { toast } = useStore();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={[styles.toastWrap, { bottom: 92 + insets.bottom }]}>
      <View style={styles.toast} accessibilityLiveRegion="polite">
        <Text style={styles.toastText} numberOfLines={3}>
          {toast.msg}
        </Text>
      </View>
    </View>
  );
}

export function ResetOverlay() {
  const styles = useThemedStyles(createStyles);
  const { overlay, closeOverlay, confirmReset } = useStore();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();

  const handleConfirm = () => {
    confirmReset();
    if (router.canDismiss()) router.dismissAll();
    if (pathname !== '/home') router.replace('/home');
  };

  return (
    <Modal visible={overlay} transparent animationType="fade" onRequestClose={closeOverlay} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={closeOverlay} accessibilityLabel="關閉">
        <Pressable
          style={[styles.sheet, { paddingBottom: 22 + insets.bottom }]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text style={styles.sheetTitle}>重設學習資料？</Text>
          <Text style={styles.sheetP}>
            這會清除已複習章節、精熟度、錯題本、收藏、自訂讀書計畫、我的題庫（手動／AI 題目）、自訂科目與章節、每日任務與所有測驗紀錄，且無法復原。課程內容本身不受影響。
          </Text>
          <View style={styles.sheetActs}>
            <AppButton variant="ghost" style={{ flex: 1 }} onPress={closeOverlay} testID="reset-cancel">
              先不要
            </AppButton>
            <AppButton variant="accent" style={{ flex: 1 }} onPress={handleConfirm} testID="reset-confirm">
              確認重設
            </AppButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function LoadingScreen() {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.loading}>
      <View style={styles.loadingMark}>
        <Text style={styles.loadingMarkText}>復</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 60 },
  toast: {
    maxWidth: '86%',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: 'rgba(29, 42, 40, 0.94)',
  },
  toastText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 32, 30, 0.46)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  sheetTitle: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 8,
  },
  sheetP: { fontSize: 13.5, color: colors.ink2, lineHeight: 23.5, marginBottom: 18 },
  sheetActs: { flexDirection: 'row', gap: 10 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  loadingMark: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingMarkText: { fontFamily: fonts.serif, fontSize: 32, fontWeight: '900', color: colors.gold },
});
