/**
 * Context-aware "問 AI" sheet used while reviewing a chapter and while taking
 * a quiz. Uses the device-local OpenAI-compatible AI config (`capreview.ai.v1`)
 * and sends requests directly to the user's selected provider.
 */
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton, Chip, Icon, IconButton } from '@/components/ui';
import {
  AI_ASK_QUESTION_MAX,
  AI_ASK_SUGGESTIONS,
  normalizeAskQuestion,
  type AIAskContext,
  type AIAskMessage,
} from '@/lib/aiAsk';
import {
  DEFAULT_AI_CONFIG,
  isExpandableAIError,
  presetFor,
  validateAIConfig,
  type AIConfig,
} from '@/lib/aiQuestions';
import { fonts, type ThemeColors } from '@/lib/theme';
import { askAI } from '@/services/aiAsk';
import { loadAIConfig } from '@/services/aiGenerator';
import { useTheme, useThemedStyles } from '@/store/ui';

export function AskAISheet({
  context,
  onClose,
}: {
  context: AIAskContext;
  onClose: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const requestIdRef = useRef(0);

  const [config, setConfig] = useState<AIConfig>({ ...DEFAULT_AI_CONFIG });
  const [configLoaded, setConfigLoaded] = useState(false);
  const [messages, setMessages] = useState<AIAskMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [errorExpanded, setErrorExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadAIConfig()
      .then((cfg) => {
        if (cancelled) return;
        setConfig(cfg);
        setConfigLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setConfig({ ...DEFAULT_AI_CONFIG });
        setConfigLoaded(true);
      });
    return () => {
      cancelled = true;
      requestIdRef.current += 1;
    };
  }, []);

  const configError = useMemo(
    () => (configLoaded ? validateAIConfig(config) : null),
    [config, configLoaded],
  );
  const errorExpandable = !!error && isExpandableAIError(error);
  const provider = presetFor(config.provider);
  const suggestions = AI_ASK_SUGGESTIONS[context.mode];
  const contextSummary =
    context.mode === 'quiz'
      ? '已附上目前題目與選項，答案公布前不會自動提供正解。'
      : '已附上本章摘要、重點整理與深入解析作為參考。';

  const close = () => {
    requestIdRef.current += 1;
    onClose();
  };

  const openSettings = () => {
    requestIdRef.current += 1;
    router.push('/ai-settings');
    onClose();
  };

  const clearConversation = () => {
    requestIdRef.current += 1;
    setMessages([]);
    setError('');
    setErrorExpanded(false);
    setSending(false);
  };

  const submit = async (override?: string) => {
    if (sending) return;
    const question = normalizeAskQuestion(override ?? input);
    if (!question) {
      setError('請先輸入想問的問題');
      setErrorExpanded(false);
      return;
    }
    if (!configLoaded) return;
    const issue = validateAIConfig(config);
    if (issue) {
      setError(issue);
      setErrorExpanded(false);
      return;
    }
    const history = messages;
    const userMessage: AIAskMessage = { role: 'user', content: question };
    const runId = requestIdRef.current + 1;
    requestIdRef.current = runId;
    setError('');
    setErrorExpanded(false);
    setInput('');
    setMessages([...history, userMessage]);
    setSending(true);
    try {
      const answer = await askAI(config, { context, history, question });
      if (requestIdRef.current !== runId) return;
      setMessages([...history, userMessage, { role: 'assistant', content: answer }]);
    } catch (err) {
      if (requestIdRef.current !== runId) return;
      const message = err instanceof Error && err.message ? err.message : 'AI 回覆失敗，請稍後再試';
      setMessages(history);
      setInput(question);
      setError(message);
      setErrorExpanded(false);
    } finally {
      if (requestIdRef.current === runId) setSending(false);
    }
  };

  const scrollToEnd = () => {
    scrollRef.current?.scrollToEnd({ animated: true });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={styles.backdropFill} onPress={close}>
          <Pressable
            style={[styles.sheet, { paddingBottom: 10 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
            testID="ask-ai-sheet"
          >
            <View style={styles.handle} />
            <View style={styles.head}>
              <View style={[styles.headIcon, { backgroundColor: colors.brandSoft }]}>
                <Icon name="sparkles-outline" size={19} color={colors.brand} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title}>問 AI 助教</Text>
                <Text style={styles.sub} numberOfLines={2}>
                  {context.mode === 'quiz' ? '測驗中' : '複習中'}
                  {context.title ? `・${context.title}` : ''}
                </Text>
              </View>
              {messages.length > 0 ? (
                <Pressable
                  onPress={clearConversation}
                  accessibilityRole="button"
                  accessibilityLabel="清除對話"
                  testID="ask-ai-clear"
                  style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.65 }]}
                >
                  <Text style={styles.clearBtnText}>清除</Text>
                </Pressable>
              ) : null}
              <IconButton
                name="close"
                accessibilityLabel="關閉問 AI"
                onPress={close}
                testID="ask-ai-close"
                buttonSize={36}
              />
            </View>

            <View style={[styles.configRow, { borderColor: colors.lineSoft }]}>
              <Icon name="hardware-chip-outline" size={15} color={colors.brand3} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.configModel} numberOfLines={1}>
                  {configLoaded ? `${provider.label}・${config.model || '尚未設定模型'}` : '正在載入 AI 設定…'}
                </Text>
                <Text style={styles.configText} numberOfLines={1}>
                  {configError ? `尚未完成設定：${configError}` : contextSummary}
                </Text>
              </View>
              <Pressable
                onPress={openSettings}
                accessibilityRole="button"
                accessibilityLabel="AI 設定"
                testID="ask-ai-open-settings"
                style={({ pressed }) => [styles.settingsLink, pressed && { opacity: 0.7 }]}
              >
                <Icon name="settings-outline" size={14} color={colors.brand} />
                <Text style={styles.settingsLinkText}>AI 設定</Text>
              </Pressable>
            </View>

            {configError ? (
              <View style={styles.setupBanner} testID="ask-ai-config-warning">
                <Icon name="key-outline" size={17} color={colors.goldInk} style={{ marginTop: 1 }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.setupTitle}>先設定 AI 模型與 API 金鑰</Text>
                  <Text style={styles.setupText}>
                    到「AI 設定」選擇供應商、模型並填入 API 金鑰；金鑰只存在這台裝置。
                  </Text>
                </View>
                <AppButton
                  variant="soft"
                  size="sm"
                  onPress={openSettings}
                  testID="ask-ai-config-settings"
                >
                  前往設定
                </AppButton>
              </View>
            ) : null}

            <ScrollView
              ref={scrollRef}
              style={styles.messages}
              contentContainerStyle={styles.messagesContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              onContentSizeChange={scrollToEnd}
              testID="ask-ai-messages"
            >
              {messages.length === 0 ? (
                <View style={styles.empty} testID="ask-ai-empty">
                  <View style={[styles.emptyIcon, { backgroundColor: colors.brandSoft }]}>
                    <Icon name="chatbubbles-outline" size={26} color={colors.brand} />
                  </View>
                  <Text style={styles.emptyTitle}>
                    {context.mode === 'quiz' ? '這題卡住了嗎？問 AI 助教' : '這章有不懂的地方嗎？'}
                  </Text>
                  <Text style={styles.emptyText}>
                    {context.mode === 'quiz'
                      ? 'AI 會看到目前題目與選項，可以請它提示觀念、比較選項或說明解題步驟。'
                      : 'AI 會看到本章摘要、重點與深入解析，可以請它用更白話的方式重講一次。'}
                  </Text>
                  <View style={styles.suggestions}>
                    {suggestions.map((s, i) => (
                      <Chip
                        key={s}
                        label={s}
                        onPress={() => setInput(s)}
                        testID={`ask-ai-suggestion-${i}`}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              {messages.map((m, i) => {
                const user = m.role === 'user';
                return (
                  <View
                    key={`${m.role}-${i}`}
                    style={[styles.msgRow, user ? styles.msgRowUser : styles.msgRowAi]}
                  >
                    {!user ? (
                      <View style={[styles.aiAvatar, { backgroundColor: colors.brandSoft }]}>
                        <Icon name="sparkles-outline" size={13} color={colors.brand} />
                      </View>
                    ) : null}
                    <View
                      style={[
                        styles.bubble,
                        user
                          ? { backgroundColor: colors.brand }
                          : { backgroundColor: colors.cardAlt, borderColor: colors.lineSoft, borderWidth: 1 },
                      ]}
                      testID={`ask-ai-message-${m.role}-${i}`}
                    >
                      <Text style={[styles.bubbleRole, { color: user ? 'rgba(255,255,255,0.75)' : colors.muted }]}>
                        {user ? '你' : 'AI 助教'}
                      </Text>
                      <Text selectable style={[styles.bubbleText, { color: user ? colors.white : colors.ink }]}>
                        {m.content}
                      </Text>
                    </View>
                  </View>
                );
              })}

              {sending ? (
                <View style={[styles.msgRow, styles.msgRowAi]} testID="ask-ai-loading">
                  <View style={[styles.aiAvatar, { backgroundColor: colors.brandSoft }]}>
                    <Icon name="sparkles-outline" size={13} color={colors.brand} />
                  </View>
                  <View style={[styles.bubble, styles.loadingBubble, { backgroundColor: colors.cardAlt, borderColor: colors.lineSoft, borderWidth: 1 }]}>
                    <ActivityIndicator size="small" color={colors.brand} />
                    <Text style={styles.loadingText}>AI 正在思考…</Text>
                  </View>
                </View>
              ) : null}
            </ScrollView>

            {error ? (
              <View style={styles.errorBox} testID="ask-ai-error">
                <Icon name="warning-outline" size={16} color={colors.bad} style={styles.errorIcon} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={styles.errorText}
                    numberOfLines={errorExpandable && !errorExpanded ? 3 : undefined}
                    selectable
                    testID="ask-ai-error-text"
                  >
                    {error}
                  </Text>
                  {errorExpandable ? (
                    <Pressable
                      onPress={() => setErrorExpanded((e) => !e)}
                      accessibilityRole="button"
                      accessibilityLabel={errorExpanded ? '收合錯誤訊息' : '展開完整錯誤訊息'}
                      style={styles.errorToggle}
                      testID="ask-ai-error-toggle"
                    >
                      <Text style={styles.errorToggleText}>
                        {errorExpanded ? '收合錯誤訊息' : '展開完整錯誤訊息'}
                      </Text>
                      <Icon
                        name={errorExpanded ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={colors.bad}
                      />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            <View style={[styles.composer, { borderTopColor: colors.lineSoft }]}>
              <TextInput
                value={input}
                onChangeText={(text) => {
                  setInput(text);
                  if (error) setError('');
                }}
                placeholder={
                  context.mode === 'quiz' ? '問這題的觀念、提示或選項差異…' : '問這章不懂的地方…'
                }
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.brand}
                multiline
                maxLength={AI_ASK_QUESTION_MAX}
                style={styles.input}
                testID="ask-ai-input"
                accessibilityLabel="向 AI 提問"
              />
              <View style={styles.composerFoot}>
                <Text style={styles.inputHint}>
                  {input.length}/{AI_ASK_QUESTION_MAX}・問題會送到你設定的 AI 端點
                </Text>
                <AppButton
                  variant="brand"
                  size="sm"
                  icon="arrow-up"
                  loading={sending}
                  disabled={!input.trim() || !configLoaded}
                  onPress={() => void submit()}
                  testID="ask-ai-send"
                >
                  送出
                </AppButton>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(18, 32, 30, 0.5)' },
  backdropFill: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    height: '88%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 14,
    paddingTop: 8,
    flexDirection: 'column',
  },
  handle: {
    width: 42,
    height: 5,
    borderRadius: 99,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  headIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink, lineHeight: 24 },
  sub: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  clearBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  clearBtnText: { fontSize: 12, fontWeight: '700', color: colors.brand2 },
  configRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.cardAlt,
  },
  configModel: { fontSize: 12, fontWeight: '800', color: colors.ink },
  configText: { fontSize: 10.5, color: colors.muted, marginTop: 1, lineHeight: 15 },
  settingsLink: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 5, paddingLeft: 4 },
  settingsLinkText: { fontSize: 11.5, fontWeight: '800', color: colors.brand },
  setupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  setupTitle: { fontSize: 12.5, fontWeight: '800', color: colors.goldInk },
  setupText: { fontSize: 11, lineHeight: 16.5, color: colors.ink2, marginTop: 2 },
  messages: { flex: 1, marginTop: 8 },
  messagesContent: { paddingVertical: 4, gap: 10, flexGrow: 1 },
  empty: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 10 },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  emptyText: { fontSize: 12.5, lineHeight: 20, color: colors.muted, textAlign: 'center', marginTop: 6 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 7, marginTop: 14 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowAi: { justifyContent: 'flex-start' },
  aiAvatar: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bubble: { maxWidth: '86%', borderRadius: 15, paddingVertical: 9, paddingHorizontal: 12 },
  bubbleRole: { fontSize: 10, fontWeight: '700', marginBottom: 3 },
  bubbleText: { fontSize: 13.5, lineHeight: 22 },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    paddingVertical: 10,
  },
  loadingText: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  errorIcon: { marginTop: 1 },
  errorText: { fontSize: 12, lineHeight: 18, color: colors.bad, fontWeight: '600' },
  errorToggle: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 5 },
  errorToggleText: { fontSize: 11.5, fontWeight: '800', color: colors.bad },
  composer: { borderTopWidth: 1, paddingTop: 8, marginTop: 4 },
  input: {
    minHeight: 46,
    maxHeight: 112,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.cardAlt,
    paddingHorizontal: 11,
    paddingTop: 9,
    paddingBottom: 9,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.ink,
  },
  composerFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  inputHint: { flex: 1, fontSize: 10.5, color: colors.muted, lineHeight: 15 },
});
