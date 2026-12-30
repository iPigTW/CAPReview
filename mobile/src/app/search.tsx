import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextStyle,
} from 'react-native';

import { Screen } from '@/components/Screen';
import {
  Card,
  EmptyState,
  Icon,
  IconButton,
  Keyword,
  STile,
  Tag,
  shadowStyle,
} from '@/components/ui';
import {
  SEARCH_SUGGESTIONS,
  VOL_LABEL,
  doSearch,
  highlightSegments,
  searchSnippet,
  subjectMap,
} from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';

function HighlightedText({
  text,
  tokens,
  style,
  numberOfLines,
}: {
  text: string;
  tokens: string[];
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const { colors } = useTheme();
  const segments = highlightSegments(text, tokens);
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {segments.map((seg, i) =>
        seg.hit ? (
          <Text key={i} style={{ backgroundColor: colors.gold }}>
            {seg.text}
          </Text>
        ) : (
          <Text key={i}>{seg.text}</Text>
        ),
      )}
    </Text>
  );
}

export default function SearchScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);

  const q = query.trim();
  const tokens = useMemo(() => (q ? q.toLowerCase().split(/\s+/).filter(Boolean) : []), [q]);
  const results = useMemo(() => (q ? doSearch(q) : []), [q]);

  const clear = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  return (
    <Screen title="搜尋重點">
      {/* Search box */}
      <View style={[styles.searchBox, focused && { borderColor: colors.brand2 }]}>
        <Icon name="search-outline" size={18} color={colors.muted} />
        <TextInput
          ref={inputRef}
          testID="search-input"
          style={styles.input}
          placeholder="搜尋章節、重點、關鍵字…"
          placeholderTextColor={colors.placeholder}
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="搜尋章節、重點、關鍵字"
        />
        <IconButton
          name="close"
          size={20}
          buttonSize={34}
          accessibilityLabel="清除"
          onPress={clear}
          testID="clear-search"
        />
      </View>

      <View style={{ paddingHorizontal: 18, marginTop: 14 }}>
        {!q ? (
          <Card style={{ padding: 18, alignItems: 'center' }}>
            <Text style={styles.promptTitle}>想找什麼重點？</Text>
            <Text style={styles.promptText}>
              輸入章節名稱、專有名詞或關鍵字，例如「絕對值」「板塊」「現在完成式」。
            </Text>
            <View style={styles.suggestWrap}>
              {SEARCH_SUGGESTIONS.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setQuery(s)}
                  accessibilityRole="button"
                  testID={`suggest-${s}`}
                >
                  <Keyword label={s} />
                </Pressable>
              ))}
            </View>
          </Card>
        ) : results.length === 0 ? (
          <EmptyState
            icon="search-outline"
            title={`找不到「${q}」相關章節`}
            description="換個更短或更常見的關鍵字試試，例如只輸入「氣壓」或「函數」。"
          />
        ) : (
          <>
            <Text style={styles.count}>找到 {results.length} 個相關章節</Text>
            {results.map(({ ch }) => {
              const s = subjectMap[ch.subjectId];
              return (
                <Pressable
                  key={ch.id}
                  onPress={() => router.push(`/chapter/${ch.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={ch.title}
                  testID={`search-result-${ch.id}`}
                  style={({ pressed }) => pressed && { transform: [{ scale: 0.99 }] }}
                >
                  <Card style={styles.resultRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 }}>
                      <STile subject={s} size="sm" />
                      <Text style={[styles.resultSubj, { color: s.color }]}>{s.name}</Text>
                      <Tag label={ch.vol ? VOL_LABEL[ch.vol] : '自訂'} variant="soft" />
                    </View>
                    <HighlightedText text={ch.title} tokens={tokens} style={styles.resultTitle} />
                    <HighlightedText
                      text={searchSnippet(ch, tokens)}
                      tokens={tokens}
                      style={styles.resultSnippet}
                      numberOfLines={2}
                    />
                  </Card>
                </Pressable>
              );
            })}
          </>
        )}
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 18,
    marginTop: 12,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.line,
    ...shadowStyle('0 6px 22px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 11, 6, 2),
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    paddingVertical: 10,
    color: colors.ink,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  promptTitle: { fontFamily: fonts.serif, fontSize: 17, fontWeight: '700', color: colors.ink },
  promptText: { fontSize: 12.5, color: colors.muted, marginTop: 8, textAlign: 'center', lineHeight: 20 },
  suggestWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 7,
    marginTop: 16,
  },
  count: { fontSize: 12.5, color: colors.muted, marginTop: 4, marginBottom: 10, marginHorizontal: 2 },
  resultRow: { paddingVertical: 13, paddingHorizontal: 15, marginBottom: 9 },
  resultSubj: { fontSize: 12.5, fontWeight: '700' },
  resultTitle: { fontSize: 14.5, fontWeight: '800', lineHeight: 21.75, color: colors.ink },
  resultSnippet: { fontSize: 12.5, color: colors.muted, marginTop: 3, lineHeight: 20.6 },
});
