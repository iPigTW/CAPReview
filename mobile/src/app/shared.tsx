/**
 * 共享題庫廣場：瀏覽公開分享的題庫、匯入到自己的題庫，
 * 以及刪除這台裝置先前上傳的分享（需本機擁有權憑證）。
 */
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/Screen';
import { AppButton, Card, Chip, Icon, IconButton, Tag } from '@/components/ui';
import {
  SHORT_NAME,
  fmtDateTime,
  subjectMap,
  subjects,
} from '@/lib/core';
import {
  filterSharedBanks,
  sharedBankImportInputs,
  type SharedBankSummary,
} from '@/lib/sharedBanks';
import { fonts, type ThemeColors } from '@/lib/theme';
import { getIdToken } from '@/services/googleAuth';
import {
  deleteSharedBank,
  getSharedBank,
  listSharedBanks,
} from '@/services/sharedBanks';
import { useStore } from '@/store/store';
import { useTheme, useThemedStyles } from '@/store/ui';

function shortSubject(id: string): string {
  return SHORT_NAME[id] || subjectMap[id]?.name || id;
}

export default function SharedBanksScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { state, addCustomQuestions, showToast } = useStore();

  const [banks, setBanks] = useState<SharedBankSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [importingId, setImportingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SharedBankSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // A signed-in user's ID token lets the API mark their own uploads (`mine`).
        const token = await getIdToken();
        const list = await listSharedBanks(token);
        if (cancelled) return;
        setBanks(list);
        setError('');
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error && err.message ? err.message : '無法載入共享題庫，請稍後再試');
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filtered = filterSharedBanks(banks, { query, subjectId: subjectFilter });

  const refresh = () => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
  };

  const importPack = async (summary: SharedBankSummary) => {
    if (importingId) return;
    setImportingId(summary.id);
    try {
      const pack = await getSharedBank(summary.id);
      const { inputs, skipped } = sharedBankImportInputs(pack, state.customQuestions);
      if (!inputs.length) {
        showToast(skipped ? '這些題目已經在你的題庫中了' : '這份題庫沒有可匯入的題目');
        return;
      }
      addCustomQuestions(inputs);
      showToast(skipped ? `已匯入 ${inputs.length} 題（${skipped} 題重複略過）` : `已匯入 ${inputs.length} 題到我的題庫`);
      router.push('/mybank');
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : '匯入失敗，請稍後再試');
    } finally {
      setImportingId(null);
    }
  };

  const askDelete = (summary: SharedBankSummary) => {
    setDeleteError('');
    setDeleting(summary);
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const token = await getIdToken();
      if (!token) {
        setDeleteError('請先登入上傳這份題庫的 Google 帳號，才能刪除分享。');
        return;
      }
      await deleteSharedBank(deleting.id, token);
      setDeleting(null);
      showToast('已刪除共享題庫');
      setRefreshing(true);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setDeleteError(err instanceof Error && err.message ? err.message : '刪除失敗，請稍後再試');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Screen
      title="共享題庫廣場"
      right={
        refreshing ? (
          <ActivityIndicator color={colors.brand} style={{ width: 40 }} />
        ) : (
          <IconButton
            name="refresh-outline"
            accessibilityLabel="重新整理共享題庫"
            onPress={refresh}
            testID="shared-refresh"
          />
        )
      }
    >
      <View style={{ paddingHorizontal: 18 }}>
        <Text style={styles.intro}>
          這裡是大家公開分享的題庫。匯入後題目會存進你的「我的題庫」，可自己練習、編輯，答錯也會進錯題本。
        </Text>

        <View style={styles.searchBox}>
          <Icon name="search-outline" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="搜尋題庫名稱、作者或說明"
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.brand}
            style={styles.searchInput}
            testID="shared-search"
            autoCorrect={false}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="清除搜尋"
              hitSlop={8}
              testID="shared-search-clear"
            >
              <Icon name="close-circle" size={18} color={colors.chevron} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.chipWrap}>
          <Chip
            label="全部科目"
            active={subjectFilter === 'all'}
            onPress={() => setSubjectFilter('all')}
            testID="shared-subject-all"
          />
          {subjects.map((s) => (
            <Chip
              key={s.id}
              label={shortSubject(s.id)}
              active={subjectFilter === s.id}
              onPress={() => setSubjectFilter(s.id)}
              testID={`shared-subject-${s.id}`}
            />
          ))}
        </View>

        {loading ? (
          <Card style={styles.stateCard} testID="shared-loading">
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>正在載入共享題庫…</Text>
          </Card>
        ) : error && !banks.length ? (
          <Card style={styles.stateCard} testID="shared-error">
            <View style={[styles.stateIcon, { backgroundColor: colors.badSoft }]}>
              <Icon name="cloud-offline-outline" size={28} color={colors.bad} />
            </View>
            <Text style={styles.stateTitle}>共享題庫載入失敗</Text>
            <Text style={styles.stateText}>{error}</Text>
            <AppButton variant="brand" size="sm" onPress={refresh} testID="shared-retry" style={{ marginTop: 14 }}>
              重新整理
            </AppButton>
          </Card>
        ) : filtered.length === 0 ? (
          <Card style={styles.stateCard} testID="shared-empty">
            <View style={styles.stateIcon}>
              <Icon name="globe-outline" size={28} color={colors.brand} />
            </View>
            <Text style={styles.stateTitle}>
              {banks.length === 0 ? '還沒有人分享題庫' : '找不到符合的題庫'}
            </Text>
            <Text style={styles.stateText}>
              {banks.length === 0
                ? '把你的題庫上傳到這裡，讓其他同學也能一起練習。'
                : '試試其他關鍵字或科目，或把篩選條件改回全部科目。'}
            </Text>
            {banks.length === 0 ? (
              <AppButton
                variant="brand"
                size="sm"
                icon="cloud-upload-outline"
                onPress={() => router.push('/mybank')}
                testID="shared-go-upload"
                style={{ marginTop: 14 }}
              >
                去上傳我的題庫
              </AppButton>
            ) : null}
          </Card>
        ) : (
          <View style={{ gap: 12, marginTop: 16 }}>
            {error ? (
              <Text style={styles.inlineError} testID="shared-inline-error">
                {error}（顯示的是上次載入的列表）
              </Text>
            ) : null}
            {filtered.map((b) => {
              const mine = b.mine === true;
              return (
                <Card key={b.id} style={styles.card} testID={`shared-card-${b.id}`}>
                  <View style={styles.cardHead}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.cardTitle}>{b.title}</Text>
                      <Text style={styles.cardMeta}>
                        by {b.author}・{fmtDateTime(b.updatedAt)} 更新
                      </Text>
                    </View>
                    {mine ? <Tag label="我分享的" variant="gold" /> : null}
                  </View>
                  {b.description ? <Text style={styles.cardDesc}>{b.description}</Text> : null}
                  <View style={styles.tagRow}>
                    {b.subjectIds.map((id) => {
                      const s = subjectMap[id];
                      return (
                        <Tag
                          key={id}
                          label={shortSubject(id)}
                          bg={s?.tint ?? colors.surfaceMuted}
                          color={s?.color ?? colors.ink2}
                        />
                      );
                    })}
                    <Tag label={`${b.questionCount} 題`} variant="soft" />
                  </View>
                  <View style={styles.cardFoot}>
                    {mine ? (
                      <AppButton
                        variant="dangerSoft"
                        size="sm"
                        icon="trash-outline"
                        onPress={() => askDelete(b)}
                        testID={`shared-delete-${b.id}`}
                      >
                        刪除分享
                      </AppButton>
                    ) : (
                      <Text style={styles.localHint}>匯入後可自由編輯</Text>
                    )}
                    <View style={{ flex: 1 }} />
                    <AppButton
                      variant="accent"
                      size="sm"
                      icon="download-outline"
                      loading={importingId === b.id}
                      disabled={importingId !== null && importingId !== b.id}
                      onPress={() => void importPack(b)}
                      testID={`shared-import-${b.id}`}
                    >
                      匯入題庫
                    </AppButton>
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        <Text style={styles.footNote}>
          共享題庫由使用者匿名上傳，內容可能未經審核；若發現不適當或侵權的題庫，請勿匯入。題目僅供練習參考，正確性請自行判斷。
        </Text>
      </View>

      {/* Delete owned share confirmation */}
      <Modal
        visible={!!deleting}
        transparent
        animationType="fade"
        onRequestClose={() => (deleteBusy ? undefined : setDeleting(null))}
        statusBarTranslucent
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => (deleteBusy ? undefined : setDeleting(null))}
          accessibilityLabel="關閉"
        >
          <Pressable
            style={[styles.confirmSheet, { paddingBottom: 22 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.confirmTitle}>刪除這份共享題庫？</Text>
            <Text style={styles.confirmBody}>
              {deleting
                ? `「${deleting.title}」將從共享廣場移除，其他人將無法再看到或匯入；已經被別人匯入的題目不會受到影響。`
                : ''}
            </Text>
            {deleteError ? (
              <View style={styles.errorBox} testID="shared-delete-error">
                <Icon name="warning-outline" size={16} color={colors.bad} />
                <Text style={styles.errorText}>{deleteError}</Text>
              </View>
            ) : null}
            <View style={styles.confirmActs}>
              <AppButton
                variant="ghost"
                style={{ flex: 1 }}
                disabled={deleteBusy}
                onPress={() => setDeleting(null)}
                testID="shared-delete-cancel"
              >
                先不要
              </AppButton>
              <AppButton
                variant="accent"
                style={{ flex: 1 }}
                loading={deleteBusy}
                onPress={() => void confirmDelete()}
                testID="shared-delete-confirm"
              >
                刪除分享
              </AppButton>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  intro: { fontSize: 13, color: colors.muted, lineHeight: 21, marginTop: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 15,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  stateCard: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, marginTop: 16, borderRadius: 22 },
  stateIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  stateTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  stateText: { fontSize: 13, color: colors.muted, lineHeight: 21, textAlign: 'center', marginTop: 6 },
  inlineError: { fontSize: 12, color: colors.bad, lineHeight: 18 },
  card: { padding: 16, borderRadius: 20 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontFamily: fonts.serif, fontSize: 17, fontWeight: '900', color: colors.ink, lineHeight: 24 },
  cardMeta: { fontSize: 11.5, color: colors.muted, marginTop: 3 },
  cardDesc: { fontSize: 13, color: colors.ink2, lineHeight: 21, marginTop: 9 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  localHint: { fontSize: 11.5, color: colors.muted },
  footNote: { fontSize: 11.5, color: colors.muted, lineHeight: 18, textAlign: 'center', marginTop: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(18, 32, 30, 0.5)', justifyContent: 'flex-end', alignItems: 'center' },
  confirmSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  confirmTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink, marginBottom: 8 },
  confirmBody: { fontSize: 13.5, color: colors.ink2, lineHeight: 23.5, marginBottom: 18 },
  confirmActs: { flexDirection: 'row', gap: 10 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginBottom: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  errorText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: colors.bad, fontWeight: '600' },
});
