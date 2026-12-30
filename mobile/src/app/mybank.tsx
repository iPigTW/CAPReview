/**
 * 「我的題庫」：手動出題 + 透過 OpenAI 相容端點請 AI 出題。
 * 題目存於 AppState.customQuestions（登入後同步 Firestore）；AI 端點、
 * 模型與 API 金鑰只存在本機 AsyncStorage，不會上傳到本 App 的雲端。
 */
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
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

import { QuestionFigure } from '@/components/QuestionFigure';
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
  AI_COUNT_MAX,
  AI_COUNT_MIN,
  AI_COUNT_OPTIONS,
  AI_DIFFICULTIES,
  AI_EXTRA_PROMPT_MAX,
  AI_PROVIDERS,
  AI_TIMEOUT_MAX,
  AI_TIMEOUT_MIN,
  DEFAULT_AI_CONFIG,
  DEFAULT_AI_TIMEOUT_SEC,
  formatAIChapterScope,
  isExpandableAIError,
  parseAICount,
  parseAITimeout,
  presetFor,
  validateAIConfig,
  type AIConfig,
  type AIDifficulty,
  type AIProviderId,
} from '@/lib/aiQuestions';
import {
  CUSTOM_BANK_NAME_MAX,
  QUIZ_KEYS,
  SHORT_NAME,
  VOL_KEYS,
  VOL_LABEL,
  activeCustomQuestions,
  customQuizId,
  subjectMap,
  subjects,
  validateCustomQuestionInput,
  type CustomQuestion,
  type CustomQuestionSource,
} from '@/lib/core';
import {
  BANK_FILTER_ALL,
  BANK_FILTER_UNCLASSIFIED,
  bankFilterValue,
  bankNameFromFilter,
  cleanBankName,
  customBankProgress,
  listCustomBanks,
  matchesBankFilter,
  onlineBankCatalog,
  type CustomBankOption,
  type OnlineBankCatalog,
} from '@/lib/customBanks';
import {
  SHARED_MAX_QUESTIONS,
  normalizeSharedDraft,
  sharedQuestionsFromCustom,
  validateSharedDraft,
  type SharedBankSummary,
} from '@/lib/sharedBanks';
import { fonts, type ThemeColors } from '@/lib/theme';
import { generateAIQuestions, loadAIConfig, saveAIConfig } from '@/services/aiGenerator';
import { loadCachedBankCatalog, saveCachedBankCatalog } from '@/services/bankCatalog';
import { getIdToken } from '@/services/googleAuth';
import {
  createSharedBank,
  listSharedBanks,
  updateSharedBank,
} from '@/services/sharedBanks';
import { useStore } from '@/store/store';
import { useTheme, useThemedStyles } from '@/store/ui';

type ManualDraft = {
  id?: string;
  subjectId: string;
  topic: string;
  bank: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
};

type EditorState = {
  draft: ManualDraft;
  error: string;
  source: CustomQuestionSource;
};

function blankDraft(subjectId = 'chinese', bank = ''): ManualDraft {
  return {
    subjectId,
    topic: '',
    bank: cleanBankName(bank),
    question: '',
    options: ['', '', '', ''],
    answer: 0,
    explanation: '',
  };
}

function subjectLabel(id: string): string {
  return subjectMap[id]?.name ?? id;
}

function shortSubject(id: string): string {
  return SHORT_NAME[id] || subjectLabel(id);
}

function FieldLabel({ label, hint }: { label: string; hint?: string }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fieldHead}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {hint ? <Text style={[styles.fieldHint, { color: colors.muted }]}>{hint}</Text> : null}
    </View>
  );
}

export default function MyBankScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const {
    state,
    sync,
    launchQuiz,
    showToast,
    saveCustomQuestion,
    addCustomQuestions,
    moveCustomQuestionsToBank,
    renameCustomBank,
    deleteCustomBank,
    deleteCustomQuestion,
  } = useStore();

  const [filter, setFilter] = useState<string>('all');
  const [bankFilter, setBankFilter] = useState<string>(BANK_FILTER_ALL);
  const [onlineCatalog, setOnlineCatalog] = useState<OnlineBankCatalog>({ names: [], ownedNames: [] });
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState('');
  const [deleteBankTarget, setDeleteBankTarget] = useState<string | null>(null);
  const [revealedBankIds, setRevealedBankIds] = useState<string[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkBank, setBulkBank] = useState('');
  const [bulkError, setBulkError] = useState('');

  const [aiOpen, setAiOpen] = useState(false);
  const [aiConfig, setAiConfig] = useState<AIConfig>({ ...DEFAULT_AI_CONFIG });
  const [aiSubjectId, setAiSubjectId] = useState('math');
  const [aiBank, setAiBank] = useState('');
  const [aiChapterIds, setAiChapterIds] = useState<string[]>([]);
  const [aiChaptersOpen, setAiChaptersOpen] = useState(false);
  const [aiCountInput, setAiCountInput] = useState('3');
  const aiCount = parseAICount(aiCountInput);
  const [aiTimeoutInput, setAiTimeoutInput] = useState(String(DEFAULT_AI_TIMEOUT_SEC));
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>('medium');
  const [aiExtraPrompt, setAiExtraPrompt] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiErrorExpanded, setAiErrorExpanded] = useState(false);
  const aiErrorExpandable = !!aiError && isExpandableAIError(aiError);
  const [generating, setGenerating] = useState(false);

  // Publish / update to the public shared-bank plaza.
  const [shareOpen, setShareOpen] = useState(false);
  const [ownedShares, setOwnedShares] = useState<SharedBankSummary[]>([]);
  const [shareMode, setShareMode] = useState<'new' | string>('new');
  const [shareTitle, setShareTitle] = useState('');
  const [shareAuthor, setShareAuthor] = useState('');
  const [shareDescription, setShareDescription] = useState('');
  const [shareBankKey, setShareBankKey] = useState<string>(BANK_FILTER_UNCLASSIFIED);
  const [shareError, setShareError] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadAIConfig().then((cfg) => {
      if (!cancelled) {
        setAiConfig(cfg);
        setAiTimeoutInput(String(cfg.timeoutSec));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Online shared-bank titles are the shared classification used by local decks.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await loadCachedBankCatalog();
      if (!cancelled && (cached.names.length || cached.ownedNames.length)) {
        setOnlineCatalog(cached);
      }
      try {
        const token = await getIdToken();
        const list = await listSharedBanks(token);
        if (cancelled) return;
        const next = onlineBankCatalog(list);
        setOnlineCatalog(next);
        await saveCachedBankCatalog(next);
      } catch {
        // Offline / API unavailable: keep the last cached online classification.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sync.user?.uid]);

  const active = activeCustomQuestions(state.customQuestions);
  const localBankOptions = listCustomBanks(active);
  const namedLocalBanks = localBankOptions.filter((o) => Boolean(o.name));
  const bankOptions = listCustomBanks(active, onlineCatalog.names);
  const filtered = active.filter(
    (q) =>
      (filter === 'all' || q.subjectId === filter) &&
      matchesBankFilter(q, bankFilter),
  );
  const counts: Record<string, number> = {};
  for (const q of active) counts[q.subjectId] = (counts[q.subjectId] ?? 0) + 1;
  const deleting = deleteId ? active.find((q) => q.id === deleteId) : undefined;
  const activeBankDefault =
    bankFilter !== BANK_FILTER_ALL && bankFilter !== BANK_FILTER_UNCLASSIFIED
      ? bankNameFromFilter(bankFilter)
      : '';
  const progress = customBankProgress(filtered, state.qstats);
  const progressBankLabel =
    bankFilter === BANK_FILTER_ALL
      ? ''
      : bankFilter === BANK_FILTER_UNCLASSIFIED
        ? '未分類'
        : bankNameFromFilter(bankFilter);
  const progressBankDisplay =
    progressBankLabel && progressBankLabel !== '未分類' ? `「${progressBankLabel}」` : progressBankLabel;
  const progressScope =
    [filter === 'all' ? '' : shortSubject(filter), progressBankDisplay].filter(Boolean).join('・') || '全部題庫';
  const practiceScope = [filter === 'all' ? '' : shortSubject(filter), progressBankDisplay]
    .filter(Boolean)
    .join('・');
  const shareBankOption = localBankOptions.find((o) => o.key === shareBankKey);
  const shareBankQuestions = shareBankOption
    ? active.filter((q) => matchesBankFilter(q, shareBankKey))
    : [];
  const shareBankIsUnclassified = shareBankKey === BANK_FILTER_UNCLASSIFIED;
  const shareEffectiveTitle = shareBankIsUnclassified
    ? cleanBankName(shareTitle)
    : shareBankOption?.name ?? '';
  const shareSubjectSummary = Array.from(
    new Set(shareBankQuestions.map((q) => shortSubject(q.subjectId))),
  ).join('、');
  const onlineBankNames = onlineCatalog.names;
  const bankFilterIsOnlineOnly =
    bankFilter !== BANK_FILTER_ALL && !localBankOptions.some((o) => o.key === bankFilter);
  const selectedQuestions = active.filter((q) => selectedIds.includes(q.id));
  const selectedQuestionIds = selectedQuestions.map((q) => q.id);
  const renameBankCount = renameTarget
    ? active.filter((q) => cleanBankName(q.bank) === renameTarget).length
    : 0;
  const deleteBankCount = deleteBankTarget
    ? active.filter((q) => cleanBankName(q.bank) === deleteBankTarget).length
    : 0;
  const pickShareBankKey = (options: CustomBankOption[]): string => {
    const current = options.find((o) => o.key === bankFilter);
    if (current) return current.key;
    return options.find((o) => o.name)?.key ?? options[0]?.key ?? BANK_FILTER_UNCLASSIFIED;
  };

  const openCreate = () => {
    setEditor({
      draft: blankDraft(filter !== 'all' ? filter : 'chinese', activeBankDefault),
      error: '',
      source: 'manual',
    });
  };

  const openEdit = (q: CustomQuestion) => {
    setEditor({
      draft: {
        id: q.id,
        subjectId: q.subjectId,
        topic: q.topic,
        bank: q.bank ?? '',
        question: q.question,
        options: [...q.options],
        answer: q.answer,
        explanation: q.explanation,
      },
      error: '',
      source: q.source,
    });
  };

  const patchDraft = (patch: Partial<ManualDraft>) => {
    setEditor((prev) => (prev ? { ...prev, draft: { ...prev.draft, ...patch }, error: '' } : prev));
  };

  const patchOption = (index: number, text: string) => {
    setEditor((prev) => {
      if (!prev) return prev;
      const options = prev.draft.options.slice();
      options[index] = text;
      return { ...prev, draft: { ...prev.draft, options }, error: '' };
    });
  };

  const saveEditor = () => {
    if (!editor) return;
    const d = editor.draft;
    const input = {
      ...(d.id ? { id: d.id } : {}),
      subjectId: d.subjectId,
      topic: d.topic,
      bank: d.bank,
      question: d.question,
      options: d.options,
      answer: d.answer,
      explanation: d.explanation,
      source: editor.source,
    };
    const err = validateCustomQuestionInput(input);
    if (err) {
      setEditor({ ...editor, error: err });
      return;
    }
    saveCustomQuestion(input);
    setEditor(null);
    showToast(d.id ? '已更新題目' : '已儲存題目');
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    deleteCustomQuestion(deleteId);
    setDeleteId(null);
    showToast('已刪除題目');
  };

  const openManageBanks = () => {
    setManageOpen(true);
    setRenameTarget(null);
    setRenameDraft('');
    setRenameError('');
    setDeleteBankTarget(null);
  };

  const closeManageBanks = () => {
    setManageOpen(false);
    setRenameTarget(null);
    setRenameDraft('');
    setRenameError('');
    setDeleteBankTarget(null);
  };

  const backToBankList = () => {
    setRenameTarget(null);
    setRenameDraft('');
    setRenameError('');
    setDeleteBankTarget(null);
  };

  const beginBankRename = (name: string) => {
    setDeleteBankTarget(null);
    setRenameTarget(name);
    setRenameDraft(name);
    setRenameError('');
  };

  const beginBankDelete = (name: string) => {
    setRenameTarget(null);
    setRenameDraft('');
    setRenameError('');
    setDeleteBankTarget(name);
  };

  const saveBankRename = () => {
    if (!renameTarget) return;
    const targetName = cleanBankName(renameDraft);
    if (!targetName) {
      setRenameError('請輸入題庫名稱');
      return;
    }
    if (targetName === renameTarget) {
      setRenameError('新名稱與原本相同');
      return;
    }
    if (bankOptions.some((o) => o.name && o.name === targetName && o.name !== renameTarget)) {
      setRenameError(`已有同名題庫「${targetName}」`);
      return;
    }
    const oldName = renameTarget;
    renameCustomBank(oldName, targetName);
    if (bankFilter === bankFilterValue(oldName)) setBankFilter(bankFilterValue(targetName));
    showToast(`已將題庫「${oldName}」改名為「${targetName}」（${renameBankCount} 題）`);
    backToBankList();
  };

  const confirmBankDelete = () => {
    if (!deleteBankTarget) return;
    const name = deleteBankTarget;
    const count = deleteBankCount;
    deleteCustomBank(name);
    if (bankFilter === bankFilterValue(name)) setBankFilter(BANK_FILTER_UNCLASSIFIED);
    showToast(
      count
        ? `已刪除題庫「${name}」，${count} 題已保留並移到未分類`
        : `已刪除題庫「${name}」`,
    );
    backToBankList();
  };

  const toggleSelectMode = () => {
    if (selectMode) {
      setSelectMode(false);
      setSelectedIds([]);
      setBulkOpen(false);
      return;
    }
    setSelectMode(true);
    setSelectedIds([]);
  };

  const toggleSelectQuestion = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllFilteredQuestions = () => {
    const ids = filtered.map((q) => q.id);
    if (!ids.length) return;
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const openBulkAssign = () => {
    if (!selectedQuestionIds.length) {
      showToast('先選取要放進題庫的題目');
      return;
    }
    setBulkBank(activeBankDefault);
    setBulkError('');
    setBulkOpen(true);
  };

  const saveBulkAssign = () => {
    const ids = selectedQuestionIds;
    if (!ids.length) {
      setBulkError('請先選取至少 1 題');
      return;
    }
    const target = cleanBankName(bulkBank);
    const changed = selectedQuestions.filter((q) => cleanBankName(q.bank) !== target).length;
    if (changed) moveCustomQuestionsToBank(ids, target);
    setBulkOpen(false);
    setSelectMode(false);
    setSelectedIds([]);
    setFilter('all');
    setBankFilter(bankFilterValue(target));
    if (changed) {
      showToast(target ? `已將 ${changed} 題放進題庫「${target}」` : `已將 ${changed} 題移到未分類`);
    } else {
      showToast(target ? `這些題目已經在題庫「${target}」` : '這些題目已經在未分類');
    }
  };

  const startPractice = (questions: CustomQuestion[]) => {
    if (!questions.length) {
      showToast('這個範圍還沒有題目');
      return;
    }
    const questionIds = questions.map((q) => customQuizId(q.id));
    const ok = launchQuiz({
      mode: 'practice',
      vols: VOL_KEYS.slice(),
      subjectIds: [],
      count: questionIds.length,
      explicitIds: questionIds,
      label: `我的題庫・${questionIds.length} 題`,
      retrySpec: { kind: 'custom', questionIds },
    });
    if (ok) router.push('/quiz/run?from=bank');
    else showToast('無法開始練習，請再試一次');
  };

  const openAI = () => {
    setAiBank(activeBankDefault);
    setAiError('');
    setAiOpen(true);
  };

  const chooseProvider = (id: AIProviderId) => {
    const preset = presetFor(id);
    setAiConfig((prev) => ({
      ...prev,
      provider: id,
      baseUrl: id === 'custom' ? prev.baseUrl : preset.baseUrl,
      model: id === 'custom' ? prev.model : preset.defaultModel,
    }));
    setAiError('');
  };

  const aiSubject = subjectMap[aiSubjectId];
  const aiChapters = aiSubject?.chapters ?? [];
  const aiVolumeGroups = VOL_KEYS.map((vol) => ({
    vol: String(vol),
    label: VOL_LABEL[vol],
    chapters: aiChapters.filter((ch) => ch.vol === vol),
  })).filter((group) => group.chapters.length > 0);
  const aiLooseChapters = aiChapters.filter((ch) => !ch.vol);
  const aiChapterGroups = [
    ...aiVolumeGroups,
    ...(aiLooseChapters.length
      ? [{ vol: 'custom', label: '自訂章節', chapters: aiLooseChapters }]
      : []),
  ];
  const aiSelectedChapters = aiChapters.filter((ch) => aiChapterIds.includes(ch.id));
  const aiTopic = formatAIChapterScope(aiSelectedChapters);

  const chooseAISubject = (id: string) => {
    setAiSubjectId(id);
    setAiChapterIds([]);
    setAiError('');
  };

  const toggleAIChapter = (id: string) => {
    setAiChapterIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    if (aiError) setAiError('');
  };

  const runAI = async () => {
    if (generating) return;
    setAiError('');
    setAiErrorExpanded(false);
    const validation = validateAIConfig(aiConfig);
    if (validation) {
      setAiError(validation);
      return;
    }
    const count = parseAICount(aiCountInput);
    if (count === null) {
      setAiError(`請輸入 ${AI_COUNT_MIN}–${AI_COUNT_MAX} 的整數題數`);
      return;
    }
    const timeoutSec = parseAITimeout(aiTimeoutInput);
    if (timeoutSec === null) {
      setAiError(`請輸入 ${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 的整數秒數`);
      return;
    }
    const cfg: AIConfig = { ...aiConfig, timeoutSec };
    setGenerating(true);
    try {
      await saveAIConfig(cfg);
      const inputs = await generateAIQuestions(cfg, {
        subjectId: aiSubjectId,
        topic: aiTopic,
        count,
        difficulty: aiDifficulty,
        extraPrompt: aiExtraPrompt,
      });
      const bankName = cleanBankName(aiBank);
      addCustomQuestions(inputs.map((q) => ({ ...q, ...(bankName ? { bank: bankName } : {}) })));
      setAiExtraPrompt('');
      setAiOpen(false);
      showToast(`AI 已新增 ${inputs.length} 題`);
      if (filter !== 'all' && filter !== aiSubjectId) setFilter('all');
    } catch (err) {
      setAiErrorExpanded(false);
      setAiError(err instanceof Error && err.message ? err.message : 'AI 出題失敗，請稍後再試');
    } finally {
      setGenerating(false);
    }
  };

  const loadOwnedShares = async (): Promise<void> => {
    try {
      const token = await getIdToken();
      if (!token) {
        setOwnedShares([]);
        return;
      }
      const list = await listSharedBanks(token);
      const nextCatalog = onlineBankCatalog(list);
      setOnlineCatalog(nextCatalog);
      void saveCachedBankCatalog(nextCatalog);
      setOwnedShares(list.filter((b) => b.mine === true));
    } catch {
      setOwnedShares([]);
    }
  };

  const openShare = async () => {
    if (!active.length) {
      showToast('先建立或匯入題目再分享');
      return;
    }
    setOwnedShares([]);
    setShareMode('new');
    setShareBankKey(pickShareBankKey(localBankOptions));
    setShareTitle('');
    setShareAuthor(sync.user?.displayName?.trim().slice(0, 30) || '匿名同學');
    setShareDescription('');
    setShareError('');
    setShareOpen(true);
    if (sync.user) void loadOwnedShares();
  };

  const selectShareBank = (key: string) => {
    setShareBankKey(key);
    setShareError('');
    if (key === BANK_FILTER_UNCLASSIFIED) setShareTitle('');
  };

  const handleShareLogin = async () => {
    setShareError('');
    await sync.signIn();
    await loadOwnedShares();
  };

  const selectShareMode = (mode: 'new' | string) => {
    setShareMode(mode);
    setShareError('');
    if (mode === 'new') {
      setShareBankKey(pickShareBankKey(localBankOptions));
      setShareTitle('');
      setShareDescription('');
      setShareAuthor(sync.user?.displayName?.trim().slice(0, 30) || '匿名同學');
      return;
    }
    const summary = ownedShares.find((o) => o.id === mode);
    if (summary) {
      setShareAuthor(summary.author || '匿名同學');
      setShareDescription(summary.description || '');
      const title = cleanBankName(summary.title);
      const match = localBankOptions.find((o) => o.name && o.name === title);
      if (match) {
        setShareBankKey(match.key);
        setShareTitle('');
      } else {
        // No local deck with the online title yet: ask the user to pick one.
        setShareBankKey('');
      }
    }
  };

  const runShare = async () => {
    if (sharing) return;
    setShareError('');
    if (!sync.user) {
      setShareError('請先登入 Google 帳號才能上傳題目');
      return;
    }
    if (!shareBankOption || !shareBankQuestions.length) {
      setShareError('請先選擇有題目的離線題庫；上傳會直接分享整本題庫');
      return;
    }
    const title = shareEffectiveTitle;
    if (!title) {
      setShareError('請填寫線上題庫名稱（也會成為上傳後的離線題庫分類）');
      return;
    }
    if (shareBankQuestions.length > SHARED_MAX_QUESTIONS) {
      setShareError(
        `離線題庫「${shareBankOption.label}」共 ${shareBankQuestions.length} 題，線上單本上限 ${SHARED_MAX_QUESTIONS} 題，請先分成多個題庫`,
      );
      return;
    }
    const raw = {
      title,
      description: shareDescription,
      author: shareAuthor,
      questions: sharedQuestionsFromCustom(shareBankQuestions),
    };
    const validation = validateSharedDraft(raw);
    if (validation) {
      setShareError(validation);
      return;
    }
    const draft = normalizeSharedDraft(raw);
    if (!draft) {
      setShareError('題庫內容格式不正確');
      return;
    }
    setSharing(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('登入狀態已失效，請重新登入 Google 帳號');
      if (shareMode === 'new') {
        await createSharedBank(draft, token);
        showToast(`已分享整本題庫「${draft.title}」到共享廣場`);
      } else {
        const owned = ownedShares.find((o) => o.id === shareMode);
        if (!owned) throw new Error('找不到這份分享，請改用「建立新分享」');
        await updateSharedBank(owned.id, draft, token);
        showToast(`已更新共享題庫「${draft.title}」`);
      }
      if (shareBankIsUnclassified) {
        moveCustomQuestionsToBank(
          shareBankQuestions.map((q) => q.id),
          draft.title,
        );
        setBankFilter(bankFilterValue(draft.title));
      }
      const onlineName = cleanBankName(draft.title);
      if (onlineName) {
        setOnlineCatalog((prev) => {
          const next: OnlineBankCatalog = {
            names: Array.from(new Set([...prev.names, onlineName])),
            ownedNames: Array.from(new Set([...prev.ownedNames, onlineName])),
          };
          void saveCachedBankCatalog(next);
          return next;
        });
      }
      setShareOpen(false);
    } catch (err) {
      setShareError(err instanceof Error && err.message ? err.message : '上傳失敗，請稍後再試');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen contentStyle={{ paddingBottom: 34 }}>
      <PageHead
        title="我的題庫"
        subtitle="自己出題或請 AI 幫忙出題，存進專屬題庫後就能直接開始練習；答錯也會自動進錯題本。"
      />

      <View style={{ paddingHorizontal: 18 }}>
        {/* Summary + primary actions */}
        <Card style={styles.hero} testID="bank-hero">
          <View style={styles.heroTop}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroKicker}>自訂與 AI 題目</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                <Text style={styles.heroNum}>{active.length}</Text>
                <Text style={styles.heroUnit}>題</Text>
              </View>
              <Text style={styles.heroHint}>
                {active.length
                  ? '登入 Google 帳號時會同步到雲端，換裝置也能練習。'
                  : '手動命題最可控；AI 出題可接 OpenAI、DeepSeek、Gemini 等相容端點。'}
              </Text>
            </View>
            <View style={styles.heroIcon}>
              <Icon name="library-outline" size={26} color={colors.goldInk} />
            </View>
          </View>
          <View style={styles.heroActs}>
            <AppButton
              variant="accent"
              icon="create-outline"
              onPress={openCreate}
              testID="bank-add-manual"
              style={{ flex: 1 }}
            >
              自己出題
            </AppButton>
            <AppButton
              variant="brand"
              icon="sparkles-outline"
              onPress={openAI}
              testID="bank-open-ai"
              style={{ flex: 1 }}
            >
              AI 出題
            </AppButton>
          </View>
          <View style={styles.heroSecondary}>
            <AppButton
              variant="soft"
              size="sm"
              icon="globe-outline"
              onPress={() => router.push('/shared')}
              testID="bank-open-shared"
              style={{ flex: 1 }}
            >
              共享題庫廣場
            </AppButton>
            <AppButton
              variant="soft"
              size="sm"
              icon="cloud-upload-outline"
              disabled={active.length === 0}
              onPress={() => void openShare()}
              testID="bank-open-share"
              style={{ flex: 1 }}
            >
              上傳我的題庫
            </AppButton>
          </View>
          {filtered.length > 0 ? (
            <AppButton
              variant="soft"
              icon="play"
              onPress={() => startPractice(filtered)}
              testID="bank-start-practice"
              style={{ marginTop: 10 }}
            >
              開始練習{practiceScope ? `・${practiceScope}（${filtered.length} 題）` : `（${filtered.length} 題）`}
            </AppButton>
          ) : null}
        </Card>
      </View>

      {/* Question-bank progress */}
      {active.length > 0 ? (
        <View style={{ paddingHorizontal: 18, marginTop: 16 }}>
          <Card style={styles.progressCard} testID="bank-progress-card">
            <View style={styles.progressHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.progressTitle}>{progressScope}進度</Text>
                <Text style={styles.progressStats} testID="bank-progress-stats">
                  已寫 {progress.answered}/{progress.total} 題・正確率 {progress.accuracy}%
                </Text>
              </View>
              <Text style={styles.progressPct} testID="bank-progress-percent">
                {progress.progress}%
              </Text>
            </View>
            <View style={styles.progressTrack} testID="bank-progress-track">
              <View
                style={[styles.progressFill, { width: `${progress.progress}%` }]}
                testID="bank-progress-fill"
              />
            </View>
            <Text style={styles.progressHint}>
              已答對 {progress.correct} / {progress.total} 題・正確率越高，進度條越滿
            </Text>
          </Card>
        </View>
      ) : null}

      {/* Subject + question-bank filters */}
      {active.length > 0 ? (
        <View style={{ paddingHorizontal: 18, marginTop: 18 }}>
          <Text style={styles.filterLabel}>科目</Text>
          <View style={styles.chipWrap}>
            <Chip
              label="全部"
              count={`${active.length}`}
              active={filter === 'all'}
              onPress={() => setFilter('all')}
              testID="bank-filter-all"
            />
            {subjects.map((s) => (
              <Chip
                key={s.id}
                label={shortSubject(s.id)}
                count={`${counts[s.id] ?? 0}`}
                active={filter === s.id}
                onPress={() => setFilter(s.id)}
                testID={`bank-filter-${s.id}`}
              />
            ))}
          </View>
          <View style={styles.filterHead}>
            <Text style={[styles.filterLabel, { marginTop: 14 }]}>題庫</Text>
            <View style={styles.filterTools}>
              {onlineBankNames.length > 0 ? (
                <Text style={styles.onlineHint} testID="bank-online-catalog">
                  已同步線上分類 {onlineBankNames.length} 本
                  {onlineCatalog.ownedNames.length
                    ? `・我的 ${onlineCatalog.ownedNames.length} 本`
                    : ''}
                </Text>
              ) : null}
              {namedLocalBanks.length > 0 ? (
                <Pressable
                  onPress={openManageBanks}
                  accessibilityRole="button"
                  accessibilityLabel="管理題庫"
                  testID="bank-manage-open"
                  style={({ pressed }) => [styles.manageEntry, pressed && { opacity: 0.75 }]}
                >
                  <Icon name="pencil-outline" size={13} color={colors.brand2} />
                  <Text style={styles.manageEntryText}>管理題庫</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <View style={styles.chipWrap}>
            <Chip
              label="全部題庫"
              count={`${active.length}`}
              active={bankFilter === BANK_FILTER_ALL}
              onPress={() => setBankFilter(BANK_FILTER_ALL)}
              testID="bank-deck-all"
            />
            {bankOptions.map((option, index) => (
              <Chip
                key={option.key}
                label={option.label}
                count={`${option.count}`}
                active={bankFilter === option.key}
                onPress={() => setBankFilter(option.key)}
                testID={`bank-deck-${index}`}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* List / empty */}
      <View style={{ paddingHorizontal: 18, marginTop: 18 }}>
        {active.length > 0 ? (
          <View style={styles.selectHead}>
            <Text style={styles.selectTitle}>我的題目（{filtered.length}）</Text>
            <Pressable
              onPress={toggleSelectMode}
              accessibilityRole="button"
              accessibilityState={{ selected: selectMode }}
              testID="bank-select-toggle"
              style={({ pressed }) => [styles.selectToggle, selectMode && styles.selectToggleOn, pressed && { opacity: 0.75 }]}
            >
              <Icon
                name={selectMode ? 'close-circle-outline' : 'albums-outline'}
                size={16}
                color={selectMode ? colors.brand : colors.brand2}
              />
              <Text style={[styles.selectToggleText, selectMode && { color: colors.brand }]}>
                {selectMode ? '結束選取' : '選取題目放入題庫'}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {selectMode ? (
          <Card style={styles.selectBar} testID="bank-select-bar">
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text style={styles.selectCount} testID="bank-selected-count">
                已選 {selectedQuestionIds.length} 題
              </Text>
              <Text style={styles.selectHint}>勾選下方題目，再按「放入題庫…」</Text>
            </View>
            <View style={styles.selectActs}>
              <AppButton
                variant="soft"
                size="sm"
                disabled={filtered.length === 0}
                onPress={selectAllFilteredQuestions}
                testID="bank-select-all"
              >
                全選目前（{filtered.length}）
              </AppButton>
              <AppButton
                variant="ghost"
                size="sm"
                disabled={selectedQuestionIds.length === 0}
                onPress={() => setSelectedIds([])}
                testID="bank-select-clear"
              >
                清除
              </AppButton>
              <AppButton
                variant="brand"
                size="sm"
                icon="folder-open-outline"
                disabled={selectedQuestionIds.length === 0}
                onPress={openBulkAssign}
                testID="bank-bulk-open"
              >
                放入題庫…
              </AppButton>
            </View>
          </Card>
        ) : null}
        {active.length === 0 ? (
          <Card style={styles.emptyCard} testID="bank-empty">
            <View style={styles.emptyIcon}>
              <Icon name="sparkles-outline" size={28} color={colors.brand} />
            </View>
            <Text style={styles.emptyTitle}>題庫還是空的</Text>
            <Text style={styles.emptyText}>
              按「自己出題」輸入題幹、四個選項與詳解；或按「AI 出題」設定一次 API 端點與模型，讓 AI 依科目與範圍產生四選一題目。
            </Text>
          </Card>
        ) : filtered.length === 0 ? (
          <Card style={styles.emptyCard} testID="bank-filter-empty">
            <Text style={styles.emptyTitle}>
              {bankFilter === BANK_FILTER_ALL
                ? `${subjectLabel(filter)}還沒有自訂題目`
                : `${progressScope}還沒有題目`}
            </Text>
            <Text style={styles.emptyText}>
              {bankFilter === BANK_FILTER_ALL
                ? '可以切回「全部」，或按上方按鈕新增這個科目的題目。'
                : bankFilterIsOnlineOnly
                  ? '這是線上題庫分類，本機還沒有題目；可按上方按鈕新增題目（題庫欄位已帶入此分類），或到共享廣場匯入同名題庫。'
                  : '可以切換其他題庫或科目，或編輯題目的「題庫」欄位把它移到這個題庫。'}
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 12 }}>
            {filtered.map((q) => {
              const subject = subjectMap[q.subjectId];
              const revealed = revealedBankIds.includes(q.id);
              const toggleReveal = () =>
                setRevealedBankIds((prev) =>
                  prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id],
                );
              const selected = selectedIds.includes(q.id);
              return (
                <Card key={q.id} style={[styles.qCard, selected && styles.qCardSelected]} testID={`bank-card-${q.id}`}>
                  {selectMode ? (
                    <Pressable
                      onPress={() => toggleSelectQuestion(q.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`${selected ? '取消選取' : '選取'}題目：${q.question}`}
                      testID={`bank-select-${q.id}`}
                      style={({ pressed }) => [styles.qSelectRow, pressed && { opacity: 0.7 }]}
                    >
                      <Icon
                        name={selected ? 'checkbox' : 'square-outline'}
                        size={21}
                        color={selected ? colors.brand : colors.muted}
                      />
                      <Text style={[styles.qSelectText, selected && { color: colors.brand }]}>
                        {selected ? '已選取' : '選取這題'}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={toggleReveal}
                    accessibilityRole="button"
                    accessibilityLabel={revealed ? '收合選項、答案與解析' : '查看選項、答案與解析'}
                    testID={`bank-reveal-${q.id}`}
                  >
                    <View style={styles.qMeta}>
                      <Tag
                        label={subjectLabel(q.subjectId)}
                        bg={subject?.tint}
                        color={subject?.color}
                      />
                      {q.source === 'ai' ? (
                        <Tag label={`AI・${q.model || '模型'}`} variant="soft" />
                      ) : q.source === 'shared' ? (
                        <Tag label={`共享・${q.sourceTitle || '共享題庫'}`} variant="soft" />
                      ) : (
                        <Tag label="自己出題" variant="gold" />
                      )}
                      {q.bank ? <Tag label={`題庫・${q.bank}`} variant="soft" /> : null}
                      {q.topic ? <Tag label={q.topic} variant="gray" /> : null}
                      {q.figure ? <Tag label="附圖" variant="accent" /> : null}
                    </View>
                    <Text style={styles.qStem}>{q.question}</Text>
                    {q.figure ? <QuestionFigure figure={q.figure} /> : null}
                    {revealed ? (
                      <>
                        <View style={{ gap: 6, marginTop: 10 }}>
                          {q.options.map((opt, i) => {
                            const ok = i === q.answer;
                            return (
                              <View
                                key={i}
                                style={[styles.optLine, ok && { backgroundColor: colors.okSoft, borderColor: colors.okSoft }]}
                              >
                                <Text style={[styles.optLineText, ok && { color: colors.ok, fontWeight: '700' }]}>
                                  {QUIZ_KEYS[i]}. {opt}
                                  {ok ? '　✓ 正確答案' : ''}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                        {q.explanation ? (
                          <Text style={styles.qExp}>
                            <Text style={{ fontWeight: '800', color: colors.ink2 }}>解析：</Text>
                            {q.explanation}
                          </Text>
                        ) : null}
                        <View style={styles.revealFooter}>
                          <Text style={styles.revealFooterText}>收合答案與解析</Text>
                          <Icon name="chevron-up" size={15} color={colors.muted} />
                        </View>
                      </>
                    ) : (
                      <View style={styles.revealRow}>
                        <Icon name="eye-outline" size={16} color={colors.brand3} />
                        <Text style={styles.revealText}>點一下查看選項、答案與解析</Text>
                        <Icon name="chevron-down" size={15} color={colors.muted} />
                      </View>
                    )}
                  </Pressable>
                  {selectMode ? null : (
                    <View style={styles.qActs}>
                      <AppButton
                        variant="soft"
                        size="sm"
                        icon="create-outline"
                        onPress={() => openEdit(q)}
                        testID={`bank-edit-${q.id}`}
                      >
                        編輯
                      </AppButton>
                      <AppButton
                        variant="dangerSoft"
                        size="sm"
                        icon="trash-outline"
                        onPress={() => setDeleteId(q.id)}
                        testID={`bank-delete-${q.id}`}
                      >
                        刪除
                      </AppButton>
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        )}

        <Text style={styles.footNote}>
          AI 出題的端點、模型與 API 金鑰只保存在這台裝置（{Platform.OS === 'web' ? '瀏覽器 localStorage' : 'App 本機儲存'}），不會同步到 CAPReview 雲端；題目本身會隨學習進度同步。
        </Text>
      </View>

      {/* Manual editor sheet */}
      <Modal
        visible={!!editor}
        transparent
        animationType="slide"
        onRequestClose={() => setEditor(null)}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={() => setEditor(null)}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>{editor?.draft.id ? '編輯題目' : '自己出題'}</Text>
                  <Text style={styles.sheetSub}>
                    {editor?.source === 'ai'
                      ? 'AI 生成・可再手動調整'
                      : editor?.source === 'shared'
                        ? '從共享題庫匯入・可再手動調整'
                        : '四選一單選題，儲存後可立即練習'}
                  </Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => setEditor(null)}
                  testID="manual-close"
                  buttonSize={36}
                />
              </View>
              {editor ? (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingBottom: 6 }}
                >
                  <FieldLabel label="科目" />
                  <View style={styles.chipWrap}>
                    {subjects.map((s) => (
                      <Chip
                        key={s.id}
                        label={shortSubject(s.id)}
                        active={editor.draft.subjectId === s.id}
                        onPress={() => patchDraft({ subjectId: s.id })}
                        testID={`manual-subject-${s.id}`}
                      />
                    ))}
                  </View>

                  <FieldLabel label="主題／章節範圍" hint="選填，例如：七上 一元一次方程式" />
                  <TextInput
                    value={editor.draft.topic}
                    onChangeText={(topic) => patchDraft({ topic })}
                    placeholder="例如：八年級 酸鹼鹽"
                    placeholderTextColor={colors.placeholder}
                    selectionColor={colors.brand}
                    style={styles.input}
                    testID="manual-topic"
                    maxLength={120}
                  />

                  <FieldLabel label="題庫" hint="選填；與線上共享題庫分類共用，不用上傳也能分組" />
                  <TextInput
                    value={editor.draft.bank}
                    onChangeText={(bank) => patchDraft({ bank: bank.slice(0, CUSTOM_BANK_NAME_MAX) })}
                    placeholder="例如：數學複習、會考衝刺（留空為未分類）"
                    placeholderTextColor={colors.placeholder}
                    selectionColor={colors.brand}
                    style={styles.input}
                    testID="manual-bank"
                    maxLength={CUSTOM_BANK_NAME_MAX}
                  />
                  {bankOptions.some((b) => b.name) ? (
                    <View style={[styles.chipWrap, { marginBottom: 8 }]}>
                      {bankOptions
                        .filter((b) => b.name)
                        .map((b, idx) => (
                          <Chip
                            key={b.key}
                            label={b.label}
                            active={cleanBankName(editor.draft.bank) === b.name}
                            onPress={() => patchDraft({ bank: b.name })}
                            testID={`manual-bank-pick-${idx}`}
                          />
                        ))}
                      <Chip
                        label="未分類"
                        active={!cleanBankName(editor.draft.bank)}
                        onPress={() => patchDraft({ bank: '' })}
                        testID="manual-bank-pick-none"
                      />
                    </View>
                  ) : null}

                  <FieldLabel label="題目" />
                  <TextInput
                    value={editor.draft.question}
                    onChangeText={(question) => patchDraft({ question })}
                    placeholder="輸入完整題幹…"
                    placeholderTextColor={colors.placeholder}
                    selectionColor={colors.brand}
                    style={[styles.input, styles.inputMulti]}
                    multiline
                    textAlignVertical="top"
                    testID="manual-question"
                    maxLength={1500}
                  />

                  <FieldLabel label="四個選項" hint="點右側「正解」標記正確答案" />
                  {editor.draft.options.map((opt, i) => {
                    const ok = editor.draft.answer === i;
                    return (
                      <View key={i} style={styles.optionEditRow}>
                        <View style={[styles.optionLetter, ok && { backgroundColor: colors.okSoft }]}>
                          <Text style={[styles.optionLetterText, ok && { color: colors.ok }]}>
                            {QUIZ_KEYS[i]}
                          </Text>
                        </View>
                        <TextInput
                          value={opt}
                          onChangeText={(text) => patchOption(i, text)}
                          placeholder={`選項 ${QUIZ_KEYS[i]}`}
                          placeholderTextColor={colors.placeholder}
                          selectionColor={colors.brand}
                          style={[styles.input, { flex: 1, marginBottom: 0 }]}
                          testID={`manual-option-${i}`}
                          maxLength={300}
                        />
                        <Pressable
                          onPress={() => patchDraft({ answer: i })}
                          accessibilityRole="button"
                          accessibilityLabel={`設選項 ${QUIZ_KEYS[i]} 為正確答案`}
                          accessibilityState={{ selected: ok }}
                          testID={`manual-answer-${i}`}
                          style={[styles.answerBtn, ok && { backgroundColor: colors.okSoft, borderColor: colors.ok }]}
                        >
                          <Icon
                            name={ok ? 'checkmark-circle' : 'ellipse-outline'}
                            size={16}
                            color={ok ? colors.ok : colors.muted}
                          />
                          <Text style={[styles.answerBtnText, ok && { color: colors.ok }]}>正解</Text>
                        </Pressable>
                      </View>
                    );
                  })}

                  <FieldLabel label="解析" hint="選填，說明為什麼選這個答案" />
                  <TextInput
                    value={editor.draft.explanation}
                    onChangeText={(explanation) => patchDraft({ explanation })}
                    placeholder="寫下解題關鍵或常見陷阱…"
                    placeholderTextColor={colors.placeholder}
                    selectionColor={colors.brand}
                    style={[styles.input, styles.inputMulti]}
                    multiline
                    textAlignVertical="top"
                    testID="manual-explanation"
                    maxLength={1200}
                  />

                  {editor.error ? (
                    <View style={styles.errorBox} testID="manual-error">
                      <Icon name="warning-outline" size={16} color={colors.bad} />
                      <Text style={styles.errorText}>{editor.error}</Text>
                    </View>
                  ) : null}

                  <AppButton
                    variant="accent"
                    size="lg"
                    block
                    icon="checkmark"
                    onPress={saveEditor}
                    testID="manual-save"
                    style={{ marginTop: 16 }}
                  >
                    儲存題目
                  </AppButton>
                </ScrollView>
              ) : null}
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* AI generation sheet */}
      <Modal
        visible={aiOpen}
        transparent
        animationType="slide"
        onRequestClose={() => (generating ? undefined : setAiOpen(false))}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={() => (generating ? undefined : setAiOpen(false))}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>AI 出題</Text>
                  <Text style={styles.sheetSub}>OpenAI 相容的 Chat Completions 端點</Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => (generating ? undefined : setAiOpen(false))}
                  testID="ai-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 6 }}
              >
                <FieldLabel label="AI 供應商" hint="選 preset 會自動帶入端點與預設模型" />
                <View style={styles.chipWrap}>
                  {AI_PROVIDERS.map((p) => (
                    <Chip
                      key={p.id}
                      label={p.label}
                      active={aiConfig.provider === p.id}
                      onPress={() => chooseProvider(p.id)}
                      testID={`ai-provider-${p.id}`}
                    />
                  ))}
                </View>
                <Text style={styles.providerHint}>{presetFor(aiConfig.provider).hint}</Text>

                <FieldLabel label="API Base URL" hint="完整 /chat/completions 網址" />
                <TextInput
                  value={aiConfig.baseUrl}
                  onChangeText={(baseUrl) => setAiConfig((prev) => ({ ...prev, baseUrl }))}
                  placeholder="https://api.openai.com/v1/chat/completions"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  testID="ai-base-url"
                />

                <FieldLabel label="模型名稱" hint="依供應商支援的模型為準" />
                <TextInput
                  value={aiConfig.model}
                  onChangeText={(model) => setAiConfig((prev) => ({ ...prev, model }))}
                  placeholder="例如：gpt-4o-mini、deepseek-chat"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  testID="ai-model"
                />

                <FieldLabel label="API 金鑰" hint="只存在本機、不會同步" />
                <TextInput
                  value={aiConfig.apiKey}
                  onChangeText={(apiKey) => setAiConfig((prev) => ({ ...prev, apiKey }))}
                  placeholder="sk-..."
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  style={styles.input}
                  testID="ai-key"
                />

                <FieldLabel
                  label="逾時時間"
                  hint={`等待 AI 回應的最長時間（${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 秒）`}
                />
                <View style={styles.aiCountRow}>
                  <TextInput
                    value={aiTimeoutInput}
                    onChangeText={(text) => {
                      setAiTimeoutInput(text.replace(/[^\d]/g, '').slice(0, 3));
                      if (aiError) setAiError('');
                    }}
                    placeholder="90"
                    placeholderTextColor={colors.placeholder}
                    selectionColor={colors.brand}
                    keyboardType="number-pad"
                    maxLength={3}
                    style={[styles.input, styles.aiCountInput]}
                    testID="ai-timeout-input"
                    accessibilityLabel="AI 出題逾時秒數"
                  />
                  <Text style={styles.aiCountUnit}>
                    秒（{AI_TIMEOUT_MIN}–{AI_TIMEOUT_MAX}）
                  </Text>
                </View>

                <FieldLabel label="儲存到題庫" hint="選填；與線上共享題庫分類共用，不用上傳也能分組" />
                <TextInput
                  value={aiBank}
                  onChangeText={(bank) => {
                    setAiBank(bank.slice(0, CUSTOM_BANK_NAME_MAX));
                    if (aiError) setAiError('');
                  }}
                  placeholder="例如：數學複習、會考衝刺（留空為未分類）"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  style={styles.input}
                  testID="ai-bank"
                  maxLength={CUSTOM_BANK_NAME_MAX}
                />
                {bankOptions.some((b) => b.name) ? (
                  <View style={[styles.chipWrap, { marginTop: 8 }]}>
                    {bankOptions
                      .filter((b) => b.name)
                      .map((b, idx) => (
                        <Chip
                          key={b.key}
                          label={b.label}
                          active={cleanBankName(aiBank) === b.name}
                          onPress={() => setAiBank(b.name)}
                          testID={`ai-bank-pick-${idx}`}
                        />
                      ))}
                    <Chip
                      label="未分類"
                      active={!cleanBankName(aiBank)}
                      onPress={() => setAiBank('')}
                      testID="ai-bank-pick-none"
                    />
                  </View>
                ) : null}

                <FieldLabel label="出題科目" />
                <View style={styles.chipWrap}>
                  {subjects.map((s) => (
                    <Chip
                      key={s.id}
                      label={shortSubject(s.id)}
                      active={aiSubjectId === s.id}
                      onPress={() => chooseAISubject(s.id)}
                      testID={`ai-subject-${s.id}`}
                    />
                  ))}
                </View>

                <FieldLabel label="範圍／章節" hint="從所選科目選取章節；不選代表該科核心觀念" />
                <Pressable
                  style={styles.aiChapterPicker}
                  onPress={() => setAiChaptersOpen((open) => !open)}
                  accessibilityRole="button"
                  accessibilityLabel="選取 AI 出題章節"
                  testID="ai-chapters-toggle"
                >
                  <Text
                    style={[
                      styles.aiChapterPickerText,
                      aiSelectedChapters.length === 0 && { color: colors.muted },
                    ]}
                    numberOfLines={2}
                  >
                    {aiSelectedChapters.length > 0
                      ? `已選 ${aiSelectedChapters.length} 章：${aiSelectedChapters.map((ch) => ch.title).join('、')}`
                      : '未選取章節（依該科核心觀念出題）'}
                  </Text>
                  <Icon
                    name={aiChaptersOpen ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.muted}
                  />
                </Pressable>
                {aiChaptersOpen ? (
                  <View style={styles.aiChapterBox} testID="ai-chapters-panel">
                    {aiChapterGroups.map((group) => (
                      <View key={group.vol} style={{ marginTop: 8 }}>
                        <Text style={styles.aiChapterGroupLabel}>{group.label}</Text>
                        <View style={styles.chipWrap}>
                          {group.chapters.map((ch) => (
                            <Chip
                              key={ch.id}
                              label={ch.title}
                              active={aiChapterIds.includes(ch.id)}
                              onPress={() => toggleAIChapter(ch.id)}
                              testID={`ai-chapter-${ch.id}`}
                            />
                          ))}
                        </View>
                      </View>
                    ))}
                    {aiSelectedChapters.length > 0 ? (
                      <Pressable
                        style={styles.aiChapterClear}
                        onPress={() => {
                          setAiChapterIds([]);
                          setAiError('');
                        }}
                        accessibilityRole="button"
                        testID="ai-chapters-clear"
                      >
                        <Icon name="close-circle-outline" size={16} color={colors.muted} />
                        <Text style={styles.aiChapterClearText}>清除已選章節</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                <FieldLabel label="難度" />
                <View style={styles.chipWrap}>
                  {AI_DIFFICULTIES.map((d) => (
                    <Chip
                      key={d.id}
                      label={d.label}
                      active={aiDifficulty === d.id}
                      onPress={() => setAiDifficulty(d.id)}
                      testID={`ai-difficulty-${d.id}`}
                    />
                  ))}
                </View>
                <Text style={styles.providerHint}>
                  {AI_DIFFICULTIES.find((d) => d.id === aiDifficulty)?.hint}
                </Text>

                <FieldLabel
                  label="其他提示（選填）"
                  hint={`最多 ${AI_EXTRA_PROMPT_MAX} 字；會附加到出題提示詞，可要求 AI 附圖`}
                />
                <TextInput
                  value={aiExtraPrompt}
                  onChangeText={(text) => {
                    setAiExtraPrompt(text.replace(/\r\n?/g, '\n').slice(0, AI_EXTRA_PROMPT_MAX));
                    if (aiError) setAiError('');
                  }}
                  placeholder="例如：多用生活情境題、畫出幾何圖形、加強計算步驟…"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  multiline
                  textAlignVertical="top"
                  maxLength={AI_EXTRA_PROMPT_MAX}
                  style={[styles.input, styles.aiExtraInput]}
                  testID="ai-extra-prompt"
                  accessibilityLabel="AI 出題其他提示"
                />
                <View style={[styles.chipWrap, { marginTop: 7 }]}>
                  <Chip
                    label="請 AI 為題目加上附圖"
                    onPress={() =>
                      setAiExtraPrompt((prev) => {
                        const hint = '請為適合的題目加上清楚示意圖（例如幾何圖、數線、統計圖或流程圖）。';
                        if (prev.includes('示意圖') || prev.includes('附圖')) return prev.slice(0, AI_EXTRA_PROMPT_MAX);
                        const next = prev.trim() ? `${prev.trim()}\n${hint}` : hint;
                        return next.slice(0, AI_EXTRA_PROMPT_MAX);
                      })
                    }
                    testID="ai-extra-figure-chip"
                  />
                </View>
                <Text style={styles.providerHint}>
                  {aiExtraPrompt.trim()
                    ? `已填 ${aiExtraPrompt.trim().length} / ${AI_EXTRA_PROMPT_MAX} 字，會一起送給 AI。`
                    : '不填也可以；填了會影響出題風格與取材方向，也可輸入「畫圖／附圖」請 AI 製作示意圖。'}
                </Text>

                <FieldLabel label="題數" hint={`可自行輸入 ${AI_COUNT_MIN}–${AI_COUNT_MAX} 題`} />
                <View style={styles.aiCountRow}>
                  <TextInput
                    value={aiCountInput}
                    onChangeText={(text) => {
                      setAiCountInput(text.replace(/[^\d]/g, '').slice(0, 3));
                      if (aiError) setAiError('');
                    }}
                    placeholder="自訂題數"
                    placeholderTextColor={colors.placeholder}
                    selectionColor={colors.brand}
                    keyboardType="number-pad"
                    maxLength={3}
                    style={[styles.input, styles.aiCountInput]}
                    testID="ai-count-input"
                    accessibilityLabel="AI 出題題數"
                  />
                  <Text style={styles.aiCountUnit}>
                    題（{AI_COUNT_MIN}–{AI_COUNT_MAX}）
                  </Text>
                </View>
                <View style={[styles.chipWrap, { marginTop: 8 }]}>
                  {AI_COUNT_OPTIONS.map((n) => (
                    <Chip
                      key={n}
                      label={`${n} 題`}
                      active={aiCountInput === String(n)}
                      onPress={() => {
                        setAiCountInput(String(n));
                        if (aiError) setAiError('');
                      }}
                      testID={`ai-count-${n}`}
                    />
                  ))}
                </View>

                {aiError ? (
                  <View style={styles.errorBox} testID="ai-error">
                    <Icon name="warning-outline" size={16} color={colors.bad} style={styles.errorIcon} />
                    <View style={styles.aiErrorBody}>
                      <Text
                        style={styles.aiErrorText}
                        numberOfLines={aiErrorExpandable && !aiErrorExpanded ? 3 : undefined}
                        selectable
                        testID="ai-error-text"
                      >
                        {aiError}
                      </Text>
                      {aiErrorExpandable ? (
                        <Pressable
                          onPress={() => setAiErrorExpanded((expanded) => !expanded)}
                          style={styles.aiErrorToggle}
                          accessibilityRole="button"
                          accessibilityLabel={aiErrorExpanded ? '收合錯誤訊息' : '展開完整錯誤訊息'}
                          testID="ai-error-toggle"
                        >
                          <Text style={styles.aiErrorToggleText}>
                            {aiErrorExpanded ? '收合錯誤訊息' : '展開完整錯誤訊息'}
                          </Text>
                          <Icon
                            name={aiErrorExpanded ? 'chevron-up' : 'chevron-down'}
                            size={14}
                            color={colors.bad}
                          />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                <AppButton
                  variant="brand"
                  size="lg"
                  block
                  icon="sparkles-outline"
                  loading={generating}
                  onPress={() => void runAI()}
                  testID="ai-generate"
                  style={{ marginTop: 16 }}
                >
                  {generating ? 'AI 正在出題…' : aiCount !== null ? `請 AI 出 ${aiCount} 題` : `請輸入 ${AI_COUNT_MIN}–${AI_COUNT_MAX} 題`}
                </AppButton>
                <Text style={styles.securityNote}>
                  出題時會把你填的科目、範圍與難度送到你設定的 AI 端點；API 金鑰只存在這台裝置，不會經過 CAPReview 伺服器。若使用本機模型，端點可用 http://localhost 或 http://10.0.2.2。
                </Text>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Publish to shared-bank plaza */}
      <Modal
        visible={shareOpen}
        transparent
        animationType="slide"
        onRequestClose={() => (sharing ? undefined : setShareOpen(false))}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={() => (sharing ? undefined : setShareOpen(false))}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>上傳到共享題庫</Text>
                  <Text style={styles.sheetSub}>公開給所有 CAPReview 使用者瀏覽與匯入</Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => (sharing ? undefined : setShareOpen(false))}
                  testID="share-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 6 }}
              >
                {!sync.user ? (
                  <View style={styles.shareGate} testID="share-login-gate">
                    <View style={styles.shareGateIcon}>
                      <Icon name="logo-google" size={26} color={colors.brand} />
                    </View>
                    <Text style={styles.shareGateTitle}>上傳題目前需要先登入</Text>
                    <Text style={styles.shareGateText}>
                      {sync.configured
                        ? '為了避免匿名濫用，並讓你可以在任何裝置登入同一個 Google 帳號管理分享，上傳、更新與刪除共享題庫都需要先登入。瀏覽與匯入其他人的題庫不需要登入。'
                        : '目前版本尚未設定 Firebase 登入，因此無法上傳分享；瀏覽與匯入共享題庫仍可使用。'}
                    </Text>
                    {shareError ? (
                      <View style={styles.errorBox} testID="share-error">
                        <Icon name="warning-outline" size={16} color={colors.bad} />
                        <Text style={styles.errorText}>{shareError}</Text>
                      </View>
                    ) : null}
                    <AppButton
                      variant="brand"
                      size="lg"
                      block
                      icon="logo-google"
                      loading={sync.status === 'signing-in'}
                      disabled={!sync.configured}
                      onPress={() => void handleShareLogin()}
                      testID="share-login"
                    >
                      使用 Google 帳號登入
                    </AppButton>
                    <Text style={styles.shareGateHint}>
                      登入後即可整本上傳你的離線題庫（目前共 {localBankOptions.length} 個題庫、{active.length} 題）。
                    </Text>
                  </View>
                ) : null}
                {sync.user ? (
                  <>
                {ownedShares.length > 0 ? (
                  <>
                    <FieldLabel label="分享方式" hint="可建立新分享，或更新你帳號上傳過的線上題庫" />
                    <View style={styles.chipWrap}>
                      <Chip
                        label="建立新分享"
                        active={shareMode === 'new'}
                        onPress={() => selectShareMode('new')}
                        testID="share-mode-new"
                      />
                      {ownedShares.map((o) => (
                        <Chip
                          key={o.id}
                          label={o.title}
                          active={shareMode === o.id}
                          onPress={() => selectShareMode(o.id)}
                          testID={`share-mode-${o.id}`}
                        />
                      ))}
                    </View>
                  </>
                ) : null}

                <FieldLabel
                  label="選擇要上傳的離線題庫"
                  hint={`整本上傳（共 ${active.length} 題），不逐一勾選`}
                />
                <View style={[styles.chipWrap, { marginBottom: 8 }]}>
                  {localBankOptions.map((option, index) => (
                    <Chip
                      key={option.key}
                      label={option.label}
                      count={`${option.count}`}
                      active={shareBankKey === option.key}
                      onPress={() => selectShareBank(option.key)}
                      testID={`share-bank-${index}`}
                    />
                  ))}
                </View>

                <FieldLabel
                  label="線上題庫名稱"
                  hint={
                    shareBankIsUnclassified
                      ? `必填；上傳後「未分類」題目會移入這個分類（最多 ${CUSTOM_BANK_NAME_MAX} 字）`
                      : '與所選離線題庫分類同名，上傳後線上／離線分類一致'
                  }
                />
                <TextInput
                  value={shareBankIsUnclassified ? shareTitle : shareEffectiveTitle}
                  editable={shareBankIsUnclassified}
                  onChangeText={(title) => {
                    if (!shareBankIsUnclassified) return;
                    setShareTitle(title);
                    setShareError('');
                  }}
                  placeholder="例如：會考數學高頻題 30 回"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  style={[styles.input, !shareBankIsUnclassified && styles.inputReadonly]}
                  testID="share-title"
                  maxLength={CUSTOM_BANK_NAME_MAX}
                />

                <FieldLabel label="作者／暱稱" hint="選填，最多 30 字" />
                <TextInput
                  value={shareAuthor}
                  onChangeText={(author) => {
                    setShareAuthor(author);
                    setShareError('');
                  }}
                  placeholder="匿名同學"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  style={styles.input}
                  testID="share-author"
                  maxLength={30}
                />

                <FieldLabel label="題庫說明" hint="選填，最多 300 字" />
                <TextInput
                  value={shareDescription}
                  onChangeText={(description) => {
                    setShareDescription(description);
                    setShareError('');
                  }}
                  placeholder="適合誰練習？涵蓋哪些單元？"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  style={[styles.input, styles.inputMulti]}
                  multiline
                  textAlignVertical="top"
                  testID="share-description"
                  maxLength={300}
                />

                <View style={styles.shareBox} testID="share-summary">
                  <Icon name="cloud-upload-outline" size={20} color={colors.brand} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.shareBoxTitle}>
                      {shareBankOption && shareBankQuestions.length > 0
                        ? `將整本上傳離線題庫「${shareBankOption.label}」共 ${shareBankQuestions.length} 題`
                        : '請選擇有題目的離線題庫'}
                    </Text>
                    <Text style={styles.shareBoxText}>
                      線上分類：{shareEffectiveTitle || '（請填寫名稱）'}
                    </Text>
                    <Text style={styles.shareBoxText}>科目：{shareSubjectSummary || '—'}</Text>
                    {shareMode !== 'new' ? (
                      <Text style={styles.shareBoxText}>
                        更新模式：以整本離線題庫與線上分類名稱覆蓋這份帳號的分享
                      </Text>
                    ) : null}
                    {shareBankQuestions.length > SHARED_MAX_QUESTIONS ? (
                      <Text style={styles.shareBoxTooLarge} testID="share-bank-too-large">
                        此題庫共 {shareBankQuestions.length} 題，線上單本上限 {SHARED_MAX_QUESTIONS} 題，請先分成多個題庫。
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.shareWarn}>
                  <Icon name="warning-outline" size={16} color={colors.goldInk} />
                  <Text style={styles.shareWarnText}>
                    上傳後，任何開啟 CAPReview 的人都能在共享廣場看到並匯入這份題庫；請勿上傳個人資料、侵權或誤導內容。同一個 Google 帳號可在任何裝置登入後更新或刪除自己的分享，未登入者只能瀏覽與匯入。
                  </Text>
                </View>

                {shareError ? (
                  <View style={styles.errorBox} testID="share-error">
                    <Icon name="warning-outline" size={16} color={colors.bad} />
                    <Text style={styles.errorText}>{shareError}</Text>
                  </View>
                ) : null}

                <AppButton
                  variant="brand"
                  size="lg"
                  block
                  icon="cloud-upload-outline"
                  loading={sharing}
                  onPress={() => void runShare()}
                  testID="share-publish"
                  style={{ marginTop: 16 }}
                >
                  {sharing ? '上傳中…' : shareMode === 'new' ? '上傳並公開分享' : '更新這份分享'}
                </AppButton>
                  </>
                ) : null}
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Manage local question banks: rename or delete (questions kept) */}
      <Modal
        visible={manageOpen}
        transparent
        animationType="slide"
        onRequestClose={closeManageBanks}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={closeManageBanks}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
              testID="bank-manage-sheet"
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>
                    {deleteBankTarget ? '刪除題庫？' : renameTarget ? '編輯題庫名稱' : '管理題庫'}
                  </Text>
                  <Text style={styles.sheetSub}>
                    {deleteBankTarget
                      ? `「${deleteBankTarget}」的題目會保留並移到未分類`
                      : renameTarget
                        ? `「${renameTarget}」共 ${renameBankCount} 題，改名後會一起套用新名稱`
                        : '可編輯題庫名稱，或刪除題庫；刪除只移除分類，題目會保留並移到未分類'}
                  </Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={closeManageBanks}
                  testID="bank-manage-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 6 }}
              >
                {deleteBankTarget ? (
                  <>
                    <View style={styles.manageConfirm} testID="bank-delete-bank-prompt">
                      <View style={styles.manageConfirmIcon}>
                        <Icon name="trash-outline" size={24} color={colors.bad} />
                      </View>
                      <Text style={styles.manageConfirmTitle}>刪除題庫「{deleteBankTarget}」？</Text>
                      <Text style={styles.manageConfirmBody}>
                        這個題庫的 {deleteBankCount} 題會保留在「我的題目」，並移到「未分類」；若已登入 Google，雲端同步也會更新。
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
                      <AppButton
                        variant="ghost"
                        style={{ flex: 1 }}
                        onPress={backToBankList}
                        testID="bank-delete-bank-cancel"
                      >
                        先不要
                      </AppButton>
                      <AppButton
                        variant="dangerSoft"
                        style={{ flex: 1 }}
                        icon="trash-outline"
                        onPress={confirmBankDelete}
                        testID="bank-delete-bank-confirm"
                      >
                        刪除題庫
                      </AppButton>
                    </View>
                  </>
                ) : renameTarget ? (
                  <>
                    <FieldLabel label="題庫名稱" hint={`最多 ${CUSTOM_BANK_NAME_MAX} 字`} />
                    <TextInput
                      value={renameDraft}
                      onChangeText={(name) => {
                        setRenameDraft(name.slice(0, CUSTOM_BANK_NAME_MAX));
                        if (renameError) setRenameError('');
                      }}
                      placeholder="輸入新的題庫名稱"
                      placeholderTextColor={colors.placeholder}
                      selectionColor={colors.brand}
                      style={styles.input}
                      testID="bank-rename-input"
                      maxLength={CUSTOM_BANK_NAME_MAX}
                    />
                    {renameError ? (
                      <View style={[styles.errorBox, { marginTop: 8 }]} testID="bank-rename-error">
                        <Icon name="warning-outline" size={16} color={colors.bad} />
                        <Text style={styles.errorText}>{renameError}</Text>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
                      <AppButton
                        variant="ghost"
                        style={{ flex: 1 }}
                        onPress={backToBankList}
                        testID="bank-rename-cancel"
                      >
                        取消
                      </AppButton>
                      <AppButton
                        variant="brand"
                        style={{ flex: 1 }}
                        icon="checkmark-outline"
                        onPress={saveBankRename}
                        testID="bank-rename-save"
                      >
                        儲存名稱
                      </AppButton>
                    </View>
                  </>
                ) : namedLocalBanks.length === 0 ? (
                  <Card style={styles.emptyCard} testID="bank-manage-empty">
                    <View style={styles.emptyIcon}>
                      <Icon name="folder-open-outline" size={26} color={colors.brand} />
                    </View>
                    <Text style={styles.emptyTitle}>目前沒有可管理的題庫</Text>
                    <Text style={styles.emptyText}>
                      先在題目的「題庫」欄位填入名稱，或用「選取題目放入題庫」建立分類。
                    </Text>
                  </Card>
                ) : (
                  <View style={{ gap: 10 }}>
                    {namedLocalBanks.map((option, index) => (
                      <View key={option.key} style={styles.manageRow} testID={`bank-manage-row-${index}`}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.manageName} numberOfLines={1}>
                            {option.name}
                          </Text>
                          <Text style={styles.manageMeta}>{option.count} 題・刪除後題目會保留</Text>
                        </View>
                        <View style={styles.manageActs}>
                          <AppButton
                            variant="soft"
                            size="sm"
                            icon="create-outline"
                            onPress={() => beginBankRename(option.name)}
                            testID={`bank-manage-edit-${index}`}
                          >
                            改名
                          </AppButton>
                          <AppButton
                            variant="dangerSoft"
                            size="sm"
                            icon="trash-outline"
                            onPress={() => beginBankDelete(option.name)}
                            testID={`bank-manage-delete-${index}`}
                          >
                            刪除
                          </AppButton>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Bulk move selected questions into a bank */}
      <Modal
        visible={bulkOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBulkOpen(false)}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={styles.backdropFill} onPress={() => setBulkOpen(false)}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>把題目放進題庫</Text>
                  <Text style={styles.sheetSub}>
                    已選 {selectedQuestionIds.length} 題；可選現有題庫或輸入新名稱，留空為未分類
                  </Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => setBulkOpen(false)}
                  testID="bulk-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 6 }}
              >
                <FieldLabel label="題庫" hint="選取現有分類或輸入新題庫名稱" />
                <TextInput
                  value={bulkBank}
                  onChangeText={(bank) => {
                    setBulkBank(bank.slice(0, CUSTOM_BANK_NAME_MAX));
                    if (bulkError) setBulkError('');
                  }}
                  placeholder="輸入題庫名稱，例如：會考衝刺"
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.brand}
                  style={styles.input}
                  testID="bulk-bank-input"
                  maxLength={CUSTOM_BANK_NAME_MAX}
                />
                <View style={[styles.chipWrap, { marginTop: 10 }]}>
                  {bankOptions
                    .filter((b) => b.name)
                    .map((b, idx) => (
                      <Chip
                        key={b.key}
                        label={b.label}
                        active={cleanBankName(bulkBank) === b.name}
                        onPress={() => {
                          setBulkBank(b.name);
                          setBulkError('');
                        }}
                        testID={`bulk-bank-pick-${idx}`}
                      />
                    ))}
                  <Chip
                    label="未分類"
                    active={!cleanBankName(bulkBank)}
                    onPress={() => {
                      setBulkBank('');
                      setBulkError('');
                    }}
                    testID="bulk-bank-pick-none"
                  />
                </View>
                <View style={styles.bulkPreview} testID="bulk-preview">
                  <Icon name="folder-open-outline" size={18} color={colors.brand} />
                  <Text style={styles.bulkPreviewText}>
                    目標題庫：{cleanBankName(bulkBank) || '未分類'}・{selectedQuestionIds.length} 題
                  </Text>
                </View>
                {bulkError ? (
                  <View style={styles.errorBox} testID="bulk-error">
                    <Icon name="warning-outline" size={16} color={colors.bad} />
                    <Text style={styles.errorText}>{bulkError}</Text>
                  </View>
                ) : null}
                <AppButton
                  variant="brand"
                  size="lg"
                  block
                  icon="folder-open-outline"
                  onPress={saveBulkAssign}
                  testID="bulk-save"
                  style={{ marginTop: 16 }}
                >
                  放入題庫（{selectedQuestionIds.length} 題）
                </AppButton>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        visible={!!deleteId}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteId(null)}
        statusBarTranslucent
      >
        <Pressable style={styles.backdropFill} onPress={() => setDeleteId(null)} accessibilityLabel="關閉">
          <Pressable
            style={[styles.confirmSheet, { paddingBottom: 22 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.confirmTitle}>刪除這道題目？</Text>
            <Text style={styles.confirmBody}>
              {deleting
                ? `「${deleting.question.slice(0, 64)}${deleting.question.length > 64 ? '…' : ''}」刪除後不會再出現在我的題庫與練習中；若已登入 Google，雲端同步也會移除。`
                : '刪除後不會再出現在我的題庫與練習中。'}
            </Text>
            <View style={styles.confirmActs}>
              <AppButton
                variant="ghost"
                style={{ flex: 1 }}
                onPress={() => setDeleteId(null)}
                testID="bank-delete-cancel"
              >
                先不要
              </AppButton>
              <AppButton
                variant="accent"
                style={{ flex: 1 }}
                onPress={confirmDelete}
                testID="bank-delete-confirm"
              >
                刪除題目
              </AppButton>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  hero: {
    marginTop: 16,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroKicker: { fontSize: 12.5, fontWeight: '800', color: colors.brand, letterSpacing: 0.4 },
  heroNum: { fontFamily: fonts.serif, fontSize: 34, fontWeight: '900', color: colors.ink, lineHeight: 40 },
  heroUnit: { fontSize: 13, fontWeight: '700', color: colors.muted },
  heroHint: { fontSize: 12, color: colors.muted, lineHeight: 19, marginTop: 4 },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroActs: { flexDirection: 'row', gap: 10, marginTop: 14 },
  heroSecondary: { flexDirection: 'row', gap: 8, marginTop: 9 },
  inputReadonly: { backgroundColor: colors.surfaceMuted, color: colors.ink2 },
  filterHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  filterTools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    flex: 1,
    gap: 6,
    marginTop: 14,
  },
  filterLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, marginBottom: 7, letterSpacing: 0.4 },
  onlineHint: { fontSize: 11, color: colors.muted },
  manageEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: colors.brandSoft,
  },
  manageEntryText: { fontSize: 11.5, fontWeight: '800', color: colors.brand2 },
  manageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    backgroundColor: colors.cardAlt,
  },
  manageName: { fontSize: 14, fontWeight: '800', color: colors.ink },
  manageMeta: { fontSize: 11, color: colors.muted, marginTop: 2 },
  manageActs: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  manageConfirm: { alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8 },
  manageConfirmIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: colors.badSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  manageConfirmTitle: {
    fontFamily: fonts.serif,
    fontSize: 18,
    fontWeight: '900',
    color: colors.ink,
    textAlign: 'center',
  },
  manageConfirmBody: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
  },
  progressCard: { paddingVertical: 14, paddingHorizontal: 15 },
  progressHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressTitle: { fontSize: 13.5, fontWeight: '800', color: colors.ink },
  progressStats: { fontSize: 11.5, color: colors.muted, marginTop: 3, lineHeight: 17 },
  progressPct: { fontFamily: fonts.serif, fontSize: 22, fontWeight: '900', color: colors.brand },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: colors.track,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.ok },
  progressHint: { fontSize: 11, color: colors.muted, marginTop: 7, lineHeight: 16 },
  shareGate: { alignItems: 'center', paddingVertical: 20, paddingHorizontal: 6 },
  shareGateIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  shareGateTitle: { fontFamily: fonts.serif, fontSize: 18, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  shareGateText: { fontSize: 13, color: colors.ink2, lineHeight: 22, textAlign: 'center', marginTop: 8, marginBottom: 18 },
  shareGateHint: { fontSize: 11.5, color: colors.muted, lineHeight: 18, textAlign: 'center', marginTop: 12 },
  shareBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 15,
    backgroundColor: colors.brandSoft,
  },
  shareBoxTitle: { fontSize: 13.5, fontWeight: '800', color: colors.brand },
  shareBoxText: { fontSize: 12, color: colors.ink2, lineHeight: 18, marginTop: 2 },
  shareBoxTooLarge: { fontSize: 12, color: colors.bad, fontWeight: '700', lineHeight: 18, marginTop: 4 },
  shareWarn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: colors.goldSoft,
  },
  shareWarnText: { flex: 1, fontSize: 11.5, color: colors.goldInk, lineHeight: 18 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, borderRadius: 22 },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  emptyText: { fontSize: 13, color: colors.muted, lineHeight: 21, textAlign: 'center', marginTop: 6 },
  selectHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  selectTitle: { fontSize: 13, fontWeight: '800', color: colors.ink2 },
  selectToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.brandSoft,
  },
  selectToggleOn: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.brandSoft },
  selectToggleText: { fontSize: 12, fontWeight: '800', color: colors.brand2 },
  selectBar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 13,
    marginBottom: 12,
    borderRadius: 18,
    backgroundColor: colors.brandSoft,
  },
  selectCount: { fontSize: 14, fontWeight: '900', color: colors.brand },
  selectHint: { fontSize: 11, color: colors.muted, marginTop: 2, lineHeight: 16 },
  selectActs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, flex: 1, justifyContent: 'flex-end' },
  qCard: { padding: 16, borderRadius: 20 },
  qCardSelected: { borderWidth: 1.5, borderColor: colors.brand, backgroundColor: colors.brandSoft },
  qSelectRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  qSelectText: { fontSize: 12.5, fontWeight: '800', color: colors.muted },
  bulkPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: colors.brandSoft,
  },
  bulkPreviewText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: colors.brand },
  qMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  qStem: { fontSize: 14.5, fontWeight: '700', color: colors.ink, lineHeight: 23, marginTop: 10 },
  optLine: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    backgroundColor: colors.cardAlt,
  },
  optLineText: { fontSize: 12.5, color: colors.ink2, lineHeight: 18 },
  qExp: { fontSize: 12.5, color: colors.muted, lineHeight: 20, marginTop: 10 },
  revealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.cardAlt,
  },
  revealText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: colors.ink2, fontWeight: '600' },
  revealFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 10,
    paddingVertical: 4,
  },
  revealFooterText: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  qActs: { flexDirection: 'row', gap: 8, marginTop: 14 },
  footNote: { fontSize: 11.5, color: colors.muted, lineHeight: 18, marginTop: 18, textAlign: 'center' },

  backdrop: { flex: 1, backgroundColor: 'rgba(18, 32, 30, 0.5)' },
  backdropFill: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    marginBottom: 10,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 20, fontWeight: '900', color: colors.ink },
  sheetSub: { fontSize: 12, color: colors.muted, marginTop: 3 },
  fieldHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 14,
    marginBottom: 7,
  },
  fieldLabel: { fontSize: 13, fontWeight: '800', color: colors.ink2 },
  fieldHint: { fontSize: 10.5, flexShrink: 1, textAlign: 'right' },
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
    marginBottom: 2,
  },
  inputMulti: { minHeight: 88, paddingTop: 11 },
  aiCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiExtraInput: {
    minHeight: 76,
    paddingTop: 10,
    lineHeight: 20,
  },
  aiCountInput: {
    width: 96,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
  },
  aiCountUnit: {
    fontSize: 12,
    color: colors.muted,
  },
  aiChapterPicker: {
    minHeight: 44,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.cardAlt,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiChapterPickerText: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  aiChapterBox: {
    marginTop: 8,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  aiChapterGroupLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.muted,
    marginBottom: 6,
  },
  aiChapterClear: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 10,
    paddingVertical: 4,
  },
  aiChapterClearText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  optionEditRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  optionLetter: {
    width: 32,
    height: 44,
    borderRadius: 11,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionLetterText: { fontSize: 14, fontWeight: '900', color: colors.ink2 },
  answerBtn: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    flexShrink: 0,
  },
  answerBtnText: { fontSize: 11.5, fontWeight: '800', color: colors.muted },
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
  errorIcon: { marginTop: 2 },
  aiErrorBody: { flex: 1, minWidth: 0 },
  aiErrorText: { fontSize: 12.5, lineHeight: 19, color: colors.bad, fontWeight: '600' },
  aiErrorToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3,
    marginTop: 5,
    paddingVertical: 2,
  },
  aiErrorToggleText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '800',
    color: colors.bad,
    textDecorationLine: 'underline',
  },
  providerHint: { fontSize: 11, color: colors.muted, lineHeight: 17, marginTop: 6 },
  securityNote: { fontSize: 11, color: colors.muted, lineHeight: 17, marginTop: 10 },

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
});
