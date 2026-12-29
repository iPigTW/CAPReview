import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { AppButton, Card, Chip, Icon, SectionHead, Tag } from '@/components/ui';
import { AI_MODEL_SUGGESTIONS } from '@/lib/aiAsk';
import {
  AI_PROVIDERS,
  AI_TIMEOUT_MAX,
  AI_TIMEOUT_MIN,
  DEFAULT_AI_CONFIG,
  DEFAULT_AI_TIMEOUT_SEC,
  normalizeAIConfig,
  parseAITimeout,
  presetFor,
  validateAIConfig,
  type AIConfig,
  type AIProviderId,
} from '@/lib/aiQuestions';
import { fonts, type ThemeColors } from '@/lib/theme';
import { loadAIConfig, saveAIConfig } from '@/services/aiGenerator';
import { useTheme, useThemedStyles } from '@/store/ui';
import { useStore } from '@/store/store';

function FieldLabel({ label, hint }: { label: string; hint?: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fieldHead}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export default function AISettingsScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useStore();
  const [config, setConfig] = useState<AIConfig>({ ...DEFAULT_AI_CONFIG });
  const [timeoutInput, setTimeoutInput] = useState(String(DEFAULT_AI_TIMEOUT_SEC));
  const [loaded, setLoaded] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    loadAIConfig()
      .then((cfg) => {
        if (cancelled) return;
        setConfig(cfg);
        setTimeoutInput(String(cfg.timeoutSec));
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setConfig({ ...DEFAULT_AI_CONFIG });
        setTimeoutInput(String(DEFAULT_AI_TIMEOUT_SEC));
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const provider = presetFor(config.provider);
  const modelSuggestions = AI_MODEL_SUGGESTIONS[config.provider] ?? [];
  const currentIssue = useMemo(() => validateAIConfig(config), [config]);
  const keySet = !!config.apiKey.trim() || config.provider === 'custom';

  const chooseProvider = (id: AIProviderId) => {
    const preset = presetFor(id);
    setConfig((prev) => ({
      ...prev,
      provider: id,
      baseUrl: id === 'custom' ? prev.baseUrl : preset.baseUrl,
      model: id === 'custom' ? prev.model : preset.defaultModel,
    }));
    setError('');
  };

  const changeModel = (model: string) => {
    setConfig((prev) => ({ ...prev, model }));
    if (error) setError('');
  };

  const save = async () => {
    if (saving) return;
    setError('');
    const timeoutSec = parseAITimeout(timeoutInput);
    if (timeoutSec === null) {
      setError(`逾時時間需為 ${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 的整數秒數`);
      return;
    }
    const next = normalizeAIConfig({ ...config, timeoutSec });
    const validation = validateAIConfig(next);
    if (validation) {
      setError(validation);
      return;
    }
    setSaving(true);
    try {
      await saveAIConfig(next);
      setConfig(next);
      setTimeoutInput(String(next.timeoutSec));
      showToast('已儲存 AI 設定');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="AI 設定">
      <View style={styles.wrap}>
        <Card style={styles.hero}>
          <View style={[styles.heroIcon, { backgroundColor: colors.brandSoft }]}>
            <Icon name="sparkles-outline" size={22} color={colors.brand} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroTitle}>AI 問答與出題設定</Text>
            <Text style={styles.heroText}>
              複習或測驗時按「問 AI」、以及「我的題庫」的 AI 出題，都會使用這裡選用的供應商、模型與 API 金鑰。
            </Text>
          </View>
        </Card>

        <Card style={styles.statusCard} testID="ai-settings-status">
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.statusLbl}>目前設定</Text>
            <Text style={styles.statusModel} numberOfLines={2}>
              {loaded ? `${provider.label}・${config.model || '尚未選擇模型'}` : '正在載入…'}
            </Text>
            <Text style={styles.statusSub} numberOfLines={1}>
              {loaded
                ? `${
                    keySet
                      ? config.apiKey.trim()
                        ? 'API 金鑰已填寫'
                        : '自訂端點（可免金鑰）'
                      : '尚未填寫 API 金鑰'
                  }・逾時 ${timeoutInput || '—'} 秒`
                : '　'}
            </Text>
          </View>
          <Tag
            label={loaded ? (currentIssue ? '尚未完成' : '已可使用') : '載入中'}
            variant={loaded && !currentIssue ? 'ok' : 'gold'}
          />
        </Card>

        <View style={styles.section}>
          <SectionHead title="AI 供應商" right="選 preset 會帶入端點與預設模型" />
          <View style={styles.chips}>
            {AI_PROVIDERS.map((p) => (
              <Chip
                key={p.id}
                label={p.label}
                active={config.provider === p.id}
                onPress={() => chooseProvider(p.id)}
                testID={`ai-settings-provider-${p.id}`}
              />
            ))}
          </View>
          <Text style={styles.hint}>{provider.hint}</Text>
        </View>

        <View style={styles.section}>
          <SectionHead title="模型" right={provider.defaultModel ? `預設 ${provider.defaultModel}` : '自訂模型'} />
          <FieldLabel label="模型名稱" hint="可選常用模型，或自行輸入供應商支援的模型代號" />
          {modelSuggestions.length ? (
            <View style={[styles.chips, { marginBottom: 9 }]}>
              {modelSuggestions.map((m, i) => (
                <Chip
                  key={m}
                  label={m}
                  active={config.model.trim() === m}
                  onPress={() => changeModel(m)}
                  testID={`ai-settings-model-chip-${i}`}
                />
              ))}
            </View>
          ) : null}
          <TextInput
            value={config.model}
            onChangeText={changeModel}
            placeholder="例如：gpt-4o-mini、deepseek-chat"
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.brand}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            testID="ai-settings-model"
            accessibilityLabel="AI 模型名稱"
          />
          {config.model.trim() && !modelSuggestions.includes(config.model.trim()) ? (
            <Text style={styles.hint}>使用自訂模型代號：{config.model.trim()}</Text>
          ) : null}
        </View>

        <View style={styles.section}>
          <SectionHead title="API 金鑰" right="只存在這台裝置" />
          <View style={styles.keyHead}>
            <Text style={styles.fieldLabel}>API Key</Text>
            <Pressable
              onPress={() => setShowKey((v) => !v)}
              accessibilityRole="button"
              testID="ai-settings-toggle-key"
              style={({ pressed }) => [styles.showKeyBtn, pressed && { opacity: 0.65 }]}
            >
              <Icon name={showKey ? 'eye-off-outline' : 'eye-outline'} size={14} color={colors.brand} />
              <Text style={styles.showKeyText}>{showKey ? '隱藏' : '顯示'}</Text>
            </Pressable>
          </View>
          <TextInput
            value={config.apiKey}
            onChangeText={(apiKey) => {
              setConfig((prev) => ({ ...prev, apiKey }));
              if (error) setError('');
            }}
            placeholder={config.provider === 'custom' ? '本機模型可留空；需要驗證時再填' : 'sk-...'}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.brand}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={!showKey}
            style={styles.input}
            testID="ai-settings-key"
            accessibilityLabel="AI API 金鑰"
          />
          <Text style={styles.hint}>
            {config.provider === 'custom'
              ? '自訂端點（例如本機 Ollama／LM Studio）可以留空；若端點需要 Bearer token 再填寫。'
              : '金鑰只儲存在本機 AsyncStorage，不會同步到 CAPReview 雲端；問答與出題時會直接送到你選的供應商。'}
          </Text>
        </View>

        <View style={styles.section}>
          <SectionHead title="端點與逾時" right="進階" />
          <FieldLabel label="API Base URL" hint="完整 /chat/completions 網址" />
          <TextInput
            value={config.baseUrl}
            onChangeText={(baseUrl) => {
              setConfig((prev) => ({ ...prev, baseUrl }));
              if (error) setError('');
            }}
            placeholder="https://api.openai.com/v1/chat/completions"
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.brand}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            testID="ai-settings-base-url"
            accessibilityLabel="AI API 端點網址"
          />
          <FieldLabel
            label="等待回應逾時"
            hint={`${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 秒，預設 ${DEFAULT_AI_TIMEOUT_SEC} 秒`}
          />
          <View style={styles.timeoutRow}>
            <TextInput
              value={timeoutInput}
              onChangeText={(text) => {
                setTimeoutInput(text.replace(/[^\d]/g, '').slice(0, 3));
                if (error) setError('');
              }}
              placeholder={String(DEFAULT_AI_TIMEOUT_SEC)}
              placeholderTextColor={colors.placeholder}
              selectionColor={colors.brand}
              keyboardType="number-pad"
              maxLength={3}
              style={[styles.input, styles.timeoutInput]}
              testID="ai-settings-timeout"
              accessibilityLabel="AI 等待回應逾時秒數"
            />
            <Text style={styles.timeoutUnit}>秒（{AI_TIMEOUT_MIN}–{AI_TIMEOUT_MAX}）</Text>
          </View>
          <Text style={styles.hint}>
            若使用本機模型，端點可用 http://localhost 或 Android 模擬器的 http://10.0.2.2。
          </Text>
        </View>

        {error ? (
          <View style={styles.errorBox} testID="ai-settings-error">
            <Icon name="warning-outline" size={16} color={colors.bad} style={{ marginTop: 1 }} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <AppButton
          variant="brand"
          size="lg"
          block
          icon="save-outline"
          loading={saving}
          onPress={() => void save()}
          testID="ai-settings-save"
          style={{ marginTop: 16 }}
        >
          儲存 AI 設定
        </AppButton>
        <Text style={styles.note}>
          AI 回覆可能不完全正確，請搭配課本與題目解析判斷。若在測驗中詢問 AI，系統只會附上目前題目與選項；作答後才會附上答案與解析。
        </Text>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  wrap: { paddingHorizontal: 18, paddingTop: 4 },
  hero: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, padding: 15, borderRadius: 18 },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '900', color: colors.ink },
  heroText: { fontSize: 12.5, lineHeight: 19.5, color: colors.ink2, marginTop: 4 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  statusLbl: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1, color: colors.muted },
  statusModel: { fontSize: 13.5, fontWeight: '800', color: colors.ink, marginTop: 2 },
  statusSub: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  section: { marginTop: 22 },
  fieldHead: { marginTop: 10, marginBottom: 6 },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  fieldHint: { fontSize: 11.5, lineHeight: 17, color: colors.muted, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  hint: { fontSize: 11.5, lineHeight: 17.5, color: colors.muted, marginTop: 7 },
  input: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
    marginTop: 4,
  },
  keyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  showKeyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 4 },
  showKeyText: { fontSize: 12, fontWeight: '700', color: colors.brand },
  timeoutRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeoutInput: { width: 92, textAlign: 'center' },
  timeoutUnit: { fontSize: 12.5, color: colors.muted },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  errorText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: colors.bad, fontWeight: '600' },
  note: { fontSize: 11.5, lineHeight: 18, color: colors.muted, marginTop: 12, textAlign: 'center' },
});
