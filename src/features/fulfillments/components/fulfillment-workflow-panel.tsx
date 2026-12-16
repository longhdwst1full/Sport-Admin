import { useMemo, useRef, useState } from 'react';
import {
  CheckCircleOutlined,
  InboxOutlined,
  PrinterOutlined,
  RocketOutlined,
  RedoOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Descriptions, Input, Select, Space, Timeline, Typography } from 'antd';
import { useCan } from '@/core/auth/permissions';
import { QueryErrorAlert } from '@/foundation/feedback/query-error-alert';
import { StatusTag } from '@/foundation/management';
import { FormModal } from '@/foundation/overlay';
import {
  createAdminFulfillmentLabel,
  deliverAdminFulfillment,
  failAdminFulfillmentDelivery,
  getGetAdminFulfillmentByOrderQueryKey,
  getGetAdminFulfillmentQueryKey,
  getListAdminFulfillmentsQueryKey,
  packAdminFulfillment,
  pickAdminFulfillment,
  receiveAdminFulfillmentReturn,
  recreateAdminFulfillmentCarrierShipment,
  reshipAdminFulfillment,
  retryAdminFulfillmentCarrierShipment,
  shipAdminFulfillment,
  useGetAdminFulfillmentByOrder,
} from '@/generated/api/fulfillments/fulfillments';
import type { FulfillmentDetailDto, FulfillmentLabelDto } from '@/generated/api/fulfillments/fulfillments.schemas';
import { getGetAdminOrderQueryKey, getListAdminOrdersQueryKey } from '@/generated/api/orders/orders';
import { getApiErrorMessage } from '@/lib/api/error';
import { formatDateTime } from '@/lib/format/datetime';
import { CarrierShipmentStatusTag } from './carrier-shipment-status-tag';
import {
  deliveryFailureReasonOptions,
  fulfillmentStatusPresentation,
  returnConditionOptions,
} from '../constants/fulfillment.constants';
import { nextIdempotencyKey } from '@/shared/utils/idempotency';
import { toSafeExternalUrl } from '@/shared/utils';

type FulfillmentAction = 'pick' | 'pack' | 'ship' | 'deliver' | 'fail' | 'receive' | 'reship' | 'recreate';

const actionPresentation: Record<FulfillmentAction, { title: string; okText: string; note: string }> = {
  pick: { title: 'Bắt đầu lấy hàng', okText: 'Bắt đầu lấy', note: 'Đơn phải được xác nhận trước khi nhân viên bắt đầu lấy hàng.' },
  pack: { title: 'Lấy hàng và đóng gói', okText: 'Đã đóng gói', note: 'Đơn phải được xác nhận. Chỉ xác nhận khi đã lấy đủ số lượng và đóng gói toàn bộ đơn.' },
  ship: { title: 'Bàn giao vận chuyển', okText: 'Bàn giao', note: 'Bước này trừ tồn thực tế và commit lượng hàng đã giữ. Đơn chuyển khoản phải nhận đủ tiền.' },
  deliver: { title: 'Xác nhận giao thành công', okText: 'Đã giao', note: 'Xác nhận khách đã nhận đủ hàng. Đơn COD vẫn cần ghi nhận thu tiền trước khi hoàn tất.' },
  fail: { title: 'Ghi nhận giao thất bại', okText: 'Xác nhận thất bại', note: 'Hàng sẽ chuyển sang trạng thái đang quay về đúng kho xuất.' },
  receive: { title: 'Kho nhận lại hàng', okText: 'Nhận hàng hoàn', note: 'Chỉ hàng SELLABLE được cộng lại vào tồn có thể bán.' },
  recreate: { title: 'Tạo lại vận đơn GHN', okText: 'Tạo lại', note: 'Hệ thống huỷ mã vận đơn cũ ở GHN nếu được; không huỷ được thì vẫn gỡ mã cũ khỏi đơn rồi tạo vận đơn mới với mã mới. Kiểm tra lại mã cũ trên cổng GHN sau khi tạo.' },
  reship: { title: 'Giao lại đơn hàng', okText: 'Mở lần giao mới', note: 'Giữ chỗ lại tồn kho của đơn và xoá mã vận đơn cũ. Hàng hoàn SELLABLE chuyển về Đã đóng gói; hàng hỏng/thiếu chuyển về Đang lấy hàng để lấy hàng khác. Tồn chỉ bị trừ khi bàn giao vận chuyển lần mới.' },
};

interface FulfillmentWorkflowPanelProps {
  orderId: string;
}

export function FulfillmentWorkflowPanel({ orderId }: FulfillmentWorkflowPanelProps) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const canPack = useCan('fulfillment.pack');
  const canShip = useCan('fulfillment.ship');
  const canUpdateDelivery = useCan('fulfillment.delivery_update');
  const [action, setAction] = useState<FulfillmentAction>();
  const [note, setNote] = useState('');
  const [carrierCode, setCarrierCode] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [reasonCode, setReasonCode] = useState('CUSTOMER_UNAVAILABLE');
  const [condition, setCondition] = useState<'SELLABLE' | 'DAMAGED' | 'MISSING'>('SELLABLE');
  const idempotencyRef = useRef<{ signature: string; key: string } | undefined>(undefined);
  const fulfillmentQuery = useGetAdminFulfillmentByOrder(orderId, { query: {
    enabled: Boolean(orderId), retry: false,
    // Only read our webhook projection; never ask GHN to mutate/sync from a browser polling loop.
    refetchInterval: (query) => query.state.data?.status === 'SHIPPED' && query.state.data.carrierCode === 'GHN' ? 15_000 : false,
    refetchIntervalInBackground: false,
  } });
  const fulfillment = fulfillmentQuery.data;
  const automaticGhn = fulfillment?.shippingProvider === 'GHN' || fulfillment?.carrierCode === 'GHN'
    || fulfillment?.shippingMethod === 'STANDARD_DELIVERY' || fulfillment?.shippingMethod === 'THIRD_PARTY';
  // GHN owns delivery outcome after handover; do not offer manual success/failure that can contradict its webhook.
  const waitingForCarrier = fulfillment?.status === 'SHIPPED' && fulfillment?.carrierCode === 'GHN';

  // Đã có mã GHN tự tạo (CREATED) và đơn chưa kết thúc: cho tạo lại khi mã cũ bị huỷ/sai ở GHN.
  const canRecreate = canShip && Boolean(fulfillment?.trackingNo) && fulfillment?.carrierCode === 'GHN'
    && fulfillment?.carrierShipmentStatus === 'CREATED'
    && ['PENDING', 'PICKING', 'PACKED', 'SHIPPED'].includes(fulfillment?.status ?? '');

  const availableActions = useMemo(() => {
    if (!fulfillment) return [] as FulfillmentAction[];
    // API chỉ cho lấy hàng khi đơn đã được xác nhận (`orderStatus === CONFIRMED`).
    if (fulfillment.status === 'PENDING' && fulfillment.orderStatus === 'CONFIRMED' && canPack) return ['pack'];
    // PICKING chỉ còn ở đơn đang dở và hàng hoàn hỏng/thiếu: vẫn đóng gói được.
    if (fulfillment.status === 'PICKING' && canPack) return ['pack'];
    if (fulfillment.status === 'PACKED' && canShip) return ['ship'];
    if (fulfillment.status === 'SHIPPED' && canUpdateDelivery) return ['deliver', 'fail'];
    if (fulfillment.status === 'RETURNING_TO_WAREHOUSE' && canUpdateDelivery) return ['receive'];
    // API chỉ cho giao lại khi hàng đã nhận về kho và đơn vẫn SHIPPED (đơn đã huỷ thì không mở lại).
    if (fulfillment.status === 'RETURNED_TO_WAREHOUSE' && fulfillment.orderStatus === 'SHIPPED' && canShip) return ['reship'];
    return [] as FulfillmentAction[];
  }, [canPack, canShip, canUpdateDelivery, fulfillment]);

  // CACHE: fulfillment transition đồng thời thay đổi Order, Inventory hoặc Payment report projection.
  const applyUpdated = async (updated: FulfillmentDetailDto) => {
    queryClient.setQueryData(getGetAdminFulfillmentByOrderQueryKey(orderId), updated);
    queryClient.setQueryData(getGetAdminFulfillmentQueryKey(updated.id), updated);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getListAdminFulfillmentsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetAdminOrderQueryKey(orderId) }),
      queryClient.invalidateQueries({ queryKey: getListAdminOrdersQueryKey() }),
    ]);
  };

  // Chỉ áp cho CREATE_FAILED; API chạy ngay một lượt tạo vận đơn và trả 409 nếu không còn ở trạng thái lỗi.
  const retryCarrier = useMutation<FulfillmentDetailDto, unknown, string>({
    mutationFn: (fulfillmentId) => retryAdminFulfillmentCarrierShipment(fulfillmentId),
    retry: false,
    onSuccess: async (updated) => {
      await applyUpdated(updated);
      if (updated.carrierShipmentStatus === 'CREATE_FAILED') {
        void message.error(updated.carrierShipmentError || 'GHN vẫn từ chối tạo vận đơn.');
      } else {
        void message.success('Đã tạo lại vận đơn GHN');
      }
    },
    onError: async (error) => {
      await fulfillmentQuery.refetch();
      void message.error(getApiErrorMessage(error, 'Không thể tạo lại vận đơn.'));
    },
  });

  // URL phiếu giao do hãng phát hành và chỉ sống vài phút: lấy mới mỗi lần bấm, không cache.
  // Mở tab trống ngay trong click rồi mới gán URL, vì window.open sau await bị trình duyệt chặn popup.
  const printLabel = useMutation<FulfillmentLabelDto, unknown, { fulfillmentId: string; target: Window | null }>({
    mutationFn: ({ fulfillmentId }) => createAdminFulfillmentLabel(fulfillmentId),
    retry: false,
    onSuccess: ({ labelUrl: rawLabelUrl }, { target }) => {
      // SECURITY: `target` là tab trống cùng origin Admin; chỉ gán URL http(s) để không chạy `javascript:` tại đây.
      const labelUrl = toSafeExternalUrl(rawLabelUrl);
      if (!labelUrl) {
        target?.close();
        void message.error('Hãng vận chuyển trả về liên kết phiếu giao không hợp lệ.');
        return;
      }
      if (target) {
        target.opener = null;
        target.location.href = labelUrl;
      } else {
        window.open(labelUrl, '_blank', 'noopener,noreferrer');
      }
    },
    onError: (error, { target }) => {
      target?.close();
      void message.error(getApiErrorMessage(error, 'Không lấy được phiếu giao từ hãng vận chuyển.'));
    },
  });
  const openLabel = (fulfillmentId: string) => {
    printLabel.mutate({ fulfillmentId, target: window.open('', '_blank') });
  };

  const mutation = useMutation<FulfillmentDetailDto, unknown>({
    mutationFn: async () => {
      if (!fulfillment || !action) throw new Error('Thiếu thông tin thao tác giao vận');
      const normalizedNote = note.trim();
      const signature = [action, fulfillment.id, fulfillment.version, normalizedNote, carrierCode, trackingNo, reasonCode, condition].join(':');
      idempotencyRef.current = nextIdempotencyKey(idempotencyRef.current, signature);
      const request = { headers: { 'Idempotency-Key': idempotencyRef.current.key } };
      const transition = { expectedVersion: fulfillment.version, note: normalizedNote || undefined };
      if (action === 'pick') return pickAdminFulfillment(fulfillment.id, transition, request);
      if (action === 'pack') return packAdminFulfillment(fulfillment.id, transition, request);
      if (action === 'ship') {
        return shipAdminFulfillment(fulfillment.id, {
          ...transition,
          ...(automaticGhn ? {} : {
            carrierCode: carrierCode.trim() || undefined,
            trackingNo: trackingNo.trim() || undefined,
          }),
        }, request);
      }
      if (action === 'recreate') return recreateAdminFulfillmentCarrierShipment(fulfillment.id, { reason: normalizedNote });
      if (action === 'deliver') return deliverAdminFulfillment(fulfillment.id, transition, request);
      if (action === 'fail') {
        return failAdminFulfillmentDelivery(fulfillment.id, {
          ...transition,
          reasonCode,
          reason: normalizedNote,
        }, request);
      }
      if (action === 'reship') {
        return reshipAdminFulfillment(fulfillment.id, { ...transition, reason: normalizedNote }, request);
      }
      return receiveAdminFulfillmentReturn(fulfillment.id, {
        ...transition,
        condition,
        reason: normalizedNote,
      }, request);
    },
    retry: false,
    onSuccess: async (updated) => {
      await applyUpdated(updated);
      void message.success('Đã cập nhật trạng thái giao vận');
      // onSuccess chạy khi mutation vẫn còn isPending (query-core await onSuccess trước khi dispatch success),
      // nên phải gọi bản reset không chặn; closeModal chỉ dành cho thao tác huỷ của người dùng.
      resetModal();
    },
    onError: (error) => {
      void message.error(getApiErrorMessage(error, 'Không cập nhật được giao vận.'));
    },
  });

  const resetModal = () => {
    mutation.reset();
    idempotencyRef.current = undefined;
    setAction(undefined);
    setNote('');
    setCarrierCode('');
    setTrackingNo('');
    setReasonCode('CUSTOMER_UNAVAILABLE');
    setCondition('SELLABLE');
  };
  const closeModal = () => {
    if (mutation.isPending) return;
    resetModal();
  };

  if (fulfillmentQuery.isLoading) return <Card loading className="rounded-2xl" />;
  if (fulfillmentQuery.isError) {
    return (
      <QueryErrorAlert
        message="Không tải được quy trình giao vận"
        error={fulfillmentQuery.error}
        retry={() => void fulfillmentQuery.refetch()}
      />
    );
  }
  if (!fulfillment) return null;

  // GHN đang vận chuyển: đổi tay kết quả giao (đã giao/thất bại) và tạo lại vận đơn đều bắt buộc có lý do.
  const requiresReason = action === 'fail' || action === 'receive' || action === 'reship' || action === 'recreate'
    || (action === 'deliver' && waitingForCarrier);
  const isValid = !requiresReason || note.trim().length >= 5;
  const noteError =
    requiresReason && note.length > 0 && note.trim().length < 5 ? 'Lý do tối thiểu 5 ký tự' : undefined;

  return (
    <Card
      className="overflow-hidden rounded-2xl border-slate-200"
      title={(
        <div className="flex flex-wrap items-center justify-between gap-2 py-1">
          <span>Giao vận · {fulfillment.fulfillmentNo}</span>
          <StatusTag status={fulfillment.status} presentations={fulfillmentStatusPresentation} />
        </div>
      )}
    >
      <Descriptions size="small" column={{ xs: 1, sm: 2 }}>
        <Descriptions.Item label="Kho xuất">{fulfillment.warehouseName}</Descriptions.Item>
        <Descriptions.Item label="Đơn vị vận chuyển">{fulfillment.carrierCode || 'Nhân viên / thỏa thuận'}</Descriptions.Item>
        <Descriptions.Item label="Mã vận đơn">
          {fulfillment.trackingNo || 'Chưa có'}
          {/* API chỉ in được khi đã có mã vận đơn và cần quyền đóng gói (`fulfillment.pack`). */}
          {fulfillment.trackingNo && canPack && (
            <Button
              size="small"
              type="link"
              icon={<PrinterOutlined />}
              loading={printLabel.isPending}
              onClick={() => openLabel(fulfillment.id)}
            >
              In phiếu giao
            </Button>
          )}
        </Descriptions.Item>
        <Descriptions.Item label="Phiên bản">{fulfillment.version}</Descriptions.Item>
        {fulfillment.carrierShipmentStatus && (
          <Descriptions.Item label="Vận đơn GHN tự tạo">
            <CarrierShipmentStatusTag status={fulfillment.carrierShipmentStatus} />
          </Descriptions.Item>
        )}
      </Descriptions>
      {fulfillment.carrierShipmentStatus === 'CREATE_FAILED' && (
        <Alert
          className="mt-4"
          type="error"
          showIcon
          message="Tạo vận đơn GHN thất bại"
          description={fulfillment.carrierShipmentError || 'GHN không trả lý do cụ thể.'}
          action={canShip ? (
            <Button danger loading={retryCarrier.isPending} onClick={() => retryCarrier.mutate(fulfillment.id)}>
              Tạo lại vận đơn
            </Button>
          ) : undefined}
        />
      )}
      <Timeline
        className="mt-5"
        items={fulfillment.history.map((item) => ({
          color: item.toStatus === fulfillment.status ? 'green' : 'gray',
          children: (
            <div>
              <strong>{fulfillmentStatusPresentation[item.toStatus].label}</strong>
              <div className="text-xs text-slate-500">{formatDateTime(item.createdAt)}</div>
              {item.reason && <div className="mt-1 text-sm text-slate-600">{item.reason}</div>}
            </div>
          ),
        }))}
      />
      {waitingForCarrier && <Alert type="info" showIcon message="GHN đang vận chuyển" description="Kết quả giao hàng ưu tiên cập nhật tự động qua webhook GHN. Nếu webhook không về, có thể đổi tay sang Đã giao hoặc Giao thất bại, bắt buộc nhập lý do." />}
      {(availableActions.length > 0 || canRecreate) && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          {canRecreate && <Button icon={<RedoOutlined />} onClick={() => setAction('recreate')}>Tạo lại đơn lên GHN</Button>}
          {availableActions.includes('pick') && <Button icon={<InboxOutlined />} onClick={() => setAction('pick')}>Lấy hàng</Button>}
          {availableActions.includes('pack') && <Button icon={<CheckCircleOutlined />} onClick={() => setAction('pack')}>Lấy hàng & đóng gói</Button>}
          {availableActions.includes('ship') && <Button type="primary" icon={<RocketOutlined />} onClick={() => setAction('ship')}>Bàn giao vận chuyển</Button>}
          {availableActions.includes('deliver') && <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => setAction('deliver')}>Đã giao hàng</Button>}
          {availableActions.includes('fail') && <Button danger icon={<RollbackOutlined />} onClick={() => setAction('fail')}>Giao thất bại</Button>}
          {availableActions.includes('receive') && <Button type="primary" icon={<InboxOutlined />} onClick={() => setAction('receive')}>Kho nhận hàng hoàn</Button>}
          {availableActions.includes('reship') && <Button type="primary" icon={<RedoOutlined />} onClick={() => setAction('reship')}>Giao lại</Button>}
        </div>
      )}

      <FormModal
        open={Boolean(action)}
        title={action ? actionPresentation[action].title : ''}
        okText={action ? actionPresentation[action].okText : 'Xác nhận'}
        submitting={mutation.isPending}
        okButtonProps={{ danger: action === 'fail', disabled: !isValid }}
        onClose={closeModal}
        onSubmit={() => mutation.mutate()}
        isDirty={() => Boolean(note.trim() || carrierCode.trim() || trackingNo.trim())}
      >
        {action && <Typography.Paragraph type="secondary">{actionPresentation[action].note}</Typography.Paragraph>}
        <Space direction="vertical" size="middle" className="w-full">
          {action === 'ship' && fulfillment.carrierShipmentStatus === 'CREATED' && (
            <Alert type="info" showIcon message={`Đã có vận đơn GHN ${fulfillment.trackingNo ?? ''}`.trim()} description="Bàn giao chỉ ghi nhận xuất kho, không tạo vận đơn thứ hai." />
          )}
          {action === 'ship' && automaticGhn && fulfillment.carrierShipmentStatus !== 'CREATED' && (
            <Alert type="info" showIcon message="Tự động tạo vận đơn GHN" description="Thông tin lấy từ đơn đã lưu; mã vận đơn do GHN cấp, không nhập tay." />
          )}
          {action === 'ship' && !automaticGhn && fulfillment.carrierShipmentStatus !== 'CREATED' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium" htmlFor="carrier-code">Đơn vị vận chuyển</label>
                <Input id="carrier-code" value={carrierCode} maxLength={64} placeholder="VD: MANUAL, GHN" onChange={(event) => setCarrierCode(event.target.value)} />
              </div>
              <div>
                <label className="mb-1 block font-medium" htmlFor="tracking-no">Mã vận đơn</label>
                <Input id="tracking-no" value={trackingNo} maxLength={128} onChange={(event) => setTrackingNo(event.target.value)} />
              </div>
            </div>
          )}
          {action === 'fail' && (
            <div>
              <label className="mb-1 block font-medium" htmlFor="failure-code">Lý do chuẩn hóa <span className="text-red-500">*</span></label>
              <Select
                id="failure-code"
                className="w-full"
                value={reasonCode}
                onChange={setReasonCode}
                options={deliveryFailureReasonOptions}
              />
            </div>
          )}
          {action === 'receive' && (
            <div>
              <label className="mb-1 block font-medium" htmlFor="return-condition">Tình trạng hàng <span className="text-red-500">*</span></label>
              <Select
                id="return-condition"
                className="w-full"
                value={condition}
                onChange={setCondition}
                options={returnConditionOptions}
              />
            </div>
          )}
          <div>
            <label className="mb-1 block font-medium" htmlFor="fulfillment-note">
              {requiresReason ? 'Lý do / kết quả kiểm tra' : 'Ghi chú'} {requiresReason && <span className="text-red-500">*</span>}
            </label>
            <Input.TextArea
              id="fulfillment-note"
              value={note}
              rows={3}
              maxLength={500}
              showCount
              status={noteError ? 'error' : undefined}
              aria-invalid={Boolean(noteError)}
              placeholder={requiresReason ? 'Nhập tối thiểu 5 ký tự...' : 'Nhập ghi chú...'}
              onChange={(event) => setNote(event.target.value)}
            />
            {noteError && (
              <Typography.Text type="danger" className="mt-1 block text-sm">
                {noteError}
              </Typography.Text>
            )}
          </div>
        </Space>
      </FormModal>
    </Card>
  );
}
