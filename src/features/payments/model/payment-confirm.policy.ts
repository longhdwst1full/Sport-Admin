import type { PaymentDetailDto } from '@/generated/api/payments/payments.schemas';

type ConfirmGate = Pick<PaymentDetailDto, 'method' | 'status' | 'orderStatus'>;

/** Chuyển khoản xác nhận tay được ở mọi trạng thái chưa kết thúc (gương `confirmAdmin` phía API). */
const BANK_TRANSFER_CONFIRMABLE: ReadonlySet<string> = new Set(['PENDING', 'FAILED', 'AWAITING_CONFIRMATION', 'NEED_REVIEW']);

/** Khách chưa gửi ảnh (hoặc ảnh bị từ chối): nhân viên xác nhận theo sao kê, ghi chú bắt buộc. */
export function isConfirmWithoutEvidence(payment: Pick<PaymentDetailDto, 'method' | 'status'>): boolean {
  return payment.method === 'BANK_TRANSFER' && (payment.status === 'PENDING' || payment.status === 'FAILED');
}

/**
 * PERMISSION/UX: chỉ là affordance; API kiểm quyền `payment.confirm`, phạm vi chi nhánh và trạng thái.
 * - Chuyển khoản: PENDING/FAILED/AWAITING_CONFIRMATION/NEED_REVIEW.
 * - VNPay: chỉ NEED_REVIEW (kết quả khác do IPN quyết định).
 * - COD: chỉ khi đơn đã giao.
 */
export function canConfirmPayment(payment: ConfirmGate | undefined): boolean {
  if (!payment) return false;
  if (payment.method === 'COD') return payment.orderStatus === 'DELIVERED' && !['SUCCESS', 'CANCELLED', 'REFUNDED'].includes(payment.status);
  if (payment.method === 'VNPAY') return payment.status === 'NEED_REVIEW';
  return BANK_TRANSFER_CONFIRMABLE.has(payment.status);
}
