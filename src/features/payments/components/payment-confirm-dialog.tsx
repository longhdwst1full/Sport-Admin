import { useRef } from 'react';
import { Alert, App, Form, Input, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  confirmAdminPayment,
  getGetAdminPaymentQueryKey,
  getListAdminPaymentsQueryKey,
} from '@/generated/api/payments/payments';
import type { PaymentDetailDto } from '@/generated/api/payments/payments.schemas';
import { getGetAdminFulfillmentByOrderQueryKey } from '@/generated/api/fulfillments/fulfillments';
import { getGetAdminOrderQueryKey, getListAdminOrdersQueryKey } from '@/generated/api/orders/orders';
import { getApiErrorMessage, getApiErrorPayload } from '@/lib/api/error';
import { MoneyInput } from '@/foundation/inputs/money-input';
import { FormModal } from '@/foundation/overlay';
import { nextIdempotencyKey } from '@/shared/utils/idempotency';
import { BANK_STATEMENT_NOTE_MIN_LENGTH, moneyFormatter } from '../constants/payment.constants';
import { isConfirmWithoutEvidence } from '../model/payment-confirm.policy';

/**
 * `receivedAmount` giữ dạng SỐ trong form để ô nhập nhóm được hàng nghìn, và chỉ đổi sang chuỗi
 * đúng lúc gọi API — contract nhận chuỗi thập phân. Tiền VND không dùng phần lẻ nên không mất thông tin.
 */
interface ConfirmValues {
  receivedAmount: number;
  reference: string;
  note?: string;
}

interface PaymentConfirmDialogProps {
  payment: PaymentDetailDto;
  open: boolean;
  onClose: () => void;
}

/**
 * Hộp "Xác nhận thanh toán" dùng chung cho drawer Thanh toán và chi tiết đơn.
 * Chuyển khoản chưa có ảnh (`PENDING`/`FAILED` — webhook SePay lỗi hoặc khách không gửi ảnh): cảnh báo và
 * bắt buộc ghi chú; API vẫn là nơi kiểm cuối (400 `PAYMENT_CONFIRM_NOTE_REQUIRED`).
 */
export function PaymentConfirmDialog({ payment, open, onClose }: PaymentConfirmDialogProps) {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const [form] = Form.useForm<ConfirmValues>();
  const idempotencyRef = useRef<{ signature: string; key: string } | undefined>(undefined);
  const withoutEvidence = isConfirmWithoutEvidence(payment);

  const reset = () => {
    mutation.reset();
    idempotencyRef.current = undefined;
    form.resetFields();
    onClose();
  };

  const mutation = useMutation({
    retry: false,
    mutationFn: (values: ConfirmValues) => {
      const receivedAmount = String(values.receivedAmount ?? '');
      const reference = values.reference.trim();
      const note = values.note?.trim() || undefined;
      // CONCURRENCY: cùng payment + version + nội dung thì dùng lại khoá để bấm lại/lỗi mạng không xác nhận hai lần.
      const signature = `confirm:${payment.id}:${payment.version}:${receivedAmount}:${reference}:${note ?? ''}`;
      idempotencyRef.current = nextIdempotencyKey(idempotencyRef.current, signature);
      return confirmAdminPayment(
        payment.id,
        { expectedVersion: payment.version, receivedAmount, reference, note },
        { headers: { 'idempotency-key': idempotencyRef.current.key } },
      );
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData(getGetAdminPaymentQueryKey(updated.id), updated);
      // CACHE: thanh toán đổi trạng thái đơn và (đơn trả trước đủ tiền) tạo yêu cầu vận đơn GHN.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListAdminPaymentsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetAdminOrderQueryKey(updated.orderId) }),
        queryClient.invalidateQueries({ queryKey: getListAdminOrdersQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetAdminFulfillmentByOrderQueryKey(updated.orderId) }),
      ]);
      void message.success('Đã xác nhận thanh toán');
      reset();
    },
    onError: (error) => {
      // CONCURRENCY: 409 (version cũ/trạng thái đổi) → tải lại payment để lần gửi sau mang version mới.
      if (getApiErrorPayload(error)?.statusCode === 409) {
        void queryClient.invalidateQueries({ queryKey: getGetAdminPaymentQueryKey(payment.id) });
      }
      void message.error(getApiErrorMessage(error, 'Không cập nhật được thanh toán.'));
    },
  });

  return (
    <FormModal
      open={open}
      title={`Xác nhận thanh toán · ${payment.orderNo}`}
      onClose={() => {
        if (!mutation.isPending) reset();
      }}
      onSubmit={() => form.submit()}
      submitting={mutation.isPending}
      isDirty={() => form.isFieldsTouched()}
    >
      {withoutEvidence && (
        <Alert
          className="!mb-4"
          type="warning"
          showIcon
          message="Khách chưa gửi ảnh chuyển khoản"
          description="Chỉ xác nhận khi đã thấy tiền vào tài khoản trên sao kê hoặc app ngân hàng. Ghi rõ đã đối soát ở đâu, lúc nào."
        />
      )}
      <Typography.Paragraph type="secondary">
        Phải thu {moneyFormatter.format(Number(payment.expectedAmount))}. Nhập đúng số tiền thực nhận; lệch số tiền thì thanh toán chuyển sang chờ đối soát.
      </Typography.Paragraph>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ receivedAmount: Number(payment.expectedAmount) }}
        onFinish={(values) => mutation.mutate(values)}
      >
        <Form.Item
          name="receivedAmount"
          label="Số tiền thực nhận"
          rules={[{ required: true, message: 'Vui lòng nhập số tiền thực nhận' }, { type: 'number', min: 1, message: 'Số tiền phải lớn hơn 0' }]}
        >
          <MoneyInput className="!w-full" />
        </Form.Item>
        <Form.Item
          name="reference"
          label="Mã giao dịch/đối soát"
          extra={withoutEvidence ? 'Mã giao dịch trên sao kê ngân hàng (ví dụ FT2433...). Dùng để tự đối chiếu nếu webhook SePay về trễ.' : undefined}
          rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã đối soát' }]}
        >
          <Input maxLength={255} />
        </Form.Item>
        <Form.Item
          name="note"
          label="Ghi chú"
          rules={withoutEvidence
            ? [
                { required: true, whitespace: true, message: 'Vui lòng ghi chú nơi/thời điểm đã thấy tiền về' },
                { min: BANK_STATEMENT_NOTE_MIN_LENGTH, message: `Ghi chú tối thiểu ${BANK_STATEMENT_NOTE_MIN_LENGTH} ký tự` },
              ]
            : []}
        >
          <Input.TextArea
            rows={3}
            maxLength={1000}
            placeholder={withoutEvidence ? 'Ví dụ: đã thấy tiền vào TK Vietcombank lúc 09:12 ngày 28/11' : undefined}
          />
        </Form.Item>
      </Form>
    </FormModal>
  );
}
