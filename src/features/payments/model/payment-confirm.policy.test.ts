import { describe, expect, it } from 'vitest';
import { canConfirmPayment, isConfirmWithoutEvidence } from './payment-confirm.policy';

describe('canConfirmPayment', () => {
  it.each([
    ['BANK_TRANSFER', 'PENDING', 'PENDING_CONFIRMATION', true],
    ['BANK_TRANSFER', 'FAILED', 'PENDING_CONFIRMATION', true],
    ['BANK_TRANSFER', 'AWAITING_CONFIRMATION', 'PENDING_CONFIRMATION', true],
    ['BANK_TRANSFER', 'NEED_REVIEW', 'PENDING_CONFIRMATION', true],
    ['BANK_TRANSFER', 'SUCCESS', 'CONFIRMED', false],
    ['BANK_TRANSFER', 'CANCELLED', 'CANCELLED', false],
    ['VNPAY', 'PENDING', 'PENDING_CONFIRMATION', false],
    ['VNPAY', 'NEED_REVIEW', 'PENDING_CONFIRMATION', true],
    ['COD', 'PENDING', 'SHIPPED', false],
    ['COD', 'PENDING', 'DELIVERED', true],
  ])('%s %s (đơn %s) → %s', (method, status, orderStatus, expected) => {
    expect(canConfirmPayment({ method, status, orderStatus } as never)).toBe(expected);
  });

  it('chưa tải payment thì không cho', () => {
    expect(canConfirmPayment(undefined)).toBe(false);
  });
});

describe('isConfirmWithoutEvidence', () => {
  it('chỉ chuyển khoản PENDING/FAILED là xác nhận theo sao kê', () => {
    expect(isConfirmWithoutEvidence({ method: 'BANK_TRANSFER', status: 'PENDING' } as never)).toBe(true);
    expect(isConfirmWithoutEvidence({ method: 'BANK_TRANSFER', status: 'FAILED' } as never)).toBe(true);
    expect(isConfirmWithoutEvidence({ method: 'BANK_TRANSFER', status: 'AWAITING_CONFIRMATION' } as never)).toBe(false);
    expect(isConfirmWithoutEvidence({ method: 'VNPAY', status: 'PENDING' } as never)).toBe(false);
  });
});
