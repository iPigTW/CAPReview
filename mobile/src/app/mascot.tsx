/**
 * 「我的 → 我的吉祥物」：上傳自己的吉祥物圖片、多個點一下播放的音效，
 * 以及多張點一下顯示的點擊圖片。全部只存在這台裝置，不會同步到雲端。
 */
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import { Screen } from '@/components/Screen';
import {
  AppButton,
  Card,
  Chip,
  Icon,
  IconButton,
  PageHead,
  Tag,
} from '@/components/ui';
import {
  DEFAULT_MASCOT_OVERLAY_PREFS,
  MASCOT_AUDIO_MAX_BYTES,
  MASCOT_IMAGE_MAX_BYTES,
  MASCOT_MAX_REACTIONS,
  MASCOT_MAX_SOUNDS,
  MASCOT_OVERLAY_SCALE_MAX,
  MASCOT_OVERLAY_SCALE_MIN,
  MASCOT_OVERLAY_SCALE_STEP,
  emptyMascotState,
  formatMascotBytes,
  nextMascotIndex,
  normalizeMascotScale,
  type MascotAsset,
  type MascotOverlayPrefs,
  type MascotState,
} from '@/lib/mascot';
import { fonts, type ThemeColors } from '@/lib/theme';
import { playMascotSound, pruneMascotPlayers } from '@/services/mascotAudio';
import { loadMascotOverlayPrefs, saveMascotOverlayPrefs } from '@/services/mascotOverlayPrefs';
import { pickMascotAudioFiles, pickMascotImages } from '@/services/mascotPicker';
import {
  addMascotReactionFiles,
  addMascotSoundFiles,
  loadMascotState,
  removeMascotFile,
  saveMascotImageFile,
} from '@/services/mascotStore';
import { useStore } from '@/store/store';
import { useTheme, useThemedStyles } from '@/store/ui';

type BusyKind = 'image' | 'sounds' | 'reactions' | null;

const WEB_CONTOUR_SHADOW: ViewStyle | null =
  Platform.OS === 'web'
    ? ({ filter: 'drop-shadow(0 4px 8px rgba(22, 78, 74, 0.28))' } as unknown as ViewStyle)
    : null;

export default function MascotScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useStore();

  const [mascot, setMascot] = useState<MascotState>(emptyMascotState);
  const [overlayPrefs, setOverlayPrefs] = useState<MascotOverlayPrefs>({
    ...DEFAULT_MASCOT_OVERLAY_PREFS,
  });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<BusyKind>(null);
  const [error, setError] = useState('');
  const [tapCount, setTapCount] = useState(0);
  const [lastSound, setLastSound] = useState('');
  const [activeReaction, setActiveReaction] = useState<MascotAsset | null>(null);
  const soundIndexRef = useRef(-1);
  const reactionIndexRef = useRef(-1);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([loadMascotState(), loadMascotOverlayPrefs()])
        .then(([state, prefs]) => {
          if (cancelled) return;
          setMascot(state);
          setOverlayPrefs(prefs);
          setLoaded(true);
        })
        .catch(() => {
          if (!cancelled) setLoaded(true);
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  useEffect(() => {
    const ids = [...mascot.sounds.map((s) => s.id), ...mascot.reactions.map((r) => r.id)];
    pruneMascotPlayers(ids);
  }, [mascot]);

  const handlePickImage = async () => {
    if (busy) return;
    setBusy('image');
    setError('');
    try {
      const files = await pickMascotImages(false);
      if (!files.length) return;
      const result = await saveMascotImageFile(files[0]);
      setMascot(result.state);
      if (result.error) {
        setError(result.error);
      } else {
        setActiveReaction(null);
        showToast('已更新吉祥物圖片');
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : '無法開啟圖片選擇器');
    } finally {
      setBusy(null);
    }
  };

  const handlePickSounds = async () => {
    if (busy) return;
    setBusy('sounds');
    setError('');
    try {
      const files = await pickMascotAudioFiles();
      if (!files.length) return;
      const result = await addMascotSoundFiles(files);
      setMascot(result.state);
      if (result.added) showToast(`已加入 ${result.added} 個點擊音效`);
      if (result.rejected.length) {
        const detail = result.rejected.slice(0, 3).join('；');
        setError(
          result.rejected.length > 3
            ? `部分音檔未加入：${detail}…等 ${result.rejected.length} 個`
            : `部分音檔未加入：${detail}`,
        );
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : '無法開啟音檔選擇器');
    } finally {
      setBusy(null);
    }
  };

  const handlePickReactions = async () => {
    if (busy) return;
    setBusy('reactions');
    setError('');
    try {
      const files = await pickMascotImages(true);
      if (!files.length) return;
      const result = await addMascotReactionFiles(files);
      setMascot(result.state);
      if (result.added) showToast(`已加入 ${result.added} 張點擊圖片`);
      if (result.rejected.length) {
        const detail = result.rejected.slice(0, 3).join('；');
        setError(
          result.rejected.length > 3
            ? `部分圖片未加入：${detail}…等 ${result.rejected.length} 張`
            : `部分圖片未加入：${detail}`,
        );
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : '無法開啟圖片選擇器');
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async (
    kind: 'image' | 'sounds' | 'reactions',
    id: string,
    name: string,
  ) => {
    if (busy) return;
    setBusy(kind === 'image' ? 'image' : kind);
    setError('');
    try {
      const next = await removeMascotFile(kind, id);
      setMascot(next);
      if (activeReaction?.id === id) setActiveReaction(null);
      showToast(`已移除「${name}」`);
    } catch {
      setError('移除失敗，請再試一次');
    } finally {
      setBusy(null);
    }
  };

  const toggleOverlay = async () => {
    const next: MascotOverlayPrefs = { ...overlayPrefs, enabled: !overlayPrefs.enabled };
    setOverlayPrefs(next);
    await saveMascotOverlayPrefs(next);
    showToast(next.enabled ? '已開啟各頁面懸浮吉祥物' : '已關閉各頁面懸浮吉祥物');
  };

  const resetOverlayPosition = async () => {
    const next: MascotOverlayPrefs = {
      ...overlayPrefs,
      enabled: true,
      x: DEFAULT_MASCOT_OVERLAY_PREFS.x,
      y: DEFAULT_MASCOT_OVERLAY_PREFS.y,
    };
    setOverlayPrefs(next);
    await saveMascotOverlayPrefs(next);
    showToast('已重設懸浮吉祥物位置');
  };

  const changeOverlayScale = async (value: number) => {
    const nextScale = normalizeMascotScale(value);
    const next: MascotOverlayPrefs = { ...overlayPrefs, scale: nextScale };
    setOverlayPrefs(next);
    await saveMascotOverlayPrefs(next);
  };

  const handleTapMascot = () => {
    setTapCount((n) => n + 1);
    const nextSound = nextMascotIndex(mascot.sounds.length, soundIndexRef.current);
    if (nextSound >= 0) {
      soundIndexRef.current = nextSound;
      const sound = mascot.sounds[nextSound];
      playMascotSound(sound);
      setLastSound(sound.name);
    } else {
      soundIndexRef.current = -1;
      setLastSound('');
    }
    const nextReaction = nextMascotIndex(mascot.reactions.length, reactionIndexRef.current);
    if (nextReaction >= 0) {
      reactionIndexRef.current = nextReaction;
      setActiveReaction(mascot.reactions[nextReaction]);
    } else {
      reactionIndexRef.current = -1;
      setActiveReaction(null);
    }
  };

  const visibleReaction =
    activeReaction && mascot.reactions.some((r) => r.id === activeReaction.id)
      ? activeReaction
      : null;
  const statusText =
    tapCount === 0
      ? mascot.sounds.length || mascot.reactions.length
        ? '點一下吉祥物，播放音效並顯示點擊圖片'
        : '上傳音效或點擊圖片後，點一下吉祥物就會觸發'
      : [lastSound ? `🔊 ${lastSound}` : '', visibleReaction ? `🖼️ ${visibleReaction.name}` : '']
          .filter(Boolean)
          .join('・') || '沒有可播放的音效或點擊圖片';

  return (
    <Screen title="我的吉祥物">
      <View style={{ paddingHorizontal: 18 }}>
        <PageHead
          title="我的吉祥物"
          subtitle="上傳自己的吉祥物圖片、點一下播放的音效與點一下顯示的圖片；全部只存在這台裝置。"
          style={{ paddingHorizontal: 0, paddingTop: 6 }}
        />

        {/* Tap stage */}
        <Card style={styles.stageCard} testID="mascot-stage">
          <Pressable
            onPress={handleTapMascot}
            accessibilityRole="button"
            accessibilityLabel="點一下吉祥物"
            testID="mascot-tap"
            style={({ pressed }) => [styles.stageTap, pressed && styles.stagePressed]}
          >
            <View
              style={[
                styles.mascotFrame,
                mascot.image?.transparent && styles.mascotFrameTransparent,
              ]}
            >
              {mascot.image ? (
                <View style={styles.mascotImageWrap} testID="mascot-main-image">
                  <Image
                    source={{ uri: mascot.image.uri }}
                    style={styles.mascotImage}
                    resizeMode="contain"
                    accessibilityLabel="吉祥物圖片"
                  />
                </View>
              ) : (
                <View style={styles.mascotPlaceholder} testID="mascot-main-empty">
                  <Icon name="happy-outline" size={62} color={colors.brand3} />
                  <Text style={styles.mascotPlaceholderText}>尚未上傳吉祥物</Text>
                </View>
              )}
            </View>
            {visibleReaction ? (
              <View
                style={[
                  styles.reactionBubble,
                  visibleReaction.transparent && styles.reactionBubbleTransparent,
                  visibleReaction.transparent && WEB_CONTOUR_SHADOW,
                ]}
                testID="mascot-reaction-wrap"
              >
                <View style={styles.reactionImageWrap} testID="mascot-reaction-image">
                  <Image
                    source={{ uri: visibleReaction.uri }}
                    style={styles.reactionImage}
                    resizeMode="contain"
                    accessibilityLabel={`點擊圖片：${visibleReaction.name}`}
                  />
                </View>
                <Text style={styles.reactionCaption} numberOfLines={1}>
                  {visibleReaction.name}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <View style={styles.tapBadge}>
            <Icon name="hand-left-outline" size={15} color={colors.brand2} />
            <Text style={styles.tapBadgeText}>
              點一下吉祥物・已點 {tapCount} 次
            </Text>
          </View>
          <Text style={styles.tapStatus} testID="mascot-tap-status">
            {statusText}
          </Text>
        </Card>

        <Card style={styles.sectionCard} testID="mascot-overlay-card">
          <View style={styles.sectionHead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sectionTitle}>在各頁面顯示懸浮吉祥物</Text>
              <Text style={styles.sectionHint}>
                開啟後會浮在所有頁面上，可拖曳到任何位置；點一下會播放音效並顯示點擊圖片。可在這裡關閉懸浮吉祥物；去背圖片會直接顯示輪廓。
                {mascot.image ? '' : '（上傳吉祥物圖片後才會出現）'}
              </Text>
            </View>
            <Pressable
              onPress={() => void toggleOverlay()}
              accessibilityRole="switch"
              accessibilityLabel="在各頁面顯示懸浮吉祥物"
              accessibilityState={{ checked: overlayPrefs.enabled }}
              testID="mascot-overlay-toggle"
              style={[
                styles.switchTrack,
                { backgroundColor: overlayPrefs.enabled ? colors.brand : colors.track },
              ]}
            >
              <View
                style={[
                  styles.switchThumb,
                  overlayPrefs.enabled ? styles.switchThumbOn : null,
                ]}
              />
            </Pressable>
          </View>
          <View style={styles.overlayRow}>
            <Text style={styles.overlayStatus} testID="mascot-overlay-status">
              狀態：{overlayPrefs.enabled ? '已開啟（可拖曳）' : '已關閉'}
            </Text>
            <AppButton
              variant="soft"
              size="sm"
              icon="locate-outline"
              onPress={() => void resetOverlayPosition()}
              testID="mascot-overlay-reset"
            >
              重設懸浮位置
            </AppButton>
          </View>
          <View style={styles.overlayRow}>
            <Text style={styles.overlayStatus} testID="mascot-overlay-size-value">
              大小：{Math.round(overlayPrefs.scale * 100)}%（
              {Math.round(MASCOT_OVERLAY_SCALE_MIN * 100)}–{Math.round(MASCOT_OVERLAY_SCALE_MAX * 100)}%）
            </Text>
            <View style={styles.overlaySizeActs}>
              <AppButton
                variant="soft"
                size="sm"
                icon="remove-outline"
                disabled={overlayPrefs.scale <= MASCOT_OVERLAY_SCALE_MIN}
                onPress={() => void changeOverlayScale(overlayPrefs.scale - MASCOT_OVERLAY_SCALE_STEP)}
                testID="mascot-overlay-shrink"
              >
                縮小
              </AppButton>
              <AppButton
                variant="soft"
                size="sm"
                icon="add-outline"
                disabled={overlayPrefs.scale >= MASCOT_OVERLAY_SCALE_MAX}
                onPress={() => void changeOverlayScale(overlayPrefs.scale + MASCOT_OVERLAY_SCALE_STEP)}
                testID="mascot-overlay-enlarge"
              >
                放大
              </AppButton>
            </View>
          </View>
          <View style={styles.chipWrap}>
            {[
              { key: 'small', label: '小', value: 0.75 },
              { key: 'medium', label: '中', value: 1 },
              { key: 'large', label: '大', value: 1.35 },
              { key: 'xlarge', label: '特大', value: 1.7 },
            ].map((preset) => (
              <Chip
                key={preset.key}
                label={`${preset.label} ${Math.round(preset.value * 100)}%`}
                active={Math.abs(overlayPrefs.scale - preset.value) < 0.011}
                onPress={() => void changeOverlayScale(preset.value)}
                testID={`mascot-overlay-size-${preset.key}`}
              />
            ))}
          </View>
        </Card>

        {error ? (
          <View style={styles.errorBox} testID="mascot-error">
            <Icon name="warning-outline" size={16} color={colors.bad} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {!loaded ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.loadingText}>正在載入吉祥物…</Text>
          </View>
        ) : (
          <>
            {/* Main mascot image */}
            <Card style={styles.sectionCard}>
              <View style={styles.sectionHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sectionTitle}>吉祥物圖片</Text>
                  <Text style={styles.sectionHint}>
                    上傳一張代表自己的吉祥物（PNG、JPG、GIF、WebP，8 MB 內）。
                  </Text>
                </View>
                {mascot.image ? <Tag label="已上傳" variant="ok" /> : null}
              </View>
              <View style={styles.sectionActs}>
                <AppButton
                  variant="accent"
                  icon="image-outline"
                  loading={busy === 'image'}
                  disabled={!!busy}
                  onPress={() => void handlePickImage()}
                  testID="mascot-pick-image"
                  style={{ flex: 1 }}
                >
                  {mascot.image ? '更換吉祥物圖片' : '上傳吉祥物圖片'}
                </AppButton>
                {mascot.image ? (
                  <AppButton
                    variant="dangerSoft"
                    icon="trash-outline"
                    disabled={!!busy}
                    onPress={() => void handleRemove('image', mascot.image!.id, mascot.image!.name)}
                    testID="mascot-image-remove"
                  >
                    移除
                  </AppButton>
                ) : null}
              </View>
              {mascot.image ? (
                <Text style={styles.currentFile} testID="mascot-image-meta">
                  目前：{mascot.image.name}・{formatMascotBytes(mascot.image.size)}
                </Text>
              ) : null}
            </Card>

            {/* Tap sounds */}
            <Card style={styles.sectionCard} testID="mascot-sounds-card">
              <View style={styles.sectionHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sectionTitle}>點一下音效</Text>
                  <Text style={styles.sectionHint}>
                    可一次選取多個音檔（最多 {MASCOT_MAX_SOUNDS} 個，每個{' '}
                    {Math.floor(MASCOT_AUDIO_MAX_BYTES / 1024 / 1024)} MB 內）；每次點吉祥物會依序播放。
                  </Text>
                </View>
                <Tag label={`${mascot.sounds.length}/${MASCOT_MAX_SOUNDS}`} variant="soft" />
              </View>
              <AppButton
                variant="brand"
                icon="musical-notes-outline"
                block
                loading={busy === 'sounds'}
                disabled={!!busy}
                onPress={() => void handlePickSounds()}
                testID="mascot-pick-sounds"
                style={{ marginTop: 12 }}
              >
                上傳音效（可多選）
              </AppButton>
              {mascot.sounds.length > 0 ? (
                <View style={styles.assetList} testID="mascot-sound-list">
                  {mascot.sounds.map((sound, index) => (
                    <View
                      key={sound.id}
                      style={styles.assetRow}
                      testID={`mascot-sound-row-${sound.id}`}
                    >
                      <View style={styles.assetIndex}>
                        <Text style={styles.assetIndexText}>{index + 1}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.assetName} numberOfLines={1}>
                          {sound.name}
                        </Text>
                        <Text style={styles.assetMeta}>{formatMascotBytes(sound.size)}</Text>
                      </View>
                      <IconButton
                        name="play-circle-outline"
                        size={22}
                        color={colors.brand}
                        accessibilityLabel={`播放音效：${sound.name}`}
                        onPress={() => {
                          playMascotSound(sound);
                          setLastSound(sound.name);
                          showToast(`播放「${sound.name}」`);
                        }}
                        testID={`mascot-sound-play-${sound.id}`}
                      />
                      <IconButton
                        name="trash-outline"
                        size={19}
                        color={colors.bad}
                        accessibilityLabel={`移除音效：${sound.name}`}
                        onPress={() => void handleRemove('sounds', sound.id, sound.name)}
                        testID={`mascot-sound-remove-${sound.id}`}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyHint}>尚未上傳音效</Text>
              )}
            </Card>

            {/* Tap reaction images */}
            <Card style={styles.sectionCard} testID="mascot-reactions-card">
              <View style={styles.sectionHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sectionTitle}>點一下圖片</Text>
                  <Text style={styles.sectionHint}>
                    可一次選取多張圖片（最多 {MASCOT_MAX_REACTIONS} 張，每張{' '}
                    {Math.floor(MASCOT_IMAGE_MAX_BYTES / 1024 / 1024)} MB 內）；點吉祥物時會依序顯示。
                  </Text>
                </View>
                <Tag label={`${mascot.reactions.length}/${MASCOT_MAX_REACTIONS}`} variant="soft" />
              </View>
              <AppButton
                variant="soft"
                icon="images-outline"
                block
                loading={busy === 'reactions'}
                disabled={!!busy}
                onPress={() => void handlePickReactions()}
                testID="mascot-pick-reactions"
                style={{ marginTop: 12 }}
              >
                上傳點擊圖片（可多選）
              </AppButton>
              {mascot.reactions.length > 0 ? (
                <View style={styles.assetList} testID="mascot-reaction-list">
                  {mascot.reactions.map((reaction) => (
                    <View
                      key={reaction.id}
                      style={styles.assetRow}
                      testID={`mascot-reaction-row-${reaction.id}`}
                    >
                      <Image
                        source={{ uri: reaction.uri }}
                        style={styles.assetThumb}
                        resizeMode="cover"
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.assetName} numberOfLines={1}>
                          {reaction.name}
                        </Text>
                        <Text style={styles.assetMeta}>{formatMascotBytes(reaction.size)}</Text>
                      </View>
                      <IconButton
                        name="trash-outline"
                        size={19}
                        color={colors.bad}
                        accessibilityLabel={`移除點擊圖片：${reaction.name}`}
                        onPress={() => void handleRemove('reactions', reaction.id, reaction.name)}
                        testID={`mascot-reaction-remove-${reaction.id}`}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyHint}>尚未上傳點擊圖片</Text>
              )}
            </Card>
          </>
        )}

        <Text style={styles.footNote}>
          吉祥物圖片、音效與點擊圖片只儲存在這台裝置（
          {Platform.OS === 'web' ? '瀏覽器 IndexedDB' : 'App 本機檔案'}），不會同步到
          CAPReview 雲端，也不會因重設學習資料被清除。
        </Text>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  stageCard: {
    marginTop: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: 24,
  },
  stageTap: {
    minHeight: 212,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  stagePressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  mascotFrame: {
    width: 176,
    height: 176,
    borderRadius: 34,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mascotFrameTransparent: { backgroundColor: 'transparent', overflow: 'visible' },
  mascotImageWrap: { width: '100%', height: '100%' },
  mascotImage: { width: '100%', height: '100%' },
  mascotPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 },
  mascotPlaceholderText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  reactionBubble: {
    width: 128,
    alignItems: 'center',
    padding: 8,
    borderRadius: 20,
    backgroundColor: colors.goldSoft,
  },
  reactionBubbleTransparent: {
    backgroundColor: 'transparent',
    ...(Platform.OS === 'web'
      ? ({ boxShadow: 'none' } as object)
      : { elevation: 0, shadowOpacity: 0 }),
  },
  reactionImageWrap: { width: 108, height: 108, borderRadius: 14, overflow: 'hidden' },
  reactionImage: { width: '100%', height: '100%' },
  reactionCaption: { fontSize: 10.5, fontWeight: '700', color: colors.goldInk, marginTop: 4 },
  tapBadge: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.cardAlt,
    marginTop: 12,
  },
  tapBadgeText: { fontSize: 11.5, fontWeight: '800', color: colors.brand2 },
  tapStatus: {
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 8,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  errorText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: colors.bad, fontWeight: '600' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 22, justifyContent: 'center' },
  loadingText: { fontSize: 13, color: colors.muted },
  sectionCard: { marginTop: 14, paddingVertical: 15, paddingHorizontal: 16, borderRadius: 22 },
  switchTrack: { width: 46, height: 28, borderRadius: 999, padding: 3, justifyContent: 'center' },
  switchThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white },
  switchThumbOn: { transform: [{ translateX: 18 }] },
  overlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  overlayStatus: { flex: 1, minWidth: 140, fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
  overlaySizeActs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  sectionTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '900', color: colors.ink },
  sectionHint: { fontSize: 11.5, lineHeight: 18, color: colors.muted, marginTop: 4 },
  sectionActs: { flexDirection: 'row', gap: 8, marginTop: 12 },
  currentFile: { fontSize: 11.5, color: colors.muted, marginTop: 9 },
  assetList: { gap: 8, marginTop: 12 },
  assetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  assetIndex: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assetIndexText: { fontSize: 11.5, fontWeight: '900', color: colors.brand },
  assetThumb: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.brandSoft },
  assetName: { fontSize: 13, fontWeight: '700', color: colors.ink },
  assetMeta: { fontSize: 10.5, color: colors.muted, marginTop: 2 },
  emptyHint: { fontSize: 11.5, color: colors.muted, marginTop: 10, textAlign: 'center' },
  footNote: {
    fontSize: 11.5,
    lineHeight: 18,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 18,
    marginBottom: 6,
  },
});
