// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { packAdminFulfillment, shipAdminFulfillment } from '@/generated/api/fulfillments/fulfillments';
import { FulfillmentWorkflowPanel } from './fulfillment-workflow-panel';

// AntD's Grid.useBreakpoint subscribes via matchMedia; jsdom doesn't implement it.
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

const { useGetAdminFulfillmentByOrderMock, retryAdminFulfillmentCarrierShipmentMock, useCanMock } = vi.hoisted(() => ({
  useGetAdminFulfillmentByOrderMock: vi.fn(),
  retryAdminFulfillmentCarrierShipmentMock: vi.fn(),
  useCanMock: vi.fn<(permission: string) => boolean>(() => true),
}));

vi.mock('@/core/auth/permissions', () => ({ useCan: useCanMock }));

vi.mock('@/generated/api/fulfillments/fulfillments', () => ({
  deliverAdminFulfillment: vi.fn(),
  failAdminFulfillmentDelivery: vi.fn(),
  getGetAdminFulfillmentByOrderQueryKey: (orderId: string) => ['fulfillment-by-order', orderId],
  getGetAdminFulfillmentQueryKey: (id: string) => ['fulfillment', id],
  getListAdminFulfillmentsQueryKey: () => ['fulfillments'],
  packAdminFulfillment: vi.fn(),
  pickAdminFulfillment: vi.fn(),
  receiveAdminFulfillmentReturn: vi.fn(),
  retryAdminFulfillmentCarrierShipment: retryAdminFulfillmentCarrierShipmentMock,
  shipAdminFulfillment: vi.fn(),
  useGetAdminFulfillmentByOrder: useGetAdminFulfillmentByOrderMock,
}));

vi.mock('@/generated/api/orders/orders', () => ({
  getGetAdminOrderQueryKey: () => ['order'],
  getListAdminOrdersQueryKey: () => ['orders'],
}));

function baseFulfillment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'f-1',
    fulfillmentNo: 'FF-001',
    status: 'SHIPPED',
    version: 1,
    warehouseName: 'Kho HN',
    carrierCode: 'GHN',
    trackingNo: null,
    carrierShipmentStatus: 'CREATE_FAILED',
    carrierShipmentError: 'GHN từ chối: sai địa chỉ',
    history: [],
    ...overrides,
  };
}

function renderPanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <FulfillmentWorkflowPanel orderId="order-1" />
    </QueryClientProvider>,
  );
}

describe('FulfillmentWorkflowPanel retry carrier shipment button', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    useCanMock.mockReturnValue(true);
  });

  it('shows an enabled retry button when carrier shipment creation failed and the actor can ship', () => {
    useGetAdminFulfillmentByOrderMock.mockReturnValue({
      data: baseFulfillment(),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderPanel();

    const retryButton = screen.getByRole('button', { name: 'Tạo lại vận đơn' });
    expect(retryButton).toBeTruthy();
    expect((retryButton as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText('GHN từ chối: sai địa chỉ')).toBeTruthy();
  });

  it('hides the retry button when the actor lacks fulfillment.ship permission', () => {
    useCanMock.mockImplementation((permission: string) => permission !== 'fulfillment.ship');
    useGetAdminFulfillmentByOrderMock.mockReturnValue({
      data: baseFulfillment(),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderPanel();

    expect(screen.queryByRole('button', { name: 'Tạo lại vận đơn' })).toBeNull();
  });

  it('does not render the retry alert when carrier shipment is not CREATE_FAILED', () => {
    useGetAdminFulfillmentByOrderMock.mockReturnValue({
      data: baseFulfillment({ carrierShipmentStatus: 'CREATED', carrierShipmentError: null }),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderPanel();

    expect(screen.queryByRole('button', { name: 'Tạo lại vận đơn' })).toBeNull();
  });

  it('calls retryAdminFulfillmentCarrierShipment with the fulfillment id on click and reports success', async () => {
    retryAdminFulfillmentCarrierShipmentMock.mockResolvedValue(
      baseFulfillment({ carrierShipmentStatus: 'CREATED', carrierShipmentError: null }),
    );
    useGetAdminFulfillmentByOrderMock.mockReturnValue({
      data: baseFulfillment(),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo lại vận đơn' }));

    await waitFor(() => expect(retryAdminFulfillmentCarrierShipmentMock).toHaveBeenCalledWith('f-1'));
  });
});

describe('FulfillmentWorkflowPanel transition modal', () => {
  it('allows manual delivery outcome for a GHN shipment, with a reason required', async () => {
    useGetAdminFulfillmentByOrderMock.mockReturnValue({ data: baseFulfillment(), isLoading: false, isError: false });
    renderPanel();
    expect((screen.getByRole('button', { name: /Đã giao hàng/ }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: /Giao thất bại/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText('GHN đang vận chuyển')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Đã giao hàng/ }));
    await screen.findByRole('dialog');
    expect((screen.getByRole('button', { name: 'Đã giao' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Lý do/), { target: { value: 'Khách xác nhận đã nhận hàng' } });
    expect((screen.getByRole('button', { name: 'Đã giao' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps manual delivery outcome available for external delivery', () => {
    useGetAdminFulfillmentByOrderMock.mockReturnValue({ data: baseFulfillment({ carrierCode: 'MANUAL' }), isLoading: false, isError: false });
    renderPanel();
    expect((screen.getByRole('button', { name: /Đã giao hàng/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('ships an automatically managed order without requesting carrier/tracking input', async () => {
    const data = baseFulfillment({ status: 'PACKED', shippingMethod: 'STANDARD_DELIVERY', carrierCode: null, carrierShipmentStatus: null });
    useGetAdminFulfillmentByOrderMock.mockReturnValue({ data, isLoading: false, isError: false });
    vi.mocked(shipAdminFulfillment).mockResolvedValue(baseFulfillment() as never);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><App><FulfillmentWorkflowPanel orderId="order-1" /></App></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: /Bàn giao vận chuyển/ }));
    await screen.findByRole('dialog');
    expect(screen.queryByLabelText('Mã vận đơn')).toBeNull();
    expect(screen.queryByLabelText('Đơn vị vận chuyển')).toBeNull();
    expect(screen.getByText('Tự động tạo vận đơn GHN')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bàn giao' }));
    await waitFor(() => expect(shipAdminFulfillment).toHaveBeenCalledWith('f-1', { expectedVersion: 1, note: undefined }, expect.any(Object)));
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    useCanMock.mockReturnValue(true);
  });

  it('closes the action modal after the transition succeeds', async () => {
    // Giữ request treo tới khi UI đã render trạng thái pending — giống độ trễ mạng thật,
    // để onSuccess chạy với closure của lần render mà mutation.isPending === true.
    let resolvePack: (value: unknown) => void = () => undefined;
    vi.mocked(packAdminFulfillment).mockImplementation(() => new Promise((resolve) => { resolvePack = resolve; }) as never);
    useGetAdminFulfillmentByOrderMock.mockReturnValue({
      data: baseFulfillment({ status: 'PENDING', orderStatus: 'CONFIRMED', carrierShipmentStatus: null, carrierShipmentError: null }),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <App>
          <FulfillmentWorkflowPanel orderId="order-1" />
        </App>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Lấy hàng & đóng gói/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: 'đã kiểm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đã đóng gói' }));

    await waitFor(() => expect(packAdminFulfillment).toHaveBeenCalledWith(
      'f-1',
      { expectedVersion: 1, note: 'đã kiểm' },
      expect.objectContaining({ headers: expect.any(Object) }),
    ));
    await waitFor(() => expect(screen.getByRole('button', { name: /Đã đóng gói/ }).className).toContain('ant-btn-loading'));
    resolvePack(baseFulfillment({ status: 'PACKED', version: 2, carrierShipmentStatus: null }));
    // Trước bản sửa: closeModal bị chặn bởi isPending trong onSuccess nên modal vẫn mở.
    // FormModal dùng destroyOnHidden: modal đóng thì hoặc đã bị gỡ khỏi DOM, hoặc còn đang ẩn.
    await waitFor(() => {
      const wrap = dialog.closest('.ant-modal-wrap');
      expect(!dialog.isConnected || (wrap?.getAttribute('style') ?? '').includes('display: none')).toBe(true);
    });
  });
});
