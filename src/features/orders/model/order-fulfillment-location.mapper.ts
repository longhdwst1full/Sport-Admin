import type {
  ChangeOrderFulfillmentLocationCommandDto,
  OrderFulfillmentLocationsDto,
} from '@/generated/api/orders/orders.schemas';

export type FulfillmentLocationAvailability = 'current' | 'sufficient' | 'short' | 'forbidden';

export interface FulfillmentLocationLineView {
  key: string;
  label: string;
  required: number;
  available: number;
  short: boolean;
}

export interface FulfillmentLocationOptionView {
  warehouseId: string;
  warehouseName: string;
  branchName: string;
  address?: string;
  availability: FulfillmentLocationAvailability;
  /** Chọn được làm nơi gửi mới: đơn còn đổi được, không phải kho hiện tại, đủ hàng, có quyền. */
  selectable: boolean;
  /** Ví dụ "Thiếu 2 dòng" — chỉ có khi kho thiếu hàng. */
  shortageLabel?: string;
  lines: FulfillmentLocationLineView[];
}

export interface FulfillmentLocationsView {
  orderVersion: number;
  changeable: boolean;
  blockedReason?: string;
  currentWarehouseName?: string;
  options: FulfillmentLocationOptionView[];
}

export interface FulfillmentLocationFormValues {
  warehouseId?: string;
  reason: string;
}

/** Thứ tự hiển thị: kho hiện tại, kho chọn được, kho thiếu hàng, kho không có quyền. */
const AVAILABILITY_ORDER: Record<FulfillmentLocationAvailability, number> = {
  current: 0,
  sufficient: 1,
  short: 2,
  forbidden: 3,
};

export function toFulfillmentLocationsView(dto: OrderFulfillmentLocationsDto): FulfillmentLocationsView {
  const options = dto.options
    .map((option): FulfillmentLocationOptionView => {
      const lines = option.lines.map((line) => ({
        key: line.productVariantId,
        label: line.sku ? `${line.sku} · ${line.name}` : line.name,
        required: line.required,
        available: line.available,
        short: line.available < line.required,
      }));
      const shortCount = lines.filter((line) => line.short).length;
      const availability: FulfillmentLocationAvailability = option.isCurrent
        ? 'current'
        : !option.sufficient
          ? 'short'
          : option.canSelect
            ? 'sufficient'
            : 'forbidden';
      return {
        warehouseId: option.warehouseId,
        warehouseName: option.warehouseName,
        branchName: option.branchName,
        address: option.branchAddress ?? undefined,
        availability,
        selectable: dto.changeable && availability === 'sufficient',
        shortageLabel: shortCount > 0 ? `Thiếu ${shortCount} dòng hàng` : undefined,
        lines,
      };
    })
    .sort((left, right) => AVAILABILITY_ORDER[left.availability] - AVAILABILITY_ORDER[right.availability]);
  return {
    orderVersion: dto.orderVersion,
    changeable: dto.changeable,
    blockedReason: dto.blockedReason ?? undefined,
    currentWarehouseName: options.find((option) => option.availability === 'current')?.warehouseName,
    options,
  };
}

export function toChangeFulfillmentLocationPayload(
  values: FulfillmentLocationFormValues & { warehouseId: string },
  orderVersion: number,
): ChangeOrderFulfillmentLocationCommandDto {
  return { expectedVersion: orderVersion, warehouseId: values.warehouseId, reason: values.reason.trim() };
}
