/**
 * Original-paper image card (原卷圖片) with a tap-to-open full-screen viewer.
 *
 * The viewer uses RN's built-in Modal + ScrollView with explicit zoom buttons
 * (no extra gesture dependency) so it works the same on Android and web.
 */
import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import { bankImageUrl } from '@/config/content';
import { examImage, examImageLabel } from '@/lib/exams';
import type { ExamImageAsset } from '@/lib/examImageMap';
import { useTheme, useThemedStyles } from '@/store/ui';
import { type ThemeColors } from '@/lib/theme';

const ZOOM_MIN = 1;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.5;

/**
 * Draws an original-paper image "contained" inside a box of `boxRatio` (width / height).
 *
 * Most images are regions of a packed atlas (asset.crop): the whole atlas is laid out
 * with percentage offsets so that only the crop shows, and the parent's overflow:hidden
 * clips the rest. 103-page scans are standalone files and render as a plain <Image>.
 */
export function PaperImage({
  asset,
  label,
  boxRatio,
}: {
  asset: ExamImageAsset;
  label?: string;
  /** Width / height of the box the image is fitted into. */
  boxRatio: number;
}) {
  const styles = useThemedStyles(createStyles);
  const ratio = asset.w / Math.max(1, asset.h);
  const inner =
    ratio >= boxRatio
      ? { width: '100%' as const, aspectRatio: ratio }
      : { height: '100%' as const, aspectRatio: ratio };
  const crop = asset.crop;
  return (
    <View style={styles.paperFit}>
      <View style={[styles.paperInner, inner]}>
        {crop ? (
          <Image
            source={{ uri: bankImageUrl(asset.file) }}
            style={{
              position: 'absolute',
              left: `${(-crop.x / asset.w) * 100}%`,
              top: `${(-crop.y / asset.h) * 100}%`,
              width: `${(crop.aw / asset.w) * 100}%`,
              height: `${(crop.ah / asset.h) * 100}%`,
            }}
            resizeMode="stretch"
            // Android decodes the atlas downsampled to the on-screen bounds; for small
            // chapter thumbnails this avoids holding a full 2048×2048 bitmap per atlas.
            resizeMethod={Platform.OS === 'android' ? 'resize' : undefined}
            accessibilityLabel={label}
          />
        ) : (
          <Image
            source={{ uri: bankImageUrl(asset.file) }}
            style={styles.paperFull}
            resizeMode="contain"
            accessibilityLabel={label}
          />
        )}
      </View>
    </View>
  );
}

export function ExamImageCard({
  imageKey,
  kind,
  testID,
}: {
  imageKey: string;
  kind: 'passage' | 'question';
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const asset = examImage(imageKey);
  const [open, setOpen] = useState(false);
  if (!asset) return null;

  const label = examImageLabel(imageKey, kind);
  const ratio = asset.w / Math.max(1, asset.h);
  // Keep tall 103-page scans from taking over the screen; contain keeps the whole image visible.
  const boxRatio = Math.min(4.4, Math.max(0.92, ratio));

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}，點一下放大`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
      >
        <View style={[styles.thumbBox, { aspectRatio: boxRatio }]}>
          <PaperImage asset={asset} boxRatio={boxRatio} label={label} />
        </View>
        <View style={styles.captionRow}>
          <Icon name="image-outline" size={15} color={colors.brand3} />
          <Text style={styles.captionText} numberOfLines={1}>
            {label}
          </Text>
          <View style={{ flex: 1 }} />
          <Icon name="expand-outline" size={14} color={colors.muted} />
          <Text style={styles.captionHint}>點圖放大</Text>
        </View>
      </Pressable>
      <ExamImageModal
        visible={open}
        imageKey={imageKey}
        kind={kind}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function ExamImageModal({
  visible,
  imageKey,
  kind,
  onClose,
}: {
  visible: boolean;
  imageKey: string;
  kind: 'passage' | 'question';
  onClose: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const asset = examImage(imageKey);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (visible) setZoom(1);
  }, [visible, imageKey]);

  if (!asset) return null;

  const label = examImageLabel(imageKey, kind);
  const barH = 56 + insets.top + insets.bottom;
  const availW = Math.max(120, width - 16);
  const availH = Math.max(120, height - barH - 16);
  const fit = Math.min(availW / asset.w, availH / asset.h);
  const baseW = Math.max(1, Math.round(asset.w * fit));
  const baseH = Math.max(1, Math.round(asset.h * fit));
  const zoomW = Math.round(baseW * zoom);
  const zoomH = Math.round(baseH * zoom);
  const canZoomOut = zoom > ZOOM_MIN;
  const canZoomIn = zoom < ZOOM_MAX;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.modalRoot} testID="exam-image-modal">
        <View style={[styles.modalBar, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.modalTitle} numberOfLines={1}>
            {label}
          </Text>
          <View style={styles.modalTools}>
            <Pressable
              testID="exam-zoom-out"
              accessibilityRole="button"
              accessibilityLabel="縮小"
              disabled={!canZoomOut}
              onPress={() => setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(2)))}
              style={[styles.toolBtn, !canZoomOut && styles.toolBtnDisabled]}
            >
              <Icon name="remove" size={20} color="#fff" />
            </Pressable>
            <Text testID="exam-image-zoom-level" style={styles.zoomLabel}>
              {Math.round(zoom * 100)}%
            </Text>
            <Pressable
              testID="exam-zoom-in"
              accessibilityRole="button"
              accessibilityLabel="放大"
              disabled={!canZoomIn}
              onPress={() => setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(2)))}
              style={[styles.toolBtn, !canZoomIn && styles.toolBtnDisabled]}
            >
              <Icon name="add" size={20} color="#fff" />
            </Pressable>
            <Pressable
              testID="exam-image-close"
              accessibilityRole="button"
              accessibilityLabel="關閉"
              onPress={onClose}
              style={[styles.toolBtn, { marginLeft: 6 }]}
            >
              <Icon name="close" size={22} color="#fff" />
            </Pressable>
          </View>
        </View>
        <ScrollView
          style={styles.modalScroll}
          contentContainerStyle={[styles.modalContent, { minWidth: availW, minHeight: availH }]}
          showsHorizontalScrollIndicator
          showsVerticalScrollIndicator
        >
          <View testID="exam-image-zoomed" style={{ width: zoomW, height: zoomH }}>
            <PaperImage asset={asset} boxRatio={asset.w / Math.max(1, asset.h)} label={label} />
          </View>
        </ScrollView>
        <Text style={[styles.modalFoot, { paddingBottom: Math.max(8, insets.bottom) }]}>
          {zoom > 1 ? '可拖曳捲動查看細節' : '點右上角 ＋ 放大，或用 － 縮小'}
        </Text>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  thumbBox: {
    width: '100%',
    backgroundColor: colors.surfaceMuted,
  },
  paperFit: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  paperInner: { overflow: 'hidden' },
  paperFull: { width: '100%', height: '100%' },
  captionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  captionText: { fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
  captionHint: { fontSize: 11.5, color: colors.muted, fontWeight: '600' },
  modalRoot: { flex: 1, backgroundColor: 'rgba(12, 20, 19, 0.95)' },
  modalBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  modalTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#fff' },
  modalTools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  toolBtnDisabled: { opacity: 0.35 },
  zoomLabel: { minWidth: 46, textAlign: 'center', fontSize: 12.5, fontWeight: '700', color: '#fff' },
  modalScroll: { flex: 1 },
  modalContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  modalFoot: {
    textAlign: 'center',
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.72)',
    paddingTop: 8,
  },
});
