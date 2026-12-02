// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrderFulfillmentLocationsDto } from '@/generated/api/orders/orders.schemas';
import { OrderFulfillmentLocationDialog } from './order-fulfillment-location-dialog';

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

const { locationsMock, changeMock } = vi.hoisted(() => ({
  locationsMock: vi.fn(),
  changeMock: vi.fn(),
}));

vi.mock('@/generated/api/orders/orders', () => ({
  useListAdminOrderFulfillmentLocations: locationsMock,
  changeAdminOrderFulfillmentLocation: changeMock,
  getGetAdminOrderQueryKey: (id: string) => ['order', id],
  getListAdminOrdersQueryKey: () => ['orders'],
  getListAdminOrderFulfillmentLocationsQueryKey: (id: string) => ['order-locations', id],
}));
vi.mock('@/generated/api/fulfillments/fulfillments', () => ({
  getGetAdminFulfillmentByOrderQueryKey: (orderId: string) => ['fulfillment-by-order', orderId],
  getListAdminFulfillmentsQueryKey: () => ['fulfillments'],
}));
vi.mock('@/generated/api/payments/payments', () => ({
  getListAdminPaymentsQueryKey: () => ['payments'],
}));

const dto: OrderFulfillmentLocationsDto = {
  orderId: '9',
  orderVersion: 3,
  changeable: true,
  blockedReasonCode: null,
  blockedReason: null,
  options: [
    {
      warehouseId: '10', warehouseCode: 'HY', warehouseName: 'Kho Hưng Yên', branchId: '1', branchName: 'CN Hưng Yên',
      branchAddress: null, isCurrent: true, sufficient: true, canSelect: true,
      lines: [{ productVariantId: '41', sku: 'VOT-01', name: 'Vợt A', required: 2, available: 4 }],
    },
    {
      warehouseId: '20', warehouseCode: 'HN', warehouseName: 'Kho Hà Nội', branchId: '2', branchName: 'CN Hà Nội',
      branchAddress: '1 Phố Huế', isCurrent: false, sufficient: true, canSelect: true,
      lines: [{ productVariantId: '41', sku: 'VOT-01', name: 'Vợt A', required: 2, available: 5 }],
    },
    {
      warehouseId: '30', warehouseCode: 'BN', warehouseName: 'Kho Bắc Ninh', branchId: '3', branchName: 'CN Bắc Ninh',
      branchAddress: null, isCurrent: false, sufficient: false, canSelect: true,
      lines: [{ productVariantId: '41', sku: 'VOT-01', name: 'Vợt A', required: 2, available: 1 }],
    },
  ],
};

function renderDialog(data: OrderFulfillmentLocationsDto = dto) {
  locationsMock.mockReturnValue({ data, isPending: false, isError: false, refetch: vi.fn() });
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <App>
        <OrderFulfillmentLocationDialog orderId="9" orderNo="ORD-1" onClose={onClose} />
      </App>
    </QueryClientProvider>,
  );
  return { onClose };
}

const okButton = () => screen.getByRole('button', { name: 'Đổi nơi gửi' });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('OrderFulfillmentLocationDialog', () => {
  it('hiện kho hiện tại, tồn từng kho; kho hiện tại và kho thiếu hàng không chọn được', () => {
    renderDialog();
    expect(screen.getByText('Đang gửi từ: Kho Hưng Yên')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Kho Hưng Yên' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('radio', { name: 'Kho Bắc Ninh' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('radio', { name: 'Kho Hà Nội' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByText('Cần 2 · Còn 1')).toBeTruthy();
  }, 20_000);

  it('chỉ bật nút khi đã chọn kho và lý do đủ dài; gửi đúng payload kèm Idempotency-Key', async () => {
    changeMock.mockResolvedValue({ id: '9', warehouseName: 'Kho Hà Nội' });
    const { onClose } = renderDialog();
    expect(okButton().hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: 'Kho Hà Nội' }));
    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: 'ab' } });
    expect(okButton().hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Lý do tối thiểu 3 ký tự')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: '  Khách ở Văn Giang  ' } });
    expect(okButton().hasAttribute('disabled')).toBe(false);
    fireEvent.click(okButton());

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(changeMock).toHaveBeenCalledWith(
      '9',
      { expectedVersion: 3, warehouseId: '20', reason: 'Khách ở Văn Giang' },
      { headers: { 'Idempotency-Key': expect.any(String) as string } },
    );
  }, 20_000);

  it('API báo không đổi được: hiện lý do, mọi kho khoá', () => {
    renderDialog({ ...dto, changeable: false, blockedReason: 'Đơn đã có mã vận đơn; huỷ vận đơn với hãng trước.' });
    expect(screen.getByText('Đơn đã có mã vận đơn; huỷ vận đơn với hãng trước.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Kho Hà Nội' }).hasAttribute('disabled')).toBe(true);
  }, 20_000);
});
