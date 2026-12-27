/**
 * 「我的 → 測驗筆記」：device-local notes written during a quiz session or
 * added manually. Stored in AsyncStorage under `capreview.notes.v1` (local
 * only, not synced to Firestore).
 */
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/Screen';
import {
  AppButton,
  Card,
  EmptyState,
  Icon,
  IconButton,
  PageHead,
} from '@/components/ui';
import { fmtDateTime } from '@/lib/core';
import {
  NOTE_TEXT_MAX,
  NOTE_TITLE_MAX,
  type QuizNote,
} from '@/lib/notes';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useTheme, useThemedStyles } from '@/store/ui';
import { useStore } from '@/store/store';
import {
  deleteStoredQuizNote,
  loadQuizNotes,
  saveStoredQuizNote,
} from '@/services/quizNotes';

type EditorState = {
  id?: string;
  title: string;
  text: string;
  sessionId: string;
};

export default function QuizNotesScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { showToast } = useStore();
  const [notes, setNotes] = useState<QuizNote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<QuizNote | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadQuizNotes().then((list) => {
        if (cancelled) return;
        setNotes(list);
        setLoaded(true);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const openAdd = () => {
    setEditor({ title: '', text: '', sessionId: '' });
    setEditorError('');
  };

  const openEdit = (note: QuizNote) => {
    setEditor({ id: note.id, title: note.title, text: note.text, sessionId: note.sessionId });
    setEditorError('');
  };

  const closeEditor = () => {
    if (saving) return;
    setEditor(null);
    setEditorError('');
  };

  const saveEditor = async () => {
    if (!editor || saving) return;
    if (!editor.text.trim()) {
      setEditorError('請輸入筆記內容');
      return;
    }
    setSaving(true);
    try {
      const result = await saveStoredQuizNote({
        ...(editor.id ? { id: editor.id } : {}),
        title: editor.title,
        text: editor.text,
        ...(editor.sessionId ? { sessionId: editor.sessionId } : {}),
      });
      if (!result.note) {
        setEditorError('請輸入筆記內容');
        return;
      }
      setNotes(result.notes);
      setEditor(null);
      showToast(editor.id ? '已更新測驗筆記' : '已儲存測驗筆記');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const next = await deleteStoredQuizNote(deleting.id);
      setNotes(next);
      setDeleting(null);
      showToast('已刪除測驗筆記');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Screen title="測驗筆記">
      <View style={{ paddingHorizontal: 18 }}>
        <PageHead
          title="測驗筆記"
          subtitle={`共 ${notes.length} 則・只儲存在這台裝置，不會同步到雲端`}
          style={{ paddingHorizontal: 0, paddingTop: 6 }}
        />
        <AppButton
          variant="accent"
          size="lg"
          block
          icon="add-outline"
          onPress={openAdd}
          testID="notes-add"
          style={{ marginTop: 16 }}
        >
          新增筆記
        </AppButton>

        {loaded && notes.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title="還沒有測驗筆記"
            description="在測驗中點右上角的筆記圖示，就可以一邊作答一邊記下重點；也可以在這裡按「新增筆記」。"
          >
            <AppButton variant="brand" onPress={openAdd} testID="notes-empty-add">
              新增第一則筆記
            </AppButton>
          </EmptyState>
        ) : null}

        {notes.length > 0 ? (
          <View style={{ gap: 12, marginTop: 16 }}>
            {notes.map((note) => (
              <Card key={note.id} style={styles.card} testID={`note-card-${note.id}`}>
                <Pressable
                  onPress={() => openEdit(note)}
                  accessibilityRole="button"
                  accessibilityLabel={`編輯筆記：${note.title}`}
                  testID={`note-open-${note.id}`}
                >
                  <View style={styles.head}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.noteTitle}>{note.title}</Text>
                      <Text style={styles.noteMeta}>
                        {note.sessionId ? '測驗筆記' : '手動筆記'}・{fmtDateTime(note.updatedAt)}
                      </Text>
                    </View>
                    <Icon name="chevron-forward" size={16} color={colors.chevron} />
                  </View>
                  <Text style={styles.noteBody}>{note.text}</Text>
                </Pressable>
                <View style={styles.acts}>
                  <AppButton
                    variant="soft"
                    size="sm"
                    icon="create-outline"
                    onPress={() => openEdit(note)}
                    testID={`note-edit-${note.id}`}
                  >
                    編輯
                  </AppButton>
                  <AppButton
                    variant="dangerSoft"
                    size="sm"
                    icon="trash-outline"
                    onPress={() => setDeleting(note)}
                    testID={`note-delete-${note.id}`}
                  >
                    刪除
                  </AppButton>
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        <Text style={styles.footNote}>
          測驗筆記只保存在目前這台裝置的儲存空間；重設學習資料不會清除筆記，也不會同步給其他裝置。
        </Text>
      </View>

      {/* Add / edit note */}
      <Modal
        visible={!!editor}
        transparent
        animationType="slide"
        onRequestClose={closeEditor}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={closeEditor}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>{editor?.id ? '編輯測驗筆記' : '新增測驗筆記'}</Text>
                  <Text style={styles.sheetSub}>
                    {editor?.sessionId ? '這是在測驗中記下的筆記' : '筆記只儲存在這台裝置'}
                  </Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={closeEditor}
                  testID="note-editor-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Text style={styles.label}>標題（選填）</Text>
                <TextInput
                  value={editor?.title ?? ''}
                  onChangeText={(title) => {
                    setEditor((prev) => (prev ? { ...prev, title } : prev));
                    setEditorError('');
                  }}
                  placeholder="例如：數學模擬考要注意的地方"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  maxLength={NOTE_TITLE_MAX}
                  style={styles.input}
                  testID="note-title-input"
                />
                <Text style={styles.label}>筆記內容</Text>
                <TextInput
                  value={editor?.text ?? ''}
                  onChangeText={(text) => {
                    setEditor((prev) => (prev ? { ...prev, text } : prev));
                    setEditorError('');
                  }}
                  placeholder="寫下重點、易錯觀念或下次要複習的地方…"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  multiline
                  textAlignVertical="top"
                  maxLength={NOTE_TEXT_MAX}
                  style={[styles.input, styles.inputMulti]}
                  testID="note-text-input"
                />
                <Text style={styles.count}>
                  {(editor?.text ?? '').length} / {NOTE_TEXT_MAX}
                </Text>
                {editorError ? (
                  <View style={styles.errorBox} testID="note-editor-error">
                    <Icon name="warning-outline" size={16} color={colors.bad} />
                    <Text style={styles.errorText}>{editorError}</Text>
                  </View>
                ) : null}
                <View style={styles.editorActs}>
                  <AppButton
                    variant="ghost"
                    style={{ flex: 1 }}
                    disabled={saving}
                    onPress={closeEditor}
                    testID="note-editor-cancel"
                  >
                    取消
                  </AppButton>
                  <AppButton
                    variant="brand"
                    style={{ flex: 1 }}
                    loading={saving}
                    onPress={() => void saveEditor()}
                    testID="note-editor-save"
                  >
                    儲存筆記
                  </AppButton>
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        visible={!!deleting}
        transparent
        animationType="fade"
        onRequestClose={() => (deleteBusy ? undefined : setDeleting(null))}
        statusBarTranslucent
      >
        <Pressable
          style={styles.backdropFill}
          onPress={() => (deleteBusy ? undefined : setDeleting(null))}
        >
          <Pressable
            style={[styles.confirmSheet, { paddingBottom: 22 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.confirmTitle}>刪除這則測驗筆記？</Text>
            <Text style={styles.confirmBody}>
              {deleting ? `「${deleting.title}」刪除後無法復原。` : ''}
            </Text>
            <View style={styles.editorActs}>
              <AppButton
                variant="ghost"
                style={{ flex: 1 }}
                disabled={deleteBusy}
                onPress={() => setDeleting(null)}
                testID="note-delete-cancel"
              >
                先不要
              </AppButton>
              <AppButton
                variant="accent"
                style={{ flex: 1 }}
                loading={deleteBusy}
                onPress={() => void confirmDelete()}
                testID="note-delete-confirm"
              >
                刪除筆記
              </AppButton>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { paddingVertical: 15, paddingHorizontal: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noteTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '800', color: colors.ink },
  noteMeta: { fontSize: 11.5, color: colors.muted, marginTop: 3 },
  noteBody: { fontSize: 14, lineHeight: 22, color: colors.ink2, marginTop: 10 },
  acts: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  footNote: { fontSize: 11.5, lineHeight: 18, color: colors.muted, textAlign: 'center', marginTop: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(18, 32, 30, 0.5)' },
  backdropFill: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  sheetHandle: {
    width: 42,
    height: 5,
    borderRadius: 99,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink },
  sheetSub: { fontSize: 12, color: colors.muted, marginTop: 3, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '800', color: colors.ink2, marginTop: 12, marginBottom: 6 },
  input: {
    minHeight: 44,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.cardAlt,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
  },
  inputMulti: { minHeight: 150, paddingTop: 11 },
  count: { fontSize: 11, color: colors.muted, textAlign: 'right', marginTop: 5 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  errorText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: colors.bad, fontWeight: '600' },
  editorActs: { flexDirection: 'row', gap: 10, marginTop: 16 },
  confirmSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  confirmTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink },
  confirmBody: { fontSize: 13.5, lineHeight: 22, color: colors.ink2, marginTop: 8 },
});
