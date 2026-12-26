import { useRouter } from 'expo-router';
import React from 'react';

import { Screen } from '@/components/Screen';
import { AppButton, EmptyState } from '@/components/ui';

/** "找不到…" page matching the web app's viewNotFound(). */
export function NotFound({ message = '找不到這個頁面', tabbar = true }: { message?: string; tabbar?: boolean }) {
  const router = useRouter();
  return (
    <Screen title="找不到內容" tabbar={tabbar}>
      <EmptyState icon="compass-outline" title={message} description="連結可能已失效，回到首頁重新選擇吧。">
        <AppButton
          variant="brand"
          onPress={() => {
            if (router.canDismiss()) router.dismissAll();
            router.replace('/home');
          }}
        >
          回到首頁
        </AppButton>
      </EmptyState>
    </Screen>
  );
}
