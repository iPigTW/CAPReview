import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AskAISheet } from '@/components/AskAISheet';
import { PaperImage } from '@/components/ExamImage';
import { GeoFigureCard } from '@/components/GeoFigure';
import { NotFound } from '@/components/NotFound';
import { Screen } from '@/components/Screen';
import {
  AppButton,
  Card,
  Chip,
  Icon,
  IconButton,
  Keyword,
  STile,
  SectionHead,
  Tag,
  type IconName,
} from '@/components/ui';
import {
  VOL_LABEL,
  activeCustomChapters,
  activeCustomQuestions,
  chapters,
  chapterMap,
  customQuizId,
  subjectMap,
} from '@/lib/core';
import type { AIAskContext } from '@/lib/aiAsk';
import { buildChapterQuizParams, chapterExamCountChoices } from '@/lib/examQuiz';
import { examByChapter, examImage, questionHasImages } from '@/lib/exams';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export default function ChapterScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state, visitChapter, toggleBookmark, launchQuiz } = useStore();
  const [examInclude, setExamInclude] = useState(0);
  const [askOpen, setAskOpen] = useState(false);
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) || '';
  const ch = chapterMap[id];

  // First visit today counts toward 每日任務 (also marks the chapter as studied).
  useEffect(() => {
    if (id) visitChapter(id);
  }, [id, visitChapter]);

  if (!ch) return <NotFound message="找不到這個章節" />;

  const s = subjectMap[ch.subjectId];
  const marked = !!state.bookmarks[ch.id];
  const customCh = activeCustomChapters(state.customChapters).find((c) => c.id === id);
  if (customCh) {
    return (
      <Screen
        title={s.name}
        right={
          <IconButton
            name={marked ? 'bookmark' : 'bookmark-outline'}
            on={marked}
            accessibilityLabel="收藏章節"
            onPress={() => toggleBookmark(ch.id)}
            testID="bookmark-chapter"
          />
        }
      >
        <View style={styles.hero}>
          <View style={styles.crumb}>
            <STile subject={s} size="sm" />
            <Text style={styles.crumbText}>{s.name}</Text>
            {customCh.vol ? (
              <>
                <Text style={styles.crumbText}>・</Text>
                <Text style={[styles.crumbText, { color: s.color }]}>{VOL_LABEL[customCh.vol]}</Text>
              </>
            ) : null}
            <Text style={styles.crumbText}>・</Text>
            <Text style={styles.crumbText}>自訂章節</Text>
          </View>
          <Text style={styles.h1}>{customCh.title}</Text>
          <Text style={styles.sub}>{customCh.subtitle || '自訂章節筆記'}</Text>
        </View>

        <View style={styles.section}>
          <SectionHead
            title="章節內容"
            right={customCh.vol ? `${VOL_LABEL[customCh.vol]}・自訂筆記` : '自訂筆記'}
          />
          <Card style={styles.customContentCard} testID="custom-chapter-content">
            {customCh.content ? (
              <Text selectable style={styles.customContentText}>
                {customCh.content}
              </Text>
            ) : (
              <Text style={styles.customContentEmpty}>
                尚未填寫內容，可由「自訂科目與章節」編輯。
              </Text>
            )}
          </Card>
          <View style={styles.customActs}>
            <AppButton
              variant="accent"
              icon="create-outline"
              onPress={() =>
                router.push(`/custom-curriculum?chapterId=${encodeURIComponent(customCh.id)}`)
              }
              testID="custom-chapter-open-edit"
              style={{ flex: 1 }}
            >
              編輯章節
            </AppButton>
            <AppButton
              variant="ghost"
              style={{ flex: 1 }}
              onPress={() => router.push(`/subject/${customCh.subjectId}`)}
              testID="custom-chapter-back-subject"
            >
              回科目
            </AppButton>
          </View>
        </View>
        <Text style={styles.tinyNote}>自訂章節已計入複習紀錄；可搭配「我的題庫」建立本科題目。</Text>
      </Screen>
    );
  }
  const idx = chapters.indexOf(ch);
  const next = idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : null;
  const examQs = examByChapter[ch.id] ?? [];
  const examChoices = chapterExamCountChoices(examQs.length);
  const examPicked = examInclude > 0 ? Math.min(examInclude, examQs.length) : 0;
  const customQs = activeCustomQuestions(state.customQuestions).filter((q) => q.subjectId === ch.subjectId);
  const customIds = customQs.map((q) => customQuizId(q.id));
  const totalQuizCount = ch.quiz.length + customQs.length + examPicked;
  const quizExtras = [
    ...(customQs.length ? ['自訂'] : []),
    ...(examPicked > 0 ? ['歷屆'] : []),
  ];

  const startChapterQuiz = () => {
    const ok = launchQuiz(buildChapterQuizParams(ch, examPicked, 'practice', customIds));
    if (ok) router.push('/quiz/run');
  };

  const askContext: AIAskContext = {
    mode: 'review',
    subject: s.name,
    chapter: `${ch.vol ? VOL_LABEL[ch.vol] : '自訂'}・第 ${ch.subjNum} 章`,
    title: ch.title,
    summary: ch.summary,
    keywords: ch.keywords,
    keyPoints: ch.points,
    details: ch.details,
    tables: ch.tables.map((tb) => ({ title: tb.title, headers: tb.headers, rows: tb.rows })),
  };

  return (
    <>
    <Screen
      title={s.name}
      right={
        <View style={styles.topActions}>
          <IconButton
            name="sparkles-outline"
            accessibilityLabel="問 AI"
            onPress={() => setAskOpen(true)}
            testID="chapter-open-ai"
          />
          <IconButton
            name={marked ? 'bookmark' : 'bookmark-outline'}
            on={marked}
            accessibilityLabel="收藏章節"
            onPress={() => toggleBookmark(ch.id)}
            testID="bookmark-chapter"
          />
        </View>
      }
    >
      {/* Hero */}
      <View style={styles.hero}>
        <View style={styles.crumb}>
          <STile subject={s} size="sm" />
          <Text style={styles.crumbText}>{s.name}</Text>
          <Text style={styles.crumbText}>・</Text>
          {ch.vol ? (
            <Pressable onPress={() => router.push(`/volume/${ch.vol}`)} hitSlop={6}>
              <Text style={[styles.crumbLink, { color: s.color }]}>{VOL_LABEL[ch.vol]}</Text>
            </Pressable>
          ) : null}
          <Text style={styles.crumbText}>・</Text>
          <Text style={styles.crumbText}>第 {ch.subjNum} 章</Text>
        </View>
        <Text style={styles.h1}>{ch.title}</Text>
        <Text style={styles.sub}>{ch.subtitle}</Text>
      </View>

      {/* Summary */}
      <View style={styles.summary}>
        <Text style={styles.summaryLbl}>本章摘要</Text>
        <Text style={styles.summaryText}>{ch.summary}</Text>
      </View>

      {/* Ask AI CTA */}
      <Pressable
        onPress={() => setAskOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="問 AI 助教"
        testID="chapter-ask-ai-cta"
        style={({ pressed }) => [
          styles.aiAskCard,
          { backgroundColor: colors.card, borderColor: colors.line },
          pressed && { opacity: 0.82 },
        ]}
      >
        <View style={[styles.aiAskIcon, { backgroundColor: colors.brandSoft }]}>
          <Icon name="sparkles-outline" size={20} color={colors.brand} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.aiAskTitle, { color: colors.ink }]}>問 AI 助教</Text>
          <Text style={styles.aiAskSub}>對這章有疑問？AI 會參考摘要、重點與解析幫你解答</Text>
        </View>
        <Icon name="chevron-forward" size={17} color={colors.chevron} />
      </Pressable>

      {/* Key points */}
      <View style={styles.section}>
        <SectionHead title="重點整理" right={`${ch.points.length} 個重點`} />
        {ch.points.map((p, i) => (
          <Card key={i} style={styles.pointCard}>
            <View style={styles.pointNo}>
              <Text style={styles.pointNoText}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.pointH}>{p.h}</Text>
              <Text style={styles.pointT}>{p.t}</Text>
            </View>
          </Card>
        ))}
      </View>

      {/* Geography / concept figures */}
      {ch.figures.length ? (
        <View style={styles.section}>
          <SectionHead title="圖解" right={`${ch.figures.length} 圖`} />
          {ch.figures.map((figure) => (
            <GeoFigureCard key={figure.id} figure={figure} />
          ))}
        </View>
      ) : null}

      {/* Extended explanations */}
      {ch.details.length ? (
        <View style={styles.section}>
          <SectionHead title="深入解析" right={`${ch.details.length} 則`} />
          {ch.details.map((d, i) => (
            <Card key={i} style={styles.detailCard} testID={`chapter-detail-${i}`}>
              <View style={styles.detailIcon}>
                <Icon name="book-outline" size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.detailH}>{d.h}</Text>
                <Text style={styles.detailT}>{d.t}</Text>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {/* Comparison tables */}
      {ch.tables.length ? (
        <View style={styles.section}>
          <SectionHead title="觀念對照表" right={`${ch.tables.length} 表`} />
          {ch.tables.map((tb, ti) => (
            <Card key={ti} style={styles.tableCard} testID={`chapter-table-${ti}`}>
              <Text style={styles.tableTitle}>{tb.title}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={styles.tableRow} testID={`chapter-table-head-${ti}`}>
                    {tb.headers.map((h, hi) => (
                      <View
                        key={hi}
                        style={[styles.tableCellWrap, hi === 0 ? styles.tableCellFirst : null]}
                        testID={`chapter-table-head-${ti}-${hi}`}
                      >
                        <Text style={[styles.tableCellText, styles.tableHeadText]}>{h}</Text>
                      </View>
                    ))}
                  </View>
                  {tb.rows.map((row, ri) => (
                    <View
                      key={ri}
                      style={ri % 2 === 0 ? styles.tableRow : [styles.tableRow, styles.tableRowAlt]}
                      testID={`chapter-table-row-${ti}-${ri}`}
                    >
                      {row.map((cell, ci) => (
                        <View
                          key={ci}
                          style={[
                            styles.tableCellWrap,
                            ci === 0 ? styles.tableCellFirst : null,
                            ci > 0 && styles.tableBodyCell,
                          ]}
                          testID={`chapter-table-cell-${ti}-${ri}-${ci}`}
                        >
                          <Text
                            style={[
                              styles.tableCellText,
                              ci === 0 ? styles.tableRowHeadText : null,
                            ]}
                          >
                            {cell}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
              <Text style={styles.tableHint}>← 左右滑動可查看完整內容 →</Text>
            </Card>
          ))}
        </View>
      ) : null}

      {/* Tips & pitfalls */}
      <View style={styles.section}>
        <SectionHead title="解題與提醒" />
        <NoteCard
          kind="tip"
          icon="bulb-outline"
          title="解題技巧"
          text={ch.tip}
        />
        <NoteCard
          kind="pitfall"
          icon="warning-outline"
          title="常見陷阱"
          text={ch.pitfall}
        />
      </View>

      {/* Custom questions from the same subject are included automatically */}
      {customQs.length ? (
        <View style={styles.section}>
          <SectionHead title="自訂題目" right={`${customQs.length} 題`} />
          <Card style={styles.customInfoCard} testID="chapter-custom-info">
            <View style={styles.customInfoIcon}>
              <Icon name="create-outline" size={18} color={colors.brand} />
            </View>
            <Text style={styles.customInfoText}>
              「我的題庫」本科有 {customQs.length} 題自訂題目，會自動加入這次章節測驗（隨機抽題）。
            </Text>
          </Card>
        </View>
      ) : null}

      {/* Past exam records */}
      <View style={styles.section}>
        <SectionHead title="歷屆會考出現紀錄" right={examQs.length ? `${examQs.length} 題` : undefined} />
        {examQs.length ? (
          <>
            <Card style={styles.examPickCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="add-circle-outline" size={18} color={colors.brand} />
                <Text style={styles.examPickTitle}>加入這次章節測驗</Text>
              </View>
              <Text style={styles.examPickSub}>
                可把本章的歷屆會考題加入章節測驗，和課綱題庫一起練習（隨機抽題）。
              </Text>
              <View style={styles.examPickChips}>
                <Chip
                  label="不加入"
                  active={examInclude === 0}
                  onPress={() => setExamInclude(0)}
                  testID="chapter-exam-none"
                />
                {examChoices.map((choice) => (
                  <Chip
                    key={choice.value}
                    label={choice.label}
                    active={examInclude === choice.value}
                    onPress={() => setExamInclude(choice.value)}
                    testID={`chapter-exam-${choice.value}`}
                  />
                ))}
              </View>
              <Text style={styles.examPickSummary}>
                本次測驗：章節題庫 {ch.quiz.length} 題
                {customQs.length ? `＋自訂題目 ${customQs.length} 題` : ''}
                {examPicked > 0 ? `＋歷屆試題 ${examPicked} 題` : ''}，共 {totalQuizCount} 題
              </Text>
            </Card>
            <Card style={{ overflow: 'hidden' }}>
              {examQs.map((q, i) => {
                const thumbKey = q.images[0] ?? q.passageImages[0];
                const thumb = thumbKey ? examImage(thumbKey) : undefined;
                return (
                  <Pressable
                    key={q.id}
                    testID={`chapter-exam-${q.id}`}
                    onPress={() => router.push(`/exams/q/${q.id}`)}
                    style={({ pressed }) => [
                      styles.examRow,
                      i < examQs.length - 1 && styles.examRowLine,
                      pressed && { backgroundColor: colors.lineSoft },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Tag label={`${q.year} 年會考`} variant="gold" />
                        <Text style={styles.examMeta}>
                          {q.subjectLabel}・第 {q.no} 題
                        </Text>
                        {questionHasImages(q) ? <Tag label="附圖" variant="soft" /> : null}
                      </View>
                      <Text numberOfLines={3} style={styles.examStem}>
                        {q.stem || q.groupText.split('\n')[0] || `第 ${q.no} 題`}
                      </Text>
                    </View>
                    {thumb ? (
                      <View testID={`chapter-exam-thumb-${q.id}`} style={styles.examThumb}>
                        <PaperImage
                          asset={thumb}
                          boxRatio={68 / 52}
                          label={`${q.year} 年${q.subjectLabel}第 ${q.no} 題原卷圖`}
                        />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </Card>
            <Pressable onPress={() => router.push('/exams')} style={styles.examMore} testID="chapter-exam-more">
              <Text style={styles.examMoreText}>看全部歷屆試題</Text>
              <Icon name="arrow-forward" size={14} color={colors.brand3} />
            </Pressable>
          </>
        ) : (
          <View style={styles.examEmpty}>
            <Text style={styles.examEmptyText}>這個章節目前沒有對應的會考題紀錄。</Text>
          </View>
        )}
      </View>

      {/* Keywords */}
      <View style={styles.section}>
        <SectionHead title="關鍵字" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {ch.keywords.map((k) => (
            <Keyword key={k} label={k} />
          ))}
        </View>
      </View>

      {/* Actions */}
      <View style={styles.section}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <AppButton
            variant="accent"
            icon="clipboard-outline"
            style={{ flex: 1 }}
            onPress={startChapterQuiz}
            testID="start-chapter-quiz"
          >
            {quizExtras.length
              ? `本章＋${quizExtras.join('＋')}（${totalQuizCount} 題）`
              : `測驗本章（${ch.quiz.length} 題）`}
          </AppButton>
          {next ? (
            <AppButton
              variant="ghost"
              trailingIcon="arrow-forward"
              style={{ flex: 1 }}
              onPress={() => router.push(`/chapter/${next.id}`)}
              testID="next-chapter"
            >
              下一章
            </AppButton>
          ) : (
            <AppButton
              variant="ghost"
              style={{ flex: 1 }}
              onPress={() => router.push(`/subject/${s.id}`)}
            >
              回科目總覽
            </AppButton>
          )}
        </View>
        <Text style={styles.tinyNote}>已標記為複習過・重要概念可加入收藏</Text>
      </View>
    </Screen>
    {askOpen ? <AskAISheet context={askContext} onClose={() => setAskOpen(false)} /> : null}
    </>
  );
}

function NoteCard({
  kind,
  icon,
  title,
  text,
}: {
  kind: 'tip' | 'pitfall';
  icon: IconName;
  title: string;
  text: string;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const tip = kind === 'tip';
  return (
    <View
      style={[
        styles.noteCard,
        tip
          ? { backgroundColor: colors.goldSoft, borderColor: colors.gold }
          : { backgroundColor: colors.accentSoft, borderColor: colors.accent },
      ]}
    >
      <View style={[styles.noteIc, { backgroundColor: tip ? colors.gold : colors.accent }]}>
        <Icon name={icon} size={19} color={tip ? '#3B2A06' : colors.white} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.noteH, { color: tip ? colors.goldInk : colors.accentDeep }]}>{title}</Text>
        <Text style={styles.noteP}>{text}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  hero: { paddingHorizontal: 18, paddingTop: 4 },
  crumb: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  crumbText: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
  crumbLink: { fontSize: 12.5, fontWeight: '700' },
  h1: {
    marginTop: 10,
    fontFamily: fonts.serif,
    fontSize: 25,
    fontWeight: '900',
    lineHeight: 34.5,
    letterSpacing: 0.25,
    color: colors.ink,
  },
  sub: { marginTop: 8, fontSize: 13.5, color: colors.ink2, lineHeight: 21.5 },
  summary: {
    marginHorizontal: 18,
    marginTop: 16,
    paddingVertical: 15,
    paddingHorizontal: 17,
    borderRadius: 18,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.08)',
  },
  summaryLbl: {
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: '800',
    color: colors.brand2,
    marginBottom: 4,
  },
  summaryText: { fontSize: 14.5, lineHeight: 26, color: colors.ink },
  aiAskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 18,
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 16,
    borderWidth: 1,
  },
  aiAskIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiAskTitle: { fontSize: 13.5, fontWeight: '800' },
  aiAskSub: { fontSize: 11.5, lineHeight: 17, color: colors.muted, marginTop: 2 },
  section: { marginTop: 26, paddingHorizontal: 18 },
  pointCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 17,
    marginBottom: 10,
  },
  pointNo: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  pointNoText: { fontFamily: fonts.serif, color: '#fff', fontSize: 12.5, fontWeight: '800' },
  pointH: { fontSize: 15, fontWeight: '800', lineHeight: 21.75, color: colors.ink, marginBottom: 5 },
  pointT: { fontSize: 14, lineHeight: 26, color: colors.ink2 },
  detailCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 15,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  detailIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  detailH: { fontSize: 14.5, fontWeight: '800', lineHeight: 21.5, color: colors.ink, marginBottom: 4 },
  detailT: { fontSize: 13.5, lineHeight: 24.5, color: colors.ink2 },
  tableCard: { paddingVertical: 15, paddingHorizontal: 15, marginBottom: 10, gap: 10 },
  tableTitle: { fontFamily: fonts.serif, fontSize: 15, fontWeight: '900', color: colors.ink },
  tableRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  tableRowAlt: {
    backgroundColor: colors.cardAlt,
  },
  tableCellWrap: {
    width: 190,
    borderLeftWidth: 1,
    borderLeftColor: colors.line,
    paddingVertical: 9,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  tableCellFirst: {
    width: 92,
    borderLeftWidth: 0,
  },
  tableBodyCell: {
    backgroundColor: colors.cardAlt,
  },
  tableHeadText: {
    fontWeight: '800',
    color: colors.ink,
  },
  tableRowHeadText: {
    fontWeight: '800',
    color: colors.ink,
  },
  tableCellText: { fontSize: 12.5, lineHeight: 20, color: colors.ink2 },
  tableHint: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 18,
    marginBottom: 10,
    borderWidth: 1,
  },
  noteIc: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  noteH: { fontSize: 13, fontWeight: '800', letterSpacing: 0.5, marginBottom: 3 },
  noteP: { fontSize: 13.5, lineHeight: 24.3, color: colors.ink2 },
  tinyNote: { marginTop: 12, textAlign: 'center', fontSize: 12.5, color: colors.muted },
  customInfoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 15,
    backgroundColor: colors.brandSoft,
    borderColor: 'rgba(22, 78, 74, 0.08)',
  },
  customInfoIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customInfoText: { flex: 1, fontSize: 12.5, lineHeight: 20, color: colors.ink2, fontWeight: '600' },
  customContentCard: { paddingVertical: 16, paddingHorizontal: 16, borderRadius: 18 },
  customContentText: { fontSize: 14.5, lineHeight: 26, color: colors.ink },
  customContentEmpty: { fontSize: 13, lineHeight: 21, color: colors.muted },
  customActs: { flexDirection: 'row', gap: 10, marginTop: 12 },
  examPickCard: {
    paddingVertical: 14,
    paddingHorizontal: 15,
    marginBottom: 10,
    backgroundColor: colors.card,
    gap: 8,
  },
  examPickTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  examPickSub: { fontSize: 12.5, lineHeight: 20, color: colors.muted },
  examPickChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  examPickSummary: { fontSize: 12, lineHeight: 19, color: colors.brand2, fontWeight: '600' },
  examRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 15, paddingVertical: 13 },
  examRowLine: { borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  examThumb: {
    width: 68,
    height: 52,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  examMeta: { fontSize: 11.5, color: colors.muted, fontWeight: '700' },
  examStem: { fontSize: 13.5, lineHeight: 21, color: colors.ink, fontWeight: '600' },
  examMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 10 },
  examMoreText: { fontSize: 12.5, fontWeight: '700', color: colors.brand3 },
  examEmpty: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
    alignItems: 'center',
  },
  examEmptyText: { fontSize: 12.5, color: colors.muted },
});
