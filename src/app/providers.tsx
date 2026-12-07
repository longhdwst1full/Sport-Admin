import { QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
// Bản ES: `antd/locale/vi_VN` trỏ sang bản CommonJS (`antd/lib`) kéo thêm helper CJS vào chunk khởi động.
import viVN from 'antd/es/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { useEffect, useState, type ReactNode } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { createAdminQueryClient } from '@/app/config/query-client';
import { ADMIN_THEME } from '@/app/config/theme';
import { hydrateLayout } from '@/app/store/layout.slice';
import { readPersistedLayout } from '@/app/store/root.saga';
import { adminStore } from '@/app/store/store';
import { PermissionProvider } from '@/core/auth/permissions';
import { AuthProvider } from '@/core/auth/auth-context';
import { SessionLayoutReset } from '@/app/session-layout-reset';

dayjs.locale('vi');

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createAdminQueryClient);

  useEffect(() => {
    const persistedLayout = readPersistedLayout();
    if (persistedLayout) adminStore.dispatch(hydrateLayout(persistedLayout));
  }, []);

  return (
    <ReduxProvider store={adminStore}>
      <QueryClientProvider client={queryClient}>
        <ConfigProvider theme={ADMIN_THEME} locale={viVN}>
          <AntApp>
            <AuthProvider>
              <SessionLayoutReset />
              <PermissionProvider>{children}</PermissionProvider>
            </AuthProvider>
          </AntApp>
        </ConfigProvider>
      </QueryClientProvider>
    </ReduxProvider>
  );
}
