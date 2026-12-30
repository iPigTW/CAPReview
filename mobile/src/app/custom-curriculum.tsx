import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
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
  Chip,
  Icon,
  IconButton,
  SectionHead,
  Tag,
} from '@/components/ui';
import {
  CUSTOM_CHAPTER_CONTENT_MAX,
  CUSTOM_CHAPTER_SUBTITLE_MAX,
  CUSTOM_CHAPTER_TITLE_MAX,
  CUSTOM_SUBJECT_DESCRIPTION_MAX,
  CUSTOM_SUBJECT_NAME_MAX,
  CUSTOM_SUBJECT_PALETTE,
  CUSTOM_SUBJECT_TAGLINE_MAX,
  VOLS,
  VOL_LABEL,
  activeCustomChapters,
  activeCustomSubjects,
  subjectMap,
  subjects,
  validateCustomChapterInput,
  validateCustomSubjectInput,
  type CustomChapter,
  type CustomSubject,
  type VolKey,
} from '@/lib/core';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useTheme, useThemedStyles } from '@/store/ui';
import { useStore } from '@/store/store';

type SubjectDraft = {
  id?: string;
  name: string;
  tagline: string;
  description: string;
  color: string;
};

type ChapterDraft = {
  id?: string;
  subjectId: string;
  vol: VolKey | '';
  title: string;
  subtitle: string;
  content: string;
};

type DeleteTarget = { kind: 'subject' | 'chapter'; id: string; title: string };

function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) || '';
}

function SubjectRow({
  subject,
  chapterCount,
  onEdit,
  onDelete,
  onAddChapter,
  onOpen,
}: {
  subject: CustomSubject;
  chapterCount: number;
  onEdit: () => void;
  onDelete: () => void;
  onAddChapter: () => void;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Card style={styles.rowCard} testID={`custom-subject-row-${subject.id}`}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={subject.name}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}
      >
        <View style={[styles.subjectTile, { backgroundColor: subject.tint }]}>
          <Text style={[styles.subjectTileText, { color: subject.color }]}>{subject.icon}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={[styles.rowTitle, { color: colors.ink }]}>{subject.name}</Text>
            <Tag label="自訂" variant="soft" />
          </View>
          <Text style={styles.rowSub} numberOfLines={2}>
            {subject.tagline || '自訂科目'}
            {subject.description ? `・${subject.description}` : ''}
          </Text>
          <Text style={styles.rowMeta}>{chapterCount} 個自訂章節</Text>
        </View>
        <Icon name="chevron-forward" size={17} color={colors.chevron} />
      </Pressable>
      <View style={styles.rowActions}>
        <AppButton
          variant="soft"
          size="sm"
          icon="add-outline"
          onPress={onAddChapter}
          testID={`custom-subject-add-chapter-${subject.id}`}
        >
          新增章節
        </AppButton>
        <AppButton
          variant="ghost"
          size="sm"
          icon="create-outline"
          onPress={onEdit}
          testID={`custom-subject-edit-${subject.id}`}
        >
          編輯
        </AppButton>
        <AppButton
          variant="dangerSoft"
          size="sm"
          icon="trash-outline"
          onPress={onDelete}
          testID={`custom-subject-delete-${subject.id}`}
        >
          刪除
        </AppButton>
      </View>
    </Card>
  );
}

function ChapterRow({
  chapter,
  onEdit,
  onDelete,
  onOpen,
}: {
  chapter: CustomChapter;
  onEdit: () => void;
  onDelete: () => void;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const subject = subjectMap[chapter.subjectId];
  return (
    <Card style={styles.rowCard} testID={`custom-chapter-row-${chapter.id}`}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={chapter.title}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}
      >
        <View style={[styles.chapterTile, { backgroundColor: colors.brandSoft }]}>
          <Icon name="document-text-outline" size={19} color={colors.brand} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={2}>
            {chapter.title}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {[subject?.name ?? '未知科目', chapter.vol ? VOL_LABEL[chapter.vol] : '', chapter.subtitle]
              .filter(Boolean)
              .join('・')}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={2}>
            {chapter.content || '尚未填寫內容'}
          </Text>
        </View>
        <Icon name="chevron-forward" size={17} color={colors.chevron} />
      </Pressable>
      <View style={styles.rowActions}>
        <AppButton
          variant="ghost"
          size="sm"
          icon="create-outline"
          onPress={onEdit}
          testID={`custom-chapter-edit-${chapter.id}`}
        >
          編輯
        </AppButton>
        <AppButton
          variant="dangerSoft"
          size="sm"
          icon="trash-outline"
          onPress={onDelete}
          testID={`custom-chapter-delete-${chapter.id}`}
        >
          刪除
        </AppButton>
      </View>
    </Card>
  );
}

export default function CustomCurriculumScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{
    subjectId?: string | string[];
    chapterId?: string | string[];
  }>();
  const {
    state,
    saveCustomSubject,
    deleteCustomSubject,
    saveCustomChapter,
    deleteCustomChapter,
    showToast,
  } = useStore();

  const initSubjectId = firstParam(params.subjectId);
  const initChapterId = firstParam(params.chapterId);
  const initialChapter = initChapterId
    ? activeCustomChapters(state.customChapters).find((c) => c.id === initChapterId)
    : undefined;

  const [subjectEditor, setSubjectEditor] = useState<SubjectDraft | null>(null);
  const [chapterEditor, setChapterEditor] = useState<ChapterDraft | null>(() => {
    if (initialChapter) {
      return {
        id: initialChapter.id,
        subjectId: initialChapter.subjectId,
        vol: initialChapter.vol ?? '',
        title: initialChapter.title,
        subtitle: initialChapter.subtitle,
        content: initialChapter.content,
      };
    }
    if (initSubjectId && subjectMap[initSubjectId]) {
      return {
        subjectId: initSubjectId,
        vol: '',
        title: '',
        subtitle: '',
        content: '',
      };
    }
    return null;
  });
  const [subjectError, setSubjectError] = useState('');
  const [chapterError, setChapterError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const customSubjects = activeCustomSubjects(state.customSubjects);
  const customChapters = activeCustomChapters(state.customChapters);
  const openNewSubject = () => {
    setSubjectError('');
    setSubjectEditor({
      name: '',
      tagline: '',
      description: '',
      color: CUSTOM_SUBJECT_PALETTE[customSubjects.length % CUSTOM_SUBJECT_PALETTE.length].color,
    });
  };

  const openEditSubject = (s: CustomSubject) => {
    setSubjectError('');
    setSubjectEditor({
      id: s.id,
      name: s.name,
      tagline: s.tagline,
      description: s.description,
      color: s.color,
    });
  };

  const saveSubject = () => {
    if (!subjectEditor) return;
    const err = validateCustomSubjectInput(subjectEditor);
    if (err) {
      setSubjectError(err);
      return;
    }
    const editing = !!subjectEditor.id;
    saveCustomSubject({
      ...(subjectEditor.id ? { id: subjectEditor.id } : {}),
      name: subjectEditor.name,
      tagline: subjectEditor.tagline,
      description: subjectEditor.description,
      color: subjectEditor.color,
    });
    setSubjectEditor(null);
    setSubjectError('');
    showToast(editing ? '已更新科目' : '已新增科目');
  };

  const openNewChapter = (subjectId?: string) => {
    const fallback =
      subjectId && subjectMap[subjectId]
        ? subjectId
        : customSubjects[0]?.id ?? subjects[0]?.id ?? 'chinese';
    setChapterError('');
    setChapterEditor({
      subjectId: fallback,
      vol: '',
      title: '',
      subtitle: '',
      content: '',
    });
  };

  const openEditChapter = (c: CustomChapter) => {
    setChapterError('');
    setChapterEditor({
      id: c.id,
      subjectId: c.subjectId,
      vol: c.vol ?? '',
      title: c.title,
      subtitle: c.subtitle,
      content: c.content,
    });
  };

  const saveChapter = () => {
    if (!chapterEditor) return;
    const err = validateCustomChapterInput(chapterEditor, state);
    if (err) {
      setChapterError(err);
      return;
    }
    const editing = !!chapterEditor.id;
    saveCustomChapter({
      ...(chapterEditor.id ? { id: chapterEditor.id } : {}),
      subjectId: chapterEditor.subjectId,
      vol: chapterEditor.vol,
      title: chapterEditor.title,
      subtitle: chapterEditor.subtitle,
      content: chapterEditor.content,
    });
    setChapterEditor(null);
    setChapterError('');
    showToast(editing ? '已更新章節' : '已新增章節');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'subject') deleteCustomSubject(deleteTarget.id);
    else deleteCustomChapter(deleteTarget.id);
    setDeleteTarget(null);
    showToast(deleteTarget.kind === 'subject' ? '已刪除自訂科目' : '已刪除自訂章節');
  };

  return (
    <>
      <Screen title="自訂科目與章節">
        <View style={styles.wrap}>
          <Card style={styles.hero}>
            <View style={[styles.heroIcon, { backgroundColor: colors.brandSoft }]}>
              <Icon name="library-outline" size={22} color={colors.brand} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroTitle}>建立自己的複習內容</Text>
              <Text style={styles.heroText}>
                新增自訂科目與章節，可選擇冊別、填寫自己的重點筆記；完成後會出現在複習科目、冊別、搜尋與收藏中，並隨學習資料同步。
              </Text>
            </View>
          </Card>

          <View style={styles.topBtns}>
            <AppButton
              variant="brand"
              icon="add-outline"
              onPress={openNewSubject}
              testID="custom-add-subject"
              style={{ flex: 1 }}
            >
              新增科目
            </AppButton>
            <AppButton
              variant="soft"
              icon="add-outline"
              onPress={() => openNewChapter()}
              testID="custom-add-chapter"
              style={{ flex: 1 }}
            >
              新增章節
            </AppButton>
          </View>

          <View style={styles.section}>
            <SectionHead title="我的自訂科目" right={`${customSubjects.length} 科`} />
            {customSubjects.length === 0 ? (
              <Card style={styles.emptyCard} testID="custom-subject-empty">
                <Text style={styles.emptyText}>還沒有自訂科目，按「新增科目」建立第一個吧。</Text>
              </Card>
            ) : (
              customSubjects.map((s) => (
                <SubjectRow
                  key={s.id}
                  subject={s}
                  chapterCount={customChapters.filter((c) => c.subjectId === s.id).length}
                  onEdit={() => openEditSubject(s)}
                  onDelete={() => setDeleteTarget({ kind: 'subject', id: s.id, title: s.name })}
                  onAddChapter={() => openNewChapter(s.id)}
                  onOpen={() => router.push(`/subject/${s.id}`)}
                />
              ))
            )}
          </View>

          <View style={styles.section}>
            <SectionHead title="我的自訂章節" right={`${customChapters.length} 章`} />
            {customChapters.length === 0 ? (
              <Card style={styles.emptyCard} testID="custom-chapter-empty">
                <Text style={styles.emptyText}>還沒有自訂章節，可新增到自訂科目或任何現有科目中。</Text>
              </Card>
            ) : (
              customChapters
                .slice()
                .reverse()
                .map((c) => (
                  <ChapterRow
                    key={c.id}
                    chapter={c}
                    onEdit={() => openEditChapter(c)}
                    onDelete={() => setDeleteTarget({ kind: 'chapter', id: c.id, title: c.title })}
                    onOpen={() => router.push(`/chapter/${c.id}`)}
                  />
                ))
            )}
          </View>

          <Text style={styles.note}>
            自訂章節目前作為重點筆記複習使用；仍可在「我的題庫」建立題目，並選擇自訂科目作為科目分類。
          </Text>
        </View>
      </Screen>

      {/* Subject editor */}
      <Modal
        visible={!!subjectEditor}
        transparent
        animationType="slide"
        onRequestClose={() => setSubjectEditor(null)}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={() => setSubjectEditor(null)}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
              testID="custom-subject-sheet"
            >
              <View style={styles.handle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>{subjectEditor?.id ? '編輯科目' : '新增科目'}</Text>
                  <Text style={styles.sheetSub}>自訂科目會加入複習清單與科目篩選</Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => setSubjectEditor(null)}
                  testID="custom-subject-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <FieldLabel label="科目名稱" hint={`必填，最多 ${CUSTOM_SUBJECT_NAME_MAX} 字`} />
                <TextInput
                  value={subjectEditor?.name ?? ''}
                  onChangeText={(name) => {
                    setSubjectEditor((prev) => (prev ? { ...prev, name } : prev));
                    if (subjectError) setSubjectError('');
                  }}
                  placeholder="例如：程式設計、生活科技、第二外語"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  maxLength={CUSTOM_SUBJECT_NAME_MAX}
                  style={styles.input}
                  testID="custom-subject-name"
                  accessibilityLabel="自訂科目名稱"
                />
                <FieldLabel label="科目標語（選填）" hint={`最多 ${CUSTOM_SUBJECT_TAGLINE_MAX} 字`} />
                <TextInput
                  value={subjectEditor?.tagline ?? ''}
                  onChangeText={(tagline) => {
                    setSubjectEditor((prev) => (prev ? { ...prev, tagline } : prev));
                    if (subjectError) setSubjectError('');
                  }}
                  placeholder="例如：用自己的步調學程式"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  maxLength={CUSTOM_SUBJECT_TAGLINE_MAX}
                  style={styles.input}
                  testID="custom-subject-tagline"
                />
                <FieldLabel label="科目說明（選填）" hint={`最多 ${CUSTOM_SUBJECT_DESCRIPTION_MAX} 字`} />
                <TextInput
                  value={subjectEditor?.description ?? ''}
                  onChangeText={(description) => {
                    setSubjectEditor((prev) => (prev ? { ...prev, description } : prev));
                    if (subjectError) setSubjectError('');
                  }}
                  placeholder="這個科目想複習哪些內容？"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  multiline
                  textAlignVertical="top"
                  maxLength={CUSTOM_SUBJECT_DESCRIPTION_MAX}
                  style={[styles.input, styles.inputMulti]}
                  testID="custom-subject-description"
                />
                <FieldLabel label="科目顏色" hint="會用於科目圖示與進度卡片" />
                <View style={styles.colorRow}>
                  {CUSTOM_SUBJECT_PALETTE.map((p, i) => {
                    const active = subjectEditor?.color === p.color;
                    return (
                      <Pressable
                        key={p.color}
                        onPress={() =>
                          setSubjectEditor((prev) => (prev ? { ...prev, color: p.color } : prev))
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`科目顏色 ${i + 1}`}
                        accessibilityState={{ selected: active }}
                        testID={`custom-subject-color-${i}`}
                        style={[
                          styles.colorDot,
                          { backgroundColor: p.color },
                          active && { borderColor: colors.ink, borderWidth: 3 },
                        ]}
                      />
                    );
                  })}
                </View>
                {subjectError ? (
                  <View style={styles.errorBox} testID="custom-subject-error">
                    <Icon name="warning-outline" size={16} color={colors.bad} />
                    <Text style={styles.errorText}>{subjectError}</Text>
                  </View>
                ) : null}
                <View style={styles.sheetActs}>
                  <AppButton
                    variant="ghost"
                    style={{ flex: 1 }}
                    onPress={() => setSubjectEditor(null)}
                    testID="custom-subject-cancel"
                  >
                    取消
                  </AppButton>
                  <AppButton
                    variant="brand"
                    style={{ flex: 1 }}
                    onPress={saveSubject}
                    testID="custom-subject-save"
                  >
                    {subjectEditor?.id ? '儲存修改' : '新增科目'}
                  </AppButton>
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Chapter editor */}
      <Modal
        visible={!!chapterEditor}
        transparent
        animationType="slide"
        onRequestClose={() => setChapterEditor(null)}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={() => setChapterEditor(null)}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
              testID="custom-chapter-sheet"
            >
              <View style={styles.handle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>{chapterEditor?.id ? '編輯章節' : '新增章節'}</Text>
                  <Text style={styles.sheetSub}>選擇科目與冊別，寫下自己的複習筆記</Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => setChapterEditor(null)}
                  testID="custom-chapter-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <FieldLabel label="所屬科目" hint="可加入自訂科目或現有科目" />
                <View style={styles.chipWrap}>
                  {subjects.map((s) => (
                    <Chip
                      key={s.id}
                      label={s.name}
                      active={chapterEditor?.subjectId === s.id}
                      onPress={() => {
                        setChapterEditor((prev) => (prev ? { ...prev, subjectId: s.id } : prev));
                        if (chapterError) setChapterError('');
                      }}
                      testID={`custom-chapter-subject-${s.id}`}
                    />
                  ))}
                </View>
                {chapterEditor && !subjectMap[chapterEditor.subjectId] ? (
                  <Text style={styles.hint}>找不到所選科目，請重新選擇。</Text>
                ) : null}
                <FieldLabel label="冊別（選填）" hint="自訂科目可不選冊別；需要時再指定" />
                <View style={styles.chipWrap}>
                  <Chip
                    label="不選冊別"
                    active={!chapterEditor?.vol}
                    onPress={() => {
                      setChapterEditor((prev) => (prev ? { ...prev, vol: '' } : prev));
                      if (chapterError) setChapterError('');
                    }}
                    testID="custom-chapter-vol-none"
                  />
                  {VOLS.map((v) => (
                    <Chip
                      key={v.key}
                      label={v.label}
                      active={chapterEditor?.vol === v.key}
                      onPress={() => {
                        setChapterEditor((prev) => (prev ? { ...prev, vol: v.key } : prev));
                        if (chapterError) setChapterError('');
                      }}
                      testID={`custom-chapter-vol-${v.key}`}
                    />
                  ))}
                </View>
                <FieldLabel label="章節名稱" hint={`必填，最多 ${CUSTOM_CHAPTER_TITLE_MAX} 字`} />
                <TextInput
                  value={chapterEditor?.title ?? ''}
                  onChangeText={(title) => {
                    setChapterEditor((prev) => (prev ? { ...prev, title } : prev));
                    if (chapterError) setChapterError('');
                  }}
                  placeholder="例如：變數與資料型別"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  maxLength={CUSTOM_CHAPTER_TITLE_MAX}
                  style={styles.input}
                  testID="custom-chapter-title"
                />
                <FieldLabel label="章節副標（選填）" hint={`最多 ${CUSTOM_CHAPTER_SUBTITLE_MAX} 字`} />
                <TextInput
                  value={chapterEditor?.subtitle ?? ''}
                  onChangeText={(subtitle) => setChapterEditor((prev) => (prev ? { ...prev, subtitle } : prev))}
                  placeholder="例如：Python 入門・基礎語法"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  maxLength={CUSTOM_CHAPTER_SUBTITLE_MAX}
                  style={styles.input}
                  testID="custom-chapter-subtitle"
                />
                <FieldLabel
                  label="章節內容／重點筆記"
                  hint={`選填，最多 ${CUSTOM_CHAPTER_CONTENT_MAX} 字`}
                />
                <TextInput
                  value={chapterEditor?.content ?? ''}
                  onChangeText={(content) => {
                    setChapterEditor((prev) => (prev ? { ...prev, content } : prev));
                    if (chapterError) setChapterError('');
                  }}
                  placeholder="寫下重點整理、公式、例題或自己的筆記…"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  multiline
                  textAlignVertical="top"
                  maxLength={CUSTOM_CHAPTER_CONTENT_MAX}
                  style={[styles.input, styles.contentInput]}
                  testID="custom-chapter-content"
                />
                <Text style={styles.charCount}>
                  {(chapterEditor?.content ?? '').length} / {CUSTOM_CHAPTER_CONTENT_MAX}
                </Text>
                {chapterError ? (
                  <View style={styles.errorBox} testID="custom-chapter-error">
                    <Icon name="warning-outline" size={16} color={colors.bad} />
                    <Text style={styles.errorText}>{chapterError}</Text>
                  </View>
                ) : null}
                <View style={styles.sheetActs}>
                  <AppButton
                    variant="ghost"
                    style={{ flex: 1 }}
                    onPress={() => setChapterEditor(null)}
                    testID="custom-chapter-cancel"
                  >
                    取消
                  </AppButton>
                  <AppButton
                    variant="brand"
                    style={{ flex: 1 }}
                    onPress={saveChapter}
                    testID="custom-chapter-save"
                  >
                    {chapterEditor?.id ? '儲存修改' : '新增章節'}
                  </AppButton>
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        visible={!!deleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
        statusBarTranslucent
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard} testID="custom-delete-confirm">
            <Text style={styles.confirmTitle}>
              {deleteTarget?.kind === 'subject' ? '刪除自訂科目？' : '刪除自訂章節？'}
            </Text>
            <Text style={styles.confirmText}>
              「{deleteTarget?.title}」
              {deleteTarget?.kind === 'subject'
                ? ' 以及底下的自訂章節都會移除，已儲存的複習紀錄仍會保留。'
                : ' 會從科目與複習清單移除，已儲存的複習紀錄仍會保留。'}
            </Text>
            <View style={styles.sheetActs}>
              <AppButton
                variant="ghost"
                style={{ flex: 1 }}
                onPress={() => setDeleteTarget(null)}
                testID="custom-delete-cancel"
              >
                取消
              </AppButton>
              <AppButton
                variant="dangerSoft"
                style={{ flex: 1 }}
                onPress={confirmDelete}
                testID="custom-delete-ok"
              >
                確認刪除
              </AppButton>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function FieldLabel({ label, hint }: { label: string; hint?: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fieldHead}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: { paddingHorizontal: 18, paddingTop: 4 },
    hero: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, padding: 15, borderRadius: 18 },
    heroIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    heroTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '900', color: colors.ink },
    heroText: { fontSize: 12.5, lineHeight: 19.5, color: colors.ink2, marginTop: 4 },
    topBtns: { flexDirection: 'row', gap: 10, marginTop: 14 },
    section: { marginTop: 24 },
    emptyCard: { padding: 18, alignItems: 'center' },
    emptyText: { fontSize: 12.5, color: colors.muted, textAlign: 'center', lineHeight: 19 },
    rowCard: { padding: 13, marginBottom: 10, borderRadius: 17 },
    rowTitle: { fontSize: 14.5, fontWeight: '800', lineHeight: 20 },
    rowSub: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 18 },
    rowMeta: { fontSize: 11.5, color: colors.ink2, marginTop: 4, lineHeight: 17 },
    rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
    subjectTile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    subjectTileText: { fontFamily: fonts.serif, fontSize: 20, fontWeight: '900' },
    chapterTile: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    note: { fontSize: 11.5, lineHeight: 18, color: colors.muted, marginTop: 12, textAlign: 'center' },
    backdrop: { flex: 1, backgroundColor: 'rgba(18, 32, 30, 0.5)' },
    backdropFill: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
    sheet: {
      width: '100%',
      maxWidth: 480,
      maxHeight: '90%',
      backgroundColor: colors.card,
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      paddingHorizontal: 18,
      paddingTop: 10,
    },
    handle: {
      width: 42,
      height: 5,
      borderRadius: 99,
      backgroundColor: colors.line,
      alignSelf: 'center',
      marginBottom: 10,
    },
    sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
    sheetTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink },
    sheetSub: { fontSize: 12, color: colors.muted, marginTop: 3 },
    fieldHead: { marginTop: 12, marginBottom: 6 },
    fieldLabel: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
    fieldHint: { fontSize: 11.5, lineHeight: 17, color: colors.muted, marginTop: 2 },
    input: {
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.cardAlt,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: colors.ink,
    },
    inputMulti: { minHeight: 76, paddingTop: 10, lineHeight: 20 },
    contentInput: { minHeight: 150, paddingTop: 11, lineHeight: 22 },
    charCount: { fontSize: 11, color: colors.muted, textAlign: 'right', marginTop: 5 },
    colorRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    colorDot: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    hint: { fontSize: 11.5, color: colors.muted, marginTop: 6 },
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
    sheetActs: { flexDirection: 'row', gap: 10, marginTop: 16 },
    confirmBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(18, 32, 30, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 22,
    },
    confirmCard: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: colors.card,
      borderRadius: 20,
      padding: 18,
    },
    confirmTitle: { fontFamily: fonts.serif, fontSize: 18, fontWeight: '900', color: colors.ink },
    confirmText: { fontSize: 13, lineHeight: 21, color: colors.ink2, marginTop: 8 },
  });
