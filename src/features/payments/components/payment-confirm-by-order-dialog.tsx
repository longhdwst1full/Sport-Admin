import { Alert, Modal } from 'antd';
import { useQuery } from '@tanstack/react-query';
import {
  getAdminPayment,
  getGetAdminPaymentQueryKey,
  getListAdminPaymentsQueryKey,
  listAdminPayments,
} from '@/generated/api/payments/payments';
import { DetailSkeleton } from '@/foundation/feedback/page-skeleton';
import { QueryErrorAlert } from '@/foundation/feedback/query-error-alert';
import { PaymentConfirmDialog } from './payment-confirm-dialog';

interface PaymentConfirmByOrderDialogProps {
  orderId: string;
  onClose: () => void;
}

/**
 * Mở hộp xác nhận thanh toán từ chi tiết đơn: tìm payment của đơn bằng bộ lọc chính xác `orderId`
 * (`listAdminPayments`), rồi tải chi tiết để có `version`/số phải thu. Chỉ mount khi mở.
 */
export function PaymentConfirmByOrderDialog({ orderId, onClose }: PaymentConfirmByOrderDialogProps) {
  const params = { orderId, page: 1, limit: 1 };
  const lookup = useQuery({
    queryKey: getListAdminPaymentsQueryKey(params),
    queryFn: ({ signal }) => listAdminPayments(params, signal),
    retry: false,
    staleTime: 0,
  });
  const paymentId = lookup.data?.items[0]?.id;
  const detail = useQuery({
    queryKey: getGetAdminPaymentQueryKey(paymentId),
    queryFn: ({ signal }) => getAdminPayment(paymentId!, signal),
    enabled: Boolean(paymentId),
    retry: false,
    staleTime: 0,
  });

  if (detail.data) return <PaymentConfirmDialog payment={detail.data} open onClose={onClose} />;

  const error = lookup.error ?? detail.error;
  const notFound = lookup.isSuccess && !paymentId;
  return (
    <Modal open title="Xác nhận thanh toán" footer={null} onCancel={onClose} destroyOnHidden>
      {error ? (
        <QueryErrorAlert message="Không tải được thanh toán của đơn" error={error} retry={() => void (paymentId ? detail.refetch() : lookup.refetch())} />
      ) : notFound ? (
        <Alert type="info" showIcon message="Đơn này chưa có thanh toán trong phạm vi được phân quyền" />
      ) : (
        <DetailSkeleton rows={3} />
      )}
    </Modal>
  );
}
