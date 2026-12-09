// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PaymentDetailDto } from '@/generated/api/payments/payments.schemas';
import { PaymentConfirmDialog } from './payment-confirm-dialog';

window.matchMedia ??= ((query: string) => ({
  matches: false, media: query, onchange: null,
  addListener: () => undefined, removeListener: () => undefined,
  addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

const { confirmMock } = vi.hoisted(() => ({ confirmMock: vi.fn() }));

vi.mock('@/generated/api/payments/payments', () => ({
  confirmAdminPayment: confirmMock,
  getGetAdminPaymentQueryKey: (id?: string) => ['payment', id],
  getListAdminPaymentsQueryKey: () => ['payments'],
}));
vi.mock('@/generated/api/fulfillments/fulfillments', () => ({
  getGetAdminFulfillmentByOrderQueryKey: (orderId: string) => ['fulfillment-by-order', orderId],
}));
vi.mock('@/generated/api/orders/orders', () => ({
  getGetAdminOrderQueryKey: (id: string) => ['order', id],
  getListAdminOrdersQueryKey: () => ['orders'],
}));

const payment = (status: string): PaymentDetailDto => ({
  id: '11', orderId: '21', orderNo: 'ORD-1', orderStatus: 'PENDING_CONFIRMATION', paymentRef: 'PAY-ORD-1',
  method: 'BANK_TRANSFER', status, expectedAmount: '500000', receivedAmount: '0', currencyCode: 'VND',
  version: '2', instruction: {}, evidences: [],
} as unknown as PaymentDetailDto);

function renderDialog(status: string) {
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <App>
        <PaymentConfirmDialog payment={payment(status)} open onClose={onClose} />
      </App>
    </QueryClientProvider>,
  );
  return { onClose };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PaymentConfirmDialog', () => {
  it('khách chưa gửi ảnh (PENDING): cảnh báo, bắt buộc ghi chú trước khi gửi', async () => {
    confirmMock.mockResolvedValue({ id: '11', orderId: '21' });
    const { onClose } = renderDialog('PENDING');
    expect(screen.getByText('Khách chưa gửi ảnh chuyển khoản')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Mã giao dịch/đối soát'), { target: { value: ' FT24001 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Vui lòng ghi chú nơi/thời điểm đã thấy tiền về', undefined, { timeout: 10_000 })).toBeTruthy();
    expect(confirmMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: 'Thấy tiền VCB 09:12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(confirmMock).toHaveBeenCalledWith(
      '11',
      { expectedVersion: '2', receivedAmount: '500000', reference: 'FT24001', note: 'Thấy tiền VCB 09:12' },
      { headers: { 'idempotency-key': expect.any(String) as string } },
    );
  }, 20_000);

  it('có ảnh (AWAITING_CONFIRMATION): không cảnh báo, ghi chú không bắt buộc', async () => {
    confirmMock.mockResolvedValue({ id: '11', orderId: '21' });
    const { onClose } = renderDialog('AWAITING_CONFIRMATION');
    expect(screen.queryByText('Khách chưa gửi ảnh chuyển khoản')).toBeNull();
    fireEvent.change(screen.getByLabelText('Mã giao dịch/đối soát'), { target: { value: 'FT1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(confirmMock.mock.calls[0]?.[1]).toMatchObject({ reference: 'FT1', note: undefined });
  }, 20_000);
});
