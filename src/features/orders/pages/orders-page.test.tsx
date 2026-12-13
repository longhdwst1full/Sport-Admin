// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrdersPage } from './orders-page';

window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => undefined,
  removeListener: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

const { listAdminOrdersMock } = vi.hoisted(() => ({
  listAdminOrdersMock: vi.fn(),
}));

vi.mock('@/core/auth/permissions', () => ({
  PermissionGate: ({ children }: { children: ReactNode }) => <>{children}</>,
  useCan: () => true,
}));

vi.mock('@/features/assistant-copilot', () => ({
  useCopilotPageHints: () => undefined,
}));

vi.mock('../hooks/use-order-live-summary', () => ({
  useOrderLiveSummary: () => ({ data: undefined }),
}));

vi.mock('../components/order-detail-drawer', () => ({
  OrderDetailDrawer: () => null,
}));

vi.mock('@/generated/api/orders/orders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/generated/api/orders/orders')>();
  return {
    ...actual,
    listAdminOrders: listAdminOrdersMock,
    useListAdminOrders: (params?: Record<string, unknown>) => {
      listAdminOrdersMock(params);
      return {
        data: { items: [], page: 1, limit: 30, total: 0 },
        isPending: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      };
    },
  };
});

function renderOrdersPage(initialEntry = '/orders') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <MemoryRouter initialEntries={[initialEntry]}>
          <OrdersPage />
        </MemoryRouter>
      </App>
    </QueryClientProvider>,
  );
}

describe('OrdersPage — tab Đã huỷ & bộ lọc', () => {
  afterEach(() => {
    cleanup();
    listAdminOrdersMock.mockClear();
  });

  it('hiển thị tab Đã huỷ ngay sau tab Đã giao và lọc đơn CANCELLED khi bấm', async () => {
    renderOrdersPage();

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((item) => item.textContent)).toEqual([
      'Tất cả',
      'Chờ xác nhận',
      'Đã xác nhận',
      'Vận chuyển',
      'Đã giao',
      'Đã huỷ',
    ]);

    fireEvent.click(tabs[5]);

    await waitFor(() => {
      expect(listAdminOrdersMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          statusGroup: undefined,
          status: 'CANCELLED',
        }),
      );
    });
  });

  it('giữ bộ lọc thanh toán khi mở thẳng URL ?status=CANCELLED&paymentStatus=REFUNDED', () => {
    renderOrdersPage('/orders?status=CANCELLED&paymentStatus=REFUNDED');

    expect(listAdminOrdersMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        statusGroup: undefined,
        status: 'CANCELLED',
        paymentStatus: 'REFUNDED',
      }),
    );
    const cancelledTab = screen.getByRole('tab', { name: 'Đã huỷ' });
    expect(cancelledTab.getAttribute('aria-selected')).toBe('true');
  });
});
