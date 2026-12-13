import {
  CarOutlined,
  DollarOutlined,
  RollbackOutlined,
  SyncOutlined,
  FileDoneOutlined,
  ShoppingCartOutlined,
  TruckOutlined,
} from '@ant-design/icons';
import { useMemo, type ReactNode } from 'react';
import { REPORT_EXPORT_PATH } from '../constants/dashboard.constants';
import { toKpiLinks, type KpiCard, type KpiKey, type ReportRange } from '../model/dashboard.mapper';
import { DashboardStatCard } from './dashboard-stat-card';
import { ReportExportButton } from './report-export-button';

const KPI_ICONS: Record<KpiKey, ReactNode> = {
  netRevenue: <DollarOutlined />,
  expectedRevenue: <FileDoneOutlined />,
  inProgressRevenue: <SyncOutlined />,
  shippingCollected: <CarOutlined />,
  ordersToday: <ShoppingCartOutlined />,
  awaitingFulfillment: <TruckOutlined />,
  refundedOrders: <RollbackOutlined />,
};

const EMPTY_PARAMS = {};

export function DashboardKpiSection({
  cards,
  range,
  canSeeInventory,
}: {
  cards: KpiCard[];
  range: ReportRange;
  canSeeInventory: boolean;
}) {
  // Link tính theo kỳ đang xem; `range.from` đổi thì link đổi, "hôm nay" chốt theo lúc range được tạo.
  const links = useMemo(() => toKpiLinks(range, new Date(range.to)), [range]);
  // UX: Tách 6 thẻ KPI thành 2 hàng (4 thẻ doanh thu/đơn kỳ + 2 thẻ vận hành hiện tại) thay vì dồn 7 cột
  // trên màn hình rộng làm chữ chú thích và nút "Xem chi tiết" bị cắt ngắn.
  const rows = useMemo(() => {
    const primary = cards.slice(0, 4);
    const secondary = cards.slice(4);
    const groups = [{ id: 'primary', items: primary, columnsClass: 'lg:grid-cols-4', offset: 0 }];
    if (secondary.length > 0) {
      groups.push({
        id: 'secondary',
        items: secondary,
        columnsClass: secondary.length === 3 ? 'lg:grid-cols-3' : secondary.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-4',
        offset: primary.length,
      });
    }
    return groups;
  }, [cards]);

  return (
    <section aria-labelledby="dashboard-summary-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="dashboard-summary-title" className="m-0 text-base font-semibold text-slate-900">
          Chỉ số chính
        </h2>
        {/* PERMISSION: báo cáo tồn có quyền riêng, không phụ thuộc quyền doanh thu. Báo cáo là danh
            sách CẦN NHẬP (chạm ngưỡng đặt lại), không phải toàn bộ tồn — nhãn nói đúng thứ sẽ tải. */}
        {canSeeInventory && (
          <ReportExportButton
            path={REPORT_EXPORT_PATH.inventory}
            params={EMPTY_PARAMS}
            fallbackFilename="bao-cao-ton-kho"
            label="Tải hàng cần nhập"
          />
        )}
      </div>
      <div className="space-y-4">
        {rows.map((row) => (
          <div
            key={row.id}
            data-testid={`dashboard-kpi-row-${row.id}`}
            className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${row.columnsClass}`}
          >
            {row.items.map(({ key, ...card }, index) => (
              <div
                key={key}
                className="dctd-card-enter"
                // Thẻ hiện lần lượt thay vì bật cùng lúc; đủ nhanh để không thành thời gian chờ.
                style={{ animationDelay: `${(row.offset + index) * 60}ms` }}
              >
                <DashboardStatCard {...card} icon={KPI_ICONS[key]} href={links[key]} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
