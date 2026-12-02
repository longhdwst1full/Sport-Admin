import { useMemo, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import {
  changeAdminOrderFulfillmentLocation,
  getGetAdminOrderQueryKey,
  getListAdminOrderFulfillmentLocationsQueryKey,
  getListAdminOrdersQueryKey,
  useListAdminOrderFulfillmentLocations,
} from '@/generated/api/orders/orders';
import {
  getGetAdminFulfillmentByOrderQueryKey,
  getListAdminFulfillmentsQueryKey,
} from '@/generated/api/fulfillments/fulfillments';
import { getListAdminPaymentsQueryKey } from '@/generated/api/payments/payments';
import { getApiErrorMessage, getApiErrorPayload } from '@/lib/api/error';
import { nextIdempotencyKey } from '@/shared/utils/idempotency';
import {
  toChangeFulfillmentLocationPayload,
  toFulfillmentLocationsView,
  type FulfillmentLocationFormValues,
} from '../model/order-fulfillment-location.mapper';

/**
 * Hộp "Đổi nơi gửi hàng": tải phương án kho khi mở và gửi lệnh đổi. `orderVersion` lấy từ chính phản hồi
 * phương án (cùng lúc với số tồn đang hiển thị) để API từ chối nếu đơn đã đổi sau khi mở hộp.
 */
export function useFulfillmentLocationChange(orderId: string | undefined, open: boolean, onDone: () => void) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const idempotencyRef = useRef<{ signature: string; key: string } | undefined>(undefined);
  const locations = useListAdminOrderFulfillmentLocations(orderId ?? '', {
    // CACHE: số tồn đổi liên tục; mỗi lần mở hộp tải lại thay vì dùng bản cũ.
    query: { enabled: open && Boolean(orderId), staleTime: 0, gcTime: 0 },
  });
  const view = useMemo(() => (locations.data ? toFulfillmentLocationsView(locations.data) : undefined), [locations.data]);

  const mutation = useMutation({
    mutationFn: (values: FulfillmentLocationFormValues & { warehouseId: string; orderVersion: number }) => {
      const payload = toChangeFulfillmentLocationPayload(values, values.orderVersion);
      // CONCURRENCY: cùng kho + version + lý do thì dùng lại Idempotency-Key để bấm lại/lỗi mạng không đổi kho hai lần.
      const signature = `${orderId}:${payload.expectedVersion}:${payload.warehouseId}:${payload.reason}`;
      idempotencyRef.current = nextIdempotencyKey(idempotencyRef.current, signature);
      return changeAdminOrderFulfillmentLocation(orderId ?? '', payload, {
        headers: { 'Idempotency-Key': idempotencyRef.current.key },
      });
    },
    retry: false,
    onSuccess: async (updated) => {
      queryClient.setQueryData(getGetAdminOrderQueryKey(updated.id), updated);
      // CACHE: đơn chuyển chi nhánh nên đổi cả danh sách đơn, phiếu xuất (kho) và danh sách thanh toán theo chi nhánh.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListAdminOrdersQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListAdminOrderFulfillmentLocationsQueryKey(updated.id) }),
        queryClient.invalidateQueries({ queryKey: getGetAdminFulfillmentByOrderQueryKey(updated.id) }),
        queryClient.invalidateQueries({ queryKey: getListAdminFulfillmentsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListAdminPaymentsQueryKey() }),
      ]);
      idempotencyRef.current = undefined;
      void message.success(`Đã đổi nơi gửi hàng sang ${updated.warehouseName}`);
      onDone();
    },
    onError: (error) => {
      // CONCURRENCY: 409 (version cũ, kho vừa hết hàng, vận đơn vừa tạo) → tải lại phương án và chi tiết đơn
      // để hộp hiện số và trạng thái mới; giữ nguyên lựa chọn + lý do để người dùng quyết định lại.
      if (getApiErrorPayload(error)?.statusCode === 409 && orderId) {
        void queryClient.invalidateQueries({ queryKey: getListAdminOrderFulfillmentLocationsQueryKey(orderId) });
        void queryClient.invalidateQueries({ queryKey: getGetAdminOrderQueryKey(orderId) });
      }
      void message.error(getApiErrorMessage(error, 'Không đổi được nơi gửi hàng.'));
    },
  });

  return {
    view,
    isLoading: locations.isPending && open,
    error: locations.isError ? locations.error : undefined,
    retry: () => void locations.refetch(),
    pending: mutation.isPending,
    submit: (values: FulfillmentLocationFormValues & { warehouseId: string }) => {
      if (!view) return;
      mutation.mutate({ ...values, orderVersion: view.orderVersion });
    },
  };
}
