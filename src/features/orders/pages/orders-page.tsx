import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { PermissionGate } from '@/core/auth/permissions';
import { useCopilotPageHints } from '@/features/assistant-copilot';
import {
  ClockCircleOutlined,
  DollarOutlined,
  PhoneOutlined,
  PlusOutlined,
  SettingOutlined,
  CarOutlined,
  ShoppingCartOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Select, Tabs } from 'antd';
import { useListAdminOrders } from '@/generated/api/orders/orders';
import { OrderStatus, PaymentStatus } from '@/generated/api/orders/orders.schemas';
import { orderStatusPresentation } from '@/features/order-status';
import { formatDateTime } from '@/lib/format/datetime';
import { PageSkeleton } from '@/foundation/feedback/page-skeleton';
import { QueryErrorAlert } from '@/foundation/feedback/query-error-alert';
import { SearchInput } from '@/foundation/inputs/search-input';
import { ManagementPage } from '@/foundation/management';
import {
  ADMIN_TABLE_DEFAULT_PAGE_SIZE,
  ColumnSettingsModal,
  FilterBar,
  RefreshButton,
  useColumnVisibility,
} from '@/foundation/table';
import { PageTransition } from '@/foundation/layout/page-transition';
import { useUrlSearch } from '@/shared/hooks/use-url-search';
import { OrderDetailDrawer } from '../components/order-detail-drawer';
import { OrderTable } from '../components/order-table';
import { useOrderLiveSummary } from '../hooks/use-order-live-summary';
import {
  ORDER_COLUMN_ITEMS,
  ORDER_URL_TAB_VALUES,
  orderFilterOnlyTabs,
  orderTabs,
  paymentStatusPresentation,
  type OrderTabKey,
} from '../constants/order.constants';
import { toAdminOrdersQueryParams, toOrderRow } from '../model/order.mapper';

// Nạp lười để phá vòng chunk tĩnh orders ↔ fulfillments (FulfillmentsPage lại import OrderDetailDrawer
// từ barrel orders); vẫn đi qua barrel theo RULE-FA-03.
const FulfillmentWorkflowPanel = lazy(() =>
  import('@/features/fulfillments').then((module) => ({ default: module.FulfillmentWorkflowPanel })),
);
const FulfillmentStatusTag = lazy(() =>
  import('@/features/fulfillments').then((module) => ({ default: module.FulfillmentStatusTag })),
);

// Drawer POS nặng (cả module pos): chỉ tải khi người dùng bấm "Tạo đơn" lần đầu.
const PosOrderDrawer = lazy(() =>
  import('@/features/pos').then((module) => ({ default: module.PosOrderDrawer })),
);

/**
 * Tab nhóm trạng thái, ô tìm kiếm và trang nằm trên URL (`status`, `orderNo`, `name`, `phone`, `page`)
 * để F5/Back/gửi link giữ nguyên. Ô tìm kiếm giữ chữ đang gõ ở state cục bộ và ghi giá trị đã debounce
 * lên URL; query đọc URL. Đổi bộ lọc thì xoá `page`. Kích thước trang chỉ sống trong màn.
 */
export function OrdersPage() {
  // Mỗi ô là một điều kiện riêng, cộng dồn bằng AND ở backend: nhập cả mã đơn lẫn
  // số điện thoại sẽ thu hẹp kết quả chứ không mở rộng như ô gộp trước đây.
  const search = useUrlSearch(['orderNo', 'name', 'phone']);
  const { url } = search;
  // Bộ lọc đến từ thẻ KPI ở tổng quan (đúng trạng thái + mốc từ khi cắt kỳ). Mốc sai định dạng thì bỏ qua,
  // vì URL do người dùng gõ được và API sẽ từ chối giá trị không phải ISO.
  const exactStatus = url.getEnum('orderStatus', OrderStatus);
  // UX: link từ tổng quan chỉ mang một trạng thái cụ thể thì đứng ở tab "Tất cả" và hiện trạng thái đó ở ô lọc,
  // không nhảy sang tab nhóm (vd. "Đã giao" gồm cả Hoàn tất) làm danh sách khác con số vừa bấm.
  const tab: OrderTabKey = url.getEnum('status', ORDER_URL_TAB_VALUES) ?? 'ALL';
  const filterOnlyLabel =
    tab === 'ALL' || tab === OrderStatus.CANCELLED ? undefined : orderFilterOnlyTabs[tab];
  const tabItems = useMemo(
    () => (filterOnlyLabel ? [...orderTabs, { key: tab, label: filterOnlyLabel }] : orderTabs),
    [tab, filterOnlyLabel],
  );
  const placedFrom = validIsoParam(url.get('placedFrom'));
  const completedFrom = validIsoParam(url.get('completedFrom'));
  const paymentStatus = url.getEnum('paymentStatus', PaymentStatus);
  const hasReportFilter = Boolean(exactStatus || placedFrom || completedFrom || filterOnlyLabel);
  const page = url.getNumber('page', 1);
  const [createOpen, setCreateOpen] = useState(false);
  // Đã mở POS ít nhất một lần: giữ drawer mounted sau đó để animation đóng và state nội bộ không bị mất.
  const [posMounted, setPosMounted] = useState(false);
  const openCreate = () => {
    setPosMounted(true);
    setCreateOpen(true);
  };
  const [pageSize, setPageSize] = useState(ADMIN_TABLE_DEFAULT_PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string>();
  // Đơn đang mở ở drawer chi tiết là ngữ cảnh gợi ý cho Copilot.
  useCopilotPageHints(selectedId ? { orderId: selectedId } : undefined);
  const columnsState = useColumnVisibility(ORDER_COLUMN_ITEMS, 'orders');

  const orders = useListAdminOrders(
    toAdminOrdersQueryParams({
      page,
      limit: pageSize,
      tab,
      exactStatus,
      paymentStatus,
      placedFrom,
      completedFrom,
      orderNo: url.get('orderNo'),
      recipientName: url.get('name'),
      recipientPhone: url.get('phone'),
    }),
  );
  const rows = useMemo(() => (orders.data?.items ?? []).map(toOrderRow), [orders.data]);

  // Link từ Copilot (`?orderNo=…&open=1`): danh sách đã lọc đúng mã đơn thì mở luôn drawer chi tiết,
  // rồi xoá `open` để đóng drawer xong không bị mở lại. Không thấy đơn (ngoài phạm vi chi nhánh) thì chỉ lọc.
  const requestedOrderNo = url.get('open') === '1' ? url.get('orderNo') : undefined;
  const autoOpenId = requestedOrderNo ? rows.find((row) => row.orderNo === requestedOrderNo)?.id : undefined;
  const { patch: patchUrl } = url;
  useEffect(() => {
    if (!autoOpenId) return;
    setSelectedId(autoOpenId);
    patchUrl({ open: undefined });
  }, [autoOpenId, patchUrl]);

  const { data: summary } = useOrderLiveSummary(true);

  return (
    <PageTransition>
      <ManagementPage
        title="Quản lý đơn hàng"
        // Chỉ số việc cần làm lấy từ API tổng hợp (cùng nguồn với số trên menu và bộ báo đơn mới), tính trên TOÀN
        // bộ đơn trong phạm vi chi nhánh — không phụ thuộc trang/bộ lọc đang xem, nên không gây hiểu nhầm.
        metrics={[
          {
            key: 'today',
            label: 'Đơn hôm nay',
            value: summary?.ordersToday ?? '—',
            icon: <ShoppingCartOutlined />,
            tone: 'blue',
          },
          {
            key: 'in-transit',
            label: 'Đang vận chuyển',
            value: summary?.ordersInTransit ?? '—',
            icon: <CarOutlined />,
            tone: 'green',
            hint: 'Đang soạn, đóng gói hoặc đã bàn giao vận chuyển',
          },
          {
            key: 'pending',
            label: 'Chờ xác nhận',
            value: summary?.pendingConfirmation ?? '—',
            icon: <ClockCircleOutlined />,
            tone: 'orange',
          },
          {
            key: 'payment-review',
            label: 'Chờ đối soát thanh toán',
            value: summary?.paymentsAwaitingReview ?? '—',
            icon: <DollarOutlined />,
            tone: 'red',
            hint: 'Đơn có ảnh chuyển khoản chưa duyệt',
          },
        ]}
        filters={
          <FilterBar
            actions={
              <>
                <RefreshButton onRefresh={orders.refetch} loading={orders.isFetching} />
                <Button
                  icon={<SettingOutlined />}
                  onClick={columnsState.open}
                  className="text-slate-600"
                >
                  Tuỳ chỉnh cột
                </Button>
                <PermissionGate permission="order.manage">
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={openCreate}
                  >
                    Tạo đơn
                  </Button>
                </PermissionGate>
              </>
            }
          >
            <SearchInput
              value={search.values.orderNo}
              placeholder="Nhập mã đơn hàng..."
              onChange={search.setter('orderNo')}
            />
            <SearchInput
              icon={<UserOutlined className="text-slate-400" />}
              width="field"
              value={search.values.name}
              placeholder="Nhập tên người nhận..."
              onChange={search.setter('name')}
            />
            <SearchInput
              icon={<PhoneOutlined className="text-slate-400" />}
              width="field"
              value={search.values.phone}
              placeholder="Nhập số điện thoại..."
              onChange={search.setter('phone')}
            />
            <Select
              allowClear
              className="w-44"
              placeholder="Trạng thái đơn"
              value={exactStatus}
              options={Object.values(OrderStatus).map((value) => ({
                value,
                label: orderStatusPresentation[value]?.label ?? value,
              }))}
              onChange={(value) =>
                url.patch({
                  status:
                    tab === OrderStatus.CANCELLED && value && value !== OrderStatus.CANCELLED
                      ? undefined
                      : url.get('status'),
                  orderStatus:
                    tab === OrderStatus.CANCELLED && value === OrderStatus.CANCELLED
                      ? undefined
                      : (value ?? undefined),
                  page: undefined,
                })
              }
            />
            <Select
              allowClear
              className="w-48"
              placeholder="Trạng thái thanh toán"
              value={paymentStatus}
              options={Object.values(PaymentStatus).map((value) => ({
                value,
                label: paymentStatusPresentation[value]?.label ?? value,
              }))}
              onChange={(value) => url.patch({ paymentStatus: value ?? undefined, page: undefined })}
            />
          </FilterBar>
        }
      >
        {hasReportFilter && (
          <Alert
            className="mb-3"
            type="info"
            showIcon
            message={describeReportFilter({ groupLabel: filterOnlyLabel, exactStatus, placedFrom, completedFrom })}
            action={
              <Button
                size="small"
                onClick={() => url.patch({
                    status: filterOnlyLabel ? undefined : url.get('status'),
                    orderStatus: undefined,
                    placedFrom: undefined,
                    completedFrom: undefined,
                    page: undefined,
                  })}
              >
                Bỏ lọc
              </Button>
            }
          />
        )}
        <Tabs
          activeKey={tab}
          items={tabItems}
          // Đổi tab thì bỏ trạng thái cụ thể từ tổng quan (nếu không, tab khác sẽ luôn rỗng); giữ mốc thời gian.
          onChange={(key) => url.patch({ status: key === 'ALL' ? undefined : key, orderStatus: undefined, page: undefined })}
          className="mb-3"
        />

        {orders.isPending && !orders.data ? (
          <PageSkeleton />
        ) : orders.isError ? (
          <QueryErrorAlert
            message="Không tải được danh sách đơn hàng"
            error={orders.error}
            retry={() => void orders.refetch()}
          />
        ) : (
          <OrderTable
            rows={rows}
            loading={orders.isFetching}
            page={page}
            pageSize={pageSize}
            total={orders.data?.total ?? 0}
            colVisibility={columnsState.visibility}
            onPageChange={(nextPage, nextPageSize) => {
              url.set('page', nextPageSize === pageSize && nextPage > 1 ? nextPage : undefined);
              setPageSize(nextPageSize);
            }}
            onOpen={setSelectedId}
          />
        )}
      </ManagementPage>

      <ColumnSettingsModal {...columnsState.modalProps} columns={ORDER_COLUMN_ITEMS} />

      <OrderDetailDrawer
        orderId={selectedId}
        onClose={() => setSelectedId(undefined)}
        renderFulfillmentPanel={(orderId) => (
          <Suspense fallback={null}>
            <FulfillmentWorkflowPanel orderId={orderId} />
          </Suspense>
        )}
        renderShipmentStatus={(status) => (
          <Suspense fallback={null}>
            <FulfillmentStatusTag status={status} />
          </Suspense>
        )}
      />
      {posMounted && (
        <Suspense fallback={null}>
          <PosOrderDrawer
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            // Đơn vừa bán có thể không thuộc tab trạng thái đang lọc: về tab "Tất cả", trang 1 để thấy ngay.
            onCreated={() => url.patch({ status: undefined, page: undefined })}
            onNewOrder={openCreate}
          />
        </Suspense>
      )}
    </PageTransition>
  );
}

const validIsoParam = (value: string | undefined) =>
  value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : undefined;

function describeReportFilter({
  groupLabel,
  exactStatus,
  placedFrom,
  completedFrom,
}: {
  groupLabel?: string;
  exactStatus?: OrderStatus;
  placedFrom?: string;
  completedFrom?: string;
}) {
  const parts = [
    groupLabel ? `nhóm “${groupLabel}”` : undefined,
    exactStatus ? `trạng thái “${orderStatusPresentation[exactStatus].label}”` : undefined,
    placedFrom ? `đặt từ ${formatDateTime(placedFrom)}` : undefined,
    completedFrom ? `hoàn tất từ ${formatDateTime(completedFrom)}` : undefined,
  ].filter(Boolean);
  return `Đang lọc theo số liệu từ tổng quan: ${parts.join(' · ')}`;
}
