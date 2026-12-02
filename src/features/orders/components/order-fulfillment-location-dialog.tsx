import { useState } from 'react';
import { Alert, Input, Radio, Tag, Typography } from 'antd';
import { DetailSkeleton } from '@/foundation/feedback/page-skeleton';
import { QueryErrorAlert } from '@/foundation/feedback/query-error-alert';
import { FormModal } from '@/foundation/overlay';
import {
  FULFILLMENT_LOCATION_REASON_LIMITS,
  fulfillmentLocationAvailabilityPresentation,
} from '../constants/order.constants';
import { useFulfillmentLocationChange } from '../hooks/use-fulfillment-location-change';
import type { FulfillmentLocationOptionView } from '../model/order-fulfillment-location.mapper';

interface OrderFulfillmentLocationDialogProps {
  orderId: string;
  orderNo: string;
  onClose: () => void;
}

/**
 * Đổi nơi đóng gói/gửi hàng của đơn. Chỉ mount khi mở (nơi gọi điều khiển) để lựa chọn và lý do luôn bắt
 * đầu trống. API là nơi quyết định cuối: kho thiếu hàng/không có quyền vẫn hiện để nhân viên thấy lý do,
 * nhưng không chọn được.
 */
export function OrderFulfillmentLocationDialog({ orderId, orderNo, onClose }: OrderFulfillmentLocationDialogProps) {
  const [warehouseId, setWarehouseId] = useState<string>();
  const [reason, setReason] = useState('');
  const change = useFulfillmentLocationChange(orderId, true, onClose);
  const { view } = change;

  const reasonTooShort = reason.trim().length < FULFILLMENT_LOCATION_REASON_LIMITS.min;
  const selected = view?.options.find((option) => option.warehouseId === warehouseId);
  const canSubmit = Boolean(view?.changeable && selected?.selectable) && !reasonTooShort;

  return (
    <FormModal
      open
      size="lg"
      title={`Đổi nơi gửi hàng · Đơn ${orderNo}`}
      okText="Đổi nơi gửi"
      okButtonProps={{ disabled: !canSubmit }}
      submitting={change.pending}
      onClose={onClose}
      onSubmit={() => {
        if (canSubmit && warehouseId) change.submit({ warehouseId, reason });
      }}
      isDirty={() => Boolean(warehouseId) || reason.trim().length > 0}
    >
      {change.isLoading && <DetailSkeleton rows={4} />}
      {change.error !== undefined && (
        <QueryErrorAlert message="Không tải được danh sách kho" error={change.error} retry={change.retry} />
      )}

      {view && (
        <div className="space-y-4">
          {/* UX: hệ quả nghiệp vụ hiện trước khi xác nhận (rule 04: thao tác rủi ro cao). */}
          <Alert
            type="info"
            showIcon
            message={`Đang gửi từ: ${view.currentWarehouseName ?? 'chưa xác định'}`}
            description="Hàng đang giữ cho đơn sẽ chuyển sang kho mới. Phí giao khách đã trả không đổi; đơn chuyển sang danh sách của chi nhánh mới."
          />
          {!view.changeable && (
            <Alert type="warning" showIcon message="Không đổi được nơi gửi hàng" description={view.blockedReason} />
          )}

          <Radio.Group
            className="w-full"
            value={warehouseId}
            onChange={(event) => setWarehouseId(event.target.value as string)}
          >
            <div className="flex flex-col gap-2">
              {view.options.map((option) => (
                <LocationOption key={option.warehouseId} option={option} active={option.warehouseId === warehouseId} />
              ))}
            </div>
          </Radio.Group>

          <div>
            <label className="mb-2 block font-medium" htmlFor="fulfillment-location-reason">
              Lý do đổi <span className="text-red-500">*</span>
            </label>
            <Input.TextArea
              id="fulfillment-location-reason"
              value={reason}
              rows={3}
              maxLength={FULFILLMENT_LOCATION_REASON_LIMITS.max}
              showCount
              placeholder="Ví dụ: khách ở Văn Giang, kho Hà Nội gần hơn và còn đủ hàng"
              status={reason.length > 0 && reasonTooShort ? 'error' : undefined}
              onChange={(event) => setReason(event.target.value)}
            />
            {reason.length > 0 && reasonTooShort && (
              <Typography.Text type="danger" className="text-xs">
                Lý do tối thiểu {FULFILLMENT_LOCATION_REASON_LIMITS.min} ký tự
              </Typography.Text>
            )}
          </div>
        </div>
      )}
    </FormModal>
  );
}

function LocationOption({ option, active }: { option: FulfillmentLocationOptionView; active: boolean }) {
  const presentation = fulfillmentLocationAvailabilityPresentation[option.availability];
  return (
    <label
      className={`block rounded-lg border p-3 ${active ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200'} ${option.selectable ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-start gap-2">
        <Radio value={option.warehouseId} disabled={!option.selectable} aria-label={option.warehouseName} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-800">{option.warehouseName}</span>
            <Tag color={presentation.color}>{presentation.label}</Tag>
            {option.shortageLabel && <span className="text-xs text-amber-700">{option.shortageLabel}</span>}
          </div>
          <div className="text-xs text-slate-500">
            {option.branchName}
            {option.address ? ` · ${option.address}` : ''}
          </div>
          <ul className="mt-2 space-y-0.5 text-xs">
            {option.lines.map((line) => (
              <li key={line.key} className="flex justify-between gap-3">
                <span className="truncate text-slate-600">{line.label}</span>
                <span className={line.short ? 'shrink-0 font-medium text-red-600' : 'shrink-0 text-slate-600'}>
                  Cần {line.required} · Còn {line.available}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </label>
  );
}
