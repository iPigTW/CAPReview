import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Card, Icon, Keyword, type IconName } from '@/components/ui';
import { APP_VERSION, chapters, quizMap, subjects } from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';

function AboutCard({
  icon,
  title,
  first = false,
  children,
}: {
  icon: IconName;
  title: string;
  first?: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Card style={[styles.card, first && { marginTop: 16 }]}>
      <View style={styles.cardHead}>
        <Icon name={icon} size={18} color={colors.brand} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {children}
    </Card>
  );
}

function P({ children, last = false }: { children: React.ReactNode; last?: boolean }) {
  const styles = useThemedStyles(createStyles);
  return <Text style={[styles.p, last && { marginBottom: 0 }]}>{children}</Text>;
}

function Bullet({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.li}>
      <Text style={styles.bullet}>•</Text>
      <Text style={styles.liText}>{children}</Text>
    </View>
  );
}

export default function AboutScreen() {
  const styles = useThemedStyles(createStyles);
  const TOTAL_QUIZZES = Object.keys(quizMap).length;
  return (
    <Screen>
      {/* Hero */}
      <View style={{ paddingHorizontal: 18, paddingTop: 4 }}>
        <Text style={styles.h1}>課綱說明</Text>
        <Text style={styles.heroP}>這個 App 收錄什麼、怎麼編排、有哪些限制，一次說清楚。</Text>
      </View>

      <View style={{ paddingHorizontal: 18 }}>
        <AboutCard icon="layers-outline" title="收錄範圍" first>
          <P>
            依《十二年國民基本教育課程綱要》總綱與各領域綱要，整理國中階段（七上至九下）部定課程的核心學習內容，共{' '}
            <Text style={styles.b}>{subjects.length} 科</Text>、
            <Text style={styles.b}>{chapters.length} 章</Text>、
            <Text style={styles.b}>{TOTAL_QUIZZES} 題</Text>
            選擇題，每章 4 題。
          </P>
          <View style={styles.stats}>
            <View style={styles.statBox}>
              <Text style={styles.statN}>{subjects.length}</Text>
              <Text style={styles.statL}>科目</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statN}>{chapters.length}</Text>
              <Text style={styles.statL}>章節</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statN}>{TOTAL_QUIZZES}</Text>
              <Text style={styles.statL}>題目</Text>
            </View>
          </View>
        </AboutCard>

        <AboutCard icon="book-outline" title="科目與章節數">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {subjects.map((s) => (
              <Keyword key={s.id} label={`${s.name} ${s.count} 章`} bg={s.tint} color={s.color} />
            ))}
          </View>
        </AboutCard>

        <AboutCard icon="list-outline" title="章節順序怎麼來">
          <P>
            章節順序以 108 課綱各領域學習內容為骨幹，再參考康軒、翰林、南一常見版本的單元架構整合而成，
            <Text style={styles.b}>不是單一出版社的目錄</Text>。
          </P>
          <Bullet>國語文依文類、語文常識與寫作能力統整，不逐課列出各版選文。</Bullet>
          <Bullet>英語文依溝通功能與文法進程統整，各版單元順序略有差異。</Bullet>
          <Bullet>
            數學、社會、自然科學依課綱學習內容與常見版本順序編排；生物集中七上、七下，地球科學集中九上、九下。
          </Bullet>
        </AboutCard>

        <AboutCard icon="information-circle-outline" title="未納入的內容">
          <P last>
            本版聚焦國中教育會考主要考科，藝術、綜合活動、科技與健康
            與體育未收錄。本土語文（閩南語、客語、原住民族語等）、臺灣手語、新住民語文依各校開課語言別與師資而異，也非會考共同考科；彈性學習課程、校訂課程與部分實作評量需依各校安排準備。
          </P>
        </AboutCard>

        <AboutCard icon="bulb-outline" title="怎麼用最有效">
          <Bullet>先讀一章「重點整理」，留意「解題技巧」與「常見陷阱」，再按「測驗本章」。</Bullet>
          <Bullet>答錯的題目會自動進到錯題本；看懂解析後再練一次，答對就會自動移除。</Bullet>
          <Bullet>考前用「模擬模式」把多冊多科混在一起抽題，練習交卷後才對答案的節奏。</Bullet>
          <Bullet>每天完成一項每日任務，累積連續學習天數。</Bullet>
        </AboutCard>

        <AboutCard icon="shield-checkmark-outline" title="隱私與離線使用">
          <P last>
            題庫與原卷圖片存放於雲端 CDN，首次開啟需連網下載約 5 MB 題庫並快取在裝置內；下載完成後，不登入也能離線複習（原卷圖片第一次查看時需連網，之後由系統圖片快取）。自己出題與 AI 出題的題目存在學習資料中；複習或測驗時「問 AI」會把你設定的題目／章節內容送到你選的 AI 端點；AI 的端點、模型與 API 金鑰只存在這台裝置，不會同步。學習進度預設只儲存在本機；若你主動選擇登入 Google 帳號啟用雲端同步，進度會以加密連線備份到你專屬的 Firebase Cloud Firestore 路徑（users/{'{uid}'}/data/progress），方便跨裝置繼續學習。
          </P>
        </AboutCard>

        <AboutCard icon="warning-outline" title="重要提醒">
          <P last>
            本 App 是複習輔助工具，不保證涵蓋所有命題。題庫以依課綱編寫的練習題為主，部分題目標示為歷屆國中教育會考題（已註明年度），僅供練習；教科書實際選文、實驗與教學順序依各校版本為準；升學制度與超額比序規定請以當年各就學區簡章為準。
          </P>
        </AboutCard>

        <Text style={styles.footer}>CAPReview v{APP_VERSION}・臺灣 108 課綱國中複習</Text>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  h1: { fontFamily: fonts.serif, fontSize: 26, fontWeight: '900', color: colors.ink },
  heroP: { marginTop: 6, color: colors.muted, fontSize: 13.5, lineHeight: 21 },
  card: { paddingVertical: 17, paddingHorizontal: 18, marginBottom: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  cardTitle: { fontSize: 15.5, fontWeight: '800', color: colors.ink },
  p: { fontSize: 13.5, lineHeight: 25, color: colors.ink2, marginBottom: 8 },
  b: { fontWeight: '700', color: colors.ink },
  stats: { flexDirection: 'row', gap: 8, marginTop: 4 },
  statBox: { flex: 1, backgroundColor: colors.bg, borderRadius: 13, paddingVertical: 11, paddingHorizontal: 6, alignItems: 'center' },
  statN: { fontFamily: fonts.serif, fontSize: 20, fontWeight: '900', color: colors.brand },
  statL: { fontSize: 11, color: colors.muted },
  li: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4, paddingLeft: 0 },
  bullet: { width: 14, fontSize: 13.5, lineHeight: 25, color: colors.ink2 },
  liText: { flex: 1, fontSize: 13.5, lineHeight: 25, color: colors.ink2 },
  footer: { marginTop: 20, marginBottom: 4, textAlign: 'center', fontSize: 12.5, color: colors.muted },
});
