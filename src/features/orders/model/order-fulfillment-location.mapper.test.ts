import { describe, expect, it } from 'vitest';
import type { OrderFulfillmentLocationsDto } from '@/generated/api/orders/orders.schemas';
import { toChangeFulfillmentLocationPayload, toFulfillmentLocationsView } from './order-fulfillment-location.mapper';

function option(overrides: Partial<OrderFulfillmentLocationsDto['options'][number]>): OrderFulfillmentLocationsDto['options'][number] {
  return {
    warehouseId: '1',
    warehouseCode: 'K1',
    warehouseName: 'Kho 1',
    branchId: '1',
    branchName: 'Chi nhánh 1',
    branchAddress: null,
    isCurrent: false,
    sufficient: true,
    canSelect: true,
    lines: [{ productVariantId: '41', sku: 'VOT-01', name: 'Vợt A', required: 2, available: 3 }],
    ...overrides,
  };
}

const dto: OrderFulfillmentLocationsDto = {
  orderId: '9',
  orderVersion: 3,
  changeable: true,
  blockedReasonCode: null,
  blockedReason: null,
  options: [
    option({ warehouseId: '4', warehouseName: 'Kho không quyền', canSelect: false }),
    option({
      warehouseId: '3',
      warehouseName: 'Kho thiếu',
      sufficient: false,
      lines: [
        { productVariantId: '41', sku: 'VOT-01', name: 'Vợt A', required: 2, available: 1 },
        { productVariantId: '42', sku: '', name: 'Ống cầu', required: 1, available: 1 },
      ],
    }),
    option({ warehouseId: '2', warehouseName: 'Kho Hà Nội', branchAddress: '1 Phố Huế, Hà Nội' }),
    option({ warehouseId: '1', warehouseName: 'Kho Hưng Yên', isCurrent: true }),
  ],
};

describe('toFulfillmentLocationsView', () => {
  it('xếp kho hiện tại trước, rồi kho chọn được, thiếu hàng, không quyền; chỉ kho đủ hàng + có quyền chọn được', () => {
    const view = toFulfillmentLocationsView(dto);
    expect(view.currentWarehouseName).toBe('Kho Hưng Yên');
    expect(view.options.map((item) => [item.warehouseId, item.availability, item.selectable])).toEqual([
      ['1', 'current', false],
      ['2', 'sufficient', true],
      ['3', 'short', false],
      ['4', 'forbidden', false],
    ]);
    expect(view.options[1]?.address).toBe('1 Phố Huế, Hà Nội');
    const short = view.options[2];
    expect(short?.shortageLabel).toBe('Thiếu 1 dòng hàng');
    expect(short?.lines.map((line) => [line.label, line.short])).toEqual([['VOT-01 · Vợt A', true], ['Ống cầu', false]]);
  });

  it('đơn không còn đổi được: không kho nào chọn được, giữ lý do của API', () => {
    const view = toFulfillmentLocationsView({
      ...dto,
      changeable: false,
      blockedReasonCode: 'ORDER_FULFILLMENT_LOCATION_CARRIER_CREATED',
      blockedReason: 'Đơn đã có mã vận đơn',
    });
    expect(view.options.some((item) => item.selectable)).toBe(false);
    expect(view.blockedReason).toBe('Đơn đã có mã vận đơn');
  });
});

describe('toChangeFulfillmentLocationPayload', () => {
  it('gửi version đang xem và lý do đã cắt khoảng trắng', () => {
    expect(toChangeFulfillmentLocationPayload({ warehouseId: '2', reason: '  Gần khách hơn  ' }, 3))
      .toEqual({ expectedVersion: 3, warehouseId: '2', reason: 'Gần khách hơn' });
  });
});
