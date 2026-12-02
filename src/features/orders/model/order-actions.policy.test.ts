import { describe, expect, it } from 'vitest';
import type { OrderDetailDto } from '@/generated/api/orders/orders.schemas';
import {
  canChangeFulfillmentLocation,
  canConfirmOrderPayment,
  getOrderActionAvailability,
  getOrderProgress,
  getProgressStepStatus,
  requiresManualRefund,
} from './order-actions.policy';

type Gate = Pick<OrderDetailDto, 'status' | 'paymentStatus' | 'paymentMethod' | 'fulfillmentStatus'>;

const pending: Gate = {
  status: 'PENDING_CONFIRMATION',
  paymentStatus: 'PENDING',
  paymentMethod: 'COD',
  fulfillmentStatus: 'PENDING',
};

describe('getOrderActionAvailability', () => {
  it('không có quyền hoặc chưa tải đơn thì tắt hết', () => {
    const none = { cancel: false, confirm: false, complete: false, cancelAfterFailedDelivery: false };
    expect(getOrderActionAvailability(pending, false)).toEqual(none);
    expect(getOrderActionAvailability(undefined, true)).toEqual(none);
  });

  it('COD chờ xác nhận: huỷ và xác nhận được, chưa hoàn tất', () => {
    expect(getOrderActionAvailability(pending, true)).toEqual({
      cancel: true,
      confirm: true,
      complete: false,
      cancelAfterFailedDelivery: false,
    });
  });

  it('đơn trả trước chỉ xác nhận khi đã thu tiền; đã thu thì không huỷ', () => {
    const prepaid: Gate = { ...pending, paymentMethod: 'BANK_TRANSFER' };
    expect(getOrderActionAvailability(prepaid, true)).toMatchObject({ cancel: true, confirm: false });
    expect(getOrderActionAvailability({ ...prepaid, paymentStatus: 'SUCCESS' }, true)).toMatchObject({
      cancel: false,
      confirm: true,
    });
    expect(getOrderActionAvailability({ ...pending, paymentMethod: 'VNPAY', paymentStatus: 'FAILED' }, true))
      .toMatchObject({ cancel: true, confirm: false });
  });

  it('fulfillment đã chạy thì không huỷ/xác nhận', () => {
    expect(getOrderActionAvailability({ ...pending, fulfillmentStatus: 'PICKING' }, true)).toMatchObject({
      cancel: false,
      confirm: false,
    });
  });

  it('hoàn tất cần DELIVERED + giao đủ + đã thu tiền', () => {
    const delivered: Gate = {
      status: 'DELIVERED',
      paymentStatus: 'SUCCESS',
      paymentMethod: 'COD',
      fulfillmentStatus: 'DELIVERED',
    };
    expect(getOrderActionAvailability(delivered, true).complete).toBe(true);
    expect(getOrderActionAvailability({ ...delivered, paymentStatus: 'PENDING' }, true).complete).toBe(false);
    expect(getOrderActionAvailability({ ...delivered, fulfillmentStatus: 'SHIPPED' }, true).complete).toBe(false);
  });

  it('huỷ sau giao thất bại chỉ khi SHIPPED + hàng hoàn đã về kho (RETURNED)', () => {
    const returned: Gate = {
      status: 'SHIPPED',
      paymentStatus: 'PENDING',
      paymentMethod: 'COD',
      fulfillmentStatus: 'RETURNED',
    };
    expect(getOrderActionAvailability(returned, true)).toEqual({
      cancel: false,
      confirm: false,
      complete: false,
      cancelAfterFailedDelivery: true,
    });
    // Trả trước đã thu vẫn huỷ được (API gắn cờ hoàn tay), nhưng phải báo hoàn tiền thủ công.
    const prepaid: Gate = { ...returned, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'SUCCESS' };
    expect(getOrderActionAvailability(prepaid, true).cancelAfterFailedDelivery).toBe(true);
    expect(requiresManualRefund(prepaid)).toBe(true);
    expect(requiresManualRefund(returned)).toBe(false);
    // Giao thất bại nhưng hàng chưa về kho, hoặc thiếu quyền: chưa huỷ được.
    expect(getOrderActionAvailability({ ...returned, fulfillmentStatus: 'FAILED' }, true).cancelAfterFailedDelivery)
      .toBe(false);
    expect(getOrderActionAvailability(returned, false).cancelAfterFailedDelivery).toBe(false);
  });
});

describe('getOrderProgress', () => {
  it('map trạng thái về bước', () => {
    expect(getOrderProgress('PENDING_CONFIRMATION').current).toBe(0);
    expect(getOrderProgress('PICKING').current).toBe(2);
    expect(getOrderProgress('PACKED').current).toBe(2);
    expect(getOrderProgress('SHIPPED').current).toBe(3);
    expect(getOrderProgress('CANCELLED')).toMatchObject({ cancelled: true });
  });

  it('COMPLETED đánh dấu xong cả bước cuối; DELIVERED còn đang xử lý', () => {
    expect(getProgressStepStatus(4, getOrderProgress('COMPLETED'))).toBe('finish');
    expect(getProgressStepStatus(4, getOrderProgress('DELIVERED'))).toBe('process');
    expect(getProgressStepStatus(1, getOrderProgress('CONFIRMED'))).toBe('process');
    expect(getProgressStepStatus(0, getOrderProgress('CONFIRMED'))).toBe('finish');
    expect(getProgressStepStatus(2, getOrderProgress('CONFIRMED'))).toBe('wait');
  });
});

describe('canChangeFulfillmentLocation', () => {
  type LocationGate = Pick<OrderDetailDto, 'status' | 'fulfillmentStatus' | 'shipment'>;
  const base: LocationGate = { status: 'PENDING_CONFIRMATION', fulfillmentStatus: 'PENDING' };

  it.each<[string, LocationGate]>([
    ['đơn chờ xác nhận', base],
    ['đơn đã xác nhận', { ...base, status: 'CONFIRMED' }],
  ])('hiện nút khi %s', (_name, order) => {
    expect(canChangeFulfillmentLocation(order, true)).toBe(true);
  });

  it.each<[string, LocationGate | undefined, boolean]>([
    ['không có order.manage', base, false],
    ['chưa tải đơn', undefined, true],
    ['kho đã soạn hàng', { ...base, status: 'PICKING' }, true],
    ['đơn đã huỷ', { ...base, status: 'CANCELLED' }, true],
    ['phiếu xuất không còn chờ', { ...base, status: 'CONFIRMED', fulfillmentStatus: 'IN_PROGRESS' as never }, true],
    ['đã có mã vận đơn', { ...base, shipment: { status: 'PENDING', trackingNo: 'GHN1' } as never }, true],
  ])('ẩn nút khi %s', (_name, order, canManage) => {
    expect(canChangeFulfillmentLocation(order, canManage)).toBe(false);
  });
});

describe('canConfirmOrderPayment', () => {
  type PaymentGate = Pick<OrderDetailDto, 'status' | 'paymentMethod' | 'paymentStatus'>;
  const order = (patch: Partial<PaymentGate>): PaymentGate => ({
    status: 'PENDING_CONFIRMATION', paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PENDING', ...patch,
  });

  it.each(['PENDING', 'FAILED', 'AWAITING_CONFIRMATION', 'NEED_REVIEW'] as const)('chuyển khoản %s → hiện nút', (paymentStatus) => {
    expect(canConfirmOrderPayment(order({ paymentStatus }), true)).toBe(true);
  });

  it.each<[string, PaymentGate | undefined, boolean]>([
    ['không có payment.confirm', order({}), false],
    ['đã thu xong', order({ paymentStatus: 'SUCCESS' }), true],
    ['đơn đã huỷ', order({ status: 'CANCELLED', paymentStatus: 'CANCELLED' }), true],
    ['COD', order({ paymentMethod: 'COD' }), true],
    ['VNPay', order({ paymentMethod: 'VNPAY' }), true],
    ['chưa tải đơn', undefined, true],
  ])('ẩn nút khi %s', (_name, value, canConfirm) => {
    expect(canConfirmOrderPayment(value, canConfirm)).toBe(false);
  });
});
