import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { ChapterRow } from '@/components/ChapterRow';
import { Screen } from '@/components/Screen';
import { AppButton, Card, EmptyState, PageHead } from '@/components/ui';
import { chapterMap, sortedBookmarkIds } from '@/lib/core';
import { useStore } from '@/store/store';

export default function BookmarksScreen() {
  const router = useRouter();
  const { state } = useStore();
  const ids = sortedBookmarkIds(state);

  if (!ids.length) {
    return (
      <Screen title="收藏章節">
        <EmptyState
          icon="bookmark-outline"
          title="還沒有收藏章節"
          description="在章節頁或章節列表點書籤圖示，把容易忘、想再看的章節收進來。"
        >
          <AppButton variant="accent" onPress={() => router.push('/subjects')}>
            去挑章節
          </AppButton>
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Screen title="收藏章節">
      <View style={{ paddingHorizontal: 18 }}>
        <PageHead
          title="收藏章節"
          subtitle={`共 ${ids.length} 章・點書籤可移除收藏`}
          style={{ paddingHorizontal: 0, paddingTop: 6 }}
        />
        <Card style={{ overflow: 'hidden', marginTop: 16 }}>
          {ids.map((id, i) => {
            const ch = chapterMap[id];
            return (
              <ChapterRow
                key={id}
                ch={ch}
                num={ch.subjNum}
                showSubject
                last={i === ids.length - 1}
                onPress={() => router.push(`/chapter/${ch.id}`)}
              />
            );
          })}
        </Card>
      </View>
    </Screen>
  );
}
